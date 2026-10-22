<?php

declare(strict_types=1);

$script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? '/index.php'));
$dir = rtrim(str_replace('\\', '/', dirname($script)), '/');
$base = ($dir === '' || $dir === '/') ? '' : $dir;

header('Location: ' . $base . '/frontend/index.html', true, 302);
exit;
