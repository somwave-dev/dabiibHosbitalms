<?php

/**
 * SEVEN12 — one staff register, one specialization list.
 *
 * Drives the real SpecializationService and the real employees repository the
 * way the staff form does, and proves that:
 *
 *   • the specialization lookup is created, linked and seeded on first use,
 *   • "Specialization" is one list for every member of staff — a doctor and a
 *     laboratory or pharmacy colleague pick from the same values,
 *   • the same staff form writes the clinical profile of that person (licence,
 *     consultation fee, "sees patients") instead of a second identical row,
 *   • unticking "sees patients" takes the profile out of the pickers without
 *     deleting it, and unticking then ticking reuses the same profile,
 *   • without doctors.manage the clinical fields are silently left alone: an
 *     employee manager cannot make anyone a doctor.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back; the schema guard runs before it because ALTER TABLE commits implicitly.
 *
 *   php tools/staff-specialization-check.php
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

/* ------------------------------------------------------------------ *
 * Context: a real user, company and branch — read-only, no fixtures
 * ------------------------------------------------------------------ */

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

echo "Staff register / specialization check\n";
echo str_repeat('-', 72) . "\n";


/* ------------------------------------------------------------------ *
 * 1. The lookup: created, linked and seeded on first use
 * ------------------------------------------------------------------ */

SpecializationService::ensureSchema();

check('the specializations table exists after the first use', (bool) DB::fetch("SHOW TABLES LIKE 'specializations'"));
check('employees gained specialization_id', (bool) DB::fetch("SHOW COLUMNS FROM employees LIKE 'specialization_id'"));
check('doctors gained specialization_id', (bool) DB::fetch("SHOW COLUMNS FROM doctors LIKE 'specialization_id'"));
check('the employees link is indexed', (bool) DB::fetch(
    'SELECT INDEX_NAME FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
    ['employees', 'idx_employees_specialization']
));

$specs = DB::fetchAll('SELECT id, name, is_active FROM specializations WHERE company_id = ? ORDER BY name ASC', [$companyId]);
$names = array_column($specs, 'name');
$defaults = SpecializationService::DEFAULTS;
$seedCount = count($specs);
$missing = array_values(array_diff($defaults, $names));
check('the hospital defaults are all seeded', $missing === [], implode(', ', $missing));
check('nothing is seeded twice', count($names) === count(array_unique($names)));
check('running the guard again adds nothing', (function () use ($companyId, $seedCount) {
    SpecializationService::ensureSchema();
    SpecializationService::ensureSchema();
    return count(DB::fetchAll('SELECT id FROM specializations WHERE company_id = ?', [$companyId])) === $seedCount;
})());

// Free text that was already typed on a doctor profile is imported once, so no
// live record loses the wording it was saved with.
$typed = DB::fetchAll(
    "SELECT DISTINCT TRIM(specialization) AS s FROM doctors
     WHERE specialization IS NOT NULL AND TRIM(specialization) <> ''"
);
$unmatched = [];
foreach ($typed as $row) {
    $hit = DB::fetch(
        'SELECT id FROM specializations WHERE company_id = ? AND LOWER(name) = ?',
        [$companyId, strtolower((string) $row['s'])]
    );
    if (!$hit) {
        $unmatched[] = $row['s'];
    }
}
check('every specialty already typed on a profile has a row in the list', $unmatched === [], implode(', ', $unmatched));
check('existing profiles were linked to the list, not rewritten',
    (int) DB::fetch(
        "SELECT COUNT(*) c FROM doctors
         WHERE specialization_id IS NULL AND specialization IS NOT NULL AND TRIM(specialization) <> ''"
    )['c'] === 0);

$repo = new CrudRepository('specializations', ['code', 'name', 'description', 'is_active'], ['name', 'code']);
$lookup = $repo->list(['lookup' => 1]);
check('the form lookup returns rows with the keys the <select> needs',
    !empty($lookup['rows']) && array_key_exists('id', $lookup['rows'][0]) && array_key_exists('name', $lookup['rows'][0]),
    count($lookup['rows']) . ' rows');

$medicine = null;
$nursing = null;
foreach ($specs as $s) {
    if ($s['name'] === 'General Medicine') {
        $medicine = (int) $s['id'];
    }
    if ($s['name'] === 'Nursing') {
        $nursing = (int) $s['id'];
    }
}
check('the values the staff form writes are addressable by id', $medicine > 0 && $nursing > 0);
check('nameFor() turns an id back into the wording documents print',
    SpecializationService::nameFor($medicine) === 'General Medicine'
    && SpecializationService::nameFor(0) === null && SpecializationService::nameFor(999999) === null);

$baseline = (int) DB::fetch('SELECT COUNT(*) c FROM employees WHERE company_id = ? AND archived_at IS NULL', [$companyId])['c'];


