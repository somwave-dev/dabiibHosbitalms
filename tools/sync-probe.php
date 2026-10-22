<?php

/**
 * End-to-end harness for the realtime sync bus:
 *   GET /api/v1/sync/changes    (JSON cursor poll)
 *   GET /api/v1/realtime/stream (Server-Sent Events)
 *
 *   php tools/sync-probe.php map [n]            catalogue dry-run over the last n audit rows (no HTTP)
 *   php tools/sync-probe.php topics             RBAC: which topics reach each canned permission set
 *   php tools/sync-probe.php setup              create the sync_probe user (password SyncProbe2026)
 *   php tools/sync-probe.php touch [entity] [action] [id]
 *   php tools/sync-probe.php poll               HTTP: baseline + delta + stale-cursor gap
 *   php tools/sync-probe.php stream             HTTP: SSE frames, with a write injected mid-stream
 *   php tools/sync-probe.php cleanup            remove the probe user + injected rows (idempotent)
 *   php tools/sync-probe.php verify             assert nothing was left behind (exit 1 if anything is)
 *
 * Read-only for the schema: no table, column or config is created. `setup`,
 * `touch` and `cleanup` only add/remove the throwaway `sync_probe` account and
 * app-assigned audit rows, so the live data is never touched.
 *
 * `poll` and `stream` log in over real HTTP, so each run adds `sync_probe` audit
 * rows (including LOGIN rows written under its own user id) and login attempts.
 * Run `cleanup` after them, then `verify` to prove the database is back.
 */

$root = dirname(__DIR__);
require $root . '/backend/helpers/Env.php';
Env::loadProject($root . '/backend');

