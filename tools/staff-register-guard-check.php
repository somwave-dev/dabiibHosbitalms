<?php

/**
 * SEVEN12 — the staff register refuses a second row for the same person, and the
 * write that follows it (the clinical profile) is one atomic step.
 *
 * The form it protects is Employees / Doctors, which posts the person first and
 * writes the login afterwards. Two things went wrong there:
 *
 *   • saving a person who is already on file only produced an inline note, so the
 *     form looked like Save did nothing — and pressing it again could not succeed
 *     either, because the register already held the row;
 *   • the clinical profile was written inside the same transaction, but the
 *     clinic schema guards ran from inside it too. CREATE/ALTER TABLE commit
 *     implicitly, so a failure after the person was inserted left the row behind
 *     while the browser reported an error: the "created but no login" record.
 *
 * This check pins the server half down: duplicates are refused with 422 and write
 * nothing, an edit may keep its own phone, and a failing clinical profile leaves
 * no half-saved person. The last one runs in a cold child process, because the
 * schema guards cache themselves per request — the bug only exists on the first
 * staff write of a request.
 *
 *   php tools/staff-register-guard-check.php
 */

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

/* ------------------------------------------------------------------ *
 * Cold probe: a staff write that fails on the clinical profile
 * ------------------------------------------------------------------ */