/* ------------------------------------------------------------------ *
 * 2. The staff form writes ONE person, clinical profile included
 * ------------------------------------------------------------------ */

$staff = new CrudRepository(
    'employees',
    ['branch_id', 'department_id', 'position_id', 'specialization_id', 'employee_no', 'first_name', 'last_name', 'email', 'phone', 'hire_date', 'status'],
    ['first_name', 'last_name', 'employee_no'],
    'archived_at'
);
$stamp = substr((string) microtime(true), -6);

/* The staff write reaches into the clinic schema as well. Both guards have to
 * run BEFORE the transaction: DDL commits implicitly, which would silently end
 * the rollback we rely on. */
ClinicService::ensureSchema();
SpecializationService::ensureSchema();

DB::begin();
try {
    /* The inline "Add" beside the <select> posts to the same lookup. */
    $quick = $repo->create([
        'name' => 'Quick Add ' . $stamp,
        'description' => 'Added inline from the staff form',
        'is_active' => 1,
    ]);
    $quickId = (int) $quick['id'];
    check('the inline quick-add creates an immediately pickable value', $quickId > 0 && !empty($quick['name']));
    check('the new value is what the staff form selects',
        SpecializationService::nameFor($quickId) === $quick['name']);
    check('a duplicate specialty is refused, so the list cannot fork',
        (function () use ($repo, $quick) {
            try {
                $repo->create(['name' => $quick['name']]);
                return false;
            } catch (AppException $e) {
                return $e->getCode() === 422;
            }
        })());

    $created = $staff->create([
        'first_name' => 'Check Nurse',
        'last_name' => 'Specialization ' . $stamp,
        'branch_id' => $branchId,
        'email' => 'check.spec.' . $stamp . '@example.test',
        'phone' => '0700' . $stamp,
        'status' => 'active',
        'specialization_id' => $nursing,
        // The clinical side of that very same form.
        'is_clinician' => 1,
        'license_no' => 'LIC-' . $stamp,
        'consultation_fee' => '2500.00',
    ]);
    $employeeId = (int) $created['id'];

    check('the staff row keeps the specialization it was given',
        (int) $created['specialization_id'] === $nursing, 'specialization_id=' . ($created['specialization_id'] ?? 'null'));
    check('the register shows the specialization as a name, not an id',
        ($created['specialization_name'] ?? null) === 'Nursing', (string) ($created['specialization_name'] ?? 'null'));
    check('the register exposes the login columns the form needs',
        array_key_exists('user_id', $created) && array_key_exists('username', $created)
        && array_key_exists('roles', $created) && array_key_exists('role_names', $created));

    $profile = DB::fetch('SELECT * FROM doctors WHERE employee_id = ? AND company_id = ?', [$employeeId, $companyId]);
    check('the same form created the clinical profile of that person', (bool) $profile);
    if ($profile) {
        check('the profile is active and self numbered',
            $profile['status'] === 'active' && str_starts_with((string) $profile['doctor_no'], 'DOC-'), (string) $profile['doctor_no']);
        check('the profile carries the licence and the fee',
            $profile['license_no'] === 'LIC-' . $stamp && (float) $profile['consultation_fee'] === 2500.0);
        check('the profile reads the same specialization wording and id',
            $profile['specialization'] === 'Nursing' && (int) $profile['specialization_id'] === $nursing);
        check('the profile points at the employee, not at a duplicate person',
            (int) $profile['employee_id'] === $employeeId && (int) $profile['id'] > 0);
    }
    check('the register flags the row as clinical', (int) ($staff->find($employeeId)['is_clinician'] ?? 0) === 1);

    /* Moving a member of staff to another specialty rewrites both sides. */
    $updated = $staff->update($employeeId, [
        'specialization_id' => $medicine,
        'is_clinician' => 1,
        'license_no' => 'LIC-' . $stamp,
        'consultation_fee' => '999',
    ]);
    $profile = DB::fetch('SELECT * FROM doctors WHERE employee_id = ? AND company_id = ?', [$employeeId, $companyId]);
    check('changing the specialty updates the staff row', (int) $updated['specialization_id'] === $medicine);
    check('changing the specialty updates the clinical profile wording and id',
        $profile && $profile['specialization'] === 'General Medicine' && (int) $profile['specialization_id'] === $medicine);
    check('the fee follows the staff form', $profile && (float) $profile['consultation_fee'] === 999.0);
    check('editing never creates a second clinical profile for the same person',
        (int) DB::fetch('SELECT COUNT(*) c FROM doctors WHERE employee_id = ?', [$employeeId])['c'] === 1);

    /* Unticking "sees patients" alone: out of the pickers, nothing deleted.
     * This is the write that has no fillable column at all on employees. */
    $unticked = $staff->update($employeeId, ['is_clinician' => 0]);
    $profile = DB::fetch('SELECT * FROM doctors WHERE employee_id = ? AND company_id = ?', [$employeeId, $companyId]);
    check('unticking "sees patients" deactivates the clinical profile',
        $profile && $profile['status'] === 'inactive' && $profile['archived_at'] === null);
    check('the staff row itself survives a clinical-only edit',
        (int) $unticked['id'] === $employeeId && (int) $unticked['specialization_id'] === $medicine
        && $unticked['first_name'] === 'Check Nurse');
    check('the profile is kept — visits and prescriptions still name their doctor', (bool) $profile);
    check('the register stops flagging the row as clinical',
        (int) ($staff->find($employeeId)['is_clinician'] ?? 0) === 0);

    /* And back again: the very same profile comes back. */
    $staff->update($employeeId, ['is_clinician' => 1]);
    $profile = DB::fetch('SELECT * FROM doctors WHERE employee_id = ? AND company_id = ?', [$employeeId, $companyId]);
    check('ticking it again reactivates the same profile', $profile && $profile['status'] === 'active');
    check('reactivating did not duplicate the profile',
        (int) DB::fetch('SELECT COUNT(*) c FROM doctors WHERE employee_id = ?', [$employeeId])['c'] === 1);

    /* A save that changes nothing at all must not raise either. */
    $noop = $staff->update($employeeId, []);
    check('saving the form unchanged is a harmless no-op',
        (int) $noop['id'] === $employeeId && (int) $noop['specialization_id'] === $medicine);
} finally {
    DB::rollBack();
}

