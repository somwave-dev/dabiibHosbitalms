<?php

/**
 * Dangerous data wipe — super-admin only. Never drops schema; truncates business tables only.
 */
class DatabaseMaintenanceService
{
    /** @var array<string, array{rows: ?int}>|null */
    private static ?array $schemaTableMeta = null;

    /** @var array<string, true>|null */
    private static ?array $allowedTableCache = null;

    /** Role codes allowed to see/use database wipe (not normal staff). */
    private const WIPE_ROLES = ['super_admin', 'developer', 'administrator', 'admin'];

    private const PROTECTED = [
        'users', 'user_roles', 'user_branches', 'user_locations', 'user_privileges', 'user_permissions',
        'roles', 'role_permissions', 'permissions', 'permission_groups',
        'companies', 'branches', 'locations', 'currencies', 'companies_branding',
        'schema_migrations', 'migrations',
        // Master data — never truncated (matches look90_wipe_business_data.sql “KEPT” list).
        'settings', 'document_sequences',
        'accounts', 'money_accounts',
        'units', 'unit_conversions',
        'categories', 'brands', 'taxes', 'payment_methods', 'payment_terms',
        'departments', 'positions', 'specializations',
        'sizes', 'colors', 'product_variant_options',
        'lab_test_categories', 'lab_tests', 'lab_catalog_options',
    ];

    /** @var array<string, list<string>> */
    private const GROUPS = [
        'all_business' => [
            'pharmacy_dispensing_items', 'pharmacy_dispensings', 'prescription_items', 'prescriptions',
            'lab_order_items', 'lab_orders', 'diagnoses', 'visit_vitals', 'visits', 'appointments', 'doctors',
            'patient_medical_history', 'patient_allergies', 'patients',
            'audit_logs', 'notifications', 'other_receipts', 'journal_lines', 'journal_entries', 'payments', 'payment_allocations',
            'expenses', 'money_account_txns', 'money_account_transfers', 'cash_sessions', 'cash_session_counts',
            'inventory_transactions', 'stock_balances', 'stock_reservations', 'stock_transfers', 'stock_transfer_items',
            'stock_adjustments', 'stock_adjustment_items', 'stock_counts', 'stock_count_items', 'batches', 'serial_numbers',
            'purchase_requests', 'purchase_request_items', 'purchase_orders', 'purchase_order_items',
            'goods_receipts', 'goods_receipt_items', 'purchase_invoices', 'purchase_invoice_items',
            'purchase_returns', 'purchase_return_items', 'quotations', 'quotation_items',
            'sales_orders', 'sales_order_items', 'deliveries', 'delivery_items',
            'sales_invoices', 'sales_invoice_items', 'sales_returns', 'sales_return_items',
            'product_images', 'product_variants', 'product_units', 'product_suppliers', 'product_bundle_items', 'products',
            'login_attempts', 'password_resets',
            'customers', 'suppliers',
            'realtime_events', 'user_presence',
        ],
        'products_stock' => [
            'product_images', 'product_variants', 'product_units', 'product_suppliers', 'product_bundle_items', 'products',
            'inventory_transactions', 'stock_balances', 'stock_reservations', 'batches', 'serial_numbers',
        ],
        'sales' => [
            'quotations', 'quotation_items', 'sales_orders', 'sales_order_items', 'deliveries', 'delivery_items',
            'sales_invoices', 'sales_invoice_items', 'sales_returns', 'sales_return_items',
            'pharmacy_dispensing_items', 'pharmacy_dispensings',
        ],
        'purchases' => [
            'purchase_requests', 'purchase_request_items', 'purchase_orders', 'purchase_order_items',
            'goods_receipts', 'goods_receipt_items', 'purchase_invoices', 'purchase_invoice_items',
            'purchase_returns', 'purchase_return_items',
        ],
        'inventory' => [
            'inventory_transactions', 'stock_balances', 'stock_reservations', 'stock_transfers', 'stock_transfer_items',
            'stock_adjustments', 'stock_adjustment_items', 'stock_counts', 'stock_count_items', 'batches', 'serial_numbers',
        ],
        'accounting' => [
            'other_receipts', 'journal_lines', 'journal_entries', 'payments', 'payment_allocations', 'expenses',
            'money_account_txns', 'money_account_transfers', 'cash_sessions', 'cash_session_counts',
        ],
        'clinic' => [
            'pharmacy_dispensing_items', 'pharmacy_dispensings', 'prescription_items', 'prescriptions',
            'lab_order_items', 'lab_orders', 'diagnoses', 'visit_vitals', 'visits', 'appointments', 'doctors',
            'patient_medical_history', 'patient_allergies', 'patients',
        ],
        'parties' => ['customers', 'suppliers', 'employees'],
    ];

