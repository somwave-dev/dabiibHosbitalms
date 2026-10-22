<?php

class PrivilegeService
{
    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        $tbl = DB::fetch("SHOW TABLES LIKE 'user_permissions'");
        if (!$tbl) {
            DB::execute(
                'CREATE TABLE user_permissions (
                    user_id BIGINT UNSIGNED NOT NULL,
                    permission_id BIGINT UNSIGNED NOT NULL,
                    PRIMARY KEY (user_id, permission_id),
                    KEY idx_up_permission (permission_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
            );
        }
        $col = DB::fetch("SHOW COLUMNS FROM users LIKE 'privilege_mode'");
        if (!$col) {
            DB::execute("ALTER TABLE users ADD COLUMN privilege_mode VARCHAR(20) NOT NULL DEFAULT 'role' AFTER status");
        }
        self::ensureCatalog();
    }

    public static function catalog(): array
    {
        return [
            self::dashboardPrivilegeBoard(),
            [
                'key' => 'medicines',
                'title' => 'Medicines',
                'icon' => 'capsule',
                'crud' => [
                    'view' => 'products.view',
                    'insert' => 'products.create',
                    'update' => 'products.update',
                    'delete' => 'products.delete',
                ],
            ],
            [
                'key' => 'products',
                'title' => 'Products',
                'icon' => 'tags',
                'crud' => [
                    'view' => 'products.view',
                    'insert' => 'products.create',
                    'update' => 'products.update',
                    'delete' => 'products.delete',
                ],
            ],
            [
                'key' => 'inventory',
                'title' => 'Inventory',
                'icon' => 'box-seam',
                'wide' => true,
                'crud' => [
                    'view' => 'inventory.view',
                ],
                'extra' => [
                    ['code' => 'inventory.approve', 'label' => 'Approve'],
                ],
                'tabs' => [
                    self::tab('inventory.tab.stock', 'Overview'),
                    self::tab('inventory.tab.ledger', 'Ledger'),
                    self::tab('inventory.tab.valuation', 'Valuation'),
                    self::tab('inventory.tab.low', 'Low stock'),
                    self::tab('inventory.tab.variants', 'Size / colour'),
                    self::tab('inventory.tab.transfers', 'Transfers', ['insert', 'update', 'delete']),
                    self::tab('inventory.tab.adjustments', 'Adjustments', ['insert', 'update', 'delete']),
                    self::tab('inventory.tab.counts', 'Stock counts', ['insert', 'update', 'delete']),
                ],
            ],
            [
                'key' => 'purchases',
                'title' => 'Purchasing',
                'icon' => 'bag-check',
                'crud' => [
                    'view' => 'purchases.view',
                ],
                'extra' => [
                    ['code' => 'purchases.approve', 'label' => 'Approve'],
                    ['code' => 'purchases.receive', 'label' => 'Receive'],
                ],
                'tabs' => [
                    self::tab('purchases.tab.requests', 'PR', ['insert', 'update', 'delete']),
                    self::tab('purchases.tab.orders', 'PO', ['insert', 'update', 'delete']),
                    self::tab('purchases.tab.receipts', 'GRN', ['insert', 'update', 'delete']),
                    self::tab('purchases.tab.invoices', 'Invoices', ['insert', 'update', 'delete']),
                    self::tab('purchases.tab.returns', 'Returns', ['insert', 'update', 'delete']),
                ],
            ],
            [
                'key' => 'sales',
                'title' => 'Sales',
                'icon' => 'receipt',
                'crud' => [
                    'view' => 'sales.view',
                ],
                'extra' => [
                    ['code' => 'sales.approve', 'label' => 'Approve'],
                    ['code' => 'sales.deliver', 'label' => 'Deliver'],
                    ['code' => 'pos.use', 'label' => 'POS'],
                ],
                'tabs' => [
                    self::tab('sales.tab.quotations', 'Quotations', ['insert', 'update', 'delete']),
                    self::tab('sales.tab.invoices', 'Invoices', ['insert', 'update', 'delete']),
                    self::tab('sales.tab.returns', 'Returns', ['insert', 'update', 'delete']),
                ],
            ],
            [
                'key' => 'pos',
                'title' => 'POS',
                'icon' => 'shop',
                'crud' => ['view' => 'pos.use'],
            ],
            [
                'key' => 'customers',
                'title' => 'Patients (billing)',
                'icon' => 'people',
                'crud' => [
                    'view' => 'customers.view',
                    'insert' => 'customers.create',
                    'update' => 'customers.update',
                    'delete' => 'customers.delete',
                ],
            ],
            [
                'key' => 'suppliers',
                'title' => 'Suppliers',
                'icon' => 'truck',
                'crud' => [
                    'view' => 'suppliers.view',
                    'insert' => 'suppliers.create',
                    'update' => 'suppliers.update',
                    'delete' => 'suppliers.delete',
                ],
            ],
            [
                'key' => 'employees',
                'title' => 'Employees',
                'icon' => 'person-badge',
                'crud' => [
                    'view' => 'employees.view',
                    'insert' => 'employees.create',
                    'update' => 'employees.update',
                    'delete' => 'employees.delete',
                ],
            ],
            [
                'key' => 'patients',
                'title' => 'Patients',
                'icon' => 'person-vcard',
                'crud' => [
                    'view' => 'patients.view',
                    'insert' => 'patients.create',
                    'update' => 'patients.update',
                    'delete' => 'patients.delete',
                ],
            ],
            [
                'key' => 'doctors',
                'title' => 'Doctors',
                'icon' => 'clipboard-pulse',
                'crud' => [
                    'view' => 'doctors.view',
                    'insert' => 'doctors.manage',
                    'update' => 'doctors.manage',
                    'delete' => 'doctors.manage',
                ],
            ],
            [
                'key' => 'appointments',
                'title' => 'Appointments',
                'icon' => 'calendar-check',
                'crud' => [
                    'view' => 'appointments.view',
                    'insert' => 'appointments.manage',
                    'update' => 'appointments.manage',
                    'delete' => 'appointments.manage',
                ],
            ],
            [
                'key' => 'visits',
                'title' => 'Visits & Consultations',
                'icon' => 'heart-pulse',
                'crud' => [
                    'view' => 'visits.view',
                ],
                'extra' => [
                    ['code' => 'visits.consult', 'label' => 'Open consultations'],
                    ['code' => 'visits.discount', 'label' => 'Discount consultation fees'],
                ],
            ],
            [
                'key' => 'prescriptions',
                'title' => 'Prescriptions',
                'icon' => 'prescription',
                'crud' => [
                    'view' => 'prescriptions.view',
                    'insert' => 'prescriptions.create',
                ],
            ],
            [
                'key' => 'pharmacy',
                'title' => 'Pharmacy',
                'icon' => 'capsule-pill',
                'crud' => [
                    'view' => 'pharmacy.view',
                ],
                'extra' => [
                    ['code' => 'pharmacy.dispense', 'label' => 'Dispense medicines'],
                ],
            ],
            [
                'key' => 'laboratory',
                'title' => 'Laboratory',
                'icon' => 'thermometer',
                'crud' => [
                    'view' => 'laborders.view',
                    'insert' => 'laborders.create',
                    'update' => 'labtests.manage',
                ],
                'extra' => [
                    ['code' => 'labtests.view', 'label' => 'View test catalog'],
                    ['code' => 'laborders.process', 'label' => 'Process samples & results'],
                    ['code' => 'laborders.discount', 'label' => 'Apply order discounts'],
                    ['code' => 'laborders.override', 'label' => 'Override finished tests'],
                ],
            ],
            [
                'key' => 'accounting',
                'title' => 'Accounting',
                'icon' => 'journal-text',
                'crud' => [
                    'view' => 'accounting.view',
                ],
                'extra' => [
                    ['code' => 'payments.manage', 'label' => 'Payments'],
                    ['code' => 'expenses.manage', 'label' => 'Expenses'],
                    ['code' => 'other_receipts.manage', 'label' => 'Other receipts'],
                    ['code' => 'reconciliation.view', 'label' => 'Reconciliation (sidebar)'],
                ],
                'tabs' => [
                    self::tab('accounting.tab.journals', 'Journals', ['insert', 'update', 'delete']),
                    self::tab('accounting.tab.accounts', 'Chart of accounts'),
                    self::tab('accounting.tab.payments', 'Payments', ['insert', 'update', 'delete']),
                    self::tab('accounting.tab.expenses', 'Expenses', ['insert', 'update', 'delete']),
                    self::tab('accounting.tab.other_receipts', 'Other receipts', ['insert', 'update', 'delete']),
                    self::tab('accounting.tab.money', 'Money accounts'),
                ],
            ],
            [
                'key' => 'money',
                'title' => 'Money accounts',
                'icon' => 'safe2',
                'crud' => [
                    'view' => 'money.view',
                    'insert' => 'money.create',
                    'update' => 'money.update',
                    'delete' => 'money.delete',
                ],
                'tabs' => [
                    self::tab('money.tab.accounts', 'Accounts', ['insert', 'update', 'delete']),
                    self::tab('money.tab.transfers', 'Transfers', ['insert']),
                ],
            ],
            [
                'key' => 'reconciliation',
                'title' => 'Reconciliation',
                'icon' => 'shield-check',
                'crud' => ['view' => 'reconciliation.view'],
                'extra' => [
                    ['code' => 'reconciliation.repair', 'label' => 'Run integrity repairs'],
                ],
            ],
            [
                'key' => 'cash_closing',
                'title' => 'Cash closing',
                'icon' => 'cash-coin',
                'crud' => ['view' => 'cash_closing.view'],
            ],
            [
                'key' => 'statements',
                'title' => 'Statements',
                'icon' => 'journal-richtext',
                'crud' => ['view' => 'statements.view'],
            ],
            [
                'key' => 'daily_report',
                'title' => 'Daily report (menu)',
                'icon' => 'calendar-check',
                'crud' => ['view' => 'daily_report.view'],
            ],
            [
                'key' => 'users',
                'title' => 'Users',
                'icon' => 'person-gear',
                'crud' => [
                    'view' => 'users.manage',
                ],
                'extra' => [
                    ['code' => 'roles.manage', 'label' => 'Edit privileges'],
                ],
                'tabs' => [
                    self::tab('users.tab.users', 'Users', ['insert', 'update', 'delete']),
                    self::tab('users.tab.privileges', 'User privileges'),
                ],
            ],
            [
                'key' => 'reports',
                'title' => 'Reports',
                'icon' => 'graph-up',
                'wide' => true,
                'crud' => ['view' => 'reports.view'],
                'legacy_tabs' => [
                    ['code' => 'reports.tab.overview', 'label' => 'Overview'],
                    ['code' => 'reports.tab.financial', 'label' => 'Financial reports (legacy)'],
                    ['code' => 'reports.tab.finance', 'label' => 'Finance'],
                    ['code' => 'reports.tab.sales', 'label' => 'Sales'],
                    ['code' => 'reports.tab.purchases', 'label' => 'Purchases'],
                    ['code' => 'reports.tab.ledger', 'label' => 'Accounting / General ledger'],
                    ['code' => 'reports.tab.receivables', 'label' => 'Receivables (legacy)'],
                    ['code' => 'reports.tab.customers', 'label' => 'Patients / Receivables'],
                    ['code' => 'reports.tab.payables', 'label' => 'Payables (legacy)'],
                    ['code' => 'reports.tab.suppliers', 'label' => 'Suppliers / Payables'],
                    ['code' => 'reports.tab.cash', 'label' => 'Cash & bank'],
                    ['code' => 'reports.tab.inventory', 'label' => 'Inventory'],
                    ['code' => 'reports.tab.medicines', 'label' => 'Medicines (legacy)'],
                    ['code' => 'reports.tab.products', 'label' => 'Products'],
                    ['code' => 'reports.tab.activity', 'label' => 'Activity log (legacy)'],
                    ['code' => 'reports.tab.audit', 'label' => 'Audit & activity'],
                    ['code' => 'reports.tab.tax_audit', 'label' => 'Tax & compliance (legacy)'],
                    ['code' => 'reports.tab.tax', 'label' => 'Tax & compliance'],
                ],
                'tab_groups' => self::reportTabGroups(),
            ],
            [
                'key' => 'import',
                'title' => 'Data import',
                'icon' => 'upload',
                'crud' => [
                    'view' => 'settings.manage',
                    'insert' => 'settings.manage',
                ],
            ],
            [
                'key' => 'alerts',
                'title' => 'Alerts',
                'icon' => 'bell',
                'crud' => ['view' => 'notifications.view'],
                'tabs' => [
                    ['code' => 'notifications.tab.all', 'label' => 'All'],
                    ['code' => 'notifications.tab.stock', 'label' => 'Stock'],
                    ['code' => 'notifications.tab.invoices', 'label' => 'Invoices'],
                    ['code' => 'notifications.tab.system', 'label' => 'System'],
                ],
            ],
            [
                'key' => 'settings',
                'title' => 'Settings',
                'icon' => 'gear',
                'crud' => [
                    'view' => 'settings.manage',
                    'update' => 'settings.manage',
                ],
                'extra' => [
                    ['code' => 'audit.view', 'label' => 'Audit log'],
                    ['code' => 'branches.view', 'label' => 'View branches'],
                    ['code' => 'branches.manage', 'label' => 'Manage branches'],
                    ['code' => 'locations.view', 'label' => 'View stores'],
                    ['code' => 'locations.manage', 'label' => 'Manage stores'],
                    ['code' => 'search.use', 'label' => 'Global search'],
                ],
                'tabs' => [
                    self::tab('settings.tab.brand', 'Brand', ['update']),
                    self::tab('settings.tab.logos', 'Logos', ['update']),
                    self::tab('settings.tab.clinic', 'Clinic', ['update']),
                    self::tab('settings.tab.org', 'Organization'),
                    self::tab('settings.tab.branches', 'Branches', ['insert', 'update', 'delete']),
                    self::tab('settings.tab.stores', 'Stores', ['insert', 'update', 'delete']),
                    self::tab('settings.tab.catalog', 'Catalog', ['insert', 'update', 'delete']),
                    self::tab('settings.tab.audit', 'Audit log'),
                    self::tab('settings.tab.database', 'Database', ['delete']),
                ],
            ],
        ];
    }

