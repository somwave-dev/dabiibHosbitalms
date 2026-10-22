<?php

/**
 * SEVEN12 — sales invoice source classification check.
 *
 * Proves, against the real schema, that every invoice pathway is labelled from
 * the relationship that actually exists (and never guessed):
 *
 *   • prescription dispensing (strongest) wins over the prescription draft
 *   • prescription draft → Doctor Prescription + ref + patient/MRN/doctor
 *   • visit invoice → Hospital Visit + visit number
 *   • POS → Pharmacy POS (and says "walk-in counter sale" when it is one)
 *   • walk-in account → Walk-in Sale
 *   • named account → Customer Sale
 *   • no customer at all → Unknown / Legacy Source
 *   • legacy note references resolve only when the document exists in this
 *     company (a foreign / missing reference stays unlinked)
 *
 * Everything runs inside one transaction that is always rolled back, so no
 * invoice, prescription, visit, dispensing or customer row is left behind.
 *
 *   php tools/_sales-source-check.php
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

$companyId = (int) DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'];
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$patient = DB::fetch('SELECT id, full_name, mrn FROM patients WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
$doctor = DB::fetch('SELECT id, full_name FROM doctors WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
if (!$user || !$branchId || !$patient || !$doctor) {
    fwrite(STDERR, "Cannot run: need an active user, a branch, a patient and a doctor.\n");
    exit(2);
}
$userId = (int) $user['id'];
$_SESSION['user'] = ['id' => $userId, 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

ClinicService::ensureSchema();   // DDL commits — run before the transaction

$walkIn = DB::fetch("SELECT id, name FROM customers WHERE company_id = ? AND (code = 'WALK' OR name LIKE 'walk%') ORDER BY id LIMIT 1", [$companyId]);
$normalCustomer = DB::fetch(
    "SELECT id, name FROM customers WHERE company_id = ? AND id <> ? AND code <> 'WALK' AND name NOT LIKE 'walk%' ORDER BY id LIMIT 1",
    [$companyId, (int) ($walkIn['id'] ?? 0)]
);

DB::begin();
try {
    // ---- fixtures -----------------------------------------------------
    // A second company (inside the rolled-back transaction) proves that a note
    // or token from another tenant can never resolve here.
    $otherCompany = null;
    try {
        $currencyId = (int) (DB::fetch('SELECT currency_id FROM companies WHERE id = ?', [$companyId])['currency_id'] ?? 0);
        $otherId = DB::insert('companies', [
            'code' => 'TSRC' . random_int(100, 999),
            'name' => '__source check other company__',
            'currency_id' => $currencyId,
        ]);
        $otherBranch = DB::insert('branches', [
            'company_id' => $otherId,
            'code' => 'B1',
            'name' => 'Source check branch',
        ]);
        $otherCompany = ['id' => $otherId, 'branch_id' => $otherBranch];
    } catch (Throwable $e) {
        $otherCompany = null;
    }
    $customerId = (int) ($normalCustomer['id'] ?? 0);
    if ($customerId <= 0) {
        $customerId = DB::insert('customers', [
            'company_id' => $companyId,
            'code' => 'TST' . random_int(1000, 9999),
            'name' => '__source check customer__',
        ]);
    }
    $walkId = (int) ($walkIn['id'] ?? 0);
    if ($walkId <= 0) {
        $walkId = DB::insert('customers', [
            'company_id' => $companyId,
            'code' => 'WALK',
            'name' => 'Walk-in Customer',
        ]);
    }

    $mkInvoice = static function (array $over = []) use ($companyId, $branchId, $customerId): int {
        return DB::insert('sales_invoices', array_merge([
            'company_id' => $companyId,
            'branch_id' => $branchId,
            'customer_id' => $customerId,
            'invoice_no' => 'TSI-' . strtoupper(bin2hex(random_bytes(4))),
            'invoice_date' => date('Y-m-d'),
            'invoice_type' => 'standard',
            'status' => 'posted',
            'subtotal' => 10,
            'tax_amount' => 0,
            'discount_amount' => 0,
            'total_amount' => 10,
            'paid_amount' => 10,
            'cogs_amount' => 0,
        ], $over));
    };

    $rxNo = 'RX-TST-' . random_int(100000, 999999);
    $rxId = DB::insert('prescriptions', [
        'company_id' => $companyId,
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'prescription_no' => $rxNo,
        'prescription_date' => date('Y-m-d'),
        'status' => 'pending',
        'created_by' => $userId,
    ]);

    // 1. Prescription draft
    $draftInv = $mkInvoice(['notes' => 'Prescription ' . $rxNo]);
    DB::update('prescriptions', ['draft_sales_invoice_id' => $draftInv], 'id = ?', [$rxId]);
    $src = SalesInvoiceSource::forInvoices([['id' => $draftInv, 'customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => '']]);
    $one = $src[$draftInv] ?? [];
    check('draft invoice → Doctor Prescription', ($one['code'] ?? '') === 'prescription', (string) ($one['code'] ?? ''));
    check('draft invoice → prescription reference', ($one['ref'] ?? '') === $rxNo, (string) ($one['ref'] ?? ''));
    check('draft invoice → prescription route', ($one['route'] ?? '') === '#/prescriptions/view/' . $rxId, (string) ($one['route'] ?? ''));
    check('draft invoice → patient + MRN', ($one['patient_name'] ?? '') === $patient['full_name'] && ($one['mrn'] ?? '') === $patient['mrn']);
    check('draft invoice → prescribing doctor', ($one['doctor_name'] ?? '') === $doctor['full_name'], (string) ($one['doctor_name'] ?? ''));

    // 2. Dispensing wins over the draft link on the same invoice
    $dispNo = 'DSP-TST-' . random_int(1000, 9999);
    $dispInv = $mkInvoice(['notes' => 'Pharmacy dispensing ' . $dispNo . ' (Rx ' . $rxNo . ')']);
    DB::update('prescriptions', ['draft_sales_invoice_id' => $dispInv], 'id = ?', [$rxId]);
    DB::insert('pharmacy_dispensings', [
        'company_id' => $companyId,
        'branch_id' => $branchId,
        'prescription_id' => $rxId,
        'patient_id' => (int) $patient['id'],
        'dispensing_no' => $dispNo,
        'dispensing_date' => date('Y-m-d'),
        'status' => 'dispensed',
        'total_amount' => 10,
        'sales_invoice_id' => $dispInv,
        'dispensed_by' => $userId,
    ]);
    $one = SalesInvoiceSource::forInvoice($dispInv, [
        'customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => '', 'id' => $dispInv,
    ]);
    check('dispensed invoice → prescription', ($one['code'] ?? '') === 'prescription');
    check('dispensing is the recorded basis', ($one['basis'] ?? '') === 'dispensing', (string) ($one['basis'] ?? ''));

    // 3. Visit invoice
    $visitNo = 'VIS-TST-' . random_int(1000, 9999);
    $visitId = DB::insert('visits', [
        'company_id' => $companyId,
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'visit_no' => $visitNo,
        'visit_date' => date('Y-m-d'),
        'created_by' => $userId,
    ]);
    $visitInv = $mkInvoice(['notes' => 'Consultation ' . $visitNo . ' — ' . $doctor['full_name']]);
    DB::update('visits', ['sales_invoice_id' => $visitInv], 'id = ?', [$visitId]);
    $one = SalesInvoiceSource::forInvoice($visitInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'id' => $visitInv]);
    check('visit invoice → Hospital Visit', ($one['code'] ?? '') === 'visit', (string) ($one['code'] ?? ''));
    check('visit invoice → visit number', ($one['ref'] ?? '') === $visitNo);
    check('visit invoice → visit route', ($one['route'] ?? '') === '#/visits/' . $visitId);
    check('visit invoice → treating doctor', ($one['doctor_name'] ?? '') === $doctor['full_name']);

    // 4. POS
    $posInv = $mkInvoice(['invoice_type' => 'pos', 'customer_id' => $walkId]);
    $one = SalesInvoiceSource::forInvoice($posInv, ['customer_id' => $walkId, 'invoice_type' => 'pos', 'id' => $posInv]);
    check('POS invoice → Pharmacy POS', ($one['code'] ?? '') === 'pos');
    check('POS invoice → walk-in detail', stripos((string) ($one['detail'] ?? ''), 'walk-in') !== false, (string) ($one['detail'] ?? ''));

    // 5. Walk-in standard invoice
    $walkInv = $mkInvoice(['customer_id' => $walkId]);
    $one = SalesInvoiceSource::forInvoice($walkInv, ['customer_id' => $walkId, 'invoice_type' => 'standard', 'id' => $walkInv]);
    check('walk-in invoice → Walk-in Sale', ($one['code'] ?? '') === 'walk_in');

    // 6. Named account
    $custInv = $mkInvoice([]);
    $one = SalesInvoiceSource::forInvoice($custInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'id' => $custInv]);
    check('named account → Customer Sale', ($one['code'] ?? '') === 'customer');

    // 7. Nothing recorded at all → explicit legacy/unknown label. (A live
    //    invoice always has a customer FK, so this row is resolved purely by
    //    the helper — the same path an orphaned legacy row takes.)
    $one = SalesInvoiceSource::forInvoice(999999999, ['customer_id' => 0, 'invoice_type' => 'standard', 'notes' => '', 'id' => 999999999]);
    check('unlinked invoice → Unknown / Legacy Source', ($one['code'] ?? '') === 'unknown', (string) ($one['code'] ?? ''));
    check('unknown invoice label is explicit', ($one['label'] ?? '') === 'Unknown / Legacy Source');

    // 7b. A historical import is not guessed from its customer either.
    $importInv = $mkInvoice(['notes' => 'IMPORT|legacy-batch-1|row-44']);
    $one = SalesInvoiceSource::forInvoice($importInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => 'IMPORT|legacy-batch-1|row-44', 'id' => $importInv]);
    check('imported invoice → Unknown / Legacy Source', ($one['code'] ?? '') === 'unknown', (string) ($one['code'] ?? ''));
    check('imported invoice is marked legacy', ($one['basis'] ?? '') === 'legacy', (string) ($one['basis'] ?? ''));

    // 8. Legacy note resolves to the real prescription
    $noteInv = $mkInvoice(['notes' => 'Prescription ' . $rxNo . ' — review lines then post']);
    $one = SalesInvoiceSource::forInvoice($noteInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => 'Prescription ' . $rxNo, 'id' => $noteInv]);
    check('legacy note → prescription', ($one['code'] ?? '') === 'prescription');
    check('legacy note is flagged as legacy', !empty($one['is_legacy']));
    check('legacy note → correct prescription id', ($one['prescription_id'] ?? 0) === $rxId);

    // 9. A note that points nowhere must not invent a source
    $brokenInv = $mkInvoice(['notes' => 'Prescription RX-DOES-NOT-EXIST']);
    $one = SalesInvoiceSource::forInvoice($brokenInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => 'Prescription RX-DOES-NOT-EXIST', 'id' => $brokenInv]);
    check('broken note falls back to the account', ($one['code'] ?? '') === 'customer', (string) ($one['code'] ?? ''));

    // 10. Note parser units
    check('parseNote reads "(Rx …)"', (SalesInvoiceSource::parseNote('Pharmacy dispensing DSP-1 (Rx RX-9)')['no'] ?? '') === 'RX-9');
    check('parseNote reads Consultation', (SalesInvoiceSource::parseNote('Consultation VIS-7 — Dr Ali')['no'] ?? '') === 'VIS-7');
    check('parseNote ignores unrelated notes', SalesInvoiceSource::parseNote('Counter sale') === null);

    // 11. Company isolation: a prescription of another company must not resolve
    if ($otherCompany) {
        $otherId = (int) $otherCompany['id'];
        $otherBranch = (int) ($otherCompany['branch_id'] ?? 0);
        if ($otherBranch > 0) {
            $otherRxNo = 'RX-OTHER-' . random_int(100000, 999999);
            DB::insert('prescriptions', [
                'company_id' => $otherId,
                'branch_id' => $otherBranch,
                'patient_id' => (int) $patient['id'],
                'doctor_id' => (int) $doctor['id'],
                'prescription_no' => $otherRxNo,
                'prescription_date' => date('Y-m-d'),
                'status' => 'pending',
                'created_by' => $userId,
            ]);
            $foreignInv = $mkInvoice(['notes' => 'Prescription ' . $otherRxNo]);
            $one = SalesInvoiceSource::forInvoice($foreignInv, ['customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => 'Prescription ' . $otherRxNo, 'id' => $foreignInv]);
            check('foreign prescription note is not linked', ($one['code'] ?? '') === 'customer', (string) ($one['code'] ?? ''));
        } else {
            check('company isolation (skipped)', true, 'no branch for the second company');
        }
    } else {
        check('company isolation (skipped)', true, 'only one company in this database');
    }

    // 12. Details payload carries the same source
    $svc = new SalesService();
    $details = $svc->getInvoice($visitInv);
    check('getInvoice attaches the source', ($details['source']['code'] ?? '') === 'visit', (string) ($details['source']['code'] ?? ''));
    check('getInvoice source has a route', ($details['source']['route'] ?? '') === '#/visits/' . $visitId);

    // 13. The invoice LIST resolves every row in one batch (what the Sales
    //     table's Source column reads). Rows must keep their own source — a
    //     batch must never leak a neighbour's relationship into another row.
    $batch = SalesInvoiceSource::forInvoices([
        ['id' => $visitInv, 'customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => ''],
        ['id' => $posInv, 'customer_id' => $walkId, 'invoice_type' => 'pos', 'notes' => ''],
        ['id' => $walkInv, 'customer_id' => $walkId, 'invoice_type' => 'standard', 'notes' => ''],
        ['id' => $custInv, 'customer_id' => $customerId, 'invoice_type' => 'standard', 'notes' => ''],
        ['id' => $importInv, 'customer_id' => 0, 'invoice_type' => 'standard', 'notes' => 'IMPORT|legacy|1'],
    ]);
    check('batch classifies every listed invoice', count($batch) === 5, (string) count($batch));
    check('batch: visit row keeps its own source', ($batch[$visitInv]['code'] ?? '') === 'visit', (string) ($batch[$visitInv]['code'] ?? ''));
    check('batch: visit row keeps its own reference', ($batch[$visitInv]['ref'] ?? '') === $visitNo, (string) ($batch[$visitInv]['ref'] ?? ''));
    check('batch: POS row keeps its own source', ($batch[$posInv]['code'] ?? '') === 'pos', (string) ($batch[$posInv]['code'] ?? ''));
    check('batch: walk-in row is not labelled as visit/POS', ($batch[$walkInv]['code'] ?? '') === 'walk_in', (string) ($batch[$walkInv]['code'] ?? ''));
    check('batch: customer row stays a customer sale', ($batch[$custInv]['code'] ?? '') === 'customer', (string) ($batch[$custInv]['code'] ?? ''));
    check('batch: legacy row stays unknown', ($batch[$importInv]['code'] ?? '') === 'unknown', (string) ($batch[$importInv]['code'] ?? ''));
    // The list prints the label straight from the payload, so it has to be a
    // real label, never an empty string (an empty cell is what we are fixing).
    $labelsOk = true;
    foreach ([$visitInv, $posInv, $walkInv, $custInv, $importInv] as $bid) {
        if (($batch[$bid]['label'] ?? '') !== SalesInvoiceSource::label((string) ($batch[$bid]['code'] ?? ''))) {
            $labelsOk = false;
        }
    }
    check('batch: every row carries its display label', $labelsOk);
} catch (Throwable $e) {
    check('unexpected error', false, get_class($e) . ': ' . $e->getMessage());
} finally {
    DB::rollBack();
}

$total = count($checks);
$passed = $total - $failures;
echo "\n{$passed}/{$total} checks passed.\n";
echo $failures === 0 ? "OK sales-source-check\n" : "FAILED sales-source-check\n";
exit($failures === 0 ? 0 : 1);
