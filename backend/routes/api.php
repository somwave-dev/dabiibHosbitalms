<?php

/** @var Router $router */

$router->get('/api/v1/branding', [SystemController::class, 'branding'], ['auth' => false]);
$router->get('/api/v1/uploads/branding/{file}', [SystemController::class, 'brandingImage'], ['auth' => false]);

$router->post('/api/v1/auth/login', [AuthController::class, 'login'], ['auth' => false]);
$router->post('/api/v1/auth/forgot-password', [AuthController::class, 'forgotPassword'], ['auth' => false]);
$router->post('/api/v1/auth/verify-reset', [AuthController::class, 'verifyReset'], ['auth' => false]);
$router->post('/api/v1/auth/reset-password', [AuthController::class, 'resetPassword'], ['auth' => false]);
$router->post('/api/v1/auth/logout', [AuthController::class, 'logout'], ['auth' => false]);
$router->get('/api/v1/auth/me', [AuthController::class, 'me']);
$router->post('/api/v1/auth/password', [AuthController::class, 'changePassword']);
$router->post('/api/v1/auth/context', [AuthController::class, 'context']);
$router->post('/api/v1/auth/profile', [AuthController::class, 'updateProfile']);
$router->post('/api/v1/auth/profile/avatar', [AuthController::class, 'uploadAvatar']);
$router->get('/api/v1/auth/activity', [AuthController::class, 'activity']);

$router->get('/api/v1/dashboard', [DashboardController::class, 'index'], ['permission' => 'dashboard.view']);
$router->get('/api/v1/search', [SearchController::class, 'index'], ['permission' => 'search.use']);
$router->get('/api/v1/lookups/{entity}', [CrudController::class, 'lookup']);

$crud = [
    'companies' => 'companies.manage',
    'branches' => 'branches.view',
    'locations' => 'locations.view',
    'categories' => 'products.view',
    'brands' => 'products.view',
    'sizes' => 'products.view',
    'colors' => 'products.view',
    'units' => 'products.view',
    'taxes' => 'products.view',
    'payment-methods' => 'settings.manage',
    'payment-terms' => 'settings.manage',
    'customers' => 'customers.view',
    'suppliers' => 'suppliers.view',
    'departments' => 'employees.view',
    'positions' => 'employees.view',
    'specializations' => 'employees.view',
    'employees' => 'employees.view',
    'accounts' => 'accounting.view',
];
foreach ($crud as $entity => $perm) {
    $entityOpts = ['permission' => $perm, 'params' => ['entity' => $entity]];
    $router->get('/api/v1/' . $entity, [CrudController::class, 'index'], $entityOpts);
    $router->get('/api/v1/' . $entity . '/{id}', [CrudController::class, 'show'], $entityOpts);
    $write = str_replace('.view', '.manage', $perm);
    if (in_array($entity, ['categories', 'brands', 'units'], true)) {
        $write = $entity . '.manage';
        if ($entity === 'categories') $write = 'categories.manage';
        if ($entity === 'brands') $write = 'brands.manage';
        if ($entity === 'units') $write = 'units.manage';
    }
    // Clothing catalog axes follow the product write grants.
    if (in_array($entity, ['sizes', 'colors'], true)) {
        $write = 'products.update';
    }
    if ($entity === 'customers') $write = 'customers.manage';
    if ($entity === 'suppliers') $write = 'suppliers.manage';
    if ($entity === 'employees' || $entity === 'departments' || $entity === 'positions') $write = 'employees.manage';
    // The specialization list is extended from the staff form itself, so adding
    // a new value follows the same grant as the rest of the staff register.
    if ($entity === 'specializations') $write = 'employees.manage';
    if ($entity === 'accounts') $write = 'accounting.manage';
    if ($entity === 'branches') $write = 'branches.manage';
    if ($entity === 'locations') $write = 'locations.manage';
    $create = $write;
    $update = $write;
    $delete = $write;
    if ($entity === 'customers') {
        $create = 'customers.create';
        $update = 'customers.update';
        $delete = 'customers.delete';
    }
    if ($entity === 'suppliers') {
        $create = 'suppliers.create';
        $update = 'suppliers.update';
        $delete = 'suppliers.delete';
    }
    if ($entity === 'employees') {
        $create = 'employees.create';
        $update = 'employees.update';
        $delete = 'employees.delete';
    }
    $router->post('/api/v1/' . $entity, [CrudController::class, 'store'], ['permission' => $create, 'params' => ['entity' => $entity]]);
    $router->put('/api/v1/' . $entity . '/{id}', [CrudController::class, 'update'], ['permission' => $update, 'params' => ['entity' => $entity]]);
    $router->delete('/api/v1/' . $entity . '/{id}', [CrudController::class, 'destroy'], ['permission' => $delete, 'params' => ['entity' => $entity]]);
}