    public static function canWipe(?int $userId = null): bool
    {
        return AuthorizationService::canDatabaseWipe($userId);
    }

    public static function assertCanAccess(): void
    {
        if (!AuthorizationService::canDatabaseTab()) {
            throw new AppException('You do not have permission to open database tools', 403);
        }
    }

    public static function assertCanWipe(): void
    {
        if (!self::canWipe()) {
            throw new AppException('You do not have permission to clear database data', 403);
        }
    }

    public static function databaseName(): string
    {
        $cfg = require dirname(__DIR__) . '/config/database.php';
        return (string) ($cfg['name'] ?? 'database');
    }

    public static function overview(): array
    {
        self::assertCanAccess();
        self::resetSchemaCache();
        $db = self::databaseName();
        $allowed = self::allowedTableSet();
        $meta = self::schemaTableMeta();
        $tables = [];
        foreach (array_keys($allowed) as $name) {
            $tables[] = [
                'name' => $name,
                'group' => self::tableGroupLabel($name),
                'rows' => $meta[strtolower($name)]['rows'] ?? null,
            ];
        }
        usort($tables, fn ($a, $b) => strcmp($a['name'], $b['name']));
        $groups = [];
        foreach (self::GROUPS as $key => $list) {
            $n = 0;
            foreach ($list as $t) {
                if (isset($allowed[$t])) {
                    $n++;
                }
            }
            $groups[] = [
                'key' => $key,
                'label' => self::groupLabel($key),
                'tables' => $n,
            ];
        }
        return [
            'database' => $db,
            'confirm_phrase' => self::confirmPhrase($db),
            'preserved' => self::preservedSummary(),
            'groups' => $groups,
            'tables' => $tables,
        ];
    }

    public static function truncate(string $scope, string $target, string $confirm): array
    {
        self::assertCanWipe();
        self::resetSchemaCache();
        $db = self::databaseName();
        if (!hash_equals(self::confirmPhrase($db), trim($confirm))) {
            throw new AppException('Confirmation text does not match. Type exactly: ' . self::confirmPhrase($db), 422);
        }
        $tables = self::resolveTargets($scope, $target);
        if (!$tables) {
            throw new AppException('Nothing to truncate', 422);
        }
        $done = [];
        $failed = [];
        $pdo = DB::pdo();
        $pdo->exec('SET SESSION FOREIGN_KEY_CHECKS=0');
        $pdo->exec('SET SESSION UNIQUE_CHECKS=0');
        try {
            foreach ($tables as $table) {
                if (!self::isAllowedTable($table)) {
                    $failed[] = ['table' => $table, 'error' => 'Not allowed or missing'];
                    continue;
                }
                $err = self::emptyTable($pdo, $table);
                if ($err === null) {
                    $done[] = $table;
                } else {
                    $failed[] = ['table' => $table, 'error' => $err];
                }
            }
            if ($scope === 'group' && $target === 'all_business') {
                try {
                    $pdo->exec('UPDATE document_sequences SET next_number = 1 WHERE 1=1');
                } catch (Throwable) { /* ignore */ }
            }
        } finally {
            $pdo->exec('SET SESSION FOREIGN_KEY_CHECKS=1');
            $pdo->exec('SET SESSION UNIQUE_CHECKS=1');
        }
        AuditService::log('DELETE', 'database', null, null, [
            'scope' => $scope,
            'target' => $target,
            'database' => $db,
            'truncated' => $done,
            'failed' => $failed,
        ]);
        if (!$done && $failed) {
            $sample = $failed[0]['table'] . ': ' . ($failed[0]['error'] ?? 'unknown');
            throw new AppException(
                'No tables were cleared. First error: ' . $sample . (count($failed) > 1 ? ' (' . count($failed) . ' tables failed)' : ''),
                422
            );
        }
        if ($failed) {
            return [
                'truncated' => $done,
                'failed' => $failed,
                'count' => count($done),
                'partial' => true,
                'message' => count($done) . ' table(s) cleared, ' . count($failed) . ' failed',
            ];
        }
        return [
            'truncated' => $done,
            'failed' => [],
            'count' => count($done),
        ];
    }

