<?php

/**
 * SEVEN12 — database merge probe.
 *
 * The app used to run on `look90`: 84 tables, but only 32 primary keys,
 * 3 AUTO_INCREMENT columns and 6 foreign keys — a partial phpMyAdmin import.
 * The healthy pharmacy database `seven12` (74 tables, every primary key,
 * 196 FKs) is missing the clinic + size/colour layer this code needs.
 *
 * This probe reads BOTH schemas, reports exactly what is missing and then
 * proves the target schema satisfies the application.
 *
 *   php tools/db-merge-probe.php counts              # row counts, reference vs target
 *   php tools/db-merge-probe.php audit               # required objects vs resolved DB
 *   php tools/db-merge-probe.php audit --db=look90   # same audit against another schema
 *   php tools/db-merge-probe.php ensure              # run the runtime schema creators
 *   php tools/db-merge-probe.php queries             # real service reads (run `ensure` first)
 *   php tools/db-merge-probe.php http                # temp admin + real HTTP GETs, then cleanup
 *
 * Options: --db=<schema>  --ref=<schema>  --api=<base url>
 *
 * Read-only except `ensure` (creates the tables/columns the code creates on
 * first use) and `http` (adds and then removes a throwaway `merge_probe` user).
 */

$root = dirname(__DIR__);
require $root . '/backend/helpers/Env.php';
Env::loadProject($root . '/backend');

$config = require $root . '/backend/config/database.php';

$mode = $argv[1] ?? 'audit';
$option = static function (string $name, string $default = '') use ($argv): string {
    foreach (array_slice($argv, 2) as $arg) {
        if (str_starts_with($arg, '--' . $name . '=')) {
            return substr($arg, strlen($name) + 3);
        }
    }
    return $default;
};

$refName = $option('ref', 'look90');
$targetName = $option('db', (string) $config['name']);
$apiBase = rtrim($option('api', 'http://localhost:8080/seven12/api/v1'), '/');

// ---------------------------------------------------------------- connections

/** @return PDO|null null when the schema does not exist on this server. */
function connect(?array $config, ?string $schema): ?PDO
{
    if ($schema === null || $schema === '') {
        return null;
    }
    try {
        return new PDO(
            "mysql:host={$config['host']};port={$config['port']};dbname={$schema};charset=utf8mb4",
            $config['user'],
            $config['pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
    } catch (Throwable $e) {
        return null;
    }
}

$ref = connect($config, $refName);
$pdo = connect($config, $targetName);

if ($mode !== 'http' && $pdo === null) {
    fwrite(STDERR, "Cannot connect to schema `{$targetName}` — create it or pass --db=<schema>.\n");
    exit(2);
}

/** Every object (base table or view) of a schema: name => true. */
function objectsOf(PDO $pdo, string $schema): array
{
    $stmt = $pdo->prepare('SELECT table_name FROM information_schema.tables WHERE table_schema = ?');
    $stmt->execute([$schema]);
    return array_fill_keys(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)), true);
}

/** Base tables of a schema: name => true. */
function tablesOf(PDO $pdo, string $schema): array
{
    $stmt = $pdo->prepare(
        "SELECT table_name FROM information_schema.tables
         WHERE table_schema = ? AND table_type = 'BASE TABLE'"
    );
    $stmt->execute([$schema]);
    return array_fill_keys(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)), true);
}

/** @return array<string, array<string, true>> table => [column => true] */
function columnsOf(PDO $pdo, string $schema): array
{
    $stmt = $pdo->prepare(
        'SELECT table_name, column_name FROM information_schema.columns
         WHERE table_schema = ? ORDER BY table_name, ordinal_position'
    );
    $stmt->execute([$schema]);
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[$row['table_name']][$row['column_name']] = true;
    }
    return $out;
}

function countRows(PDO $pdo, string $table): ?int
{
    try {
        return (int) $pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn();
    } catch (Throwable $e) {
        return null;
    }
}

