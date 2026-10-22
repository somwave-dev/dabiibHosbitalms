<?php

/**
 * Transport for the global change feed.
 *
 * Two endpoints, one payload:
 *
 *   GET /api/v1/sync/changes    JSON cursor poll (works everywhere, cheap)
 *   GET /api/v1/realtime/stream text/event-stream push (same payload, no poll)
 *
 * The stack is classic Apache + mod_php, so "real-time" is a cursor read over
 * `audit_logs.id` — an AUTO_INCREMENT primary key, therefore monotonic and
 * gap-free. Both endpoints delegate to RealtimeService; this class only deals
 * with transport (JSON vs SSE framing, worker lifetime, keep-alives).
 *
 * `since` semantics: omitted → start at the current head (fresh page-load
 * baseline, nothing replayed); explicit `since=<id>` → replay from there. A
 * client that fell too far behind gets `gap: true` and refreshes broadly instead
 * of replaying a huge backlog.
 */
class SyncController
{
    /** Replaying more than this many rows is slower than one clean refresh. */
    private const MAX_REPLAY = 2000;

    /** Hard ceiling for one stream, whatever the client asks for (seconds). */
    private const MAX_LIFETIME = 120;

    /** Back-compat shim — the classification itself lives in RealtimeService. */
    public static function topic(string $entityType): string
    {
        return RealtimeService::topic($entityType);
    }

    /**
     * GET /api/v1/sync/changes?since=<audit id>&topics=clinic,sales
     *
     * Available to every authenticated user (no permission gate): the payload is
     * scoped to the caller's company, and to their branch when they cannot see
     * all branches, so it never leaks another tenant's activity. Module families
     * the user has no permission for are suppressed when `realtime.filter_topics`
     * is on.
     */
    public function changes(Request $req): void
    {
        $cfg = RealtimeService::settings();
        if (empty($cfg['enabled'])) {
            Response::success([
                'cursor' => 0,
                'head' => 0,
                'pending' => false,
                'gap' => false,
                'topics' => [],
                'events' => [],
                'unread' => 0,
                'realtime' => RealtimeService::bootstrap(),
                'server_time' => date('c'),
            ]);
        }

        $companyId = Context::companyId();
        $head = RealtimeService::head($companyId);
        $gap = false;
        $sinceRaw = $req->input('since');
        if ($sinceRaw === null || $sinceRaw === '') {
            $since = $head;                        // baseline: nothing to replay
        } else {
            $since = max(0, (int) $sinceRaw);
            if ($head - $since > self::MAX_REPLAY) {
                $since = $head;                    // too stale to replay row by row
                $gap = true;
            }
        }

        $delta = RealtimeService::changes($since, RealtimeService::parseTopics($req->input('topics')));
        $includeUnread = $gap || !empty($delta['events']) || !empty($delta['pending'])
            || ($sinceRaw === null || $sinceRaw === '')
            || $req->input('include_unread') === '1';

        Response::success([
            'cursor' => $delta['cursor'],
            'head' => $delta['head'],
            'pending' => $delta['pending'],
            'gap' => $gap,
            'since' => $since,
            'topics' => $delta['topics'],
            'events' => $delta['events'],
            'unread' => $includeUnread ? self::unreadCount() : null,
            'realtime' => RealtimeService::bootstrap(),
            'server_time' => date('c'),
        ]);
    }

