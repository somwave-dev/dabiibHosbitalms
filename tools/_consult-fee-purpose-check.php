<?php

/**
 * SEVEN12 — the consultation fee is real money, and every payment says what it
 * settles.
 *
 * Proves, against the live schema and services:
 *
 *   - a visit created for a doctor with a fee is billed that fee by default
 *     (no checkbox needed) — the patient owes it,
 *   - completing the consultation posts the sales invoice with the visit no.
 *     and the doctor's name, so the charge is captured in the system,
 *   - the auto-recorded payment carries purpose = consultation,
 *   - an explicit "charge nothing" on a visit is still respected,
 *   - the booking decides the fee: a visit opened from an appointment inherits
 *     that appointment's fee, discount and on/off switch as-is (fees are no
 *     longer re-decided on the consultation page),
 *   - payments.purpose exists and only known codes are stored,
 *   - a manual payment keeps the purpose it was given and the register can
 *     print its label.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (the purpose column is added before it — DDL commits implicitly).
 *
 *   php tools/_consult-fee-purpose-check.php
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
if (!$companyId || !$branchId || !$user) {
    fwrite(STDERR, "Cannot run: need a company, a branch and an active user.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

echo "Consultation fee / payment purpose check\n";
echo str_repeat('-', 72) . "\n";

/* Schema + labels run before the transaction: ALTER commits implicitly. */

PaymentService::ensurePurposeColumn();
check('payments gained a purpose column', (bool) DB::fetch("SHOW COLUMNS FROM `payments` LIKE 'purpose'"));
check('a known code is normalised', PaymentService::normalizePurpose(' Consultation ') === 'consultation');
check('an unknown code is dropped', PaymentService::normalizePurpose('xyz') === null);
check('labels read like the UI', PaymentService::purposeLabel('refund') === 'Refund');

