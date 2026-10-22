<?php

/**
 * SEVEN12 — fixture for tools/lab-order-ui-check.js
 *
 * The browser check drives the real "New lab order" modal, so it needs a real
 * login and a real patient. This script owns that database work:
 *
 *   setup     prepares a throwaway admin (`lab_ui_probe`) and one patient with
 *             complete demographics, then prints them as JSON
 *   teardown  deletes only what the probe created — orders booked by the probe
 *             user, the probe patient and the probe login
 *
 *   php tools/lab-order-ui-fixture.php setup
 *   php tools/lab-order-ui-fixture.php teardown
 */

$root = dirname(__DIR__);
require $root . '/backend/helpers/Env.php';
Env::loadProject($root . '/backend');

$config = require $root . '/backend/config/database.php';
$pdo = new PDO(
    "mysql:host={$config['host']};port={$config['port']};dbname={$config['name']};charset=utf8mb4",
    $config['user'],
    $config['pass'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);

$action = (string) ($argv[1] ?? '');
$username = 'lab_ui_probe';
$password = 'LabUiProbe2026';
$patientMrn = 'UI-PROBE-1';
$patientName = '__UI Probe Patient__';

$userId = static function () use ($pdo, $username): int {
    $id = $pdo->query('SELECT id FROM users WHERE username = ' . $pdo->quote($username))->fetchColumn();
    return $id ? (int) $id : 0;
};
$patientIdOfProbe = static function () use ($pdo, $patientMrn): int {
    $id = $pdo->query('SELECT id FROM patients WHERE mrn = ' . $pdo->quote($patientMrn))->fetchColumn();
    return $id ? (int) $id : 0;
};

$teardown = static function () use ($pdo, $username, $userId, $patientIdOfProbe): array {
    $removed = ['orders' => 0, 'patients' => 0, 'users' => 0, 'tests' => 0, 'categories' => 0];
    $uid = $userId();

    // Orders booked through the UI by the probe admin.
    if ($uid > 0) {
        $ids = $pdo->query('SELECT id FROM lab_orders WHERE created_by = ' . (int) $uid)->fetchAll(PDO::FETCH_COLUMN);
        foreach ($ids as $id) {
            $pdo->prepare('DELETE FROM lab_order_items WHERE lab_order_id = ?')->execute([(int) $id]);
            $pdo->prepare('DELETE FROM lab_orders WHERE id = ?')->execute([(int) $id]);
            $removed['orders']++;
        }
        foreach (['user_roles', 'user_permissions', 'user_branches', 'user_locations'] as $table) {
            $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$uid]);
        }
        foreach (['audit_logs', 'notifications'] as $table) {
            try {
                $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$uid]);
            } catch (Throwable $e) {
                // table not present in every install — ignore
            }
        }
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uid]);
        $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([$username]);
        $removed['users'] = 1;
    }

    // Probe patient (and anything still pointing at it).
    $pid = $patientIdOfProbe();
    if ($pid > 0) {
        $ids = $pdo->query('SELECT id FROM lab_orders WHERE patient_id = ' . (int) $pid)->fetchAll(PDO::FETCH_COLUMN);
        foreach ($ids as $id) {
            $pdo->prepare('DELETE FROM lab_order_items WHERE lab_order_id = ?')->execute([(int) $id]);
            $pdo->prepare('DELETE FROM lab_orders WHERE id = ?')->execute([(int) $id]);
            $removed['orders']++;
        }
        foreach (['patient_allergies', 'patient_medical_history'] as $table) {
            try {
                $pdo->prepare("DELETE FROM `{$table}` WHERE patient_id = ?")->execute([$pid]);
            } catch (Throwable $e) {
                // ignore
            }
        }
        $pdo->prepare('DELETE FROM patients WHERE id = ?')->execute([$pid]);
        $removed['patients'] = 1;
    }

    // Probe catalogue seeded by setup() on an otherwise empty install.
    $removed['tests'] = (int) $pdo->query("SELECT COUNT(*) FROM lab_tests WHERE name LIKE '__Probe %'")->fetchColumn();
    $pdo->exec("DELETE FROM lab_tests WHERE name LIKE '__Probe %'");
    $removed['categories'] = (int) $pdo->query("SELECT COUNT(*) FROM lab_test_categories WHERE name LIKE '__Probe %'")->fetchColumn();
    $pdo->exec("DELETE FROM lab_test_categories WHERE name LIKE '__Probe %'");
    return $removed;
};

if ($action === 'status') {
    $counts = [];
    foreach ([
        'probe_users' => "SELECT COUNT(*) FROM users WHERE username LIKE '%probe%'",
        'probe_patients' => "SELECT COUNT(*) FROM patients WHERE mrn LIKE 'UI-PROBE%'",
        'probe_tests' => "SELECT COUNT(*) FROM lab_tests WHERE name LIKE '__Probe%'",
        'lab_orders' => 'SELECT COUNT(*) FROM lab_orders',
        'lab_order_items' => 'SELECT COUNT(*) FROM lab_order_items',
        'lab_test_categories' => 'SELECT COUNT(*) FROM lab_test_categories',
        'lab_tests' => 'SELECT COUNT(*) FROM lab_tests',
        'patients' => 'SELECT COUNT(*) FROM patients',
    ] as $label => $sql) {
        $counts[$label] = (int) $pdo->query($sql)->fetchColumn();
    }
    echo json_encode($counts, JSON_UNESCAPED_SLASHES) . "\n";
    exit(0);
}
if ($action === 'teardown') {
    echo json_encode($teardown()) . "\n";
    exit(0);
}
if ($action !== 'setup') {
    fwrite(STDERR, "usage: php tools/lab-order-ui-fixture.php setup|teardown\n");
    exit(2);
}