    /** Dashboard privilege board: quick buttons, KPI cards, link bars, charts, tables. */
    private static function dashboardPrivilegeBoard(): array
    {
        $cards = [
            ['code' => 'dashboard.card.clinic_patients', 'label' => 'Registered patients'],
            ['code' => 'dashboard.card.clinic_appointments', 'label' => 'Appointments today'],
            ['code' => 'dashboard.card.clinic_waiting', 'label' => 'Waiting now'],
            ['code' => 'dashboard.card.clinic_visits', 'label' => 'Visits completed'],
            ['code' => 'dashboard.card.clinic_rx', 'label' => 'Rx to dispense'],
            ['code' => 'dashboard.card.clinic_lab', 'label' => 'Lab pending'],
            ['code' => 'dashboard.card.near_expiry', 'label' => 'Near expiry'],
            ['code' => 'dashboard.card.sales', 'label' => 'Clinic sales'],
            ['code' => 'dashboard.card.stock', 'label' => 'Medicine stock value'],
            ['code' => 'dashboard.card.inventory_qty', 'label' => 'Inventory qty'],
            ['code' => 'dashboard.card.low_stock', 'label' => 'Low / out'],
            ['code' => 'dashboard.card.receivables', 'label' => 'Patient receivables'],
            ['code' => 'dashboard.card.patient_balances', 'label' => 'Patient balances'],
            ['code' => 'dashboard.card.unpaid_invoices', 'label' => 'Unpaid invoices'],
            ['code' => 'dashboard.card.overdue_ar', 'label' => 'Overdue AR'],
            ['code' => 'dashboard.card.cash', 'label' => 'Cash balance'],
            ['code' => 'dashboard.card.invoices_count', 'label' => 'Invoices'],
            ['code' => 'dashboard.card.paid_sales', 'label' => 'Paid sales'],
            ['code' => 'dashboard.card.returns', 'label' => 'Returns'],
            ['code' => 'dashboard.card.cogs', 'label' => 'COGS'],
            ['code' => 'dashboard.card.profit', 'label' => 'Gross profit'],
            ['code' => 'dashboard.card.purchases', 'label' => 'Purchases'],
            ['code' => 'dashboard.card.payables', 'label' => 'Payables'],
            ['code' => 'dashboard.card.suppliers_count', 'label' => 'Suppliers'],
            ['code' => 'dashboard.card.supplier_balances', 'label' => 'Supplier total'],
            ['code' => 'dashboard.card.overdue_ap', 'label' => 'Overdue AP'],
            ['code' => 'dashboard.card.open_po', 'label' => 'Bar: Open POs'],
            ['code' => 'dashboard.card.open_so', 'label' => 'Bar: Open orders'],
            ['code' => 'dashboard.card.products_on_hand', 'label' => 'Bar: Medicines on hand'],
            ['code' => 'dashboard.card.pending_transfers', 'label' => 'Bar: Transfers'],
            ['code' => 'dashboard.card.today_schedule', 'label' => "Panel: Today's schedule"],
            ['code' => 'dashboard.card.sales_chart', 'label' => 'Chart: Sales & profit'],
            ['code' => 'dashboard.card.purchases_chart', 'label' => 'Chart: Purchases'],
            ['code' => 'dashboard.card.branch_chart', 'label' => 'Chart: Sales by branch'],
            ['code' => 'dashboard.card.top_products', 'label' => 'Chart: Top medicines'],
            ['code' => 'dashboard.card.category_stock', 'label' => 'Chart: Stock by category'],
            ['code' => 'dashboard.card.recent_invoices', 'label' => 'Table: Recent invoices'],
            ['code' => 'dashboard.card.low_table', 'label' => 'Table: Low stock'],
            ['code' => 'dashboard.card.top_customers', 'label' => 'Table: Top patients'],
            ['code' => 'dashboard.card.recent_payments', 'label' => 'Table: Recent payments'],
            ['code' => 'dashboard.card.audit_log', 'label' => 'Table: Audit log'],
            ['code' => 'dashboard.card.visits_today', 'label' => "Today's visits"],
            ['code' => 'dashboard.card.appointments_total', 'label' => 'Total appointments'],
            ['code' => 'dashboard.card.appointments_completed', 'label' => 'Completed appointments'],
            ['code' => 'dashboard.card.doctors_total', 'label' => 'Total doctors'],
            ['code' => 'dashboard.card.doctors_active', 'label' => 'Active doctors today'],
            ['code' => 'dashboard.card.staff_total', 'label' => 'Total staff'],
            ['code' => 'dashboard.card.stock_items', 'label' => 'Stock items'],
            ['code' => 'dashboard.card.expired_drugs', 'label' => 'Expired drugs'],
            ['code' => 'dashboard.card.lab_today', 'label' => "Lab tests today"],
            ['code' => 'dashboard.card.revenue_today', 'label' => "Today's revenue"],
            ['code' => 'dashboard.card.payments_today', 'label' => "Today's payments"],
            ['code' => 'dashboard.card.expenses_month', 'label' => 'Total expenses (month)'],
            ['code' => 'dashboard.card.pending_approvals', 'label' => 'Pending approvals'],
            ['code' => 'dashboard.card.flow_chart', 'label' => 'Chart: Patient flow'],
            ['code' => 'dashboard.card.profit_chart', 'label' => 'Chart: Monthly profit/loss'],
            ['code' => 'dashboard.card.demographics_chart', 'label' => 'Chart: Patient demographics'],
            ['code' => 'dashboard.card.invoice_status_chart', 'label' => 'Chart: Invoice distribution'],
            ['code' => 'dashboard.card.latest_charges', 'label' => 'Table: Latest charges'],
            ['code' => 'dashboard.card.recent_appointments', 'label' => 'Table: Recent appointments'],
        ];
        return [
            'key' => 'dashboard',
            'title' => 'Dashboard',
            'icon' => 'speedometer2',
            'wide' => true,
            'crud' => ['view' => 'dashboard.view'],
            'extra' => [
                ['code' => 'dashboard.action.patient', 'label' => 'Button: Patient'],
                ['code' => 'dashboard.action.appointment', 'label' => 'Button: Appointment'],
                ['code' => 'dashboard.action.pharmacy', 'label' => 'Button: Pharmacy'],
                ['code' => 'dashboard.action.invoice', 'label' => 'Button: Invoice'],
                ['code' => 'dashboard.action.pos', 'label' => 'Button: POS'],
            ],
            'card_groups' => [
                [
                    'label' => 'Clinic & pharmacy KPI cards',
                    'codes' => [
                        'dashboard.card.clinic_patients', 'dashboard.card.clinic_appointments',
                        'dashboard.card.clinic_waiting', 'dashboard.card.clinic_visits',
                        'dashboard.card.clinic_rx', 'dashboard.card.clinic_lab',
                        'dashboard.card.near_expiry', 'dashboard.card.sales', 'dashboard.card.stock',
                        'dashboard.card.inventory_qty', 'dashboard.card.low_stock',
                        'dashboard.card.receivables', 'dashboard.card.patient_balances',
                        'dashboard.card.unpaid_invoices', 'dashboard.card.overdue_ar',
                        'dashboard.card.cash', 'dashboard.card.invoices_count',
                        'dashboard.card.paid_sales', 'dashboard.card.returns',
                        'dashboard.card.cogs', 'dashboard.card.profit',
                    ],
                ],
                [
                    'label' => 'Supplier KPI cards',
                    'codes' => [
                        'dashboard.card.purchases', 'dashboard.card.payables',
                        'dashboard.card.suppliers_count', 'dashboard.card.supplier_balances',
                        'dashboard.card.overdue_ap',
                    ],
                ],
                [
                    'label' => 'Quick link bars (bottom row)',
                    'codes' => [
                        'dashboard.card.open_po', 'dashboard.card.open_so',
                        'dashboard.card.products_on_hand', 'dashboard.card.pending_transfers',
                    ],
                ],
                [
                    'label' => 'Charts & panels',
                    'codes' => [
                        'dashboard.card.today_schedule', 'dashboard.card.sales_chart',
                        'dashboard.card.purchases_chart', 'dashboard.card.branch_chart',
                        'dashboard.card.top_products', 'dashboard.card.category_stock',
                        'dashboard.card.flow_chart', 'dashboard.card.profit_chart',
                        'dashboard.card.demographics_chart', 'dashboard.card.invoice_status_chart',
                    ],
                ],
                [
                    'label' => 'Tables',
                    'codes' => [
                        'dashboard.card.recent_invoices', 'dashboard.card.low_table',
                        'dashboard.card.top_customers', 'dashboard.card.recent_payments',
                        'dashboard.card.audit_log', 'dashboard.card.latest_charges',
                        'dashboard.card.recent_appointments',
                    ],
                ],
                [
                    'label' => 'Hospital KPI cards',
                    'codes' => [
                        'dashboard.card.visits_today', 'dashboard.card.appointments_total',
                        'dashboard.card.appointments_completed', 'dashboard.card.doctors_total',
                        'dashboard.card.doctors_active', 'dashboard.card.staff_total',
                        'dashboard.card.stock_items', 'dashboard.card.expired_drugs',
                        'dashboard.card.lab_today',
                    ],
                ],
                [
                    'label' => 'Finance & approvals KPI cards',
                    'codes' => [
                        'dashboard.card.revenue_today', 'dashboard.card.payments_today',
                        'dashboard.card.expenses_month', 'dashboard.card.pending_approvals',
                    ],
                ],
            ],
            'cards' => $cards,
        ];
    }