$router->get('/api/v1/unit-conversions', [CrudController::class, 'unitConversionsIndex'], ['permission' => 'units.manage']);
$router->post('/api/v1/unit-conversions', [CrudController::class, 'unitConversionsStore'], ['permission' => 'units.manage']);
$router->delete('/api/v1/unit-conversions/{id}', [CrudController::class, 'unitConversionsDestroy'], ['permission' => 'units.manage']);

$router->get('/api/v1/products', [ProductController::class, 'index'], ['permission' => 'products.view']);
$router->get('/api/v1/products/lookup', [ProductController::class, 'lookup'], ['permission' => 'products.view']);
$router->get('/api/v1/products/scan', [ProductController::class, 'scan'], ['permission' => 'products.view']);
$router->get('/api/v1/products/{id}/variants', [ProductController::class, 'variants'], ['permission' => 'products.view']);
$router->post('/api/v1/products/{id}/variants', [ProductController::class, 'saveVariants'], ['permission' => 'products.update']);
$router->post('/api/v1/products/{id}/variant-generate', [ProductController::class, 'generateVariants'], ['permission' => 'products.update']);

// Clothing: the product image gallery (many pictures per garment).
$router->get('/api/v1/products/{id}/images', [ProductController::class, 'images'], ['permission' => 'products.view']);
$router->post('/api/v1/products/{id}/images', [ProductController::class, 'uploadImages'], ['permission' => 'products.update']);
$router->post('/api/v1/products/{id}/images/reorder', [ProductController::class, 'reorderImages'], ['permission' => 'products.update']);
$router->post('/api/v1/products/{id}/images/{imageId}/primary', [ProductController::class, 'primaryImage'], ['permission' => 'products.update']);
$router->delete('/api/v1/products/{id}/images/{imageId}', [ProductController::class, 'deleteImage'], ['permission' => 'products.update']);
$router->get('/api/v1/products/{id}', [ProductController::class, 'show'], ['permission' => 'products.view']);
$router->post('/api/v1/products', [ProductController::class, 'store'], ['permission' => 'products.create']);
$router->put('/api/v1/products/{id}', [ProductController::class, 'update'], ['permission' => 'products.update']);
$router->delete('/api/v1/products/{id}', [ProductController::class, 'destroy'], ['permission' => 'products.delete']);
$router->post('/api/v1/products/{id}/restore', [ProductController::class, 'restore'], ['permission' => 'products.update']);
$router->post('/api/v1/products/{id}/image', [ProductController::class, 'upload'], ['permission' => 'products.update']);

// Clothing: the Size × Colour stock board (Product × Size × Colour).
$router->get('/api/v1/variants', [VariantController::class, 'index'], ['permission' => 'products.view']);
$router->get('/api/v1/variants/scan', [VariantController::class, 'scan'], ['permission' => 'products.view']);
$router->get('/api/v1/variants/counters', [VariantController::class, 'counters'], ['permission' => 'products.view']);
$router->get('/api/v1/variants/product/{id}', [VariantController::class, 'forProduct'], ['permission' => 'products.view']);

$router->get('/api/v1/inventory/summary', [InventoryController::class, 'summary'], ['permission' => 'inventory.view']);
$router->get('/api/v1/inventory/stock', [InventoryController::class, 'stock'], ['permission' => 'inventory.view']);
$router->get('/api/v1/inventory/ledger', [InventoryController::class, 'ledger'], ['permission' => 'inventory.view']);
$router->get('/api/v1/inventory/valuation', [InventoryController::class, 'valuation'], ['permission' => 'inventory.view']);
$router->get('/api/v1/inventory/serials', [InventoryController::class, 'serials'], ['permission' => 'inventory.view']);

