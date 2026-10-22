<?php

/**
 * Document reference on invoices, orders, receipts, quotations, returns and payments.
 *
 * Rules
 *  - Always trimmed and capped to the column length (80).
 *  - Required or optional depending on the company flags
 *    (companies.doc_reference_enabled / companies.doc_reference_required).
 *  - Unique per company + document table:
 *      1) application check   -> DocReference::assertUnique()
 *      2) database guarantee  -> UNIQUE KEY uq_ref_<table> (company_id, <col>)
 *         (when existing legacy data allows it, otherwise a BEFORE
 *          INSERT/UPDATE trigger guard is installed for that table)
 *  - Legacy rows are never rewritten. Documents without a reference keep
 *    working; the "required" rule only applies to saves from now on.
 */
class DocReference
{
    private static bool $schemaDone = false;

    /** @var array<string, string> table => guard state */
    private static array $indexState = [];

    /** @var array<string, string|null> table => column (null when absent) */
    private static array $columnCache = [];

    /** @var array<string, string> table => reference column */
    private const TABLES = [
        'purchase_orders' => 'supplier_reference',
        'goods_receipts' => 'doc_reference',
        'purchase_invoices' => 'doc_reference',
        'purchase_returns' => 'doc_reference',
        'sales_invoices' => 'doc_reference',
        'quotations' => 'doc_reference',
        'sales_orders' => 'doc_reference',
        'sales_returns' => 'doc_reference',
        'payments' => 'doc_reference',
        'other_receipts' => 'doc_reference',
    ];

    private const LENGTH = 80;

    /** @return array<string, string> table => reference column */
    public static function tables(): array
    {
        return self::TABLES;
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaDone) {
            return;
        }
        self::$schemaDone = true;

        foreach (self::TABLES as $table => $column) {
            if (!DB::fetch("SHOW TABLES LIKE '{$table}'")) {
                continue;
            }
            if (!DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '{$column}'")) {
                $after = $column === 'supplier_reference' ? ' AFTER po_no' : '';
                DB::execute("ALTER TABLE `{$table}` ADD COLUMN `{$column}` VARCHAR(" . self::LENGTH . ") NULL{$after}");
            }
        }

        if (!DB::fetch("SHOW COLUMNS FROM companies LIKE 'doc_reference_enabled'")) {
            DB::execute('ALTER TABLE companies ADD COLUMN doc_reference_enabled TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active');
        }
        if (!DB::fetch("SHOW COLUMNS FROM companies LIKE 'doc_reference_required'")) {
            DB::execute('ALTER TABLE companies ADD COLUMN doc_reference_required TINYINT(1) NOT NULL DEFAULT 0 AFTER doc_reference_enabled');
        }

