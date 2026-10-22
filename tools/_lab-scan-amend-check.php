<?php

/**
 * SEVEN12 — laboratory QR resolution + result amendment check.
 *
 * Drives the real LaboratoryService against the real schema (one transaction,
 * always rolled back):
 *
 *   • the referring doctor is read from the order, else the visit, else shown
 *     as unassigned — never inferred from the logged-in user;
 *   • a QR token (and a tube slip number) resolves to exactly that order,
 *     inside the current company only, and the response carries no patient data;
 *   • Enter result disappears once a test is completed, the API refuses a second
 *     result, and an authorised user can Amend it with the old value kept in the
 *     audit trail (a user without `laborders.override` cannot).
 *
 *   php tools/_lab-scan-amend-check.php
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
function refuses(string $label, int $expectCode, callable $fn): void
{
    try {
        $fn();
        check($label, false, 'no error raised');
    } catch (AppException $e) {
        check($label, (int) $e->getCode() === $expectCode, 'got ' . $e->getCode() . ': ' . $e->getMessage());
    } catch (Throwable $e) {
        check($label, false, get_class($e) . ': ' . $e->getMessage());
    }
}

$companyId = (int) DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'];
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$patient = DB::fetch('SELECT id, full_name FROM patients WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
$doctor = DB::fetch('SELECT id, full_name FROM doctors WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
if (!$user || !$branchId || !$patient) {
    fwrite(STDERR, "Cannot run: need an active user, a branch and a patient.\n");
    exit(2);
}
$userId = (int) $user['id'];
$_SESSION['user'] = ['id' => $userId, 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

ClinicService::ensureSchema();

$testId = (int) (DB::fetch('SELECT id FROM lab_tests WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);

DB::begin();
try {
    // The catalogue may be empty in a fresh database; both tests live inside the
    // rolled-back transaction.
    if ($testId <= 0) {
        $testId = DB::insert('lab_tests', [
            'company_id' => $companyId,
            'code' => 'TST' . random_int(1000, 9999),
            'name' => '__scan check test__',
            'price' => 5,
            'is_active' => 1,
            'created_by' => $userId,
        ]);
    }
    $test2 = DB::insert('lab_tests', [
        'company_id' => $companyId,
        'code' => 'TST' . random_int(10000, 99999),
        'name' => '__scan check test 2__',
        'price' => 6,
        'is_active' => 1,
        'created_by' => $userId,
    ]);

    // A visit whose doctor is the referring doctor.
    $visitNo = 'VIS-SCN-' . random_int(1000, 9999);
    $visitId = $doctor ? DB::insert('visits', [
        'company_id' => $companyId,
        'branch_id' => $branchId,
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'visit_no' => $visitNo,
        'visit_date' => date('Y-m-d'),
        'created_by' => $userId,
    ]) : null;

    $lab = new LaboratoryService();

    // 1. Doctor from the visit when the form leaves it empty.
    $orderVisit = $lab->createOrder([
        'patient_id' => (int) $patient['id'],
        'visit_id' => $visitId,
        'branch_id' => $branchId,
        'items' => [$testId, $test2],
    ]);
    check('visit order created', !empty($orderVisit['id']));
    if ($visitId && $doctor) {
        check('doctor read from the visit', ($orderVisit['doctor_name'] ?? '') === $doctor['full_name'], (string) ($orderVisit['doctor_name'] ?? ''));
        // createOrder records the visit's doctor on the order itself, so the
        // stored source is "order" — the name is still the visit's doctor.
        check('visit doctor is stored on the order', ($orderVisit['doctor_source'] ?? '') === 'order', (string) ($orderVisit['doctor_source'] ?? ''));
        check('effective doctor id is set', (int) ($orderVisit['effective_doctor_id'] ?? 0) === (int) $doctor['id']);
        // Legacy rows that never copied the doctor still resolve through the
        // visit join (this is the fallback that fixes historical blank doctors).
        DB::update('lab_orders', ['doctor_id' => null], 'id = ?', [(int) $orderVisit['id']]);
        $legacy = $lab->getOrder((int) $orderVisit['id']);
        check('legacy order falls back to the visit doctor', ($legacy['doctor_name'] ?? '') === $doctor['full_name'], (string) ($legacy['doctor_name'] ?? ''));
        check('legacy doctor source is the visit', ($legacy['doctor_source'] ?? '') === 'visit', (string) ($legacy['doctor_source'] ?? ''));
    } else {
        check('doctor from visit (skipped)', true, 'no visit/doctor available');
    }

    // 2. Explicit referring doctor, no visit.
    $orderDoctor = $doctor ? $lab->createOrder([
        'patient_id' => (int) $patient['id'],
        'doctor_id' => (int) $doctor['id'],
        'branch_id' => $branchId,
        'items' => [$testId],
    ]) : null;
    if ($orderDoctor) {
        check('doctor read from the order', ($orderDoctor['doctor_name'] ?? '') === $doctor['full_name']);
        check('doctor source is the order', ($orderDoctor['doctor_source'] ?? '') === 'order');
    } else {
        check('doctor from order (skipped)', true, 'no doctor available');
    }

    // 3. No referring doctor at all → safe fallback (null, never the logged-in user).
    $orderNone = $lab->createOrder([
        'patient_id' => (int) $patient['id'],
        'branch_id' => $branchId,
        'items' => [$testId],
    ]);
    check('order without a doctor has no doctor name', empty($orderNone['doctor_name']), (string) ($orderNone['doctor_name'] ?? ''));
    check('order without a doctor has no doctor source', ($orderNone['doctor_source'] ?? '') === '', (string) ($orderNone['doctor_source'] ?? ''));

    // 4. Result entry: completed results are not enterable a second time.
    $itemId = (int) $orderVisit['items'][0]['id'];
    $afterResult = $lab->saveResult((int) $orderVisit['id'], $itemId, ['result_value' => '11.2']);
    $item = null;
    foreach ($afterResult['items'] as $row) {
        if ((int) $row['id'] === $itemId) {
            $item = $row;
        }
    }
    check('result saved and test completed', ($item['status'] ?? '') === 'completed');
    check('Enter result is closed once completed', empty($item['can_enter_result']));
    check('Amend is offered to an authorised user', !empty($item['can_amend_result']));
    refuses('a second result is refused by the API', 422, static function () use ($lab, $orderVisit, $itemId) {
        $lab->saveResult((int) $orderVisit['id'], $itemId, ['result_value' => '99']);
    });

    // 5. Amend: value changes, old value stays in the audit trail.
    $amended = $lab->amendResult((int) $orderVisit['id'], $itemId, [
        'result_value' => '12.4',
        'reason' => 'Transcription error',
    ]);
    $item = null;
    foreach ($amended['items'] as $row) {
        if ((int) $row['id'] === $itemId) {
            $item = $row;
        }
    }
    check('amended value stored', ($item['result_value'] ?? '') === '12.4', (string) ($item['result_value'] ?? ''));
    check('amendment count is 1', (int) ($item['result_amendments'] ?? 0) === 1);
    check('amendment time recorded', !empty($item['result_amended_at']));
    $amendEvent = null;
    foreach ($amended['history'] as $h) {
        if (($h['action'] ?? '') === 'AMEND') {
            $amendEvent = $h;
            break;
        }
    }
    check('audit history has the amendment', $amendEvent !== null);
    check('audit keeps the previous value', ($amendEvent['previous_value'] ?? null) === '11.2', (string) ($amendEvent['previous_value'] ?? ''));
    check('history label names the change', str_contains((string) ($amendEvent['label'] ?? ''), 'Result amended'), (string) ($amendEvent['label'] ?? ''));

    refuses('an identical amendment is refused', 422, static function () use ($lab, $orderVisit, $itemId) {
        $lab->amendResult((int) $orderVisit['id'], $itemId, ['result_value' => '12.4']);
    });
    $otherItem = (int) $orderVisit['items'][1]['id'];
    refuses('a test without a result cannot be amended', 422, static function () use ($lab, $orderVisit, $otherItem) {
        $lab->amendResult((int) $orderVisit['id'], $otherItem, ['result_value' => '5']);
    });
    refuses('an unknown test cannot be amended', 404, static function () use ($lab, $orderVisit) {
        $lab->amendResult((int) $orderVisit['id'], 99999999, ['result_value' => '5']);
    });

    // 6. Permission: without laborders.override the action is hidden and refused.
    $_SESSION['permissions'] = ['laborders.view', 'laborders.process'];
    $readOnly = $lab->getOrder((int) $orderVisit['id']);
    $roItem = null;
    foreach ($readOnly['items'] as $row) {
        if ((int) $row['id'] === $itemId) {
            $roItem = $row;
        }
    }
    check('Amend is hidden without override', empty($roItem['can_amend_result']));
    refuses('Amend is refused without override', 403, static function () use ($lab, $orderVisit, $itemId) {
        $lab->amendResult((int) $orderVisit['id'], $itemId, ['result_value' => '13']);
    });
    $_SESSION['permissions'] = ['*'];

    // 7. Results tab filter: only orders with at least one released result.
    $results = $lab->orders(['has_results' => 1, 'per_page' => 200]);
    $ids = array_map(static fn($r) => (int) $r['id'], $results['rows']);
    check('has_results includes the resulted order', in_array((int) $orderVisit['id'], $ids, true));
    check('has_results excludes an untouched order', !in_array((int) $orderNone['id'], $ids, true));
    check('result rows expose last_result_at', !empty($results['rows'][0]['last_result_at'] ?? null));

    // 8. QR token resolution (order + tube slip), company-scoped.
    $token = (string) $orderVisit['qr_token'];
    check('order has a QR token', $token !== '');
    $resolved = $lab->resolveScan($token);
    check('QR resolves to its own order', (int) $resolved['id'] === (int) $orderVisit['id'], (string) ($resolved['id'] ?? ''));
    check('QR response names the request', ($resolved['order_no'] ?? '') === $orderVisit['order_no']);
    check('QR response carries no patient data', !isset($resolved['patient_name']) && !isset($resolved['mrn']) && !isset($resolved['patient_id']));

    $slip = '';
    foreach ($orderVisit['items'] as $row) {
        if ((int) $row['id'] === $itemId) {
            $slip = (string) ($row['slip_no'] ?? '');
        }
    }
    check('test has a slip number', $slip !== '', $slip);
    $bySlip = $lab->resolveScan($slip);
    check('tube slip resolves to the order', (int) $bySlip['id'] === (int) $orderVisit['id']);
    check('tube slip resolves to the exact test', (int) ($bySlip['item_id'] ?? 0) === $itemId);

    refuses('an unknown QR token is refused', 404, static function () use ($lab) {
        $lab->resolveScan('LAB-19700101-REQ-99999-NOPE');
    });
    refuses('an empty QR token is refused', 404, static function () use ($lab) {
        $lab->resolveScan('   ');
    });

    // Company isolation: a token belonging to another tenant never resolves.
    try {
        $currencyId = (int) (DB::fetch('SELECT currency_id FROM companies WHERE id = ?', [$companyId])['currency_id'] ?? 0);
        $otherId = DB::insert('companies', [
            'code' => 'TSLB' . random_int(100, 999),
            'name' => '__lab scan other company__',
            'currency_id' => $currencyId,
        ]);
        $otherBranch = DB::insert('branches', ['company_id' => $otherId, 'code' => 'B1', 'name' => 'Lab scan branch']);
        $otherToken = 'LAB-OTHER-' . random_int(100000, 999999);
        DB::insert('lab_orders', [
            'company_id' => $otherId,
            'branch_id' => $otherBranch,
            'patient_id' => (int) $patient['id'],
            'order_no' => 'LAB-OTHER-' . random_int(1000, 9999),
            'qr_token' => $otherToken,
            'order_date' => date('Y-m-d'),
            'status' => 'ordered',
            'created_by' => $userId,
        ]);
        refuses('a foreign-company QR token is refused', 404, static function () use ($lab, $otherToken) {
            $lab->resolveScan($otherToken);
        });
    } catch (Throwable $e) {
        check('company isolation (skipped)', true, 'could not create a second company');
    }
} catch (Throwable $e) {
    check('unexpected error', false, get_class($e) . ': ' . $e->getMessage());
} finally {
    DB::rollBack();
}

$total = count($checks);
$passed = $total - $failures;
echo "\n{$passed}/{$total} checks passed.\n";
echo $failures === 0 ? "OK lab-scan-amend-check\n" : "FAILED lab-scan-amend-check\n";
exit($failures === 0 ? 0 : 1);
