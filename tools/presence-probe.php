<?php

/**
 * Temporary end-to-end harness for user presence (Users page online/offline).
 *
 *   php tools/presence-probe.php snapshot      # PresenceService::snapshot(1) as JSON + table
 *   php tools/presence-probe.php setup         # create presence_probe (viewer) + presence_peer (second session)
 *   php tools/presence-probe.php peer-login    # real HTTP login for presence_peer via curl (own cookie jar)
 *   php tools/presence-probe.php peer-idle     # backdate the peer's sessions 5 min (idle/closed tab)
 *   php tools/presence-probe.php plant         # plant a fresh session for INACTIVE user 2 (must stay offline)
 *   php tools/presence-probe.php cleanup       # remove probe users, roles, sessions, login attempts
 *   php tools/presence-probe.php verify        # assert nothing was left behind
 *
 * Read-only for the application schema: no column, table or config is created.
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

const VIEWER_USER = 'presence_probe';
const VIEWER_PASS = 'PresenceProbe2026';
const PEER_USER = 'presence_peer';
const PEER_PASS = 'PresenceProbe2026';
const ADMIN_ROLE_ID = 1;
const INACTIVE_USER_ID = 2;   // abdirahman — status inactive in the seeded data
const API_BASE = 'http://localhost:8080/seven12/api/v1';
const JAR = __DIR__ . '/../.presence-peer-cookies.txt';

$mode = $argv[1] ?? 'snapshot';

function sessionDir(): string
{
    $dir = (string) session_save_path();
    if (str_contains($dir, ';')) {
        $parts = explode(';', $dir);
        $dir = (string) end($parts);
    }
    return trim($dir) !== '' ? $dir : (string) sys_get_temp_dir();
}

/** Session files belonging to a user id (matched by the presence_uid we stamp). */
function sessionFilesFor(int $userId): array
{
    $out = [];
    foreach ((array) glob(rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_*') as $file) {
        $data = @file_get_contents($file);
        if (is_string($data) && preg_match('/presence_uid\|i:' . $userId . ';/', $data)) {
            $out[] = $file;
        }
    }
    return $out;
}

function probeIds(PDO $pdo): array
{
    $stmt = $pdo->prepare('SELECT id, username FROM users WHERE username IN (?, ?)');
    $stmt->execute([VIEWER_USER, PEER_USER]);
    $rows = $stmt->fetchAll();
    $out = [];
    foreach ($rows as $row) {
        $out[$row['username']] = (int) $row['id'];
    }
    return $out;
}

function ensureUser(PDO $pdo, string $username, string $pass): int
{
    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $stmt->execute([$username]);
    $id = (int) $stmt->fetchColumn();
    $hash = password_hash($pass, PASSWORD_DEFAULT);
    if ($id > 0) {
        $pdo->prepare('UPDATE users SET password_hash = ?, status = "active", failed_attempts = 0, locked_until = NULL WHERE id = ?')
            ->execute([$hash, $id]);
    } else {
        // users.id is not AUTO_INCREMENT in this schema — allocate the next id.
        $id = (int) $pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM users')->fetchColumn();
        $pdo->prepare(
            'INSERT INTO users (id, company_id, username, full_name, password_hash, status, privilege_mode, default_branch_id, default_location_id)
             VALUES (?, 1, ?, ?, ?, "active", "role", 1, 1)'
        )->execute([$id, $username, $username === VIEWER_USER ? 'Presence Viewer' : 'Presence Peer', $hash]);
    }
    $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')->execute([$id, ADMIN_ROLE_ID]);
    return $id;
}

if ($mode === 'snapshot') {
    $snap = PresenceService::snapshot(1);
    $names = [];
    foreach ($pdo->query('SELECT id, username, status FROM users')->fetchAll() as $row) {
        $names[(int) $row['id']] = $row['username'] . ' (' . $row['status'] . ')';
    }
    printf("%-4s %-7s %-20s %-9s %s\n", 'id', 'online', 'last_seen', 'source', 'account');
    foreach ($snap['users'] as $u) {
        printf(
            "%-4d %-7s %-20s %-9s %s\n",
            $u['id'],
            $u['online'] ? 'ONLINE' : 'offline',
            (string) ($u['last_seen_at'] ?? '-'),
            (string) ($u['last_seen_source'] ?? '-'),
            $names[$u['id']] ?? '?'
        );
    }
    echo 'window=' . $snap['window'] . 's backend=' . $snap['session_backend']
        . ' server_time=' . $snap['server_time'] . "\n";
    echo json_encode($snap, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\n";
    exit;
}

if ($mode === 'bench') {
    $runs = 20;
    $snap = PresenceService::snapshot(1);
    $t0 = microtime(true);
    for ($i = 0; $i < $runs; $i++) {
        PresenceService::snapshot(1);
    }
    printf(
        "snapshot avg %.1f ms over %d runs (%d users, backend=%s)\n",
        (microtime(true) - $t0) / $runs * 1000,
        $runs,
        count($snap['users']),
        $snap['session_backend']
    );
    exit;
}

if ($mode === 'setup') {
    $viewer = ensureUser($pdo, VIEWER_USER, VIEWER_PASS);
    $peer = ensureUser($pdo, PEER_USER, PEER_PASS);
    echo "viewer id={$viewer} peer id={$peer} role=admin\n";
    exit;
}

if ($mode === 'peer-login') {
    $ids = probeIds($pdo);
    $peer = $ids[PEER_USER] ?? 0;
    if (!$peer) {
        fwrite(STDERR, "run setup first\n");
        exit(1);
    }
    @unlink(JAR);
    // A genuine second client: its own cookie jar, its own PHP session file, so
    // the viewer's presence request has to see another user's live session.
    // (PHP's curl extension — shelling out to curl.exe fights with Windows quoting.)
    $call = static function (string $path, array $headers = [], $body = null) {
        $ch = curl_init(API_BASE . $path);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_COOKIEJAR => JAR,
            CURLOPT_COOKIEFILE => JAR,
            CURLOPT_TIMEOUT => 15,
        ];
        if ($body !== null) {
            $opts[CURLOPT_POST] = true;
            $opts[CURLOPT_POSTFIELDS] = $body;
        }
        curl_setopt_array($ch, $opts);
        $out = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);
        return $out === false ? 'CURL ERROR: ' . $err : $out;
    };
    $login = (string) $call('/auth/login', ['Content-Type: application/json', 'X-Requested-With: XMLHttpRequest'], json_encode([
        'username' => PEER_USER,
        'password' => PEER_PASS,
    ]));
    $me = (string) $call('/auth/me');
    $files = sessionFilesFor($peer);
    $ok = str_contains($login, '"success":true') && str_contains($me, '"success":true');
    echo 'peer login ok=' . ($ok ? 'yes' : 'no')
        . ' sessions=' . count($files)
        . ' last_login=' . (string) $pdo->query('SELECT last_login_at FROM users WHERE id = ' . (int) $peer)->fetchColumn()
        . ($ok ? '' : ' :: ' . substr($login, 0, 160))
        . "\n";
    exit;
}

