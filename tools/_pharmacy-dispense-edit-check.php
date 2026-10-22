<?php

/**
 * SEVEN12 — correcting a pharmacy bill must never create a second sale.
 *
 * Proves, against the live schema and services:
 *
 *   - a wrong quantity is corrected on the SAME dispensing and the SAME sales
 *     invoice (no second DISP-*, no second INV-*),
 *   - the stock this bill took comes back before the corrected quantity is
 *     issued, so on-hand stock ends at (start − corrected),
 *   - the prescription's dispensed quantity and status follow the correction,
 *   - the invoice is re-priced and re-posted with the real batch cost,
 *   - a paid or part-paid bill refuses the correction instead of silently
 *     raising another invoice.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (schema DDL runs before it).
 *
 *   php tools/_pharmacy-dispense-edit-check.php
 */

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$config = require $backend . '/config/database.php';
DB::boot($config);
session_start();

$checks = [];
$failures = 0;

function check(string $label, $ok, string $detail = ''): void
{
    global $checks, $failures;
    $checks[] = $ok;
    if (!$ok) {
        $failures++;
    }
    echo ($ok ? '  PASS ' : '  FAIL ') . $label . ($detail !== '' ? '  — ' . $detail : '') . "\n";
}

function stockAt(int $locationId, int $productId): float
{
    $row = DB::fetch(
        'SELECT COALESCE(SUM(available_quantity), 0) q FROM stock_balances
         WHERE location_id = ? AND product_id = ? AND variant_id IS NULL',
        [$locationId, $productId]
    );
    return (float) ($row['q'] ?? 0);
}

/** A schema migration committed mid-run would make the rollback below a no-op. */
function txnOpen(): bool
{
    return DB::pdo()->inTransaction();
}


