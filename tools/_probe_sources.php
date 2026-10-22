<?php
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
$config = require $backend . '/config/database.php';
DB::boot($config);
session_start();

echo "== invoices by type/status ==\n";
foreach (DB::fetchAll('SELECT invoice_type, status, COUNT(*) c FROM sales_invoices GROUP BY invoice_type, status ORDER BY invoice_type, status') as $r) {
    echo "  {$r['invoice_type']} / {$r['status']}: {$r['c']}\n";
}

echo "\n== linked ==\n";
$q = static function (string $sql) {
    $r = DB::fetch($sql);
    return (int) ($r['c'] ?? 0);
};
echo '  pharmacy_dispensings links: ' . $q('SELECT COUNT(DISTINCT sales_invoice_id) c FROM pharmacy_dispensings WHERE sales_invoice_id IS NOT NULL') . "\n";
echo '  prescriptions draft links:  ' . $q('SELECT COUNT(DISTINCT draft_sales_invoice_id) c FROM prescriptions WHERE draft_sales_invoice_id IS NOT NULL') . "\n";
echo '  visits links:               ' . $q('SELECT COUNT(DISTINCT sales_invoice_id) c FROM visits WHERE sales_invoice_id IS NOT NULL') . "\n";
echo '  sales_order links:          ' . $q('SELECT COUNT(*) c FROM sales_invoices WHERE sales_order_id IS NOT NULL') . "\n";
echo '  delivery links:             ' . $q('SELECT COUNT(*) c FROM sales_invoices WHERE delivery_id IS NOT NULL') . "\n";

echo "\n== customers (walk-in markers) ==\n";
foreach (DB::fetchAll("SELECT id, code, name FROM customers WHERE code = 'WALK' OR name LIKE 'walk%'") as $r) {
    echo "  #{$r['id']} [{$r['code']}] {$r['name']}\n";
}
echo '  total customers: ' . $q('SELECT COUNT(*) c FROM customers') . "\n";

echo "\n== sample invoices ==\n";
$rows = DB::fetchAll(
    'SELECT t.id, t.invoice_no, t.invoice_type, t.status, t.customer_id, c.code AS ccode, c.name AS cname,
            (SELECT pd.id FROM pharmacy_dispensings pd WHERE pd.sales_invoice_id = t.id ORDER BY pd.id LIMIT 1) AS disp_id,
            (SELECT rx.id FROM prescriptions rx WHERE rx.draft_sales_invoice_id = t.id ORDER BY rx.id LIMIT 1) AS draft_rx,
            (SELECT v.id FROM visits v WHERE v.sales_invoice_id = t.id ORDER BY v.id LIMIT 1) AS visit_id
     FROM sales_invoices t LEFT JOIN customers c ON c.id = t.customer_id
     ORDER BY t.id DESC LIMIT 20'
);
foreach ($rows as $r) {
    echo "  #{$r['id']} {$r['invoice_no']} type={$r['invoice_type']} st={$r['status']} cust={$r['customer_id']}[{$r['ccode']}] {$r['cname']} disp={$r['disp_id']} rx={$r['draft_rx']} visit={$r['visit_id']}\n";
}

echo "\n== doctors / patients / prescriptions ==\n";
echo '  doctors: ' . $q('SELECT COUNT(*) c FROM doctors') . '  users: ' . $q('SELECT COUNT(*) c FROM users') . '  patients: ' . $q('SELECT COUNT(*) c FROM patients') . "\n";
echo '  prescriptions: ' . $q('SELECT COUNT(*) c FROM prescriptions') . '  with draft invoice: ' . $q('SELECT COUNT(*) c FROM prescriptions WHERE draft_sales_invoice_id IS NOT NULL') . "\n";
echo '  lab orders: ' . $q('SELECT COUNT(*) c FROM lab_orders') . '  lab tests: ' . $q('SELECT COUNT(*) c FROM lab_tests') . "\n";
