<?php
/** One-off: ensure COA + repair wallet GL links. CLI: php tools/ensure-money-gl.php */
declare(strict_types=1);
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
$db = require $backend . '/config/database.php';
DB::boot($db);
$cid = (int) ($argv[1] ?? 1);
$_SESSION = ['context' => ['company_id' => $cid, 'branch_id' => 1], 'user' => ['id' => 1, 'company_id' => $cid]];
AccountingService::ensureCoreGlAccounts($cid);
AccountingService::ensureMoneyGlAccounts($cid);
MoneyAccountService::ensureSchema();
echo "OK company_id={$cid}\n";