    public static function overview(): array
    {
        self::ensureSchema();
        $cid = Context::companyId();
        $users = DB::fetchAll(
            "SELECT u.id, u.username, u.full_name, u.status, u.privilege_mode,
                    e.first_name, e.last_name, e.employee_no
             FROM users u
             LEFT JOIN employees e ON e.id = u.employee_id
             WHERE u.company_id = ? AND u.archived_at IS NULL AND u.status = 'active'
             ORDER BY u.full_name, u.username",
            [$cid]
        );
        foreach ($users as &$u) {
            $name = trim(($u['first_name'] ?? '') . ' ' . ($u['last_name'] ?? ''));
            $u['display_name'] = $name !== '' ? $name : ($u['full_name'] ?: $u['username']);
            $u['label'] = ($u['employee_no'] ? $u['employee_no'] . ' — ' : '') . $u['display_name'] . ' (' . $u['username'] . ')';
        }
        unset($u);
        $assigned = array_values(array_filter($users, fn ($u) => ($u['privilege_mode'] ?? 'role') === 'custom'));
        return [
            'boards' => self::catalog(),
            'users' => $users,
            'assigned' => $assigned,
        ];
    }

    public static function forUser(int $userId): array
    {
        self::ensureSchema();
        $user = self::requireUser($userId);
        $authz = AuthorizationService::loadForUser($userId);
        $name = trim(($user['first_name'] ?? '') . ' ' . ($user['last_name'] ?? ''));
        return [
            'user' => [
                'id' => (int) $user['id'],
                'username' => $user['username'],
                'full_name' => $name !== '' ? $name : ($user['full_name'] ?: $user['username']),
                'privilege_mode' => $user['privilege_mode'] ?? 'role',
                'roles' => $authz['roles'],
            ],
            'granted' => $authz['permissions'],
            'boards' => self::catalog(),
        ];
    }

