<?php

/**
 * Presence — server-derived ONLINE / OFFLINE for the Users screen.
 *
 * This intentionally adds no `is_online` column, no `last_activity` column and no
 * heartbeat table. The stack authenticates with native PHP sessions
 * (AuthMiddleware::startSession), so the per-session record PHP already keeps on
 * disk *is* the last-activity store. Every authenticated request funnels through
 * AuthMiddleware::requireAuth(), which stamps two flat scalar keys into the
 * session:
 *
 *     presence_uid|i:<user id>;   presence_at|i:<unix seconds>;
 *
 * Flat scalars are written literally by the default `php` session serializer, so
 * they can be read back out of the session file with one regex — no
 * `session_decode()` (which would clobber the current request's `$_SESSION`).
 *
 * A user is therefore online when:
 *
 *     account status = active   AND   last activity <= ONLINE_WINDOW ago
 *
 * where last activity is taken from, in order of freshness:
 *   1. the live session of any of their browser tabs (written by *any*
 *      authenticated request — including the 15s shared Realtime poll, so it
 *      tracks an open, in-use tab rather than the moment of login);
 *   2. the newest audit_logs row for that user (existing activity data);
 *   3. users.last_login_at / last_login_ip (existing login timestamp).
 *
 * (2) and (3) also answer "last seen" for offline users, and become the primary
 * online signal only when the session handler is not file based (degraded mode).
 * Closing the browser, losing the network or simply going idle all stop the
 * session from advancing, so a user falls offline on their own.
 *
 * Nothing here exposes a session id, a session file name or an IP address, and
 * `touch()` can only ever write the *authenticated* user's own presence.
 */
class PresenceService
{
    /** A user with no activity for this long is offline. */
    public const ONLINE_WINDOW = 60;

    /** Bursts of API calls are normal — rewrite the session file at most this often. */
    private const TOUCH_THROTTLE = 10;

    /** Session files older than this are irrelevant to presence (skip before reading). */
    private const SCAN_MAX_AGE = 3600;

    /** Stat cap so a large shared temp directory can never slow a poll down. */
    private const SCAN_MAX_FILES = 800;

    /** Read cap once the cheap size/mtime filters have run. */
    private const SCAN_MAX_READS = 300;

    /**
     * Record "this user was active now" in the existing session.
     *
     * Called on every authenticated request (AuthMiddleware::requireAuth) and once
     * at login. Throttled so a page load firing a dozen requests writes the
     * session file once, which keeps the write volume negligible while still
     * staying far inside ONLINE_WINDOW.
     */
    public static function touch(int $userId, bool $force = false): void
    {
        if ($userId <= 0 || session_status() !== PHP_SESSION_ACTIVE) {
            return;
        }
        $now = time();
        $last = (int) ($_SESSION['presence_at'] ?? 0);
        if (!$force && $last > 0 && ($now - $last) < self::TOUCH_THROTTLE) {
            return;
        }
        $_SESSION['presence_uid'] = $userId;
        // Changing the timestamp is what makes PHP rewrite the session file
        // (session.lazy_write skips the write when nothing changed).
        $_SESSION['presence_at'] = $now;
    }

