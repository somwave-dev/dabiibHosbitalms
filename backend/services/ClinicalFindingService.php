<?php

/**
 * Reusable clinical catalogues (examination findings today) and their
 * many-to-many selection on a visit.
 *
 * The doctor types a finding once; it is stored against the company and from
 * then on it is a searchable option for every consultation. The catalogue name
 * is normalised before it is compared or inserted, and the unique key on
 * (company_id, category, name_key) is the final guard — two stations adding the
 * same finding at the same moment end up sharing one row instead of creating
 * duplicates.
 *
 * A visit keeps the relationship (`visit_clinical_findings`), so reopening the
 * consultation paints exactly what was saved, and the free-text detail stays in
 * `visits.clinical_notes` untouched.
 */
class ClinicalFindingService
{
    /** Categories the shared control is allowed to write. */
    public const CATEGORIES = ['examination'];

    public const DEFAULT_EXAMINATION_FINDINGS = [
        'No acute distress',
        'Alert and oriented',
        'Stable on examination',
        'Febrile',
        'Pallor',
        'Jaundice',
        'Cyanosis',
        'Dehydration',
        'Lymphadenopathy',
        'Chest clear',
        'Crepitations',
        'Wheezing',
        'Murmur',
        'Tender abdomen',
        'Hepatomegaly',
        'Splenomegaly',
        'Pedal oedema',
        'Skin rash',
        'Wound / injury',
        'Normal examination',
        'Referred for laboratory tests',
        'Referred for imaging',
    ];

    /** Searchable options for one catalogue (seeded on first read). */
    public function list(array $q = []): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $category = $this->category($q['category'] ?? 'examination');
        $this->seedDefaults($cid, $category);

