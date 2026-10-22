<?php
declare(strict_types=1);
$root = dirname(__DIR__);
require $root . '/backend/helpers/Env.php';
Env::loadProject($root);
require $root . '/backend/helpers/Autoloader.php';
Autoloader::register($root . '/backend');
DB::boot(require $root . '/backend/config/database.php');
foreach (['products', 'accounts', 'sales_invoices', 'patients', 'users', 'categories', 'payment_methods', 'customers'] as $t) {
    $c = DB::fetch('SELECT COUNT(*) c FROM `' . $t . '`')['c'] ?? '?';
    echo "{$t}: {$c}\n";
}
$u = DB::fetch('SELECT username, email FROM users LIMIT 1');
echo 'login: ' . ($u['username'] ?? '-') . ' / ' . ($u['email'] ?? '') . "\n";
