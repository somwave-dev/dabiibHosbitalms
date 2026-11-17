<?php

/**
 * Default app settings (safe to commit).
 * Secrets / overrides: settings.local.php or project-root .env
 */
$settings = [
    'name' => 'Daryeel Hospital',
    'env' => 'daryeel_hospital',
    'debug' => true,
    'url' => '',
    'key' => 'dabiib-hospital-lms-local',
    'timezone' => 'Africa/Mogadishu',
    'session_name' => 'ERP_Daryeel_Hospital',
    /** Set true on production if you want IP/username throttling and account lockouts. */
    'login_rate_limit' => false,
    'login_max_attempts' => 5,
    'login_window_minutes' => 15,
    'lock_minutes' => 15,
    'upload_max_kb' => 5120,
    /**
     * Host → hospital profile. Each hostname maps to exactly one DB connection
     * and its own session cookie name so logins/data never mix between hospitals.
     * CLI / cron: set DB_CONNECTION in .env (daryeel_hospital | weylow_hospital | alla_aamin_hospital | idamn_pharmacy).
     * DB_* in .env overrides host/port/user/pass for the active profile only.
     */
    'host_profiles' => [
        'daryeel-hospital.local' => [
            'connection' => 'daryeel_hospital',
            'name' => 'Daryeel Hospital',
            'session_name' => 'ERP_Daryeel_Hospital',
        ],
        'weylow-hospital.local' => [
            'connection' => 'weylow_hospital',
            'name' => 'Weylow Hospital',
            'session_name' => 'ERP_Weylow_Hospital',
        ],
        'alla-aamin-hospital.local' => [
            'connection' => 'alla_aamin_hospital',
            'name' => 'Alla Aamin Hospital',
            'session_name' => 'ERP_Alla_Aamin_Hospital',
        ],
        'idamn-pharmacy.local' => [
            'connection' => 'idamn_pharmacy',
            'name' => 'Idamn Pharmacy',
            'session_name' => 'ERP_Idamn_Pharmacy',
        ],
        'localhost' => [
            'connection' => 'daryeel_hospital',
            'name' => 'Daryeel Hospital',
            'session_name' => 'ERP_Daryeel_Hospital',
        ],
        '127.0.0.1' => [
            'connection' => 'daryeel_hospital',
            'name' => 'Daryeel Hospital',
            'session_name' => 'ERP_Daryeel_Hospital',
        ],
    ],
    /** Hospital DB connections — one schema per hospital, never shared */
    'db' => [
        'connection' => 'daryeel_hospital',
        'connections' => [
            'daryeel_hospital' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'Daryeel_Hospital',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
            'weylow_hospital' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'Weylow_Hospital',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
            'alla_aamin_hospital' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'Alla_Aamin_Hospital',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
            'idamn_pharmacy' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'idamn_pharmacy',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
            /** Legacy profiles (other deployments); not used unless DB_CONNECTION is set */
            'seven12' => [
                'host' => '127.0.0.1',
                'port' => '3306',
                'name' => 'seven12',
                'user' => 'root',
                'pass' => '',
                'charset' => 'utf8mb4',
            ],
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