$router->get('/api/v1/transfers', [TransferController::class, 'listTransfers'], ['permission' => 'inventory.view']);
$router->post('/api/v1/transfers', [TransferController::class, 'storeTransfer'], ['permission' => 'inventory.transfer']);
$router->get('/api/v1/transfers/{id}', [TransferController::class, 'showTransfer'], ['permission' => 'inventory.view']);
$router->post('/api/v1/transfers/{id}/{action}', [TransferController::class, 'transferAction'], ['permission' => 'inventory.transfer']);

$router->get('/api/v1/adjustments', [TransferController::class, 'listAdjustments'], ['permission' => 'inventory.view']);
$router->post('/api/v1/adjustments', [TransferController::class, 'storeAdjustment'], ['permission' => 'inventory.adjust']);
$router->get('/api/v1/adjustments/{id}', [TransferController::class, 'showAdjustment'], ['permission' => 'inventory.view']);
$router->post('/api/v1/adjustments/{id}/{action}', [TransferController::class, 'adjustmentAction'], ['permission' => 'inventory.adjust']);

$router->get('/api/v1/counts', [TransferController::class, 'listCounts'], ['permission' => 'inventory.view']);
$router->post('/api/v1/counts', [TransferController::class, 'storeCount'], ['permission' => 'inventory.count']);
$router->get('/api/v1/counts/{id}', [TransferController::class, 'showCount'], ['permission' => 'inventory.view']);
$router->put('/api/v1/counts/{id}', [TransferController::class, 'saveCount'], ['permission' => 'inventory.count']);
$router->post('/api/v1/counts/{id}/post', [TransferController::class, 'postCount'], ['permission' => 'inventory.approve']);

$router->get('/api/v1/purchases/{kind}', [PurchaseController::class, 'list'], ['permission' => 'purchases.view']);
$router->get('/api/v1/purchases/{kind}/{id}', [PurchaseController::class, 'show'], ['permission' => 'purchases.view']);
$router->post('/api/v1/purchases/{kind}', [PurchaseController::class, 'store'], ['permission' => 'purchases.create']);
$router->post('/api/v1/purchases/{kind}/{id}/{action}', [PurchaseController::class, 'action'], ['permission' => 'purchases.create']);

$router->get('/api/v1/public/sales-invoices/{id}', [SalesController::class, 'publicInvoice'], ['auth' => false]);
$router->get('/api/v1/sales/invoices/{id}/print', [SalesController::class, 'printInvoice'], ['permission' => 'sales.view']);
$router->get('/api/v1/sales/{kind}', [SalesController::class, 'list'], ['permission' => 'sales.view']);
$router->get('/api/v1/sales/{kind}/{id}', [SalesController::class, 'show'], ['permission' => 'sales.view']);
$router->post('/api/v1/sales/{kind}', [SalesController::class, 'store'], ['permission' => 'sales.create']);
$router->post('/api/v1/sales/{kind}/{id}/{action}', [SalesController::class, 'action'], ['permission' => 'sales.create']);
$router->get('/api/v1/pos/payment-methods', [SalesController::class, 'posPaymentMethods'], ['permission' => 'pos.use']);
$router->post('/api/v1/pos', [SalesController::class, 'pos'], ['permission' => 'pos.use']);

$router->get('/api/v1/money-accounts', [MoneyAccountController::class, 'index'], ['permission' => 'money.view']);
$router->post('/api/v1/money-accounts', [MoneyAccountController::class, 'store'], ['permission' => 'money.create']);
$router->get('/api/v1/money-accounts/transfers', [MoneyAccountController::class, 'transfers'], ['permission' => 'money.view']);
$router->post('/api/v1/money-accounts/transfers', [MoneyAccountController::class, 'storeTransfer'], ['permission' => 'money.create']);
$router->post('/api/v1/money-accounts/transfers/{id}/void', [MoneyAccountController::class, 'voidTransfer'], ['permission' => 'money.update']);
$router->get('/api/v1/money-accounts/{id}/statement', [MoneyAccountController::class, 'statement'], ['permission' => 'money.view']);
$router->get('/api/v1/money-accounts/{id}', [MoneyAccountController::class, 'show'], ['permission' => 'money.view']);
$router->put('/api/v1/money-accounts/{id}', [MoneyAccountController::class, 'update'], ['permission' => 'money.update']);
$router->delete('/api/v1/money-accounts/{id}', [MoneyAccountController::class, 'destroy'], ['permission' => 'money.delete']);

