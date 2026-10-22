<?php

/**
 * Laboratory picklists that are not tests themselves: specimen types and the
 * units a result is reported in.
 *
 * `lab_tests.specimen` / `lab_tests.unit` stay plain text columns — historical
 * tests and imports keep exactly the value they were saved with. This service
 * only maintains the reusable option list the registration form offers:
 *
 *   • every value already present on a company's `lab_tests` is added to the
 *     catalogue (so an old spelling such as "Whole blood" remains selectable),
 *   • the common starters are added once when the list is first opened,
 *   • names are normalised and compared through `name_key`, and the unique key
 *     on (company_id, option_kind, name_key) collapses two stations adding the
 *     same option at the same moment into one row.
 *
 * No lab test is ever rewritten by this service.
 */
class LabCatalogService
{
    /** The two picklists the test form owns. */
    public const KINDS = ['specimen', 'unit'];

    public const DEFAULT_SPECIMENS = [
        'Whole Blood',
        'Serum',
        'Plasma',
        'Urine',
        'Stool',
        'Swab',
        'Sputum',
        'CSF',
        'Tissue',
        'Other',
    ];

    /**
     * The same starter list the result form has always offered, plus the units
     * that appear on the seeded laboratory tests (e.g. x10^9/L).
     */
    public const DEFAULT_UNITS = [
        'mg/dL',
        'mmol/L',
        'µmol/L',
        'g/dL',
        'g/L',
        'mg/L',
        'ng/mL',
        'pg/mL',
        'IU/L',
        'U/L',
        'mEq/L',
        'x10^9/L',
        '10^3/µL',
        '10^6/µL',
        'cells/µL',
        '%',
        'sec',
    ];

    /** Human labels used in validation messages. */
    private const LABELS = [
        'specimen' => 'specimen',
        'unit' => 'test unit',
    ];

    /** One seeding pass per company + kind in this request. */
    private static array $seeded = [];

    /**
     * Searchable options for one list. The starter values and the values that
     * already exist on this company's tests are seeded on first read.
     *
     * @return array{rows: array<int, array>, total: int, kind: string}
     */
    public function list(string $kind, array $q = []): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $kind = $this->kind($kind);
        $this->seedDefaults($cid, $kind);

