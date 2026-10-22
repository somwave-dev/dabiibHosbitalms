<?php

/**
 * Staff specializations — one DB driven list for every staff form.
 *
 * "Specialization" is what a member of staff actually practises: General
 * Medicine or Paediatrics for a doctor, Laboratory, Pharmacy or Nursing for the
 * rest of the team. It used to be a free text box on the doctor form, which is
 * why one specialty could be typed a dozen ways. It now lives in its own
 * company scoped table, is picked from a `<select>` and can be extended from
 * the very form that needs it.
 *
 * Whether someone is a doctor, a cashier or a storekeeper is NOT decided here —
 * that is only ever decided by the role and privileges on their login.
 */
class SpecializationService
{
    /**
     * Seeded once, when the table is first created. After that the list belongs
     * to the company: renaming, deactivating or adding values is normal CRUD.
     */
    public const DEFAULTS = [
        'General Medicine', 'Paediatrics', 'Internal Medicine', 'Surgery', 'Orthopaedics',
        'Obstetrics & Gynaecology', 'Cardiology', 'Dermatology', 'Ophthalmology',
        'Ear, Nose & Throat', 'Dentistry', 'Radiology', 'Anaesthesiology', 'Emergency Medicine',
        'Laboratory', 'Pharmacy', 'Nursing', 'Midwifery', 'Physiotherapy', 'Nutrition',
        'Public Health', 'Administration', 'Finance & Accounting', 'Sales & Store',
    ];

    /** Idempotent: creates the lookup, links it to employees and doctors, seeds once. */
    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;

        try {
            $fresh = !DB::fetch("SHOW TABLES LIKE 'specializations'");
            DB::execute("CREATE TABLE IF NOT EXISTS specializations (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                company_id BIGINT UNSIGNED NOT NULL,
                code VARCHAR(40) DEFAULT NULL,
                name VARCHAR(120) NOT NULL,
                description VARCHAR(255) DEFAULT NULL,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_specializations_company_name (company_id, name),
                KEY idx_specializations_active (is_active),
                CONSTRAINT fk_specializations_company FOREIGN KEY (company_id) REFERENCES companies (id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            self::ensureColumn('employees', 'specialization_id', 'BIGINT UNSIGNED DEFAULT NULL', 'position_id');
            self::ensureIndex('employees', 'idx_employees_specialization', '`specialization_id`');
            self::ensureDoctorColumn();
            if ($fresh) {
                self::seedDefaults();
            }
            self::importFromExisting();
            self::linkExisting();
        } catch (Throwable $e) {
            // A missing lookup must never take the staff page down.
            Logger::error('Specialization schema failed', ['error' => $e->getMessage()]);
        }
    }

    /** The clinical profile of a doctor keeps the same value, so it gets the column too. */
    private static function ensureDoctorColumn(): void
    {
        if (!DB::fetch("SHOW TABLES LIKE 'doctors'")) {
            ClinicService::ensureSchema();
            if (!DB::fetch("SHOW TABLES LIKE 'doctors'")) {
                return;
            }
        }
        self::ensureColumn('doctors', 'specialization_id', 'BIGINT UNSIGNED DEFAULT NULL', 'specialization');
        self::ensureIndex('doctors', 'idx_doctors_specialization', '`specialization_id`');
    }

    private static function seedDefaults(): void
    {
        foreach (DB::fetchAll('SELECT id FROM companies') as $company) {
            foreach (self::DEFAULTS as $name) {
                DB::insert('specializations', [
                    'company_id' => (int) $company['id'],
                    'name' => $name,
                    'is_active' => 1,
                ]);
            }
        }
    }

    /**
     * Adopt every specialty typed before this list existed (the doctor form used
     * a free text box), so no practice loses its own wording on upgrade. Safe to
     * repeat: an existing name is never duplicated.
     */
    private static function importFromExisting(): void
    {
        $rows = DB::fetchAll(
            "SELECT DISTINCT company_id, TRIM(specialization) AS name
             FROM doctors
             WHERE specialization IS NOT NULL AND TRIM(specialization) <> ''"
        );
        foreach ($rows as $row) {
            $name = trim((string) $row['name']);
            if ($name === '') {
                continue;
            }
            $exists = DB::fetch(
                'SELECT id FROM specializations WHERE company_id = ? AND LOWER(name) = ?',
                [(int) $row['company_id'], strtolower($name)]
            );
            if (!$exists) {
                DB::insert('specializations', [
                    'company_id' => (int) $row['company_id'],
                    'name' => $name,
                    'is_active' => 1,
                ]);
            }
        }
    }

    /** Point rows that already carry the text value at the matching lookup row. */
    private static function linkExisting(): void
    {
        DB::execute(
            "UPDATE doctors d
             JOIN specializations s ON s.company_id = d.company_id AND LOWER(s.name) = LOWER(TRIM(d.specialization))
             SET d.specialization_id = s.id
             WHERE d.specialization_id IS NULL
               AND d.specialization IS NOT NULL AND TRIM(d.specialization) <> ''"
        );
        DB::execute(
            'UPDATE employees e
             JOIN doctors d ON d.employee_id = e.id
             JOIN specializations s ON s.company_id = e.company_id AND s.id = d.specialization_id
             SET e.specialization_id = s.id
             WHERE e.specialization_id IS NULL'
        );
    }

    /**
     * Attach the readable name to a list of rows, exactly like branch names are
     * attached to documents. The key is deliberately `specialization_name`, so a
     * table that already has a `specialization` text column is never clobbered.
     */
    public static function attach(array &$rows, string $column = 'specialization_id', string $key = 'specialization_name'): void
    {
        if (!$rows) {
            return;
        }
        $ids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, $column)))));
        $map = [];
        if ($ids) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            foreach (DB::fetchAll('SELECT id, name FROM specializations WHERE id IN (' . $in . ')', $ids) as $row) {
                $map[(int) $row['id']] = (string) $row['name'];
            }
        }
        foreach ($rows as &$row) {
            $id = (int) ($row[$column] ?? 0);
            $row[$key] = $map[$id] ?? null;
        }
        unset($row);
    }

    /** The name behind an id, or null when the row is gone. */
    public static function nameFor($id): ?string
    {
        $id = (int) $id;
        if ($id <= 0) {
            return null;
        }
        self::ensureSchema();
        $row = DB::fetch('SELECT name FROM specializations WHERE id = ?', [$id]);
        return $row ? (string) $row['name'] : null;
    }

    /** Idempotent ADD COLUMN — safe on every request and on existing data. */
    private static function ensureColumn(string $table, string $column, string $definition, ?string $after = null): void
    {
        try {
            if (!DB::fetch("SHOW TABLES LIKE '{$table}'")) {
                return;
            }
            if (DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '{$column}'")) {
                return;
            }
            $sql = "ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}";
            if ($after !== null) {
                $sql .= " AFTER `{$after}`";
            }
            DB::execute($sql);
        } catch (Throwable $e) {
            Logger::error('Specialization column add failed', ['table' => $table, 'column' => $column, 'error' => $e->getMessage()]);
        }
    }

    private static function ensureIndex(string $table, string $index, string $columns): void
    {
        try {
            $exists = DB::fetch(
                'SELECT INDEX_NAME FROM information_schema.STATISTICS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
                [$table, $index]
            );
            if ($exists) {
                return;
            }
            DB::execute("ALTER TABLE `{$table}` ADD INDEX `{$index}` ({$columns})");
        } catch (Throwable $e) {
            Logger::error('Specialization index add failed', ['table' => $table, 'index' => $index, 'error' => $e->getMessage()]);
        }
    }
}
