<?php

/**
 * SEVEN12 — clinic & laboratory report check.
 *
 * Every sheet in the "Clinic & Laboratory" group of #/reports is built through
 * ReportService::run(), the same path the HTTP route takes.
 *
 *   php tools/clinic-reports-check.php          # read-only, against live rows
 *   php tools/clinic-reports-check.php --seed   # also proves each sheet with a
 *                                               # fixture (visit, diagnosis,
 *                                               # prescription, lab order with a
 *                                               # released, a pending and an
 *                                               # exception test)
 *
 * The fixture is written with EXPLICIT deletes afterwards: `ensureSchema()` runs
 * DDL on the clinic tables, and MySQL commits implicitly before DDL, so a
 * transaction cannot be relied on to undo it. Every fixture row carries a
 * `CHK-` number; the cleanup removes exactly those.
 *
 * Exit code 1 when a sheet cannot be built or comes back without rows.
 */

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$config = require $backend . '/config/database.php';
DB::boot($config);
session_start();

$companyId = (int) DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'];
$branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
$user = DB::fetch("SELECT id, full_name FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

/** Remove every row a previous run (or a crash) may have left behind. */
function cleanupClinicFixture(): void
{
    DB::execute("DELETE li FROM lab_order_items li JOIN lab_orders o ON o.id = li.lab_order_id WHERE o.order_no LIKE 'CHK-LAB-%'");
    DB::execute("DELETE FROM lab_orders WHERE order_no LIKE 'CHK-LAB-%'");
    DB::execute("DELETE pi FROM prescription_items pi JOIN prescriptions p ON p.id = pi.prescription_id WHERE p.prescription_no LIKE 'CHK-RX-%'");
    DB::execute("DELETE FROM prescriptions WHERE prescription_no LIKE 'CHK-RX-%'");
    DB::execute("DELETE dg FROM diagnoses dg JOIN visits v ON v.id = dg.visit_id WHERE v.visit_no LIKE 'CHK-VISIT-%'");
    DB::execute("DELETE FROM visits WHERE visit_no LIKE 'CHK-VISIT-%'");
}

$seed = in_array('--seed', $argv ?? [], true);
if ($seed) {
    cleanupClinicFixture();
}

$service = new ReportService();
$clinic = null;
foreach ($service->catalog() as $group) {
    if (($group['key'] ?? '') === 'clinic') {
        $clinic = $group;
        break;
    }
}
if (!$clinic) {
    fwrite(STDERR, "FAIL: the catalogue has no 'clinic' group\n");
    exit(1);
}

$fixture = null;
if ($seed) {
    $patient = DB::fetch('SELECT id FROM patients WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
    $doctor = DB::fetch('SELECT id FROM doctors WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
    $test = DB::fetch('SELECT id, price FROM lab_tests WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
    $product = DB::fetch('SELECT id FROM products WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
    if (!$patient || !$doctor || !$test) {
        fwrite(STDERR, "FAIL: --seed needs at least one patient, doctor and lab test\n");
        exit(1);
    }
    $today = date('Y-m-d');
    $stamp = date('His');
    DB::execute(
        'INSERT INTO visits (company_id, branch_id, patient_id, doctor_id, visit_no, visit_date, visit_type, status, consultation_fee, chief_complaint)
         VALUES (?,?,?,?,?,?,"opd","completed",25.00,"Report check fixture")',
        [$companyId, $branchId, (int) $patient['id'], (int) $doctor['id'], 'CHK-VISIT-' . $stamp, $today]
    );
    $visitId = (int) DB::pdo()->lastInsertId();
    DB::execute(
        'INSERT INTO diagnoses (company_id, patient_id, visit_id, doctor_id, icd_code, description, diagnosis_type)
         VALUES (?,?,?,?,"J06.9","Acute upper respiratory infection","primary")',
        [$companyId, (int) $patient['id'], $visitId, (int) $doctor['id']]
    );
    DB::execute(
        'INSERT INTO prescriptions (company_id, branch_id, patient_id, doctor_id, visit_id, prescription_no, prescription_date, status)
         VALUES (?,?,?,?,?,?,?,"pending")',
        [$companyId, $branchId, (int) $patient['id'], (int) $doctor['id'], $visitId, 'CHK-RX-' . $stamp, $today]
    );
    $rxId = (int) DB::pdo()->lastInsertId();
    if ($product) {
        DB::execute(
            'INSERT INTO prescription_items (prescription_id, product_id, quantity, dose, frequency, duration, status)
             VALUES (?,?,2,"1 tab","BD","5 days","pending")',
            [$rxId, (int) $product['id']]
        );
    }
    $price = (float) $test['price'] > 0 ? (float) $test['price'] : 20.0;
    DB::execute(
        'INSERT INTO lab_orders (company_id, branch_id, patient_id, doctor_id, visit_id, order_no, order_date, priority, status, total_amount)
         VALUES (?,?,?,?,?,?,?,"urgent","partially_completed",?)',
        [$companyId, $branchId, (int) $patient['id'], (int) $doctor['id'], $visitId, 'CHK-LAB-' . $stamp, $today, $price * 3]
    );
    $orderId = (int) DB::pdo()->lastInsertId();
    DB::execute(
        'INSERT INTO lab_order_items (lab_order_id, lab_test_id, status, price, result_value, result_unit, reference_range, collected_at, result_at, technician_id)
         VALUES (?,?,"completed",?,"Negative","test","Negative",?,?,?)',
        [$orderId, (int) $test['id'], $price, $today . ' 08:15:00', $today . ' 10:45:00', (int) $user['id']]
    );
    DB::execute(
        'INSERT INTO lab_order_items (lab_order_id, lab_test_id, status, price, collected_at)
         VALUES (?,?,"processing",?,?)',
        [$orderId, (int) $test['id'], $price, $today . ' 08:30:00']
    );
    DB::execute(
        'INSERT INTO lab_order_items (lab_order_id, lab_test_id, status, price, status_reason, status_notes, status_at, status_by, recollection_count)
         VALUES (?,?,"sample_lost",?,"Haemolysed sample","Recollection requested",?,?,1)',
        [$orderId, (int) $test['id'], $price, $today . ' 09:00:00', (int) $user['id']]
    );
    $fixture = ['visit' => $visitId, 'rx' => $rxId, 'order' => $orderId];
    echo "fixture: visit CHK-VISIT-{$stamp}, prescription CHK-RX-{$stamp}, lab order CHK-LAB-{$stamp}\n\n";
}

$from = $seed ? date('Y-m-d') : '2000-01-01';
$to = date('Y-m-d');
$failures = 0;
$searches = [];

echo "Clinic & laboratory reports — company {$companyId}, branch {$branchId}\n\n";
printf("%-20s %-28s %6s %8s  %s\n", 'key', 'label', 'dated', 'rows', 'summary');

foreach ($clinic['reports'] as $rep) {
    $key = (string) ($rep['key'] ?? '');
    $filters = ['from' => $from, 'to' => $to, '_group' => 'clinic'];
    try {
        $meta = $service->meta($key, 'clinic');
        $data = $service->run($key, $filters);
        $rows = is_array($data['rows'] ?? null) ? $data['rows'] : null;
        if ($rows === null) {
            throw new RuntimeException('response has no rows array');
        }
        if ($seed && !count($rows)) {
            throw new RuntimeException('seeded fixture produced no rows');
        }
        $summary = is_array($data['summary'] ?? null) ? $data['summary'] : [];
        $bits = [];
        foreach ($summary as $k => $v) {
            $bits[] = $k . '=' . (is_scalar($v) ? (string) $v : gettype($v));
        }
        printf(
            "%-20s %-28s %6s %8d  %s\n",
            $key,
            (string) $meta['label'],
            !empty($meta['dated']) ? 'yes' : 'no',
            count($rows),
            $bits ? implode(' ', $bits) : '—'
        );
        // The search box must narrow the sheet and never come back empty for a
        // patient / test name that is on the first row.
        $search = trim((string) ($rows[0]['patient_name'] ?? $rows[0]['test_name'] ?? ''));
        if ($search !== '') {
            $narrowed = $service->run($key, $filters + ['search' => $search]);
            if (!is_array($narrowed['rows'] ?? null) || !count($narrowed['rows'])) {
                throw new RuntimeException('search "' . $search . '" matched nothing');
            }
            $searches[$key] = count($narrowed['rows']);
        }
    } catch (Throwable $e) {
        $failures++;
        printf("%-20s %-28s  FAIL: %s\n", $key, (string) ($rep['label'] ?? ''), $e->getMessage());
    }
}

if ($seed) {
    cleanupClinicFixture();
    $left = (int) (DB::fetch("SELECT COUNT(*) c FROM lab_orders WHERE order_no LIKE 'CHK-LAB-%'")['c'] ?? 0);
    echo "\nfixture removed — CHK rows left: {$left}\n";
}

echo "\n";
foreach ($searches as $key => $n) {
    printf("search '%s' → %d row(s)\n", $key, $n);
}
echo $failures ? "\n{$failures} report(s) failed\n" : "\nall clinic & laboratory reports built\n";
exit($failures ? 1 : 0);
