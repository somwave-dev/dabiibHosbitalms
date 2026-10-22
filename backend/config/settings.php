<?php

/**
 * Default app settings (safe to commit).
 * Secrets / overrides: settings.local.php or project-root .env
 */
$settings = [
    'name' => 'seven12  Pharmacy & Clinic',
    'env' => 'seven12',
    'debug' => true,
    'url' => '',
    'key' => 'seven12-erp-local',
    'timezone' => 'Africa/Mogadishu',
    'session_name' => 'ERP_Seven12',
    /** Set true on production if you want IP/username throttling and account lockouts. */
    'login_rate_limit' => false,
    'login_max_attempts' => 5,
    'login_window_minutes' => 15,
    'lock_minutes' => 15,
    'upload_max_kb' => 5120,
    /**
     * Optional host → profile map. Default connection is the live clinic /
     * pharmacy database `seven12` (the one with the real stock, sales and
     * customer data). The `look90` connection below is kept as the rollback /
     * inspection target for the old clothing-era copy.
     * DB_* in .env always wins when set.
     */
    'host_profiles' => [
        'look90.qanciye.somwavesolutions.com' => [
            'connection' => 'seven12',
            'name' => 'seven12  Pharmacy & Clinic',
            'session_name' => 'ERP_Seven12',
        ],
        'localhost' => [
            'connection' => 'seven12',
            'name' => 'seven12  Pharmacy & Clinic',
        ],
        '127.0.0.1' => [
            'connection' => 'seven12',
            'name' => 'seven12  Pharmacy & Clinic',
        ],
    ],
    /** Single DB connection for this project */
    'db' => [
        'connection' => 'seven12',
        'connections' => [
            'seven12' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'seven12',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
            /**
             * Reference / rollback only: the clothing-era copy. Several of its
             * tables have no PRIMARY KEY or AUTO_INCREMENT (partial dump
             * import), so it is never the default — see docs/SEVEN12-DATABASE.md.
             */
            'look90' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'look90',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
        ],
    ],
    /**
     * Real-time sync (see docs/REALTIME-SYNC.md).
     *
     * The stack is classic Apache + mod_php, so liveness comes from a cursor read
     * over `audit_logs.id` instead of a WebSocket server:
     *   • `sse`  → GET /api/v1/realtime/stream holds a text/event-stream open for
     *              `lifetime` seconds and pushes deltas as they commit. Each open
     *              stream occupies one Apache worker, so the lifetime stays short
     *              and the client reconnects (with its cursor) immediately after
     *              the `bye` frame. Set to false on hosts that buffer responses
     *              (or disable compression) — the client then polls instead.
     *   • `tick_ms`      → how often the stream re-checks for new rows.
     *   • `lifetime`     → max seconds one stream stays open (worker recycling).
     *   • `heartbeat`    → seconds between idle heartbeat frames.
     *   • `poll_ms`      → JSON fallback interval when SSE is unavailable.
     *   • `enrich`       → attach whitelisted foreign keys (patient_id, …) so the
     *                      browser can target one component instead of the page.
     *   • `filter_topics`→ hide module families the user cannot view.
     */
    'realtime' => [
        'enabled' => true,
        'sse' => true,
        'tick_ms' => 4000,
        'lifetime' => 30,
        'heartbeat' => 20,
        'poll_ms' => 10000,
        'batch' => 200,
        'enrich' => true,
        'filter_topics' => true,
    ],
];

$localFile = __DIR__ . '/settings.local.php';
if (is_file($localFile)) {
    $local = require $localFile;
    if (is_array($local)) {
        $settings = array_replace_recursive($settings, $local);
    }
}

if (PHP_SAPI !== 'cli') {
    $host = strtolower(trim(explode(':', (string) ($_SERVER['HTTP_HOST'] ?? ''))[0]));
    $profiles = $settings['host_profiles'] ?? [];
    if ($host !== '' && isset($profiles[$host]) && is_array($profiles[$host])) {
        $hp = $profiles[$host];
        if (!empty($hp['connection'])) {
            $conn = (string) $hp['connection'];
            $settings['env'] = $conn;
            $settings['db']['connection'] = $conn;
            $settings['db']['connection_from_host'] = true;
        }
        if (!empty($hp['name'])) {
            $settings['name'] = (string) $hp['name'];
        }
        if (!empty($hp['session_name'])) {
            $settings['session_name'] = (string) $hp['session_name'];
        }
    }
}

return $settings;