    /**
     * GET /api/v1/realtime/stream?since=<id>&topics=clinic
     *
     * Server-Sent Events. The browser's EventSource reconnects on its own and
     * replays the last `id:` it saw as `Last-Event-ID`, so a dropped stream
     * resumes without a gap. Each stream holds one Apache worker, so it is closed
     * after `realtime.lifetime` seconds and the client reconnects immediately —
     * that keeps worker recycling predictable on shared hosting.
     */
    public function stream(Request $req): void
    {
        $cfg = RealtimeService::settings();
        if (empty($cfg['enabled']) || empty($cfg['sse'])) {
            Response::error('Realtime streaming is disabled — poll /api/v1/sync/changes', 409);
        }

        $companyId = Context::companyId();
        $topics = RealtimeService::parseTopics($req->input('topics'));
        $tick = max(250, (int) ($req->input('tick_ms') ?: $cfg['tick_ms'])) * 1000;
        $heartbeat = max(2, (int) ($req->input('heartbeat') ?: $cfg['heartbeat']));
        $lifetime = min(self::MAX_LIFETIME, max(5, (int) ($req->input('lifetime') ?: $cfg['lifetime'])));

        // `since` omitted → baseline at head. EventSource sends Last-Event-ID on
        // its own reconnects, which we honour as the resume point.
        $sinceRaw = $req->input('since');
        if ($sinceRaw === null || $sinceRaw === '') {
            $sinceRaw = $req->header('Last-Event-ID');
        }
        $head = RealtimeService::head($companyId);
        $gap = false;
        if ($sinceRaw === null || $sinceRaw === '') {
            $since = $head;
        } else {
            $since = max(0, (int) $sinceRaw);
            if ($head - $since > self::MAX_REPLAY) {
                $since = $head;
                $gap = true;
            }
        }

        // The stream outlives the session lock: release it so this same browser
        // can keep sending writes while the stream is open.
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        while (ob_get_level() > 0) {
            @ob_end_flush();
        }
        @set_time_limit(0);
        @ini_set('zlib.output_compression', '0');
        @ini_set('implicit_flush', '1');
        ignore_user_abort(false);

        http_response_code(200);
        header('Content-Type: text/event-stream; charset=utf-8');
        header('Cache-Control: no-cache, no-store, must-revalidate');
        header('Connection: keep-alive');
        header('X-Accel-Buffering: no');
        header('X-Content-Type-Options: nosniff');

        // Reconnect delay the browser must use if the stream drops.
        $this->write('retry: ' . max(1000, min(15000, (int) $cfg['poll_ms'])) . "\n\n");

        // Frame 0 states where this client is resuming from, so a reconnect never
        // has to guess and a stale cursor is reported as `gap` at once.
        $frame = $this->sendDelta($since, $topics, $gap);
        $since = (int) $frame['cursor'];
        $lastBeat = time();
        $deadline = time() + $lifetime;

        while (!connection_aborted() && time() < $deadline) {
            usleep($tick);
            if (!RealtimeService::hasNewSince($since, $companyId)) {
                if (time() - $lastBeat >= $heartbeat) {
                    $head = RealtimeService::head($companyId);
                    $this->write(': ping ' . $head . ' ' . time() . "\n\n");
                    $lastBeat = time();
                }
                continue;
            }
            $delta = RealtimeService::changes($since, $topics);
            if ($delta['events'] || (int) $delta['cursor'] > $since) {
                $since = (int) $delta['cursor'];
                $this->sendDelta($since, $topics, false, $delta);
                $lastBeat = time();
                continue;
            }
            if (time() - $lastBeat >= $heartbeat) {
                $this->write(': ping ' . (int) ($delta['head'] ?? 0) . ' ' . time() . "\n\n");
                $lastBeat = time();
            }
        }

        // Say goodbye so the client reconnects at once instead of waiting for a
        // read timeout (the browser still owns the reconnect).
        $this->write("event: bye\ndata: {\"reason\":\"lifetime\",\"cursor\":{$since}}\n\n");
    }

    /** Build + write one `changes` frame; returns the payload that was sent. */
    private function sendDelta(int $since, ?array $topics, bool $gap, ?array $delta = null): array
    {
        $delta = $delta ?? RealtimeService::changes($since, $topics);
        $includeUnread = $gap || !empty($delta['events']) || !empty($delta['pending']);
        $payload = [
            'cursor' => (int) $delta['cursor'],
            'head' => (int) $delta['head'],
            'pending' => (bool) $delta['pending'],
            'gap' => $gap,
            'topics' => $delta['topics'],
            'events' => $delta['events'],
            'unread' => $includeUnread ? self::unreadCount() : null,
            'server_time' => date('c'),
        ];
        $this->write('id: ' . $payload['cursor'] . "\n"
            . "event: changes\n"
            . 'data: ' . json_encode($payload, JSON_UNESCAPED_UNICODE) . "\n\n");
        return $payload;
    }

    /** Echo a chunk and push it out of PHP before the next sleep. */
    private function write(string $chunk): void
    {
        echo $chunk;
        if (function_exists('flush')) {
            flush();
        }
    }

    private static function unreadCount(): int
    {
        try {
            return NotificationService::unreadCount();
        } catch (Throwable $e) {
            return 0;
        }
    }
}