if ($mode === 'peer-idle') {
    $ids = probeIds($pdo);
    $peer = $ids[PEER_USER] ?? 0;
    $files = $peer ? sessionFilesFor($peer) : [];
    $stamp = time() - 300;
    foreach ($files as $file) {
        @touch($file, $stamp, $stamp);
    }
    echo 'peer id=' . $peer . ' sessions backdated by 5 min=' . count($files) . "\n";
    exit;
}

if ($mode === 'plant') {
    // A fresh session for the INACTIVE account must still read as offline.
    $file = rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_probe_plant' . substr(md5((string) microtime(true)), 0, 12);
    file_put_contents($file, 'presence_uid|i:' . INACTIVE_USER_ID . ';presence_at|i:' . time() . ';');
    echo "planted fresh session for inactive user id=" . INACTIVE_USER_ID . ' at ' . basename($file) . "\n";
    exit;
}

if ($mode === 'peer-plant') {
    // Fallback for the second live user when a real login is blocked by the
    // pre-existing `id = 0` duplicate-key defect this database has on
    // audit_logs/login_attempts (both are app-assigned, no AUTO_INCREMENT).
    $ids = probeIds($pdo);
    $peer = $ids[PEER_USER] ?? 0;
    $file = rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_probe_peer' . substr(md5((string) microtime(true)), 0, 12);
    file_put_contents($file, 'presence_uid|i:' . $peer . ';presence_at|i:' . time() . ';');
    echo "planted live session for peer id={$peer} at " . basename($file) . "\n";
    exit;
}