        $where = ['f.company_id = ?', 'f.category = ?', 'f.is_active = 1'];
        $params = [$cid, $category];
        $search = trim((string) ($q['q'] ?? $q['search'] ?? ''));
        if ($search !== '') {
            $where[] = 'f.name LIKE ?';
            $params[] = '%' . $search . '%';
        }
        $per = min(500, max(1, (int) ($q['per_page'] ?? 500)));
        $rows = DB::fetchAll(
            'SELECT f.id, f.name, f.category, f.is_active, f.created_at
             FROM clinical_findings f
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY f.name ASC LIMIT ' . $per,
            $params
        );
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['is_active'] = (int) $row['is_active'];
        }
        unset($row);
        return ['rows' => $rows, 'total' => count($rows), 'category' => $category];
    }

    /** Resolve a catalogue row for a name, creating it only when it is new. */
    public function resolve(int $companyId, string $name, string $category = 'examination'): array
    {
        $category = $this->category($category);
        $clean = $this->normalizeName($name);
        if ($clean === '') {
            throw new AppException('Enter the examination finding', 422, [
                'name' => 'Enter the examination finding',
            ]);
        }
        if (mb_strlen($clean, 'UTF-8') > 160) {
            throw new AppException('Examination findings are limited to 160 characters', 422, [
                'name' => 'Max 160 characters',
            ]);
        }
        if (!preg_match('/[\p{L}\p{N}]/u', $clean)) {
            throw new AppException('Enter a readable examination finding', 422, [
                'name' => 'Use letters or numbers',
            ]);
        }

        $key = $this->nameKey($clean);
        $row = DB::fetch(
            'SELECT id, name, is_active FROM clinical_findings
             WHERE company_id = ? AND category = ? AND name_key = ? LIMIT 1',
            [$companyId, $category, $key]
        );
        if ($row) {
            if ((int) $row['is_active'] === 0) {
                // A finding that was hidden earlier is wanted again; revive the
                // same row so old visits keep pointing at one catalogue entry.
                DB::update(
                    'clinical_findings',
                    ['is_active' => 1],
                    'id = ? AND company_id = ?',
                    [(int) $row['id'], $companyId]
                );
            }
            return ['id' => (int) $row['id'], 'name' => (string) $row['name'], 'existing' => true];
        }

        // Race-safe create-or-reuse. `LAST_INSERT_ID(id)` makes the duplicate
        // branch return the row the other station just created, and the unique
        // key does the arbitration inside MySQL rather than in PHP.
        $affected = DB::execute(
            'INSERT INTO clinical_findings (company_id, category, name, name_key, is_active, created_by)
             VALUES (?, ?, ?, ?, 1, ?)
             ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), is_active = 1',
            [$companyId, $category, $clean, $key, Context::userId()]
        );
        $id = (int) DB::pdo()->lastInsertId();
        if ($id <= 0) {
            $row = DB::fetch(
                'SELECT id, name FROM clinical_findings
                 WHERE company_id = ? AND category = ? AND name_key = ? LIMIT 1',
                [$companyId, $category, $key]
            );
            if (!$row) {
                throw new RuntimeException('Could not save the examination finding');
            }
            return ['id' => (int) $row['id'], 'name' => (string) $row['name'], 'existing' => true];
        }
        $saved = DB::fetch(
            'SELECT name FROM clinical_findings WHERE id = ? AND company_id = ? LIMIT 1',
            [$id, $companyId]
        );
        if ($affected === 1) {
            AuditService::log('CREATE', 'clinical_finding', $id, null, [
                'name' => $clean,
                'category' => $category,
            ]);
            return ['id' => $id, 'name' => (string) ($saved['name'] ?? $clean), 'existing' => false];
        }
        return ['id' => $id, 'name' => (string) ($saved['name'] ?? $clean), 'existing' => true];
    }

    /** Create-or-reuse from the API (never a duplicate, never a silent discard). */
    public function create(array $data): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $category = $this->category($data['category'] ?? 'examination');
        return DB::transaction(function () use ($cid, $category, $data) {
            return $this->resolve($cid, (string) ($data['name'] ?? ''), $category);
        });
    }

    /** The findings attached to one visit, in catalogue order. */
    public function forVisit(int $visitId): array
    {
        ClinicService::ensureSchema();
        $rows = DB::fetchAll(
            'SELECT f.id, f.name
             FROM visit_clinical_findings vcf
             JOIN clinical_findings f ON f.id = vcf.finding_id
             WHERE vcf.visit_id = ? AND vcf.company_id = ?
             ORDER BY f.name ASC',
            [$visitId, Context::companyId()]
        );
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
        }
        unset($row);
        return $rows;
    }

    /**
     * Replace a visit's selection with exactly what the form sent.
     *
     * `$ids` may be a JSON/CSV string or an array; `$names` carries custom
     * entries the browser could not persist yet (offline, failed request).
     * IDs are validated against this company + category before anything is
     * written, so a stale or foreign id is reported instead of silently
     * dropping the doctor's work. The diff keeps untouched links untouched.
     */
    public function syncVisit(int $visitId, $ids = [], $names = [], string $category = 'examination'): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $category = $this->category($category);
        if (!DB::fetch('SELECT id FROM visits WHERE id = ? AND company_id = ?', [$visitId, $cid])) {
            throw new AppException('Visit not found', 404);
        }

        $wanted = [];
        $idList = [];
        foreach ($this->parseList($ids) as $raw) {
            if (preg_match('/^\d+$/', $raw) && (int) $raw > 0) {
                $idList[(int) $raw] = true;
            }
        }
        if ($idList) {
            $keys = array_keys($idList);
            $ph = implode(', ', array_fill(0, count($keys), '?'));
            $found = DB::fetchAll(
                'SELECT id FROM clinical_findings
                 WHERE company_id = ? AND category = ? AND id IN (' . $ph . ')',
                array_merge([$cid, $category], $keys)
            );
            if (count($found) !== count($keys)) {
                throw new AppException(
                    'One of the selected examination findings is no longer available — reload the consultation and pick it again.',
                    422,
                    ['examination_findings' => 'Selection out of date']
                );
            }
            foreach ($found as $row) {
                $wanted[(int) $row['id']] = true;
            }
        }

        $seenNames = [];
        foreach ($this->parseList($names) as $name) {
            $key = $this->nameKey($name);
            if ($key === '' || isset($seenNames[$key])) {
                continue;
            }
            $seenNames[$key] = true;
            $row = $this->resolve($cid, $name, $category);
            $wanted[(int) $row['id']] = true;
        }

        $current = DB::fetchAll(
            'SELECT finding_id FROM visit_clinical_findings WHERE visit_id = ? AND company_id = ?',
            [$visitId, $cid]
        );
        $have = array_map(static fn ($r) => (int) $r['finding_id'], $current);
        $remove = array_values(array_diff($have, array_keys($wanted)));
        $add = array_values(array_diff(array_keys($wanted), $have));

        if ($remove) {
            $ph = implode(', ', array_fill(0, count($remove), '?'));
            DB::execute(
                'DELETE FROM visit_clinical_findings
                 WHERE visit_id = ? AND company_id = ? AND finding_id IN (' . $ph . ')',
                array_merge([$visitId, $cid], $remove)
            );
        }
        foreach ($add as $findingId) {
            // The unique key makes a concurrent double-submit harmless.
            DB::execute(
                'INSERT IGNORE INTO visit_clinical_findings (company_id, visit_id, finding_id, recorded_by)
                 VALUES (?, ?, ?, ?)',
                [$cid, $visitId, $findingId, Context::userId()]
            );
        }
        if ($remove || $add) {
            AuditService::log('UPDATE', 'visit_clinical_findings', $visitId, null, [
                'added' => $add,
                'removed' => $remove,
            ]);
        }
        return $this->forVisit($visitId);
    }

    /** Trim, collapse whitespace, drop control characters. */
    public function normalizeName(string $name): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $name) ?? $name;
        $name = preg_replace('/\s+/u', ' ', $name) ?? $name;
        return trim($name);
    }

    /** Comparison key: normalised + case-folded (never wider than the column). */
    public function nameKey(string $name): string
    {
        return mb_substr(mb_strtolower($this->normalizeName($name), 'UTF-8'), 0, 160, 'UTF-8');
    }

    /** Seed the starter list the first time a company opens a catalogue. */
    private function seedDefaults(int $companyId, string $category): void
    {
        if ($category !== 'examination') {
            return;
        }
        $exists = DB::fetch(
            'SELECT id FROM clinical_findings WHERE company_id = ? AND category = ? LIMIT 1',
            [$companyId, $category]
        );
        if ($exists) {
            return;
        }
        foreach (self::DEFAULT_EXAMINATION_FINDINGS as $name) {
            DB::execute(
                'INSERT IGNORE INTO clinical_findings (company_id, category, name, name_key, is_active)
                 VALUES (?, ?, ?, ?, 1)',
                [$companyId, $category, $name, $this->nameKey($name)]
            );
        }
    }

    private function category($value): string
    {
        $category = strtolower(trim((string) $value));
        if ($category === '') {
            $category = 'examination';
        }
        if (!in_array($category, self::CATEGORIES, true)) {
            throw new AppException('Unknown clinical catalogue', 422, ['category' => 'Unknown catalogue']);
        }
        return $category;
    }

    /** Accept an array, a JSON array string, or a comma/newline separated string. */
    private function parseList($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }
        if (is_string($value)) {
            $trimmed = trim($value);
            if (str_starts_with($trimmed, '[')) {
                $decoded = json_decode($trimmed, true);
                if (is_array($decoded)) {
                    $value = $decoded;
                } else {
                    // A malformed JSON array is a broken client, not "no
                    // selection": refuse it instead of dropping the doctor's work.
                    throw new AppException('Invalid examination findings payload', 422, [
                        'examination_findings' => 'Invalid selection',
                    ]);
                }
            }
        }
        if (!is_array($value)) {
            $value = preg_split('/[,\r\n]+/', (string) $value) ?: [];
        }
        $out = [];
        foreach ($value as $item) {
            if (is_array($item) || is_object($item)) {
                continue;
            }
            $item = trim((string) $item);
            if ($item !== '') {
                $out[] = $item;
            }
            if (count($out) >= 200) {
                break;
            }
        }
        return array_values(array_unique($out));
    }
}