/** Structural health of a schema (the defect this merge exists to fix). */
function schemaStats(PDO $pdo, string $schema): array
{
    $q = static function (string $sql) use ($pdo, $schema): int {
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$schema]);
        return (int) $stmt->fetchColumn();
    };
    $stats = [
        'tables' => $q("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'"),
        'views' => $q("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_type = 'VIEW'"),
        'primary_keys' => $q("SELECT COUNT(DISTINCT table_name) FROM information_schema.table_constraints WHERE table_schema = ? AND constraint_type = 'PRIMARY KEY'"),
        'auto_increment' => $q("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = ? AND extra LIKE '%auto_increment%'"),
        'foreign_keys' => $q("SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema = ? AND constraint_type = 'FOREIGN KEY'"),
        'unique_keys' => $q("SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema = ? AND constraint_type = 'UNIQUE'"),
    ];
    try {
        $stats['permissions'] = (int) $pdo->query('SELECT COUNT(*) FROM permissions')->fetchColumn();
    } catch (Throwable $e) {
        $stats['permissions'] = -1;
    }
    return $stats;
}

// ------------------------------------------------- what the application needs

/** Tables the code reads/writes; `clinic`/`cash` ones are created at runtime. */
$requiredTables = [
    // ClinicService::ensureSchema()
    'patients' => 'clinic', 'patient_allergies' => 'clinic', 'patient_medical_history' => 'clinic',
    'doctors' => 'clinic', 'appointments' => 'clinic', 'visits' => 'clinic', 'visit_vitals' => 'clinic',
    'diagnoses' => 'clinic', 'prescriptions' => 'clinic', 'prescription_items' => 'clinic',
    'pharmacy_dispensings' => 'clinic', 'pharmacy_dispensing_items' => 'clinic',
    'lab_tests' => 'clinic', 'lab_test_categories' => 'clinic', 'lab_catalog_options' => 'clinic',
    'lab_orders' => 'clinic',
    'lab_order_items' => 'clinic',
    // clothing_migration.sql + product_images.sql (size / colour layer)
    'sizes' => 'catalog', 'colors' => 'catalog', 'product_variants' => 'catalog', 'product_images' => 'catalog',
    // CashSessionService::ensureSchema()
    'cash_sessions' => 'cash', 'cash_session_counts' => 'cash',
    // ERP core the pharmacy module runs on
    'companies' => 'core', 'branches' => 'core', 'locations' => 'core', 'units' => 'core',
    'users' => 'core', 'roles' => 'core', 'permissions' => 'core', 'role_permissions' => 'core',
    'user_roles' => 'core', 'user_permissions' => 'core', 'settings' => 'core',
    'document_sequences' => 'core', 'products' => 'core', 'batches' => 'core', 'stock_balances' => 'core',
    'inventory_transactions' => 'core', 'customers' => 'core', 'suppliers' => 'core', 'employees' => 'core',
    'departments' => 'core', 'sales_invoices' => 'core', 'sales_invoice_items' => 'core',
    'purchase_orders' => 'core', 'purchase_order_items' => 'core', 'money_accounts' => 'core',
    'accounts' => 'core', 'journal_entries' => 'core', 'journal_lines' => 'core', 'payments' => 'core',
    'audit_logs' => 'core',
];

/** Columns the code selects or writes. */
$variantTables = [
    'delivery_items', 'goods_receipt_items', 'inventory_transactions', 'purchase_invoice_items',
    'purchase_order_items', 'purchase_request_items', 'purchase_return_items', 'quotation_items',
    'sales_invoice_items', 'sales_order_items', 'sales_return_items', 'stock_adjustment_items',
    'stock_balances', 'stock_count_items', 'stock_reservations', 'stock_transfer_items',
];
$requiredColumns = [
    'products' => ['variant_mode', 'gender', 'season', 'material'],
    'sales_invoices' => ['reference'],
    'purchase_orders' => ['reference'],
    'product_images' => ['variant_id'],
];
foreach ($variantTables as $table) {
    $requiredColumns[$table][] = 'variant_id';
}

$requiredViews = ['vw_variant_stock'];