    /** Clear table; null on success, error string on failure. */
    private static function emptyTable(PDO $pdo, string $table): ?string
    {
        $safe = str_replace('`', '', strtolower(trim($table)));
        if ($safe === '') {
            return 'Invalid table name';
        }
        if ($safe === 'employees') {
            return self::clearEmployeesKeepPrimary($pdo);
        }
        if ($safe === 'customers') {
            return self::clearCustomersKeepWalkIn($pdo);
        }
        $quoted = '`' . $safe . '`';
        $lastErr = null;
        foreach (['TRUNCATE TABLE ' . $quoted, 'DELETE FROM ' . $quoted . ' WHERE 1=1'] as $sql) {
            try {
                $pdo->exec($sql);
                $row = DB::fetch('SELECT COUNT(*) AS c FROM ' . $quoted);
                if ((int) ($row['c'] ?? 0) === 0) {
                    return null;
                }
                $lastErr = 'Rows still present after ' . strtok($sql, ' ');
            } catch (Throwable $e) {
                $lastErr = $e->getMessage();
            }
        }
        return $lastErr ?? 'Could not clear table';
    }

    /** Keep user #1, employee #1, and the employee linked to user #1. */
    private static function clearEmployeesKeepPrimary(PDO $pdo): ?string
    {
        $keep = [1];
        try {
            $u = DB::fetch('SELECT employee_id FROM users WHERE id = 1 LIMIT 1');
            if (!empty($u['employee_id'])) {
                $keep[] = (int) $u['employee_id'];
            }
        } catch (Throwable) {
            // users table may be empty in broken DBs — still keep employee #1
        }
        $keep = array_values(array_unique(array_filter($keep, fn ($id) => $id > 0)));
        $in = implode(',', $keep);
        try {
            $pdo->exec('DELETE FROM `employees` WHERE id NOT IN (' . $in . ')');
            $row = DB::fetch('SELECT COUNT(*) AS c FROM `employees`');
            return ((int) ($row['c'] ?? 0)) <= count($keep) ? null : 'Could not trim employees';
        } catch (Throwable $e) {
            return $e->getMessage();
        }
    }

    /** POS / billing default walk-in customer (id 1) — same rule as SQL wipe script. */
    private static function clearCustomersKeepWalkIn(PDO $pdo): ?string
    {
        try {
            $pdo->exec('DELETE FROM `customers` WHERE id <> 1');
            return null;
        } catch (Throwable $e) {
            return $e->getMessage();
        }
    }

    private static function resetSchemaCache(): void
    {
        self::$schemaTableMeta = null;
        self::$allowedTableCache = null;
    }

    private static function confirmPhrase(string $db): string
    {
        return 'TRUNCATE ' . $db;
    }

