<?php

/**
 * SEVEN12 — laboratory specimen / unit picklists.
 *
 * Proves, against the live schema and services:
 *
 *   - `lab_catalog_options` exists with one unique key per company + kind + name,
 *   - the first read seeds the common specimens and units,
 *   - every specimen/unit already used by this company's lab tests is offered,
 *   - a custom specimen/unit is normalised and reused (case + spaces),
 *   - over-long names and unknown kinds are refused with 422,
 *   - a lab test can still save the new specimen/unit as plain text (the
 *     historical columns are untouched),
 *   - the controller actions and routes exist.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (the schema DDL runs before it).
 *
 *   php tools/_lab-catalog-check.php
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

echo "Laboratory specimen / unit catalogue check\n";
echo str_repeat('-', 72) . "\n";

ClinicService::ensureSchema();
check('lab_catalog_options table exists', (bool) DB::fetch("SHOW TABLES LIKE 'lab_catalog_options'"));
$unique = DB::fetch("SHOW INDEX FROM lab_catalog_options WHERE Key_name = 'uq_lab_catalog_option'");
check('one option per company + kind + name', !empty($unique));
check('the controller actions exist',
    method_exists('ClinicController', 'labSpecimens')
    && method_exists('ClinicController', 'labSpecimenStore')
    && method_exists('ClinicController', 'labUnits')
    && method_exists('ClinicController', 'labUnitStore'));
$routeFile = file_get_contents(dirname(__DIR__) . '/backend/routes/api.php');
check('the specimen routes are registered', substr_count((string) $routeFile, "'/api/v1/lab-specimens'") === 2);
check('the unit routes are registered', substr_count((string) $routeFile, "'/api/v1/lab-units'") === 2);

$catalog = new LabCatalogService();
$lab = new LaboratoryService();
$cid = $companyId;
$token = 'Chk' . substr(bin2hex(random_bytes(4)), 0, 8);

DB::begin();
try {
    /* 0. A test that already exists with its own spelling (backward compat). */
    $legacySpec = 'Legacy ' . $token . ' blood';
    $legacyUnit = 'legacy-u-' . strtolower(substr($token, 3));
    $lab->saveTest(null, [
        'name' => 'Check ' . $token . ' legacy test',
        'specimen' => $legacySpec,
        'unit' => $legacyUnit,
        'price' => '0',
        'is_active' => 1,
    ]);

    /* 1. Normalisation + starter list. */
    check('names are trimmed and spaces collapsed',
        $catalog->normalizeName("  Swab   transport \n") === 'Swab transport');
    check('the comparison key folds case',
        $catalog->nameKey('  SWAB   Transport ') === 'swab transport');

    $specimens = $catalog->list('specimen');
    $specNames = array_column($specimens['rows'], 'name');
    $specLower = array_map(static fn ($n) => mb_strtolower($n), $specNames);
    check('the first read seeds the common specimens',
        count($specimens['rows']) >= 10, count($specimens['rows']) . ' options');
    check('the starter list contains Whole Blood and Urine',
        in_array('whole blood', $specLower, true) && in_array('urine', $specLower, true));

    $units = $catalog->list('unit');
    $unitNames = array_column($units['rows'], 'name');
    $unitLower = array_map(static fn ($n) => mb_strtolower($n), $unitNames);
    check('the first read seeds the common units',
        in_array('mg/dl', $unitLower, true) && in_array('g/dl', $unitLower, true),
        count($units['rows']) . ' options');

    /* 2. Existing test values stay selectable (backward compatibility). */
    check('a specimen already used by a test is offered',
        in_array(mb_strtolower($legacySpec), $specLower, true), $legacySpec);
    check('a unit already used by a test is offered',
        in_array(mb_strtolower($legacyUnit), $unitLower, true), $legacyUnit);

    /* 3. Custom specimen: create once, reuse on repeat, one row only. */
    $custom = 'Check ' . $token . ' swab';
    $created = $catalog->create('specimen', ['name' => '  ' . $custom . '   transport ']);
    check('a custom specimen is created', !$created['existing'], '#' . $created['id']);
    check('the saved name is normalised', $created['name'] === $custom . ' transport', $created['name']);
    $reuse = $catalog->create('specimen', ['name' => mb_strtoupper($custom) . '  TRANSPORT']);
    check('the same name reuses the row (case + spaces)', $reuse['existing'] && $reuse['id'] === $created['id']);
    $dupes = (int) DB::fetch(
        'SELECT COUNT(*) c FROM lab_catalog_options WHERE company_id = ? AND option_kind = ? AND name_key = ?',
        [$cid, 'specimen', $catalog->nameKey($custom . ' transport')]
    )['c'];
    check('only one catalogue row exists for the name', $dupes === 1, $dupes . ' rows');
    $afterSpec = array_column($catalog->list('specimen')['rows'], 'name');
    check('reloading the list keeps the new specimen', in_array($created['name'], $afterSpec, true));


    /* 4. Custom unit + validation. */
    $customUnit = 'chk-u-' . strtolower(substr($token, 3));
    $unit = $catalog->create('unit', ['name' => $customUnit]);
    check('a custom test unit is created', !$unit['existing'] && $unit['option_kind'] === 'unit', '#' . $unit['id']);
    $afterUnit = array_column($catalog->list('unit')['rows'], 'name');
    check('reloading the list keeps the new unit', in_array($unit['name'], $afterUnit, true));
    try {
        $catalog->create('specimen', ['name' => str_repeat('a', 81)]);
        check('an over-long specimen is refused', false);
    } catch (AppException $e) {
        check('an over-long specimen is refused', $e->getCode() === 422, $e->getMessage());
    }
    try {
        $catalog->create('race', ['name' => 'Something']);
        check('an unknown list is refused', false);
    } catch (AppException $e) {
        check('an unknown list is refused', $e->getCode() === 422, $e->getMessage());
    }
    try {
        $catalog->create('unit', ['name' => '   ']);
        check('an empty name is refused', false);
    } catch (AppException $e) {
        check('an empty name is refused', $e->getCode() === 422, $e->getMessage());
    }

    /* 5. The test itself still stores the chosen text. */
    $savedTest = $lab->saveTest(null, [
        'name' => 'Check ' . $token . ' test',
        'specimen' => $created['name'],
        'unit' => $unit['name'],
        'price' => '0',
        'is_active' => 1,
    ]);
    check('a lab test saves the new specimen as text', $savedTest['specimen'] === $created['name'], (string) $savedTest['specimen']);
    check('a lab test saves the new unit as text', $savedTest['unit'] === $unit['name'], (string) $savedTest['unit']);
    $reloaded = $lab->tests(['search' => 'Check ' . $token . ' test']);
    $savedRow = $reloaded['rows'][0] ?? [];
    check('the saved test reads back with both values',
        ($savedRow['specimen'] ?? null) === $created['name'] && ($savedRow['unit'] ?? null) === $unit['name']);

    /* 6. Every row this run sees belongs to this company. */
    $bad = (int) DB::fetch(
        'SELECT COUNT(*) c FROM lab_catalog_options WHERE company_id <> ?',
        [$cid]
    )['c'];
    check('the seeding is scoped to one company', $bad === 0, $bad . ' foreign rows');
} catch (Throwable $e) {
    echo '  FAIL unexpected error — ' . $e->getMessage() . "\n";
    $failures++;
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch(
    'SELECT COUNT(*) c FROM lab_catalog_options WHERE company_id = ? AND name_key LIKE ?',
    [$cid, '%' . strtolower($token) . '%']
)['c'];
check('the check left no catalogue row behind', $left === 0, $left . ' rows');
$leftTests = (int) DB::fetch(
    'SELECT COUNT(*) c FROM lab_tests WHERE company_id = ? AND name LIKE ?',
    [$cid, 'Check ' . $token . '%']
)['c'];
check('the check left no lab test behind', $leftTests === 0, $leftTests . ' rows');

echo str_repeat('-', 72) . "\n";
$total = count($checks);
if ($failures > 0) {
    echo 'FAIL ' . $failures . '/' . $total . " checks failed\n";
    exit(1);
}
echo 'OK  ' . $total . '/' . $total . " checks passed\n";