/** Permission codes the backend asks for by name. */
$requiredPermissions = [
    'patients.view', 'patients.create', 'patients.update', 'patients.delete',
    'doctors.view', 'doctors.manage', 'appointments.view', 'appointments.manage',
    'visits.view', 'visits.consult', 'prescriptions.view', 'prescriptions.create',
    'pharmacy.view', 'pharmacy.dispense', 'labtests.view', 'labtests.manage',
    'laborders.view', 'laborders.create', 'laborders.process',
    'inventory.tab.variants',
    'reports.tab.products', 'reports.tab.medicines', 'reports.tab.audit', 'reports.tab.customers',
    'reports.tab.finance', 'reports.tab.suppliers', 'reports.tab.tax',
    'reports.item.medicine_list', 'reports.item.product_list', 'reports.item.variant_stock',
    'reports.item.current_stock', 'reports.item.stock_valuation',
];

/** Tables whose identity depends on PRIMARY KEY + AUTO_INCREMENT. */
$keyedTables = ['users', 'audit_logs', 'login_attempts', 'notifications', 'products', 'sales_invoices', 'patients'];

// ---------------------------------------------------------------- mode: counts

if ($mode === 'counts') {
    $tables = array_unique(array_merge(
        $ref ? array_keys(objectsOf($ref, $refName)) : [],
        array_keys(objectsOf($pdo, $targetName))
    ));
    sort($tables);
    printf("%-30s %10s %10s\n", 'table', $refName, $targetName);
    printf("%-30s %10s %10s\n", str_repeat('-', 30), str_repeat('-', 10), str_repeat('-', 10));
    $totals = [$refName => 0, $targetName => 0];
    foreach ($tables as $table) {
        $a = $ref ? countRows($ref, $table) : null;
        $b = countRows($pdo, $table);
        $totals[$refName] += (int) ($a ?? 0);
        $totals[$targetName] += (int) ($b ?? 0);
        if ((int) ($a ?? 0) === 0 && (int) ($b ?? 0) === 0) {
            continue;
        }
        $note = '';
        if ($a === null) {
            $note = '   <- only in ' . $targetName;
        } elseif ($b === null) {
            $note = '   <- only in ' . $refName;
        }
        printf(
            "%-30s %10s %10s%s\n",
            $table,
            $a === null ? 'missing' : (string) $a,
            $b === null ? 'missing' : (string) $b,
            $note
        );
    }
    printf("%-30s %10d %10d\n", 'TOTAL rows', $totals[$refName], $totals[$targetName]);
    exit(0);
}

// ----------------------------------------------------------------- mode: audit