$db = require $root . '/backend/config/database.php';
$pdo = new PDO(
    "mysql:host={$db['host']};port={$db['port']};dbname={$db['name']};charset=utf8mb4",
    $db['user'],
    $db['pass'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);

require $root . '/backend/helpers/Autoloader.php';
Autoloader::register($root . '/backend');
require $root . '/backend/helpers/DB.php';
DB::boot($db);
date_default_timezone_set('Africa/Mogadishu');

const PROBE_USER = 'sync_probe';
const PROBE_PASS = 'SyncProbe2026';
const COMPANY_ID = 1;
const BRANCH_ID = 1;
/** Where the app actually answers (XAMPP serves Apache on 8080 here). */
const API_BASE = 'http://localhost:8080/seven12/api/v1';

$mode = $argv[1] ?? 'map';

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** Impersonate a browser session so Context/AuthorizationService work. */
function fakeSession(array $permissions, ?int $branchId = BRANCH_ID): void
{
    $_SESSION = [
        'user' => ['id' => 1, 'company_id' => COMPANY_ID],
        'roles' => [],
        'permissions' => $permissions,
        'branch_ids' => [BRANCH_ID],
        'location_ids' => [1],
        'context' => [
            'company_id' => COMPANY_ID,
            'branch_id' => $branchId,
            'location_id' => 1,
        ],
    ];
}

/**
 * Inject an app-assigned audit row: allocating the id up front keeps the probe
 * idempotent and also works on a dump imported without AUTO_INCREMENT (see
 * docs/SEVEN12-DATABASE.md — `look90` is such a copy).
 */
function injectAudit(PDO $pdo, string $entity = 'product', string $action = 'UPDATE', ?int $entityId = 1): int
{
    $next = (int) $pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM audit_logs')->fetchColumn();
    // ip_address is the probe's marker: AuditService::log() always writes the
    // real remote address, so nothing the application writes can be confused
    // with (or deleted as) a probe row.
    $pdo->prepare(
        'INSERT INTO audit_logs (id, company_id, branch_id, user_id, action, entity_type, entity_id, ip_address, created_at)
         VALUES (?, ?, ?, 1, ?, ?, ?, "probe", NOW())'
    )->execute([$next, COMPANY_ID, BRANCH_ID, $action, $entity, $entityId]);
    return $next;
}

function cleanupInjected(PDO $pdo): int
{
    return (int) $pdo->exec('DELETE FROM audit_logs WHERE ip_address = "probe"');
}

/**
 * Everything one `poll` / `stream` run can leave behind. `cleanup` and `verify`
 * share it so they can never disagree on what "clean" means.
 *
 * The probe logs in over real HTTP, so AuthService writes LOGIN audit rows under
 * the probe user's *own* id with the real remote address — those carry no
 * `probe` marker, which is why they are counted separately (audit_logs.user_id
 * has no foreign key, so deleting the user would orphan them in the feed).
 *
 * `orphans` are rows that point at a user that no longer exists. The probe can
 * only create them by deleting its user too early, but they can also predate the
 * probe, so `verify` reports them without failing on them.
 */
function leftovers(PDO $pdo): array
{
    $one = static function (string $sql, array $params = []) use ($pdo): int {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    };
    $probeUser = 'SELECT id FROM users WHERE username = ?';
    $left = [
        'probe_audit' => $one('SELECT COUNT(*) FROM audit_logs WHERE ip_address = "probe"'),
        'probe_login_audit' => $one('SELECT COUNT(*) FROM audit_logs WHERE user_id IN (' . $probeUser . ')', [PROBE_USER]),
        'probe_user' => $one('SELECT COUNT(*) FROM users WHERE username = ?', [PROBE_USER]),
        'probe_login_attempts' => $one('SELECT COUNT(*) FROM login_attempts WHERE username = ?', [PROBE_USER]),
        'id0_audit' => $one('SELECT COUNT(*) FROM audit_logs WHERE id = 0'),
        'id0_login_attempts' => $one('SELECT COUNT(*) FROM login_attempts WHERE id = 0'),
        'orphan_roles' => $one('SELECT COUNT(*) FROM user_roles ur LEFT JOIN users u ON u.id = ur.user_id WHERE u.id IS NULL'),
        'orphan_branches' => $one('SELECT COUNT(*) FROM user_branches ub LEFT JOIN users u ON u.id = ub.user_id WHERE u.id IS NULL'),
        'orphan_locations' => $one('SELECT COUNT(*) FROM user_locations ul LEFT JOIN users u ON u.id = ul.user_id WHERE u.id IS NULL'),
    ];
    $left['probe_total'] = $left['probe_audit'] + $left['probe_login_audit'] + $left['probe_user']
        + $left['probe_login_attempts'] + $left['id0_audit'] + $left['id0_login_attempts'];
    $left['orphans'] = $left['orphan_roles'] + $left['orphan_branches'] + $left['orphan_locations'];
    return $left;
}

function assertLine(string $label, bool $ok, string $detail = ''): bool
{
    echo ($ok ? '  PASS ' : '  FAIL ') . $label . ($detail !== '' ? ' — ' . $detail : '') . "\n";
    return $ok;
}

/** Log in over real HTTP and return the Cookie header for later requests. */
function httpLogin(): string
{
    $headers = [];
    $ch = curl_init(API_BASE . '/auth/login');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode(['username' => PROBE_USER, 'password' => PROBE_PASS]),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Requested-With: XMLHttpRequest'],
        CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$headers) {
            $headers[] = trim($line);
            return strlen($line);
        },
        CURLOPT_TIMEOUT => 15,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    // Read Set-Cookie straight off the response: the cookie-jar file is only
    // flushed when this PHP process exits, which is too late to reuse it.
    $cookies = [];
    foreach ($headers as $line) {
        if (stripos($line, 'set-cookie:') !== 0) {
            continue;
        }
        $pair = explode(';', trim(substr($line, 11)))[0];
        $eq = strpos($pair, '=');
        if ($eq > 0) {
            $cookies[substr($pair, 0, $eq)] = substr($pair, $eq + 1);
        }
    }
    $header = [];
    foreach ($cookies as $name => $value) {
        $header[] = $name . '=' . $value;
    }
    $ok = $code === 200 && str_contains((string) $body, '"success":true');
    echo 'login http=' . $code . ' ok=' . ($ok ? 'yes' : 'no') . ' cookies=' . count($header) . "\n";
    return implode('; ', $header);
}

/** GET a JSON endpoint with the probe session; returns [status, decoded body]. */
function httpGet(string $path, string $cookie): array
{
    $ch = curl_init(API_BASE . $path);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_COOKIE => $cookie,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
        CURLOPT_TIMEOUT => 20,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, json_decode((string) $body, true) ?: []];
}

/* ------------------------------------------------------------------ *
 * Modes
 * ------------------------------------------------------------------ */

