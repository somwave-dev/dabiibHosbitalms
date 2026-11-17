<?php

declare(strict_types=1);

/**
 * Hubi connections-ka site kasta — mid walba database u gaar ah.
 *
 *   php tools/hospital-connections-check.php
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "CLI only\n");
    exit(1);
}

$root = dirname(__DIR__);
$backend = $root . '/backend';
require_once $backend . '/helpers/Env.php';
Env::loadProject($backend);

$s = require $backend . '/config/settings.php';
$connections = $s['db']['connections'] ?? [];
$hospitals = [
    'daryeel_hospital' => 'Daryeel Hospital',
    'weylow_hospital' => 'Weylow Hospital',
    'alla_aamin_hospital' => 'Alla Aamin Hospital',
    'idamn_pharmacy' => 'Idamn Pharmacy',
];

$fail = 0;
foreach ($hospitals as $key => $label) {
    $row = $connections[$key] ?? null;
    if (!is_array($row)) {
        echo "[KHALAD] {$label}: profile '{$key}' ma jiro settings.php\n";
        $fail++;
        continue;
    }
    $name = (string) ($row['name'] ?? '');
    $host = (string) ($row['host'] ?? '127.0.0.1');
    $port = (string) ($row['port'] ?? '3306');
    $user = (string) ($row['user'] ?? 'root');
    $pass = (string) ($row['pass'] ?? '');
    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    try {
        $pdo = new PDO($dsn, $user, $pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $tables = (int) $pdo->query(
            'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ' . $pdo->quote($name)
        )->fetchColumn();
        echo "[SAX] {$label} → profile={$key}, database={$name}, tables={$tables}\n";
    } catch (Throwable $e) {
        echo "[KHALAD] {$label} → database={$name}: " . $e->getMessage() . "\n";
        $fail++;
    }
}

// Ensure the three DB names are distinct
$names = [];
foreach (array_keys($hospitals) as $key) {
    $n = (string) (($connections[$key]['name'] ?? ''));
    if ($n !== '') {
        $names[$key] = $n;
    }
}
if (count($names) !== count(array_unique($names))) {
    echo "[KHALAD] Database names isku mid yihiin — hubi settings.php\n";
    $fail++;
}

exit($fail > 0 ? 1 : 0);