    public static function save(int $userId, array $codes): array
    {
        self::ensureSchema();
        AuthorizationService::requirePermission('roles.manage');
        self::requireUser($userId);
        $codes = array_values(array_unique(array_filter(array_map('strval', $codes))));
        $codes = self::withImpliedViews($codes);
        if ($userId === Context::userId() && !in_array('roles.manage', $codes, true) && !in_array('users.manage', $codes, true)) {
            throw new AppException('You cannot remove your own privilege to manage users', 422);
        }
        $ids = [];
        if ($codes) {
            $rows = DB::fetchAll(
                'SELECT id, code FROM permissions WHERE code IN (' . implode(',', array_fill(0, count($codes), '?')) . ')',
                $codes
            );
            $ids = array_map('intval', array_column($rows, 'id'));
        }
        DB::begin();
        try {
            DB::execute('DELETE FROM user_permissions WHERE user_id = ?', [$userId]);
            foreach ($ids as $pid) {
                DB::insert('user_permissions', ['user_id' => $userId, 'permission_id' => $pid]);
            }
            DB::update('users', ['privilege_mode' => 'custom'], 'id = ?', [$userId]);
            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            throw $e;
        }
        AuditService::log('UPDATE', 'user_privileges', $userId, null, ['permissions' => $codes]);
        return self::forUser($userId);
    }

    public static function codesForUser(int $userId): ?array
    {
        self::ensureSchema();
        $user = DB::fetch('SELECT privilege_mode FROM users WHERE id = ?', [$userId]);
        if (!$user || ($user['privilege_mode'] ?? 'role') !== 'custom') {
            return null;
        }
        $rows = DB::fetchAll(
            'SELECT p.code FROM permissions p
             INNER JOIN user_permissions up ON up.permission_id = p.id
             WHERE up.user_id = ?',
            [$userId]
        );
        return array_column($rows, 'code');
    }

    public static function tab(string $code, string $label, array $actions = []): array
    {
        $row = ['code' => $code, 'label' => $label];
        if (!$actions) {
            return $row;
        }
        $base = str_replace('.tab.', '.', $code);
        $verbs = ['insert' => 'create', 'update' => 'update', 'delete' => 'delete'];
        $row['actions'] = [];
        foreach ($actions as $action) {
            $verb = $verbs[$action] ?? $action;
            $row['actions'][] = [
                'code' => $base . '.' . $verb,
                'label' => ucfirst($action),
                'action' => $action,
            ];
        }
        return $row;
    }

    public static function boardActionCodes(array $board): array
    {
        $codes = [];
        foreach ($board['tabs'] ?? [] as $tab) {
            foreach ($tab['actions'] ?? [] as $act) {
                $codes[] = $act;
            }
        }
        return $codes;
    }

