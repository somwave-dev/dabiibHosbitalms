<?php

/**
 * Full business-data wipe + single hidden site (one branch / one store) + one admin user.
 *
 *   php tools/wipe-seven12-fresh-start.php           # dry run
 *   php tools/wipe-seven12-fresh-start.php --apply   # execute (backup DB first)
 *
 * Login after apply: username daha  |  password 123
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only\n");
}

$apply = in_array('--apply', $argv ?? [], true);
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject(dirname(__DIR__));
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$cfg = require $backend . '/config/database.php';
DB::boot($cfg);
$pdo = DB::pdo();
$dbName = $cfg['name'] ?? 'unknown';

fwrite(STDOUT, "Database: {$dbName}\n");
if (!$apply) {
    fwrite(STDOUT, "DRY RUN — pass --apply to wipe (backup first).\n\n");
}

$truncate = [
    'pharmacy_dispensing_items', 'pharmacy_dispensings', 'prescription_items', 'prescriptions',
    'lab_order_items', 'lab_orders', 'diagnoses', 'visit_vitals', 'visits', 'appointments', 'doctors',
    'patient_medical_history', 'patient_allergies', 'patients',
    'audit_logs', 'notifications', 'journal_lines', 'journal_entries', 'payments', 'payment_allocations',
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
    'categories', 'brands', 'units', 'unit_conversions', 'taxes', 'payment_methods', 'payment_terms',
    'departments', 'positions', 'lab_test_categories', 'lab_tests', 'lab_catalog_options',
];

$optionalTruncate = [
    'realtime_events', 'user_presence', 'sizes', 'colors', 'specializations',
    'product_variant_options',
];

$deleteAll = ['customers', 'suppliers', 'employees', 'money_accounts', 'accounts'];

$tryTruncate = static function (string $table) use ($pdo, $apply): void {
    if (!$apply) {
        fwrite(STDOUT, "  TRUNCATE {$table}\n");
        return;
    }
    try {
        $pdo->exec('TRUNCATE TABLE `' . str_replace('`', '', $table) . '`');
    } catch (Throwable $e) {
        fwrite(STDERR, "  skip {$table}: " . $e->getMessage() . "\n");
    }
};

fwrite(STDOUT, "1) Truncate / clear business data…\n");
if ($apply) {
    $pdo->exec('SET FOREIGN_KEY_CHECKS=0');
}
foreach ($truncate as $t) {
    $tryTruncate($t);
}
foreach ($optionalTruncate as $t) {
    $tryTruncate($t);
}
foreach ($deleteAll as $t) {
    if ($apply) {
        try {
            $pdo->exec('DELETE FROM `' . $t . '`');
        } catch (Throwable $e) {
            fwrite(STDERR, "  skip DELETE {$t}: " . $e->getMessage() . "\n");
        }
    } else {
        fwrite(STDOUT, "  DELETE FROM {$t}\n");
    }
}
if ($apply) {
    try {
        $pdo->exec('UPDATE document_sequences SET next_number = 1');
    } catch (Throwable $e) {
        /* ignore */
    }
}

$company = DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1');
if (!$company) {
    fwrite(STDERR, "No company row — create company first (run install/seed).\n");
    exit(1);
}
$companyId = (int) $company['id'];

fwrite(STDOUT, "2) Single site (one branch + one store, hidden in UI)…\n");
$ensureSingleSite = static function (int $companyId) use ($apply): array {
    if (!$apply) {
        fwrite(STDOUT, "  ensure Main branch + Main store\n");
        return ['branch_id' => 1, 'location_id' => 1];
    }
    $br = DB::fetch(
        'SELECT id FROM branches WHERE company_id = ? ORDER BY is_head_office DESC, id ASC LIMIT 1',
        [$companyId]
    );
    if ($br) {
        $branchId = (int) $br['id'];
        DB::update('branches', [
            'code' => 'MAIN',
            'name' => 'Main',
            'is_head_office' => 1,
            'is_active' => 1,
        ], 'id = ?', [$branchId]);
    } else {
        $branchId = DB::insert('branches', [
            'company_id' => $companyId,
            'code' => 'MAIN',
            'name' => 'Main',
            'is_head_office' => 1,
            'is_active' => 1,
        ]);
    }
    DB::execute('DELETE FROM branches WHERE company_id = ? AND id <> ?', [$companyId, $branchId]);

    $loc = DB::fetch(
        'SELECT id FROM locations WHERE company_id = ? ORDER BY is_default DESC, id ASC LIMIT 1',
        [$companyId]
    );
    if ($loc) {
        $locationId = (int) $loc['id'];
        DB::update('locations', [
            'branch_id' => $branchId,
            'code' => 'MAIN',
            'name' => 'Main store',
            'location_type' => 'store',
            'is_default' => 1,
            'is_active' => 1,
        ], 'id = ?', [$locationId]);
    } else {
        $locationId = DB::insert('locations', [
            'company_id' => $companyId,
            'branch_id' => $branchId,
            'code' => 'MAIN',
            'name' => 'Main store',
            'location_type' => 'store',
            'is_default' => 1,
            'is_active' => 1,
        ]);
    }
    DB::execute('UPDATE locations SET branch_id = ? WHERE company_id = ?', [$branchId, $companyId]);
    DB::execute('DELETE FROM locations WHERE company_id = ? AND id <> ?', [$companyId, $locationId]);

    $upsert = static function (string $key, string $value) use ($companyId): void {
        $row = DB::fetch('SELECT id FROM settings WHERE company_id = ? AND setting_key = ?', [$companyId, $key]);
        if ($row) {
            DB::update('settings', ['setting_value' => $value], 'id = ?', [(int) $row['id']]);
        } else {
            DB::insert('settings', ['company_id' => $companyId, 'setting_key' => $key, 'setting_value' => $value]);
        }
    };
    $upsert('single_site_mode', '1');

    return ['branch_id' => $branchId, 'location_id' => $locationId];
};

