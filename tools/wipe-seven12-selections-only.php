<?php

/**
 * Wipe seven12 to selections + one admin user (password 123456).
 * Removes all products, accounts, transactions, clinic data, parties.
 *
 *   php tools/wipe-seven12-selections-only.php           # dry run
 *   php tools/wipe-seven12-selections-only.php --apply   # execute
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
    fwrite(STDOUT, "DRY RUN — pass --apply to wipe data (backup first).\n\n");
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
    'login_attempts',
];

$deleteAll = ['customers', 'suppliers', 'employees', 'money_accounts', 'accounts'];

$optionalTruncate = ['password_resets', 'user_permissions'];

$exec = static function (string $sql) use ($pdo, $apply): void {
    if (!$apply) {
        return;
    }
    $pdo->exec($sql);
};

$tryTruncate = static function (string $table) use ($exec, $apply): void {
    if (!$apply) {
        fwrite(STDOUT, "  TRUNCATE {$table}\n");
        return;
    }
    try {
        $exec('TRUNCATE TABLE `' . str_replace('`', '', $table) . '`');
    } catch (Throwable $e) {
        fwrite(STDERR, "  skip {$table}: " . $e->getMessage() . "\n");
    }
};

fwrite(STDOUT, "1) Truncate transactions / stock / clinic / products…\n");
if ($apply) {
    $pdo->exec('SET FOREIGN_KEY_CHECKS=0');
}
foreach ($truncate as $t) {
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
foreach ($optionalTruncate as $t) {
    $tryTruncate($t);
}
if ($apply) {
    try {
        $pdo->exec('UPDATE document_sequences SET next_number = 1');
    } catch (Throwable $e) {
        /* ignore */
    }
    $pdo->exec('SET FOREIGN_KEY_CHECKS=1');
}

$company = DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1');
if (!$company) {
    fwrite(STDERR, "No company row — run seed or create company first.\n");
    exit(1);
}
$companyId = (int) $company['id'];

fwrite(STDOUT, "2) Dedupe selection rows (same name/code per company)…\n");
$dedupe = static function (string $table, string $keyCols) use ($pdo, $companyId, $apply): void {
    $cols = array_map('trim', explode(',', $keyCols));
    $on = implode(' AND ', array_map(fn ($c) => "a.`{$c}` <=> b.`{$c}`", $cols));
    $sql = "DELETE a FROM `{$table}` a
            INNER JOIN `{$table}` b ON a.company_id = b.company_id AND {$on} AND a.id > b.id
            WHERE a.company_id = ?";
    if (!$apply) {
        fwrite(STDOUT, "  dedupe {$table} on {$keyCols}\n");
        return;
    }
    try {
        DB::execute($sql, [$companyId]);
    } catch (Throwable $e) {
        fwrite(STDERR, "  skip dedupe {$table}: " . $e->getMessage() . "\n");
    }
};
$dedupe('categories', 'name');
$dedupe('brands', 'name');
$dedupe('units', 'code');
$dedupe('taxes', 'code');
$dedupe('payment_methods', 'code');
$dedupe('payment_terms', 'code');
$dedupe('lab_test_categories', 'name');
$dedupe('lab_tests', 'code');

fwrite(STDOUT, "3) Single admin user (password 123456)…\n");
$branch = DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY is_head_office DESC, id LIMIT 1', [$companyId]);
$location = DB::fetch(
    'SELECT id FROM locations WHERE company_id = ? ORDER BY is_default DESC, id LIMIT 1',
    [$companyId]
);
$branchId = (int) ($branch['id'] ?? 0);
$locationId = (int) ($location['id'] ?? 0);

$adminRole = DB::fetch(
    'SELECT id FROM roles WHERE company_id = ? AND code = ? LIMIT 1',
    [$companyId, 'admin']
) ?: DB::fetch('SELECT id FROM roles WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);

if (!$apply) {
    fwrite(STDOUT, "  DELETE all users; CREATE admin / 123456\n");
    exit(0);
}

$pdo->exec('SET FOREIGN_KEY_CHECKS=0');
$pdo->exec('DELETE FROM user_locations');
$pdo->exec('DELETE FROM user_branches');
$pdo->exec('DELETE FROM user_roles');
$pdo->exec('DELETE FROM users');
try {
    $pdo->exec('ALTER TABLE users AUTO_INCREMENT = 1');
} catch (Throwable $e) {
    /* ignore */
}

$hash = password_hash('123456', PASSWORD_DEFAULT);
$uid = DB::insert('users', [
    'company_id' => $companyId,
    'employee_id' => null,
    'username' => 'admin',
    'email' => 'admin@local',
    'full_name' => 'Administrator',
    'password_hash' => $hash,
    'status' => 'active',
    'default_branch_id' => $branchId ?: null,
    'default_location_id' => $locationId ?: null,
]);
if ($adminRole) {
    DB::insert('user_roles', ['user_id' => $uid, 'role_id' => (int) $adminRole['id']]);
}
if ($branchId) {
    DB::insert('user_branches', ['user_id' => $uid, 'branch_id' => $branchId]);
}
foreach (DB::fetchAll('SELECT id FROM branches WHERE company_id = ?', [$companyId]) as $b) {
    try {
        DB::insert('user_branches', ['user_id' => $uid, 'branch_id' => (int) $b['id']]);
    } catch (Throwable $e) {
        /* duplicate */
    }
}
if ($locationId) {
    DB::insert('user_locations', ['user_id' => $uid, 'location_id' => $locationId]);
}
foreach (DB::fetchAll('SELECT id FROM locations WHERE company_id = ?', [$companyId]) as $l) {
    try {
        DB::insert('user_locations', ['user_id' => $uid, 'location_id' => (int) $l['id']]);
    } catch (Throwable $e) {
        /* duplicate */
    }
}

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
fwrite(STDOUT, "Login: username admin  |  password 123456\n");
fwrite(STDOUT, "Products & chart of accounts are empty — add medicines and COA when ready.\n");