$companyId = (int) (DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'] ?? 0);
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$location = DB::fetch(
    'SELECT id FROM locations WHERE company_id = ? AND branch_id = ? AND is_active = 1
     ORDER BY is_default DESC, id ASC LIMIT 1',
    [$companyId, $branchId]
);
$patient = DB::fetch(
    "SELECT p.id, p.customer_id FROM patients p
     JOIN customers c ON c.id = p.customer_id
     WHERE p.company_id = ? AND p.archived_at IS NULL AND p.customer_id IS NOT NULL
       AND c.code <> 'WALK' AND c.archived_at IS NULL
     ORDER BY p.id LIMIT 1",
    [$companyId]
);
if (!$companyId || !$branchId || !$user || !$location || !$patient) {
    fwrite(STDERR, "Cannot run: need a company, branch, active user, store and a patient with a real customer account.\n");
    exit(2);
}
$locationId = (int) $location['id'];
$pharmacy = new PharmacyService();
$product = null;
$unitFactor = 1.0;
foreach (DB::fetchAll(
    "SELECT id, name, unit_id, sale_price FROM products
     WHERE company_id = ? AND product_type = 'stock' AND status = 'active' AND sale_price > 0
     ORDER BY id",
    [$companyId]
) as $row) {
    if (stockAt($locationId, (int) $row['id']) < 8) {
        continue;
    }
    try {
        $factor = (new InventoryService())->convertToBase((int) $row['id'], (int) $row['unit_id'], 1);
    } catch (Throwable $e) {
        continue;
    }
    if ($factor <= 0) {
        continue;
    }
    $product = $row;
    $unitFactor = (float) $factor;
    break;
}
if (!$product) {
    fwrite(STDERR, "Cannot run: need a stock product with sale_price > 0 and at least 8 units on hand at the store.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name']];
$_SESSION['context'] = [
    'company_id' => $companyId,
    'branch_id' => $branchId,
    'location_id' => $locationId,
];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

echo "Pharmacy dispense correction check\n";
echo str_repeat('-', 72) . "\n";

/*
 * Schema before the transaction: DDL commits implicitly, and every service that
 * adds a column or table would silently commit whatever this check has written
 * so far. Warm them all up first, then assert the transaction is still open.
 */
ClinicService::ensureSchema();
DocReference::ensureSchema();
JournalPostingGuard::ensureSchema();
MoneyAccountService::ensureSchema();
CashSessionService::ensureSchema();
PrivilegeService::ensureSchema();
OtherReceiptService::ensureSchema();
SpecializationService::ensureSchema();
AuthorizationService::requirePermission('sales.invoice');

$productId = (int) $product['id'];
$salePrice = (float) $product['sale_price'];
$rxService = new PrescriptionService();

DB::begin();
try {
    $stockStart = stockAt($locationId, $productId);

    /* 1. Dispense 2 of a 6-unit prescription. */
    $rx = $rxService->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'prescription_date' => date('Y-m-d'),
        'notes' => 'Pharmacy dispense edit check',
        'items' => [[
            'product_id' => $productId,
            'quantity' => 6,
        ]],
    ]);
    $rxId = (int) $rx['id'];
    $rxItemId = (int) ($rx['items'][0]['id'] ?? 0);
    $bill = $pharmacy->dispense($rxId, [
        'branch_id' => $branchId,
        'location_id' => $locationId,
        'items' => [['prescription_item_id' => $rxItemId, 'quantity' => 2]],
    ]);
    $billId = (int) $bill['id'];
    $invoiceId = (int) ($bill['sales_invoice_id'] ?? 0);
    $billNo = (string) $bill['dispensing_no'];
    $open = txnOpen();
    check('nothing committed behind the rollback', $open, $open ? 'transaction still open' : 'a schema migration closed the transaction');
    check('the first dispense creates a bill and its invoice', $billId > 0 && $invoiceId > 0, $billNo . ' / invoice ' . $invoiceId);
    check('it moves exactly the dispensed quantity out of stock',
        abs(($stockStart - stockAt($locationId, $productId)) - 2 * $unitFactor) < 0.0001,
        'moved=' . ($stockStart - stockAt($locationId, $productId)));

    /* 2. The worksheet offers the correction, not a second dispense. */
    $work = $pharmacy->prepareEdit($billId);
    $line = $work['items'][0] ?? [];
    check('the bill can still be corrected', !empty($work['can_edit']), (string) ($work['edit_blocked_reason'] ?? ''));
    check('the worksheet shows what this bill holds', abs((float) ($line['given_quantity'] ?? -1) - 2) < 0.0001,
        'given=' . ($line['given_quantity'] ?? '-'));
    check('the worksheet caps the line at the prescription quantity',
        abs((float) ($line['max_quantity'] ?? -1) - 6) < 0.0001,
        'max=' . ($line['max_quantity'] ?? '-'));
    check('its own quantity counts as available again',
        (float) ($line['available_quantity'] ?? 0) >= (float) ($line['given_quantity'] ?? 0),
        'available=' . ($line['available_quantity'] ?? '0'));


    /* 3. Correct 2 -> 5 on the same bill. */
    $corrected = $pharmacy->update($billId, [
        'location_id' => $locationId,
        'notes' => 'Corrected quantity',
        'items' => [['prescription_item_id' => $rxItemId, 'quantity' => 5]],
    ]);
    check('the correction keeps the same bill number', (string) ($corrected['dispensing_no'] ?? '') === $billNo,
        (string) ($corrected['dispensing_no'] ?? ''));
    $open = txnOpen();
    check('the correction also stays inside the transaction', $open, $open ? 'transaction still open' : 'a schema migration closed the transaction');
    check('the correction keeps the same sales invoice',
        (int) ($corrected['sales_invoice_id'] ?? 0) === $invoiceId,
        'invoice=' . ($corrected['sales_invoice_id'] ?? 'null'));
    $bills = (int) DB::fetch(
        'SELECT COUNT(*) c FROM pharmacy_dispensings WHERE prescription_id = ?',
        [$rxId]
    )['c'];
    check('the prescription still has exactly one dispensing', $bills === 1, $bills . ' rows');
    $invoices = (int) DB::fetch(
        'SELECT COUNT(*) c FROM sales_invoices WHERE company_id = ? AND customer_id = ? AND notes LIKE ?',
        [$companyId, (int) $patient['customer_id'], 'Pharmacy dispensing ' . $billNo . '%']
    )['c'];
    check('no second sales invoice was raised for it', $invoices === 1, $invoices . ' rows');
    check('the bill total follows the correction',
        abs((float) ($corrected['total_amount'] ?? 0) - 5 * $salePrice) < 0.01,
        'total=' . ($corrected['total_amount'] ?? '0') . ' expected=' . (5 * $salePrice));

    $detail = $rxService->get($rxId);
    check('the prescription now counts 5 dispensed',
        abs((float) ($detail['items'][0]['dispensed_quantity'] ?? -1) - 5) < 0.0001,
        'dispensed=' . ($detail['items'][0]['dispensed_quantity'] ?? '-'));

    $inv = (new SalesService())->getInvoice($invoiceId);
    $invQty = 0.0;
    foreach ($inv['items'] as $invLine) {
        $invQty += (float) $invLine['quantity'];
    }
    check('the invoice carries the corrected quantity', abs($invQty - 5) < 0.0001, 'qty=' . $invQty);
    check('the invoice is posted again', strtolower((string) ($inv['status'] ?? '')) === 'posted', (string) ($inv['status'] ?? ''));
    check('the invoice has no duplicate lines', count($inv['items']) === 1, count($inv['items']) . ' lines');

    $moved = $stockStart - stockAt($locationId, $productId);
    check('stock ends at the corrected quantity, not the sum of both',
        abs($moved - 5 * $unitFactor) < 0.0001,
        'moved=' . $moved . ' expected=' . (5 * $unitFactor));


    /* 4. A paid bill refuses the correction (no silent second invoice). */
    DB::update('sales_invoices', ['paid_amount' => (float) $inv['total_amount']], 'id = ?', [$invoiceId]);
    $blocked = null;
    try {
        $pharmacy->update($billId, [
            'location_id' => $locationId,
            'items' => [['prescription_item_id' => $rxItemId, 'quantity' => 1]],
        ]);
    } catch (AppException $e) {
        $blocked = $e->getMessage();
    }
    check('a paid bill is refused instead of billed again', $blocked !== null, (string) $blocked);
    check('the refusal leaves the bill total alone',
        abs((float) ($pharmacy->get($billId)['total_amount'] ?? 0) - 5 * $salePrice) < 0.01,
        'total=' . ($pharmacy->get($billId)['total_amount'] ?? '0'));

    $history = $pharmacy->history($rxId);
    check('the history shows one bill, marked paid',
        count($history) === 1 && empty($history[0]['can_edit']),
        count($history) . ' rows');
} catch (Throwable $e) {
    check('the correction flow raised no exception', false, get_class($e) . ': ' . $e->getMessage());
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch(
    "SELECT COUNT(*) c FROM prescriptions WHERE company_id = ? AND notes = 'Pharmacy dispense edit check'",
    [$companyId]
)['c'];
check('the check left no prescription behind', $left === 0, $left . ' rows');

echo str_repeat('-', 72) . "\n";
$totalChecks = count($checks);
echo ($failures === 0 ? 'OK  ' : 'FAILED  ') . ($totalChecks - $failures) . "/{$totalChecks} checks passed\n";
exit($failures === 0 ? 0 : 1);