$site = $ensureSingleSite($companyId);
$branchId = (int) $site['branch_id'];
$locationId = (int) $site['location_id'];

fwrite(STDOUT, "3) One user (daha / 123) + employee…\n");
$adminRole = DB::fetch(
    'SELECT id FROM roles WHERE company_id = ? AND code = ? LIMIT 1',
    [$companyId, 'admin']
) ?: DB::fetch('SELECT id FROM roles WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);

if (!$apply) {
    fwrite(STDOUT, "  DELETE users; CREATE employee + user daha\n");
    fwrite(STDOUT, "  POS walk-in customer\n");
    exit(0);
}

$pdo->exec('DELETE FROM user_locations');
$pdo->exec('DELETE FROM user_branches');
$pdo->exec('DELETE FROM user_roles');
$pdo->exec('DELETE FROM users');
try {
    $pdo->exec('ALTER TABLE users AUTO_INCREMENT = 1');
} catch (Throwable $e) {
    /* ignore */
}

$empId = DB::insert('employees', [
    'company_id' => $companyId,
    'branch_id' => $branchId,
    'department_id' => null,
    'position_id' => null,
    'employee_no' => 'EMP-001',
    'first_name' => 'Abdishakuur',
    'last_name' => 'Mohamed',
    'email' => 'abdishakuur292@gmail.com',
    'phone' => null,
    'hire_date' => date('Y-m-d'),
    'status' => 'active',
]);

$hash = password_hash('123', PASSWORD_DEFAULT);
$uid = DB::insert('users', [
    'company_id' => $companyId,
    'employee_id' => $empId,
    'username' => 'daha',
    'email' => 'abdishakuur292@gmail.com',
    'full_name' => 'Abdishakuur Mohamed',
    'password_hash' => $hash,
    'status' => 'active',
    'default_branch_id' => $branchId,
    'default_location_id' => $locationId,
]);
if ($adminRole) {
    DB::insert('user_roles', ['user_id' => $uid, 'role_id' => (int) $adminRole['id']]);
}
DB::insert('user_branches', ['user_id' => $uid, 'branch_id' => $branchId]);
DB::insert('user_locations', ['user_id' => $uid, 'location_id' => $locationId]);

fwrite(STDOUT, "4) POS walk-in customer…\n");
$term = DB::fetch('SELECT id FROM payment_terms WHERE company_id = ? ORDER BY days ASC, id LIMIT 1', [$companyId]);
$walk = DB::fetch('SELECT id FROM customers WHERE company_id = ? AND code = ?', [$companyId, 'WALK']);
if (!$walk) {
    $walkId = DB::insert('customers', [
        'company_id' => $companyId,
        'code' => 'WALK',
        'name' => 'Walk-in Customer',
        'credit_limit' => 0,
        'payment_term_id' => $term['id'] ?? null,
        'opening_balance' => 0,
        'current_balance' => 0,
        'status' => 'active',
    ]);
} else {
    $walkId = (int) $walk['id'];
}
$existing = DB::fetch(
    'SELECT id FROM settings WHERE company_id = ? AND setting_key = ?',
    [$companyId, 'pos_default_customer']
);
if ($existing) {
    DB::update('settings', ['setting_value' => (string) $walkId], 'id = ?', [(int) $existing['id']]);
} else {
    DB::insert('settings', [
        'company_id' => $companyId,
        'setting_key' => 'pos_default_customer',
        'setting_value' => (string) $walkId,
    ]);
}

$pdo->exec('SET FOREIGN_KEY_CHECKS=1');

fwrite(STDOUT, "\nDone.\n");
fwrite(STDOUT, "Login: username daha  |  password 123\n");
fwrite(STDOUT, "Branches/stores: single hidden site (Main / Main store).\n");
fwrite(STDOUT, "Catalog, COA, products, clinic data cleared — add fresh when ready.\n");
