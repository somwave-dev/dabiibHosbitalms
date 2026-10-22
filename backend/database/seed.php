<?php

/**
 * Development seed. Passwords are hashed with password_hash().
 * Demo logins are documented in README.md — never commit plaintext
 * production passwords in application code.
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    exit('CLI only');
}

$backend = dirname(__DIR__);
$root = dirname($backend);
require $backend . '/helpers/Env.php';
if (is_file($root . '/.env')) {
    Env::load($root . '/.env');
}
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$cfg = require $backend . '/config/database.php';
DB::boot($cfg);

$pdo = DB::pdo();
$pdo->exec('SET FOREIGN_KEY_CHECKS=0');

$existing = DB::fetch('SELECT id FROM companies WHERE code = ?', ['HORIZON']);
if ($existing && empty($argv[1])) {
    fwrite(STDOUT, "Seed already present. Re-run with: php seed.php --force\n");
    exit(0);
}
if (in_array('--force', $argv ?? [], true)) {
    $tables = [
        'payment_allocations','payments','journal_lines','journal_entries','expenses',
        'sales_return_items','sales_returns','sales_invoice_items','sales_invoices',
        'delivery_items','deliveries','sales_order_items','sales_orders','quotation_items','quotations',
        'purchase_return_items','purchase_returns','purchase_invoice_items','purchase_invoices',
        'goods_receipt_items','goods_receipts','purchase_order_items','purchase_orders',
        'purchase_request_items','purchase_requests',
        'stock_count_items','stock_counts','stock_adjustment_items','stock_adjustments',
        'stock_transfer_items','stock_transfers','stock_reservations','inventory_transactions','stock_balances',
        'serial_numbers','batches','product_bundle_items','product_suppliers','product_units','products',
        'notifications','audit_logs','settings','document_sequences',
        'user_locations','user_branches','user_roles','users',
        'role_permissions','employees','positions','departments',
        'customers','suppliers','product_suppliers',
        'accounts','payment_terms','payment_methods','taxes','unit_conversions','units','brands','categories',
        'locations','branches','companies','roles',
    ];
    foreach (array_unique($tables) as $t) {
        try { $pdo->exec('DELETE FROM `' . $t . '`'); } catch (Throwable $e) {}
    }
}

$hash = static fn(string $p) => password_hash($p, PASSWORD_DEFAULT);
$now = date('Y-m-d H:i:s');

$usd = DB::fetch('SELECT id FROM currencies WHERE code = ?', ['USD']);
$currencyId = (int) $usd['id'];

$companyId = DB::insert('companies', [
    'code' => 'HORIZON',
    'name' => 'Abu-hurera Trading Co.',
    'legal_name' => 'Abu-hurera Trading Company Ltd',
    'tax_number' => 'TAX-100200',
    'email' => 'finance@Abu-hurera.local',
    'phone' => '+252-61-0000000',
    'address' => 'Industrial Road, Hargeisa',
    'city' => 'Hargeisa',
    'country' => 'Somaliland',
    'currency_id' => $currencyId,
    'is_active' => 1,
]);

$hq = DB::insert('branches', ['company_id' => $companyId, 'code' => 'HQ', 'name' => 'Head Office', 'city' => 'Hargeisa', 'is_head_office' => 1, 'is_active' => 1]);
$brB = DB::insert('branches', ['company_id' => $companyId, 'code' => 'BRB', 'name' => 'Berbera Branch', 'city' => 'Berbera', 'is_head_office' => 0, 'is_active' => 1]);
$brG = DB::insert('branches', ['company_id' => $companyId, 'code' => 'BRG', 'name' => 'Gabiley Branch', 'city' => 'Gabiley', 'is_head_office' => 0, 'is_active' => 1]);

$locMain = DB::insert('locations', ['company_id' => $companyId, 'branch_id' => $hq, 'code' => 'HQ-WH', 'name' => 'Main Warehouse', 'location_type' => 'warehouse', 'is_default' => 1, 'is_active' => 1]);
$locPos = DB::insert('locations', ['company_id' => $companyId, 'branch_id' => $hq, 'code' => 'HQ-POS', 'name' => 'HQ Storefront', 'location_type' => 'pos', 'is_default' => 0, 'is_active' => 1]);
$locBer = DB::insert('locations', ['company_id' => $companyId, 'branch_id' => $brB, 'code' => 'BRB-ST', 'name' => 'Berbera Store', 'location_type' => 'store', 'is_default' => 1, 'is_active' => 1]);
$locGab = DB::insert('locations', ['company_id' => $companyId, 'branch_id' => $brG, 'code' => 'BRG-ST', 'name' => 'Gabiley Store', 'location_type' => 'store', 'is_default' => 1, 'is_active' => 1]);

$adminRole = DB::insert('roles', ['company_id' => $companyId, 'code' => 'admin', 'name' => 'Administrator', 'description' => 'Full access', 'is_system' => 1]);
$bmRole = DB::insert('roles', ['company_id' => $companyId, 'code' => 'branch_manager', 'name' => 'Branch Manager', 'is_system' => 1]);
$imRole = DB::insert('roles', ['company_id' => $companyId, 'code' => 'inventory_manager', 'name' => 'Inventory Manager', 'is_system' => 1]);
$cashRole = DB::insert('roles', ['company_id' => $companyId, 'code' => 'cashier', 'name' => 'Cashier', 'is_system' => 1]);
$accRole = DB::insert('roles', ['company_id' => $companyId, 'code' => 'accountant', 'name' => 'Accountant', 'is_system' => 1]);

$allPerms = DB::fetchAll('SELECT id, code FROM permissions');
$permIds = [];
foreach ($allPerms as $p) {
    $permIds[$p['code']] = (int) $p['id'];
    DB::insert('role_permissions', ['role_id' => $adminRole, 'permission_id' => $p['id']]);
}
$assign = static function (int $roleId, array $codes) use ($permIds) {
    foreach ($codes as $c) {
        if (isset($permIds[$c])) {
            DB::insert('role_permissions', ['role_id' => $roleId, 'permission_id' => $permIds[$c]]);
        }
    }
};
$assign($bmRole, [
    'dashboard.view','branches.view','locations.view','products.view','products.create','products.update',
    'inventory.view','inventory.adjust','inventory.transfer','inventory.count','inventory.approve',
    'purchases.view','purchases.create','purchases.approve','purchases.receive','purchases.invoice',
    'sales.view','sales.create','sales.approve','sales.deliver','sales.invoice','pos.use',
    'customers.view','customers.manage','suppliers.view','suppliers.manage',
    'employees.view','reports.view','notifications.view','search.use',
]);
$assign($imRole, [
    'dashboard.view','products.view','products.create','products.update','categories.manage','brands.manage','units.manage',
    'inventory.view','inventory.adjust','inventory.transfer','inventory.count','inventory.approve',
    'purchases.view','purchases.create','purchases.receive','notifications.view','search.use','reports.view',
]);
$assign($cashRole, [
    'dashboard.view','products.view','sales.view','sales.create','sales.invoice','pos.use',
    'customers.view','inventory.view','notifications.view','search.use',
]);
$assign($accRole, [
    'dashboard.view','accounting.view','accounting.post','accounting.manage','payments.manage','expenses.manage','other_receipts.manage',
    'purchases.view','purchases.invoice','sales.view','sales.invoice','customers.view','suppliers.view',
    'reports.view','notifications.view','search.use',
]);

$deptOps = DB::insert('departments', ['company_id' => $companyId, 'name' => 'Operations', 'code' => 'OPS', 'is_active' => 1]);
$deptFin = DB::insert('departments', ['company_id' => $companyId, 'name' => 'Finance', 'code' => 'FIN', 'is_active' => 1]);
$deptSales = DB::insert('departments', ['company_id' => $companyId, 'name' => 'Sales', 'code' => 'SAL', 'is_active' => 1]);
$posMgr = DB::insert('positions', ['company_id' => $companyId, 'department_id' => $deptOps, 'name' => 'General Manager', 'code' => 'GM', 'is_active' => 1]);
$posInv = DB::insert('positions', ['company_id' => $companyId, 'department_id' => $deptOps, 'name' => 'Warehouse Lead', 'code' => 'WHL', 'is_active' => 1]);
$posCash = DB::insert('positions', ['company_id' => $companyId, 'department_id' => $deptSales, 'name' => 'Cashier', 'code' => 'CSH', 'is_active' => 1]);
$posAcc = DB::insert('positions', ['company_id' => $companyId, 'department_id' => $deptFin, 'name' => 'Accountant', 'code' => 'ACC', 'is_active' => 1]);

$empAdmin = DB::insert('employees', ['company_id' => $companyId, 'branch_id' => $hq, 'department_id' => $deptOps, 'position_id' => $posMgr, 'employee_no' => 'EMP-001', 'first_name' => 'Amina', 'last_name' => 'Hassan', 'email' => 'admin@horizon.local', 'phone' => '0630000001', 'hire_date' => '2022-01-10', 'status' => 'active']);
$empBm = DB::insert('employees', ['company_id' => $companyId, 'branch_id' => $brB, 'department_id' => $deptOps, 'position_id' => $posMgr, 'employee_no' => 'EMP-002', 'first_name' => 'Omar', 'last_name' => 'Yusuf', 'email' => 'manager@horizon.local', 'phone' => '0630000002', 'hire_date' => '2022-03-01', 'status' => 'active']);
$empInv = DB::insert('employees', ['company_id' => $companyId, 'branch_id' => $hq, 'department_id' => $deptOps, 'position_id' => $posInv, 'employee_no' => 'EMP-003', 'first_name' => 'Leyla', 'last_name' => 'Farah', 'email' => 'inventory@horizon.local', 'phone' => '0630000003', 'hire_date' => '2023-02-15', 'status' => 'active']);
$empCash = DB::insert('employees', ['company_id' => $companyId, 'branch_id' => $hq, 'department_id' => $deptSales, 'position_id' => $posCash, 'employee_no' => 'EMP-004', 'first_name' => 'Abdi', 'last_name' => 'Mohamed', 'email' => 'cashier@horizon.local', 'phone' => '0630000004', 'hire_date' => '2023-06-01', 'status' => 'active']);
$empAcc = DB::insert('employees', ['company_id' => $companyId, 'branch_id' => $hq, 'department_id' => $deptFin, 'position_id' => $posAcc, 'employee_no' => 'EMP-005', 'first_name' => 'Hodan', 'last_name' => 'Ali', 'email' => 'accounts@horizon.local', 'phone' => '0630000005', 'hire_date' => '2022-11-20', 'status' => 'active']);

$users = [
    ['admin', 'admin@horizon.local', 'Amina Hassan', 'Admin@123', $adminRole, $empAdmin, $hq, $locMain, [$hq, $brB, $brG], [$locMain, $locPos, $locBer, $locGab]],
    ['branch.manager', 'manager@horizon.local', 'Omar Yusuf', 'Manager@123', $bmRole, $empBm, $brB, $locBer, [$brB], [$locBer]],
    ['inventory', 'inventory@horizon.local', 'Leyla Farah', 'Inventory@123', $imRole, $empInv, $hq, $locMain, [$hq, $brB, $brG], [$locMain, $locPos, $locBer, $locGab]],
    ['cashier', 'cashier@horizon.local', 'Abdi Mohamed', 'Cashier@123', $cashRole, $empCash, $hq, $locPos, [$hq], [$locPos, $locMain]],
    ['accountant', 'accounts@horizon.local', 'Hodan Ali', 'Accountant@123', $accRole, $empAcc, $hq, $locMain, [$hq, $brB, $brG], [$locMain, $locPos, $locBer, $locGab]],
];
$userIds = [];
foreach ($users as $u) {
    $uid = DB::insert('users', [
        'company_id' => $companyId,
        'employee_id' => $u[5],
        'username' => $u[0],
        'email' => $u[1],
        'full_name' => $u[2],
        'password_hash' => $hash($u[3]),
        'status' => 'active',
        'default_branch_id' => $u[6],
        'default_location_id' => $u[7],
    ]);
    $userIds[$u[0]] = $uid;
    DB::insert('user_roles', ['user_id' => $uid, 'role_id' => $u[4]]);
    foreach ($u[8] as $bid) {
        DB::insert('user_branches', ['user_id' => $uid, 'branch_id' => $bid]);
    }
    foreach ($u[9] as $lid) {
        DB::insert('user_locations', ['user_id' => $uid, 'location_id' => $lid]);
    }
}

$catFood = DB::insert('categories', ['company_id' => $companyId, 'parent_id' => null, 'name' => 'Food', 'code' => 'FOOD', 'is_active' => 1]);
$catBev = DB::insert('categories', ['company_id' => $companyId, 'parent_id' => $catFood, 'name' => 'Beverages', 'code' => 'BEV', 'is_active' => 1]);
$catDry = DB::insert('categories', ['company_id' => $companyId, 'parent_id' => $catFood, 'name' => 'Dry Goods', 'code' => 'DRY', 'is_active' => 1]);
$catElec = DB::insert('categories', ['company_id' => $companyId, 'parent_id' => null, 'name' => 'Electronics', 'code' => 'ELEC', 'is_active' => 1]);
$catSvc = DB::insert('categories', ['company_id' => $companyId, 'parent_id' => null, 'name' => 'Services', 'code' => 'SVC', 'is_active' => 1]);

$brandA = DB::insert('brands', ['company_id' => $companyId, 'name' => 'Nura', 'code' => 'NURA', 'is_active' => 1]);
$brandB = DB::insert('brands', ['company_id' => $companyId, 'name' => 'Sahal', 'code' => 'SAHAL', 'is_active' => 1]);

$uPcs = DB::insert('units', ['company_id' => $companyId, 'name' => 'Piece', 'code' => 'PCS', 'is_base' => 1, 'is_active' => 1]);
$uCtn = DB::insert('units', ['company_id' => $companyId, 'name' => 'Carton', 'code' => 'CTN', 'is_base' => 0, 'is_active' => 1]);
$uKg = DB::insert('units', ['company_id' => $companyId, 'name' => 'Kilogram', 'code' => 'KG', 'is_base' => 0, 'is_active' => 1]);
DB::insert('unit_conversions', ['company_id' => $companyId, 'from_unit_id' => $uCtn, 'to_unit_id' => $uPcs, 'factor' => 24]);

$tax0 = DB::insert('taxes', ['company_id' => $companyId, 'name' => 'Zero', 'code' => 'Z', 'rate' => 0, 'is_inclusive' => 0, 'is_active' => 1]);
$tax5 = DB::insert('taxes', ['company_id' => $companyId, 'name' => 'VAT 5%', 'code' => 'V5', 'rate' => 5, 'is_inclusive' => 0, 'is_active' => 1]);

DB::insert('payment_methods', ['company_id' => $companyId, 'name' => 'Cash', 'code' => 'CASH', 'method_type' => 'cash', 'is_active' => 1]);
$pmBank = DB::insert('payment_methods', ['company_id' => $companyId, 'name' => 'Bank Transfer', 'code' => 'BANK', 'method_type' => 'bank', 'is_active' => 1]);
$pmCard = DB::insert('payment_methods', ['company_id' => $companyId, 'name' => 'Card', 'code' => 'CARD', 'method_type' => 'card', 'is_active' => 1]);
$pmMob = DB::insert('payment_methods', ['company_id' => $companyId, 'name' => 'Mobile Money', 'code' => 'MOB', 'method_type' => 'mobile', 'is_active' => 1]);
$pmCredit = DB::insert('payment_methods', ['company_id' => $companyId, 'name' => 'On Account', 'code' => 'CR', 'method_type' => 'credit', 'is_active' => 1]);
$termCash = DB::insert('payment_terms', ['company_id' => $companyId, 'name' => 'Cash', 'code' => 'COD', 'days' => 0, 'is_active' => 1]);
$term30 = DB::insert('payment_terms', ['company_id' => $companyId, 'name' => 'Net 30', 'code' => 'N30', 'days' => 30, 'is_active' => 1]);

$coa = [
    ['1000', 'Cash on Hand', 'asset', 'cash'],
    ['1010', 'Bank', 'asset', 'bank'],
    ['1100', 'Accounts Receivable', 'asset', 'ar'],
    ['1200', 'Inventory Asset', 'asset', 'inventory'],
    ['2000', 'Accounts Payable', 'liability', 'ap'],
    ['3000', 'Owner Equity', 'equity', 'equity'],
    ['4000', 'Sales Revenue', 'revenue', 'revenue'],
    ['5000', 'Cost of Goods Sold', 'expense', 'cogs'],
    ['6000', 'Operating Expenses', 'expense', 'opex'],
    ['6100', 'Rent Expense', 'expense', 'opex'],
    ['6200', 'Utilities Expense', 'expense', 'opex'],
];
$accIds = [];
foreach ($coa as $a) {
    $accIds[$a[3] . '-' . $a[0]] = DB::insert('accounts', [
        'company_id' => $companyId, 'code' => $a[0], 'name' => $a[1],
        'account_type' => $a[2], 'account_subtype' => $a[3], 'is_system' => 1, 'is_active' => 1,
    ]);
}
$mmParent = DB::insert('accounts', [
    'company_id' => $companyId, 'code' => '1030', 'name' => 'Mobile Money',
    'account_type' => 'asset', 'account_subtype' => 'mobile', 'is_system' => 1, 'is_active' => 1,
]);
foreach ([['1031', 'EVC Plus'], ['1032', 'Zaad'], ['1033', 'Sahal']] as $child) {
    DB::insert('accounts', [
        'company_id' => $companyId, 'parent_id' => $mmParent, 'code' => $child[0], 'name' => $child[1],
        'account_type' => 'asset', 'account_subtype' => 'mobile', 'is_system' => 1, 'is_active' => 1,
    ]);
}
$cardParent = DB::insert('accounts', [
    'company_id' => $companyId, 'code' => '1040', 'name' => 'Card & Digital',
    'account_type' => 'asset', 'account_subtype' => 'card', 'is_system' => 1, 'is_active' => 1,
]);
DB::insert('accounts', [
    'company_id' => $companyId, 'parent_id' => $cardParent, 'code' => '1041', 'name' => 'Card Receivables',
    'account_type' => 'asset', 'account_subtype' => 'card', 'is_system' => 1, 'is_active' => 1,
]);
DB::insert('accounts', [
    'company_id' => $companyId, 'parent_id' => $cardParent, 'code' => '1051', 'name' => 'Digital Wallet',
    'account_type' => 'asset', 'account_subtype' => 'wallet', 'is_system' => 1, 'is_active' => 1,
]);

$products = [
    ['RICE-25', '100001', 'Rice 25kg', 'stock', $catDry, $brandA, $uPcs, $tax0, 18, 24, 22, 10, 200, 20],
    ['OIL-1L', '100002', 'Cooking Oil 1L', 'stock', $catDry, $brandA, $uPcs, $tax5, 1.8, 2.6, 2.2, 24, 400, 48],
    ['SUGAR-1', '100003', 'Sugar 1kg', 'stock', $catDry, $brandB, $uPcs, $tax0, 0.9, 1.3, 1.1, 24, 300, 48],
    ['WATER-6', '100004', 'Water 6x1.5L', 'stock', $catBev, $brandB, $uPcs, $tax0, 1.2, 2.0, 1.6, 12, 200, 24],
    ['SODA-CAN', '100005', 'Soda Can', 'stock', $catBev, $brandA, $uPcs, $tax5, 0.35, 0.7, 0.5, 48, 800, 96],
    ['PHONE-A1', '200001', 'Sahal Phone A1', 'stock', $catElec, $brandB, $uPcs, $tax5, 85, 120, 105, 2, 30, 4],
    ['DELIVERY', null, 'Delivery Service', 'service', $catSvc, null, $uPcs, $tax0, 0, 5, 5, 0, 0, 0],
    ['BUNDLE-T', '300001', 'Tea Bundle', 'bundle', $catFood, $brandA, $uPcs, $tax0, 0, 8, 7, 0, 0, 0],
];
$pids = [];
foreach ($products as $p) {
    $pids[$p[0]] = DB::insert('products', [
        'company_id' => $companyId, 'sku' => $p[0], 'barcode' => $p[1], 'name' => $p[2],
        'product_type' => $p[3], 'category_id' => $p[4], 'brand_id' => $p[5], 'unit_id' => $p[6], 'tax_id' => $p[7],
        'cost_price' => $p[8], 'sale_price' => $p[9], 'wholesale_price' => $p[10],
        'min_qty' => $p[11], 'max_qty' => $p[12], 'reorder_qty' => $p[13],
        'status' => 'active', 'created_by' => $userIds['admin'],
    ]);
}
DB::insert('product_units', ['product_id' => $pids['SODA-CAN'], 'unit_id' => $uCtn, 'factor' => 24, 'is_purchase' => 1, 'is_sale' => 1]);
DB::insert('product_bundle_items', ['bundle_product_id' => $pids['BUNDLE-T'], 'item_product_id' => $pids['SUGAR-1'], 'quantity' => 2]);

$custWalk = DB::insert('customers', ['company_id' => $companyId, 'code' => 'WALK', 'name' => 'Walk-in Customer', 'credit_limit' => 0, 'payment_term_id' => $termCash, 'opening_balance' => 0, 'current_balance' => 0, 'status' => 'active']);
$custA = DB::insert('customers', ['company_id' => $companyId, 'code' => 'C-100', 'name' => 'Barwaaqo Mini Market', 'phone' => '063111222', 'credit_limit' => 2000, 'payment_term_id' => $term30, 'opening_balance' => 0, 'current_balance' => 0, 'status' => 'active']);
$custB = DB::insert('customers', ['company_id' => $companyId, 'code' => 'C-101', 'name' => 'Coastal Grocers', 'phone' => '063333444', 'credit_limit' => 1500, 'payment_term_id' => $term30, 'opening_balance' => 0, 'current_balance' => 0, 'status' => 'active']);

$supA = DB::insert('suppliers', ['company_id' => $companyId, 'code' => 'S-10', 'name' => 'Red Sea Foods Ltd', 'phone' => '063555666', 'credit_limit' => 10000, 'payment_term_id' => $term30, 'opening_balance' => 0, 'current_balance' => 0, 'status' => 'active']);
$supB = DB::insert('suppliers', ['company_id' => $companyId, 'code' => 'S-11', 'name' => 'Horn Electronics', 'phone' => '063777888', 'credit_limit' => 8000, 'payment_term_id' => $term30, 'opening_balance' => 0, 'current_balance' => 0, 'status' => 'active']);
DB::insert('product_suppliers', ['product_id' => $pids['RICE-25'], 'supplier_id' => $supA, 'is_preferred' => 1, 'last_cost' => 18]);
DB::insert('product_suppliers', ['product_id' => $pids['PHONE-A1'], 'supplier_id' => $supB, 'is_preferred' => 1, 'last_cost' => 85]);

$seq = [
    ['PR', 'PR-', 3], ['PO', 'PO-', 3], ['GRN', 'GRN-', 3], ['PI', 'PI-', 3],
    ['QT', 'QT-', 2], ['SO', 'SO-', 2], ['DN', 'DN-', 2], ['SI', 'INV-', 4],
    ['PAY', 'PAY-', 3], ['JE', 'JE-', 6], ['TR', 'TR-', 2], ['ADJ', 'ADJ-', 2],
    ['CNT', 'CNT-', 2], ['EXP', 'EXP-', 2], ['PRT', 'PRT-', 1], ['SRT', 'SRT-', 1],
];
foreach ($seq as $s) {
    DB::insert('document_sequences', ['company_id' => $companyId, 'doc_type' => $s[0], 'prefix' => $s[1], 'next_number' => $s[2], 'padding' => 5]);
}

$adminId = $userIds['admin'];

$poId = DB::insert('purchase_orders', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain, 'supplier_id' => $supA,
    'po_no' => 'PO-00001', 'po_date' => date('Y-m-d', strtotime('-10 days')), 'status' => 'received',
    'subtotal' => 1260, 'tax_amount' => 9, 'discount_amount' => 0, 'total_amount' => 1269,
    'approved_by' => $adminId, 'approved_at' => $now, 'created_by' => $adminId,
]);
$poi1 = DB::insert('purchase_order_items', ['purchase_order_id' => $poId, 'product_id' => $pids['RICE-25'], 'unit_id' => $uPcs, 'quantity' => 40, 'qty_received' => 40, 'unit_cost' => 18, 'tax_rate' => 0, 'line_total' => 720]);
$poi2 = DB::insert('purchase_order_items', ['purchase_order_id' => $poId, 'product_id' => $pids['OIL-1L'], 'unit_id' => $uPcs, 'quantity' => 100, 'qty_received' => 100, 'unit_cost' => 1.8, 'tax_rate' => 5, 'line_total' => 189]);
$poi3 = DB::insert('purchase_order_items', ['purchase_order_id' => $poId, 'product_id' => $pids['SUGAR-1'], 'unit_id' => $uPcs, 'quantity' => 80, 'qty_received' => 80, 'unit_cost' => 0.9, 'tax_rate' => 0, 'line_total' => 72]);
$poi4 = DB::insert('purchase_order_items', ['purchase_order_id' => $poId, 'product_id' => $pids['SODA-CAN'], 'unit_id' => $uCtn, 'quantity' => 10, 'qty_received' => 10, 'unit_cost' => 8.4, 'tax_rate' => 5, 'line_total' => 88.2]);

$grnId = DB::insert('goods_receipts', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain, 'purchase_order_id' => $poId, 'supplier_id' => $supA,
    'grn_no' => 'GRN-00001', 'grn_date' => date('Y-m-d', strtotime('-9 days')), 'status' => 'posted',
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('goods_receipt_items', ['goods_receipt_id' => $grnId, 'purchase_order_item_id' => $poi1, 'product_id' => $pids['RICE-25'], 'unit_id' => $uPcs, 'quantity' => 40, 'unit_cost' => 18]);
DB::insert('goods_receipt_items', ['goods_receipt_id' => $grnId, 'purchase_order_item_id' => $poi2, 'product_id' => $pids['OIL-1L'], 'unit_id' => $uPcs, 'quantity' => 100, 'unit_cost' => 1.8]);
DB::insert('goods_receipt_items', ['goods_receipt_id' => $grnId, 'purchase_order_item_id' => $poi3, 'product_id' => $pids['SUGAR-1'], 'unit_id' => $uPcs, 'quantity' => 80, 'unit_cost' => 0.9]);
DB::insert('goods_receipt_items', ['goods_receipt_id' => $grnId, 'purchase_order_item_id' => $poi4, 'product_id' => $pids['SODA-CAN'], 'unit_id' => $uCtn, 'quantity' => 10, 'unit_cost' => 8.4]);

$recv = [
    [$pids['RICE-25'], 40, 18],
    [$pids['OIL-1L'], 100, 1.8],
    [$pids['SUGAR-1'], 80, 0.9],
    [$pids['SODA-CAN'], 240, 0.35],
    [$pids['WATER-6'], 60, 1.2],
    [$pids['PHONE-A1'], 12, 85],
];
foreach ($recv as $r) {
    $sb = DB::insert('stock_balances', [
        'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain,
        'product_id' => $r[0], 'quantity' => $r[1], 'reserved_quantity' => 0, 'available_quantity' => $r[1], 'avg_cost' => $r[2],
    ]);
    DB::insert('inventory_transactions', [
        'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain, 'product_id' => $r[0],
        'txn_type' => 'receive', 'qty_in' => $r[1], 'qty_out' => 0, 'quantity' => $r[1],
        'qty_before' => 0, 'qty_after' => $r[1], 'unit_cost' => $r[2], 'total_cost' => $r[1] * $r[2],
        'reference_type' => 'goods_receipt', 'reference_id' => $grnId, 'reference_no' => 'GRN-00001', 'created_by' => $adminId,
    ]);
}
DB::insert('stock_balances', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locPos,
    'product_id' => $pids['OIL-1L'], 'quantity' => 20, 'reserved_quantity' => 0, 'available_quantity' => 20, 'avg_cost' => 1.8,
]);
DB::insert('inventory_transactions', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locPos, 'product_id' => $pids['OIL-1L'],
    'txn_type' => 'transfer_in', 'qty_in' => 20, 'qty_out' => 0, 'quantity' => 20,
    'qty_before' => 0, 'qty_after' => 20, 'unit_cost' => 1.8, 'total_cost' => 36,
    'reference_type' => 'opening', 'reference_no' => 'OPEN', 'created_by' => $adminId,
]);

$piId = DB::insert('purchase_invoices', [
    'company_id' => $companyId, 'branch_id' => $hq, 'supplier_id' => $supA, 'purchase_order_id' => $poId, 'goods_receipt_id' => $grnId,
    'invoice_no' => 'PI-00001', 'supplier_invoice_no' => 'RSF-8891', 'invoice_date' => date('Y-m-d', strtotime('-8 days')),
    'due_date' => date('Y-m-d', strtotime('+22 days')), 'status' => 'partial',
    'subtotal' => 1260, 'tax_amount' => 9, 'total_amount' => 1269, 'paid_amount' => 500,
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('purchase_invoice_items', ['purchase_invoice_id' => $piId, 'product_id' => $pids['RICE-25'], 'unit_id' => $uPcs, 'quantity' => 40, 'unit_cost' => 18, 'line_total' => 720]);
DB::update('suppliers', ['current_balance' => 769], 'id = ?', [$supA]);

$si1 = DB::insert('sales_invoices', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locPos, 'customer_id' => $custWalk,
    'invoice_no' => 'INV-00001', 'invoice_date' => date('Y-m-d', strtotime('-3 days')), 'invoice_type' => 'pos',
    'status' => 'paid', 'subtotal' => 52, 'tax_amount' => 1.3, 'discount_amount' => 0, 'total_amount' => 53.3,
    'paid_amount' => 53.3, 'cogs_amount' => 36, 'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('sales_invoice_items', ['sales_invoice_id' => $si1, 'product_id' => $pids['OIL-1L'], 'unit_id' => $uPcs, 'quantity' => 10, 'unit_price' => 2.6, 'unit_cost' => 1.8, 'tax_rate' => 5, 'line_total' => 27.3]);
DB::insert('sales_invoice_items', ['sales_invoice_id' => $si1, 'product_id' => $pids['SUGAR-1'], 'unit_id' => $uPcs, 'quantity' => 20, 'unit_price' => 1.3, 'unit_cost' => 0.9, 'tax_rate' => 0, 'line_total' => 26]);

$si2 = DB::insert('sales_invoices', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain, 'customer_id' => $custA,
    'invoice_no' => 'INV-00002', 'invoice_date' => date('Y-m-d', strtotime('-1 day')), 'invoice_type' => 'standard',
    'status' => 'posted', 'subtotal' => 240, 'tax_amount' => 0, 'discount_amount' => 0, 'total_amount' => 240,
    'paid_amount' => 0, 'cogs_amount' => 180, 'due_date' => date('Y-m-d', strtotime('+29 days')),
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('sales_invoice_items', ['sales_invoice_id' => $si2, 'product_id' => $pids['RICE-25'], 'unit_id' => $uPcs, 'quantity' => 10, 'unit_price' => 24, 'unit_cost' => 18, 'line_total' => 240]);
DB::update('customers', ['current_balance' => 240], 'id = ?', [$custA]);

// Reduce stock for the two sales
DB::update('stock_balances', ['quantity' => 20, 'available_quantity' => 20], 'location_id = ? AND product_id = ?', [$locPos, $pids['OIL-1L']]);
DB::update('stock_balances', ['quantity' => 60, 'available_quantity' => 60], 'location_id = ? AND product_id = ?', [$locMain, $pids['SUGAR-1']]);
DB::update('stock_balances', ['quantity' => 30, 'available_quantity' => 30], 'location_id = ? AND product_id = ?', [$locMain, $pids['RICE-25']]);
DB::insert('inventory_transactions', [
    'company_id' => $companyId, 'branch_id' => $hq, 'location_id' => $locMain, 'product_id' => $pids['RICE-25'],
    'txn_type' => 'issue', 'qty_in' => 0, 'qty_out' => 10, 'quantity' => -10,
    'qty_before' => 40, 'qty_after' => 30, 'unit_cost' => 18, 'total_cost' => 180,
    'reference_type' => 'sales_invoice', 'reference_id' => $si2, 'reference_no' => 'INV-00002', 'created_by' => $adminId,
]);

$je1 = DB::insert('journal_entries', [
    'company_id' => $companyId, 'branch_id' => $hq, 'entry_no' => 'JE-00001', 'entry_date' => date('Y-m-d', strtotime('-8 days')),
    'reference_type' => 'purchase_invoice', 'reference_id' => $piId, 'reference_no' => 'PI-00001',
    'memo' => 'Purchase invoice PI-00001', 'status' => 'posted', 'total_debit' => 1269, 'total_credit' => 1269,
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('journal_lines', ['journal_entry_id' => $je1, 'account_id' => $accIds['inventory-1200'], 'debit' => 1269, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je1, 'account_id' => $accIds['ap-2000'], 'debit' => 0, 'credit' => 1269]);
DB::update('purchase_invoices', ['journal_entry_id' => $je1], 'id = ?', [$piId]);

$je2 = DB::insert('journal_entries', [
    'company_id' => $companyId, 'branch_id' => $hq, 'entry_no' => 'JE-00002', 'entry_date' => date('Y-m-d', strtotime('-3 days')),
    'reference_type' => 'sales_invoice', 'reference_id' => $si1, 'reference_no' => 'INV-00001',
    'memo' => 'POS INV-00001', 'status' => 'posted', 'total_debit' => 89.3, 'total_credit' => 89.3,
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('journal_lines', ['journal_entry_id' => $je2, 'account_id' => $accIds['cash-1000'], 'debit' => 53.3, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je2, 'account_id' => $accIds['revenue-4000'], 'debit' => 0, 'credit' => 53.3]);
DB::insert('journal_lines', ['journal_entry_id' => $je2, 'account_id' => $accIds['cogs-5000'], 'debit' => 36, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je2, 'account_id' => $accIds['inventory-1200'], 'debit' => 0, 'credit' => 36]);
DB::update('sales_invoices', ['journal_entry_id' => $je2], 'id = ?', [$si1]);

$je3 = DB::insert('journal_entries', [
    'company_id' => $companyId, 'branch_id' => $hq, 'entry_no' => 'JE-00003', 'entry_date' => date('Y-m-d', strtotime('-1 day')),
    'reference_type' => 'sales_invoice', 'reference_id' => $si2, 'reference_no' => 'INV-00002',
    'memo' => 'Credit sale INV-00002', 'status' => 'posted', 'total_debit' => 420, 'total_credit' => 420,
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('journal_lines', ['journal_entry_id' => $je3, 'account_id' => $accIds['ar-1100'], 'debit' => 240, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je3, 'account_id' => $accIds['revenue-4000'], 'debit' => 0, 'credit' => 240]);
DB::insert('journal_lines', ['journal_entry_id' => $je3, 'account_id' => $accIds['cogs-5000'], 'debit' => 180, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je3, 'account_id' => $accIds['inventory-1200'], 'debit' => 0, 'credit' => 180]);
DB::update('sales_invoices', ['journal_entry_id' => $je3], 'id = ?', [$si2]);

$payId = DB::insert('payments', [
    'company_id' => $companyId, 'branch_id' => $hq, 'payment_no' => 'PAY-00001',
    'payment_date' => date('Y-m-d', strtotime('-5 days')), 'party_type' => 'supplier', 'supplier_id' => $supA,
    'payment_method_id' => $pmBank, 'amount' => 500, 'allocated_amount' => 500, 'direction' => 'out', 'status' => 'posted',
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('payment_allocations', ['payment_id' => $payId, 'invoice_type' => 'purchase', 'purchase_invoice_id' => $piId, 'amount' => 500]);
$je4 = DB::insert('journal_entries', [
    'company_id' => $companyId, 'branch_id' => $hq, 'entry_no' => 'JE-00004', 'entry_date' => date('Y-m-d', strtotime('-5 days')),
    'reference_type' => 'payment', 'reference_id' => $payId, 'reference_no' => 'PAY-00001',
    'memo' => 'Supplier payment', 'status' => 'posted', 'total_debit' => 500, 'total_credit' => 500,
    'posted_by' => $adminId, 'posted_at' => $now, 'created_by' => $adminId,
]);
DB::insert('journal_lines', ['journal_entry_id' => $je4, 'account_id' => $accIds['ap-2000'], 'debit' => 500, 'credit' => 0]);
DB::insert('journal_lines', ['journal_entry_id' => $je4, 'account_id' => $accIds['bank-1010'], 'debit' => 0, 'credit' => 500]);
DB::update('payments', ['journal_entry_id' => $je4], 'id = ?', [$payId]);

$trId = DB::insert('stock_transfers', [
    'company_id' => $companyId, 'transfer_no' => 'TR-00001',
    'from_branch_id' => $hq, 'from_location_id' => $locMain, 'to_branch_id' => $brB, 'to_location_id' => $locBer,
    'transfer_date' => date('Y-m-d'), 'status' => 'approved', 'created_by' => $adminId,
    'approved_by' => $adminId, 'approved_at' => $now,
]);
DB::insert('stock_transfer_items', ['stock_transfer_id' => $trId, 'product_id' => $pids['WATER-6'], 'unit_id' => $uPcs, 'quantity' => 12, 'qty_shipped' => 0, 'qty_received' => 0]);

DB::insert('notifications', [
    'company_id' => $companyId, 'user_id' => null, 'n_type' => 'po_approved',
    'title' => 'Welcome', 'message' => 'Sample company, stock, invoices, and journals are ready.',
]);
DB::insert('settings', ['company_id' => $companyId, 'setting_key' => 'invoice_footer', 'setting_value' => 'Thank you for your business.']);
DB::insert('settings', ['company_id' => $companyId, 'setting_key' => 'pos_default_customer', 'setting_value' => (string) $custWalk]);

$pdo->exec('SET FOREIGN_KEY_CHECKS=1');
fwrite(STDOUT, "Seed completed for company HORIZON.\n");
fwrite(STDOUT, "Demo users (see README): admin / Admin@123\n");