/* ------------------------------------------------------------------ *
 * 3. Least privilege: employees.manage is not a licence to practise
 * ------------------------------------------------------------------ */

$_SESSION['permissions'] = ['employees.view', 'employees.manage', 'employees.create', 'employees.update', 'employees.delete'];
check('an employee manager without doctors.manage cannot write clinical profiles',
    AuthorizationService::can('doctors.manage') === false);

DB::begin();
try {
    $second = $staff->create([
        'first_name' => 'Check Cashier',
        'last_name' => 'Privilege ' . $stamp,
        'branch_id' => $branchId,
        'email' => 'check.cashier.' . $stamp . '@example.test',
        'phone' => '0711' . $stamp,
        'status' => 'active',
        'specialization_id' => $medicine,
        'is_clinician' => 1,
        'license_no' => 'LIC-MUST-NOT-BE-WRITTEN',
        'consultation_fee' => '5000',
    ]);
    $secondId = (int) $second['id'];
    check('the staff row itself is still saved', (int) DB::fetch('SELECT COUNT(*) c FROM employees WHERE id = ?', [$secondId])['c'] === 1);
    check('the specialty of a non clinical colleague still saves', (int) $second['specialization_id'] === $medicine);
    check('no clinical profile was created without the privilege',
        (int) DB::fetch('SELECT COUNT(*) c FROM doctors WHERE employee_id = ?', [$secondId])['c'] === 0);
    check('the row is not flagged as clinical', (int) ($staff->find($secondId)['is_clinician'] ?? 0) === 0);
} finally {
    DB::rollBack();
}

/* ------------------------------------------------------------------ *
 * 4. The shape the frontend reads is intact, and nothing was left behind
 * ------------------------------------------------------------------ */

$list = $staff->list(['lookup' => 0]);
$sample = $list['rows'][0] ?? [];
check('the staff endpoint still answers rows + total', array_key_exists('rows', $list) && array_key_exists('total', $list));
check('every staff row carries specialization_name and is_clinician',
    array_key_exists('specialization_name', $sample) && array_key_exists('is_clinician', $sample));

$residual = (int) DB::fetch('SELECT COUNT(*) c FROM employees WHERE email LIKE ?', ['check.%@example.test'])['c'];
check('the check left no staff row behind', $residual === 0, $residual . ' rows');
$residual = (int) DB::fetch('SELECT COUNT(*) c FROM doctors WHERE license_no LIKE ?', ['LIC-' . $stamp . '%'])['c'];
check('the check left no clinical profile behind', $residual === 0, $residual . ' rows');
$residual = (int) DB::fetch('SELECT COUNT(*) c FROM specializations WHERE name LIKE ?', ['Quick Add %'])['c'];
check('the check left no specialty behind', $residual === 0, $residual . ' rows');
check('the register holds exactly the staff it started with',
    (int) DB::fetch('SELECT COUNT(*) c FROM employees WHERE company_id = ? AND archived_at IS NULL', [$companyId])['c'] === $baseline,
    $baseline . ' before');

echo str_repeat('-', 72) . "\n";
$total = count($checks);
echo ($failures === 0 ? 'OK  ' : 'FAILED  ') . ($total - $failures) . "/{$total} checks passed\n";
exit($failures === 0 ? 0 : 1);
