<?php
/**
 * Reconciliation regression runner.
 * CLI: php tools/integrity-regression.php [company_id]
 */
declare(strict_types=1);

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
$db = require $backend . '/config/database.php';
DB::boot($db);

$cid = (int) ($argv[1] ?? 1);
$_SESSION = [
    'context' => ['company_id' => $cid, 'branch_id' => 1, 'user_id' => 1],
    'user' => ['id' => 1, 'company_id' => $cid],
    // The scan asserts branch access; without an admin role Context::branchIds()
    // is empty and every branch check throws "Unauthorized branch".
    'roles' => [['code' => 'admin', 'name' => 'Administrator']],
];

$fail = 0;
foreach (IntegrityService::runRegressionSelfTests() as $t) {
    $mark = !empty($t['ok']) ? 'PASS' : 'FAIL';
    if ($mark === 'FAIL') {
        $fail++;
    }
    echo $mark . ' ' . ($t['name'] ?? 'test') . ' — ' . ($t['detail'] ?? '') . "\n";
}

echo "\n--- Report accounting (company {$cid}) ---\n";
foreach (ReportAccounting::runRegressionSelfTests($cid) as $t) {
    $mark = !empty($t['ok']) ? 'PASS' : 'FAIL';
    if ($mark === 'FAIL') {
        $fail++;
    }
    echo $mark . ' ' . ($t['name'] ?? 'test') . ' — ' . ($t['detail'] ?? '') . "\n";
}

echo "\n--- Integrity scan (company {$cid}) ---\n";
try {
    $scan = (new IntegrityService())->scan();
    echo 'OK overall: ' . ($scan['ok'] ? 'yes' : 'no') . ', issues: ' . (int) ($scan['issue_count'] ?? 0) . "\n";
    foreach ($scan['checks'] ?? [] as $c) {
        $key = $c['key'] ?? '?';
        $ok = !empty($c['ok']);
        $diff = $c['difference'] ?? 0;
        echo ($ok ? '  [OK] ' : '  [!!] ') . $key . ' — diff ' . $diff . "\n";
        if (!$ok && !empty($c['detail'])) {
            echo '       ' . $c['detail'] . "\n";
        }
    }
} catch (Throwable $e) {
    echo 'SCAN ERROR: ' . $e->getMessage() . "\n";
    $fail++;
}

exit($fail > 0 ? 1 : 0);