    public static function expandLegacyTabActions(array $set): array
    {
        $map = [
            'inventory.count' => ['inventory.counts.create', 'inventory.counts.update', 'inventory.counts.delete'],
            'inventory.adjust' => ['inventory.adjustments.create', 'inventory.adjustments.update', 'inventory.adjustments.delete'],
            'inventory.transfer' => ['inventory.transfers.create', 'inventory.transfers.update', 'inventory.transfers.delete'],
            'purchases.create' => [
                'purchases.requests.create', 'purchases.requests.update', 'purchases.requests.delete',
                'purchases.orders.create', 'purchases.orders.update', 'purchases.orders.delete',
                'purchases.receipts.create', 'purchases.receipts.update', 'purchases.receipts.delete',
            ],
            'purchases.invoice' => ['purchases.invoices.create', 'purchases.invoices.update', 'purchases.invoices.delete'],
            'purchases.return' => ['purchases.returns.create', 'purchases.returns.update', 'purchases.returns.delete'],
            'purchases.receive' => ['purchases.receipts.create', 'purchases.receipts.update'],
            'sales.create' => [
                'sales.quotations.create', 'sales.quotations.update', 'sales.quotations.delete',
                'sales.orders.create', 'sales.orders.update', 'sales.orders.delete',
                'sales.deliveries.create', 'sales.deliveries.update', 'sales.deliveries.delete',
            ],
            'sales.invoice' => ['sales.invoices.create', 'sales.invoices.update', 'sales.invoices.delete'],
            'sales.return' => ['sales.returns.create', 'sales.returns.update', 'sales.returns.delete'],
            'sales.deliver' => ['sales.deliveries.create', 'sales.deliveries.update'],
            'accounting.post' => ['accounting.journals.create', 'accounting.journals.update', 'accounting.journals.delete'],
            'accounting.manage' => ['accounting.journals.update'],
            'payments.manage' => ['accounting.payments.create', 'accounting.payments.update', 'accounting.payments.delete'],
            'expenses.manage' => ['accounting.expenses.create', 'accounting.expenses.update', 'accounting.expenses.delete'],
            'other_receipts.manage' => ['accounting.other_receipts.create', 'accounting.other_receipts.update', 'accounting.other_receipts.delete'],
            'money.create' => ['money.accounts.create', 'money.transfers.create'],
            'money.update' => ['money.accounts.update'],
            'money.delete' => ['money.accounts.delete'],
            'users.manage' => ['users.users.create', 'users.users.update', 'users.users.delete'],
            'branches.manage' => ['settings.branches.create', 'settings.branches.update', 'settings.branches.delete'],
            'locations.manage' => ['settings.stores.create', 'settings.stores.update', 'settings.stores.delete'],
            'settings.manage' => [
                'settings.brand.update', 'settings.logos.update',
                'settings.catalog.create', 'settings.catalog.update', 'settings.catalog.delete',
            ],
            'settings.database.delete' => ['settings.tab.database'],
        ];
        foreach ($map as $legacy => $codes) {
            if (empty($set[$legacy])) {
                continue;
            }
            foreach ($codes as $code) {
                $set[$code] = true;
            }
        }
        return $set;
    }

    public static function syncLegacyFromTabActions(array $set): array
    {
        $map = [
            'inventory.count' => ['inventory.counts.create', 'inventory.counts.update', 'inventory.counts.delete'],
            'inventory.adjust' => ['inventory.adjustments.create', 'inventory.adjustments.update', 'inventory.adjustments.delete'],
            'inventory.transfer' => ['inventory.transfers.create', 'inventory.transfers.update', 'inventory.transfers.delete'],
            'purchases.create' => ['purchases.requests.create', 'purchases.orders.create', 'purchases.receipts.create'],
            'purchases.invoice' => ['purchases.invoices.create', 'purchases.invoices.update', 'purchases.invoices.delete'],
            'purchases.return' => ['purchases.returns.create', 'purchases.returns.update', 'purchases.returns.delete'],
            'sales.create' => ['sales.quotations.create', 'sales.orders.create', 'sales.deliveries.create'],
            'sales.invoice' => ['sales.invoices.create', 'sales.invoices.update', 'sales.invoices.delete'],
            'sales.return' => ['sales.returns.create', 'sales.returns.update', 'sales.returns.delete'],
            'accounting.post' => ['accounting.journals.create', 'accounting.journals.update', 'accounting.journals.delete'],
            'payments.manage' => ['accounting.payments.create', 'accounting.payments.update', 'accounting.payments.delete'],
            'expenses.manage' => ['accounting.expenses.create', 'accounting.expenses.update', 'accounting.expenses.delete'],
            'other_receipts.manage' => ['accounting.other_receipts.create', 'accounting.other_receipts.update', 'accounting.other_receipts.delete'],
            'money.create' => ['money.accounts.create', 'money.transfers.create'],
            'money.update' => ['money.accounts.update'],
            'money.delete' => ['money.accounts.delete'],
            'users.manage' => ['users.users.create', 'users.users.update', 'users.users.delete'],
            'branches.manage' => ['settings.branches.create', 'settings.branches.update', 'settings.branches.delete'],
            'locations.manage' => ['settings.stores.create', 'settings.stores.update', 'settings.stores.delete'],
        ];
        foreach ($map as $legacy => $codes) {
            foreach ($codes as $code) {
                if (!empty($set[$code])) {
                    $set[$legacy] = true;
                    break;
                }
            }
        }
        return $set;
    }

    public static function boardTabs(array $board): array
    {
        $tabs = array_values($board['tabs'] ?? []);
        foreach ($board['legacy_tabs'] ?? [] as $tab) {
            $tabs[] = $tab;
        }
        foreach ($board['tab_groups'] ?? [] as $group) {
            foreach ($group['tabs'] ?? [] as $tab) {
                $tabs[] = $tab;
            }
        }
        return $tabs;
    }

    public static function reportTabGroups(): array
    {
        $groups = [];
        foreach ((new ReportService())->catalog() as $g) {
            $tabs = [];
            foreach ($g['reports'] ?? [] as $r) {
                $tabs[] = [
                    'code' => 'reports.item.' . $r['key'],
                    'label' => $r['label'],
                ];
            }
            $groups[] = [
                'key' => $g['key'],
                'label' => $g['label'],
                'tabs' => $tabs,
            ];
        }
        return $groups;
    }

    public static function expandLegacyReportGroups(array $set): array
    {
        // Old tab codes → new category keys after Reports IA restructure
        $aliases = [
            'financial' => 'finance',
            'receivables' => 'customers',
            'payables' => 'suppliers',
            'activity' => 'audit',
            'tax_audit' => 'tax',
        ];
        foreach ($aliases as $old => $new) {
            if (!empty($set['reports.tab.' . $old])) {
                $set['reports.tab.' . $new] = true;
            }
        }
        foreach ((new ReportService())->catalog() as $g) {
            if (empty($set['reports.tab.' . ($g['key'] ?? '')])) {
                continue;
            }
            foreach ($g['reports'] ?? [] as $r) {
                $set['reports.item.' . $r['key']] = true;
            }
        }
        return $set;
    }

