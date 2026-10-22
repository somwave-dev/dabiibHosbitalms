<?php

/**
 * SEVEN12 — the prescriptions list carries the money side of the sale, and the
 * receipt form can guess "Paid for" from the invoice.
 *
 * Proves, against the live schema and services:
 *
 *   - a prescription with no invoice is listed as "Not billed" (payment=unbilled)
 *     and never as paid / partial / unpaid,
 *   - the cashier's draft invoice shows on the row (sale_invoice_no, sale_status,
 *     sale_total) without a second request,
 *   - once that invoice is posted, the row moves through unpaid → partial → paid
 *     and the ?payment= filter follows the same rule as the count,
 *   - the prescription detail (get) exposes the same bill summary,
 *   - PaymentService::purposeFromInvoice reads the prescription link and answers
 *     "medicine", which is what the receipt form auto-fills.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (schema DDL runs before it).
 *
 *   php tools/_rx-payment-status-check.php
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

$companyId = (int) (DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'] ?? 0);
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$patient = DB::fetch(
    "SELECT p.id, p.customer_id FROM patients p
     JOIN customers c ON c.id = p.customer_id
     WHERE p.company_id = ? AND p.archived_at IS NULL AND p.customer_id IS NOT NULL
       AND c.archived_at IS NULL
     ORDER BY p.id LIMIT 1",
    [$companyId]
);
$product = DB::fetch(
    "SELECT id, unit_id, sale_price FROM products
     WHERE company_id = ? AND product_type = 'stock' AND status = 'active' AND sale_price > 0
     ORDER BY id LIMIT 1",
    [$companyId]
);
if (!$companyId || !$branchId || !$user || !$patient || !$product) {
    fwrite(STDERR, "Cannot run: need a company, branch, active user, a patient with a customer account and a priced stock product.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

echo "Prescription payment status / auto purpose check\n";
echo str_repeat('-', 72) . "\n";

/* Schema before the transaction: DDL commits implicitly. */
ClinicService::ensureSchema();
DocReference::ensureSchema();
JournalPostingGuard::ensureSchema();
MoneyAccountService::ensureSchema();

$rxService = new PrescriptionService();
$patientId = (int) $patient['id'];
$productId = (int) $product['id'];
$rxId = 0;

/** Our row out of the list (narrowed to this patient). */
$rowFor = function (array $extra = []) use ($rxService, $patientId, &$rxId) {
    $rows = $rxService->list(array_merge(['patient_id' => $patientId, 'per_page' => 200], $extra))['rows'];
    foreach ($rows as $row) {
        if ((int) $row['id'] === (int) $rxId) {
            return $row;
        }
    }
    return null;
};