        self::ensureUniqueIndexes();
    }

    /** Reference column for a table, or null when the table has none. */
    public static function column(string $table): ?string
    {
        // Deliberately does NOT call ensureSchema(): list/search requests only
        // need to know if the column exists (1 cached check per request).
        if (array_key_exists($table, self::$columnCache)) {
            return self::$columnCache[$table];
        }
        $col = self::TABLES[$table] ?? null;
        if ($col === null || !DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '{$col}'")) {
            $col = null;
        }
        self::$columnCache[$table] = $col;
        return $col;
    }

    public static function uniqueIndexName(string $table): string
    {
        return 'uq_ref_' . $table;
    }

    public static function enabled(?int $companyId = null): bool
    {
        self::ensureSchema();
        $cid = $companyId ?: Context::companyId();
        $row = DB::fetch('SELECT doc_reference_enabled FROM companies WHERE id = ?', [$cid]);
        return !$row || (int) ($row['doc_reference_enabled'] ?? 1) === 1;
    }

    public static function required(?int $companyId = null): bool
    {
        self::ensureSchema();
        if (!self::enabled($companyId)) {
            return false;
        }
        $cid = $companyId ?: Context::companyId();
        $row = DB::fetch('SELECT doc_reference_required FROM companies WHERE id = ?', [$cid]);
        return $row && (int) ($row['doc_reference_required'] ?? 0) === 1;
    }

    /** Trim + cap. Returns null for "no reference". */
    public static function norm($value): ?string
    {
        $s = trim((string) ($value ?? ''));
        return $s !== '' ? mb_substr($s, 0, self::LENGTH) : null;
    }

    /** System generated documents (POS, receiving, conversions) skip the "required" rule. */
    public static function isInternal(array $data): bool
    {
        return !empty($data['_internal']);
    }

    public static function assertIfRequired($value, string $label = 'Reference', bool $exempt = false): void
    {
        if ($exempt || !self::required()) {
            return;
        }
        if (self::norm($value) === null) {
            throw new AppException($label . ' is required', 422);
        }
    }

    /**
     * Full check before a document save: normalise + required + unique.
     * Returns the normalised reference (or null).
     */
    public static function assertValue(string $table, $value, ?int $ignoreId = null, string $label = 'Reference', bool $exempt = false): ?string
    {
        $ref = self::norm($value);
        if ($exempt) {
            return $ref;
        }
        self::assertIfRequired($ref, $label);
        self::assertUnique($table, $ref, $ignoreId, $label);
        return $ref;
    }

    /** Refuse a reference that another document of the same type already uses. */
    public static function assertUnique(string $table, $value, ?int $ignoreId = null, string $label = 'Reference'): void
    {
        $ref = self::norm($value);
        if ($ref === null) {
            return;
        }
        $col = self::column($table);
        if ($col === null) {
            return;
        }
        $sql = 'SELECT id FROM `' . $table . '` WHERE company_id = ? AND `' . $col . '` = ?';
        $params = [Context::companyId(), $ref];
        if ($ignoreId && $ignoreId > 0) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreId;
        }
        $sql .= ' LIMIT 1';
        if (DB::pdo()->inTransaction()) {
            // Row/gap lock inside the transaction so two users saving at the same
            // moment cannot both pass this check before the inserts land.
            $sql .= ' FOR UPDATE';
        }
        if (DB::fetch($sql, $params)) {
            throw new AppException($label . ' ' . $ref . ' already exists. Please enter a unique reference.', 422);
        }
    }

    /**
     * Make uniqueness a database guarantee.
     *  1) UNIQUE KEY (company_id, ref) when the stored data allows it.
     *  2) otherwise a BEFORE INSERT/UPDATE trigger guard for that table
     *     (tables whose legacy rows already contain duplicates).
     * Legacy rows are never rewritten or deleted.
     *
     * @return array<string, string> table => state
     */
    public static function ensureUniqueIndexes(): array
    {
        foreach (self::TABLES as $table => $column) {
            if (isset(self::$indexState[$table])) {
                continue;
            }
            self::$indexState[$table] = self::installGuard($table, $column);
        }
        return self::$indexState;
    }

    /** @return array<string, string> table => guard state */
    public static function indexState(): array
    {
        return self::$indexState;
    }

    /** Duplicate reference values already stored (legacy rows). */
    public static function conflicts(?string $table = null): array
    {
        self::ensureSchema();
        $tables = $table !== null
            ? [$table => self::TABLES[$table] ?? null]
            : self::TABLES;
        $out = [];
        foreach ($tables as $t => $col) {
            if ($col === null || !DB::fetch("SHOW COLUMNS FROM `{$t}` LIKE '{$col}'")) {
                continue;
            }
            $rows = DB::fetchAll(
                "SELECT company_id, `{$col}` AS ref, COUNT(*) AS n, GROUP_CONCAT(id ORDER BY id) AS ids
                 FROM `{$t}`
                 WHERE `{$col}` IS NOT NULL AND `{$col}` <> ''
                 GROUP BY company_id, `{$col}` HAVING COUNT(*) > 1"
            );
            if ($rows) {
                $out[$t] = $rows;
            }
        }
        return $out;
    }

    /** Friendly 422 for a database level duplicate reference error. */
    public static function translate(Throwable $e): ?AppException
    {
        $msg = $e->getMessage();
        if (stripos($msg, 'DUPLICATE_DOC_REFERENCE') !== false || preg_match('/uq_ref_[a-z_]+/', $msg)) {
            return new AppException('This reference already exists. Please enter a unique reference.', 422);
        }
        return null;
    }

    /** Payload keys: doc_reference and/or supplier_reference (PO). */
    public static function fromPayload(array $data): ?string
    {
        if (array_key_exists('doc_reference', $data)) {
            return self::norm($data['doc_reference']);
        }
        if (array_key_exists('supplier_reference', $data)) {
            return self::norm($data['supplier_reference']);
        }
        return null;
    }

    // ------------------------------------------------------------- internals

    private static function installGuard(string $table, string $column): string
    {
        if (!DB::fetch("SHOW TABLES LIKE '{$table}'")) {
            return 'skip:no-table';
        }
        if (!DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '{$column}'")) {
            return 'skip:no-column';
        }
        $name = self::uniqueIndexName($table);
        $hasIndex = DB::fetch(
            'SELECT INDEX_NAME FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
            [$table, $name]
        );
        if ($hasIndex) {
            return 'index';
        }
        if (!self::hasDuplicates($table, $column)) {
            try {
                DB::execute('ALTER TABLE `' . $table . '` ADD UNIQUE KEY `' . $name . '` (company_id, `' . $column . '`)');
                return 'index-created';
            } catch (Throwable $e) {
                // fall through to the trigger guard
            }
        }
        return self::installTriggerGuard($table, $column);
    }

    private static function hasDuplicates(string $table, string $column): bool
    {
        try {
            $row = DB::fetch(
                "SELECT COUNT(*) AS n FROM (
                    SELECT company_id, `{$column}`
                    FROM `{$table}`
                    WHERE `{$column}` IS NOT NULL AND `{$column}` <> ''
                    GROUP BY company_id, `{$column}` HAVING COUNT(*) > 1
                 ) d"
            );
            return (int) ($row['n'] ?? 0) > 0;
        } catch (Throwable $e) {
            return true;
        }
    }

    /**
     * Database guard for tables whose legacy rows already contain duplicates
     * (so a UNIQUE index cannot be built). A duplicate INSERT/UPDATE raises
     * SQLSTATE 45000 which DB turns into a friendly 422.
     */
    private static function installTriggerGuard(string $table, string $column): string
    {
        $ins = 'trg_ref_uq_' . $table . '_ins';
        $upd = 'trg_ref_uq_' . $table . '_upd';
        $exists = static function (string $trigger): bool {
            return (bool) DB::fetch(
                'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS
                 WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = ? LIMIT 1',
                [$trigger]
            );
        };
        $body = static function (string $selfCheck) use ($table, $column): string {
            return 'BEGIN
                    IF NEW.`' . $column . '` IS NOT NULL AND TRIM(NEW.`' . $column . '`) <> \'\' THEN
                        IF EXISTS (
                            SELECT 1 FROM `' . $table . '`
                            WHERE company_id = NEW.company_id
                              AND `' . $column . '` = TRIM(NEW.`' . $column . '`)
                              ' . $selfCheck . '
                            LIMIT 1
                        ) THEN
                            SIGNAL SQLSTATE \'45000\' SET MESSAGE_TEXT = \'DUPLICATE_DOC_REFERENCE\';
                        END IF;
                    END IF;
                END';
        };
        try {
            if (!$exists($ins)) {
                DB::pdo()->exec(
                    'CREATE TRIGGER `' . $ins . '` BEFORE INSERT ON `' . $table . '` FOR EACH ROW '
                    . $body('')
                );
            }
            if (!$exists($upd)) {
                DB::pdo()->exec(
                    'CREATE TRIGGER `' . $upd . '` BEFORE UPDATE ON `' . $table . '` FOR EACH ROW '
                    . $body('AND id <> NEW.id')
                );
            }
            return 'trigger';
        } catch (Throwable $e) {
            return 'app-only';
        }
    }
}
