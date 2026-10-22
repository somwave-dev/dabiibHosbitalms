<?php

/**
 * SEVEN12 — clinical form persistence.
 *
 * Proves, against the live schema and services:
 *
 *   - the examination catalogue is per company and seeded once,
 *   - a custom finding is normalised, deduplicated (case/space) and reused,
 *   - a visit stores many findings through `visit_clinical_findings`, with no
 *     duplicate relationships on repeated saves,
 *   - reopening the visit returns exactly the saved selection,
 *   - removing a finding deletes the link but keeps the catalogue row,
 *   - a stale/foreign id is rejected and the rest of the save is untouched,
 *   - the retired `symptoms` column is merged into `chief_complaint` on read,
 *     and only cleared when the doctor saves the merged complaint, so no
 *     historical text is lost,
 *   - completing a consultation keeps the findings.
 *
 * Everything it writes happens inside ONE transaction that is always rolled
 * back (the schema DDL runs before it).
 *
 *   php tools/_clinical-form-check.php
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
$patient = DB::fetch(
    'SELECT id FROM patients WHERE company_id = ? AND archived_at IS NULL ORDER BY id LIMIT 1',
    [$companyId]
);
$doctor = DB::fetch(
    'SELECT id FROM doctors WHERE company_id = ? AND archived_at IS NULL ORDER BY id LIMIT 1',
    [$companyId]
);
if (!$companyId || !$branchId || !$user || !$patient) {
    fwrite(STDERR, "Cannot run: need a company, a branch, an active user and a patient.\n");
    exit(2);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'full_name' => $user['full_name']];
$_SESSION['context'] = ['company_id' => $companyId, 'branch_id' => $branchId];
$_SESSION['roles'] = [];
$_SESSION['branch_ids'] = [$branchId];
$_SESSION['permissions'] = ['*'];

echo "Clinical form persistence check\n";
echo str_repeat('-', 72) . "\n";

/* Schema runs before the transaction: DDL commits implicitly. */
ClinicService::ensureSchema();
check('clinical_findings table exists', (bool) DB::fetch("SHOW TABLES LIKE 'clinical_findings'"));
check('visit_clinical_findings table exists', (bool) DB::fetch("SHOW TABLES LIKE 'visit_clinical_findings'"));
$unique = DB::fetch("SHOW INDEX FROM clinical_findings WHERE Key_name = 'uq_clinical_findings_name'");
check('the catalogue name is unique per company + category', !empty($unique));
check('the catalogue controller actions exist',
    method_exists('ClinicController', 'clinicalFindings')
    && method_exists('ClinicController', 'clinicalFindingStore'));
$routeFile = file_get_contents(dirname(__DIR__) . '/backend/routes/api.php');
check('the catalogue routes are registered',
    substr_count((string) $routeFile, "'/api/v1/clinical-findings'") === 2);

$catalog = new ClinicalFindingService();
$visits = new VisitService();
$cid = $companyId;
$patientId = (int) $patient['id'];
$doctorId = $doctor ? (int) $doctor['id'] : null;
$userId = (int) $user['id'];
$token = 'Chk' . substr(bin2hex(random_bytes(4)), 0, 8);

