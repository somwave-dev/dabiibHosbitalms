<?php
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
$config = require $backend . '/config/database.php';
DB::boot($config);
session_start();
foreach (['customers', 'visits', 'prescriptions', 'pharmacy_dispensings', 'sales_invoices', 'lab_tests'] as $t) {
    echo "== $t ==\n";
    foreach (DB::fetchAll('SHOW COLUMNS FROM `' . $t . '`') as $c) {
        echo "  {$c['Field']} {$c['Type']} " . ($c['Null'] === 'NO' ? 'NOT NULL' : 'NULL') . " default=" . var_export($c['Default'], true) . "\n";
    }
}
