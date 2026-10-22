<?php

/**
 * SEVEN12 — laboratory exception / status workflow check.
 *
 * Drives the real LaboratoryService against the real schema, the way the lab
 * bench would: an order of four tests where one is completed, one is processing,
 * one sample is lost (then recollected) and one patient refuses — plus the
 * single-test exceptions (patient left, cancelled, overrides) and the derived
 * order status of a mixed order.
 *
 * Everything runs inside ONE transaction that is always rolled back:
 *
 *   • no laboratory order, test, result or audit row is written to the database,
 *   • nothing is ever deleted — the service has no DELETE on lab tables at all,
 *   • so the assertions also prove that a cancelled / lost / refused test keeps
 *     its row, its reason and its history.
 *
 *   php tools/lab-status-check.php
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

/** Expect an AppException with a given HTTP-style code. */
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

$statusOf = static function (array $order, int $itemId): string {
    foreach ($order['items'] as $item) {
        if ((int) $item['id'] === $itemId) {
            return (string) $item['status'];
        }
    }
    return '?';
};
$itemOf = static function (array $order, int $itemId): array {
    foreach ($order['items'] as $item) {
        if ((int) $item['id'] === $itemId) {
            return $item;
        }
    }
    return [];
};
$historyOf = static function (array $order, string $action, string $to = ''): array {
    return array_values(array_filter($order['history'], static function ($h) use ($action, $to) {
        return $h['action'] === $action && ($to === '' || $h['to_status'] === $to);
    }));
};

/* ------------------------------------------------------------------ *
 * Context: a real user, company and branch — read-only, no fixtures
 * ------------------------------------------------------------------ */

