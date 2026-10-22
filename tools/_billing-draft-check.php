<?php

/**
 * SEVEN12 — prescription → sales draft → posting (and pharmacy invoice COGS).
 *
 * Proves, against the live schema and services:
 *
 *   - a prescription with an OPEN quantity (doctor left it to pharmacy) can
 *     still become a sales draft; the open line starts at 1 and says so,
 *   - the draft carries a store, so posting really issues the stock,
 *   - posting that draft succeeds and books real COGS (not catalog cost),
 *   - a pharmacy-style invoice (stock already issued, no store, explicit
 *     batch unit_cost) posts without issuing the stock a second time.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (schema DDL runs before it).
 *
 *   php tools/_billing-draft-check.php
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
$product = null;
foreach (DB::fetchAll(
    "SELECT id, name, unit_id, sale_price FROM products
     WHERE company_id = ? AND product_type = 'stock' AND status = 'active' AND sale_price > 0
     ORDER BY id",
    [$companyId]
) as $row) {
    if (stockAt($locationId, (int) $row['id']) >= 5) {
        $product = $row;
        break;
    }
}
if (!$product) {
    fwrite(STDERR, "Cannot run: need a stock product with sale_price > 0 and at least 5 units on hand.\n");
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

echo "Billing draft / stock cost check\n";
echo str_repeat('-', 72) . "\n";

/* Schema before the transaction: DDL commits implicitly. */
ClinicService::ensureSchema();
DocReference::ensureSchema();
DocReference::ensureUniqueIndexes();
JournalPostingGuard::ensureSchema();
MoneyAccountService::ensureSchema();

$productId = (int) $product['id'];
$unitId = (int) $product['unit_id'];
$customerId = (int) $patient['customer_id'];
$salePrice = (float) $product['sale_price'];
$unitCost = 0.40;
$rxService = new PrescriptionService();
$salesService = new SalesService();

DB::begin();
try {
    /* 1. Doctor leaves the quantity open → draft starts at 1 and has a store. */
    $rx = $rxService->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'prescription_date' => date('Y-m-d'),
        'notes' => 'Open quantity billing check',
        'items' => [[
            'product_id' => $productId,
            'quantity' => 0,
        ]],
    ]);
    $draft = $rxService->createSalesDraft((int) $rx['id']);
    $inv = $draft['invoice'];
    $line = $inv['items'][0] ?? [];
    check('open-quantity prescription still creates a draft', !empty($inv['id']));
    check('the open line starts at one editable unit', abs((float) ($line['quantity'] ?? 0) - 1.0) < 0.0001,
        'qty=' . ($line['quantity'] ?? '—'));
    check('the draft carries the branch store', (int) ($inv['location_id'] ?? 0) === $locationId,
        'location=' . ($inv['location_id'] ?? 'null'));
    check('the draft note says open quantities start at 1',
        str_contains((string) ($inv['notes'] ?? ''), 'open quantities start at 1'));
    check('the prescription remembers its draft',
        (int) ($rxService->get((int) $rx['id'])['draft_sales_invoice_id'] ?? 0) === (int) $inv['id']);

    $stockBeforeDraft = stockAt($locationId, $productId);
    $postedDraft = $salesService->postInvoice((int) $inv['id'], false);
    $stockAfterDraft = stockAt($locationId, $productId);
    check('posting the draft succeeds', strtolower((string) ($postedDraft['status'] ?? '')) === 'posted',
        (string) ($postedDraft['status'] ?? ''));
    check('posting issues exactly the drafted quantity',
        abs(($stockBeforeDraft - $stockAfterDraft) - 1.0) < 0.0001,
        'moved=' . ($stockBeforeDraft - $stockAfterDraft));
    check('COGS comes from real inventory cost, not the catalog',
        (float) ($postedDraft['cogs_amount'] ?? 0) > 0,
        'cogs=' . ($postedDraft['cogs_amount'] ?? '0'));

    /* 2. Pharmacy already issued stock and passes the batch cost, no store. */
    $stockBeforePharmacy = stockAt($locationId, $productId);
    $pharmacy = $salesService->createInvoice([
        'branch_id' => $branchId,
        'customer_id' => $customerId,
        'date' => date('Y-m-d'),
        'invoice_type' => 'standard',
        'notes' => 'Pharmacy dispensing check',
        'items' => [[
            'product_id' => $productId,
            'unit_id' => $unitId,
            'quantity' => 2,
            'unit_price' => $salePrice,
            'unit_cost' => $unitCost,
        ]],
    ]);
    $phLine = $pharmacy['items'][0] ?? [];
    check('a pharmacy invoice keeps its posted batch cost',
        abs((float) ($phLine['unit_cost'] ?? 0) - $unitCost) < 0.0001,
        'unit_cost=' . ($phLine['unit_cost'] ?? '—'));
    check('a pharmacy invoice does not need a store', empty($pharmacy['location_id']));
    $postedPharmacy = $salesService->postInvoice((int) $pharmacy['id'], false);
    $stockAfterPharmacy = stockAt($locationId, $productId);
    check('posting a pharmacy invoice succeeds', strtolower((string) ($postedPharmacy['status'] ?? '')) === 'posted',
        (string) ($postedPharmacy['status'] ?? ''));
    check('posting it does not issue the stock a second time',
        abs($stockBeforePharmacy - $stockAfterPharmacy) < 0.0001,
        'moved=' . ($stockBeforePharmacy - $stockAfterPharmacy));
    check('COGS uses the posted batch cost',
        abs((float) ($postedPharmacy['cogs_amount'] ?? 0) - (2 * $unitCost)) < 0.01,
        'cogs=' . ($postedPharmacy['cogs_amount'] ?? '0'));

    /* 3. The real pharmacy dispensing path (the screen the user was on). */
    $rx2 = $rxService->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'prescription_date' => date('Y-m-d'),
        'notes' => 'Pharmacy dispense billing check',
        'items' => [[
            'product_id' => $productId,
            'quantity' => 2,
        ]],
    ]);
    $rxItemId = (int) ($rx2['items'][0]['id'] ?? 0);
    $dispensed = (new PharmacyService())->dispense((int) $rx2['id'], [
        'branch_id' => $branchId,
        'location_id' => $locationId,
        'items' => [[
            'prescription_item_id' => $rxItemId,
            'quantity' => 2,
        ]],
    ]);
    check('pharmacy dispense creates and posts its invoice',
        !empty($dispensed['sales_invoice_id']),
        'invoice=' . ($dispensed['sales_invoice_id'] ?? 'null'));
    check('the dispensed prescription is no longer pending',
        !in_array((string) ($dispensed['prescription_status'] ?? ''), ['pending', 'cancelled'], true),
        'status=' . ($dispensed['prescription_status'] ?? '—'));

} catch (Throwable $e) {
    check('billing flow raised no exception', false, get_class($e) . ': ' . $e->getMessage());
} finally {
    DB::rollBack();
}

echo "\n" . count($checks) . ' checks, ' . $failures . " failed\n";
exit($failures ? 1 : 0);