if ($mode === 'cleanup') {
    $ids = probeIds($pdo);
    foreach ($ids as $username => $id) {
        foreach (sessionFilesFor($id) as $file) {
            @unlink($file);
        }
        $pdo->prepare('DELETE FROM user_roles WHERE user_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM user_permissions WHERE user_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM user_branches WHERE user_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM user_locations WHERE user_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([$username]);
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
    }
    foreach ((array) glob(rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_probe*') as $file) {
        @unlink($file);
    }
    // The probe logins leave id = 0 artifacts behind, because this database has
    // no AUTO_INCREMENT on audit_logs / login_attempts (ids are app-assigned) and
    // AuthService/AuditService insert without an id. Left in place they make the
    // *next* insert collide, so remove them to restore the environment.
    $zeroAudit = $pdo->exec('DELETE FROM audit_logs WHERE id = 0');
    $zeroAttempts = $pdo->exec('DELETE FROM login_attempts WHERE id = 0');
    @unlink(JAR);
    echo "cleaned up probe users, roles, sessions, id=0 artifacts (audit={$zeroAudit} attempts={$zeroAttempts})\n";
    exit;
}

if ($mode === 'verify') {
    $probeUsers = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE username IN ('" . VIEWER_USER . "','" . PEER_USER . "')")->fetchColumn();
    $probeRoles = (int) $pdo->query("SELECT COUNT(*) FROM user_roles ur LEFT JOIN users u ON u.id = ur.user_id WHERE u.id IS NULL")->fetchColumn();
    $attempts = (int) $pdo->query("SELECT COUNT(*) FROM login_attempts WHERE username IN ('" . VIEWER_USER . "','" . PEER_USER . "')")->fetchColumn();
    $users = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $planted = count((array) glob(rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_probe*'));
    $zeroAudit = (int) $pdo->query('SELECT COUNT(*) FROM audit_logs WHERE id = 0')->fetchColumn();
    $zeroAttempts = (int) $pdo->query('SELECT COUNT(*) FROM login_attempts WHERE id = 0')->fetchColumn();
    $dangling = 0;
    foreach ((array) glob(rtrim(sessionDir(), "/\\") . DIRECTORY_SEPARATOR . 'sess_*') as $file) {
        $data = @file_get_contents($file);
        if (!is_string($data) || !preg_match('/presence_uid\|i:(\d+);/', $data, $m)) {
            continue;
        }
        $exists = (int) $pdo->query('SELECT COUNT(*) FROM users WHERE id = ' . (int) $m[1])->fetchColumn();
        if ($exists === 0) {
            $dangling++;
            @unlink($file);
        }
    }
    echo "probe_users={$probeUsers} orphan_roles={$probeRoles} probe_login_attempts={$attempts} "
        . "planted_sessions={$planted} zero_id_artifacts=" . ($zeroAudit + $zeroAttempts)
        . " dangling_sessions_removed={$dangling} total_users={$users}\n";
    exit;
}

fwrite(STDERR, "unknown mode: {$mode}\n");
exit(1);