if ($mode === 'audit' || $mode === 'ensure') {
    require $root . '/backend/helpers/Autoloader.php';
    Autoloader::register($root . '/backend');
    require $root . '/backend/helpers/DB.php';

    if ($mode === 'ensure') {
        DB::boot([
            'host' => $config['host'], 'port' => $config['port'], 'name' => $targetName,
            'user' => $config['user'], 'pass' => $config['pass'], 'charset' => $config['charset'] ?? 'utf8mb4',
        ]);
        $before = tablesOf($pdo, $targetName);
        ClinicService::ensureSchema();
        (new CashSessionService())->ensureSchema();
        PrivilegeService::ensureSchema();
        $created = array_keys(array_diff_key(tablesOf($pdo, $targetName), $before));
        echo 'ensure: ' . ($created ? count($created) . ' table(s) created -> ' . implode(', ', $created) : 'nothing to create') . "\n";
    }

    $objects = objectsOf($pdo, $targetName);
    $columns = columnsOf($pdo, $targetName);

    echo "\naudit of `{$targetName}` (reference: `{$refName}`)\n\n";
    $refStats = $ref ? schemaStats($ref, $refName) : [];
    $targetStats = schemaStats($pdo, $targetName);
    printf("%-30s %10s %10s\n", 'structure', $refName, $targetName);
    foreach (['tables', 'views', 'primary_keys', 'auto_increment', 'foreign_keys', 'unique_keys', 'permissions'] as $metric) {
        printf(
            "%-30s %10s %10s\n",
            $metric,
            array_key_exists($metric, $refStats) ? (string) $refStats[$metric] : '-',
            array_key_exists($metric, $targetStats) ? (string) $targetStats[$metric] : '-'
        );
    }

    $missingTables = [];
    foreach ($requiredTables as $table => $group) {
        if (!isset($objects[$table])) {
            $missingTables[$group][] = $table;
        }
    }
    echo "\nmissing tables:\n";
    if ($missingTables) {
        foreach ($missingTables as $group => $list) {
            echo "  [{$group}] " . implode(', ', $list) . "\n";
        }
    } else {
        echo "  none\n";
    }

    $missingColumns = [];
    foreach ($requiredColumns as $table => $cols) {
        foreach ($cols as $col) {
            if (!isset($columns[$table][$col])) {
                $missingColumns[] = $table . '.' . $col;
            }
        }
    }
    echo "\nmissing columns (" . count($missingColumns) . "):\n";
    echo $missingColumns ? '  ' . implode("\n  ", $missingColumns) . "\n" : "  none\n";

    $missingViews = array_values(array_filter($requiredViews, static fn($v) => !isset($objects[$v])));
    echo "\nmissing views: " . ($missingViews ? implode(', ', $missingViews) : 'none') . "\n";

    $havePerms = [];
    try {
        $havePerms = array_fill_keys(
            array_map('strval', $pdo->query('SELECT code FROM permissions')->fetchAll(PDO::FETCH_COLUMN)),
            true
        );
    } catch (Throwable $e) {
        $havePerms = [];
    }
    $missingPerms = array_values(array_filter($requiredPermissions, static fn($p) => !isset($havePerms[$p])));
    echo "\nmissing permission codes (" . count($missingPerms) . "):\n";
    echo $missingPerms ? '  ' . implode("\n  ", $missingPerms) . "\n" : "  none\n";

    echo "\nidentity keys (PRIMARY KEY + AUTO_INCREMENT):\n";
    $brokenKeys = 0;
    foreach ($keyedTables as $table) {
        if (!isset($objects[$table])) {
            echo "  {$table}: table missing\n";
            $brokenKeys++;
            continue;
        }
        $stmt = $pdo->prepare(
            "SELECT extra FROM information_schema.columns
             WHERE table_schema = ? AND table_name = ? AND column_name = 'id'"
        );
        $stmt->execute([$targetName, $table]);
        $extra = strtolower((string) ($stmt->fetchColumn() ?: ''));
        $pk = (int) $pdo->query(
            'SELECT COUNT(*) FROM information_schema.table_constraints
             WHERE table_schema = ' . $pdo->quote($targetName)
            . ' AND table_name = ' . $pdo->quote($table) . " AND constraint_type = 'PRIMARY KEY'"
        )->fetchColumn();
        $ok = $pk > 0 && str_contains($extra, 'auto_increment');
        if (!$ok) {
            $brokenKeys++;
        }
        printf("  %-22s %s%s\n", $table, $ok ? 'ok' : 'BROKEN', $ok ? '' : ' (no PRIMARY KEY / AUTO_INCREMENT)');
    }

    $gaps = count($missingTables) + count($missingColumns) + count($missingViews) + count($missingPerms) + $brokenKeys;
    echo "\nresult: " . ($gaps === 0 ? 'complete — nothing missing' : $gaps . ' gap(s) listed above') . "\n";
    exit($gaps === 0 ? 0 : 1);
}

// -------------------------------------------------------------- mode: queries