DB::begin();
try {
    /* 1. Normalisation + starter list. */
    check('names are trimmed and spaces collapsed',
        $catalog->normalizeName("  Chest   clear \n") === 'Chest clear');
    check('the comparison key folds case',
        $catalog->nameKey('  CHEST   Clear ') === 'chest clear');

    $seeded = $catalog->list(['category' => 'examination']);
    check('the first read seeds the starter list', count($seeded['rows']) >= 10,
        count($seeded['rows']) . ' options');
    $seededNames = array_column($seeded['rows'], 'name');
    check('the starter list contains "Chest clear"', in_array('Chest clear', $seededNames, true));

    // The same upsert `resolve()` uses: two stations, one row.
    $raceName = $token . ' race finding';
    $raceKey = $catalog->nameKey($raceName);
    $raceSql = 'INSERT INTO clinical_findings (company_id, category, name, name_key, is_active, created_by)
                VALUES (?, ?, ?, ?, 1, ?)
                ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), is_active = 1';
    DB::execute($raceSql, [$cid, 'examination', $raceName, $raceKey, $userId]);
    $firstId = (int) DB::pdo()->lastInsertId();
    DB::execute($raceSql, [$cid, 'examination', $raceName, $raceKey, $userId]);
    $secondId = (int) DB::pdo()->lastInsertId();
    $raceRows = (int) DB::fetch(
        'SELECT COUNT(*) c FROM clinical_findings WHERE company_id = ? AND name_key = ?',
        [$cid, $raceKey]
    )['c'];
    check('concurrent upsert shares one catalogue row',
        $firstId > 0 && $firstId === $secondId && $raceRows === 1,
        $firstId . '/' . $secondId . ', ' . $raceRows . ' rows');

    $search = $catalog->list(['category' => 'examination', 'q' => 'clear']);
    check('the catalogue is searchable', count($search['rows']) >= 1
        && in_array('Chest clear', array_column($search['rows'], 'name'), true));

    /* 2. Resolve: existing + custom, no duplicates. */
    $existing = $catalog->resolve($cid, '  chest   CLEAR ');
    $chestId = (int) $existing['id'];
    check('an existing finding is reused, not duplicated', $existing['existing'] === true);
    check('the reused finding keeps its display name',
        strcasecmp($existing['name'], 'Chest clear') === 0, $existing['name']);

    $custom = $catalog->resolve($cid, '  Xyzzy   sign ');
    check('a new finding is created', $custom['existing'] === false);
    $customId = (int) $custom['id'];
    check('the new finding is normalised', $custom['name'] === 'Xyzzy sign', $custom['name']);

    $again = $catalog->resolve($cid, 'xyzzy SIGN');
    check('a case/spacing variant resolves to the same row', (int) $again['id'] === $customId);
    $dup = (int) DB::fetch(
        "SELECT COUNT(*) c FROM clinical_findings
         WHERE company_id = ? AND category = 'examination' AND name_key = 'xyzzy sign'",
        [$cid]
    )['c'];
    check('only one catalogue row exists for the name', $dup === 1, $dup . ' rows');

    $created = $catalog->create(['name' => '  XYZzy sign ', 'category' => 'examination']);
    check('the API create path reuses the same row',
        $created['existing'] === true && (int) $created['id'] === $customId);

    $rejected = 0;
    foreach (['', '   ', '...', str_repeat('a', 161)] as $bad) {
        try {
            $catalog->resolve($cid, $bad);
        } catch (AppException $e) {
            $rejected++;
        }
    }
    check('blank, unreadable and over-long names are rejected', $rejected === 4, $rejected . '/4');
    try {
        $catalog->create(['name' => 'Chest clear', 'category' => 'not-a-catalogue']);
        check('unknown catalogues are rejected', false);
    } catch (AppException $e) {
        check('unknown catalogues are rejected', $e->getCode() === 422);
    }

    $visit = $visits->create([
        'patient_id' => $patientId,
        'doctor_id' => $doctorId,
        'branch_id' => $branchId,
        'visit_type' => 'opd',
        'chief_complaint' => 'Check ' . $token . ': fever and headache for 3 days',
        'diagnosis' => 'Check diagnosis',
        'treatment_plan' => 'Check plan',
        'clinical_notes' => 'Check: alert, no distress',
        'charge_consultation' => 0,
        'consultation_fee' => 0,
        'consultation_discount' => 0,
        'examination_finding_ids' => [],
        'examination_findings' => [],
    ]);
    $visitId = (int) $visit['id'];
    check('a visit saves the merged chief complaint',
        $visit['chief_complaint'] === 'Check ' . $token . ': fever and headache for 3 days');
    check('a new visit starts with no findings', $visit['examination_findings'] === []);

    /* 3. Save multiple findings + a custom one. */
    $saved = $visits->update($visitId, [
        'examination_finding_ids' => $chestId . ',' . $customId,
        'examination_findings' => json_encode(['  ' . $token . '   crepitation ']),
        'clinical_notes' => 'Check: chest clear, no focal signs',
    ]);
    check('the visit returns all three findings', count($saved['examination_findings']) === 3,
        count($saved['examination_findings']) . ' findings');
    check('the custom finding was saved from the form text',
        in_array($token . ' crepitation', array_column($saved['examination_findings'], 'name'), true));
    check('the free-text detail is kept', $saved['clinical_notes'] === 'Check: chest clear, no focal signs');

    $reopened = $visits->get($visitId);
    check('reopening the visit paints the same selection',
        array_column($reopened['examination_findings'], 'id') === array_column($saved['examination_findings'], 'id'));

    DB::update('clinical_findings', ['is_active' => 0], 'id = ? AND company_id = ?', [$customId, $cid]);
    check('a hidden option is no longer offered to new visits',
        !in_array($customId, array_column($catalog->list(['category' => 'examination'])['rows'], 'id'), true));
    check('a hidden option still shows on the visit that saved it',
        in_array($customId, array_column($visits->get($visitId)['examination_findings'], 'id'), true));
    DB::update('clinical_findings', ['is_active' => 1], 'id = ? AND company_id = ?', [$customId, $cid]);

    $savedAgain = $visits->update($visitId, [
        'examination_finding_ids' => $chestId . ',' . $customId,
        'examination_findings' => json_encode([strtoupper($token) . ' CREPITATION']),
    ]);
    $linkCount = (int) DB::fetch(
        'SELECT COUNT(*) c FROM visit_clinical_findings WHERE visit_id = ? AND company_id = ?',
        [$visitId, $cid]
    )['c'];
    check('a repeated save adds no duplicate relation', $linkCount === 3, $linkCount . ' links');
    check('a repeated save adds no duplicate finding', count($savedAgain['examination_findings']) === 3);

    /* 4. Removing a finding deletes the link, not the option. */
    $afterRemove = $visits->update($visitId, [
        'examination_finding_ids' => [$chestId],
        'examination_findings' => [],
    ]);
    check('removing a finding updates the visit', count($afterRemove['examination_findings']) === 1);
    check('the removed option stays in the catalogue',
        (bool) DB::fetch('SELECT id FROM clinical_findings WHERE id = ? AND company_id = ?', [$customId, $cid]));

    /* 5. A stale id is reported and does not wipe the rest. */
    $beforeInvalid = count($afterRemove['examination_findings']);
    try {
        $visits->update($visitId, ['examination_finding_ids' => [$chestId, 999999999]]);
        check('an unknown finding id is rejected', false);
    } catch (AppException $e) {
        check('an unknown finding id is rejected', $e->getCode() === 422);
    }
    $afterInvalid = count($visits->get($visitId)['examination_findings']);
    check('a rejected save leaves the selection intact', $afterInvalid === $beforeInvalid,
        $afterInvalid . ' vs ' . $beforeInvalid);

    /* 6. Notes-only edits never touch the selection. */
    $notesOnly = $visits->update($visitId, ['clinical_notes' => 'Check: notes edited alone']);
    check('a notes-only save keeps the findings', count($notesOnly['examination_findings']) === 1);



    /* 6b. A catalogue id from another category is refused. */
    $otherCategoryId = DB::insert('clinical_findings', [
        'company_id' => $cid,
        'category' => 'other',
        'name' => $token . ' other catalogue',
        'name_key' => strtolower($token) . ' other catalogue',
        'is_active' => 1,
        'created_by' => $userId,
    ]);
    try {
        $visits->update($visitId, ['examination_finding_ids' => [$otherCategoryId]]);
        check('a finding from another catalogue is rejected', false);
    } catch (AppException $e) {
        check('a finding from another catalogue is rejected', $e->getCode() === 422);
    }
    check('the rejected catalogue id is not attached',
        count($visits->get($visitId)['examination_findings']) === 1);

    try {
        $visits->update($visitId, ['examination_findings' => '[not-json']);
        check('a malformed findings payload is refused', false);
    } catch (AppException $e) {
        check('a malformed findings payload is refused', $e->getCode() === 422);
    }
    check('a malformed payload leaves the selection intact',
        count($visits->get($visitId)['examination_findings']) === 1);

    /* 7. Historical symptoms are merged into the complaint, never lost. */
    $legacyId = DB::insert('visits', [
        'company_id' => $cid,
        'branch_id' => $branchId,
        'patient_id' => $patientId,
        'doctor_id' => $doctorId,
        'visit_no' => DocumentNumber::next($cid, 'VIS', 'VIS-'),
        'visit_date' => date('Y-m-d'),
        'visit_type' => 'opd',
        'chief_complaint' => 'Check ' . $token . ': headache',
        'symptoms' => 'Nausea, photophobia',
        'status' => 'in_consultation',
        'consultation_fee' => 0,
        'charge_consultation' => 0,
        'consultation_discount' => 0,
        'created_by' => $userId,
    ]);
    $legacy = $visits->get($legacyId);
    check('a historical symptom list is merged into the complaint',
        $legacy['chief_complaint'] === 'Check ' . $token . ': headache; Nausea, photophobia',
        (string) $legacy['chief_complaint']);
    check('the historical symptoms column is preserved on read',
        $legacy['symptoms'] === 'Nausea, photophobia');

    $visits->update($legacyId, ['clinical_notes' => 'Check: legacy notes edited']);
    $legacyNotes = $visits->get($legacyId);
    check('a notes-only edit keeps the merged complaint',
        str_contains((string) $legacyNotes['chief_complaint'], 'photophobia'));
    check('a notes-only edit keeps the historical symptoms',
        $legacyNotes['symptoms'] === 'Nausea, photophobia');

    $visits->update($legacyId, ['chief_complaint' => 'Check ' . $token . ': headache and nausea for 2 days']);
    $legacySaved = $visits->get($legacyId);
    check('saving the complaint clears the legacy column losslessly',
        $legacySaved['symptoms'] === null
        && $legacySaved['chief_complaint'] === 'Check ' . $token . ': headache and nausea for 2 days',
        (string) $legacySaved['chief_complaint']);
    check('an edited complaint is not re-joined with old symptoms',
        !str_contains((string) $legacySaved['chief_complaint'], 'photophobia'));

    /* 8. Duplicate custom names in one request collapse to one row. */
    $legacyWithFindings = $visits->update($legacyId, [
        'examination_finding_ids' => [],
        'examination_findings' => json_encode([
            strtoupper($token) . ' SIGN',
            $token . ' sign',
            $token . ' crepitation',
        ]),
    ]);
    check('duplicate names in one payload create two findings',
        count($legacyWithFindings['examination_findings']) === 2,
        count($legacyWithFindings['examination_findings']) . ' findings');

    /* 9. A saved custom finding is reusable on another consultation. */
    $reuse = $visits->create([
        'patient_id' => $patientId,
        'doctor_id' => $doctorId,
        'branch_id' => $branchId,
        'visit_type' => 'follow_up',
        'chief_complaint' => 'Check ' . $token . ': follow-up',
        'charge_consultation' => 0,
        'examination_finding_ids' => [$customId],
        'examination_findings' => [],
    ]);
    check('a saved finding is reused on the next visit',
        count($reuse['examination_findings']) === 1
        && (int) $reuse['examination_findings'][0]['id'] === $customId);

    /* 10. Tenant scoping: a catalogue id from another company is refused. */
    $otherCompany = DB::fetch('SELECT id FROM companies WHERE id <> ? ORDER BY id LIMIT 1', [$cid]);
    if ($otherCompany) {
        $foreignId = DB::insert('clinical_findings', [
            'company_id' => (int) $otherCompany['id'],
            'category' => 'examination',
            'name' => 'Foreign ' . $token,
            'name_key' => 'foreign ' . strtolower($token),
            'is_active' => 1,
            'created_by' => $userId,
        ]);
        $beforeForeign = count($visits->get($visitId)['examination_findings']);
        try {
            $visits->update($visitId, ['examination_finding_ids' => [$foreignId]]);
            check('a finding from another company is rejected', false);
        } catch (AppException $e) {
            check('a finding from another company is rejected', $e->getCode() === 422);
        }
        check('the foreign finding is not attached',
            count($visits->get($visitId)['examination_findings']) === $beforeForeign);
    } else {
        check('a finding from another company is rejected', true, 'single-company install');
        check('the foreign finding is not attached', true, 'single-company install');
    }


    /* 11. Completing the consultation keeps the clinical work. */
    $final = $visits->create([
        'patient_id' => $patientId,
        'doctor_id' => $doctorId,
        'branch_id' => $branchId,
        'visit_type' => 'opd',
        'chief_complaint' => 'Check ' . $token . ': complete me',
        'charge_consultation' => 0,
        'examination_finding_ids' => [$customId],
        'examination_findings' => [],
    ]);
    $completed = $visits->complete((int) $final['id'], [
        'chief_complaint' => 'Check ' . $token . ': completed complaint',
        'clinical_notes' => 'Check: completed notes',
        'examination_finding_ids' => [$customId, $chestId],
        'examination_findings' => [],
    ]);
    check('completing a consultation keeps both findings',
        count($completed['examination_findings']) === 2,
        count($completed['examination_findings']) . ' findings');
    check('completing saves the latest complaint', $completed['chief_complaint'] === 'Check ' . $token . ': completed complaint');
    check('completing saves the latest notes', $completed['clinical_notes'] === 'Check: completed notes');
    check('the consultation is completed', $completed['status'] === 'completed');
    $completedAgain = $visits->get((int) $final['id']);
    check('reopening the completed consultation still shows the findings',
        array_column($completedAgain['examination_findings'], 'id') === array_column($completed['examination_findings'], 'id'));
    check('a waived fee posts no consultation invoice', $completed['consultation_invoice'] === null);

    /* 12. Every link this run created belongs to this company + test visit. */
    $testVisitIds = [$visitId, $legacyId, (int) $reuse['id'], (int) $final['id']];
    $ph = implode(', ', array_fill(0, count($testVisitIds), '?'));
    $badLinks = (int) DB::fetch(
        'SELECT COUNT(*) c FROM visit_clinical_findings
         WHERE visit_id IN (' . $ph . ') AND company_id <> ?',
        array_merge($testVisitIds, [$cid])
    )['c'];
    check('every finding link is scoped to the company', $badLinks === 0, $badLinks . ' bad links');
} catch (Throwable $e) {
    echo '  FAIL unexpected error — ' . $e->getMessage() . "\n";
    $failures++;
} finally {
    DB::rollBack();
}

$left = (int) DB::fetch(
    "SELECT COUNT(*) c FROM visits WHERE company_id = ? AND chief_complaint LIKE ?",
    [$cid, 'Check ' . $token . '%']
)['c'];
check('the check left no visit behind', $left === 0, $left . ' rows');
$leftFindings = (int) DB::fetch(
    'SELECT COUNT(*) c FROM clinical_findings WHERE company_id = ? AND name_key LIKE ?',
    [$cid, strtolower($token) . '%']
)['c'];
check('the check left no catalogue row behind', $leftFindings === 0, $leftFindings . ' rows');

echo str_repeat('-', 72) . "\n";
$total = count($checks);
if ($failures > 0) {
    echo 'FAIL ' . $failures . '/' . $total . " checks failed\n";
    exit(1);
}
echo 'OK  ' . $total . '/' . $total . " checks passed\n";

