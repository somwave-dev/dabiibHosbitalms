<?php

/**
 * Database connection — reads the single project DB from settings.php
 * Overrides (optional): DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS in .env
 */
require_once __DIR__ . '/../helpers/Env.php';

$backendDir = dirname(__DIR__);
Env::loadProject($backendDir);

$s = require __DIR__ . '/settings.php';
$dbSection = $s['db'] ?? [];
$connections = is_array($dbSection['connections'] ?? null) ? $dbSection['connections'] : [];

$envString = static function (string ...$keys): ?string {
    foreach ($keys as $key) {
        foreach ([getenv($key), $_ENV[$key] ?? null, $_SERVER[$key] ?? null] as $v) {
            if (is_string($v) && $v !== '') {
                return $v;
            }
        }
    }
    return null;
};

$profile = $envString('DB_CONNECTION')
    ?? (isset($dbSection['connection']) ? (string) $dbSection['connection'] : null)
    ?? 'look90';

if (!isset($connections[$profile]) || !is_array($connections[$profile])) {
    $profile = array_key_first($connections) ?: 'look90';
}

$row = $connections[$profile] ?? [];

$config = [
    'host' => $row['host'] ?? '127.0.0.1',
    'port' => (string) ($row['port'] ?? '3306'),
    'name' => $row['name'] ?? 'look90',
    'user' => $row['user'] ?? 'root',
    'pass' => $row['pass'] ?? '',
    'charset' => $row['charset'] ?? 'utf8mb4',
];

if (($v = $envString('DB_HOST')) !== null) {
    $config['host'] = $v;
}
if (($v = $envString('DB_PORT')) !== null) {
    $config['port'] = $v;
}
if (($v = $envString('DB_NAME', 'DB_DATABASE')) !== null) {
    $config['name'] = $v;
}
if (($v = $envString('DB_USER', 'DB_USERNAME')) !== null) {
    $config['user'] = $v;
}
if (($v = $envString('DB_PASS', 'DB_PASSWORD')) !== null) {
    $config['pass'] = $v;
}

return array_merge([
    'connection' => $profile,
    'db_profile' => $profile,
], $config);