    /**
     * New catalog reports inherit from related older grants so UI links do not 403/redirect.
     */
    public static function expandNewCatalogReports(array $set): array
    {
        $map = [
            'daily_closing' => [
                'reports.item.overview', 'reports.tab.overview',
                'reports.item.sales', 'reports.tab.sales',
                'reports.item.pos_closing', 'reports.item.cashier', 'reports.tab.cash',
            ],
            'daily_report' => [
                'reports.item.overview', 'reports.tab.overview',
                'reports.item.daily_cash', 'reports.tab.cash',
                'reports.item.daily_closing',
            ],
            'current_stock' => ['reports.tab.inventory', 'reports.item.stock_valuation', 'reports.item.inventory'],
            'stock_valuation' => ['reports.tab.inventory', 'reports.item.inventory', 'reports.tab.finance'],
            'stock_movement_summary' => ['reports.tab.inventory', 'reports.item.stock_movement'],
            'batch_stock' => ['reports.tab.inventory', 'reports.tab.products', 'reports.item.current_stock'],
            'out_of_stock' => ['reports.tab.inventory', 'reports.item.low_stock'],
            'medicine_list' => ['reports.tab.products', 'reports.tab.medicines', 'reports.tab.inventory', 'reports.item.current_stock'],
            'product_list' => ['reports.tab.products', 'reports.tab.inventory', 'reports.item.medicine_list'],
            'variant_stock' => ['reports.tab.products', 'reports.tab.inventory', 'reports.item.current_stock'],
            'product_by_category' => ['reports.tab.products', 'reports.item.current_stock'],
            'product_by_brand' => ['reports.tab.products', 'reports.item.current_stock'],
            'product_by_size' => ['reports.tab.products', 'reports.item.current_stock'],
            'product_by_color' => ['reports.tab.products', 'reports.item.current_stock'],
            'sales_by_size' => ['reports.tab.sales', 'reports.item.sales_by_product'],
            'sales_by_color' => ['reports.tab.sales', 'reports.item.sales_by_product'],
            'sales_by_brand' => ['reports.tab.sales', 'reports.item.sales_by_category'],
            'profit_by_size' => ['reports.tab.finance', 'reports.item.inventory_profit'],
            'profit_by_color' => ['reports.tab.finance', 'reports.item.inventory_profit'],
            'profit_by_brand' => ['reports.tab.finance', 'reports.item.inventory_profit'],
            'profit_by_category' => ['reports.tab.finance', 'reports.item.inventory_profit'],
            'gross_profit' => ['reports.tab.finance', 'reports.item.pnl', 'reports.tab.financial'],
            'payments_all' => ['reports.tab.finance', 'reports.item.customer_payments', 'reports.item.supplier_payments'],
            'customer_balance' => ['reports.tab.customers', 'reports.tab.receivables', 'reports.item.ar'],
            'supplier_balance' => ['reports.tab.suppliers', 'reports.tab.payables', 'reports.item.ap'],
            'supplier_list' => ['reports.tab.suppliers', 'reports.tab.payables', 'reports.item.supplier_summary'],
            'supplier_purchase_history' => ['reports.tab.suppliers', 'reports.item.purchase_by_supplier'],
            'stock_audit' => ['reports.tab.audit', 'reports.tab.activity', 'reports.item.audit_trail'],
            'sales_audit' => ['reports.tab.audit', 'reports.tab.activity', 'reports.item.audit_trail'],
            'purchase_audit' => ['reports.tab.audit', 'reports.tab.activity', 'reports.item.audit_trail'],
            'payment_audit' => ['reports.tab.audit', 'reports.tab.activity', 'reports.item.audit_trail'],
            'tax_transactions' => ['reports.tab.tax', 'reports.tab.tax_audit', 'reports.item.tax_summary'],
        ];
        foreach ($map as $key => $parents) {
            $code = 'reports.item.' . $key;
            if (!empty($set[$code])) {
                continue;
            }
            foreach ($parents as $p) {
                if (!empty($set[$p])) {
                    $set[$code] = true;
                    break;
                }
            }
        }
        return $set;
    }

    public static function allowedReportCatalog(array $groups): array
    {
        $perms = Context::permissions();
        if (in_array('*', $perms, true) || AuthorizationService::isAdmin()) {
            return $groups;
        }
        $set = array_fill_keys($perms, true);
        $set = self::expandNewCatalogReports($set);
        $perms = array_keys($set);
        $hasItems = false;
        $hasGroups = false;
        foreach ($perms as $p) {
            $p = (string) $p;
            if (str_starts_with($p, 'reports.item.')) {
                $hasItems = true;
            }
            if (str_starts_with($p, 'reports.tab.')) {
                $hasGroups = true;
            }
        }
        $out = [];
        foreach ($groups as $g) {
            $key = $g['key'] ?? '';
            $reports = [];
            foreach ($g['reports'] ?? [] as $r) {
                $rKey = (string) ($r['key'] ?? '');
                $item = 'reports.item.' . $rKey;
                if (in_array($item, $perms, true)) {
                    $reports[] = $r;
                    continue;
                }
                if (in_array($rKey, ['daily_closing', 'daily_report'], true)
                    && (in_array('reports.view', $perms, true) || in_array('pos.use', $perms, true))
                ) {
                    $reports[] = $r;
                    continue;
                }
                if ($hasItems) {
                    continue;
                }
                if ($hasGroups && !in_array('reports.tab.' . $key, $perms, true)) {
                    continue;
                }
                $reports[] = $r;
            }
            if ($reports) {
                $g['reports'] = $reports;
                $out[] = $g;
            }
        }
        return $out;
    }

    public static function canAccessReport(string $type): bool
    {
        if (AuthorizationService::can('*') || in_array('*', Context::permissions(), true)) {
            return true;
        }
        if (!AuthorizationService::can('reports.view') && !AuthorizationService::isAdmin()) {
            // Staff with POS may still open daily closing from the sidebar
            if (!in_array($type, ['daily_closing', 'daily_report'], true) || !AuthorizationService::can('pos.use')) {
                return false;
            }
        }
        $perms = Context::permissions();
        // Apply inheritance for newly added catalog reports (session may predate them)
        $set = array_fill_keys($perms, true);
        $set = self::expandNewCatalogReports($set);
        $perms = array_keys($set);

        $item = 'reports.item.' . $type;
        if (in_array($item, $perms, true)) {
            return true;
        }
        // Anyone with reports.view can open daily closing / daily ops
        if (in_array($type, ['daily_closing', 'daily_report'], true)
            && (in_array('reports.view', $perms, true) || AuthorizationService::can('pos.use') || AuthorizationService::isAdmin())
        ) {
            return true;
        }
        $hasItems = false;
        foreach ($perms as $p) {
            if (str_starts_with((string) $p, 'reports.item.')) {
                $hasItems = true;
                break;
            }
        }
        if ($hasItems) {
            return false;
        }
        try {
            $meta = (new ReportService())->meta($type);
        } catch (Throwable $e) {
            return false;
        }
        $group = $meta['group'] ?? '';
        $hasGroups = false;
        foreach ($perms as $p) {
            if (str_starts_with((string) $p, 'reports.tab.')) {
                $hasGroups = true;
                break;
            }
        }
        if ($hasGroups) {
            return $group !== '' && in_array('reports.tab.' . $group, $perms, true);
        }
        return AuthorizationService::can('reports.view') || AuthorizationService::isAdmin();
    }

