<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    exit('CLI only');
}

$backend = dirname(__DIR__);
$db = require $backend . '/config/database.php';
$host = $db['host'];
$port = $db['port'];
$name = $db['name'];
$user = $db['user'];
$pass = $db['pass'];
$connLabel = $db['connection'] ?? 'default';
fwrite(STDOUT, "Using database connection: {$connLabel} ({$name})\n");

$sqlFile = __DIR__ . '/erp_inventory_complete.sql';
if (!is_file($sqlFile)) {
    fwrite(STDERR, "Missing schema file\n");
    exit(1);
}

try {
    $pdo = new PDO("mysql:host={$host};port={$port};charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
} catch (Throwable $e) {
    fwrite(STDERR, "Cannot connect to MySQL: " . $e->getMessage() . "\n");
    exit(1);
}

$sql = file_get_contents($sqlFile);
$pdo->exec('SET FOREIGN_KEY_CHECKS=0');
foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
    if ($stmt === '' || str_starts_with($stmt, '--')) {
        continue;
    }
    try {
        $pdo->exec($stmt);
    } catch (Throwable $e) {
        if (!str_contains($e->getMessage(), 'already exists')) {
            fwrite(STDERR, $e->getMessage() . "\nIn: " . substr($stmt, 0, 120) . "\n");
        }
    }
}
$pdo->exec('SET FOREIGN_KEY_CHECKS=1');
fwrite(STDOUT, "Schema imported.\n");

passthru(PHP_BINARY . ' ' . escapeshellarg(__DIR__ . '/seed.php') . ' --force', $code);
exit($code ?: 0);
