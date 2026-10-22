<?php

declare(strict_types=1);

/** Fix wallet rows short vs invoice total (legacy VAT split). Usage: php backend/tools/repair_sale_vat_wallet.php [from] [to] */
$backend = dirname(__DIR__);
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$db = require $backend . '/config/database.php';
DB::boot($db);
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

$company = DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1');
$user = DB::fetch('SELECT id FROM users WHERE company_id = ? ORDER BY id LIMIT 1', [(int) $company['id']]);
if (!$company || !$user) {
    fwrite(STDERR, "No company/user\n");
    exit(1);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'company_id' => (int) $company['id']];
$_SESSION['context'] = ['company_id' => (int) $company['id'], 'branch_id' => 1];
$_SESSION['permissions'] = ['*'];

$from = $argv[1] ?? null;
$to = $argv[2] ?? null;
MoneyAccountService::ensureSchema();
$money = new MoneyAccountService();
$dupes = $money->repairDuplicateSalesInvoiceWalletLegs($from, $to);
$result = $money->repairShortVatCashSales($from, $to);

echo 'Duplicate legs retired on ' . $dupes['count'] . " invoice(s)\n";
foreach ($dupes['items'] as $item) {
    echo '  ' . ($item['invoice_no'] ?? '?') . ' kept txn #' . ($item['kept_txn_id'] ?? '?')
        . ', retired ' . ($item['retired'] ?? 0) . "\n";
}
echo 'VAT top-up adjusted on ' . $result['count'] . " invoice(s)\n";
foreach ($result['items'] as $item) {
    echo '  ' . ($item['invoice_no'] ?? '?') . ' + ' . ($item['gap'] ?? 0) . "\n";
}
