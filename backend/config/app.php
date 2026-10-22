<?php

$s = require __DIR__ . '/settings.php';

return [
    'name' => $s['name'] ?? 'seven12',
    'env' => $s['env'] ?? 'development',
    'debug' => !empty($s['debug']),
    'url' => rtrim((string) ($s['url'] ?? ''), '/'),
    'key' => $s['key'] ?? 'seven12-erp-local',
    'timezone' => $s['timezone'] ?? 'Africa/Nairobi',
    'session_name' => $s['session_name'] ?? 'ERPSESSID',
    'login_rate_limit' => (bool) ($s['login_rate_limit'] ?? false),
    'login_max_attempts' => (int) ($s['login_max_attempts'] ?? 5),
    'login_window_minutes' => (int) ($s['login_window_minutes'] ?? 15),
    'lock_minutes' => (int) ($s['lock_minutes'] ?? 15),
    'upload_max_kb' => (int) ($s['upload_max_kb'] ?? 2048),
    'allowed_image_mimes' => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
];
