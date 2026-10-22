<?php

declare(strict_types=1);

/**
 * Hubi xiriirinta database-ka — fur browser-ka, eeg SAX ama KHALAD.
 * Tirtir faylkan markaad dhamayso haddii aad rabto ammaan dheeraad ah.
 *
 * URL: /backend/public/db_connection_check.php
 */

$backend = dirname(__DIR__);
$root = dirname($backend);

require_once $backend . '/helpers/Env.php';
$envLoaded = Env::loadProject($backend);

$lines = [];
$ok = false;
$error = '';
$hint = '';

try {
    $db = require $backend . '/config/database.php';
} catch (Throwable $e) {
    $error = $e->getMessage();
    $hint = 'Hubi backend/config/settings.php iyo .env';
    goto render;
}

$profile = (string) ($db['connection'] ?? '—');
$dbProfile = (string) ($db['db_profile'] ?? $profile);
$host = (string) $db['host'];
$port = (string) $db['port'];
$name = (string) $db['name'];
$user = (string) $db['user'];
$pass = (string) ($db['pass'] ?? '');

if (PHP_SAPI !== 'cli' && !empty($_SERVER['HTTP_HOST'])) {
    $lines['Site'] = (string) $_SERVER['HTTP_HOST'];
}
$lines['.env'] = $envLoaded !== [] ? implode(', ', $envLoaded) : '(lama helin — samee .env root mashruuca ama settings.local.php)';
$lines['Profile'] = $profile . ($dbProfile !== $profile ? " (config: {$dbProfile})" : '');
$lines['Host'] = "{$host}:{$port}";
$lines['Database'] = $name;
$lines['User'] = $user;

$dsn = sprintf(
    'mysql:host=%s;port=%s;dbname=%s;charset=%s',
    $host,
    $port,
    $name,
    $db['charset'] ?? 'utf8mb4'
);

try {
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 8,
    ]);
    $lines['MySQL'] = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
    $lines['Tables'] = (string) (int) $pdo->query(
        'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ' . $pdo->quote($name)
    )->fetchColumn();
    $ok = true;
    if ((int) $lines['Tables'] === 0) {
        $hint = 'Database waa jirtaa laakiin table ma jirto — orod install.php';
    }
} catch (PDOException $e) {
    $error = $e->getMessage();
    if (str_contains($error, '1049')) {
        $hint = 'Database ma jirto — samee hPanel/phpMyAdmin';
    } elseif (str_contains($error, '1045')) {
        $hint = 'User/password khaldan — hubi .env (DB_USER, DB_PASS, DB_HOST)';
    } elseif (str_contains($error, '2002')) {
        $hint = 'MySQL ma socdo ama DB_HOST khaldan';
    }
}

render:
header('Content-Type: text/html; charset=utf-8');
$status = $ok ? 'SAX' : 'KHALAD';
$color = $ok ? '#0a7a3a' : '#b42318';
$bg = $ok ? '#ecfdf3' : '#fef3f2';
?>
<!DOCTYPE html>
<html lang="so">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Database — <?= htmlspecialchars($status) ?></title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 520px; margin: 2rem auto; padding: 0 1rem; }
    .box { border-radius: 12px; padding: 1.25rem 1.5rem; background: <?= htmlspecialchars($bg) ?>; border: 1px solid <?= htmlspecialchars($color) ?>; }
    h1 { margin: 0 0 0.5rem; font-size: 1.5rem; color: <?= htmlspecialchars($color) ?>; }
    p.sub { margin: 0 0 1rem; color: #444; }
    dl { margin: 0; display: grid; grid-template-columns: 7rem 1fr; gap: 0.35rem 0.75rem; font-size: 0.95rem; }
    dt { color: #666; }
    dd { margin: 0; word-break: break-all; }
    .err { margin-top: 1rem; padding: 0.75rem; background: #fff; border-radius: 8px; font-size: 0.85rem; }
  </style>
</head>
<body>
  <div class="box">
    <h1><?= htmlspecialchars($status) ?></h1>
    <p class="sub"><?= $ok
        ? 'Connections-ka database-ka waa <strong>sax</strong>.'
        : 'Connections-ka database-ka waa <strong>khalad</strong>.' ?></p>
    <?php if ($lines !== []): ?>
    <dl>
      <?php foreach ($lines as $label => $value): ?>
      <dt><?= htmlspecialchars($label) ?></dt>
      <dd><?= htmlspecialchars($value) ?></dd>
      <?php endforeach; ?>
    </dl>
    <?php endif; ?>
    <?php if ($error !== '' || $hint !== ''): ?>
    <div class="err">
      <?php if ($error !== ''): ?><div><strong>Qalad:</strong> <?= htmlspecialchars($error) ?></div><?php endif; ?>
      <?php if ($hint !== ''): ?><div style="margin-top:0.5rem"><strong>Tilmaan:</strong> <?= htmlspecialchars($hint) ?></div><?php endif; ?>
    </div>
    <?php endif; ?>
  </div>
</body>
</html>