$router->get('/api/v1/cash-sessions', [CashSessionController::class, 'index'], ['permission' => 'money.view']);
$router->get('/api/v1/cash-sessions/current', [CashSessionController::class, 'current'], ['permission' => 'money.view']);
$router->get('/api/v1/cash-sessions/suggest-opening', [CashSessionController::class, 'suggest'], ['permission' => 'money.view']);
$router->post('/api/v1/cash-sessions/open', [CashSessionController::class, 'open'], ['permission' => 'money.view']);
$router->get('/api/v1/cash-sessions/{id}', [CashSessionController::class, 'show'], ['permission' => 'money.view']);
$router->get('/api/v1/cash-sessions/{id}/preview', [CashSessionController::class, 'preview'], ['permission' => 'money.view']);
$router->post('/api/v1/cash-sessions/{id}/close', [CashSessionController::class, 'close'], ['permission' => 'money.view']);

$router->get('/api/v1/accounting/journals', [AccountingController::class, 'journals'], ['permission' => 'accounting.view']);
$router->post('/api/v1/accounting/journals', [AccountingController::class, 'createJournal'], ['permission' => 'accounting.post']);
$router->get('/api/v1/accounting/journals/{id}', [AccountingController::class, 'showJournal'], ['permission' => 'accounting.view']);
$router->post('/api/v1/accounting/journals/{id}/reverse', [AccountingController::class, 'reverseJournal'], ['permission' => 'accounting.post']);
$router->get('/api/v1/accounting/payment-methods', [AccountingController::class, 'paymentMethods'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/other-receipts/meta', [AccountingController::class, 'otherReceiptMeta'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/other-receipts', [AccountingController::class, 'otherReceipts'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/other-receipts/{id}', [AccountingController::class, 'showOtherReceipt'], ['permission' => 'accounting.view']);
$router->post('/api/v1/accounting/other-receipts', [AccountingController::class, 'storeOtherReceipt'], ['permission' => 'other_receipts.manage']);
$router->post('/api/v1/accounting/other-receipts/{id}/update', [AccountingController::class, 'updateOtherReceipt'], ['permission' => 'other_receipts.manage']);
$router->post('/api/v1/accounting/other-receipts/{id}/{action}', [AccountingController::class, 'otherReceiptAction'], ['permission' => 'other_receipts.manage']);
$router->get('/api/v1/accounting/payments', [AccountingController::class, 'payments'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/payments/outstanding', [AccountingController::class, 'outstandingInvoices'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/payment-purpose', [AccountingController::class, 'paymentPurposeSuggestion'], ['permission' => 'accounting.view']);
$router->post('/api/v1/accounting/payments', [AccountingController::class, 'storePayment'], ['permission' => 'payments.manage']);
$router->post('/api/v1/accounting/payments/{id}/void', [AccountingController::class, 'voidPayment'], ['permission' => 'payments.manage']);
$router->post('/api/v1/accounting/payments/{id}/allocate', [AccountingController::class, 'allocatePayment'], ['permission' => 'payments.manage']);
$router->get('/api/v1/accounting/payments/{id}', [AccountingController::class, 'showPayment'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/expenses', [AccountingController::class, 'expenses'], ['permission' => 'accounting.view']);
$router->get('/api/v1/accounting/expenses/{id}', [AccountingController::class, 'showExpense'], ['permission' => 'accounting.view']);
$router->post('/api/v1/accounting/expenses', [AccountingController::class, 'storeExpense'], ['permission' => 'expenses.manage']);
$router->post('/api/v1/accounting/expenses/{id}/{action}', [AccountingController::class, 'expenseAction'], ['permission' => 'expenses.manage']);

// Accounting integrity / reconciliation engine. The scan is read-only; the two
// repair endpoints are explicit, permission-gated and idempotent.
$router->get('/api/v1/accounting/integrity', [AccountingController::class, 'integrity'], ['permission' => 'reconciliation.view']);
$router->post('/api/v1/accounting/integrity/repair-cash-sales', [AccountingController::class, 'repairCashSales'], ['permission' => 'reconciliation.repair']);
$router->post('/api/v1/accounting/integrity/repair-duplicate-journals', [AccountingController::class, 'repairDuplicateJournals'], ['permission' => 'reconciliation.repair']);
$router->post('/api/v1/accounting/integrity/repair-stock-wac', [AccountingController::class, 'repairStockWac'], ['permission' => 'reconciliation.repair']);
$router->post('/api/v1/accounting/integrity/sync-catalog-from-wac', [AccountingController::class, 'syncCatalogFromWac'], ['permission' => 'reconciliation.repair']);
$router->post('/api/v1/accounting/integrity/bill-received', [AccountingController::class, 'billReceived'], ['permission' => 'reconciliation.repair']);
$router->get('/api/v1/accounting/integrity/receiving-billing', [AccountingController::class, 'receivingBilling'], ['permission' => 'reconciliation.view']);

// Receivables (customers) and payables (suppliers) analytics.
$router->get('/api/v1/receivables/summary', [AccountingController::class, 'receivables'], ['permission' => 'customers.view']);
$router->get('/api/v1/payables/summary', [AccountingController::class, 'payables'], ['permission' => 'suppliers.view']);

$router->get('/api/v1/reports', [ReportController::class, 'catalog'], ['permission' => 'reports.view']);
$router->get('/api/v1/reports/sales-users', [ReportController::class, 'salesUsers'], ['permission' => 'reports.view']);
$router->get('/api/v1/reports/sales-invoices-lookup', [ReportController::class, 'salesInvoicesLookup'], ['permission' => 'reports.view']);
$router->get('/api/v1/reports/{type}', [ReportController::class, 'show'], ['permission' => 'reports.view']);

// Statement engine: ONE canonical bank-style statement for every ledger
// (money / cash / bank / mobile / wallet / GL account / customer / supplier).
$router->get('/api/v1/statements', [StatementController::class, 'index']);
$router->get('/api/v1/statements/{kind}', [StatementController::class, 'show']);

// Live change feed (cursor poll). Auth required, no permission gate: every
// signed-in user may learn that something in their company changed.
$router->get('/api/v1/sync/changes', [SyncController::class, 'changes']);
// Same feed pushed as Server-Sent Events (text/event-stream) when
// `realtime.sse` is on; the client falls back to the poll above.
$router->get('/api/v1/realtime/stream', [SyncController::class, 'stream']);
$router->get('/api/v1/notifications', [SystemController::class, 'notifications'], ['permission' => 'notifications.view']);
$router->post('/api/v1/notifications/read-all', [SystemController::class, 'markAllNotifications']);
$router->post('/api/v1/notifications/{id}/read', [SystemController::class, 'markNotification']);
$router->get('/api/v1/audit-logs', [SystemController::class, 'auditLogs'], ['permission' => 'audit.view']);
$router->get('/api/v1/audit-logs/{id}', [SystemController::class, 'auditLogShow'], ['permission' => 'audit.view']);
$router->get('/api/v1/settings', [SystemController::class, 'settings'], ['permission' => 'settings.manage']);
$router->put('/api/v1/settings', [SystemController::class, 'saveSettings'], ['permission' => 'settings.manage']);
$router->put('/api/v1/settings/branding', [SystemController::class, 'saveBranding'], ['permission' => 'settings.manage']);
$router->post('/api/v1/settings/logo', [SystemController::class, 'uploadLogo'], ['permission' => 'settings.manage']);
$router->delete('/api/v1/settings/logo/{kind}', [SystemController::class, 'removeLogo'], ['permission' => 'settings.manage']);
$router->get('/api/v1/settings/database', [SystemController::class, 'databaseOverview']);
$router->post('/api/v1/settings/database/truncate', [SystemController::class, 'databaseTruncate']);
$router->get('/api/v1/import/types', [ImportController::class, 'types'], ['permission' => 'settings.manage']);
$router->get('/api/v1/import/sample/{type}', [ImportController::class, 'sample'], ['permission' => 'settings.manage']);
$router->post('/api/v1/import/commit', [ImportController::class, 'commit'], ['permission' => 'settings.manage']);
$router->get('/api/v1/users', [SystemController::class, 'users'], ['permission' => 'users.manage']);
// Live online/offline presence for the Users screen — same gate as listing users.
$router->get('/api/v1/users/presence', [PresenceController::class, 'index'], ['permission' => 'users.manage']);
$router->post('/api/v1/users', [SystemController::class, 'storeUser'], ['permission' => 'users.manage']);
$router->get('/api/v1/privileges', [SystemController::class, 'privilegeOverview'], ['permission' => 'roles.manage']);
$router->get('/api/v1/users/{id}/privileges', [SystemController::class, 'userPrivileges'], ['permission' => 'roles.manage']);
$router->put('/api/v1/users/{id}/privileges', [SystemController::class, 'saveUserPrivileges'], ['permission' => 'roles.manage']);
$router->put('/api/v1/users/{id}', [SystemController::class, 'updateUser'], ['permission' => 'users.manage']);
$router->post('/api/v1/users/{id}/send-reset', [SystemController::class, 'sendUserReset'], ['permission' => 'users.manage']);
$router->post('/api/v1/users/{id}/status', [SystemController::class, 'toggleUserStatus'], ['permission' => 'users.manage']);
$router->get('/api/v1/roles', [SystemController::class, 'roles'], ['permission' => 'roles.manage']);
$router->post('/api/v1/roles', [SystemController::class, 'saveRole'], ['permission' => 'roles.manage']);
$router->put('/api/v1/roles/{id}', [SystemController::class, 'saveRole'], ['permission' => 'roles.manage']);
$router->get('/api/v1/uploads/products/{file}', [SystemController::class, 'image'], ['auth' => true]);
$router->get('/api/v1/uploads/avatars/{file}', [SystemController::class, 'avatar'], ['auth' => false]);

// ================= CLINIC / PHARMACY (healthcare layer) =================

// Patients
$router->get('/api/v1/patients', [ClinicController::class, 'patients']);
$router->post('/api/v1/patients', [ClinicController::class, 'patientStore']);
$router->get('/api/v1/patients/{id}', [ClinicController::class, 'patientShow']);
$router->put('/api/v1/patients/{id}', [ClinicController::class, 'patientUpdate']);
$router->delete('/api/v1/patients/{id}', [ClinicController::class, 'patientDelete']);
$router->post('/api/v1/patients/{id}/allergies', [ClinicController::class, 'patientAllergyStore']);
$router->delete('/api/v1/patients/{id}/allergies/{allergyId}', [ClinicController::class, 'patientAllergyDelete']);
$router->post('/api/v1/patients/{id}/history', [ClinicController::class, 'patientHistoryStore']);
$router->delete('/api/v1/patients/{id}/history/{historyId}', [ClinicController::class, 'patientHistoryDelete']);
$router->get('/api/v1/patients/{id}/lab-results', [ClinicController::class, 'patientLabResults']);

// Doctors
$router->get('/api/v1/doctors', [ClinicController::class, 'doctors']);
$router->post('/api/v1/doctors', [ClinicController::class, 'doctorStore']);
$router->get('/api/v1/doctors/{id}', [ClinicController::class, 'doctorShow']);
$router->put('/api/v1/doctors/{id}', [ClinicController::class, 'doctorUpdate']);
$router->delete('/api/v1/doctors/{id}', [ClinicController::class, 'doctorDelete']);
$router->get('/api/v1/doctors/{id}/dashboard', [ClinicController::class, 'doctorDashboard']);

// Appointments
$router->get('/api/v1/appointments', [ClinicController::class, 'appointments']);
$router->post('/api/v1/appointments', [ClinicController::class, 'appointmentStore']);
$router->get('/api/v1/clinic/booking-settings', [ClinicController::class, 'clinicBookingSettings']);
$router->put('/api/v1/clinic/booking-settings', [ClinicController::class, 'clinicBookingSettingsSave']);
$router->get('/api/v1/clinic/appointment-fees', [ClinicController::class, 'appointmentFees']);
$router->post('/api/v1/appointments/{id}/invoice', [ClinicController::class, 'appointmentInvoice']);
$router->post('/api/v1/appointments/{id}/refund', [ClinicController::class, 'appointmentRefund']);
$router->get('/api/v1/appointments/{id}', [ClinicController::class, 'appointmentShow']);
$router->put('/api/v1/appointments/{id}', [ClinicController::class, 'appointmentUpdate']);
$router->post('/api/v1/appointments/{id}/status', [ClinicController::class, 'appointmentStatus']);
$router->delete('/api/v1/appointments/{id}', [ClinicController::class, 'appointmentDelete']);

// Visits / consultations
$router->get('/api/v1/visits', [ClinicController::class, 'visits']);
$router->post('/api/v1/visits', [ClinicController::class, 'visitStore']);
$router->get('/api/v1/visits/{id}', [ClinicController::class, 'visitShow']);
$router->put('/api/v1/visits/{id}', [ClinicController::class, 'visitUpdate']);
$router->post('/api/v1/visits/{id}/complete', [ClinicController::class, 'visitComplete']);
$router->post('/api/v1/visits/{id}/cancel', [ClinicController::class, 'visitCancel']);
$router->post('/api/v1/visits/{id}/vitals', [ClinicController::class, 'visitVitals']);
$router->post('/api/v1/visits/{id}/diagnoses', [ClinicController::class, 'visitDiagnosisStore']);
$router->delete('/api/v1/visits/{id}/diagnoses/{diagnosisId}', [ClinicController::class, 'visitDiagnosisDelete']);

// Clinical catalogues (examination findings multi-select)
$router->get('/api/v1/clinical-findings', [ClinicController::class, 'clinicalFindings']);
$router->post('/api/v1/clinical-findings', [ClinicController::class, 'clinicalFindingStore']);

// Prescriptions
$router->get('/api/v1/prescriptions', [ClinicController::class, 'prescriptions']);
$router->post('/api/v1/prescriptions', [ClinicController::class, 'prescriptionStore']);
$router->get('/api/v1/prescriptions/{id}', [ClinicController::class, 'prescriptionShow']);
$router->post('/api/v1/prescriptions/{id}/cancel', [ClinicController::class, 'prescriptionCancel']);
$router->post('/api/v1/prescriptions/{id}/sales-draft', [ClinicController::class, 'prescriptionSalesDraft']);

// Pharmacy queue + dispensing
$router->get('/api/v1/pharmacy/queue', [ClinicController::class, 'pharmacyQueue']);
$router->get('/api/v1/pharmacy/dispensings', [ClinicController::class, 'pharmacyDispensings']);
$router->get('/api/v1/pharmacy/dispensings/{id}', [ClinicController::class, 'pharmacyDispensingShow']);
$router->get('/api/v1/pharmacy/dispensings/{id}/edit', [ClinicController::class, 'pharmacyDispensingEdit']);
$router->put('/api/v1/pharmacy/dispensings/{id}', [ClinicController::class, 'pharmacyDispensingUpdate']);
$router->get('/api/v1/pharmacy/prepare/{id}', [ClinicController::class, 'pharmacyPrepare']);
$router->post('/api/v1/pharmacy/dispense/{id}', [ClinicController::class, 'pharmacyDispense']);

// Laboratory
$router->get('/api/v1/lab-test-categories', [ClinicController::class, 'labTestCategories']);
$router->post('/api/v1/lab-test-categories', [ClinicController::class, 'labTestCategoryStore']);
$router->get('/api/v1/lab-specimens', [ClinicController::class, 'labSpecimens']);
$router->post('/api/v1/lab-specimens', [ClinicController::class, 'labSpecimenStore']);
$router->get('/api/v1/lab-units', [ClinicController::class, 'labUnits']);
$router->post('/api/v1/lab-units', [ClinicController::class, 'labUnitStore']);
$router->get('/api/v1/lab-tests', [ClinicController::class, 'labTests']);
$router->post('/api/v1/lab-tests', [ClinicController::class, 'labTestStore']);
$router->put('/api/v1/lab-tests/{id}', [ClinicController::class, 'labTestUpdate']);
$router->get('/api/v1/lab-orders/summary', [ClinicController::class, 'labOrdersSummary']);
$router->get('/api/v1/lab-orders/scan/{token}', [ClinicController::class, 'labOrderScan']);
$router->get('/api/v1/lab-orders', [ClinicController::class, 'labOrders']);
$router->post('/api/v1/lab-orders', [ClinicController::class, 'labOrderStore']);
$router->get('/api/v1/lab-orders/{id}', [ClinicController::class, 'labOrderShow']);
$router->post('/api/v1/lab-orders/{id}/start', [ClinicController::class, 'labOrderStart']);
$router->post('/api/v1/lab-orders/{id}/cancel', [ClinicController::class, 'labOrderCancel']);
$router->post('/api/v1/lab-orders/{id}/items/{itemId}/status', [ClinicController::class, 'labOrderItemStatus']);
$router->post('/api/v1/lab-orders/{id}/items/{itemId}/recollect', [ClinicController::class, 'labOrderRecollect']);
$router->post('/api/v1/lab-orders/{id}/items/{itemId}/result', [ClinicController::class, 'labOrderResult']);
$router->post('/api/v1/lab-orders/{id}/items/{itemId}/result/amend', [ClinicController::class, 'labOrderResultAmend']);
$router->get('/api/v1/lab-orders/{id}/history', [ClinicController::class, 'labOrderHistory']);
