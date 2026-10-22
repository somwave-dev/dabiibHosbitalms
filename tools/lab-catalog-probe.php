<?php

/**
 * SEVEN12 — laboratory catalogue probe.
 *
 * The doctor's "New lab order" modal reads GET /lab-tests, so an empty
 * catalogue blocks every lab order. This probe proves, over real HTTP, that
 *
 *   1. GET  /lab-test-categories  returns the seeded categories,
 *   2. GET  /lab-tests?active=1   returns the seeded tests,
 *   3. POST /lab-tests            creates a test (the new "New test" button),
 *   4. POST /lab-orders           raises an order for a catalogued test.
 *
 * It logs in as a throwaway admin (`lab_probe`), seeds nothing and removes the
 * probe user, its grants, the probe test and the probe order afterwards.
 *
 *   php tools/lab-catalog-probe.php [--api=http://localhost:8080/seven12/api/v1] [--keep]
 *
 * Requires the seed (backend/database/seven12_lab_seed.sql) to have run.
 */

$root = dirname(__DIR__);
require $root . '/backend/helpers/Env.php';
Env::loadProject($root . '/backend');

$config = require $root . '/backend/config/database.php';

$option = static function (string $name, string $default = '') use ($argv): string {
    foreach (array_slice($argv, 1) as $arg) {
        if (str_starts_with($arg, '--' . $name . '=')) {
            return substr($arg, strlen($name) + 3);
        }
    }
    return $default;
};
$apiBase = rtrim($option('api', 'http://localhost:8080/seven12/api/v1'), '/');
$keep = in_array('--keep', $argv, true);

$pdo = new PDO(
    "mysql:host={$config['host']};port={$config['port']};dbname={$config['name']};charset=utf8mb4",
    $config['user'],
    $config['pass'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);

$probeUser = 'lab_probe';
$probePass = 'LabProbe2026';
$probeTestName = '__Probe Test__';
$probeTestId = 0;
$probeOrderId = 0;

$companyId = (int) $pdo->query('SELECT id FROM companies ORDER BY id LIMIT 1')->fetchColumn();
$branchId = (int) $pdo->query('SELECT id FROM branches ORDER BY id LIMIT 1')->fetchColumn();
$locationId = (int) $pdo->query('SELECT id FROM locations ORDER BY id LIMIT 1')->fetchColumn();
$adminRole = (int) $pdo->query("SELECT id FROM roles WHERE code IN ('admin','super_admin') ORDER BY id LIMIT 1")->fetchColumn();
$patientId = (int) $pdo->query('SELECT id FROM patients ORDER BY id LIMIT 1')->fetchColumn();

$cleanup = static function () use ($pdo, $probeUser, $probeTestName, &$probeTestId, &$probeOrderId): void {
    if ($probeOrderId > 0) {
        $pdo->prepare('DELETE FROM lab_order_items WHERE lab_order_id = ?')->execute([$probeOrderId]);
        $pdo->prepare('DELETE FROM lab_orders WHERE id = ?')->execute([$probeOrderId]);
    }
    $ids = $pdo->query('SELECT id FROM lab_tests WHERE name = ' . $pdo->quote($probeTestName))->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $id) {
        $pdo->prepare('DELETE FROM lab_order_items WHERE lab_test_id = ?')->execute([(int) $id]);
        $pdo->prepare('DELETE FROM lab_tests WHERE id = ?')->execute([(int) $id]);
    }
    $id = (int) $pdo->query('SELECT id FROM users WHERE username = ' . $pdo->quote($probeUser))->fetchColumn();
    if ($id > 0) {
        foreach (['user_roles', 'user_permissions', 'user_branches', 'user_locations'] as $table) {
            $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$id]);
        }
        foreach (['audit_logs', 'notifications'] as $table) {
            try {
                $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$id]);
            } catch (Throwable $e) {
                // table may not track a user_id
            }
        }
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
    }
    $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([$probeUser]);
};

$failures = 0;
$check = static function (string $label, bool $ok, string $detail = '') use (&$failures): void {
    if (!$ok) {
        $failures++;
    }
    printf("  %-5s %-44s %s\n", $ok ? 'ok' : 'FAIL', $label, $detail);
};


$cleanup();
$pdo->prepare(
    'INSERT INTO users (company_id, username, full_name, password_hash, status, privilege_mode, default_branch_id, default_location_id)
     VALUES (?, ?, ?, ?, "active", "role", ?, ?)'
)->execute([$companyId, $probeUser, 'Lab Probe', password_hash($probePass, PASSWORD_DEFAULT), $branchId, $locationId]);
$probeId = (int) $pdo->lastInsertId();
if ($probeId <= 0) {
    $probeId = (int) $pdo->query('SELECT MAX(id) FROM users')->fetchColumn();
}
if ($adminRole > 0) {
    $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')->execute([$probeId, $adminRole]);
}
foreach ([[$branchId, 'user_branches', 'branch_id'], [$locationId, 'user_locations', 'location_id']] as [$value, $table, $column]) {
    if ($value > 0) {
        $pdo->prepare("INSERT IGNORE INTO `{$table}` (user_id, `{$column}`) VALUES (?, ?)")->execute([$probeId, $value]);
    }
}