if ($mode === 'map') {
    fakeSession(['*']);
    $n = max(1, (int) ($argv[2] ?? 8));
    $head = RealtimeService::head(COMPANY_ID);

    echo "== catalogue: audit entity_type → family / topic / events ==\n";
    printf("  %-22s %-24s %-11s %-6s %s\n", 'entity_type', 'family', 'topic', 'rows', 'verbs seen');
    $types = $pdo->query('SELECT entity_type, COUNT(*) c FROM audit_logs GROUP BY entity_type ORDER BY entity_type')->fetchAll();
    $stmt = $pdo->prepare('SELECT DISTINCT action FROM audit_logs WHERE entity_type = ? ORDER BY action');
    foreach ($types as $t) {
        $stmt->execute([$t['entity_type']]);
        $verbs = array_map(static fn ($a) => RealtimeService::verb((string) $a), $stmt->fetchAll(PDO::FETCH_COLUMN));
        printf(
            "  %-22s %-24s %-11s %-6d %s\n",
            $t['entity_type'],
            RealtimeService::family((string) $t['entity_type']),
            RealtimeService::topic((string) $t['entity_type']),
            (int) $t['c'],
            implode(',', $verbs)
        );
    }

    echo "\n== delta since " . max(0, $head - $n) . " (head={$head}) ==\n";
    $delta = RealtimeService::changes(max(0, $head - $n));
    foreach ($delta['events'] as $e) {
        printf(
            "  #%-5d %-34s %-10s %s\n",
            $e['id'],
            $e['event'],
            $e['topic'],
            json_encode($e['scope'], JSON_UNESCAPED_UNICODE)
        );
    }
    echo '  cursor=' . $delta['cursor'] . ' head=' . $delta['head']
        . ' pending=' . var_export($delta['pending'], true)
        . ' topics=[' . implode(',', $delta['topics']) . "]\n";
    assertLine('cursor equals head when nothing is pending', $delta['cursor'] === $delta['head'] || $delta['pending']);
    assertLine('every event carries an event name + topic', count(array_filter($delta['events'], static fn ($e) => $e['event'] !== '' && $e['topic'] !== '')) === count($delta['events']));
    echo "\nbootstrap (client config): " . json_encode(RealtimeService::bootstrap()) . "\n";
    exit;
}

if ($mode === 'topics') {
    echo "== RBAC: topics reachable per permission set (realtime.filter_topics="
        . var_export((bool) RealtimeService::settings()['filter_topics'], true) . ") ==\n";
    $profiles = [
        'admin (*)' => ['*'],
        'clinic nurse' => ['patients.view', 'visits.view', 'appointments.view', 'prescriptions.view', 'pharmacy.view', 'laborders.view'],
        'cashier (pos)' => ['pos.use', 'customers.view'],
        'store keeper' => ['inventory.view', 'products.view', 'purchases.view'],
        'accountant' => ['accounting.view', 'money.view'],
        'no permissions' => [],
    ];
    foreach ($profiles as $name => $perms) {
        fakeSession($perms);
        $topics = RealtimeService::allowedTopics();
        printf("  %-16s → %s\n", $name, $topics === null ? '(all — filtering off)' : ('[' . implode(', ', $topics) . ']'));
    }

    // A clinic-only user must never receive catalog/sales noise, even though the
    // rows are in the same company.
    fakeSession(['patients.view', 'visits.view']);
    $delta = RealtimeService::changes(0);
    $leaked = array_values(array_unique(array_filter(
        array_column($delta['events'], 'topic'),
        static fn ($t) => !in_array($t, ['clinic'], true)
    )));
    echo "\n  clinic-only delta over 'since=0': " . count($delta['events']) . ' events, cursor='
        . $delta['cursor'] . ' pending=' . var_export($delta['pending'], true) . "\n";
    assertLine('no non-clinic topics leak to a clinic-only user', $leaked === [], 'leaked: ' . implode(',', $leaked));
    assertLine('cursor still advances over filtered rows', $delta['cursor'] > 0 && $delta['events'] === [] ? true : $delta['cursor'] > 0);
    exit;
}