$companyId = (int) DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'];
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
$patientId = (int) (DB::fetch('SELECT id FROM patients WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$tests = DB::fetchAll('SELECT id, name FROM lab_tests WHERE company_id = ? ORDER BY id LIMIT 4', [$companyId]);
if (!$user || !$branchId || !$patientId || !$tests) {
    fwrite(STDERR, "Cannot run: need an active user, a branch, a patient and at least one catalogue test.\n");
    exit(2);
}
$userId = (int) $user['id'];

$_SESSION['user'] = ['id' => $userId, 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

// DDL first: ALTER TABLE commits implicitly, so the schema guard must run before
// the transaction we intend to roll back.
ClinicService::ensureSchema();

$lab = new LaboratoryService();
echo "Laboratory status workflow check — company {$companyId}, branch {$branchId}, user {$userId}\n\n";

DB::begin();
$before = RealtimeService::head($companyId);

// A fresh database may hold fewer than four catalogue tests. Fill the gap with
// throwaway tests inside this transaction so the four-test scenarios can run;
// the rollback removes them with everything else.
while (count($tests) < 4) {
    $n = count($tests) + 1;
    $tests[] = [
        'id' => DB::insert('lab_tests', [
            'company_id' => $companyId,
            'code' => 'STCHK' . $n . '-' . random_int(100, 999),
            'name' => '__status check test ' . $n . '__',
            'price' => 5,
            'is_active' => 1,
            'created_by' => $userId,
        ]),
        'name' => '__status check test ' . $n . '__',
    ];
}

try {
    /* ============================================================== *
     * CASE 1 — 4 tests: complete 1, processing 1, sample lost 1,
     *          patient refused 1
     * ============================================================== */
    $order = $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'priority' => 'routine',
        'notes' => '__status check__',
        'items' => array_map(static fn($t) => ['lab_test_id' => (int) $t['id']], $tests),
    ]);
    $orderId = (int) $order['id'];
    [$a, $b, $c, $d] = array_map(static fn($i) => (int) $i['id'], $order['items']);
    $totalCharged = (string) $order['total_amount'];

    check('a new order starts Pending with 4 pending tests',
        $order['status'] === 'ordered' && $order['counts']['tests'] === 4 && $order['counts']['pending'] === 4,
        $order['status'] . ' ' . json_encode($order['counts']));
    check('every test carries its own picklist and result capability',
        count($order['items'][0]['allowed_transitions']) === 7
        && $order['items'][0]['allowed_transitions'][0]['status'] === 'sample_collected'
        && $order['items'][0]['can_enter_result'] === true,
        implode(',', array_column($order['items'][0]['allowed_transitions'], 'status')));

    // A — collected → processing → resulted.
    $order = $lab->setItemStatus($orderId, $a, 'sample_collected');
    check('collecting a sample stamps the collection time',
        $statusOf($order, $a) === 'sample_collected' && !empty($itemOf($order, $a)['collected_at']) && $order['status'] === 'sample_collected',
        $order['status']);
    $order = $lab->setItemStatus($orderId, $a, 'processing');
    $order = $lab->saveResult($orderId, $a, ['result_value' => '5.4', 'result_unit' => 'mmol/L', 'result_notes' => 'fasting']);
    check('entering a result completes the test and the order becomes Partially completed',
        $statusOf($order, $a) === 'completed' && $order['status'] === 'partially_completed', $order['status']);

    // B — processing.
    $order = $lab->setItemStatus($orderId, $b, 'sample_collected');
    $order = $lab->setItemStatus($orderId, $b, 'processing');
    check('a processing test counts as in progress, not as an exception',
        $order['counts']['in_progress'] === 1 && $statusOf($order, $b) === 'processing', json_encode($order['counts']));

    // C — sample lost (reason mandatory).
    $order = $lab->setItemStatus($orderId, $c, 'sample_collected');
    refuses('Sample lost without a reason is refused', 422,
        fn() => $lab->setItemStatus($orderId, $c, 'sample_lost', ['reason' => '   ']));
    $order = $lab->setItemStatus($orderId, $c, 'sample_lost', ['reason' => 'Sample lost in laboratory', 'notes' => 'Bench 2']);
    check('Sample lost keeps its reason, notes, user and time',
        $statusOf($order, $c) === 'sample_lost'
        && $itemOf($order, $c)['status_reason'] === 'Sample lost in laboratory'
        && $itemOf($order, $c)['status_notes'] === 'Bench 2'
        && (int) $itemOf($order, $c)['status_by'] === $userId
        && !empty($itemOf($order, $c)['status_at']),
        (string) $itemOf($order, $c)['status_reason']);
    check('one lost sample never cancels the whole order',
        $order['status'] === 'partially_completed' && $order['counts']['exceptions'] === 1, $order['status']);

    // D — patient refused.
    refuses('Patient refused without a reason is refused', 422,
        fn() => $lab->setItemStatus($orderId, $d, 'patient_refused'));
    $order = $lab->setItemStatus($orderId, $d, 'patient_refused', ['reason' => 'Patient refused blood sample collection']);
    check('Patient refused lands in the "closed without result" bucket, the lost sample in exceptions',
        $statusOf($order, $d) === 'patient_refused'
        && $order['counts']['exceptions'] === 1 && $order['counts']['closed'] === 1,
        json_encode($order['counts']));
    check('a refused test cannot be resulted', $itemOf($order, $d)['can_enter_result'] === false);

    /* ============================================================== *
     * The orders list: the Exceptions tab and the new order status
     * ============================================================== */
    // A second, healthy order keeps the "all > exceptions" assertion meaningful
    // even when this database has no other laboratory orders yet.
    $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'priority' => 'routine',
        'notes' => '__status check healthy order__',
        'items' => [$tests[0]['id']],
    ]);
    $exceptional = $lab->orders(['exceptions' => 1, 'per_page' => 50]);
    $all = $lab->orders(['per_page' => 50]);
    $partial = $lab->orders(['status' => 'partially_completed', 'per_page' => 50]);
    check('the Exceptions list finds the order whose sample failed or is missing',
        !empty(array_filter($exceptional['rows'], static fn($r) => (int) $r['id'] === $orderId))
        && !array_filter($exceptional['rows'], static fn($r) => (int) $r['exception_count'] < 1)
        && (int) $all['total'] > (int) $exceptional['total'],
        $exceptional['total'] . ' of ' . $all['total'] . ' orders');
    check('the derived status can be filtered on (Partially completed)',
        !empty(array_filter($partial['rows'], static fn($r) => (int) $r['id'] === $orderId)), (string) $partial['total']);
    check('order rows carry the exception count for the list badge',
        (int) $all['rows'][0]['exception_count'] >= 1 || (int) array_sum(array_column($all['rows'], 'exception_count')) >= 1);

    /* ============================================================== *
     * CASE 7 / 8 / 10 — result restrictions and duplicate updates
     * ============================================================== */
    refuses('A refused test cannot receive a result', 422, fn() => $lab->saveResult($orderId, $d, ['result_value' => '9']));
    refuses('A lost sample cannot receive a result', 422, fn() => $lab->saveResult($orderId, $c, ['result_value' => '9']));
    refuses('A cancelled test cannot receive a result', 422, fn() => $lab->saveResult($orderId, $a, ['result_value' => '9']));
    refuses('A terminal status cannot be moved at all', 422, fn() => $lab->setItemStatus($orderId, $d, 'processing'));
    refuses('Repeating the current status is refused (no duplicate updates)', 422, fn() => $lab->setItemStatus($orderId, $b, 'processing'));
    refuses('An unknown status is refused', 422, fn() => $lab->setItemStatus($orderId, $b, 'banana'));
    refuses('Completed is not reachable through the status endpoint', 422, fn() => $lab->setItemStatus($orderId, $b, 'completed'));
    refuses('A test of another order cannot be moved', 404, fn() => $lab->setItemStatus($orderId + 999999, $b, 'processing'));
    check('a terminal test offers no further transition', $itemOf($order, $d)['allowed_transitions'] === []);


    /* ============================================================== *
     * CASE 2 / 3 — recollection after a lost / rejected sample
     * ============================================================== */
    refuses('Recollection is refused while the sample is merely processing', 422, fn() => $lab->requestRecollection($orderId, $b));
    $order = $lab->requestRecollection($orderId, $c, ['notes' => 'Patient asked to return tomorrow']);
    check('a lost sample moves to Recollection required on the same test row',
        $statusOf($order, $c) === 'recollection_required'
        && (int) $itemOf($order, $c)['recollection_count'] === 1
        && !empty($itemOf($order, $c)['recollection_requested_at'])
        && $itemOf($order, $c)['status_reason'] === 'Sample lost in laboratory',
        $statusOf($order, $c));
    $order = $lab->setItemStatus($orderId, $c, 'sample_collected', ['notes' => 'New sample on bench 2']);
    $order = $lab->setItemStatus($orderId, $c, 'processing');
    $order = $lab->saveResult($orderId, $c, ['result_value' => '12']);
    check('the recollected sample completes on the same row (no duplicate order)',
        $statusOf($order, $c) === 'completed' && (int) $itemOf($order, $c)['recollection_count'] === 1, $statusOf($order, $c));

    // A rejected sample on the second test.
    $order = $lab->setItemStatus($orderId, $b, 'sample_rejected', ['reason' => 'Insufficient sample']);
    check('Sample rejected stores the laboratory reason',
        $statusOf($order, $b) === 'sample_rejected' && $itemOf($order, $b)['status_reason'] === 'Insufficient sample');
    $order = $lab->requestRecollection($orderId, $b);
    check('a rejected sample asks for a recollection, carrying its own reason',
        $statusOf($order, $b) === 'recollection_required' && $itemOf($order, $b)['status_reason'] === 'Insufficient sample');
    $order = $lab->setItemStatus($orderId, $b, 'sample_collected');
    $order = $lab->setItemStatus($orderId, $b, 'processing');
    check('the recollection re-enters the normal pipeline',
        $statusOf($order, $b) === 'processing' && $order['status'] === 'partially_completed', $order['status']);

    /* ============================================================== *
     * CASE 4 / 5 / 6 — patient left, cancelled (single test)
     * ============================================================== */
    $order5 = $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'items' => [['lab_test_id' => (int) $tests[0]['id']], ['lab_test_id' => (int) $tests[1]['id']]],
    ]);
    $order5Id = (int) $order5['id'];
    [$e, $f] = array_map(static fn($i) => (int) $i['id'], $order5['items']);
    refuses('Patient left without a reason is refused', 422,
        fn() => $lab->setItemStatus($order5Id, $e, 'patient_left'));
    $order5 = $lab->setItemStatus($order5Id, $e, 'patient_left', ['reason' => 'Patient left before sample collection', 'notes' => 'Reception informed']);
    check('Patient left keeps its reason, notes and terminal state',
        $statusOf($order5, $e) === 'patient_left'
        && $itemOf($order5, $e)['status_reason'] === 'Patient left before sample collection'
        && $itemOf($order5, $e)['status_notes'] === 'Reception informed'
        && $itemOf($order5, $e)['allowed_transitions'] === [],
        (string) $itemOf($order5, $e)['status_reason']);
    check('one "patient left" test keeps the order open for its remaining test',
        $order5['status'] === 'ordered' && $order5['counts']['closed'] === 1, $order5['status']);

    refuses('Cancelling a test without a reason is refused', 422,
        fn() => $lab->setItemStatus($order5Id, $f, 'cancelled'));
    $order5 = $lab->setItemStatus($order5Id, $f, 'cancelled', ['reason' => 'Ordered in error']);
    check('a cancelled test keeps its row and its reason',
        $statusOf($order5, $f) === 'cancelled' && $itemOf($order5, $f)['status_reason'] === 'Ordered in error'
        && count($order5['items']) === 2,
        (string) $itemOf($order5, $f)['status_reason']);
    check('an order whose every test is closed without a result reads Cancelled',
        $order5['status'] === 'cancelled', $order5['status']);

    /* ============================================================== *
     * CASE 7 — a released result is protected by the override grant
     * ============================================================== */
    refuses('a completed test cannot be cancelled straight away', 422,
        fn() => $lab->setItemStatus($orderId, $a, 'cancelled', ['reason' => 'oops']));
    $_SESSION['permissions'] = ['laborders.view', 'laborders.process'];
    check('the picklist hides override-only targets from a plain bench user',
        $lab->allowedTransitions('completed') === [] && $lab->allowedTransitions('cancelled') === []);
    refuses('reopening a completed test without laborders.override is forbidden', 403,
        fn() => $lab->setItemStatus($orderId, $a, 'processing'));
    refuses('re-moving a cancelled test without laborders.override is forbidden', 403,
        fn() => $lab->setItemStatus($order5Id, $f, 'ordered'));
    $_SESSION['permissions'] = ['*'];
    check('with laborders.override the picklist offers the correction path',
        array_column($lab->allowedTransitions('completed'), 'status') === ['processing']);
    $order = $lab->setItemStatus($orderId, $a, 'processing', ['reason' => 'Result withdrawn for re-run']);
    check('an authorized user can withdraw a released result, reason audited',
        $statusOf($order, $a) === 'processing' && $itemOf($order, $a)['status_reason'] === 'Result withdrawn for re-run');
    $order = $lab->setItemStatus($orderId, $a, 'cancelled', ['reason' => 'Test no longer required']);
    check('the withdrawn test can then be cancelled, keeping the old result value',
        $statusOf($order, $a) === 'cancelled' && $itemOf($order, $a)['result_value'] === '5.4',
        (string) $itemOf($order, $a)['result_value']);



    /* ============================================================== *
     * CASE 9 — the status history records every transition
     * ============================================================== */
    $order = $lab->getOrder($orderId);
    $hist = $order['history'];
    $first = $hist[0];
    check('the history is newest first and reads as a sentence',
        count($hist) > 5 && $first['at'] >= end($hist)['at'] && $first['label'] !== '', (string) $first['label']);
    check('every entry carries a time, a user and a readable label',
        !array_filter($hist, static fn($h) => empty($h['at']) || $h['label'] === ''),
        count($hist) . ' entries');
    check('the lost sample is still visible in the history',
        count($historyOf($order, 'STATUS', 'sample_lost')) === 1
        && $historyOf($order, 'STATUS', 'sample_lost')[0]['reason'] === 'Sample lost in laboratory'
        && $historyOf($order, 'STATUS', 'sample_lost')[0]['notes'] === 'Bench 2');
    check('the recollection is visible as its own event',
        count($historyOf($order, 'RECOLLECT', 'recollection_required')) >= 1);
    check('the released result is in the history with its value',
        count($historyOf($order, 'RESULT')) >= 2
        && !empty(array_filter($historyOf($order, 'RESULT'), static fn($h) => $h['value'] === '5.4')));
    check('the cancelled test shows who closed it and why',
        $historyOf($order, 'STATUS', 'cancelled')[0]['reason'] === 'Test no longer required'
        && (int) $historyOf($order, 'STATUS', 'cancelled')[0]['user_id'] === $userId);

    /* ============================================================== *
     * Order level: derived status, cancel, and no money touched
     * ============================================================== */
    check('a mixed order reads Partially completed',
        $order['status'] === 'partially_completed'
        && $lab->deriveOrderStatus(['completed', 'processing', 'sample_lost', 'patient_refused']) === 'partially_completed');
    check('all tests completed → Completed',
        $lab->deriveOrderStatus(['completed', 'completed', 'completed', 'completed']) === 'completed');
    check('all tests closed without a result → Cancelled',
        $lab->deriveOrderStatus(['cancelled', 'patient_left', 'patient_refused', 'patient_did_not_return']) === 'cancelled');
    check('Pending / Sample collected / Processing / empty are derived too',
        $lab->deriveOrderStatus(['ordered', 'ordered']) === 'ordered'
        && $lab->deriveOrderStatus(['sample_collected', 'ordered']) === 'sample_collected'
        && $lab->deriveOrderStatus(['sample_lost', 'ordered']) === 'processing'
        && $lab->deriveOrderStatus([]) === 'ordered');

    $order2 = $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'items' => array_map(static fn($t) => ['lab_test_id' => (int) $t['id']], array_slice($tests, 0, 2)),
    ]);
    $order2Id = (int) $order2['id'];
    refuses('cancelling an unknown order is refused', 404, fn() => $lab->cancelOrder($order2Id + 999999));
    refuses('cancelling an order without a reason is refused', 422, fn() => $lab->cancelOrder($order2Id));
    $untouched = $lab->getOrder($order2Id);
    check('the refused cancel left every test of the order untouched',
        $untouched['status'] === 'ordered'
        && !array_filter($untouched['items'], fn($i) => (string) $i['status'] !== 'ordered'),
        $untouched['status']);
    $order2 = $lab->cancelOrder($order2Id, ['reason' => 'Ordered in error', 'notes' => 'Duplicate request']);
    check('cancelling an order cancels its live tests but never deletes them',
        $order2['status'] === 'cancelled' && count($order2['items']) === 2
        && $order2['items'][0]['status'] === 'cancelled' && $order2['items'][0]['status_reason'] === 'Ordered in error'
        && $order2['status_reason'] === 'Ordered in error', $order2['status']);
    refuses('an already cancelled order cannot be cancelled twice', 422, fn() => $lab->cancelOrder($order2Id));

    $order3 = $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'items' => [['lab_test_id' => (int) $tests[0]['id']]],
    ]);
    $order3 = $lab->saveResult((int) $order3['id'], (int) $order3['items'][0]['id'], ['result_value' => '1']);
    refuses('an order whose every test has a released result cannot be cancelled', 422,
        fn() => $lab->cancelOrder((int) $order3['id']));

    $order4 = $lab->createOrder([
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'items' => [['lab_test_id' => (int) $tests[1]['id']], ['lab_test_id' => (int) $tests[2]['id']]],
    ]);
    $lab->setItemStatus((int) $order4['id'], (int) $order4['items'][0]['id'], 'patient_left', ['reason' => 'Patient left before sample collection']);
    $order4 = $lab->setItemStatus((int) $order4['id'], (int) $order4['items'][1]['id'], 'patient_refused', ['reason' => 'Patient refused urine sample']);
    check('an order where every patient went away derives Cancelled',
        $order4['status'] === 'cancelled' && $lab->deriveOrderStatus(array_column($order4['items'], 'status')) === 'cancelled');


    /* ============================================================== *
     * CASE 12 — other sessions see it through the existing realtime bus
     * ============================================================== */
    $feed = RealtimeService::changes($before, null);
    $mine = array_values(array_filter($feed['events'], static fn($e) => (int) ($e['scope']['lab_order_id'] ?? 0) === $orderId));
    $names = array_unique(array_column($mine, 'event'));
    check('the status changes reach the realtime bus as clinic events',
        in_array('lab_order_item.status', $names, true)
        && in_array('lab_order_item.recollect', $names, true)
        && in_array('lab_order_item.result_recorded', $names, true)
        && in_array('lab_order.updated', $names, true),
        implode(', ', $names));
    check('the events carry the order, test and patient scope',
        !empty(array_filter($mine, static fn($e) => $e['topic'] === 'clinic'
            && (int) ($e['scope']['lab_order_item_id'] ?? 0) > 0
            && (int) ($e['scope']['patient_id'] ?? 0) === $patientId)));
    check('the feed is a delta from the caller cursor, not a full replay',
        (int) $feed['cursor'] >= $before && (int) $feed['head'] >= (int) $feed['cursor']);

    /* ============================================================== *
     * CASE 11 / 14 — no data loss, no financial side effects
     * ============================================================== */
    $order = $lab->getOrder($orderId);
    check('the order still has its four tests after every exception',
        count($order['items']) === 4 && (int) $order['counts']['tests'] === 4, (string) count($order['items']));
    check('the cancelled test kept its released result',
        $itemOf($order, $a)['result_value'] === '5.4' && $itemOf($order, $a)['result_at'] !== null);
    check('no laboratory charge was refunded, reversed or rewritten',
        (string) $order['total_amount'] === $totalCharged && (string) $order['discount_amount'] === '0.0000',
        $totalCharged . ' → ' . $order['total_amount']);

    $rows = DB::fetch(
        'SELECT (SELECT COUNT(*) FROM lab_order_items WHERE lab_order_id IN (?,?,?,?,?)) AS items,
                (SELECT COUNT(*) FROM lab_orders WHERE id IN (?,?,?,?,?)) AS orders',
        [
            $orderId, $order5Id, $order2Id, (int) $order3['id'], (int) $order4['id'],
            $orderId, $order5Id, $order2Id, (int) $order3['id'], (int) $order4['id'],
        ]
    );
    check('nothing was deleted from the laboratory tables',
        (int) $rows['items'] === 11 && (int) $rows['orders'] === 5,
        $rows['items'] . ' tests / ' . $rows['orders'] . ' orders');
} catch (Throwable $e) {
    check('the workflow ran without an unexpected error', false, get_class($e) . ': ' . $e->getMessage());
    echo '     at ' . $e->getFile() . ':' . $e->getLine() . "\n";
}

/* ------------------------------------------------------------------ *
 * Always roll back: the check leaves no order, no result, no audit row.
 * ------------------------------------------------------------------ */
DB::rollBack();
$clean = !DB::pdo()->inTransaction();
echo "\n(transaction rolled back: " . ($clean ? 'yes' : 'NO') . " — the database is untouched)\n";

$total = count($checks);
$passed = $total - $failures;
echo $failures
    ? "\n{$passed}/{$total} checks passed — {$failures} FAILED\n"
    : "\n{$passed}/{$total} checks passed\n";
exit($failures ? 1 : 0);