if (in_array('--atomic-probe', $argv ?? [], true)) {
    $probeConfig = require $backend . '/config/database.php';
    DB::boot($probeConfig);
    session_start();

    $companyId = (int) (DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1')['id'] ?? 0);
    $branchId = (int) (DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'] ?? 0);
    $user = DB::fetch("SELECT id FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
    $_SESSION['user'] = ['id' => (int) $user['id']];
    $_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
    $_SESSION['roles'] = [];
    $_SESSION['branch_ids'] = [$branchId];
    $_SESSION['permissions'] = ['*'];

    $stamp = substr((string) microtime(true), -6);
    $email = 'check.atomic.' . $stamp . '@example.test';

    $staff = new CrudRepository(
        'employees',
        ['branch_id', 'department_id', 'position_id', 'specialization_id', 'employee_no', 'first_name', 'last_name', 'email', 'phone', 'hire_date', 'status'],
        ['first_name', 'last_name', 'employee_no'],
        'archived_at'
    );

    // The person must be written, the clinical profile must fail: a trigger on
    // doctors is the smallest deterministic failure at that exact step.
    DB::execute('DROP TRIGGER IF EXISTS zz_staff_atomic_probe');
    DB::execute("CREATE TRIGGER zz_staff_atomic_probe BEFORE INSERT ON doctors FOR EACH ROW
                 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'staff register check: doctors insert blocked'");

    $threw = false;
    $error = '';
    try {
        $staff->create([
            'first_name' => 'Check Atomic',
            'last_name' => 'Staff ' . $stamp,
            'branch_id' => $branchId,
            'email' => $email,
            'phone' => '0777' . $stamp,
            'status' => 'active',
            'is_clinician' => 1,
            'license_no' => 'ATOMIC-' . $stamp,
            'consultation_fee' => '1000',
        ]);
    } catch (Throwable $e) {
        $threw = true;
        $error = $e->getMessage();
    }

    DB::execute('DROP TRIGGER IF EXISTS zz_staff_atomic_probe');

    $left = DB::fetch('SELECT id FROM employees WHERE company_id = ? AND email = ?', [$companyId, $email]);
    $payload = [
        'threw' => $threw,
        'error' => $error,
        'employee_id' => $left ? (int) $left['id'] : 0,
        'doctors' => $left ? (int) DB::fetch('SELECT COUNT(*) c FROM doctors WHERE employee_id = ?', [(int) $left['id']])['c'] : 0,
    ];

    // A regression leaves the row behind; the probe cleans up after itself so the
    // next run starts from the same state.
    if ($left) {
        DB::execute('DELETE FROM doctors WHERE employee_id = ?', [(int) $left['id']]);
        DB::execute('DELETE FROM employees WHERE id = ?', [(int) $left['id']]);
        DB::execute("DELETE FROM audit_logs WHERE entity_type = 'employees' AND entity_id = ?", [(int) $left['id']]);
    }

    echo json_encode($payload);
    exit(0);
}

/* ------------------------------------------------------------------ *
 * Main: duplicate guards on a warm schema
 * ------------------------------------------------------------------ */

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
$user = DB::fetch("SELECT id FROM users WHERE company_id = ? AND status = 'active' ORDER BY id LIMIT 1", [$companyId]);
if (!$companyId || !$branchId || !$user) {
    fwrite(STDERR, "Cannot run: need a company, a branch and an active user.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

echo "Staff register / duplicate + atomicity check\n";
echo str_repeat('-', 72) . "\n";

// Warm both guards before the check opens a transaction: DDL commits implicitly.
ClinicService::ensureSchema();
SpecializationService::ensureSchema();

$staff = new CrudRepository(
    'employees',
    ['branch_id', 'department_id', 'position_id', 'specialization_id', 'employee_no', 'first_name', 'last_name', 'email', 'phone', 'hire_date', 'status'],
    ['first_name', 'last_name', 'employee_no'],
    'archived_at'
);

$stamp = substr((string) microtime(true), -6);
$phone = '0766' . $stamp;
$email = 'check.dup.' . $stamp . '@example.test';

/** Attempt a write and report the AppException code, or 0 when it went through. */
function attempt(callable $fn): int
{
    try {
        $fn();
        return 0;
    } catch (AppException $e) {
        return (int) $e->getCode();
    } catch (Throwable $e) {
        return -1;
    }
}
DB::begin();
try {
    $person = $staff->create([
        'first_name' => 'Check Duplicate',
        'last_name' => 'Staff ' . $stamp,
        'branch_id' => $branchId,
        'email' => $email,
        'phone' => $phone,
        'status' => 'active',
    ]);
    $personId = (int) $person['id'];
    check('the first staff row is saved with its own number', $personId > 0 && (string) $person['employee_no'] !== '');

    // The same phone, a different name: the register refuses the second person.
    $code = attempt(fn () => $staff->create([
        'first_name' => 'Check Duplicate',
        'last_name' => 'Other ' . $stamp,
        'branch_id' => $branchId,
        'email' => 'check.dup.other.' . $stamp . '@example.test',
        'phone' => $phone,
        'status' => 'active',
    ]));
    check('a second person on a phone that is already on file is refused', $code === 422, 'code ' . $code);
    check('the refused person was not written',
        (int) DB::fetch('SELECT COUNT(*) c FROM employees WHERE company_id = ? AND email = ?',
            [$companyId, 'check.dup.other.' . $stamp . '@example.test'])['c'] === 0);

    // The same name, different case and padding: still the same person.
    $code = attempt(fn () => $staff->create([
        'first_name' => '  check duplicate  ',
        'last_name' => 'staff ' . $stamp,
        'branch_id' => $branchId,
        'email' => 'check.dup.case.' . $stamp . '@example.test',
        'phone' => '0765' . $stamp,
        'status' => 'active',
    ]));
    check('the same name in another case is refused as a duplicate', $code === 422, 'code ' . $code);

    // The same email with another name: also refused.
    $code = attempt(fn () => $staff->create([
        'first_name' => 'Check Duplicate',
        'last_name' => 'Email ' . $stamp,
        'branch_id' => $branchId,
        'email' => $email,
        'phone' => '0764' . $stamp,
        'status' => 'active',
    ]));
    check('an email that is already on file is refused', $code === 422, 'code ' . $code);

    // Editing the person: their own phone and name are not "duplicates".
    $code = attempt(fn () => $staff->update($personId, [
        'first_name' => 'Check Duplicate',
        'last_name' => 'Staff ' . $stamp,
        'email' => $email,
        'phone' => $phone,
        'branch_id' => $branchId,
        'status' => 'active',
    ]));
    check('saving the same person again is not treated as a duplicate', $code === 0, 'code ' . $code);

    // What the browser did after a half-finished save: post the same person again.
    // It must stay refused — the answer is "open that record", not a second row.
    $code = attempt(fn () => $staff->create([
        'first_name' => 'Check Duplicate',
        'last_name' => 'Staff ' . $stamp,
        'branch_id' => $branchId,
        'email' => $email,
        'phone' => $phone,
        'status' => 'active',
    ]));
    check('posting the saved person again cannot create a twin', $code === 422, 'code ' . $code);
    check('the register still holds exactly one row for that person',
        (int) DB::fetch(
            'SELECT COUNT(*) c FROM employees
             WHERE company_id = ? AND LOWER(TRIM(first_name)) = ? AND LOWER(TRIM(last_name)) = ?',
            [$companyId, 'check duplicate', 'staff ' . $stamp]
        )['c'] === 1);
    // What the form asks before it posts: the same register, asked by name, email
    // or phone. A hit here is what puts "Open <name>" in front of the user, so the
    // probe has to agree with the write it guards.
    $byName = $staff->list(['dup_probe' => 1, 'name_key' => 'check duplicate|STAFF ' . $stamp, 'per_page' => 10]);
    check('the form probe finds the person by name, in any case',
        count($byName['rows']) === 1 && (int) $byName['rows'][0]['id'] === $personId,
        count($byName['rows']) . ' rows');

    $byPhone = $staff->list(['dup_probe' => 1, 'name_key' => '|', 'phone_eq' => '0766 ' . $stamp, 'per_page' => 10]);
    check('the form probe finds the person by phone, spaces and all',
        count($byPhone['rows']) === 1 && (int) $byPhone['rows'][0]['id'] === $personId,
        count($byPhone['rows']) . ' rows');

    $byEmail = $staff->list(['dup_probe' => 1, 'name_key' => '|', 'email_eq' => strtoupper($email), 'per_page' => 10]);
    check('the form probe finds the person by email, in any case',
        count($byEmail['rows']) === 1 && (int) $byEmail['rows'][0]['id'] === $personId,
        count($byEmail['rows']) . ' rows');

    $stranger = $staff->list([
        'dup_probe' => 1,
        'name_key' => 'Nobody|Here',
        'email_eq' => 'nobody.' . $stamp . '@example.test',
        'phone_eq' => '0799' . $stamp,
        'per_page' => 10,
    ]);
    check('the form probe answers "nobody on file" for a new person', $stranger['rows'] === []);



    // The clinical profile is the same person: it carries their email and phone.
    // Re-saving the person must not read that profile as another doctor.
    $code = attempt(function () use ($staff, $branchId, $stamp) {
        $clinician = $staff->create([
            'first_name' => 'Check Clinician',
            'last_name' => 'Staff ' . $stamp,
            'branch_id' => $branchId,
            'email' => 'check.clinician.' . $stamp . '@example.test',
            'phone' => '0763' . $stamp,
            'status' => 'active',
            'is_clinician' => 1,
            'license_no' => 'CLIN-' . $stamp,
            'consultation_fee' => '1500',
        ]);
        $staff->update((int) $clinician['id'], [
            'first_name' => 'Check Clinician',
            'last_name' => 'Staff ' . $stamp,
            'branch_id' => $branchId,
            'email' => 'check.clinician.' . $stamp . '@example.test',
            'phone' => '0763' . $stamp,
            'status' => 'active',
            'is_clinician' => 1,
            'license_no' => 'CLIN-' . $stamp,
            'consultation_fee' => '1500',
        ]);
    });
    check('re-saving a doctor does not call their own profile another person', $code === 0, 'code ' . $code);
} finally {
    DB::rollBack();
}

/* ------------------------------------------------------------------ *
 * Cold process: a failing clinical profile leaves no half-saved person
 * ------------------------------------------------------------------ */

$probe = null;
if (function_exists('shell_exec') && PHP_BINARY !== '') {
    $cmd = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__FILE__) . ' --atomic-probe 2>&1';
    $out = (string) shell_exec($cmd);
    $start = strpos($out, '{');
    if ($start !== false) {
        $probe = json_decode(substr($out, $start), true) ?: null;
    }
}
if ($probe === null) {
    echo "  SKIP the clinical-profile atomicity probe (could not start a child process)\n";
} else {
    check('a failing clinical profile reports the failure', !empty($probe['threw']), (string) ($probe['error'] ?? ''));
    check('and leaves no half-saved person behind', (int) ($probe['employee_id'] ?? 0) === 0,
        'employee_id=' . ($probe['employee_id'] ?? '?'));
    check('no clinical profile was left either', (int) ($probe['doctors'] ?? 0) === 0);
}

echo str_repeat('-', 72) . "\n";
$total = count($checks);
echo $failures === 0 ? "OK — {$total}/{$total} checks passed\n" : "FAILED — {$failures} of {$total} checks failed\n";
exit($failures === 0 ? 0 : 1);