if ($mode === 'setup') {
    // id=0 artifacts from earlier probe runs are swept first: on a schema that
    // imports without AUTO_INCREMENT a hand-allocated id could otherwise collide.
    $pdo->exec('DELETE FROM audit_logs WHERE id = 0');
    $pdo->exec('DELETE FROM login_attempts WHERE id = 0');
    $hash = password_hash(PROBE_PASS, PASSWORD_DEFAULT);
    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $stmt->execute([PROBE_USER]);
    $id = (int) $stmt->fetchColumn();
    if ($id > 0) {
        $pdo->prepare('UPDATE users SET password_hash = ?, status = "active", failed_attempts = 0, locked_until = NULL WHERE id = ?')
            ->execute([$hash, $id]);
    } else {
        $id = (int) $pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM users')->fetchColumn();
        $pdo->prepare('DELETE FROM users WHERE id = 0 OR username = ?')->execute([PROBE_USER]);
        $pdo->prepare(
            'INSERT INTO users (id, company_id, username, full_name, password_hash, status, privilege_mode, default_branch_id, default_location_id)
             VALUES (?, ?, ?, "Sync Probe", ?, "active", "role", ?, ?)'
        )->execute([$id, COMPANY_ID, PROBE_USER, $hash, BRANCH_ID, 1]);
        // Admin role: company-wide visibility, so the probe sees the whole feed.
        $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, 1)')->execute([$id]);
    }
    echo "probe user id={$id} password=" . PROBE_PASS . " (role 1)\n";
    exit;
}

if ($mode === 'touch') {
    $entity = $argv[2] ?? 'appointment';
    $action = strtoupper($argv[3] ?? 'CREATE');
    $entityId = isset($argv[4]) ? (int) $argv[4] : 0;
    if ($entityId <= 0) {
        $table = RealtimeService::family($entity);
        $candidates = ['appointments' => 'id', 'visits' => 'id', 'prescriptions' => 'id', 'patients' => 'id', 'products' => 'id'];
        $table = ['appointment' => 'appointments', 'visit' => 'visits', 'prescription' => 'prescriptions', 'patient' => 'patients'][$table] ?? 'products';
        $entityId = (int) $pdo->query('SELECT COALESCE(MIN(id), 0) FROM ' . $table)->fetchColumn();
    }
    $id = injectAudit($pdo, $entity, $action, $entityId);
    fakeSession(['*']);
    $scope = RealtimeService::scope($entity, $entityId, COMPANY_ID);
    echo "injected audit #{$id} {$action} {$entity}#{$entityId}"
        . ' → event=' . RealtimeService::eventName($entity, $action)
        . ' scope=' . json_encode($scope, JSON_UNESCAPED_UNICODE) . "\n";
    exit;
}

/* ------------------------------------------------------------------ *
 * HTTP modes (need `setup` first)
 * ------------------------------------------------------------------ */

function probeUserMissing(PDO $pdo): bool
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM users WHERE username = ?');
    $stmt->execute([PROBE_USER]);
    return (int) $stmt->fetchColumn() === 0;
}

/** First appointment (a real parent row, so scope enrichment has something to walk). */
function sampleAppointmentId(PDO $pdo): array
{
    $row = $pdo->query('SELECT id, patient_id FROM appointments ORDER BY id LIMIT 1')->fetch();
    if ($row) {
        return [(int) $row['id'], (int) ($row['patient_id'] ?? 0)];
    }
    $row = $pdo->query('SELECT id FROM products ORDER BY id LIMIT 1')->fetch();
    return [(int) ($row['id'] ?? 0), 0];
}