    public static function withDefaultTabs(array $codes): array
    {
        $set = self::expandLegacyReportGroups(array_fill_keys($codes, true));
        $set = self::expandNewCatalogReports($set);
        $set = self::expandLegacyTabActions($set);
        foreach (self::catalog() as $board) {
            $tabs = $board['tabs'] ?? [];
            if ($tabs) {
                $hasTab = false;
                foreach ($tabs as $tab) {
                    if (!empty($set[$tab['code']])) {
                        $hasTab = true;
                        break;
                    }
                }
                if (!$hasTab) {
                    $hasView = false;
                    foreach ($board['crud'] ?? [] as $code) {
                        if (!empty($set[$code])) {
                            $hasView = true;
                            break;
                        }
                    }
                    if (!$hasView) {
                        foreach ($board['extra'] ?? [] as $ex) {
                            if (!empty($set[$ex['code']])) {
                                $hasView = true;
                                break;
                            }
                        }
                    }
                    if ($hasView) {
                        foreach ($tabs as $tab) {
                            $set[$tab['code']] = true;
                        }
                    }
                }
            }
            $cards = $board['cards'] ?? [];
            if ($cards) {
                $hasCard = false;
                foreach ($cards as $card) {
                    if (!empty($set[$card['code']])) {
                        $hasCard = true;
                        break;
                    }
                }
                if (!$hasCard) {
                    $view = $board['crud']['view'] ?? null;
                    if ($view && !empty($set[$view])) {
                        foreach ($cards as $card) {
                            $set[$card['code']] = true;
                        }
                    }
                }
            }
            $acts = self::boardActionCodes($board);
            if (!$acts) {
                continue;
            }
            $hasAct = false;
            foreach ($acts as $a) {
                if (!empty($set[$a['code']])) {
                    $hasAct = true;
                    break;
                }
            }
            if ($hasAct) {
                continue;
            }
            foreach ($board['tabs'] ?? [] as $tab) {
                if (empty($set[$tab['code']])) {
                    continue;
                }
                foreach ($tab['actions'] ?? [] as $a) {
                    $set[$a['code']] = true;
                }
            }
        }
        return array_keys($set);
    }

    private static function withImpliedViews(array $codes): array
    {
        $set = array_fill_keys($codes, true);
        foreach (self::catalog() as $board) {
            $view = $board['crud']['view'] ?? null;
            if (!$view) {
                continue;
            }
            $related = array_values($board['crud'] ?? []);
            foreach ($board['extra'] ?? [] as $ex) {
                $related[] = $ex['code'];
            }
            foreach ($board['cards'] ?? [] as $card) {
                $related[] = $card['code'];
            }
            foreach (self::boardTabs($board) as $tab) {
                $related[] = $tab['code'];
            }
            foreach (self::boardActionCodes($board) as $act) {
                $related[] = $act['code'];
            }
            foreach ($related as $code) {
                if ($code !== $view && !empty($set[$code])) {
                    $set[$view] = true;
                    break;
                }
            }
        }
        if (!empty($set['settings.tab.branches']) || !empty($set['settings.tab.stores'])) {
            $set['settings.tab.org'] = true;
            $set['settings.manage'] = true;
        }
        foreach (self::catalog() as $board) {
            foreach ($board['tabs'] ?? [] as $tab) {
                foreach ($tab['actions'] ?? [] as $act) {
                    if (!empty($set[$act['code']])) {
                        $set[$tab['code']] = true;
                    }
                }
            }
        }
        $set = self::syncLegacyFromTabActions($set);
        return array_keys($set);
    }

    private static function requireUser(int $userId): array
    {
        $user = DB::fetch(
            'SELECT u.*, e.first_name, e.last_name, e.employee_no
             FROM users u
             LEFT JOIN employees e ON e.id = u.employee_id
             WHERE u.id = ? AND u.company_id = ? AND u.archived_at IS NULL',
            [$userId, Context::companyId()]
        );
        if (!$user) {
            throw new AppException('User not found', 404);
        }
        return $user;
    }