        $where = ['company_id = ?', 'option_kind = ?', 'is_active = 1'];
        $params = [$cid, $kind];
        $search = trim((string) ($q['q'] ?? $q['search'] ?? ''));
        if ($search !== '') {
            $where[] = 'name LIKE ?';
            $params[] = '%' . $search . '%';
        }
        $limit = min(500, max(1, (int) ($q['per_page'] ?? 500)));
        $rows = DB::fetchAll(
            'SELECT id, name, option_kind, sort_order
             FROM lab_catalog_options
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY sort_order ASC, name ASC
             LIMIT ' . $limit,
            $params
        );
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['option_kind'] = (string) $row['option_kind'];
            $row['sort_order'] = (int) $row['sort_order'];
        }
        unset($row);

        return ['rows' => $rows, 'total' => count($rows), 'kind' => $kind];
    }

    /** Create-or-reuse from the API (never a duplicate, never a silent discard). */
    public function create(string $kind, array $data): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $kind = $this->kind($kind);
        return DB::transaction(function () use ($cid, $kind, $data) {
            return $this->resolve($cid, $kind, (string) ($data['name'] ?? ''));
        });
    }

    /**
     * Resolve one option for a name, creating it only when it is new.
     *
     * `existing` tells the caller whether the row was already there; the API
     * uses it for the 200/201 distinction and the form selects the row either
     * way, so a double submit is harmless.
     */
    public function resolve(int $companyId, string $kind, string $name): array
    {
        $kind = $this->kind($kind);
        $label = self::LABELS[$kind];
        $clean = $this->normalizeName($name);
        if ($clean === '') {
            throw new AppException('Enter the ' . $label . ' name', 422, [
                'name' => 'Enter the ' . $label . ' name',
            ]);
        }
        $max = $this->maxLength($kind);
        if (mb_strlen($clean, 'UTF-8') > $max) {
            throw new AppException(
                ucfirst($label) . ' names are limited to ' . $max . ' characters',
                422,
                ['name' => 'Max ' . $max . ' characters']
            );
        }
        if (!preg_match('/[\p{L}\p{N}]/u', $clean)) {
            throw new AppException('Enter a readable ' . $label . ' name', 422, [
                'name' => 'Use letters or numbers',
            ]);
        }

        $key = $this->nameKey($clean);
        $row = DB::fetch(
            'SELECT id, name, is_active FROM lab_catalog_options
             WHERE company_id = ? AND option_kind = ? AND name_key = ? LIMIT 1',
            [$companyId, $kind, $key]
        );
        if ($row) {
            if ((int) $row['is_active'] === 0) {
                // An option hidden earlier is wanted again; revive the same row
                // so every historical test keeps pointing at one catalogue entry.
                DB::update(
                    'lab_catalog_options',
                    ['is_active' => 1],
                    'id = ? AND company_id = ?',
                    [(int) $row['id'], $companyId]
                );
            }
            return [
                'id' => (int) $row['id'],
                'name' => (string) $row['name'],
                'option_kind' => $kind,
                'existing' => true,
            ];
        }

        // Race-safe create-or-reuse: LAST_INSERT_ID(id) hands back the row the
        // other station just created, and the unique key arbitrates in MySQL.
        $affected = DB::execute(
            'INSERT INTO lab_catalog_options
                (company_id, option_kind, name, name_key, sort_order, is_active, created_by)
             VALUES (?, ?, ?, ?, 1000, 1, ?)
             ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), is_active = 1',
            [$companyId, $kind, $clean, $key, Context::userId()]
        );
        $id = (int) DB::pdo()->lastInsertId();
        if ($id <= 0) {
            $row = DB::fetch(
                'SELECT id, name FROM lab_catalog_options
                 WHERE company_id = ? AND option_kind = ? AND name_key = ? LIMIT 1',
                [$companyId, $kind, $key]
            );
            if (!$row) {
                throw new RuntimeException('Could not save the ' . $label);
            }
            return [
                'id' => (int) $row['id'],
                'name' => (string) $row['name'],
                'option_kind' => $kind,
                'existing' => true,
            ];
        }
        $saved = DB::fetch(
            'SELECT name FROM lab_catalog_options WHERE id = ? AND company_id = ? LIMIT 1',
            [$id, $companyId]
        );
        if ($affected === 1) {
            AuditService::log('CREATE', 'lab_catalog_option', $id, null, [
                'kind' => $kind,
                'name' => $clean,
            ]);
            return [
                'id' => $id,
                'name' => (string) ($saved['name'] ?? $clean),
                'option_kind' => $kind,
                'existing' => false,
            ];
        }
        return [
            'id' => $id,
            'name' => (string) ($saved['name'] ?? $clean),
            'option_kind' => $kind,
            'existing' => true,
        ];
    }


    /** Trim, collapse whitespace and drop control characters. */
    public function normalizeName(string $name): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $name) ?? $name;
        $name = preg_replace('/\s+/u', ' ', $name) ?? $name;
        return trim($name);
    }

    /** Comparison key: normalised + case-folded (never wider than the column). */
    public function nameKey(string $name): string
    {
        return mb_substr(mb_strtolower($this->normalizeName($name), 'UTF-8'), 0, 80, 'UTF-8');
    }

    private function maxLength(string $kind): int
    {
        return $kind === 'unit' ? 40 : 80;
    }

    private function kind($value): string
    {
        $kind = strtolower(trim((string) $value));
        if (!in_array($kind, self::KINDS, true)) {
            throw new AppException('Unknown laboratory list', 422, ['kind' => 'Unknown laboratory list']);
        }
        return $kind;
    }

    /**
     * Add the company's existing specimen/unit values, then the starter list.
     *
     * Existing values go first so the spelling a laboratory already uses wins
     * (e.g. "Whole blood" is not replaced by "Whole Blood"). The starter insert
     * only lowers the sort order when the key is the same; it never renames.
     */
    private function seedDefaults(int $companyId, string $kind): void
    {
        $cacheKey = $companyId . ':' . $kind;
        if (isset(self::$seeded[$cacheKey])) {
            return;
        }
        self::$seeded[$cacheKey] = true;

        $column = $kind === 'specimen' ? 'specimen' : 'unit';
        DB::execute(
            'INSERT INTO lab_catalog_options
                (company_id, option_kind, name, name_key, sort_order, is_active)
             SELECT ?, ?, MIN(TRIM(' . $column . ')), LOWER(MIN(TRIM(' . $column . '))), 100, 1
             FROM lab_tests
             WHERE company_id = ? AND ' . $column . ' IS NOT NULL AND TRIM(' . $column . ") <> ''
             GROUP BY LOWER(TRIM(" . $column . '))
             ON DUPLICATE KEY UPDATE sort_order = LEAST(sort_order, 100)',
            [$companyId, $kind, $companyId]
        );

        $defaults = $kind === 'specimen' ? self::DEFAULT_SPECIMENS : self::DEFAULT_UNITS;
        $placeholders = [];
        $params = [];
        foreach ($defaults as $index => $name) {
            $placeholders[] = '(?, ?, ?, ?, ?, 1)';
            array_push($params, $companyId, $kind, $name, $this->nameKey($name), $index);
        }
        if ($placeholders) {
            DB::execute(
                'INSERT INTO lab_catalog_options
                    (company_id, option_kind, name, name_key, sort_order, is_active)
                 VALUES ' . implode(', ', $placeholders) . '
                 ON DUPLICATE KEY UPDATE sort_order = LEAST(sort_order, VALUES(sort_order))',
                $params
            );
        }
    }
}