if ($mode === 'poll') {
    if (probeUserMissing($pdo)) {
        fwrite(STDERR, "run `php tools/sync-probe.php setup` first\n");
        exit(1);
    }
    echo "== /sync/changes over HTTP (" . API_BASE . ") ==\n";
    $cookie = httpLogin();
    if ($cookie === '') {
        exit(1);
    }

    [$code, $base] = httpGet('/sync/changes', $cookie);
    $b = $base['data'] ?? [];
    assertLine('baseline returns 200', $code === 200, 'http=' . $code);
    assertLine('baseline replays nothing', ($b['events'] ?? null) === [], 'events=' . count($b['events'] ?? []));
    assertLine('baseline cursor == head', (int) ($b['cursor'] ?? -1) === (int) ($b['head'] ?? -2));
    assertLine('server advertises the realtime config', ($b['realtime']['poll_ms'] ?? 0) > 0, json_encode($b['realtime'] ?? null));
    assertLine('legacy keys kept', array_key_exists('topics', $b) && array_key_exists('events', $b) && array_key_exists('unread', $b));

    [$appointmentId, $patientId] = sampleAppointmentId($pdo);
    $auditId = injectAudit($pdo, 'appointment', 'CREATE', $appointmentId);
    echo "  injected audit #{$auditId} (appointment#{$appointmentId}, patient#{$patientId})\n";

    [$code, $delta] = httpGet('/sync/changes?since=' . (int) $b['cursor'], $cookie);
    $d = $delta['data'] ?? [];
    $hit = null;
    foreach ($d['events'] ?? [] as $e) {
        if ((int) $e['id'] === $auditId) {
            $hit = $e;
        }
    }
    assertLine('delta contains the concurrent write', $hit !== null, 'http=' . $code);
    if ($hit) {
        assertLine('event name is appointment.created', $hit['event'] === 'appointment.created', (string) $hit['event']);
        assertLine('topic is clinic', $hit['topic'] === 'clinic', (string) $hit['topic']);
        assertLine('scope carries patient_id', (int) ($hit['scope']['patient_id'] ?? 0) === $patientId, json_encode($hit['scope']));
        assertLine('entity_id is the appointment', (int) $hit['entity_id'] === $appointmentId);
    }
    assertLine('cursor advanced past the write', (int) ($d['cursor'] ?? 0) >= $auditId);

    [$code, $filtered] = httpGet('/sync/changes?since=' . (int) $b['cursor'] . '&topics=catalog', $cookie);
    $topics = array_column($filtered['data']['events'] ?? [], 'topic');
    assertLine('topics= allowlist suppresses other families', !in_array('clinic', $topics, true), json_encode($topics));
    assertLine('allowlisted request still advances the cursor', (int) ($filtered['data']['cursor'] ?? 0) >= $auditId);

    [$code, $stale] = httpGet('/sync/changes?since=0', $cookie);
    $expectGap = (int) $b['head'] > 2000;
    assertLine('stale cursor is reported as gap', (bool) ($stale['data']['gap'] ?? false) === $expectGap, 'gap=' . var_export($stale['data']['gap'] ?? null, true));
    exit;
}