    private static function ensureCatalog(): void
    {
        $wanted = [];
        foreach (self::catalog() as $board) {
            foreach ($board['crud'] ?? [] as $code) {
                $wanted[$code] = $code;
            }
            foreach ($board['cards'] ?? [] as $card) {
                $wanted[$card['code']] = $card['code'];
            }
            foreach ($board['extra'] ?? [] as $ex) {
                $wanted[$ex['code']] = $ex['code'];
            }
            foreach (self::boardTabs($board) as $tab) {
                $wanted[$tab['code']] = $tab['code'];
            }
            foreach (self::boardActionCodes($board) as $act) {
                $wanted[$act['code']] = $act['code'];
            }
        }
        $labels = [
            'customers.create' => ['Create patient billing accounts', 'customers'],
            'customers.update' => ['Update patient billing accounts', 'customers'],
            'customers.delete' => ['Delete patient billing accounts', 'customers'],
            'suppliers.create' => ['Create suppliers', 'suppliers'],
            'suppliers.update' => ['Update suppliers', 'suppliers'],
            'suppliers.delete' => ['Delete suppliers', 'suppliers'],
            'employees.create' => ['Create employees', 'employees'],
            'employees.update' => ['Update employees', 'employees'],
            'employees.delete' => ['Delete employees', 'employees'],
            'money.view' => ['View money accounts', 'accounting'],
            'money.create' => ['Create money accounts', 'accounting'],
            'money.update' => ['Update money accounts', 'accounting'],
            'money.delete' => ['Delete money accounts', 'accounting'],
            'dashboard.card.sales' => ['Dashboard card: Total sales', 'dashboard'],
            'dashboard.card.purchases' => ['Dashboard card: Purchases', 'dashboard'],
            'dashboard.card.profit' => ['Dashboard card: Gross profit', 'dashboard'],
            'dashboard.card.stock' => ['Dashboard card: Stock value', 'dashboard'],
            'dashboard.card.receivables' => ['Dashboard card: Receivables', 'dashboard'],
            'dashboard.card.payables' => ['Dashboard card: Payables', 'dashboard'],
            'dashboard.card.cash' => ['Dashboard card: Cash balance', 'dashboard'],
            'dashboard.card.low_stock' => ['Dashboard card: Low stock', 'dashboard'],
            'dashboard.card.sales_chart' => ['Dashboard card: Sales chart', 'dashboard'],
            'dashboard.card.branch_chart' => ['Dashboard card: Branch chart', 'dashboard'],
            'dashboard.card.top_products' => ['Dashboard card: Top products', 'dashboard'],
            'dashboard.card.category_stock' => ['Dashboard card: Category stock', 'dashboard'],
            'dashboard.card.low_table' => ['Dashboard card: Low stock table', 'dashboard'],
            'dashboard.card.clinic_patients' => ['Dashboard card: Clinic patients', 'dashboard'],
            'dashboard.card.clinic_appointments' => ['Dashboard card: Appointments today', 'dashboard'],
            'dashboard.card.clinic_waiting' => ['Dashboard card: Waiting queue', 'dashboard'],
            'dashboard.card.clinic_visits' => ['Dashboard card: Visits today', 'dashboard'],
            'dashboard.card.clinic_rx' => ['Dashboard card: Pending Rx', 'dashboard'],
            'dashboard.card.clinic_lab' => ['Dashboard card: Pending lab', 'dashboard'],
            'dashboard.card.near_expiry' => ['Dashboard card: Near expiry', 'dashboard'],
            'dashboard.card.today_schedule' => ['Dashboard card: Today schedule', 'dashboard'],
            'dashboard.card.invoices_count' => ['Dashboard card: Invoice count', 'dashboard'],
            'dashboard.card.paid_sales' => ['Dashboard card: Paid sales', 'dashboard'],
            'dashboard.card.cogs' => ['Dashboard card: COGS', 'dashboard'],
            'dashboard.card.returns' => ['Dashboard card: Sales returns', 'dashboard'],
            'dashboard.card.patient_balances' => ['Dashboard card: Patient balances', 'dashboard'],
            'dashboard.card.unpaid_invoices' => ['Dashboard card: Unpaid invoices', 'dashboard'],
            'dashboard.card.overdue_ar' => ['Dashboard card: Overdue AR', 'dashboard'],
            'dashboard.card.suppliers_count' => ['Dashboard card: Suppliers', 'dashboard'],
            'dashboard.card.supplier_balances' => ['Dashboard card: Supplier balances', 'dashboard'],
            'dashboard.card.overdue_ap' => ['Dashboard card: Overdue AP', 'dashboard'],
            'dashboard.card.inventory_qty' => ['Dashboard card: Stock units', 'dashboard'],
            'dashboard.card.open_po' => ['Dashboard card: Open POs', 'dashboard'],
            'dashboard.card.open_so' => ['Dashboard card: Open sales orders', 'dashboard'],
            'dashboard.card.products_on_hand' => ['Dashboard card: Products on hand', 'dashboard'],
            'dashboard.card.pending_transfers' => ['Dashboard card: Pending transfers', 'dashboard'],
            'dashboard.card.purchases_chart' => ['Dashboard card: Purchases chart', 'dashboard'],
            'dashboard.card.recent_invoices' => ['Dashboard card: Recent invoices', 'dashboard'],
            'dashboard.card.top_customers' => ['Dashboard card: Top patients', 'dashboard'],
            'dashboard.card.recent_payments' => ['Dashboard card: Recent payments', 'dashboard'],
            'dashboard.card.audit_log' => ['Dashboard card: Audit log', 'dashboard'],
            'dashboard.card.visits_today' => ['Dashboard card: Visits today', 'dashboard'],
            'dashboard.card.appointments_total' => ['Dashboard card: Total appointments', 'dashboard'],
            'dashboard.card.appointments_completed' => ['Dashboard card: Completed appointments', 'dashboard'],
            'dashboard.card.doctors_total' => ['Dashboard card: Total doctors', 'dashboard'],
            'dashboard.card.doctors_active' => ['Dashboard card: Active doctors today', 'dashboard'],
            'dashboard.card.staff_total' => ['Dashboard card: Total staff', 'dashboard'],
            'dashboard.card.stock_items' => ['Dashboard card: Stock items', 'dashboard'],
            'dashboard.card.expired_drugs' => ['Dashboard card: Expired drugs', 'dashboard'],
            'dashboard.card.lab_today' => ['Dashboard card: Lab tests today', 'dashboard'],
            'dashboard.card.revenue_today' => ['Dashboard card: Revenue today', 'dashboard'],
            'dashboard.card.payments_today' => ['Dashboard card: Payments today', 'dashboard'],
            'dashboard.card.expenses_month' => ['Dashboard card: Expenses this month', 'dashboard'],
            'dashboard.card.pending_approvals' => ['Dashboard card: Pending approvals', 'dashboard'],
            'dashboard.card.flow_chart' => ['Dashboard chart: Patient flow', 'dashboard'],
            'dashboard.card.profit_chart' => ['Dashboard chart: Monthly profit / loss', 'dashboard'],
            'dashboard.card.demographics_chart' => ['Dashboard chart: Patient demographics', 'dashboard'],
            'dashboard.card.invoice_status_chart' => ['Dashboard chart: Invoice distribution', 'dashboard'],
            'dashboard.card.latest_charges' => ['Dashboard table: Latest charges', 'dashboard'],
            'dashboard.card.recent_appointments' => ['Dashboard table: Recent appointments', 'dashboard'],
            'dashboard.action.patient' => ['Dashboard button: Patient', 'dashboard'],
            'dashboard.action.appointment' => ['Dashboard button: Appointment', 'dashboard'],
            'dashboard.action.pharmacy' => ['Dashboard button: Pharmacy', 'dashboard'],
            'dashboard.action.invoice' => ['Dashboard button: Invoice', 'dashboard'],
            'dashboard.action.pos' => ['Dashboard button: POS', 'dashboard'],
            'settings.tab.database' => ['Settings tab: Database', 'settings'],
            'settings.tab.clinic' => ['Settings tab: Clinic billing', 'settings'],
            'settings.database.delete' => ['Clear business data (database wipe)', 'settings'],
            'reconciliation.view' => ['Open reconciliation page', 'accounting'],
            'reconciliation.repair' => ['Run reconciliation integrity repairs', 'accounting'],
            'cash_closing.view' => ['Open cash closing page', 'accounting'],
            'statements.view' => ['Open ledger statements', 'reports'],
            'daily_report.view' => ['Daily report sidebar link', 'reports'],
        ];
        $existing = DB::fetchAll('SELECT id, code FROM permissions');
        $have = [];
        foreach ($existing as $p) {
            $have[$p['code']] = (int) $p['id'];
        }
        $newIds = [];
        foreach ($wanted as $code) {
            if (isset($have[$code])) {
                continue;
            }
            $meta = $labels[$code] ?? [ucfirst(str_replace(['.', '_'], ' ', $code)), explode('.', $code)[0]];
            $id = DB::insert('permissions', [
                'code' => $code,
                'name' => $meta[0],
                'module' => $meta[1],
            ]);
            $have[$code] = (int) $id;
            $newIds[] = (int) $id;
        }
        if (!$newIds) {
            return;
        }
        $admins = DB::fetchAll("SELECT id FROM roles WHERE code IN ('admin', 'super_admin') AND is_system = 1");
        foreach ($admins as $role) {
            foreach ($newIds as $pid) {
                $exists = DB::fetch(
                    'SELECT role_id FROM role_permissions WHERE role_id = ? AND permission_id = ?',
                    [(int) $role['id'], $pid]
                );
                if (!$exists) {
                    DB::insert('role_permissions', ['role_id' => (int) $role['id'], 'permission_id' => $pid]);
                }
            }
        }
    }
}