$doctor = DB::fetch(
    'SELECT id, full_name, consultation_fee FROM doctors
     WHERE company_id = ? AND archived_at IS NULL AND consultation_fee > 0 ORDER BY id LIMIT 1',
    [$companyId]
);
$patient = DB::fetch(
    'SELECT id, customer_id FROM patients
     WHERE company_id = ? AND customer_id IS NOT NULL AND archived_at IS NULL ORDER BY id LIMIT 1',
    [$companyId]
);
$method = DB::fetch('SELECT id FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [$companyId]);
$wallet = DB::fetch('SELECT id FROM money_accounts WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);

if (!$doctor || !$patient || !$method || !$wallet) {
    fwrite(STDERR, "Cannot run: need a doctor with a fee, a patient with a customer account, a payment method and a money account.\n");
    exit(2);
}

$visits = new VisitService();
$payments = new PaymentService();

// Warm the schema up BEFORE the transaction: CREATE TABLE IF NOT EXISTS (and
// any other DDL) commits implicitly and would silently end our rollback.
ClinicService::ensureSchema();
DocReference::ensureSchema();
DocReference::ensureUniqueIndexes();
JournalPostingGuard::ensureSchema();
MoneyAccountService::ensureSchema();
PaymentService::ensurePurposeColumn();

DB::begin();
try {
    /* 1. Opening a consultation bills the doctor's fee by default */

    $visit = $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'visit_type' => 'opd',
        'chief_complaint' => 'Check: consultation fee',
    ]);
    check('the visit carries the doctor fee', (float) $visit['consultation_fee'] === (float) $doctor['consultation_fee'],
        'fee ' . $visit['consultation_fee']);
    check('the fee is charged without ticking anything', (int) $visit['charge_consultation'] === 1);

    /* 2. Completing posts the invoice + the payment, both labelled */

    $net = (float) $visit['consultation_net'];
    $done = $visits->complete((int) $visit['id'], [
        'diagnosis' => 'Check: consultation fee',
        'payment_method_id' => (int) $method['id'],
        'money_account_id' => (int) $wallet['id'],
        'payment_amount' => $net,
    ]);
    $invoiceId = (int) ($done['sales_invoice_id'] ?? 0);
    check('completing posts a sales invoice', $invoiceId > 0, 'invoice #' . $invoiceId);
    $invoice = $invoiceId ? DB::fetch('SELECT id, total_amount, notes FROM sales_invoices WHERE id = ?', [$invoiceId]) : null;
    check('the invoice is for the fee', $invoice && (float) $invoice['total_amount'] === $net, $net . ' expected');
    check('the invoice says what it is (visit no. + doctor)',
        $invoice && str_contains((string) $invoice['notes'], 'Consultation ' . $done['visit_no'])
        && str_contains((string) $invoice['notes'], (string) $doctor['full_name']),
        (string) ($invoice['notes'] ?? ''));

    $pay = DB::fetch('SELECT * FROM payments WHERE company_id = ? ORDER BY id DESC LIMIT 1', [$companyId]);
    check('the fee payment was recorded', $pay && abs((float) $pay['amount'] - $net) < 0.0001, (string) ($pay['amount'] ?? ''));
    check('the payment is marked as a consultation', $pay && ($pay['purpose'] ?? '') === 'consultation', (string) ($pay['purpose'] ?? ''));
    check('the payment names the doctor',
        $pay && str_contains((string) $pay['notes'], (string) $doctor['full_name']),
        (string) ($pay['notes'] ?? ''));


    /* 3. A manual payment keeps the purpose it was given */

    $manual = $payments->createAndPost([
        'branch_id' => $branchId,
        'party_type' => 'customer',
        'customer_id' => (int) $patient['customer_id'],
        'payment_method_id' => (int) $method['id'],
        'money_account_id' => (int) $wallet['id'],
        'amount' => 5,
        'payment_date' => date('Y-m-d'),
        'purpose' => 'medicine',
        'notes' => 'Check: medicine money',
    ]);
    check('a manual payment stores its purpose', ($manual['purpose'] ?? '') === 'medicine', (string) ($manual['purpose'] ?? ''));

    $register = $payments->listUnifiedRegister(['per_page' => 25]);
    $row = null;
    foreach ($register['rows'] as $r) {
        if ((int) ($r['id'] ?? 0) === (int) $manual['id'] && ($r['row_kind'] ?? '') === 'payment') {
            $row = $r;
            break;
        }
    }
    check('the register returns the purpose', $row && ($row['purpose'] ?? '') === 'medicine', (string) ($row['purpose'] ?? ''));
    check('the register can print its label', $row && PaymentService::purposeLabel($row['purpose']) === 'Medicine');

    /* 4. The form can still waive the fee for one visit */

    $waived = $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'visit_type' => 'opd',
        'charge_consultation' => 0,
        'consultation_fee' => (float) $doctor['consultation_fee'],
    ]);
    check('an explicit "do not charge" is respected', (int) $waived['charge_consultation'] === 0);
    $finished = $visits->complete((int) $waived['id'], []);
    check('a waived fee posts no invoice', empty($finished['sales_invoice_id']));

    /* 5. The booking decides the fee — the consultation only inherits it */

    $appointments = new AppointmentService();
    $fee = (float) $doctor['consultation_fee'];

    $freeBooking = $appointments->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'appointment_date' => date('Y-m-d'),
        'consultation_fee' => $fee,
        'charge_consultation' => 0,
        'notes' => 'Check: booked without charge',
    ]);
    check('a booking can state "do not charge"', (int) $freeBooking['charge_consultation'] === 0);

    $fromFree = $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'appointment_id' => (int) $freeBooking['id'],
        'visit_type' => 'opd',
        'chief_complaint' => 'Check: booked without charge',
    ]);
    check('the visit keeps the booked "do not charge"',
        (int) $fromFree['charge_consultation'] === 0, 'visit says ' . $fromFree['charge_consultation']);
    $freeDone = $visits->complete((int) $fromFree['id'], []);
    check('completing it posts no invoice', empty($freeDone['sales_invoice_id']));

    $half = round($fee / 2, 2);
    $discountedBooking = $appointments->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'appointment_date' => date('Y-m-d'),
        'consultation_fee' => $fee,
        'consultation_discount' => $half,
        'notes' => 'Check: discounted booking',
    ]);
    $fromBooked = $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'appointment_id' => (int) $discountedBooking['id'],
        'visit_type' => 'opd',
        'chief_complaint' => 'Check: discounted booking',
    ]);
    check('the visit keeps the booked fee', abs((float) $fromBooked['consultation_fee'] - $fee) < 0.0001,
        'fee ' . $fromBooked['consultation_fee']);
    check('the visit keeps the booked discount',
        abs((float) $fromBooked['consultation_discount'] - $half) < 0.0001,
        'discount ' . $fromBooked['consultation_discount']);
    check('the visit nets the booked amount',
        abs((float) $fromBooked['consultation_net'] - round($fee - $half, 2)) < 0.0001,
        'net ' . $fromBooked['consultation_net']);

    $bookedDone = $visits->complete((int) $fromBooked['id'], [
        'payment_method_id' => (int) $method['id'],
        'money_account_id' => (int) $wallet['id'],
        'payment_amount' => round($fee - $half, 2),
    ]);
    $bookedInvoice = !empty($bookedDone['sales_invoice_id'])
        ? DB::fetch('SELECT total_amount FROM sales_invoices WHERE id = ?', [(int) $bookedDone['sales_invoice_id']])
        : null;
    check('completing a booked visit charges the net booked amount',
        $bookedInvoice && abs((float) $bookedInvoice['total_amount'] - round($fee - $half, 2)) < 0.0001,
        'invoice ' . (string) ($bookedInvoice['total_amount'] ?? 'none'));
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch("SELECT COUNT(*) c FROM visits WHERE company_id = ? AND chief_complaint LIKE 'Check:%'", [$companyId])['c'];
check('the check left no visit behind', $left === 0, $left . ' rows');

echo str_repeat('-', 72) . "\n";
$total = count($checks);
echo ($failures === 0 ? 'OK  ' : 'FAILED  ') . ($total - $failures) . "/{$total} checks passed\n";
exit($failures === 0 ? 0 : 1);