if ($mode === 'stream') {
    if (probeUserMissing($pdo)) {
        fwrite(STDERR, "run `php tools/sync-probe.php setup` first\n");
        exit(1);
    }
    echo "== /realtime/stream over HTTP (SSE) ==\n";
    $cookie = httpLogin();
    if ($cookie === '') {
        exit(1);
    }
    $url = parse_url(API_BASE);
    $host = (string) $url['host'];
    $port = (int) ($url['port'] ?? 80);
    $prefix = rtrim((string) $url['path'], '/');
    [$appointmentId, $patientId] = sampleAppointmentId($pdo);

    // Raw socket, not curl: SSE must be read *as it is flushed*, and curl would
    // hand us the whole body only when the stream closes.
    $fp = @fsockopen($host, $port, $errno, $errstr, 5);
    if (!$fp) {
        fwrite(STDERR, "connect failed: {$errno} {$errstr}\n");
        exit(1);
    }
    stream_set_timeout($fp, 3);
    fwrite(
        $fp,
        "GET {$prefix}/realtime/stream?lifetime=6&tick_ms=400&heartbeat=2 HTTP/1.1\r\n"
        . "Host: {$host}:{$port}\r\n"
        . "Cookie: {$cookie}\r\n"
        . "Accept: text/event-stream\r\n"
        . "Cache-Control: no-cache\r\n"
        . "Connection: close\r\n\r\n"
    );

    $headers = '';
    $headersDone = false;
    $frame = [];
    $frames = [];
    $injected = null;
    $deadline = time() + 25;

    while (!feof($fp) && time() < $deadline) {
        $line = fgets($fp, 8192);
        if ($line === false) {
            if (feof($fp)) {
                break;
            }
            continue;   // read timeout: keep waiting until the deadline
        }
        if (!$headersDone) {
            $headers .= $line;
            if (trim($line) === '') {
                $headersDone = true;
            }
            continue;
        }
        if (trim($line) === '') {
            if ($frame) {
                $frames[] = $frame;
                $frame = [];
            }
            $lastEvent = $frames ? (string) ($frames[count($frames) - 1]['event'] ?? '') : '';
            if ($injected === null && $lastEvent === 'changes') {
                // A colleague books an appointment while this stream is open.
                $injected = injectAudit($pdo, 'appointment', 'CREATE', $appointmentId);
                echo "  ... injected audit #{$injected} mid-stream (appointment#{$appointmentId})\n";
            }
            continue;
        }
        if (str_starts_with($line, ':')) {
            $frame['comment'] = trim($line);
            continue;
        }
        if (preg_match('/^([A-Za-z]+):\s?(.*)$/', trim($line), $m)) {
            $frame[strtolower($m[1])] = $m[2];
        }
    }
    fclose($fp);

    $payloads = [];
    foreach ($frames as $f) {
        if (isset($f['data'])) {
            $payloads[] = json_decode((string) $f['data'], true) ?: [];
        }
    }
    $json = json_encode($payloads);
    $eventFrames = array_values(array_filter($frames, static fn ($f) => isset($f['event'])));
    $first = $eventFrames[0] ?? [];
    echo '  frames=' . count($frames) . ' ['
        . implode(',', array_map(static fn ($f) => (string) ($f['event'] ?? (isset($f['retry']) ? 'retry' : 'comment')), $frames)) . "]\n";
    assertLine('stream answers 200', str_contains($headers, '200 OK'), trim((string) strtok($headers, "\r\n")));
    assertLine('content-type is text/event-stream', stripos($headers, 'text/event-stream') !== false);
    assertLine('no compression header (frames stay flushable)', stripos($headers, 'content-encoding') === false);
    assertLine('retry hint was sent', (string) ($frames[0]['retry'] ?? '') !== '', 'retry=' . (string) ($frames[0]['retry'] ?? 'none'));
    assertLine('first event frame is a changes frame', ($first['event'] ?? '') === 'changes', (string) ($first['event'] ?? ''));
    assertLine('baseline frame has no events', ($payloads[0]['events'] ?? null) === []);
    assertLine('stream reports a head cursor', (int) ($payloads[0]['cursor'] ?? -1) >= 0);
    assertLine('injected write arrived as a frame', $injected !== null && str_contains($json, 'appointment.created'), 'audit=' . var_export($injected, true));
    if ($injected !== null) {
        assertLine('pushed frame carries the audit id', str_contains($json, '"id":' . $injected));
        assertLine('pushed frame carries patient scope', $patientId > 0 ? str_contains($json, '"patient_id":' . $patientId) : true);
        assertLine('pushed frame carries the unread count', str_contains($json, '"unread":'));
        assertLine('event id equals the cursor', (bool) array_filter($frames, static fn ($f) => (int) ($f['id'] ?? 0) === $injected));
    }
    assertLine('stream said goodbye at its lifetime', ($frames[count($frames) - 1]['event'] ?? '') === 'bye');

    // Resume path: a write that lands while we are disconnected must arrive in
    // the very first frame of the reconnect (Last-Event-ID), never be skipped.
    if ($injected !== null) {
        $missed = injectAudit($pdo, 'appointment', 'UPDATE', $appointmentId);
        $fp2 = @fsockopen($host, $port, $errno, $errstr, 5);
        if (!$fp2) {
            assertLine('reconnect stream opened', false, "{$errno} {$errstr}");
        } else {
            stream_set_timeout($fp2, 5);
            fwrite(
                $fp2,
                "GET {$prefix}/realtime/stream?lifetime=2&tick_ms=300&heartbeat=2 HTTP/1.1\r\n"
                . "Host: {$host}:{$port}\r\n"
                . "Cookie: {$cookie}\r\n"
                . "Last-Event-ID: {$injected}\r\n"
                . "Accept: text/event-stream\r\n"
                . "Connection: close\r\n\r\n"
            );
            $data = '';
            $deadline2 = time() + 12;
            while (!feof($fp2) && time() < $deadline2) {
                $line = fgets($fp2, 8192);
                if ($line === false) {
                    if (feof($fp2)) {
                        break;
                    }
                    continue;
                }
                if (str_starts_with($line, 'data:')) {
                    $data = trim(substr($line, 5));
                    break;
                }
            }
            fclose($fp2);
            echo '  reconnect with Last-Event-ID=' . $injected . ' (write #' . $missed . " happened while away)\n";
            assertLine('reconnect framed the missed write', str_contains($data, '"id":' . $missed));
            assertLine('reconnect did not report a gap', !str_contains($data, '"gap":true'));
        }
    }
    exit;
}

