<?php
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

DB::boot(require $backend . '/config/database.php');
session_start();

$checks = [];
$failures = 0;

function check(string $label, $ok, string $detail = ''): void
{
    global $checks, $failures;
    $checks[] = (bool) $ok;
    if (!$ok) {
        $failures++;
    }
    echo ($ok ? '  PASS ' : '  FAIL ') . $label . ($detail !== '' ? '  — ' . $detail : '') . "\n";
}

$companyId = (int) (DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'] ?? 0);
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$location = DB::fetch('SELECT id FROM locations WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
if (!$companyId || !$branchId || !$user) {
    fwrite(STDERR, "Cannot run: need a company, a branch and an active user.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name'], 'company_id' => $companyId];
$_SESSION['context'] = [
    'company_id' => $companyId,
    'branch_id' => $branchId,
    'location_id' => (int) ($location['id'] ?? 0),
];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['location_ids'] = $location ? [(int) $location['id']] : [];
$_SESSION['permissions'] = ['*'];

echo "Appointment money check\n";
echo str_repeat('-', 72) . "\n";

$doctor = DB::fetch(
    'SELECT id, full_name, consultation_fee FROM doctors
     WHERE company_id = ? AND archived_at IS NULL AND consultation_fee > 0 ORDER BY id LIMIT 1',
    [$companyId]
);
$patient = DB::fetch(
    'SELECT p.id, p.customer_id, p.full_name FROM patients p
     WHERE p.company_id = ? AND p.customer_id IS NOT NULL AND p.archived_at IS NULL ORDER BY p.id LIMIT 1',
    [$companyId]
);
$method = DB::fetch('SELECT id FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [$companyId]);
$wallet = DB::fetch(
    'SELECT id, name FROM money_accounts
     WHERE company_id = ? AND is_active = 1 AND gl_account_id IS NOT NULL
     ORDER BY id LIMIT 1',
    [$companyId]
);
$unit = DB::fetch('SELECT id FROM units WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);

if (!$doctor || !$patient || !$method || !$wallet || !$unit) {
    fwrite(STDERR, "Cannot run: need a doctor with a fee, a patient with a customer account, a payment method, a money account with a GL link and a unit.\n");
    exit(2);
}

// Schema first: these helpers create tables/columns, and DDL commits implicitly.
ClinicService::ensureSchema();
DocReference::ensureSchema();
DocReference::ensureUniqueIndexes();
JournalPostingGuard::ensureSchema();
MoneyAccountService::ensureSchema();
PaymentService::ensurePurposeColumn();
SalesService::touchReturnSchema();

$appointments = new AppointmentService();
$visits = new VisitService();
$payments = new PaymentService();

$fee = Money::round((float) $doctor['consultation_fee']);
$discount = Money::round($fee / 5); // 20% off: 15 → 12
$net = Money::round($fee - $discount);
$stamp = substr((string) microtime(true), -5);

function bookNow(array $extra): array
{
    return $GLOBALS['appointments']->create(array_merge([
        'branch_id' => $GLOBALS['branchId'],
        'patient_id' => (int) $GLOBALS['patient']['id'],
        'doctor_id' => (int) $GLOBALS['doctor']['id'],
        'appointment_date' => date('Y-m-d'),
        'consultation_fee' => $GLOBALS['fee'],
        'consultation_discount' => $GLOBALS['discount'],
        'notes' => 'Check: ' . $GLOBALS['stamp'],
    ], $extra));
}

function payForAppointment(array $appt, float $amount): array
{
    return $GLOBALS['payments']->createAndPost([
        'branch_id' => $GLOBALS['branchId'],
        'party_type' => 'customer',
        'customer_id' => (int) $GLOBALS['patient']['customer_id'],
        'payment_method_id' => (int) $GLOBALS['method']['id'],
        'money_account_id' => (int) $GLOBALS['wallet']['id'],
        'payment_date' => date('Y-m-d'),
        'amount' => $amount,
        'purpose' => 'consultation',
        'notes' => 'Check: appointment ' . $appt['appointment_no'],
        'allocations' => [['appointment_id' => (int) $appt['id'], 'amount' => $amount]],
    ]);
}

DB::begin();
try {
    /* 1. Clinic general fee is the fallback; the doctor's own fee still wins */

    ClinicService::saveSettings(['consultation_fee' => 20, 'booking_advance' => 0]);
    $settings = ClinicService::settings();
    check('the general fee is saved for the clinic', abs($settings['consultation_fee'] - 20) < 0.0001,
        (string) $settings['consultation_fee']);
    check('collecting at booking is off by default here', $settings['booking_advance'] === false);

    $plain = bookNow([]);
    check('a doctor with a fee keeps that fee', abs((float) $plain['consultation_fee'] - $fee) < 0.0001,
        (string) $plain['consultation_fee']);

    $freeDoctorId = DB::insert('doctors', [
        'company_id' => $companyId,
        'doctor_no' => 'DOC-CHK-' . $stamp,
        'full_name' => 'Dr Check ' . $stamp,
        'consultation_fee' => 0,
        'status' => 'active',
        'created_by' => (int) $user['id'],
    ]);
    $viaClinic = $appointments->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => $freeDoctorId,
        'appointment_date' => date('Y-m-d'),
        'notes' => 'Check: ' . $stamp . ' clinic fee',
    ]);
    check('a doctor without a fee is billed the clinic general fee',
        abs((float) $viaClinic['consultation_fee'] - 20) < 0.0001, (string) $viaClinic['consultation_fee']);

    /* 2. An unpaid booking is offered to the payment form */

    check('booking fee minus discount = net', abs((float) $plain['consultation_net'] - $net) < 0.0001,
        (string) $plain['consultation_net']);
    check('nothing is invoiced until money is taken', empty($plain['invoice']));
    check('the booking shows what is due', abs((float) $plain['balance'] - $net) < 0.0001, (string) $plain['balance']);
    check('the booking offers "take payment"', !empty($plain['can_collect']));

    $fees = $appointments->openFees((int) $patient['customer_id']);
    $mine = null;
    foreach ($fees as $row) {
        if ((int) $row['id'] === (int) $plain['id']) {
            $mine = $row;
            break;
        }
    }
    check('the payment form lists the unpaid booking', $mine !== null);
    check('it is listed as an appointment, not an invoice',
        $mine && ($mine['kind'] ?? '') === 'appointment' && ($mine['appointment_id'] ?? 0) === (int) $plain['id']);
    check('its due is the net fee', $mine && abs((float) $mine['balance'] - $net) < 0.0001,
        (string) ($mine['balance'] ?? 'none'));


    /* 3. Paying the booking raises the invoice, links it and marks it paid */

    $receipt = payForAppointment($plain, $net);
    check('the receipt is posted', ($receipt['status'] ?? '') === 'posted', (string) ($receipt['status'] ?? ''));
    check('the receipt is fully allocated', abs((float) $receipt['allocated_amount'] - $net) < 0.0001,
        (string) ($receipt['allocated_amount'] ?? ''));

    $paidBooking = $appointments->get((int) $plain['id']);
    check('the booking now holds an invoice', !empty($paidBooking['invoice']['id']));
    check('the invoice is for the net fee',
        !empty($paidBooking['invoice']) && abs((float) $paidBooking['invoice']['total_amount'] - $net) < 0.0001,
        (string) ($paidBooking['invoice']['total_amount'] ?? 'none'));
    check('the booking reads as paid', abs((float) $paidBooking['paid_amount'] - $net) < 0.0001
        && abs((float) $paidBooking['balance']) < 0.0001,
        'paid ' . $paidBooking['paid_amount'] . ' / due ' . $paidBooking['balance']);
    check('nothing is left to collect', empty($paidBooking['can_collect']));
    $invNotes = (string) (DB::fetch(
        'SELECT notes FROM sales_invoices WHERE id = ? AND company_id = ?',
        [(int) $paidBooking['invoice']['id'], $companyId]
    )['notes'] ?? '');
    check('the invoice says which booking it settles', str_contains($invNotes, (string) $plain['appointment_no']), $invNotes);

    $stillListed = false;
    foreach ($appointments->openFees((int) $patient['customer_id']) as $row) {
        if ((int) $row['id'] === (int) $plain['id']) {
            $stillListed = true;
        }
    }
    check('a paid booking drops off the payment form', !$stillListed);

    $listRow = null;
    foreach ($appointments->list(['per_page' => 20, 'search' => (string) $plain['appointment_no']])['rows'] as $row) {
        if ((int) $row['id'] === (int) $plain['id']) {
            $listRow = $row;
        }
    }
    check('the appointments list marks the booking paid',
        $listRow && ($listRow['payment_state'] ?? '') === 'paid'
        && abs((float) $listRow['paid_amount'] - $net) < 0.0001,
        json_encode(['state' => $listRow['payment_state'] ?? null, 'paid' => $listRow['paid_amount'] ?? null]));

    /* 4. The consultation reuses that invoice — the fee is billed once */

    $invoiceId = (int) $paidBooking['invoice']['id'];
    $visit = $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'appointment_id' => (int) $plain['id'],
        'visit_type' => 'opd',
        'chief_complaint' => 'Check: ' . $stamp,
    ]);
    check('the consultation inherits the booked fee', abs((float) $visit['consultation_fee'] - $fee) < 0.0001,
        (string) $visit['consultation_fee']);
    check('the consultation carries the booking invoice', (int) ($visit['sales_invoice_id'] ?? 0) === $invoiceId,
        (string) ($visit['sales_invoice_id'] ?? 'none'));

    $done = $visits->complete((int) $visit['id'], []);
    check('completing it does not bill the fee again', (int) ($done['sales_invoice_id'] ?? 0) === $invoiceId,
        (string) ($done['sales_invoice_id'] ?? 'none'));
    $sameInvoices = (int) (DB::fetch(
        'SELECT COUNT(*) c FROM sales_invoices WHERE company_id = ? AND customer_id = ? AND notes LIKE ?',
        [$companyId, (int) $patient['customer_id'], '%' . $plain['appointment_no'] . '%']
    )['c'] ?? 0);
    check('exactly one invoice exists for the booking', $sameInvoices === 1, $sameInvoices . ' invoices');
    check('the invoice stays paid after the visit', abs((float) DB::fetch(
        'SELECT paid_amount - total_amount AS d FROM sales_invoices WHERE id = ?',
        [$invoiceId]
    )['d']) < 0.0001);


    /* 5. Cancelling a paid booking before the consultation refunds the money */

    $toCancel = bookNow([]);
    payForAppointment($toCancel, $net);
    $paidCancel = $appointments->get((int) $toCancel['id']);
    check('the second booking is paid', abs((float) $paidCancel['paid_amount'] - $net) < 0.0001,
        (string) $paidCancel['paid_amount']);
    check('it can still be refunded', !empty($paidCancel['can_refund']));

    $cancelled = $appointments->setStatus((int) $toCancel['id'], 'cancelled');
    $release = $cancelled['release'] ?? [];
    check('cancelling refunds what was paid', abs((float) ($release['refunded'] ?? 0) - $net) < 0.0001,
        (string) ($release['refunded'] ?? '0') . ' of ' . $net);
    check('the refund is a posted return', !empty($release['return_no']), (string) ($release['return_no'] ?? ''));
    $ret = DB::fetch(
        'SELECT status, cash_refund_amount, refund_method FROM sales_returns WHERE return_no = ?',
        [(string) ($release['return_no'] ?? '')]
    );
    check('the return is posted with a cash refund',
        $ret && ($ret['status'] ?? '') === 'posted'
        && abs((float) $ret['cash_refund_amount'] - $net) < 0.0001
        && ($ret['refund_method'] ?? '') === 'wallet',
        json_encode($ret));

    $afterCancel = $appointments->get((int) $toCancel['id']);
    check('the booking is cancelled', ($afterCancel['status'] ?? '') === 'cancelled');
    check('nothing is left to refund', abs((float) $afterCancel['refund_due']) < 0.0001,
        (string) $afterCancel['refund_due']);
    check('the refund is on the booking', abs((float) $afterCancel['refunded_amount'] - $net) < 0.0001,
        (string) $afterCancel['refunded_amount']);
    check('a refunded booking cannot be refunded twice', empty($afterCancel['can_refund']));

    /* 5b. Cancelling an invoiced booking nobody paid for removes the invoice */

    $unpaid = bookNow([]);
    $unpaidInvoice = $appointments->invoiceFor((int) $unpaid['id']);
    $unpaidState = $appointments->get((int) $unpaid['id']);
    check('an invoiced but unpaid booking shows the full fee due',
        abs((float) $unpaidState['balance'] - $net) < 0.0001, (string) $unpaidState['balance']);
    $unpaidCancel = $appointments->setStatus((int) $unpaid['id'], 'cancelled');
    $unpaidRelease = $unpaidCancel['release'] ?? [];
    check('cancelling it refunds nothing', abs((float) ($unpaidRelease['refunded'] ?? 0)) < 0.0001,
        (string) ($unpaidRelease['refunded'] ?? '0'));
    check('the open invoice is removed, not left as a receivable',
        !DB::fetch('SELECT id FROM sales_invoices WHERE id = ?', [(int) $unpaidInvoice['id']]),
        'invoice #' . (int) $unpaidInvoice['id']);

    /* 6. A consultation that already started is not refunded here */

    $started = bookNow([]);
    payForAppointment($started, $net);
    $visits->create([
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'appointment_id' => (int) $started['id'],
        'visit_type' => 'opd',
        'chief_complaint' => 'Check: ' . $stamp . ' started',
    ]);
    $startedPaid = $appointments->get((int) $started['id']);
    check('a started consultation is not refundable from the booking', empty($startedPaid['can_refund']),
        (string) ($startedPaid['refund_blocked_reason'] ?? ''));
    $startedCancel = $appointments->setStatus((int) $started['id'], 'cancelled');
    $startedRelease = $startedCancel['release'] ?? [];
    check('cancelling it refunds nothing', abs((float) ($startedRelease['refunded'] ?? 0)) < 0.0001,
        (string) ($startedRelease['refunded'] ?? '0'));
    check('and says where to refund instead', str_contains((string) ($startedRelease['note'] ?? ''), 'Sales'),
        (string) ($startedRelease['note'] ?? ''));

    /* 7. "Collect at booking" is a setting, and it must be paid in full */

    ClinicService::saveSettings(['booking_advance' => 1]);
    check('the setting is read back', ClinicService::bookingAdvanceRequired() === true);

    $refused = false;
    try {
        bookNow([]);
    } catch (AppException $e) {
        $refused = $e->getCode() === 422 && str_contains($e->getMessage(), 'at booking');
    }
    check('booking without a wallet is refused when the fee must be paid up-front', $refused);

    $shortPaid = false;
    try {
        bookNow(['pay_now' => 1, 'money_account_id' => (int) $wallet['id'], 'pay_now_amount' => Money::round($net - 1)]);
    } catch (AppException $e) {
        $shortPaid = $e->getCode() === 422;
    }
    check('a part payment at booking is refused', $shortPaid);

    $advance = bookNow(['pay_now' => 1, 'money_account_id' => (int) $wallet['id']]);
    check('a paid booking is invoiced and settled in one step',
        !empty($advance['invoice']['id']) && abs((float) $advance['paid_amount'] - $net) < 0.0001,
        'paid ' . ($advance['paid_amount'] ?? '0'));
    check('the advance payment is marked as a consultation',
        ($advance['payments'][0]['purpose'] ?? '') === 'consultation',
        (string) ($advance['payments'][0]['purpose'] ?? 'none'));

    /* 8. An invoiced booking keeps its fee */

    $feeLocked = false;
    try {
        $appointments->update((int) $advance['id'], ['consultation_fee' => $fee + 5]);
    } catch (AppException $e) {
        $feeLocked = $e->getCode() === 422 && str_contains($e->getMessage(), 'invoiced');
    }
    check('the fee cannot be changed behind the invoice', $feeLocked);

    ClinicService::saveSettings(['booking_advance' => 0, 'consultation_fee' => 0]);
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch("SELECT COUNT(*) c FROM appointments WHERE company_id = ? AND notes LIKE 'Check:%'", [$companyId])['c'];
check('the check left no appointment behind', $left === 0, $left . ' rows');

echo str_repeat('-', 72) . "\n";
$total = count($checks);
echo ($failures === 0 ? 'OK  ' : 'FAILED  ') . ($total - $failures) . "/{$total} checks passed\n";
exit($failures === 0 ? 0 : 1);