    private static function groupLabel(string $key): string
    {
        $map = [
            'all_business' => 'All business data (full reset)',
            'products_stock' => 'Products & stock',
            'sales' => 'Sales & pharmacy dispensing',
            'purchases' => 'Purchases',
            'inventory' => 'Inventory movements & batches',
            'accounting' => 'Accounting & money',
            'clinic' => 'Clinic / patients',
            'parties' => 'Customers, suppliers, employees',
            'catalog' => 'Catalog master (disabled — use Settings)',
        ];
        return $map[$key] ?? $key;
    }

    /** Human-readable list for Settings → Database UI. */
    public static function preservedSummary(): array
    {
        return [
            'Users & access (user #1, roles, permissions)',
            'Company, branches, stores, settings',
            'Chart of accounts & money accounts',
            'Units, taxes, payment methods, categories, brands, HR lookups',
            'All employees on full business reset; only user #1’s employee(s) when clearing the Parties group',
            'Walk-in customer (#1) when clearing customers',
        ];
    }

    /** @return list<string> */
    private static function resolveTargets(string $scope, string $target): array
    {
        $target = trim($target);
        if ($scope === 'table') {
            return self::isAllowedTable($target) ? [$target] : [];
        }
        if ($scope === 'group') {
            $list = self::GROUPS[$target] ?? [];
            return self::filterExisting(array_values(array_unique($list)));
        }
        throw new AppException('Invalid scope', 422);
    }

    private static function tableGroupLabel(string $table): string
    {
        foreach (self::GROUPS as $key => $list) {
            if (in_array($table, $list, true)) {
                return self::groupLabel($key);
            }
        }
        return 'Other';
    }

    /** @return array<string, true> */
    private static function allowedTableSet(): array
    {
        if (self::$allowedTableCache !== null) {
            return self::$allowedTableCache;
        }
        $meta = self::schemaTableMeta();
        $set = [];
        foreach (self::GROUPS as $list) {
            foreach ($list as $t) {
                $key = strtolower($t);
                if (isset($meta[$key]) && !in_array($key, self::PROTECTED, true)) {
                    $set[$key] = true;
                }
            }
        }
        self::$allowedTableCache = $set;
        return $set;
    }

    /** @return array<string, array{rows: ?int}> */
    private static function schemaTableMeta(): array
    {
        if (self::$schemaTableMeta !== null) {
            return self::$schemaTableMeta;
        }
        $cfg = require dirname(__DIR__) . '/config/database.php';
        $db = (string) ($cfg['name'] ?? '');
        // MariaDB 10.3+ reserves ROWS — never use alias `rows` for TABLE_ROWS.
        try {
            $rows = DB::fetchAll(
                'SELECT TABLE_NAME AS tbl_name, TABLE_ROWS AS est_row_count
                 FROM information_schema.TABLES
                 WHERE TABLE_SCHEMA = ?',
                [$db]
            );
        } catch (Throwable) {
            $rows = DB::fetchAll(
                'SELECT TABLE_NAME AS tbl_name
                 FROM information_schema.TABLES
                 WHERE TABLE_SCHEMA = ?',
                [$db]
            );
        }
        $meta = [];
        foreach ($rows as $r) {
            $name = strtolower((string) ($r['tbl_name'] ?? $r['name'] ?? ''));
            if ($name === '') {
                continue;
            }
            $est = $r['est_row_count'] ?? $r['row_estimate'] ?? null;
            $meta[$name] = ['rows' => $est === null ? null : (int) $est];
        }
        self::$schemaTableMeta = $meta;
        return $meta;
    }

    private static function isAllowedTable(string $table): bool
    {
        $table = strtolower(trim($table));
        if ($table === '' || in_array($table, self::PROTECTED, true)) {
            return false;
        }
        return isset(self::allowedTableSet()[$table]);
    }

    /** @param list<string> $tables @return list<string> */
    private static function filterExisting(array $tables): array
    {
        $out = [];
        foreach ($tables as $t) {
            if (self::isAllowedTable($t)) {
                $out[] = $t;
            }
        }
        return array_values(array_unique($out));
    }

    private static function tableExists(string $table): bool
    {
        return isset(self::schemaTableMeta()[strtolower(trim($table))]);
    }
}