if ($mode === 'queries') {
    require $root . '/backend/helpers/Autoloader.php';
    Autoloader::register($root . '/backend');
    require $root . '/backend/helpers/DB.php';
    DB::boot([
        'host' => $config['host'], 'port' => $config['port'], 'name' => $targetName,
        'user' => $config['user'], 'pass' => $config['pass'], 'charset' => $config['charset'] ?? 'utf8mb4',
    ]);
    PrivilegeService::ensureSchema();

    // A CLI has no session: hand the services the context an administrator gets.
    $_SESSION['user'] = ['id' => 1, 'company_id' => 1, 'username' => 'db-merge-probe'];
    $_SESSION['context'] = ['company_id' => 1, 'branch_id' => 1, 'location_id' => 1];
    $_SESSION['permissions'] = ['*'];
    $_SESSION['roles'] = [['id' => 1, 'code' => 'admin', 'name' => 'Administrator']];
    date_default_timezone_set('Africa/Mogadishu');

    $productId = 0;
    try {
        $productId = (int) $pdo->query('SELECT id FROM products ORDER BY id LIMIT 1')->fetchColumn();
    } catch (Throwable $e) {
        $productId = 0;
    }

    $checks = [
        'PatientService::list' => static fn() => (new PatientService())->list([]),
        'DoctorService::list' => static fn() => (new DoctorService())->list([]),
        'AppointmentService::list' => static fn() => (new AppointmentService())->list([]),
        'VisitService::list' => static fn() => (new VisitService())->list([]),
        'PrescriptionService::list' => static fn() => (new PrescriptionService())->list([]),
        'PrescriptionService::queue' => static fn() => (new PrescriptionService())->queue([]),
        'PharmacyService::list' => static fn() => (new PharmacyService())->list([]),
        'LaboratoryService::orders' => static fn() => (new LaboratoryService())->orders([]),
        'LaboratoryService::tests' => static fn() => (new LaboratoryService())->tests([]),
        'LaboratoryService::categories' => static fn() => (new LaboratoryService())->categories(),
        'ProductService::list' => static fn() => (new ProductService())->list([]),
        'VariantService::listForProduct' => static fn() => (new VariantService())->listForProduct($productId),
        'ProductImageService::listForProduct' => static fn() => (new ProductImageService())->listForProduct($productId),
        'MoneyAccountService::list' => static fn() => (new MoneyAccountService())->list([]),
        'CashSessionService::list' => static fn() => (new CashSessionService())->list([]),
        'DashboardService::summary' => static fn() => (new DashboardService())->summary([]),
        'ReportService::catalog' => static fn() => (new ReportService())->catalog(),
    ];
    foreach (['daily_closing', 'current_stock', 'stock_valuation', 'sales', 'product_list',
        'variant_stock', 'customer_balance', 'supplier_list', 'trial_balance'] as $type) {
        $checks['ReportService::run(' . $type . ')'] = static fn() => (new ReportService())->run($type, []);
    }

    echo "\napplication reads against `{$targetName}`:\n";
    $failed = 0;
    foreach ($checks as $label => $fn) {
        try {
            $out = $fn();
            if (is_array($out) && array_key_exists('total', $out)) {
                $size = (int) $out['total'] . ' row(s)';
            } elseif (is_array($out) && isset($out['rows']) && is_array($out['rows'])) {
                $size = count($out['rows']) . ' row(s)';
            } else {
                $size = is_array($out) ? count($out) . ' key(s)' : gettype($out);
            }
            printf("  ok    %-46s %s\n", $label, $size);
        } catch (Throwable $e) {
            $failed++;
            printf("  FAIL  %-46s %s\n", $label, $e->getMessage());
        }
    }
    echo "\nresult: " . ($failed === 0 ? 'every read succeeded' : $failed . ' read(s) failed') . "\n";
    exit($failed === 0 ? 0 : 1);
}

// ----------------------------------------------------------------- mode: http