DB::begin();
try {
    $rx = $rxService->create([
        'branch_id' => $branchId,
        'patient_id' => $patientId,
        'prescription_date' => date('Y-m-d'),
        'notes' => 'Payment status check',
        'items' => [[
            'product_id' => $productId,
            'unit_id' => (int) ($product['unit_id'] ?? 0) ?: null,
            'quantity' => 2,
        ]],
    ]);
    $rxId = (int) $rx['id'];

    /* 1. No invoice yet */
    $row = $rowFor();
    check('a fresh prescription is listed', $row && (int) $row['id'] === $rxId);
    check('it has no sales invoice yet', empty($row['sale_invoice_id']), 'invoice=' . ($row['sale_invoice_id'] ?? 'null'));
    check('its sale status is empty', empty($row['sale_status']), (string) ($row['sale_status'] ?? 'null'));
    check('payment=unbilled finds it', $rowFor(['payment' => 'unbilled']) !== null);
    check('payment=unpaid leaves it out', $rowFor(['payment' => 'unpaid']) === null);
    check('payment=paid leaves it out', $rowFor(['payment' => 'paid']) === null);

    /* 2. The cashier prepares a draft invoice */
    $draft = $rxService->createSalesDraft($rxId);
    $invoiceId = (int) ($draft['invoice_id'] ?? 0);
    $row = $rowFor();
    check('the draft invoice is linked on the row', (int) ($row['sale_invoice_id'] ?? 0) === $invoiceId,
        'invoice=' . ($row['sale_invoice_id'] ?? 'null'));
    check('the row carries the invoice number', ($row['sale_invoice_no'] ?? '') === ($draft['invoice']['invoice_no'] ?? 'X'),
        (string) ($row['sale_invoice_no'] ?? 'null'));
    check('the row says draft', (string) ($row['sale_status'] ?? '') === 'draft', (string) ($row['sale_status'] ?? 'null'));
    check('the row carries the amount to collect', (float) ($row['sale_total'] ?? 0) > 0,
        'total=' . ($row['sale_total'] ?? '0'));
    check('nothing is paid on a draft', (float) ($row['sale_paid'] ?? -1) === 0.0, 'paid=' . ($row['sale_paid'] ?? 'null'));
    check('a draft stays in payment=unbilled', $rowFor(['payment' => 'unbilled']) !== null);

    /* 3. Post it, then move it through unpaid -> partial -> paid */
    $total = (float) ($row['sale_total'] ?? 0);
    DB::update('sales_invoices', ['status' => 'posted'], 'id = ?', [$invoiceId]);

    $row = $rowFor();
    check('a posted invoice with nothing paid reads unpaid',
        (string) ($row['sale_status'] ?? '') === 'posted' && (float) ($row['sale_paid'] ?? -1) === 0.0,
        'status=' . ($row['sale_status'] ?? 'null') . ' paid=' . ($row['sale_paid'] ?? 'null'));
    check('payment=unpaid now finds it', $rowFor(['payment' => 'unpaid']) !== null);
    check('payment=partial leaves it out', $rowFor(['payment' => 'partial']) === null);

    DB::update('sales_invoices', ['paid_amount' => round($total / 2, 2)], 'id = ?', [$invoiceId]);
    $row = $rowFor();
    check('a half-paid invoice reads partial', (float) ($row['sale_paid'] ?? 0) > 0
        && (float) $row['sale_paid'] < (float) $row['sale_total'],
        'paid=' . ($row['sale_paid'] ?? 'null') . ' of ' . ($row['sale_total'] ?? 'null'));
    check('payment=partial now finds it', $rowFor(['payment' => 'partial']) !== null);
    check('payment=paid still leaves it out', $rowFor(['payment' => 'paid']) === null);

    DB::update('sales_invoices', ['paid_amount' => $total], 'id = ?', [$invoiceId]);
    $row = $rowFor();
    check('a fully paid invoice reads paid',
        (float) ($row['sale_paid'] ?? 0) + 0.0001 >= (float) ($row['sale_total'] ?? 0),
        'paid=' . ($row['sale_paid'] ?? 'null') . ' of ' . ($row['sale_total'] ?? 'null'));
    check('payment=paid now finds it', $rowFor(['payment' => 'paid']) !== null);
    check('payment=unpaid leaves it out again', $rowFor(['payment' => 'unpaid']) === null);

    /* 4. The detail page reads the same bill */
    $detail = $rxService->get($rxId);
    check('the prescription detail lists its invoice', !empty($detail['invoices'][0]['invoice_no']),
        (string) ($detail['invoices'][0]['invoice_no'] ?? 'none'));
    check('the detail summary points at the live bill',
        (int) ($detail['billing']['id'] ?? 0) === $invoiceId, 'billing=' . ($detail['billing']['id'] ?? 'null'));

    /* 5. "Paid for" is captured from the invoice link */
    check('a prescription invoice is medicine money',
        PaymentService::purposeFromInvoice($invoiceId) === 'medicine',
        (string) PaymentService::purposeFromInvoice($invoiceId));
    check('the label the form shows matches the code',
        PaymentService::purposeLabel('medicine') === 'Medicine');
} catch (Throwable $e) {
    check('the payment status flow raised no exception', false, get_class($e) . ': ' . $e->getMessage());
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch(
    "SELECT COUNT(*) c FROM prescriptions WHERE company_id = ? AND notes = 'Payment status check'",
    [$companyId]
)['c'];
check('the check left no prescription behind', $left === 0, $left . ' rows');

echo str_repeat('-', 72) . "\n";
$totalChecks = count($checks);
echo ($failures === 0 ? 'OK  ' : 'FAILED  ') . ($totalChecks - $failures) . "/{$totalChecks} checks passed\n";
exit($failures === 0 ? 0 : 1);