$teardown();   // never start from a dirty state

$companyId = (int) $pdo->query('SELECT id FROM companies ORDER BY id LIMIT 1')->fetchColumn();
$branchId = (int) $pdo->query('SELECT id FROM branches ORDER BY id LIMIT 1')->fetchColumn();
$locationId = (int) $pdo->query('SELECT id FROM locations ORDER BY id LIMIT 1')->fetchColumn();
$adminRole = (int) $pdo->query("SELECT id FROM roles WHERE code IN ('admin','super_admin') ORDER BY id LIMIT 1")->fetchColumn();

$pdo->prepare(
    'INSERT INTO users (company_id, username, full_name, password_hash, status, privilege_mode, default_branch_id, default_location_id)
     VALUES (?, ?, ?, ?, "active", "role", ?, ?)'
)->execute([$companyId, $username, 'Lab UI Probe', password_hash($password, PASSWORD_DEFAULT), $branchId, $locationId]);
$probeUserId = (int) $pdo->lastInsertId();
if ($probeUserId <= 0) {
    $probeUserId = $userId();
}
if ($adminRole > 0) {
    $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')->execute([$probeUserId, $adminRole]);
}
foreach ([[$branchId, 'user_branches', 'branch_id'], [$locationId, 'user_locations', 'location_id']] as [$value, $table, $column]) {
    if ($value > 0) {
        $pdo->prepare("INSERT IGNORE INTO `{$table}` (user_id, `{$column}`) VALUES (?, ?)")->execute([$probeUserId, $value]);
    }
}

// One patient with every field the modal shows, findable by the Select2 search.
$pdo->prepare(
    'INSERT INTO patients (company_id, mrn, full_name, phone, gender, date_of_birth, blood_group, address, city, status, created_by)
     VALUES (?, ?, ?, ?, "female", ?, ?, ?, ?, "active", ?)'
)->execute([
    $companyId, $patientMrn, $patientName, '0771-555-889',
    date('Y-m-d', strtotime('-48 years')), 'O+', '221B Probe Street', 'Springfield', $probeUserId,
]);
$patientId = (int) $pdo->lastInsertId();

// A fresh install has no catalogue, and the picker would have nothing to show:
// top the catalogue up to three active tests (never touching real rows), removed
// again by teardown(). An install that already has three or more is left alone.
$activeTests = (int) $pdo->query(
    'SELECT COUNT(*) FROM lab_tests WHERE company_id = ' . (int) $companyId . ' AND is_active = 1'
)->fetchColumn();
if ($activeTests < 3) {
    $catIds = [];
    foreach ([['__Probe Haematology', 'PRBHAEM'], ['__Probe Biochemistry', 'PRBBIO']] as [$catName, $catCode]) {
        $existing = $pdo->query('SELECT id FROM lab_test_categories WHERE company_id = ' . (int) $companyId
            . ' AND code = ' . $pdo->quote($catCode))->fetchColumn();
        if ($existing) {
            $catIds[$catCode] = (int) $existing;
            continue;
        }
        $pdo->prepare('INSERT INTO lab_test_categories (company_id, name, code, is_active) VALUES (?, ?, ?, 1)')
            ->execute([$companyId, $catName, $catCode]);
        $catIds[$catCode] = (int) $pdo->lastInsertId();
    }
    $seed = [
        ['__Probe Complete Blood Count', 'PCBC', 'PRBHAEM', 'Blood', '10^3/µL', '4.0-11.0', 6.00],
        ['__Probe Blood Glucose', 'PGLU', 'PRBBIO', 'Blood', 'mg/dL', '70-110', 5.00],
        ['__Probe Liver Function Test', 'PLFT', 'PRBBIO', 'Blood', 'U/L', 'See report', 20.00],
    ];
    $ins = $pdo->prepare(
        'INSERT INTO lab_tests (company_id, category_id, code, name, specimen, unit, reference_range, price, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
    );
    foreach ($seed as [$name, $code, $catCode, $specimen, $unit, $ref, $price]) {
        if ($activeTests >= 3) {
            break;
        }
        $ins->execute([$companyId, $catIds[$catCode], $code, $name, $specimen, $unit, $ref, $price, $probeUserId]);
        $activeTests++;
    }
}

$tests = (int) $pdo->query('SELECT COUNT(*) FROM lab_tests WHERE company_id = ' . (int) $companyId . ' AND is_active = 1')->fetchColumn();
$categories = (int) $pdo->query(
    'SELECT COUNT(DISTINCT category_id) FROM lab_tests WHERE company_id = ' . (int) $companyId . ' AND is_active = 1 AND category_id IS NOT NULL'
)->fetchColumn();

echo json_encode([
    'username' => $username,
    'password' => $password,
    'user_id' => $probeUserId,
    'company_id' => $companyId,
    'branch_id' => $branchId,
    'patient_id' => $patientId,
    'patient_name' => $patientName,
    'patient_mrn' => $patientMrn,
    'active_tests' => $tests,
    'categories_used' => $categories,
], JSON_UNESCAPED_SLASHES) . "\n";
exit(0);