if ($mode === 'cleanup') {
    // Resolve the throwaway account first: its own HTTP logins wrote audit rows
    // under that user id with the real remote address (no `probe` marker), so they
    // are removed by user id rather than by marker.
    $probeUserId = 0;
    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $stmt->execute([PROBE_USER]);
    $probeUserId = (int) $stmt->fetchColumn();

    $rows = cleanupInjected($pdo);
    $loginRows = 0;
    if ($probeUserId > 0) {
        $stmt = $pdo->prepare('DELETE FROM audit_logs WHERE user_id = ?');
        $stmt->execute([$probeUserId]);
        $loginRows = $stmt->rowCount();
    }
    // The FKs cascade on MySQL, but the explicit deletes keep cleanup correct on a
    // dump that was imported without foreign keys (e.g. `look90`).
    foreach (['user_roles', 'user_branches', 'user_locations'] as $table) {
        $pdo->prepare("DELETE FROM {$table} WHERE user_id IN (SELECT id FROM users WHERE username = ?)")->execute([PROBE_USER]);
    }
    $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([PROBE_USER]);
    $pdo->prepare('DELETE FROM users WHERE username = ?')->execute([PROBE_USER]);
    $zeroAudit = (int) $pdo->exec('DELETE FROM audit_logs WHERE id = 0');
    $zeroAttempts = (int) $pdo->exec('DELETE FROM login_attempts WHERE id = 0');

    $left = leftovers($pdo);
    echo 'removed injected_audit=' . $rows . ' probe_login_audit=' . $loginRows
        . ' probe_user=' . ($probeUserId > 0 ? 1 : 0)
        . ' id0_artifacts=' . ($zeroAudit + $zeroAttempts) . "\n";
    echo 'left behind: ' . json_encode([
        'probe_total' => $left['probe_total'],
        'probe_user' => $left['probe_user'],
        'probe_audit' => $left['probe_audit'],
        'probe_login_audit' => $left['probe_login_audit'],
        'probe_login_attempts' => $left['probe_login_attempts'],
        'orphans' => $left['orphans'],
    ], JSON_UNESCAPED_UNICODE) . "\n";
    exit($left['probe_total'] === 0 ? 0 : 1);
}

if ($mode === 'verify') {
    echo "== verify: nothing left behind by a probe run ==\n";
    $left = leftovers($pdo);
    $ok = true;
    $ok = assertLine('no probe-tagged audit rows', $left['probe_audit'] === 0, 'found ' . $left['probe_audit']) && $ok;
    $ok = assertLine('no audit rows written by the probe user', $left['probe_login_audit'] === 0, 'found ' . $left['probe_login_audit']) && $ok;
    $ok = assertLine('the sync_probe account is gone', $left['probe_user'] === 0, 'found ' . $left['probe_user']) && $ok;
    $ok = assertLine('no login attempts for sync_probe', $left['probe_login_attempts'] === 0, 'found ' . $left['probe_login_attempts']) && $ok;
    $ok = assertLine('no id=0 audit / attempt artifacts', $left['id0_audit'] + $left['id0_login_attempts'] === 0, 'found ' . ($left['id0_audit'] + $left['id0_login_attempts'])) && $ok;
    if ($left['orphans'] > 0) {
        // Reported, never asserted: an orphan can predate the probe and therefore
        // must not be blamed on it (or hidden by it).
        echo '  WARN orphan grant rows (roles=' . $left['orphan_roles'] . ' branches=' . $left['orphan_branches']
            . ' locations=' . $left['orphan_locations'] . ") — not a probe artifact, worth a look\n";
    }
    echo $ok ? "clean — the database is back to its pre-probe state\n" : "dirty — run `php tools/sync-probe.php cleanup`\n";
    exit($ok ? 0 : 1);
}

fwrite(STDERR, "unknown mode: {$mode}\n");
exit(1);