if ($mode === 'http') {
    if ($pdo === null) {
        fwrite(STDERR, "Cannot connect to schema `{$targetName}`.\n");
        exit(2);
    }
    $probeUser = 'merge_probe';
    $probePass = 'MergeProbe2026';

    $companyId = (int) $pdo->query('SELECT id FROM companies ORDER BY id LIMIT 1')->fetchColumn();
    $branchId = (int) $pdo->query('SELECT id FROM branches ORDER BY id LIMIT 1')->fetchColumn();
    $locationId = (int) $pdo->query('SELECT id FROM locations ORDER BY id LIMIT 1')->fetchColumn();
    $adminRole = (int) $pdo->query("SELECT id FROM roles WHERE code IN ('admin','super_admin') ORDER BY id LIMIT 1")->fetchColumn();

    $cleanup = static function () use ($pdo, $probeUser): void {
        $id = (int) $pdo->query('SELECT id FROM users WHERE username = ' . $pdo->quote($probeUser))->fetchColumn();
        if ($id > 0) {
            foreach (['user_roles', 'user_permissions', 'user_branches', 'user_locations'] as $table) {
                $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$id]);
            }
            foreach (['audit_logs', 'notifications'] as $table) {
                try {
                    $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?")->execute([$id]);
                } catch (Throwable $e) {
                    // table may not track a user_id
                }
            }
            $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        }
        $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([$probeUser]);
    };

    $cleanup();
    $hash = password_hash($probePass, PASSWORD_DEFAULT);
    $pdo->prepare(
        'INSERT INTO users (company_id, username, full_name, password_hash, status, privilege_mode, default_branch_id, default_location_id)
         VALUES (?, ?, ?, ?, "active", "role", ?, ?)'
    )->execute([$companyId, $probeUser, 'Merge Probe', $hash, $branchId, $locationId]);
    $probeId = (int) $pdo->lastInsertId();
    if ($probeId <= 0) {
        $probeId = (int) $pdo->query('SELECT MAX(id) FROM users')->fetchColumn();
    }
    if ($adminRole > 0) {
        $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')->execute([$probeId, $adminRole]);
    }
    foreach ([[$branchId, 'user_branches', 'branch_id'], [$locationId, 'user_locations', 'location_id']] as [$value, $table, $column]) {
        if ($value > 0) {
            $pdo->prepare("INSERT IGNORE INTO `{$table}` (user_id, `{$column}`) VALUES (?, ?)")->execute([$probeId, $value]);
        }
    }
    echo "probe user id={$probeId} ({$targetName}, company={$companyId}, branch={$branchId})\n";

    $jar = (string) tempnam(sys_get_temp_dir(), 'seven12-merge');
    $call = static function (string $path, ?array $body = null) use ($apiBase, $jar): array {
        $ch = curl_init($apiBase . $path);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_COOKIEJAR => $jar,
            CURLOPT_COOKIEFILE => $jar,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Requested-With: XMLHttpRequest'],
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, (string) json_encode($body));
        }
        $out = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);
        return [$status, $out === false ? 'CURL ERROR: ' . $error : (string) $out];
    };

    [$status, $body] = $call('/auth/login', ['username' => $probeUser, 'password' => $probePass]);
    $ok = $status === 200 && str_contains($body, '"success":true');
    echo ($ok ? 'login ok' : 'login FAILED') . " (HTTP {$status}) " . ($ok ? '' : substr($body, 0, 200)) . "\n";
    if (!$ok) {
        $cleanup();
        @unlink($jar);
        exit(1);
    }

    $endpoints = [
        '/branding', '/auth/me', '/dashboard', '/patients', '/doctors', '/appointments', '/visits',
        '/prescriptions', '/pharmacy/queue', '/pharmacy/dispensings', '/lab-test-categories', '/lab-tests',
        '/lab-orders', '/products', '/variants/counters', '/inventory/summary', '/inventory/stock',
        '/sales/invoices', '/purchases/orders', '/money-accounts', '/cash-sessions', '/reports', '/settings',
        '/users', '/notifications', '/audit-logs', '/reports/current_stock', '/reports/variant_stock',
    ];
    $bad = 0;
    foreach ($endpoints as $endpoint) {
        [$status, $body] = $call($endpoint);
        $good = $status === 200 && str_contains($body, '"success":true');
        if (!$good) {
            $bad++;
        }
        printf(
            "  %-5s %-28s %s\n",
            $good ? 'ok' : 'FAIL',
            $endpoint,
            $good ? number_format(strlen($body)) . ' bytes' : 'HTTP ' . $status . ' ' . trim(substr($body, 0, 160))
        );
    }
    echo "\nresult: " . ($bad === 0 ? count($endpoints) . ' endpoints healthy' : $bad . ' endpoint(s) failing') . "\n";

    $cleanup();
    @unlink($jar);
    echo "cleanup: probe user, grants and login attempts removed\n";
    exit($bad === 0 ? 0 : 1);
}

fwrite(STDERR, "unknown mode: {$mode}\n");
exit(2);