$jar = (string) tempnam(sys_get_temp_dir(), 'seven12-lab');
$csrf = '';
$call = static function (string $method, string $path, ?array $body = null) use ($apiBase, $jar, &$csrf): array {
    $headers = ['Content-Type: application/json', 'X-Requested-With: XMLHttpRequest'];
    if ($csrf !== '' && !in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        $headers[] = 'X-CSRF-Token: ' . $csrf;
    }
    $ch = curl_init($apiBase . $path);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_COOKIEJAR => $jar,
        CURLOPT_COOKIEFILE => $jar,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, (string) json_encode($body));
    }
    $out = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    $decoded = is_string($out) ? json_decode($out, true) : null;
    return [$status, is_array($decoded) ? $decoded : null, $out === false ? 'CURL ERROR: ' . $error : (string) $out];
};

echo "laboratory catalogue probe — {$apiBase} (company {$companyId})\n";

try {
    [$status, $body] = $call('POST', '/auth/login', ['username' => $probeUser, 'password' => $probePass]);
    $check('login as probe admin', $status === 200 && ($body['success'] ?? false) === true, "HTTP {$status}");
    $csrf = (string) ($body['data']['csrf'] ?? '');
    $check('login hands the UI its CSRF token', $csrf !== '', strlen($csrf) . ' char token');

    [$status, $body] = $call('GET', '/lab-test-categories');
    $cats = $body['data']['rows'] ?? [];
    $check('categories served to the UI', $status === 200 && count($cats) > 0, count($cats) . ' category row(s)');

    [$status, $body] = $call('GET', '/lab-tests?active=1&per_page=200');
    $rows = $body['data']['rows'] ?? [];
    $total = (int) ($body['data']['total'] ?? 0);
    $check('catalogue served to the UI', $status === 200 && count($rows) > 0, count($rows) . ' test row(s), total=' . $total);
    $check('catalogue carries what the modal renders', $rows && isset($rows[0]['id'], $rows[0]['name'], $rows[0]['price'], $rows[0]['category_name']));
    echo '  first five: ' . implode(', ', array_slice(array_column($rows, 'name'), 0, 5)) . "\n";

    $categoryId = (int) ($cats[0]['id'] ?? 0);
    [$status, $body, $raw] = $call('POST', '/lab-tests', [
        'name' => $probeTestName,
        'category_id' => $categoryId,
        'specimen' => 'Serum',
        'unit' => 'mg/dL',
        'reference_range' => 'Normal',
        'price' => 3.5,
        'is_active' => 1,
    ]);
    $probeTestId = (int) ($body['data']['id'] ?? 0);
    $check('POST /lab-tests creates a test', $status === 201 && $probeTestId > 0, "HTTP {$status}, id {$probeTestId}");
    if ($status >= 400) {
        echo '  raw : ' . trim(substr($raw, 0, 400)) . "\n";
    }

    [$status, $body] = $call('GET', '/lab-tests?search=' . urlencode('__Probe Test__') . '&per_page=200');
    $found = array_column($body['data']['rows'] ?? [], 'name');
    $check('created test is listed again', $status === 200 && in_array($probeTestName, $found, true), implode(', ', $found));

    [$status, $body] = $call('POST', '/lab-orders', [
        'patient_id' => $patientId,
        'branch_id' => $branchId,
        'priority' => 'routine',
        'notes' => 'lab catalogue probe',
        'items' => [['lab_test_id' => $probeTestId]],
    ]);
    $probeOrderId = (int) ($body['data']['id'] ?? 0);
    $amount = (float) ($body['data']['total_amount'] ?? -1);
    $check(
        'POST /lab-orders raises an order',
        $status === 201 && $probeOrderId > 0 && abs($amount - 3.5) < 0.01,
        "HTTP {$status}, id {$probeOrderId}, total {$amount}, items " . count($body['data']['items'] ?? [])
    );
} catch (Throwable $e) {
    $check('probe ran without exceptions', false, get_class($e) . ': ' . $e->getMessage());
}

if ($keep) {
    echo "keeping probe rows (--keep): test {$probeTestId}, order {$probeOrderId}\n";
} else {
    $cleanup();
    echo "cleanup: probe user, grants, test and order removed\n";
}
@unlink($jar);

echo $failures === 0 ? "\nresult: laboratory flow works end to end\n" : "\nresult: {$failures} check(s) failed\n";
exit($failures === 0 ? 0 : 1);