    /**
     * Presence for every user in a company (or just a subset).
     *
     * @param int   $companyId Tenant scope — never taken from the request body.
     * @param int[] $onlyIds   Optional id whitelist (the rows actually on screen).
     * @return array{window:int,users:array,session_backend:string,server_time:string,server_epoch_ms:int}
     */
    public static function snapshot(int $companyId, array $onlyIds = []): array
    {
        $onlyIds = array_values(array_unique(array_filter(
            array_map('intval', $onlyIds),
            static fn ($id) => $id > 0
        )));

        $params = [$companyId];
        $scope = '';
        if ($onlyIds) {
            $scope = ' AND u.id IN (' . implode(',', array_fill(0, count($onlyIds), '?')) . ')';
            $params = array_merge($params, $onlyIds);
        }

        $rows = DB::fetchAll(
            'SELECT u.id, u.status, u.last_login_at,
                    (SELECT MAX(a.created_at) FROM audit_logs a
                      WHERE a.user_id = u.id AND a.company_id = u.company_id) AS last_action_at
             FROM users u
             WHERE u.company_id = ? AND u.archived_at IS NULL' . $scope . '
             ORDER BY u.id',
            $params
        );

        $sessions = self::sessionActivity();
        $now = time();
        $window = self::ONLINE_WINDOW;
        $users = [];

        // The caller's own session file is truncated by PHP for the duration of this
        // request (it is written back at shutdown), so it cannot be read from disk —
        // but the caller is by definition active: this very request stamped
        // `presence_at` during AuthMiddleware::requireAuth().
        $selfId = Context::userId();
        $selfAt = session_status() === PHP_SESSION_ACTIVE ? (int) ($_SESSION['presence_at'] ?? 0) : 0;
        if ($selfAt <= 0) {
            $selfAt = $now;
        }

        foreach ($rows as $row) {
            $id = (int) $row['id'];
            // An inactive (or locked) account can never be online, whatever the
            // session says — account status and presence stay independent.
            $enabled = ((string) $row['status']) === 'active';

            $liveAt = $sessions !== null ? ($sessions['seen'][$id] ?? null) : null;
            if ($sessions !== null && $selfId !== null && $id === $selfId
                && ($liveAt === null || $selfAt > $liveAt)) {
                $liveAt = $selfAt;
            }
            $actionAt = self::epoch($row['last_action_at'] ?? null, $now);
            $loginAt = self::epoch($row['last_login_at'] ?? null, $now);

            $lastSeen = null;
            $source = null;
            foreach (['session' => $liveAt, 'activity' => $actionAt, 'login' => $loginAt] as $key => $candidate) {
                if ($candidate !== null && ($lastSeen === null || $candidate > $lastSeen)) {
                    $lastSeen = $candidate;
                    $source = $key;
                }
            }

            // With a file-based session backend the live session is the
            // authoritative signal; without one, fall back to existing DB activity
            // so the feature degrades instead of showing everybody offline.
            $signal = $sessions !== null ? $liveAt : ($actionAt ?? $loginAt);

            $users[] = [
                'id' => $id,
                'online' => $enabled && $signal !== null && ($now - $signal) <= $window,
                'last_seen_at' => $lastSeen === null ? null : date('Y-m-d H:i:s', $lastSeen),
                'last_seen_source' => $source,
            ];
        }

        return [
            'window' => $window,
            'users' => $users,
            'session_backend' => $sessions !== null ? 'files' : 'db-fallback',
            'server_time' => date('c'),
            'server_epoch_ms' => (int) round(microtime(true) * 1000),
        ];
    }

    /**
     * Last activity per user id, read from the live PHP session files.
     *
     * @return array{seen:array<int,int>}|null null when the session handler is not
     *         file based (or the directory is unreadable) → caller degrades to DB.
     */
    private static function sessionActivity(): ?array
    {
        if (session_module_name() !== 'files') {
            return null;
        }

        $dir = (string) session_save_path();
        if (str_contains($dir, ';')) {
            // "N;/path" or "2;N;/path" — the real path is the last segment.
            $parts = explode(';', $dir);
            $dir = (string) end($parts);
        }
        if (trim($dir) === '') {
            $dir = (string) sys_get_temp_dir();
        }
        if ($dir === '' || !is_dir($dir) || !is_readable($dir)) {
            return null;
        }

        $files = @glob(rtrim($dir, "/\\") . DIRECTORY_SEPARATOR . 'sess_*');
        if (!is_array($files)) {
            return null;
        }

        $now = time();
        $cutoff = $now - self::SCAN_MAX_AGE;
        $seen = [];
        $statted = 0;
        $read = 0;

        foreach ($files as $file) {
            if (++$statted > self::SCAN_MAX_FILES || $read >= self::SCAN_MAX_READS) {
                break;
            }
            $mtime = @filemtime($file);
            if (!$mtime || $mtime < $cutoff) {
                continue;
            }
            $size = @filesize($file);
            // 0 bytes = the session was started but nothing written
            // (session.lazy_write) or a concurrent request holds the lock. Either
            // way there is no usable signal, so don't spend a read on it.
            if (!is_int($size) || $size <= 0 || $size > 524288) {
                continue;
            }
            $data = @file_get_contents($file);
            if (!is_string($data) || $data === '') {
                continue;
            }
            $read++;
            if (!preg_match('/(?:presence_uid\|i:(\d+);)|(?:s:12:"presence_uid";i:(\d+);)/', $data, $m)) {
                continue;
            }
            $uid = (int) ($m[1] !== '' ? $m[1] : ($m[2] ?? 0));
            if ($uid <= 0) {
                continue;
            }
            // Several tabs for one user → the most recent session wins.
            if (!isset($seen[$uid]) || $mtime > $seen[$uid]) {
                $seen[$uid] = $mtime;
            }
        }

        return ['seen' => $seen];
    }

    /** DB datetime → unix seconds, ignoring invalid or future (clock-skewed) values. */
    private static function epoch(?string $value, int $now): ?int
    {
        if ($value === null || $value === '' || str_starts_with($value, '0000-00-00')) {
            return null;
        }
        $ts = strtotime($value);
        if ($ts === false) {
            return null;
        }
        return $ts > $now ? $now : $ts;
    }
}
