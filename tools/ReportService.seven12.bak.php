<?php

class ReportService
{
    public function catalog(): array
    {
        $salesFilters = ['customer', 'category', 'branch', 'store', 'invoice_type', 'search'];
        $activityFilters = ['source', 'user', 'search'];
        return [
            ['key' => 'overview', 'label' => 'Overview', 'icon' => 'speedometer2', 'reports' => [
                ['key' => 'daily_closing', 'label' => 'Daily report', 'dated' => true, 'layout' => 'daily'],
                ['key' => 'daily_report', 'label' => 'Daily operations (admin)', 'dated' => true, 'layout' => 'daily'],
                ['key' => 'overview', 'label' => 'Accounting dashboard', 'dated' => true, 'layout' => 'dashboard'],
            ]],
            ['key' => 'inventory', 'label' => 'Inventory', 'icon' => 'box-seam', 'reports' => [
                ['key' => 'current_stock', 'label' => 'Current stock', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'stock_valuation', 'label' => 'Stock valuation', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'stock_movement', 'label' => 'Stock movement', 'dated' => true, 'filters' => ['search']],
                ['key' => 'stock_movement_summary', 'label' => 'Stock movement summary', 'dated' => true, 'filters' => ['search']],
                ['key' => 'batch_stock', 'label' => 'Batch stock', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'low_stock', 'label' => 'Low stock', 'dated' => false, 'filters' => ['search']],
                ['key' => 'out_of_stock', 'label' => 'Out of stock', 'dated' => false, 'filters' => ['search']],
                ['key' => 'stock_adjustments', 'label' => 'Stock adjustments', 'dated' => true, 'filters' => ['search']],
                ['key' => 'stock_variance', 'label' => 'Stock variance', 'dated' => true],
                ['key' => 'stock_transfers', 'label' => 'Stock transfers', 'dated' => true],
                ['key' => 'fast_moving', 'label' => 'Fast moving', 'dated' => true, 'filters' => ['search']],
                ['key' => 'slow_moving', 'label' => 'Slow moving', 'dated' => true, 'filters' => ['search']],
                ['key' => 'dead_stock', 'label' => 'Dead stock', 'dated' => true, 'filters' => ['search']],
                ['key' => 'negative_stock', 'label' => 'Negative stock', 'dated' => false],
            ]],
            ['key' => 'products', 'label' => 'Products', 'icon' => 'tags', 'reports' => [
                ['key' => 'product_list', 'label' => 'Product list', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'variant_stock', 'label' => 'Variant stock', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'product_by_category', 'label' => 'Product by category', 'dated' => false],
                ['key' => 'product_by_brand', 'label' => 'Product by brand', 'dated' => false],
                ['key' => 'product_by_size', 'label' => 'Product by size', 'dated' => false],
                ['key' => 'product_by_color', 'label' => 'Product by colour', 'dated' => false],
                ['key' => 'batch_stock', 'label' => 'Stock by store (lots)', 'dated' => false, 'filters' => ['category', 'search']],
                ['key' => 'inventory_profit', 'label' => 'Product profitability', 'dated' => true, 'filters' => ['category', 'search']],
            ]],
            ['key' => 'sales', 'label' => 'Sales', 'icon' => 'cart-check', 'reports' => [
                ['key' => 'sales', 'label' => 'Sales', 'dated' => true, 'filters' => $salesFilters],
                ['key' => 'sales_detail', 'label' => 'Sales details', 'dated' => true, 'filters' => $salesFilters],
                ['key' => 'sales_summary', 'label' => 'Sales summary', 'dated' => true, 'filters' => $salesFilters],
                ['key' => 'sales_by_product', 'label' => 'Sales by product', 'dated' => true, 'filters' => ['category', 'branch', 'store', 'invoice_type', 'search']],
                ['key' => 'sales_by_category', 'label' => 'Sales by category', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_brand', 'label' => 'Sales by brand', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_size', 'label' => 'Sales by size', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_color', 'label' => 'Sales by colour', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_customer', 'label' => 'Sales by customer', 'dated' => true, 'filters' => ['customer', 'branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_employee', 'label' => 'Sales by user', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_branch', 'label' => 'Sales by branch', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_by_store', 'label' => 'Sales by store', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_returns', 'label' => 'Sales returns', 'dated' => true, 'filters' => ['customer', 'branch', 'store', 'search']],
                ['key' => 'sales_return_detail', 'label' => 'Sales return details', 'dated' => true, 'filters' => ['customer', 'branch', 'store', 'search']],
                ['key' => 'sales_return_summary', 'label' => 'Sales return summary', 'dated' => true, 'filters' => ['customer', 'branch', 'store']],
                ['key' => 'discounts', 'label' => 'Discounts', 'dated' => true, 'filters' => ['customer', 'branch', 'store', 'invoice_type']],
                ['key' => 'sales_tax', 'label' => 'Tax on sales', 'dated' => true, 'filters' => ['branch', 'store', 'invoice_type']],
                ['key' => 'sales_analysis', 'label' => 'Sales analysis', 'dated' => true, 'filters' => $salesFilters],
            ]],
            ['key' => 'purchases', 'label' => 'Purchases', 'icon' => 'bag', 'reports' => [
                ['key' => 'purchases', 'label' => 'Purchases', 'dated' => true, 'filters' => ['search']],
                ['key' => 'purchase_detail', 'label' => 'Purchase details', 'dated' => true, 'filters' => ['search']],
                ['key' => 'purchase_by_supplier', 'label' => 'Purchase by supplier', 'dated' => true],
                ['key' => 'purchase_by_product', 'label' => 'Purchase by medicine', 'dated' => true],
                ['key' => 'purchase_returns', 'label' => 'Purchase returns', 'dated' => true],
                ['key' => 'purchase_tax', 'label' => 'Purchase tax', 'dated' => true],
                ['key' => 'ap_invoices', 'label' => 'AP invoices', 'dated' => true],
            ]],
            ['key' => 'finance', 'label' => 'Finance', 'icon' => 'clipboard-data', 'reports' => [
                ['key' => 'pnl', 'label' => 'Profit & Loss', 'dated' => true, 'layout' => 'statement'],
                ['key' => 'today_profit', 'label' => 'Today profit', 'dated' => true, 'layout' => 'statement'],
                ['key' => 'monthly_summary', 'label' => 'Monthly summary', 'dated' => true, 'layout' => 'dashboard'],
                ['key' => 'gross_profit', 'label' => 'Gross profit', 'dated' => true, 'layout' => 'statement'],
                ['key' => 'accounting_health', 'label' => 'Accounting health check', 'dated' => true],
                ['key' => 'inventory_profit', 'label' => 'Profit by product', 'dated' => true, 'filters' => ['category', 'search']],
                ['key' => 'profit_by_category', 'label' => 'Profit by category', 'dated' => true],
                ['key' => 'profit_by_brand', 'label' => 'Profit by brand', 'dated' => true],
                ['key' => 'profit_by_size', 'label' => 'Profit by size', 'dated' => true],
                ['key' => 'profit_by_color', 'label' => 'Profit by colour', 'dated' => true],
                ['key' => 'cogs', 'label' => 'COGS', 'dated' => true],
                ['key' => 'expense_by_account', 'label' => 'Expense breakdown', 'dated' => true],
                ['key' => 'expenses', 'label' => 'Expense summary', 'dated' => true],
                ['key' => 'payments_all', 'label' => 'Payments', 'dated' => true, 'filters' => ['search']],
                ['key' => 'trial_balance', 'label' => 'Trial balance', 'dated' => true],
                ['key' => 'balance_sheet', 'label' => 'Balance sheet', 'dated' => true, 'as_of' => true, 'layout' => 'statement'],
                ['key' => 'cash_flow', 'label' => 'Cash flow', 'dated' => true, 'layout' => 'statement'],
            ]],
            ['key' => 'customers', 'label' => 'Patients / Receivables', 'icon' => 'people', 'reports' => [
                ['key' => 'customer_summary', 'label' => 'Patient summary', 'dated' => true, 'filters' => ['customer', 'search']],
                ['key' => 'customer_balance', 'label' => 'Patient balance', 'dated' => false, 'filters' => ['customer', 'search']],
                ['key' => 'customer_statement', 'label' => 'Patient statement', 'dated' => true, 'filters' => ['customer', 'search']],
                ['key' => 'ar', 'label' => 'Accounts receivable', 'dated' => false],
                ['key' => 'ar_aging', 'label' => 'Receivable aging', 'dated' => false],
                ['key' => 'ar_invoices', 'label' => 'AR invoices', 'dated' => true, 'filters' => ['customer']],
                ['key' => 'customer_payments', 'label' => 'Patient payments', 'dated' => true, 'filters' => ['customer']],
                ['key' => 'overdue_customers', 'label' => 'Overdue customers', 'dated' => false],
            ]],
            ['key' => 'suppliers', 'label' => 'Suppliers / Payables', 'icon' => 'truck', 'reports' => [
                ['key' => 'supplier_list', 'label' => 'Supplier list', 'dated' => false, 'filters' => ['search']],
                ['key' => 'supplier_summary', 'label' => 'Supplier summary', 'dated' => true, 'filters' => ['supplier', 'search']],
                ['key' => 'supplier_balance', 'label' => 'Supplier balance', 'dated' => false, 'filters' => ['supplier', 'search']],
                ['key' => 'supplier_statement', 'label' => 'Supplier statement', 'dated' => true, 'filters' => ['supplier', 'search']],
                ['key' => 'supplier_purchase_history', 'label' => 'Supplier purchase history', 'dated' => true, 'filters' => ['supplier']],
                ['key' => 'ap', 'label' => 'Accounts payable', 'dated' => false],
                ['key' => 'ap_aging', 'label' => 'Payable aging', 'dated' => false],
                ['key' => 'supplier_payments', 'label' => 'Supplier payments', 'dated' => true, 'filters' => ['supplier']],
                ['key' => 'overdue_suppliers', 'label' => 'Overdue suppliers', 'dated' => false],
            ]],
            ['key' => 'ledger', 'label' => 'Accounting / General ledger', 'icon' => 'journal-text', 'reports' => [
                ['key' => 'chart_of_accounts', 'label' => 'Chart of accounts', 'dated' => false],
                ['key' => 'journals', 'label' => 'Journal entries', 'dated' => true, 'filters' => ['search']],
                ['key' => 'journal_details', 'label' => 'Journal details', 'dated' => true],
                ['key' => 'gl', 'label' => 'General ledger', 'dated' => true, 'filters' => ['search']],
                ['key' => 'account_statement', 'label' => 'Account statement', 'dated' => true, 'filters' => ['search']],
                ['key' => 'account_bank', 'label' => 'Account & bank activity', 'dated' => true, 'filters' => ['search']],
                ['key' => 'opening_balances', 'label' => 'Opening balances', 'dated' => true],
                ['key' => 'cash_book', 'label' => 'Cash book', 'dated' => true],
                ['key' => 'bank_book', 'label' => 'Bank book', 'dated' => true],
                ['key' => 'day_book', 'label' => 'Day book', 'dated' => true],
                ['key' => 'posted_journals', 'label' => 'Posted journals', 'dated' => true],
                ['key' => 'unposted', 'label' => 'Unposted / draft documents', 'dated' => true],
                ['key' => 'void_journals', 'label' => 'Void / reversed', 'dated' => true],
            ]],
            ['key' => 'cash', 'label' => 'Cash & bank', 'icon' => 'cash-stack', 'reports' => [
                ['key' => 'cash_position', 'label' => 'Cash position', 'dated' => false],
                ['key' => 'money_balances', 'label' => 'Money account balances', 'dated' => false],
                ['key' => 'money_statement', 'label' => 'Money account statement', 'dated' => true, 'filters' => ['search']],
                ['key' => 'money_transfers', 'label' => 'Account transfers', 'dated' => true],
                ['key' => 'money_activity', 'label' => 'Money account activity', 'dated' => true, 'filters' => ['search']],
                ['key' => 'cash_in_out', 'label' => 'Cash in / out', 'dated' => true],
                ['key' => 'cash_transactions', 'label' => 'Cash transactions', 'dated' => true],
                ['key' => 'bank_transactions', 'label' => 'Bank transactions', 'dated' => true],
                ['key' => 'cashier', 'label' => 'Cashier report', 'dated' => true],
                ['key' => 'pos_closing', 'label' => 'POS closing', 'dated' => true],
                ['key' => 'daily_cash', 'label' => 'Daily cash closing', 'dated' => true],
                ['key' => 'branch_cash', 'label' => 'Branch cash', 'dated' => false],
            ]],
            ['key' => 'audit', 'label' => 'Audit & activity', 'icon' => 'shield-check', 'reports' => [
                ['key' => 'audit_trail', 'label' => 'Audit rows', 'dated' => true, 'filters' => $activityFilters],
                ['key' => 'login_history', 'label' => 'Login rows', 'dated' => true, 'filters' => ['user', 'search']],
                ['key' => 'recent_activity', 'label' => 'Recent activity', 'dated' => true, 'filters' => $activityFilters],
                ['key' => 'user_activity', 'label' => 'User activities', 'dated' => true, 'filters' => ['user']],
                ['key' => 'stock_audit', 'label' => 'Stock audit', 'dated' => true, 'filters' => ['user', 'search']],
                ['key' => 'sales_audit', 'label' => 'Sales audit', 'dated' => true, 'filters' => ['user', 'search']],
                ['key' => 'purchase_audit', 'label' => 'Purchase audit', 'dated' => true, 'filters' => ['user', 'search']],
                ['key' => 'payment_audit', 'label' => 'Payment audit', 'dated' => true, 'filters' => ['user', 'search']],
            ]],
            ['key' => 'tax', 'label' => 'Tax & compliance', 'icon' => 'receipt-cutoff', 'reports' => [
                ['key' => 'tax_summary', 'label' => 'Tax summary', 'dated' => true, 'layout' => 'statement'],
                ['key' => 'sales_tax', 'label' => 'Tax on sales', 'dated' => true],
                ['key' => 'purchase_tax', 'label' => 'Purchase tax', 'dated' => true],
                ['key' => 'tax_transactions', 'label' => 'Tax transactions', 'dated' => true, 'filters' => ['search']],
                ['key' => 'expense_by_branch', 'label' => 'Expense by branch', 'dated' => true],
                ['key' => 'reversed_journals', 'label' => 'Reversed journals', 'dated' => true],
                ['key' => 'unbalanced', 'label' => 'Unbalanced journals', 'dated' => false],
                ['key' => 'backdated', 'label' => 'Backdated journals', 'dated' => true],
            ]],
        ];
    }

    public function meta(string $type, ?string $groupHint = null): array
    {
        // Pharmacy-era keys that must keep resolving for saved links / exports.
        $legacyAlias = [
            'medicine_list' => 'product_list',
            'batch_stock' => 'batch_stock',
        ];
        $type = $legacyAlias[$type] ?? $type;
        $first = null;
        foreach ($this->catalog() as $group) {
            foreach ($group['reports'] as $rep) {
                if ($rep['key'] !== $type) {
                    continue;
                }
                $hit = $rep + ['group' => $group['key'], 'group_label' => $group['label'], 'icon' => $group['icon'] ?? 'bar-chart'];
                if ($groupHint && $group['key'] === $groupHint) {
                    return $hit;
                }
                if ($first === null) {
                    $first = $hit;
                }
            }
        }
        if ($first) {
            return $first;
        }
        throw new AppException('Unknown report', 404);
    }

    public function run(string $type, array $filters): array
    {
        $this->meta($type, $filters['_group'] ?? null);
        $ctx = $this->ctx($filters);
        $out = match ($type) {
            'daily_closing' => $this->dailyClosing($ctx),
            'daily_report' => $this->dailyReport($ctx),
            'overview' => $this->overview($ctx),
            'pnl' => $this->pnl($ctx),
            'today_profit' => $this->todayProfit($ctx),
            'monthly_summary' => $this->monthlySummary($ctx),
            'accounting_health' => ReportAccounting::accountingHealth($ctx),
            'balance_sheet' => $this->balanceSheet($ctx),
            'cash_flow' => $this->cashFlow($ctx),
            'chart_of_accounts' => $this->chartOfAccounts($ctx, $filters),
            'trial_balance' => $this->trialBalance($ctx),
            'gl' => $this->gl($ctx, $filters),
            'journals', 'posted_journals' => $this->journals($ctx, $filters, 'posted'),
            'journal_details' => $this->gl($ctx, $filters),
            'account_statement' => $this->accountBook($ctx, $filters, null),
            'account_bank' => $this->accountBank($ctx, $filters),
            'cash_book' => $this->accountBook($ctx, $filters, 'cash'),
            'bank_book' => $this->accountBook($ctx, $filters, 'bank'),
            'day_book' => $this->journals($ctx, $filters, 'posted'),
            'opening_balances' => $this->openingBalances($ctx, $filters),
            'unposted' => $this->unpostedDrafts($ctx),
            'void_journals', 'reversed_journals' => $this->journals($ctx, $filters, 'void'),
            'ar' => $this->partyBalances($ctx, $filters, 'customer'),
            'ap' => $this->partyBalances($ctx, $filters, 'supplier'),
            'customer_balance' => $this->partyBalances($ctx, $filters, 'customer'),
            'supplier_balance' => $this->partyBalances($ctx, $filters, 'supplier'),
            'ar_invoices' => $this->arInvoices($ctx, $filters),
            'ap_invoices' => $this->apInvoices($ctx, $filters),
            'customer_statement' => $this->customerStatement($ctx, $filters),
            'customer_summary' => $this->customerSummary($ctx, $filters),
            'supplier_statement' => $this->supplierStatement($ctx, $filters),
            'supplier_summary' => $this->supplierSummary($ctx, $filters),
            'supplier_list' => $this->supplierList($ctx, $filters),
            'supplier_purchase_history' => $this->purchaseBy($ctx, $filters, 's.name party'),
            'ar_aging' => $this->aging($ctx, 'customer'),
            'ap_aging' => $this->aging($ctx, 'supplier'),
            'customer_payments' => $this->payments($ctx, $filters, 'customer'),
            'supplier_payments' => $this->payments($ctx, $filters, 'supplier'),
            'payments_all' => $this->paymentsAll($ctx, $filters),
            'overdue_customers' => $this->overdue($ctx, 'customer'),
            'overdue_suppliers' => $this->overdue($ctx, 'supplier'),
            'cash_position' => $this->cashPosition($ctx),
            'money_balances' => $this->moneyBalances(),
            'money_statement' => $this->moneyStatement($ctx, $filters),
            'money_transfers' => $this->moneyTransfers($ctx, $filters),
            'money_activity' => $this->moneyActivity($ctx, $filters),
            'cash_in_out' => $this->cashInOut($ctx, $filters),
            'cash_transactions' => $this->accountBook($ctx, $filters, 'cash'),
            'bank_transactions' => $this->accountBook($ctx, $filters, 'bank'),
            'cashier' => $this->cashier($ctx, $filters),
            'pos_closing' => $this->posClosing($ctx, $filters),
            'daily_cash' => $this->dailyCash($ctx, $filters),
            'branch_cash' => $this->branchCash($ctx),
            'sales', 'sales_analysis' => $this->sales($ctx, $filters),
            'sales_detail' => $this->salesDetail($ctx, $filters),
            'sales_summary' => $this->salesSummary($ctx, $filters),
            'sales_by_product' => $this->salesBy($ctx, $filters, 'p.name product'),
            'sales_by_category' => $this->salesBy($ctx, $filters, 'COALESCE(cat.name,"Uncategorized") product'),
            'sales_by_brand' => $this->salesByDimension($ctx, $filters, 'brand'),
            'sales_by_size' => $this->salesByDimension($ctx, $filters, 'size'),
            'sales_by_color' => $this->salesByDimension($ctx, $filters, 'color'),
            'sales_by_customer' => $this->salesByCustomer($ctx, $filters),
            'sales_by_branch' => $this->salesByHeader($ctx, $filters, 'b.name'),
            'sales_by_store' => $this->salesByHeader($ctx, $filters, 'COALESCE(l.name,"—")'),
            'sales_by_employee' => $this->salesByHeader($ctx, $filters, 'COALESCE(u.full_name, u.username, "—")'),
            'sales_by_payment' => $this->salesByPayment($ctx, $filters),
            'sales_returns' => $this->salesReturns($ctx, $filters),
            'sales_return_summary' => $this->salesReturnSummary($ctx, $filters),
            'sales_return_detail' => $this->salesReturnDetail($ctx, $filters),
            'discounts' => $this->discounts($ctx, $filters),
            'sales_tax' => $this->salesTax($ctx, $filters),
            'purchases' => $this->purchases($ctx, $filters),
            'purchase_detail' => $this->purchaseDetail($ctx, $filters),
            'purchase_by_supplier' => $this->purchaseBy($ctx, $filters, 's.name party'),
            'purchase_by_product' => $this->purchaseByProduct($ctx, $filters),
            'purchase_returns' => $this->purchaseReturns($ctx, $filters),
            'purchase_tax' => $this->purchaseTax($ctx, $filters),
            'expenses' => $this->expenses($ctx, $filters),
            'expense_by_account' => $this->expenseBy($ctx, $filters, 'a.name account_name'),
            'expense_by_branch' => $this->expenseBy($ctx, $filters, 'b.name branch_name'),
            'product_list' => $this->productList($ctx, $filters),
            'medicine_list' => $this->productList($ctx, $filters),
            'variant_stock' => $this->variantStock($ctx, $filters),
            'product_by_category' => $this->productByDimension($ctx, $filters, 'category'),
            'product_by_brand' => $this->productByDimension($ctx, $filters, 'brand'),
            'product_by_size' => $this->productByDimension($ctx, $filters, 'size'),
            'product_by_color' => $this->productByDimension($ctx, $filters, 'color'),
            'gross_profit' => $this->grossProfit($ctx, $filters),
            'inventory' => $this->stockValuation($ctx, $filters),
            'current_stock' => $this->currentStock($ctx, $filters),
            'stock_valuation' => $this->stockValuation($ctx, $filters),
            'batch_stock' => $this->batchStock($ctx, $filters),
            'out_of_stock' => $this->outOfStock($ctx, $filters),
            'stock_movement' => $this->stockMovement($ctx, $filters),
            'stock_movement_summary' => $this->stockMovementSummary($ctx, $filters),
            'cogs' => $this->cogs($ctx, $filters),
            'inventory_profit' => $this->inventoryProfit($ctx, $filters),
            'profit_by_category' => $this->profitByDimension($ctx, $filters, 'category'),
            'profit_by_brand' => $this->profitByDimension($ctx, $filters, 'brand'),
            'profit_by_size' => $this->profitByDimension($ctx, $filters, 'size'),
            'profit_by_color' => $this->profitByDimension($ctx, $filters, 'color'),
            'stock_adjustments' => $this->stockAdjustments($ctx, $filters),
            'slow_moving' => $this->moving($ctx, $filters, 'slow'),
            'fast_moving' => $this->moving($ctx, $filters, 'fast'),
            'dead_stock' => $this->moving($ctx, $filters, 'dead'),
            'negative_stock' => $this->negativeStock($ctx, $filters),
            'stock_transfers' => $this->stockTransfers($ctx, $filters),
            'low_stock' => $this->lowStock($ctx, $filters),
            'stock_variance' => $this->stockVariance($ctx, $filters),
            'tax_summary' => $this->taxSummary($ctx, $filters),
            'tax_transactions' => $this->taxTransactions($ctx, $filters),
            'audit_trail' => $this->auditTrail($ctx, $filters, false),
            'recent_activity' => $this->auditTrail($ctx, $filters, true),
            'stock_audit' => $this->moduleAudit($ctx, $filters, 'inventory'),
            'sales_audit' => $this->moduleAudit($ctx, $filters, 'sales'),
            'purchase_audit' => $this->moduleAudit($ctx, $filters, 'purchases'),
            'payment_audit' => $this->moduleAudit($ctx, $filters, 'accounting'),
            'login_history' => $this->loginHistory($ctx, $filters),
            'unbalanced' => $this->unbalanced($ctx, $filters),
            'backdated' => $this->backdated($ctx, $filters),
            'user_activity' => $this->userActivity($ctx, $filters),
            default => throw new AppException('Unknown report', 404),
        };
        if (!isset($out['layout'])) {
            $out['layout'] = 'table';
        }
        return $out;
    }

    public function exportCsv(string $type, array $filters): void
    {
        $filters['per_page'] = 5000;
        $filters['page'] = 1;
        $data = $this->run($type, $filters);
        $rows = $data['rows'] ?? [];
        if (!$rows && !empty($data['sections'])) {
            foreach ($data['sections'] as $sec) {
                foreach ($sec['rows'] ?? [] as $row) {
                    $rows[] = array_merge(['section' => $sec['title'] ?? $sec['key'] ?? ''], $row);
                }
            }
        }
        if (!$rows) {
            Response::file($type . '.csv', "No data\n", 'text/csv');
        }
        $fh = fopen('php://temp', 'r+');
        fputcsv($fh, array_keys($rows[0]));
        foreach ($rows as $row) {
            fputcsv($fh, $row);
        }
        rewind($fh);
        Response::file($type . '.csv', stream_get_contents($fh), 'text/csv');
    }

    private function ctx(array $filters): array
    {
        $cid = Context::companyId();
        $to = $filters['as_of'] ?? $filters['to'] ?? date('Y-m-d');
        $from = $filters['from'] ?? date('Y-m-01');
        $je = Context::scope('je.branch_id', null);
        $si = Context::scope('si.branch_id', 'si.location_id');
        $pi = Context::scope('pi.branch_id', null);
        $pay = Context::scope('p.branch_id', null);
        $exp = Context::scope('e.branch_id', null);
        $txn = Context::scope('t.branch_id', 't.location_id');
        return [
            'cid' => $cid,
            'from' => $from,
            'to' => $to,
            'je' => $je,
            'jeAnd' => $je['sql'] === '1=1' ? '' : ' AND ' . $je['sql'],
            'si' => $si,
            'siAnd' => $si['sql'] === '1=1' ? '' : ' AND ' . $si['sql'],
            'pi' => $pi,
            'piAnd' => $pi['sql'] === '1=1' ? '' : ' AND ' . $pi['sql'],
            'pay' => $pay,
            'payAnd' => $pay['sql'] === '1=1' ? '' : ' AND ' . $pay['sql'],
            'exp' => $exp,
            'expAnd' => $exp['sql'] === '1=1' ? '' : ' AND ' . $exp['sql'],
            'txn' => $txn,
            'txnAnd' => $txn['sql'] === '1=1' ? '' : ' AND ' . $txn['sql'],
            'stockAnd' => Context::stockExtraSql('sb'),
        ];
    }

    private function like(array $filters): string
    {
        return '%' . trim((string) ($filters['search'] ?? $filters['q'] ?? '')) . '%';
    }

    /** Active users for Sales by user filter (reports.view). */
    public function salesStaffLookup(): array
    {
        $cid = Context::companyId();
        if (!$cid) {
            return [];
        }
        return DB::fetchAll(
            'SELECT u.id, u.full_name, u.username
             FROM users u
             WHERE u.company_id = ? AND u.archived_at IS NULL AND u.status = "active"
             ORDER BY u.full_name, u.username',
            [$cid]
        );
    }

    /** Posted sales invoices for invoice profitability picker. */
    public function salesInvoicesLookup(?string $q = null, int $limit = 60, int $includeId = 0, ?string $from = null, ?string $to = null): array
    {
        $cid = Context::companyId();
        if (!$cid) {
            return [];
        }
        $limit = max(1, min(100, $limit));
        $params = [$cid];
        $sql = 'SELECT si.id, si.invoice_no, si.invoice_date, si.total_amount, si.status, c.name AS customer_name
                FROM sales_invoices si
                JOIN customers c ON c.id = si.customer_id
                WHERE si.company_id = ? AND ' . SalesInvoiceScope::statusInSql('si');
        $from = trim((string) $from);
        $to = trim((string) $to);
        if ($from !== '') {
            $sql .= ' AND si.invoice_date >= ?';
            $params[] = $from;
        }
        if ($to !== '') {
            $sql .= ' AND si.invoice_date <= ?';
            $params[] = $to;
        }
        $q = trim((string) $q);
        if ($q !== '') {
            $sql .= ' AND (si.invoice_no LIKE ? OR c.name LIKE ?)';
            $like = '%' . $q . '%';
            $params[] = $like;
            $params[] = $like;
        }
        $sql .= ' ORDER BY si.invoice_date DESC, si.id DESC LIMIT ' . $limit;
        $rows = DB::fetchAll($sql, $params);
        if ($includeId > 0 && !array_filter($rows, static fn ($r) => (int) ($r['id'] ?? 0) === $includeId)) {
            $one = DB::fetch(
                'SELECT si.id, si.invoice_no, si.invoice_date, si.total_amount, si.status, c.name AS customer_name
                 FROM sales_invoices si
                 JOIN customers c ON c.id = si.customer_id
                 WHERE si.id = ? AND si.company_id = ?',
                [$includeId, $cid]
            );
            if ($one) {
                array_unshift($rows, $one);
            }
        }
        return $rows;
    }

    private function salesExtra(array $filters, string $invoiceAlias = 'si'): array
    {
        $sql = '';
        $params = [];
        if (!empty($filters['customer_id'])) {
            $sql .= ' AND ' . $invoiceAlias . '.customer_id = ?';
            $params[] = (int) $filters['customer_id'];
        }
        if (!empty($filters['category_id'])) {
            $sql .= ' AND EXISTS (SELECT 1 FROM sales_invoice_items xii JOIN products xp ON xp.id = xii.product_id WHERE xii.sales_invoice_id = ' . $invoiceAlias . '.id AND xp.category_id = ?)';
            $params[] = (int) $filters['category_id'];
        }
        if (!empty($filters['branch_id'])) {
            $sql .= ' AND ' . $invoiceAlias . '.branch_id = ?';
            $params[] = (int) $filters['branch_id'];
        }
        if (!empty($filters['location_id']) || !empty($filters['store_id'])) {
            $sql .= ' AND ' . $invoiceAlias . '.location_id = ?';
            $params[] = (int) ($filters['location_id'] ?? $filters['store_id']);
        }
        $invType = strtolower(trim((string) ($filters['invoice_type'] ?? '')));
        if (in_array($invType, ['standard', 'pos'], true)) {
            $sql .= ' AND ' . $invoiceAlias . '.invoice_type = ?';
            $params[] = $invType;
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $sql .= ' AND (' . $invoiceAlias . '.invoice_no LIKE ? OR c.name LIKE ?)';
            $like = '%' . $q . '%';
            $params[] = $like;
            $params[] = $like;
        }
        return [$sql, $params];
    }

    private function auditExtra(array $filters, bool $appOnly = false): array
    {
        $sql = '';
        $params = [];
        if ($appOnly) {
            $sql .= ' AND a.action NOT IN ("LOGIN","LOGOUT")';
        }
        if (!empty($filters['user_id'])) {
            $sql .= ' AND a.user_id = ?';
            $params[] = (int) $filters['user_id'];
        }
        $source = strtolower(trim((string) ($filters['source'] ?? '')));
        if ($source && $source !== 'all') {
            $map = [
                'login' => 'a.action IN ("LOGIN","LOGOUT")',
                'sales' => 'a.entity_type IN ("sales_invoice","sales_order","quotation","sales_return","delivery")',
                'purchases' => 'a.entity_type IN ("purchase_invoice","purchase_order","purchase_return","goods_receipt")',
                'inventory' => 'a.entity_type IN ("stock_transfer","stock_adjustment","stock_count","product")',
                'accounting' => 'a.entity_type IN ("journal_entry","payment","expense")',
                'settings' => 'a.entity_type IN ("settings","user","role","customer","supplier")',
            ];
            if (isset($map[$source])) {
                $sql .= ' AND ' . $map[$source];
            } else {
                $sql .= ' AND a.entity_type = ?';
                $params[] = $source;
            }
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $sql .= ' AND (a.action LIKE ? OR a.entity_type LIKE ? OR u.full_name LIKE ? OR u.username LIKE ? OR a.ip_address LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like, $like, $like);
        }
        return [$sql, $params];
    }

    private function paged(string $sql, array $params, array $filters): array
    {
        $page = max(1, (int) ($filters['page'] ?? 1));
        $per = min(5000, max(10, (int) ($filters['per_page'] ?? 50)));
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM (' . $sql . ') x', $params)['c'];
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll($sql . ' LIMIT ' . $per . ' OFFSET ' . $offset, $params);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per, 'layout' => 'table'];
    }

    private function all(array $rows, array $summary = []): array
    {
        return ['rows' => $rows, 'total' => count($rows), 'page' => 1, 'per_page' => max(count($rows), 1), 'summary' => $summary ?: null, 'layout' => 'table'];
    }

    private function statement(array $rows, array $summary = []): array
    {
        $out = $this->all($rows, $summary);
        $out['layout'] = 'statement';
        return $out;
    }

    private function accountActivity(array $ctx, ?string $from, string $to): array
    {
        $params = [$to];
        $dateSql = 'je.status = "posted" AND je.entry_date <= ?';
        if ($from !== null) {
            $dateSql .= ' AND je.entry_date >= ?';
            $params[] = $from;
        }
        $params = array_merge($params, $ctx['je']['params'], [$ctx['cid']]);
        return DB::fetchAll(
            'SELECT a.id, a.code, a.name, a.account_type, a.account_subtype,
                    COALESCE(SUM(jl.debit),0) debit, COALESCE(SUM(jl.credit),0) credit
             FROM accounts a
             LEFT JOIN journal_lines jl ON jl.account_id = a.id
             LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND ' . $dateSql . $ctx['jeAnd'] . '
             WHERE a.company_id = ?
             GROUP BY a.id
             ORDER BY a.code',
            $params
        );
    }

    private function net(array $row): float
    {
        $d = (float) $row['debit'];
        $c = (float) $row['credit'];
        if (in_array($row['account_type'], ['asset', 'expense'], true)) {
            return round($d - $c, 4);
        }
        return round($c - $d, 4);
    }

    private function sumType(array $rows, string $type, ?string $subtype = null): float
    {
        $n = 0.0;
        foreach ($rows as $row) {
            if ($row['account_type'] !== $type) {
                continue;
            }
            if ($subtype !== null && ($row['account_subtype'] ?? '') !== $subtype) {
                continue;
            }
            $n += $this->net($row);
        }
        return round($n, 4);
    }

    private function line(string $label, $amount, bool $bold = false, bool $indent = false): array
    {
        return ['line' => $label, 'amount' => Money::round((float) $amount), 'bold' => $bold ? 1 : 0, 'indent' => $indent ? 1 : 0];
    }

    private function overview(array $ctx): array
    {
        $asOf = $this->accountActivity($ctx, null, $ctx['to']);
        $pnl = ReportAccounting::periodPnl($ctx);
        $revenue = $pnl['revenue'];
        $cogs = $pnl['cogs'];
        $opex = $pnl['expenses'];
        $gross = $pnl['gross_profit'];
        $net = $pnl['net_profit'];
        $salesOps = ReportAccounting::postedSalesTotals($ctx);
        $collections = ReportAccounting::customerCollections($ctx);
        $cash = $this->sumType($asOf, 'asset', 'cash');
        $bank = $this->sumType($asOf, 'asset', 'bank');
        $ar = $this->sumType($asOf, 'asset', 'ar');
        $ap = $this->sumType($asOf, 'liability', 'ap');
        $inv = $this->sumType($asOf, 'asset', 'inventory');
        return [
            'layout' => 'dashboard',
            'rows' => [],
            'total' => 0,
            'page' => 1,
            'per_page' => 1,
            'kpis' => [
                'revenue' => $revenue,
                'cogs' => $cogs,
                'expenses' => $opex,
                'gross_profit' => $gross,
                'net_profit' => $net,
                'net_sales_ops' => $salesOps['net_sales'],
                'customer_collections' => $collections,
                'receivable' => $ar,
                'payable' => $ap,
                'cash' => $cash,
                'bank' => $bank,
                'inventory' => $inv,
            ],
            'aging_ar' => $this->aging($ctx, 'customer')['rows'] ?? [],
            'aging_ap' => $this->aging($ctx, 'supplier')['rows'] ?? [],
        ];
    }

    /**
     * Staff daily report — sales + purchases only (simple end-of-day sheet).
     * Full ops stay on daily_report (admin).
     *
     * Date match uses activity day (posted_at / created_at), not only invoice_date,
     * so back-dated invoices posted today still appear on today's closing.
     */
    private function dailyClosing(array $ctx): array
    {
        $cid = $ctx['cid'];
        $from = $ctx['from'];
        $to = $ctx['to'];
        $limit = 100;

        // Branch scope only (same as purchases) so store switch does not hide POS sales
        $siScope = Context::scope('si.branch_id', null);
        $siAnd = $siScope['sql'] === '1=1' ? '' : ' AND ' . $siScope['sql'];
        $siParams = $siScope['params'];

        $salesDay = 'DATE(COALESCE(si.posted_at, si.created_at, si.invoice_date))';
        $purchDay = 'DATE(COALESCE(pi.posted_at, pi.created_at, pi.invoice_date))';

        $salesSum = DB::fetch(
            'SELECT COUNT(*) invoices,
                    COALESCE(SUM(si.total_amount),0) total,
                    COALESCE(SUM(si.paid_amount),0) paid,
                    COALESCE(SUM(si.total_amount - si.paid_amount),0) credit
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND ' . $salesDay . ' BETWEEN ? AND ?' . $siAnd,
            array_merge([$cid, $from, $to], $siParams)
        ) ?: [];

        $salesRows = DB::fetchAll(
            'SELECT si.invoice_no doc_no, si.invoice_date doc_date,
                    COALESCE(c.name, "—") customer, si.status, si.total_amount amount, si.paid_amount paid,
                    (si.total_amount - si.paid_amount) credit,
                    DATE(COALESCE(si.posted_at, si.created_at, si.invoice_date)) activity_date
             FROM sales_invoices si
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND ' . $salesDay . ' BETWEEN ? AND ?' . $siAnd . '
             ORDER BY COALESCE(si.posted_at, si.created_at) DESC, si.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $siParams)
        );

        $purchSum = DB::fetch(
            'SELECT COUNT(*) invoices,
                    COALESCE(SUM(pi.total_amount),0) total,
                    COALESCE(SUM(pi.paid_amount),0) paid,
                    COALESCE(SUM(pi.total_amount - pi.paid_amount),0) due
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND ' . $purchDay . ' BETWEEN ? AND ?' . $ctx['piAnd'],
            array_merge([$cid, $from, $to], $ctx['pi']['params'])
        ) ?: [];

        $purchRows = DB::fetchAll(
            'SELECT pi.invoice_no doc_no, pi.invoice_date doc_date,
                    s.name supplier, pi.status, pi.total_amount amount, pi.paid_amount paid,
                    (pi.total_amount - pi.paid_amount) due,
                    DATE(COALESCE(pi.posted_at, pi.created_at, pi.invoice_date)) activity_date
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND ' . $purchDay . ' BETWEEN ? AND ?' . $ctx['piAnd'] . '
             ORDER BY COALESCE(pi.posted_at, pi.created_at) DESC, pi.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['pi']['params'])
        );

        $salesTotal = Money::round((float) ($salesSum['total'] ?? 0));
        $salesPaid = Money::round((float) ($salesSum['paid'] ?? 0));
        $salesCredit = Money::round((float) ($salesSum['credit'] ?? 0));
        $purchTotal = Money::round((float) ($purchSum['total'] ?? 0));
        $purchPaid = Money::round((float) ($purchSum['paid'] ?? 0));
        $purchDue = Money::round((float) ($purchSum['due'] ?? 0));
        $glCtx = $this->ctx(['from' => $from, 'to' => $to]);
        $pnl = ReportAccounting::periodPnl($glCtx);
        $collections = ReportAccounting::customerCollections($glCtx);

        $sections = [
            [
                'key' => 'sales',
                'title' => 'Sales today',
                'count' => (int) ($salesSum['invoices'] ?? 0),
                'total' => $salesTotal,
                'rows' => $salesRows,
            ],
            [
                'key' => 'purchases',
                'title' => 'Purchases today',
                'count' => (int) ($purchSum['invoices'] ?? 0),
                'total' => $purchTotal,
                'rows' => $purchRows,
            ],
        ];

        $flat = [];
        foreach ($sections as $sec) {
            foreach ($sec['rows'] as $row) {
                $flat[] = array_merge(['section' => $sec['title']], $row);
            }
        }

        return [
            'layout' => 'daily',
            'closing' => true,
            'staff_simple' => true,
            'rows' => $flat,
            'total' => count($flat),
            'page' => 1,
            'per_page' => max(count($flat), 1),
            'kpis' => [
                'sales' => $salesTotal,
                'sales_paid' => $salesPaid,
                'sales_credit' => $salesCredit,
                'sales_count' => (int) ($salesSum['invoices'] ?? 0),
                'customer_collections' => $collections,
                'revenue_gl' => $pnl['revenue'],
                'cogs_gl' => $pnl['cogs'],
                'net_profit_gl' => $pnl['net_profit'],
                'purchases' => $purchTotal,
                'purchases_paid' => $purchPaid,
                'purchases_due' => $purchDue,
                'purchases_count' => (int) ($purchSum['invoices'] ?? 0),
            ],
            'cash' => [],
            'sections' => $sections,
            'note' => 'Sales uses posting/activity day; profit KPIs use general ledger by entry date. Collections are patient payments, not sales.',
        ];
    }

    /** One-screen ops summary: sales, purchases, stock, cash, and key activity for the date range. */
    private function dailyReport(array $ctx): array
    {
        $cid = $ctx['cid'];
        $from = $ctx['from'];
        $to = $ctx['to'];
        $limit = 80;

        $salesSum = DB::fetch(
            'SELECT COUNT(*) invoices, COALESCE(SUM(si.total_amount),0) total, COALESCE(SUM(si.paid_amount),0) paid,
                    COALESCE(SUM(si.total_amount - si.paid_amount),0) outstanding,
                    COALESCE(SUM(si.discount_amount),0) discount, COALESCE(SUM(si.tax_amount),0) tax,
                    COALESCE(SUM(si.cogs_amount),0) cogs,
                    COALESCE(SUM(si.total_amount - si.cogs_amount),0) gross_profit
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'],
            array_merge([$cid, $from, $to], $ctx['si']['params'])
        ) ?: [];

        $salesRows = DB::fetchAll(
            'SELECT si.invoice_no doc_no, si.invoice_date doc_date, c.name party, si.status,
                    si.total_amount amount, si.paid_amount paid, (si.total_amount - si.paid_amount) balance
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . '
             ORDER BY si.invoice_date DESC, si.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['si']['params'])
        );

        $sr = Context::scope('sr.branch_id', 'sr.location_id');
        $srAnd = $sr['sql'] === '1=1' ? '' : ' AND ' . $sr['sql'];
        $salesRetSum = DB::fetch(
            'SELECT COUNT(*) docs, COALESCE(SUM(sr.total_amount),0) total
             FROM sales_returns sr
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $srAnd,
            array_merge([$cid, $from, $to], $sr['params'])
        ) ?: [];
        $salesRetRows = DB::fetchAll(
            'SELECT sr.return_no doc_no, sr.return_date doc_date, c.name party, sr.status, sr.total_amount amount
             FROM sales_returns sr
             JOIN customers c ON c.id = sr.customer_id
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $srAnd . '
             ORDER BY sr.return_date DESC, sr.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $sr['params'])
        );

        $purchaseSum = DB::fetch(
            'SELECT COUNT(*) invoices, COALESCE(SUM(pi.total_amount),0) total, COALESCE(SUM(pi.paid_amount),0) paid,
                    COALESCE(SUM(pi.total_amount - pi.paid_amount),0) outstanding
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'],
            array_merge([$cid, $from, $to], $ctx['pi']['params'])
        ) ?: [];
        $purchaseRows = DB::fetchAll(
            'SELECT pi.invoice_no doc_no, pi.invoice_date doc_date, s.name party, pi.status,
                    pi.total_amount amount, pi.paid_amount paid, (pi.total_amount - pi.paid_amount) balance
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'] . '
             ORDER BY pi.invoice_date DESC, pi.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['pi']['params'])
        );

        $pr = Context::scope('pr.branch_id', 'pr.location_id');
        $prAnd = $pr['sql'] === '1=1' ? '' : ' AND ' . $pr['sql'];
        $purchRetSum = DB::fetch(
            'SELECT COUNT(*) docs, COALESCE(SUM(pr.total_amount),0) total
             FROM purchase_returns pr
             WHERE pr.company_id = ? AND pr.status = "posted" AND pr.return_date BETWEEN ? AND ?' . $prAnd,
            array_merge([$cid, $from, $to], $pr['params'])
        ) ?: [];
        $purchRetRows = DB::fetchAll(
            'SELECT pr.return_no doc_no, pr.return_date doc_date, s.name party, pr.status, pr.total_amount amount
             FROM purchase_returns pr
             JOIN suppliers s ON s.id = pr.supplier_id
             WHERE pr.company_id = ? AND pr.status = "posted" AND pr.return_date BETWEEN ? AND ?' . $prAnd . '
             ORDER BY pr.return_date DESC, pr.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $pr['params'])
        );

        $po = Context::scope('po.branch_id', 'po.location_id');
        $poAnd = $po['sql'] === '1=1' ? '' : ' AND ' . $po['sql'];
        $poRows = DB::fetchAll(
            'SELECT po.po_no doc_no, DATE(po.approved_at) doc_date, s.name party, po.status, po.total_amount amount
             FROM purchase_orders po
             JOIN suppliers s ON s.id = po.supplier_id
             WHERE po.company_id = ? AND po.approved_at IS NOT NULL
               AND DATE(po.approved_at) BETWEEN ? AND ?' . $poAnd . '
             ORDER BY po.approved_at DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $po['params'])
        );

        $grn = Context::scope('gr.branch_id', 'gr.location_id');
        $grnAnd = $grn['sql'] === '1=1' ? '' : ' AND ' . $grn['sql'];
        $grnRows = DB::fetchAll(
            'SELECT gr.grn_no doc_no, gr.grn_date doc_date, COALESCE(s.name,"—") party, gr.status,
                    COALESCE((SELECT SUM(gri.quantity * gri.unit_cost) FROM goods_receipt_items gri WHERE gri.goods_receipt_id = gr.id),0) amount
             FROM goods_receipts gr
             LEFT JOIN purchase_orders po ON po.id = gr.purchase_order_id
             LEFT JOIN suppliers s ON s.id = po.supplier_id
             WHERE gr.company_id = ? AND gr.status = "posted" AND gr.grn_date BETWEEN ? AND ?' . $grnAnd . '
             ORDER BY gr.grn_date DESC, gr.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $grn['params'])
        );

        $custPaySum = DB::fetch(
            'SELECT COUNT(*) docs, COALESCE(SUM(p.amount),0) total
             FROM payments p
             WHERE p.company_id = ? AND p.party_type = "customer" AND p.status = "posted"
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'],
            array_merge([$cid, $from, $to], $ctx['pay']['params'])
        ) ?: [];
        $custPayRows = DB::fetchAll(
            'SELECT p.payment_no doc_no, p.payment_date doc_date, COALESCE(c.name,"—") party,
                    pm.name method, p.amount amount, p.direction
             FROM payments p
             LEFT JOIN customers c ON c.id = p.customer_id
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             WHERE p.company_id = ? AND p.party_type = "customer" AND p.status = "posted"
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'] . '
             ORDER BY p.payment_date DESC, p.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['pay']['params'])
        );

        $supPaySum = DB::fetch(
            'SELECT COUNT(*) docs, COALESCE(SUM(p.amount),0) total
             FROM payments p
             WHERE p.company_id = ? AND p.party_type = "supplier" AND p.status = "posted"
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'],
            array_merge([$cid, $from, $to], $ctx['pay']['params'])
        ) ?: [];
        $supPayRows = DB::fetchAll(
            'SELECT p.payment_no doc_no, p.payment_date doc_date, COALESCE(s.name,"—") party,
                    pm.name method, p.amount amount, p.direction
             FROM payments p
             LEFT JOIN suppliers s ON s.id = p.supplier_id
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             WHERE p.company_id = ? AND p.party_type = "supplier" AND p.status = "posted"
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'] . '
             ORDER BY p.payment_date DESC, p.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['pay']['params'])
        );

        $expSum = DB::fetch(
            'SELECT COUNT(*) docs, COALESCE(SUM(e.amount),0) total
             FROM expenses e
             WHERE e.company_id = ? AND e.status IN ("posted","paid") AND e.expense_date BETWEEN ? AND ?' . $ctx['expAnd'],
            array_merge([$cid, $from, $to], $ctx['exp']['params'])
        ) ?: [];
        $expRows = DB::fetchAll(
            'SELECT e.expense_no doc_no, e.expense_date doc_date, a.name party, e.status, e.amount amount, e.description note
             FROM expenses e
             JOIN accounts a ON a.id = e.account_id
             WHERE e.company_id = ? AND e.status IN ("posted","paid") AND e.expense_date BETWEEN ? AND ?' . $ctx['expAnd'] . '
             ORDER BY e.expense_date DESC, e.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['exp']['params'])
        );

        $stockSum = DB::fetch(
            'SELECT COUNT(*) moves, COALESCE(SUM(t.qty_in),0) qty_in, COALESCE(SUM(t.qty_out),0) qty_out,
                    COALESCE(SUM(t.qty_in * t.unit_cost),0) value_in, COALESCE(SUM(t.qty_out * t.unit_cost),0) value_out
             FROM inventory_transactions t
             WHERE t.company_id = ? AND DATE(t.created_at) BETWEEN ? AND ?' . $ctx['txnAnd'],
            array_merge([$cid, $from, $to], $ctx['txn']['params'])
        ) ?: [];
        $stockRows = DB::fetchAll(
            'SELECT DATE(t.created_at) doc_date, t.txn_type, t.reference_no doc_no, p.sku, p.name product,
                    l.name location, t.qty_in, t.qty_out, t.unit_cost
             FROM inventory_transactions t
             JOIN products p ON p.id = t.product_id
             JOIN locations l ON l.id = t.location_id
             WHERE t.company_id = ? AND DATE(t.created_at) BETWEEN ? AND ?' . $ctx['txnAnd'] . '
             ORDER BY t.id DESC LIMIT ' . $limit,
            array_merge([$cid, $from, $to], $ctx['txn']['params'])
        );

        $cashRow = DB::fetch(
            'SELECT
                    SUM(CASE WHEN a.account_subtype = "cash" THEN jl.debit ELSE 0 END) cash_in,
                    SUM(CASE WHEN a.account_subtype = "cash" THEN jl.credit ELSE 0 END) cash_out,
                    SUM(CASE WHEN a.account_subtype = "bank" THEN jl.debit ELSE 0 END) bank_in,
                    SUM(CASE WHEN a.account_subtype = "bank" THEN jl.credit ELSE 0 END) bank_out,
                    SUM(CASE WHEN a.account_subtype IN ("mobile","wallet","card") THEN jl.debit ELSE 0 END) mobile_in,
                    SUM(CASE WHEN a.account_subtype IN ("mobile","wallet","card") THEN jl.credit ELSE 0 END) mobile_out
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?
               AND a.account_subtype IN ("cash","bank","mobile","card","wallet")' . $ctx['jeAnd'],
            array_merge([$cid, $from, $to], $ctx['je']['params'])
        ) ?: [];

        $activityRows = DB::fetchAll(
            'SELECT a.created_at, a.action, a.entity_type, a.entity_id,
                    COALESCE(u.full_name, u.username, "—") user_name
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.company_id = ? AND DATE(a.created_at) BETWEEN ? AND ?
               AND a.action NOT IN ("LOGIN","LOGOUT")
             ORDER BY a.id DESC LIMIT ' . $limit,
            [$cid, $from, $to]
        );

        $salesTotal = Money::round((float) ($salesSum['total'] ?? 0));
        $salesRet = Money::round((float) ($salesRetSum['total'] ?? 0));
        $purchTotal = Money::round((float) ($purchaseSum['total'] ?? 0));
        $purchRet = Money::round((float) ($purchRetSum['total'] ?? 0));
        $netSales = Money::round($salesTotal - $salesRet);
        $grossInv = Money::round((float) ($salesSum['gross_profit'] ?? 0) - $salesRet);
        $pnl = ReportAccounting::periodPnl($ctx);

        $sections = [
            ['key' => 'sales', 'title' => 'Sales invoices', 'count' => (int) ($salesSum['invoices'] ?? 0), 'total' => $salesTotal, 'rows' => $salesRows],
            ['key' => 'sales_returns', 'title' => 'Sales returns', 'count' => (int) ($salesRetSum['docs'] ?? 0), 'total' => $salesRet, 'rows' => $salesRetRows],
            ['key' => 'purchases', 'title' => 'Purchase invoices', 'count' => (int) ($purchaseSum['invoices'] ?? 0), 'total' => $purchTotal, 'rows' => $purchaseRows],
            ['key' => 'purchase_returns', 'title' => 'Purchase returns', 'count' => (int) ($purchRetSum['docs'] ?? 0), 'total' => $purchRet, 'rows' => $purchRetRows],
            ['key' => 'po_approved', 'title' => 'POs approved', 'count' => count($poRows), 'total' => Money::round(array_sum(array_map(fn ($r) => (float) $r['amount'], $poRows))), 'rows' => $poRows],
            ['key' => 'grn', 'title' => 'Goods received (GRN)', 'count' => count($grnRows), 'total' => Money::round(array_sum(array_map(fn ($r) => (float) $r['amount'], $grnRows))), 'rows' => $grnRows],
            ['key' => 'customer_payments', 'title' => 'Patient receipts', 'count' => (int) ($custPaySum['docs'] ?? 0), 'total' => Money::round((float) ($custPaySum['total'] ?? 0)), 'rows' => $custPayRows],
            ['key' => 'supplier_payments', 'title' => 'Supplier payments', 'count' => (int) ($supPaySum['docs'] ?? 0), 'total' => Money::round((float) ($supPaySum['total'] ?? 0)), 'rows' => $supPayRows],
            ['key' => 'expenses', 'title' => 'Expenses', 'count' => (int) ($expSum['docs'] ?? 0), 'total' => Money::round((float) ($expSum['total'] ?? 0)), 'rows' => $expRows],
            ['key' => 'stock', 'title' => 'Stock movements', 'count' => (int) ($stockSum['moves'] ?? 0), 'total' => null, 'rows' => $stockRows],
            ['key' => 'activity', 'title' => 'System activity', 'count' => count($activityRows), 'total' => null, 'rows' => $activityRows],
        ];

        $flat = [];
        foreach ($sections as $sec) {
            foreach ($sec['rows'] as $row) {
                $flat[] = array_merge(['section' => $sec['title']], $row);
            }
        }

        return [
            'layout' => 'daily',
            'rows' => $flat,
            'total' => count($flat),
            'page' => 1,
            'per_page' => max(count($flat), 1),
            'kpis' => [
                'sales' => $salesTotal,
                'sales_count' => (int) ($salesSum['invoices'] ?? 0),
                'sales_returns' => $salesRet,
                'net_sales' => $netSales,
                'gross_profit_invoice' => $grossInv,
                'revenue_gl' => $pnl['revenue'],
                'cogs_gl' => $pnl['cogs'],
                'gross_profit_gl' => $pnl['gross_profit'],
                'expenses_gl' => $pnl['expenses'],
                'net_profit_gl' => $pnl['net_profit'],
                'purchases' => $purchTotal,
                'purchase_returns' => $purchRet,
                'customer_receipts' => Money::round((float) ($custPaySum['total'] ?? 0)),
                'supplier_payments' => Money::round((float) ($supPaySum['total'] ?? 0)),
                'expenses' => Money::round((float) ($expSum['total'] ?? 0)),
                'stock_in' => Money::round((float) ($stockSum['qty_in'] ?? 0)),
                'stock_out' => Money::round((float) ($stockSum['qty_out'] ?? 0)),
                'cash_in' => Money::round((float) ($cashRow['cash_in'] ?? 0) + (float) ($cashRow['bank_in'] ?? 0) + (float) ($cashRow['mobile_in'] ?? 0)),
                'cash_out' => Money::round((float) ($cashRow['cash_out'] ?? 0) + (float) ($cashRow['bank_out'] ?? 0) + (float) ($cashRow['mobile_out'] ?? 0)),
            ],
            'cash' => [
                'cash_in' => Money::round((float) ($cashRow['cash_in'] ?? 0)),
                'cash_out' => Money::round((float) ($cashRow['cash_out'] ?? 0)),
                'bank_in' => Money::round((float) ($cashRow['bank_in'] ?? 0)),
                'bank_out' => Money::round((float) ($cashRow['bank_out'] ?? 0)),
                'mobile_in' => Money::round((float) ($cashRow['mobile_in'] ?? 0)),
                'mobile_out' => Money::round((float) ($cashRow['mobile_out'] ?? 0)),
            ],
            'sections' => $sections,
        ];
    }

    private function pnl(array $ctx): array
    {
        $rows = $this->accountActivity($ctx, $ctx['from'], $ctx['to']);
        $revRows = [];
        $opexRows = [];
        $revGl = 0.0;
        $cogsGl = $this->sumType($rows, 'expense', 'cogs');
        $opex = 0.0;
        $otherInc = 0.0;
        foreach ($rows as $row) {
            $n = $this->net($row);
            if (abs($n) < 0.0001) {
                continue;
            }
            if ($row['account_type'] === 'revenue') {
                $revRows[] = $this->line($row['code'] . '  ' . $row['name'], $n, false, true);
                $revGl += $n;
            } elseif ($row['account_type'] === 'expense' && ($row['account_subtype'] ?? '') !== 'cogs') {
                $opexRows[] = $this->line($row['code'] . '  ' . $row['name'], $n, false, true);
                $opex += $n;
            }
        }
        $gross = $revGl - $cogsGl;
        $net = $gross - $opex;
        $out = [
            $this->line('Revenue (posted journals)', $revGl, true),
        ];
        $out = array_merge($out, $revRows ?: [$this->line('No revenue in period', 0, false, true)]);
        $out[] = $this->line('Cost of Goods Sold', $cogsGl);
        $out[] = $this->line('Gross Profit', $gross, true);
        $out[] = $this->line('Operating Expenses', $opex, true);
        $out = array_merge($out, $opexRows);
        $out[] = $this->line($net >= 0 ? 'Net Profit' : 'Net Loss', $net, true);
        return $this->statement($out, [
            'revenue' => $revGl,
            'cogs' => $cogsGl,
            'gross_profit' => $gross,
            'expenses' => $opex,
            'net_profit' => $net,
        ]);
    }

    /** Net profit for the selected period from posted journals (not cash flow). */
    private function todayProfit(array $ctx): array
    {
        $pnl = ReportAccounting::periodPnl($ctx);
        $salesOps = ReportAccounting::postedSalesTotals($ctx);
        $collections = ReportAccounting::customerCollections($ctx);
        $rows = [
            $this->line('Revenue (general ledger)', $pnl['revenue'], true),
            $this->line('Net sales (posted invoices − returns)', $salesOps['net_sales'], false, true),
            $this->line('Patient collections (not revenue)', $collections, false, true),
            $this->line('Cost of goods sold', $pnl['cogs']),
            $this->line('Gross profit', $pnl['gross_profit'], true),
            $this->line('Operating expenses', $pnl['expenses'], true),
            $this->line($pnl['net_profit'] >= 0 ? 'Net profit' : 'Net loss', $pnl['net_profit'], true),
        ];
        return $this->statement($rows, array_merge($pnl, [
            'net_sales_ops' => $salesOps['net_sales'],
            'customer_collections' => $collections,
        ]));
    }

    private function monthlySummary(array $ctx): array
    {
        $overview = $this->overview($ctx);
        $salesOps = ReportAccounting::postedSalesTotals($ctx);
        $purch = DB::fetch(
            'SELECT COALESCE(SUM(pi.total_amount),0) t FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'],
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params'])
        );
        $overview['kpis']['purchases'] = Money::round((float) ($purch['t'] ?? 0));
        $overview['kpis']['sales_invoices'] = $salesOps['sales'];
        $overview['kpis']['sales_returns'] = $salesOps['returns'];
        $overview['label'] = 'Monthly summary';
        return $overview;
    }

    private function balanceSheet(array $ctx): array
    {
        $asOf = $this->accountActivity($ctx, null, $ctx['to']);
        $unclosedPnl = ReportAccounting::unclosedPnlThrough($ctx);
        $out = [$this->line('ASSETS', 0, true)];
        $assets = 0.0;
        $liab = 0.0;
        $eq = 0.0;
        foreach ($asOf as $row) {
            $n = $this->net($row);
            if (abs($n) < 0.0001) {
                continue;
            }
            if ($row['account_type'] === 'asset') {
                $out[] = $this->line($row['code'] . '  ' . $row['name'], $n, false, true);
                $assets += $n;
            }
        }
        $out[] = $this->line('Total Assets', $assets, true);
        $out[] = $this->line('LIABILITIES', 0, true);
        foreach ($asOf as $row) {
            $n = $this->net($row);
            if (abs($n) < 0.0001 || $row['account_type'] !== 'liability') {
                continue;
            }
            $out[] = $this->line($row['code'] . '  ' . $row['name'], $n, false, true);
            $liab += $n;
        }
        $out[] = $this->line('Total Liabilities', $liab, true);
        $out[] = $this->line('EQUITY', 0, true);
        foreach ($asOf as $row) {
            $n = $this->net($row);
            if (abs($n) < 0.0001 || $row['account_type'] !== 'equity') {
                continue;
            }
            $out[] = $this->line($row['code'] . '  ' . $row['name'], $n, false, true);
            $eq += $n;
        }
        $out[] = $this->line('Accumulated profit / loss (unclosed P&L)', $unclosedPnl, false, true);
        $eq += $unclosedPnl;
        $out[] = $this->line('Total Equity', $eq, true);
        $out[] = $this->line('Liabilities + Equity', $liab + $eq, true);
        $imbalance = Money::round($assets - ($liab + $eq));
        $balanced = abs($imbalance) < 0.05;
        return $this->statement($out, [
            'assets' => $assets,
            'liabilities' => $liab,
            'equity' => $eq,
            'unclosed_pnl' => $unclosedPnl,
            'imbalance' => $imbalance,
            'balanced' => $balanced ? 1 : 0,
        ]);
    }

    private function cashFlow(array $ctx): array
    {
        $cashIds = DB::fetchAll(
            'SELECT id FROM accounts WHERE company_id = ? AND account_subtype IN ("cash","bank","mobile","card","wallet") AND is_active = 1',
            [$ctx['cid']]
        );
        $ids = array_map(static fn ($r) => (int) $r['id'], $cashIds);
        if (!$ids) {
            return $this->statement([$this->line('No cash/bank accounts', 0)]);
        }
        $in = implode(',', array_fill(0, count($ids), '?'));
        $opening = (float) DB::fetch(
            'SELECT COALESCE(SUM(jl.debit - jl.credit),0) t
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date < ? AND jl.account_id IN (' . $in . ')' . $ctx['jeAnd'],
            array_merge([$ctx['cid'], $ctx['from']], $ids, $ctx['je']['params'])
        )['t'];
        $rows = DB::fetchAll(
            'SELECT COALESCE(je.reference_type,"manual") kind,
                    SUM(CASE WHEN jl.debit > 0 THEN jl.debit ELSE 0 END) inflow,
                    SUM(CASE WHEN jl.credit > 0 THEN jl.credit ELSE 0 END) outflow
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?
               AND jl.account_id IN (' . $in . ')' . $ctx['jeAnd'] . '
             GROUP BY kind',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ids, $ctx['je']['params'])
        );
        $opsIn = $opsOut = $invIn = $invOut = $finIn = $finOut = 0.0;
            $opTypes = ['sales_invoice', 'payment', 'expense', 'purchase_invoice', 'sales_return', 'purchase_return', 'stock_adjustment', 'journal_reversal'];
        foreach ($rows as $row) {
            $k = (string) $row['kind'];
            $inflow = (float) $row['inflow'];
            $outflow = (float) $row['outflow'];
            if (in_array($k, $opTypes, true) || str_contains($k, 'sales') || str_contains($k, 'purchase') || $k === 'payment' || $k === 'expense') {
                $opsIn += $inflow;
                $opsOut += $outflow;
            } elseif (str_contains($k, 'asset') || str_contains($k, 'invest')) {
                $invIn += $inflow;
                $invOut += $outflow;
            } else {
                $finIn += $inflow;
                $finOut += $outflow;
            }
        }
        $netOps = $opsIn - $opsOut;
        $netInv = $invIn - $invOut;
        $netFin = $finIn - $finOut;
        $net = $netOps + $netInv + $netFin;
        $closing = $opening + $net;
        $out = [
            $this->line('Opening cash & bank', $opening, true),
            $this->line('Operating receipts', $opsIn, false, true),
            $this->line('Operating payments', $opsOut, false, true),
            $this->line('Net operating activities', $netOps, true),
            $this->line('Investing inflows', $invIn, false, true),
            $this->line('Investing outflows', $invOut, false, true),
            $this->line('Net investing activities', $netInv, true),
            $this->line('Financing inflows', $finIn, false, true),
            $this->line('Financing outflows', $finOut, false, true),
            $this->line('Net financing activities', $netFin, true),
            $this->line('Net cash movement', $net, true),
            $this->line('Closing cash & bank', $closing, true),
        ];
        return $this->statement($out, ['opening' => $opening, 'closing' => $closing, 'net' => $net]);
    }

    private function chartOfAccounts(array $ctx, array $filters): array
    {
                return $this->paged(
            'SELECT a.code, a.name, a.account_type, a.account_subtype, a.is_active, a.is_system
             FROM accounts a WHERE a.company_id = ? ORDER BY a.code',
            [$ctx['cid']],
                    $filters
                );
    }

    private function trialBalance(array $ctx): array
    {
        $rows = DB::fetchAll(
            'SELECT a.code, a.name, a.account_type,
                    COALESCE(SUM(CASE WHEN je.entry_date < ? THEN jl.debit ELSE 0 END),0) opening_debit,
                    COALESCE(SUM(CASE WHEN je.entry_date < ? THEN jl.credit ELSE 0 END),0) opening_credit,
                    COALESCE(SUM(CASE WHEN je.entry_date BETWEEN ? AND ? THEN jl.debit ELSE 0 END),0) period_debit,
                    COALESCE(SUM(CASE WHEN je.entry_date BETWEEN ? AND ? THEN jl.credit ELSE 0 END),0) period_credit,
                    COALESCE(SUM(jl.debit),0) closing_debit,
                    COALESCE(SUM(jl.credit),0) closing_credit
             FROM accounts a
             LEFT JOIN journal_lines jl ON jl.account_id = a.id
             LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = "posted" AND je.entry_date <= ?' . $ctx['jeAnd'] . '
             WHERE a.company_id = ?
             GROUP BY a.id
             ORDER BY a.code',
            array_merge(
                [$ctx['from'], $ctx['from'], $ctx['from'], $ctx['to'], $ctx['from'], $ctx['to'], $ctx['to']],
                $ctx['je']['params'],
                [$ctx['cid']]
            )
        );
        $td = $tc = 0.0;
        foreach ($rows as &$row) {
            $row['net'] = in_array($row['account_type'], ['asset', 'expense'], true)
                ? (float) $row['closing_debit'] - (float) $row['closing_credit']
                : (float) $row['closing_credit'] - (float) $row['closing_debit'];
            $td += (float) $row['period_debit'];
            $tc += (float) $row['period_credit'];
        }
        unset($row);
        return $this->all($rows, ['period_debit' => $td, 'period_credit' => $tc]);
    }

    private function jeSearch(array $filters): array
    {
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q === '') {
            return ['', []];
        }
        $like = '%' . $q . '%';
        return [
            ' AND (je.entry_no LIKE ? OR je.memo LIKE ? OR je.reference_no LIKE ? OR je.reference_type LIKE ? OR a.code LIKE ? OR a.name LIKE ?)',
            [$like, $like, $like, $like, $like, $like],
        ];
    }

    private function postedSales(): string
    {
        return ' AND si.status IN ("posted","paid","partial")';
    }

    private function gl(array $ctx, array $filters): array
    {
        $accountId = (int) ($filters['account_id'] ?? 0);
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']);
        $extra = $ctx['jeAnd'];
        if ($accountId) {
            $extra .= ' AND jl.account_id = ?';
            $params[] = $accountId;
        }
        [$searchSql, $searchParams] = $this->jeSearch($filters);
        $extra .= $searchSql;
        $params = array_merge($params, $searchParams);
                return $this->paged(
            'SELECT je.entry_no, je.entry_date, je.memo, je.reference_type, je.reference_no, je.status,
                    a.code account_code, a.name account_name, jl.description, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?' . $extra . '
             ORDER BY je.entry_date, je.id, jl.id',
            $params,
                    $filters
                );
    }

    private function journals(array $ctx, array $filters, string $status): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to'], $status], $ctx['je']['params']);
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        $search = '';
        if ($q !== '') {
            $like = '%' . $q . '%';
            $search = ' AND (je.entry_no LIKE ? OR je.memo LIKE ? OR je.reference_no LIKE ? OR je.reference_type LIKE ?)';
            array_push($params, $like, $like, $like, $like);
        }
                return $this->paged(
            'SELECT je.entry_no, je.entry_date, je.memo, je.reference_type, je.reference_no, je.status,
                    je.total_debit, je.total_credit, b.name branch_name
             FROM journal_entries je
             LEFT JOIN branches b ON b.id = je.branch_id
             WHERE je.company_id = ? AND je.entry_date BETWEEN ? AND ? AND je.status = ?' . $ctx['jeAnd'] . $search . '
             ORDER BY je.entry_date DESC, je.id DESC',
            $params,
                    $filters
                );
    }

    private function unpostedDrafts(array $ctx): array
    {
        $rows = [];
        $add = function (array $list, string $kind, string $noKey, string $dateKey) use (&$rows) {
            foreach ($list as $r) {
                $rows[] = [
                    'kind' => $kind,
                    'number' => $r[$noKey] ?? '',
                    'date' => $r[$dateKey] ?? '',
                    'status' => $r['status'] ?? 'draft',
                    'amount' => $r['total_amount'] ?? $r['amount'] ?? 0,
                ];
            }
        };
        $add(DB::fetchAll(
            'SELECT invoice_no, invoice_date AS d, status, total_amount FROM sales_invoices WHERE company_id = ? AND status = "draft" AND invoice_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        ), 'Sales invoice', 'invoice_no', 'd');
        $add(DB::fetchAll(
            'SELECT invoice_no, invoice_date AS d, status, total_amount FROM purchase_invoices WHERE company_id = ? AND status = "draft" AND invoice_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        ), 'Purchase invoice', 'invoice_no', 'd');
        $add(DB::fetchAll(
            'SELECT expense_no, expense_date AS d, status, amount FROM expenses WHERE company_id = ? AND status IN ("draft","approved") AND expense_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        ), 'Expense', 'expense_no', 'd');
        $add(DB::fetchAll(
            'SELECT adjustment_no, adjustment_date AS d, status, 0 AS amount FROM stock_adjustments WHERE company_id = ? AND status IN ("draft","approved") AND adjustment_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        ), 'Stock adjustment', 'adjustment_no', 'd');
        $add(DB::fetchAll(
            'SELECT return_no, return_date AS d, status, total_amount FROM sales_returns WHERE company_id = ? AND status = "draft" AND return_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        ), 'Sales return', 'return_no', 'd');
        return $this->all($rows, ['drafts' => count($rows)]);
    }

    private function accountBook(array $ctx, array $filters, ?string $subtype): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']);
        $extra = $ctx['jeAnd'];
        $accountId = (int) ($filters['account_id'] ?? 0);
        if ($accountId) {
            $extra .= ' AND jl.account_id = ?';
            $params[] = $accountId;
        } elseif ($subtype) {
            $extra .= ' AND a.account_subtype = ?';
            $params[] = $subtype;
        }
                return $this->paged(
            'SELECT je.entry_date, je.entry_no, a.code account_code, a.name account_name, je.memo,
                    je.reference_no, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?' . $extra . '
             ORDER BY je.entry_date, je.id',
            $params,
                    $filters
                );
    }

    private function accountBank(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']);
        $extra = $ctx['jeAnd'] . ' AND a.account_subtype IN ("cash","bank","mobile","card","wallet")';
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $extra .= ' AND (a.name LIKE ? OR a.code LIKE ? OR je.memo LIKE ? OR je.reference_no LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like, $like);
        }
        return $this->paged(
            'SELECT je.entry_date, je.entry_no, a.code account_code, a.name account_name, a.account_subtype,
                    je.memo, je.reference_no, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?' . $extra . '
             ORDER BY je.entry_date, je.id',
            $params,
            $filters
        );
    }

    private function openingBalances(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']);
        return $this->paged(
            'SELECT je.entry_no, je.entry_date, je.memo, je.reference_no, a.code account_code, a.name account_name, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?
               AND (je.memo LIKE "%Opening%" OR je.reference_no = "OPEN" OR je.reference_type LIKE "%opening%")' . $ctx['jeAnd'] . '
             ORDER BY je.entry_date, je.id',
            $params,
            $filters
        );
    }

    private function partyBalances(array $ctx, array $filters, string $party): array
    {
        if ($party === 'customer') {
                return $this->paged(
                    'SELECT c.code, c.name, c.credit_limit, c.current_balance,
                        COALESCE(SUM(si.total_amount - si.paid_amount),0) outstanding
                     FROM customers c
                 LEFT JOIN sales_invoices si ON si.customer_id = c.id AND si.status IN ("posted","partial")' . $ctx['siAnd'] . '
                 WHERE c.company_id = ? AND c.archived_at IS NULL
                     GROUP BY c.id
                     HAVING outstanding > 0 OR c.current_balance <> 0
                     ORDER BY outstanding DESC',
                array_merge($ctx['si']['params'], [$ctx['cid']]),
                    $filters
                );
        }
                return $this->paged(
                    'SELECT s.code, s.name, s.current_balance,
                    COALESCE(SUM(pi.total_amount - pi.paid_amount),0) outstanding
                     FROM suppliers s
             LEFT JOIN purchase_invoices pi ON pi.supplier_id = s.id AND pi.status IN ("posted","partial")' . $ctx['piAnd'] . '
             WHERE s.company_id = ? AND s.archived_at IS NULL
                     GROUP BY s.id
                     HAVING outstanding > 0 OR s.current_balance <> 0
                     ORDER BY outstanding DESC',
            array_merge($ctx['pi']['params'], [$ctx['cid']]),
                    $filters
                );
    }

    private function arInvoices(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params']);
        return $this->paged(
            'SELECT c.name customer_name, si.invoice_no, si.invoice_date, si.due_date, si.total_amount,
                    si.paid_amount, (si.total_amount - si.paid_amount) balance,
                    DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) days_outstanding, si.status
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.invoice_date BETWEEN ? AND ?
               AND si.status IN ("posted","partial","paid")' . $ctx['siAnd'] . '
             ORDER BY si.invoice_date DESC',
            $params,
            $filters
        );
    }

    private function apInvoices(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']);
        return $this->paged(
            'SELECT s.name supplier_name, pi.invoice_no, pi.invoice_date, pi.due_date, pi.total_amount,
                    pi.paid_amount, (pi.total_amount - pi.paid_amount) balance,
                    DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) days_outstanding, pi.status
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.invoice_date BETWEEN ? AND ?
               AND pi.status IN ("posted","partial","paid")' . $ctx['piAnd'] . '
             ORDER BY pi.invoice_date DESC',
            $params,
            $filters
        );
    }

    private function customerStatement(array $ctx, array $filters): array
    {
        return $this->partyStatement('customer', $ctx, $filters);
    }

    private function supplierStatement(array $ctx, array $filters): array
    {
        return $this->partyStatement('supplier', $ctx, $filters);
    }

    /** Line-level AR/AP statement: invoices, payments, returns (+ opening). */
    private function partyStatement(string $party, array $ctx, array $filters): array
    {
        $isCust = $party === 'customer';
        $partyId = (int) ($filters[$isCust ? 'customer_id' : 'supplier_id'] ?? 0);
        $table = $isCust ? 'customers' : 'suppliers';
        $invTable = $isCust ? 'sales_invoices' : 'purchase_invoices';
        $retTable = $isCust ? 'sales_returns' : 'purchase_returns';
        $invDate = 'invoice_date';
        $retDate = 'return_date';
        $partyCol = $isCust ? 'customer_id' : 'supplier_id';
        $scopeAnd = $isCust ? $ctx['siAnd'] : $ctx['piAnd'];
        $scopeParams = $isCust ? $ctx['si']['params'] : $ctx['pi']['params'];
        $alias = $isCust ? 'si' : 'pi';

        $partySql = 'SELECT id, code, name, opening_balance FROM `' . $table . '`
                     WHERE company_id = ? AND archived_at IS NULL';
        $partyParams = [$ctx['cid']];
        if ($partyId > 0) {
            $partySql .= ' AND id = ?';
            $partyParams[] = $partyId;
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $partySql .= ' AND (name LIKE ? OR code LIKE ? OR phone LIKE ?)';
            $like = '%' . $q . '%';
            array_push($partyParams, $like, $like, $like);
        }
        $partySql .= ' ORDER BY name LIMIT 500';
        $parties = DB::fetchAll($partySql, $partyParams);

        $rows = [];
        $totalDebit = 0.0;
        $totalCredit = 0.0;
        foreach ($parties as $p) {
            $pid = (int) $p['id'];
            $opening = (float) ($p['opening_balance'] ?? 0);

            $priorInv = DB::fetch(
                'SELECT COALESCE(SUM(total_amount),0) t
                 FROM `' . $invTable . '` ' . $alias . '
                 WHERE ' . $alias . '.' . $partyCol . ' = ?
                   AND ' . $alias . '.status IN ("posted","partial","paid")
                   AND ' . $alias . '.' . $invDate . ' < ?' . $scopeAnd,
                array_merge([$pid, $ctx['from']], $scopeParams)
            );
            $priorPay = DB::fetch(
                'SELECT COALESCE(SUM(amount),0) t FROM payments
                 WHERE ' . $partyCol . ' = ? AND status <> "void" AND party_type = ? AND payment_date < ?',
                [$pid, $party, $ctx['from']]
            );
            $priorRet = DB::fetch(
                'SELECT COALESCE(SUM(total_amount),0) t FROM `' . $retTable . '`
                 WHERE ' . $partyCol . ' = ? AND status IN ("posted","approved") AND ' . $retDate . ' < ?',
                [$pid, $ctx['from']]
            );

            // AR/AP brought forward: opening + invoices − payments − returns (before From)
            $openBal = $opening
                + (float) ($priorInv['t'] ?? 0)
                - (float) ($priorPay['t'] ?? 0)
                - (float) ($priorRet['t'] ?? 0);

            $lines = [];
            if (abs($openBal) > 0.0001) {
                $lines[] = [
                    'date' => $ctx['from'],
                    'type' => 'Opening',
                    'ref' => 'Brought forward',
                    'debit' => $openBal > 0 ? Money::round($openBal) : 0,
                    'credit' => $openBal < 0 ? Money::round(abs($openBal)) : 0,
                ];
            }

            $invs = DB::fetchAll(
                'SELECT id, invoice_no, ' . $invDate . ' AS d, total_amount, status
                 FROM `' . $invTable . '` ' . $alias . '
                 WHERE ' . $alias . '.' . $partyCol . ' = ?
                   AND ' . $alias . '.status IN ("posted","partial","paid")
                   AND ' . $alias . '.' . $invDate . ' BETWEEN ? AND ?' . $scopeAnd . '
                 ORDER BY ' . $alias . '.' . $invDate . ', ' . $alias . '.id',
                array_merge([$pid, $ctx['from'], $ctx['to']], $scopeParams)
            );
            foreach ($invs as $inv) {
                $amt = Money::round((float) $inv['total_amount']);
                $lines[] = [
                    'date' => $inv['d'],
                    'type' => 'Invoice',
                    'ref' => $inv['invoice_no'],
                    'debit' => $amt,
                    'credit' => 0,
                    'status' => $inv['status'],
                ];
            }

            $pays = DB::fetchAll(
                'SELECT payment_no, payment_date AS d, amount, status
                 FROM payments
                 WHERE ' . $partyCol . ' = ? AND status <> "void" AND party_type = ?
                   AND payment_date BETWEEN ? AND ?
                 ORDER BY payment_date, id',
                [$pid, $party, $ctx['from'], $ctx['to']]
            );
            foreach ($pays as $pay) {
                $amt = Money::round((float) $pay['amount']);
                $lines[] = [
                    'date' => $pay['d'],
                    'type' => 'Payment',
                    'ref' => $pay['payment_no'],
                    'debit' => 0,
                    'credit' => $amt,
                    'status' => $pay['status'],
                ];
            }

            $rets = DB::fetchAll(
                'SELECT return_no, ' . $retDate . ' AS d, total_amount, status
                 FROM `' . $retTable . '`
                 WHERE ' . $partyCol . ' = ? AND status IN ("posted","approved")
                   AND ' . $retDate . ' BETWEEN ? AND ?
                 ORDER BY ' . $retDate . ', id',
                [$pid, $ctx['from'], $ctx['to']]
            );
            foreach ($rets as $ret) {
                $amt = Money::round((float) $ret['total_amount']);
                $lines[] = [
                    'date' => $ret['d'],
                    'type' => 'Return',
                    'ref' => $ret['return_no'],
                    'debit' => 0,
                    'credit' => $amt,
                    'status' => $ret['status'],
                ];
            }

            usort($lines, static function ($a, $b) {
                $c = strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? ''));
                return $c !== 0 ? $c : strcmp((string) ($a['ref'] ?? ''), (string) ($b['ref'] ?? ''));
            });

            $running = 0.0;
            foreach ($lines as $line) {
                $running += (float) $line['debit'] - (float) $line['credit'];
                $totalDebit += (float) $line['debit'];
                $totalCredit += (float) $line['credit'];
                $rows[] = [
                    'party' => $p['name'],
                    'code' => $p['code'],
                    'date' => $line['date'],
                    'type' => $line['type'],
                    'ref' => $line['ref'],
                    'debit' => $line['debit'],
                    'credit' => $line['credit'],
                    'balance' => Money::round($running),
                    'status' => $line['status'] ?? '',
                ];
            }
        }

        return [
            'layout' => 'table',
            'rows' => $rows,
            'total' => count($rows),
            'page' => 1,
            'per_page' => max(count($rows), 1),
            'summary' => [
                'parties' => count($parties),
                'lines' => count($rows),
                'debit' => Money::round($totalDebit),
                'credit' => Money::round($totalCredit),
                'net' => Money::round($totalDebit - $totalCredit),
            ],
        ];
    }

    private function customerSummary(array $ctx, array $filters): array
    {
                $extra = '';
        $extraParams = [];
        if (!empty($filters['customer_id'])) {
            $extra .= ' AND c.id = ?';
            $extraParams[] = (int) $filters['customer_id'];
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $extra .= ' AND (c.name LIKE ? OR c.code LIKE ? OR c.phone LIKE ?)';
            $like = '%' . $q . '%';
            array_push($extraParams, $like, $like, $like);
                }
                return $this->paged(
            'SELECT c.code, c.name,
                    COALESCE(SUM(CASE WHEN si.invoice_date < ? THEN si.total_amount - si.paid_amount ELSE 0 END),0) opening_balance,
                    COALESCE(SUM(CASE WHEN si.invoice_date BETWEEN ? AND ? THEN si.total_amount ELSE 0 END),0) sales,
                    (SELECT COALESCE(SUM(pa.amount),0) FROM payment_allocations pa
                        INNER JOIN payments p ON p.id = pa.payment_id AND p.status = "posted"
                            AND p.party_type = "customer" AND p.customer_id = c.id
                        WHERE pa.invoice_type = "sales" AND p.payment_date BETWEEN ? AND ?) collections,
                    COALESCE(SUM(si.total_amount - si.paid_amount),0) closing_balance
             FROM customers c
             LEFT JOIN sales_invoices si ON si.customer_id = c.id AND si.status IN ("posted","partial","paid")' . $ctx['siAnd'] . '
             WHERE c.company_id = ? AND c.archived_at IS NULL' . $extra . '
             GROUP BY c.id
             ORDER BY c.name',
            array_merge([$ctx['from'], $ctx['from'], $ctx['to'], $ctx['from'], $ctx['to']], $ctx['si']['params'], [$ctx['cid']], $extraParams),
            $filters
        );
    }

    private function supplierSummary(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT s.code, s.name,
                    COALESCE(SUM(CASE WHEN pi.invoice_date < ? THEN pi.total_amount - pi.paid_amount ELSE 0 END),0) opening_balance,
                    COALESCE(SUM(CASE WHEN pi.invoice_date BETWEEN ? AND ? THEN pi.total_amount ELSE 0 END),0) purchases,
                    (SELECT COALESCE(SUM(pa.amount),0) FROM payment_allocations pa
                        INNER JOIN payments p ON p.id = pa.payment_id AND p.status = "posted"
                            AND p.party_type = "supplier" AND p.supplier_id = s.id
                        WHERE pa.invoice_type = "purchase" AND p.payment_date BETWEEN ? AND ?) payments,
                    COALESCE(SUM(pi.total_amount - pi.paid_amount),0) closing_balance
             FROM suppliers s
             LEFT JOIN purchase_invoices pi ON pi.supplier_id = s.id AND pi.status IN ("posted","partial","paid")' . $ctx['piAnd'] . '
             WHERE s.company_id = ? AND s.archived_at IS NULL
             GROUP BY s.id
             ORDER BY s.name',
            array_merge([$ctx['from'], $ctx['from'], $ctx['to'], $ctx['from'], $ctx['to']], $ctx['pi']['params'], [$ctx['cid']]),
            $filters
        );
    }

    private function aging(array $ctx, string $party): array
    {
        $bucket = 'CASE
            WHEN DATEDIFF(CURDATE(), COALESCE(%1$s.due_date, %1$s.invoice_date)) <= 0 THEN "Current"
            WHEN DATEDIFF(CURDATE(), COALESCE(%1$s.due_date, %1$s.invoice_date)) <= 30 THEN "1-30"
            WHEN DATEDIFF(CURDATE(), COALESCE(%1$s.due_date, %1$s.invoice_date)) <= 60 THEN "31-60"
            WHEN DATEDIFF(CURDATE(), COALESCE(%1$s.due_date, %1$s.invoice_date)) <= 90 THEN "61-90"
            WHEN DATEDIFF(CURDATE(), COALESCE(%1$s.due_date, %1$s.invoice_date)) <= 120 THEN "91-120"
            ELSE "120+" END';
        if ($party === 'customer') {
            $sql = 'SELECT c.name party_name,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "Current" THEN si.total_amount - si.paid_amount ELSE 0 END) current_amt,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "1-30" THEN si.total_amount - si.paid_amount ELSE 0 END) d1_30,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "31-60" THEN si.total_amount - si.paid_amount ELSE 0 END) d31_60,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "61-90" THEN si.total_amount - si.paid_amount ELSE 0 END) d61_90,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "91-120" THEN si.total_amount - si.paid_amount ELSE 0 END) d91_120,
                    SUM(CASE WHEN ' . sprintf($bucket, 'si') . ' = "120+" THEN si.total_amount - si.paid_amount ELSE 0 END) d120_plus,
                    SUM(si.total_amount - si.paid_amount) total
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","partial") AND si.total_amount > si.paid_amount' . $ctx['siAnd'] . '
             GROUP BY c.id
             ORDER BY total DESC';
            $rows = DB::fetchAll($sql, array_merge([$ctx['cid']], $ctx['si']['params']));
        } else {
            $sql = 'SELECT s.name party_name,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "Current" THEN pi.total_amount - pi.paid_amount ELSE 0 END) current_amt,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "1-30" THEN pi.total_amount - pi.paid_amount ELSE 0 END) d1_30,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "31-60" THEN pi.total_amount - pi.paid_amount ELSE 0 END) d31_60,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "61-90" THEN pi.total_amount - pi.paid_amount ELSE 0 END) d61_90,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "91-120" THEN pi.total_amount - pi.paid_amount ELSE 0 END) d91_120,
                    SUM(CASE WHEN ' . sprintf($bucket, 'pi') . ' = "120+" THEN pi.total_amount - pi.paid_amount ELSE 0 END) d120_plus,
                    SUM(pi.total_amount - pi.paid_amount) total
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","partial") AND pi.total_amount > pi.paid_amount' . $ctx['piAnd'] . '
             GROUP BY s.id
             ORDER BY total DESC';
            $rows = DB::fetchAll($sql, array_merge([$ctx['cid']], $ctx['pi']['params']));
        }
        return $this->all($rows);
    }

    private function payments(array $ctx, array $filters, string $party): array
    {
        $join = $party === 'customer'
            ? 'LEFT JOIN customers x ON x.id = p.customer_id'
            : 'LEFT JOIN suppliers x ON x.id = p.supplier_id';
        return $this->paged(
            'SELECT p.payment_no, p.payment_date, p.amount, p.allocated_amount, p.direction, p.status,
                    pm.name method_name, x.name party_name, b.name branch_name
             FROM payments p
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             JOIN branches b ON b.id = p.branch_id
             ' . $join . '
             WHERE p.company_id = ? AND p.party_type = ? AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'] . '
             ORDER BY p.payment_date DESC',
            array_merge([$ctx['cid'], $party, $ctx['from'], $ctx['to']], $ctx['pay']['params']),
            $filters
        );
    }

    private function overdue(array $ctx, string $party): array
    {
        if ($party === 'customer') {
            return $this->all(DB::fetchAll(
                'SELECT c.name party_name, si.invoice_no, si.invoice_date, si.due_date, si.total_amount,
                        si.paid_amount, (si.total_amount - si.paid_amount) balance,
                        DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) days_overdue
                 FROM sales_invoices si
                 JOIN customers c ON c.id = si.customer_id
                 WHERE si.company_id = ? AND si.status IN ("posted","partial") AND si.total_amount > si.paid_amount
                   AND COALESCE(si.due_date, si.invoice_date) < CURDATE()' . $ctx['siAnd'] . '
                 ORDER BY days_overdue DESC',
                array_merge([$ctx['cid']], $ctx['si']['params'])
            ));
        }
        return $this->all(DB::fetchAll(
            'SELECT s.name party_name, pi.invoice_no, pi.invoice_date, pi.due_date, pi.total_amount,
                    pi.paid_amount, (pi.total_amount - pi.paid_amount) balance,
                    DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) days_overdue
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","partial") AND pi.total_amount > pi.paid_amount
               AND COALESCE(pi.due_date, pi.invoice_date) < CURDATE()' . $ctx['piAnd'] . '
             ORDER BY days_overdue DESC',
            array_merge([$ctx['cid']], $ctx['pi']['params'])
        ));
    }

    private function cashPosition(array $ctx): array
    {
        $rows = $this->accountActivity($ctx, null, $ctx['to']);
        $out = [];
        foreach ($rows as $row) {
            if (!in_array($row['account_subtype'] ?? '', ['cash', 'bank', 'mobile', 'card', 'wallet'], true)) {
                continue;
            }
            $out[] = [
                'code' => $row['code'],
                'name' => $row['name'],
                'account_subtype' => $row['account_subtype'],
                'balance' => $this->net($row),
            ];
        }
        return $this->all($out);
    }

    private function cashInOut(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT je.entry_date, je.entry_no, a.name account_name, je.memo, jl.debit cash_in, jl.credit cash_out
                     FROM journal_lines jl
                     JOIN journal_entries je ON je.id = jl.journal_entry_id
                     JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?
               AND a.account_subtype IN ("cash","bank","mobile","card","wallet")' . $ctx['jeAnd'] . '
                     ORDER BY je.entry_date, je.id',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']),
                    $filters
                );
    }

    private function cashier(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT COALESCE(u.full_name, u.username, "—") cashier, si.invoice_date,
                    COUNT(*) invoices, SUM(si.total_amount) total, SUM(si.paid_amount) paid,
                    SUM(si.discount_amount) discount
             FROM sales_invoices si
             LEFT JOIN users u ON u.id = si.posted_by
             WHERE si.company_id = ? AND si.invoice_type = "pos" AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . '
             GROUP BY COALESCE(u.full_name, u.username, "—"), si.invoice_date
             ORDER BY si.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params']),
            $filters
        );
    }

    private function posClosing(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT si.invoice_date, COUNT(*) invoices, SUM(si.total_amount) total, SUM(si.paid_amount) paid,
                    SUM(si.tax_amount) tax, SUM(si.discount_amount) discount, SUM(si.cogs_amount) cogs
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.invoice_type = "pos" AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . '
             GROUP BY si.invoice_date
             ORDER BY si.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params']),
            $filters
        );
    }

    private function dailyCash(array $ctx, array $filters): array
    {
        CashSessionService::ensureSchema();
        $csScope = Context::scope('cs.branch_id', null);
        $csAnd = $csScope['sql'] === '1=1' ? '' : ' AND ' . $csScope['sql'];
        $page = $this->paged(
            'SELECT cs.session_date AS entry_date, cs.session_no, COALESCE(u.full_name, u.username) cashier,
                    b.name AS branch_name, cs.opening_amount, cs.cash_in_total, cs.cash_out_total,
                    cs.expected_amount, cs.actual_amount, cs.variance_amount, cs.status, cs.variance_reason
             FROM cash_sessions cs
             LEFT JOIN users u ON u.id = cs.cashier_id
             LEFT JOIN branches b ON b.id = cs.branch_id
             WHERE cs.company_id = ? AND cs.session_date BETWEEN ? AND ?
               AND cs.status IN ("open","closed")' . $csAnd . '
             ORDER BY cs.session_date DESC, cs.id DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $csScope['params']),
            $filters
        );
        if (!empty($page['rows'])) {
            return $page;
        }
        // Fallback: journal summary when no cash sessions yet
        return $this->paged(
            'SELECT je.entry_date,
                    SUM(CASE WHEN a.account_subtype = "cash" THEN jl.debit ELSE 0 END) cash_in,
                    SUM(CASE WHEN a.account_subtype = "cash" THEN jl.credit ELSE 0 END) cash_out,
                    SUM(CASE WHEN a.account_subtype = "bank" THEN jl.debit ELSE 0 END) bank_in,
                    SUM(CASE WHEN a.account_subtype = "bank" THEN jl.credit ELSE 0 END) bank_out,
                    SUM(CASE WHEN a.account_subtype IN ("mobile","wallet") THEN jl.debit ELSE 0 END) mobile_in,
                    SUM(CASE WHEN a.account_subtype IN ("mobile","wallet") THEN jl.credit ELSE 0 END) mobile_out
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.entry_date BETWEEN ? AND ?
               AND a.account_subtype IN ("cash","bank","mobile","card","wallet")' . $ctx['jeAnd'] . '
             GROUP BY je.entry_date
             ORDER BY je.entry_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']),
            $filters
        );
    }

    private function branchCash(array $ctx): array
    {
                $rows = DB::fetchAll(
            'SELECT b.name branch_name, a.account_subtype,
                    COALESCE(SUM(jl.debit - jl.credit),0) balance
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             LEFT JOIN branches b ON b.id = je.branch_id
             WHERE je.company_id = ? AND je.status = "posted" AND a.account_subtype IN ("cash","bank","mobile","card","wallet")' . $ctx['jeAnd'] . '
             GROUP BY je.branch_id, a.account_subtype
             ORDER BY b.name',
            array_merge([$ctx['cid']], $ctx['je']['params'])
        );
        return $this->all($rows);
    }

    private function sales(array $ctx, array $filters): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams);
        $where = 'si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql;
        $page = $this->paged(
            'SELECT si.invoice_no, si.invoice_date, si.status, c.name customer_name, b.name branch_name,
                    si.subtotal, si.tax_amount, si.discount_amount, si.total_amount, si.paid_amount,
                    (si.total_amount - si.paid_amount) balance, si.cogs_amount,
                    (si.total_amount - si.cogs_amount) gross_profit
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             JOIN branches b ON b.id = si.branch_id
             WHERE ' . $where . '
             ORDER BY si.invoice_date DESC, si.id DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) invoices, COALESCE(SUM(si.total_amount),0) total, COALESCE(SUM(si.paid_amount),0) paid,
                    COALESCE(SUM(si.total_amount - si.paid_amount),0) outstanding, COALESCE(SUM(si.discount_amount),0) discount,
                    COALESCE(SUM(si.tax_amount),0) tax, COALESCE(SUM(si.cogs_amount),0) cogs,
                    COALESCE(SUM(si.total_amount - si.cogs_amount),0) gross_profit
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE ' . $where,
            $params
        );
        return $page;
    }

    private function salesDetail(array $ctx, array $filters): array
    {
        $base = $filters;
        unset($base['category_id'], $base['search'], $base['q']);
        [$extraSql, $extraParams] = $this->salesExtra($base);
        if (!empty($filters['category_id'])) {
            $extraSql .= ' AND p.category_id = ?';
            $extraParams[] = (int) $filters['category_id'];
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $extraSql .= ' AND (si.invoice_no LIKE ? OR c.name LIKE ? OR p.name LIKE ? OR p.sku LIKE ?)';
            $like = '%' . $q . '%';
            array_push($extraParams, $like, $like, $like, $like);
        }
        return $this->paged(
            'SELECT si.invoice_no, si.invoice_date, c.name customer_name, p.sku, p.name product_name,
                    ii.quantity, ii.unit_price, ii.unit_cost, ii.discount_amount, ii.tax_rate, ii.line_total,
                    (ii.line_total - (ii.unit_cost * ii.quantity)) gross_profit
             FROM sales_invoice_items ii
             JOIN sales_invoices si ON si.id = ii.sales_invoice_id
             JOIN products p ON p.id = ii.product_id
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql . '
             ORDER BY si.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function salesSummary(array $ctx, array $filters): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams);
        $where = 'si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql;
        $page = $this->paged(
            'SELECT si.invoice_date, COUNT(*) invoices, SUM(si.subtotal) subtotal, SUM(si.discount_amount) discount,
                    SUM(si.tax_amount) tax, SUM(si.total_amount) sales, SUM(si.paid_amount) paid,
                    SUM(si.total_amount - si.paid_amount) outstanding, SUM(si.cogs_amount) cogs,
                    SUM(si.total_amount - si.cogs_amount) gross_profit
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE ' . $where . '
             GROUP BY si.invoice_date
             ORDER BY si.invoice_date DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) invoices, COALESCE(SUM(si.total_amount),0) total, COALESCE(SUM(si.paid_amount),0) paid,
                    COALESCE(SUM(si.total_amount - si.paid_amount),0) outstanding, COALESCE(SUM(si.discount_amount),0) discount,
                    COALESCE(SUM(si.tax_amount),0) tax, COALESCE(SUM(si.cogs_amount),0) cogs,
                    COALESCE(SUM(si.total_amount - si.cogs_amount),0) gross_profit
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE ' . $where,
            $params
        );
        $ret = DB::fetch(
            'SELECT COALESCE(SUM(sr.total_amount),0) returns
             FROM sales_returns sr
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?',
            [$ctx['cid'], $ctx['from'], $ctx['to']]
        );
        if ($page['summary']) {
            $page['summary']['returns'] = Money::round((float) ($ret['returns'] ?? 0));
            $page['summary']['net_sales'] = Money::round((float) ($page['summary']['total'] ?? 0) - (float) ($ret['returns'] ?? 0));
        }
        return $page;
    }

    private function salesBy(array $ctx, array $filters, string $dim): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        return $this->paged(
            'SELECT ' . $dim . ', SUM(ii.quantity) qty, SUM(ii.line_total) sales,
                    SUM(ii.unit_cost * ii.quantity) cogs, SUM(ii.line_total - (ii.unit_cost * ii.quantity)) gross_profit
             FROM sales_invoice_items ii
             JOIN sales_invoices si ON si.id = ii.sales_invoice_id
             JOIN products p ON p.id = ii.product_id
             LEFT JOIN categories cat ON cat.id = p.category_id
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql . '
             GROUP BY 1
             ORDER BY sales DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function salesByCustomer(array $ctx, array $filters): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        return $this->paged(
            'SELECT c.name customer_name, COUNT(*) invoices, SUM(si.total_amount) sales, SUM(si.paid_amount) paid,
                    SUM(si.total_amount - si.paid_amount) balance, SUM(si.cogs_amount) cogs,
                    SUM(si.total_amount - si.cogs_amount) gross_profit
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql . '
             GROUP BY c.id
             ORDER BY sales DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function salesByHeader(array $ctx, array $filters, string $expr): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        return $this->paged(
            'SELECT ' . $expr . ' group_name, COUNT(*) invoices, SUM(si.total_amount) sales, SUM(si.paid_amount) paid,
                    SUM(si.discount_amount) discount, SUM(si.cogs_amount) cogs,
                    SUM(si.total_amount - si.cogs_amount) gross_profit
             FROM sales_invoices si
             JOIN branches b ON b.id = si.branch_id
             LEFT JOIN locations l ON l.id = si.location_id
             LEFT JOIN users u ON u.id = si.posted_by
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql . '
             GROUP BY 1
             ORDER BY sales DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function salesByPayment(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT pm.name method_name, pm.method_type, COUNT(*) payments, SUM(p.amount) total
             FROM payments p
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             WHERE p.company_id = ? AND p.party_type = "customer" AND p.status IN ("posted","paid")
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'] . '
             GROUP BY pm.id
             ORDER BY total DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pay']['params']),
            $filters
        );
    }

    private function salesReturns(array $ctx, array $filters): array
    {
        $sr = Context::scope('sr.branch_id', 'sr.location_id');
        $and = $sr['sql'] === '1=1' ? '' : ' AND ' . $sr['sql'];
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $sr['params']);
        if (!empty($filters['customer_id'])) {
            $and .= ' AND sr.customer_id = ?';
            $params[] = (int) $filters['customer_id'];
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $and .= ' AND (sr.return_no LIKE ? OR c.name LIKE ? OR si.invoice_no LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like);
        }
        $page = $this->paged(
            'SELECT sr.return_no, sr.return_date, sr.status, c.name customer_name, sr.total_amount, si.invoice_no
             FROM sales_returns sr
             JOIN customers c ON c.id = sr.customer_id
             LEFT JOIN sales_invoices si ON si.id = sr.sales_invoice_id
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $and . '
             ORDER BY sr.return_date DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) returns_count, COALESCE(SUM(sr.total_amount),0) total
             FROM sales_returns sr
             JOIN customers c ON c.id = sr.customer_id
             LEFT JOIN sales_invoices si ON si.id = sr.sales_invoice_id
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $and,
            $params
        );
        return $page;
    }

    private function salesReturnSummary(array $ctx, array $filters): array
    {
        $sr = Context::scope('sr.branch_id', 'sr.location_id');
        $and = $sr['sql'] === '1=1' ? '' : ' AND ' . $sr['sql'];
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $sr['params']);
        if (!empty($filters['customer_id'])) {
            $and .= ' AND sr.customer_id = ?';
            $params[] = (int) $filters['customer_id'];
        }
        $page = $this->paged(
            'SELECT sr.return_date, COUNT(*) returns_count, SUM(sr.total_amount) total
             FROM sales_returns sr
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $and . '
             GROUP BY sr.return_date
             ORDER BY sr.return_date DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) returns_count, COALESCE(SUM(sr.total_amount),0) total
             FROM sales_returns sr
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $and,
            $params
        );
        return $page;
    }

    private function salesReturnDetail(array $ctx, array $filters): array
    {
        $sr = Context::scope('sr.branch_id', 'sr.location_id');
        $and = $sr['sql'] === '1=1' ? '' : ' AND ' . $sr['sql'];
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $sr['params']);
        if (!empty($filters['customer_id'])) {
            $and .= ' AND sr.customer_id = ?';
            $params[] = (int) $filters['customer_id'];
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $and .= ' AND (sr.return_no LIKE ? OR c.name LIKE ? OR p.name LIKE ? OR p.sku LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like, $like);
        }
        return $this->paged(
            'SELECT sr.return_no, sr.return_date, c.name customer_name, p.sku, p.name product_name,
                    ri.quantity, ri.unit_price, ri.line_total, si.invoice_no
             FROM sales_return_items ri
             JOIN sales_returns sr ON sr.id = ri.sales_return_id
             JOIN products p ON p.id = ri.product_id
             JOIN customers c ON c.id = sr.customer_id
             LEFT JOIN sales_invoices si ON si.id = sr.sales_invoice_id
             WHERE sr.company_id = ? AND sr.status = "posted" AND sr.return_date BETWEEN ? AND ?' . $and . '
             ORDER BY sr.return_date DESC, sr.id DESC',
            $params,
            $filters
        );
    }

    private function discounts(array $ctx, array $filters): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        return $this->paged(
            'SELECT si.invoice_no, si.invoice_date, c.name customer_name, si.discount_amount, si.total_amount, si.invoice_type
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ? AND si.discount_amount > 0' . $ctx['siAnd'] . $extraSql . '
             ORDER BY si.discount_amount DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function salesTax(array $ctx, array $filters): array
    {
        [$extraSql, $extraParams] = $this->salesExtra($filters);
        return $this->paged(
            'SELECT si.invoice_no, si.invoice_date, c.name customer_name, si.invoice_type, si.subtotal, si.tax_amount, si.total_amount
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.invoice_date BETWEEN ? AND ? AND si.status IN ("posted","paid","partial")' . $ctx['siAnd'] . $extraSql . '
             ORDER BY si.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams),
            $filters
        );
    }

    private function purchases(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']);
        $where = 'pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'];
        $page = $this->paged(
            'SELECT pi.invoice_no, pi.invoice_date, pi.status, s.name supplier_name, b.name branch_name,
                    pi.subtotal, pi.tax_amount, pi.discount_amount, pi.total_amount, pi.paid_amount,
                    (pi.total_amount - pi.paid_amount) balance
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             JOIN branches b ON b.id = pi.branch_id
             WHERE ' . $where . '
             ORDER BY pi.invoice_date DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) invoices, COALESCE(SUM(pi.total_amount),0) total, COALESCE(SUM(pi.paid_amount),0) paid,
                    COALESCE(SUM(pi.total_amount - pi.paid_amount),0) outstanding,
                    COALESCE(SUM(pi.tax_amount),0) tax, COALESCE(SUM(pi.discount_amount),0) discount
             FROM purchase_invoices pi WHERE ' . $where,
            $params
        );
        return $page;
    }

    private function purchaseDetail(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT pi.invoice_no, pi.invoice_date, s.name supplier_name, p.sku, p.name product_name,
                    ii.quantity, ii.unit_cost, ii.discount_amount, ii.tax_rate, ii.line_total
             FROM purchase_invoice_items ii
             JOIN purchase_invoices pi ON pi.id = ii.purchase_invoice_id
             JOIN products p ON p.id = ii.product_id
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'] . '
             ORDER BY pi.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']),
            $filters
        );
    }

    private function purchaseBy(array $ctx, array $filters, string $dim): array
    {
        return $this->paged(
            'SELECT ' . $dim . ', COUNT(*) invoices, SUM(pi.total_amount) total, SUM(pi.paid_amount) paid,
                    SUM(pi.total_amount - pi.paid_amount) outstanding
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'] . '
             GROUP BY 1
             ORDER BY total DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']),
            $filters
        );
    }

    private function purchaseByProduct(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT p.sku, p.name product_name, SUM(ii.quantity) qty, SUM(ii.line_total) total
             FROM purchase_invoice_items ii
             JOIN purchase_invoices pi ON pi.id = ii.purchase_invoice_id
             JOIN products p ON p.id = ii.product_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'] . '
             GROUP BY p.id
             ORDER BY total DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']),
            $filters
        );
    }

    private function purchaseReturns(array $ctx, array $filters): array
    {
        $pr = Context::scope('pr.branch_id', 'pr.location_id');
        $and = $pr['sql'] === '1=1' ? '' : ' AND ' . $pr['sql'];
        return $this->paged(
            'SELECT pr.return_no, pr.return_date, pr.status, s.name supplier_name, pr.total_amount
             FROM purchase_returns pr
             JOIN suppliers s ON s.id = pr.supplier_id
             WHERE pr.company_id = ? AND pr.status = "posted" AND pr.return_date BETWEEN ? AND ?' . $and . '
             ORDER BY pr.return_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $pr['params']),
            $filters
        );
    }

    private function purchaseTax(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT pi.invoice_no, pi.invoice_date, s.name supplier_name, pi.subtotal, pi.tax_amount, pi.total_amount
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.invoice_date BETWEEN ? AND ? AND pi.status IN ("posted","paid","partial")' . $ctx['piAnd'] . '
             ORDER BY pi.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params']),
            $filters
        );
    }

    private function expenses(array $ctx, array $filters): array
    {
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['exp']['params']);
        $page = $this->paged(
            'SELECT e.expense_no, e.expense_date, e.status, a.name account_name, b.name branch_name, e.amount, e.description
             FROM expenses e
             JOIN accounts a ON a.id = e.account_id
             JOIN branches b ON b.id = e.branch_id
             WHERE e.company_id = ? AND e.status IN ("posted","paid") AND e.expense_date BETWEEN ? AND ?' . $ctx['expAnd'] . '
             ORDER BY e.expense_date DESC',
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) expenses, COALESCE(SUM(e.amount),0) total
             FROM expenses e WHERE e.company_id = ? AND e.status IN ("posted","paid") AND e.expense_date BETWEEN ? AND ?' . $ctx['expAnd'],
            $params
        );
        return $page;
    }

    private function expenseBy(array $ctx, array $filters, string $dim): array
    {
        if (str_contains($dim, 'account_name')) {
            return $this->paged(
                'SELECT a.code account_code, a.name account_name,
                        COALESCE(SUM(jl.debit),0) debit, COALESCE(SUM(jl.credit),0) credit,
                        COALESCE(SUM(jl.debit - jl.credit),0) total
                 FROM journal_lines jl
                 JOIN journal_entries je ON je.id = jl.journal_entry_id
                 JOIN accounts a ON a.id = jl.account_id
                 WHERE je.company_id = ? AND je.status = "posted" AND a.account_type = "expense"
                   AND je.entry_date BETWEEN ? AND ?' . $ctx['jeAnd'] . '
                 GROUP BY a.id
                 HAVING ABS(COALESCE(SUM(jl.debit - jl.credit),0)) > 0.0001
                 ORDER BY total DESC',
                array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']),
                $filters
            );
        }
        return $this->paged(
            'SELECT ' . $dim . ', COUNT(*) expenses, SUM(e.amount) total
             FROM expenses e
             JOIN accounts a ON a.id = e.account_id
             JOIN branches b ON b.id = e.branch_id
             WHERE e.company_id = ? AND e.status IN ("posted","paid") AND e.expense_date BETWEEN ? AND ?' . $ctx['expAnd'] . '
             GROUP BY 1
             ORDER BY total DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['exp']['params']),
            $filters
        );
    }

    private function productFilterSql(array $filters, string $alias = 'p'): array
    {
        $extra = '';
        $params = [];
        if (!empty($filters['category_id'])) {
            $extra .= ' AND ' . $alias . '.category_id = ?';
            $params[] = (int) $filters['category_id'];
        }
        return [$extra, $params];
    }

    /** Current stock: product / category / unit / size / colour / qty / value / status */
    private function currentStock(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category, COALESCE(u.name,"—") unit,
                    COALESCE(sz.name,"—") size_name, COALESCE(cl.name,"—") color_name,
                    COALESCE(pv.sku, p.sku) variant_sku, l.name location_name,
                    p.cost_price purchase_price, p.sale_price selling_price,
                    sb.quantity, sb.available_quantity, sb.avg_cost,
                    (sb.quantity * sb.avg_cost) stock_value,
                    CASE
                      WHEN sb.quantity <= 0 THEN "Out of stock"
                      WHEN p.reorder_qty > 0 AND sb.available_quantity <= p.reorder_qty THEN "Low"
                      ELSE "OK"
                    END stock_status
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN units u ON u.id = p.unit_id
             LEFT JOIN product_variants pv ON pv.id = sb.variant_id
             LEFT JOIN sizes sz ON sz.id = pv.size_id
             LEFT JOIN colors cl ON cl.id = pv.color_id
             JOIN locations l ON l.id = sb.location_id
             WHERE sb.company_id = ? AND p.product_type = "stock" AND p.archived_at IS NULL'
             . $ctx['stockAnd'] . $catSql . '
             ORDER BY p.name, sz.sort_order, cl.sort_order, l.name',
            array_merge([$ctx['cid']], $catParams),
            $filters
        );
        $sum = DB::fetch(
            'SELECT COUNT(DISTINCT p.id) products, COALESCE(SUM(sb.quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value,
                    COALESCE(SUM(sb.quantity * p.sale_price),0) potential_sales
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.product_type = "stock"' . $ctx['stockAnd'] . $catSql,
            array_merge([$ctx['cid']], $catParams)
        ) ?: [];
        $sum['expected_profit'] = Money::round((float) ($sum['potential_sales'] ?? 0) - (float) ($sum['stock_value'] ?? 0));
        $page['summary'] = $sum;
        return $page;
    }

    private function stockValuation(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category, COALESCE(u.name,"—") unit,
                    COALESCE(SUM(sb.quantity),0) quantity,
                    COALESCE(AVG(NULLIF(sb.avg_cost,0)), p.cost_price) avg_cost,
                    p.cost_price purchase_cost, p.sale_price selling_price,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value,
                    COALESCE(SUM(sb.quantity * p.sale_price),0) potential_sales,
                    COALESCE(SUM(sb.quantity * p.sale_price) - SUM(sb.quantity * sb.avg_cost),0) expected_profit
             FROM products p
             LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.company_id = p.company_id' . $ctx['stockAnd'] . '
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN units u ON u.id = p.unit_id
             WHERE p.company_id = ? AND p.product_type = "stock" AND p.archived_at IS NULL' . $catSql . '
             GROUP BY p.id
             HAVING quantity > 0
             ORDER BY stock_value DESC',
            array_merge([$ctx['cid']], $catParams),
            $filters
        );
        $sum = DB::fetch(
            'SELECT COALESCE(SUM(sb.quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value,
                    COALESCE(SUM(sb.quantity * p.sale_price),0) potential_sales
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.product_type = "stock"' . $ctx['stockAnd'] . $catSql,
            array_merge([$ctx['cid']], $catParams)
        ) ?: [];
        $sum['purchase_cost'] = $sum['stock_value'] ?? 0;
        $sum['expected_profit'] = Money::round((float) ($sum['potential_sales'] ?? 0) - (float) ($sum['stock_value'] ?? 0));
        $glInv = $this->sumType($this->accountActivity($ctx, null, $ctx['to']), 'asset', 'inventory');
        $sum['inventory_gl'] = $glInv;
        $sum['stock_vs_gl'] = Money::round((float) ($sum['stock_value'] ?? 0) - $glInv);
        $page['summary'] = $sum;
        return $page;
    }

    private function batchStock(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category,
                    COALESCE(b.batch_no,"—") batch_no, b.expiry_date, b.manufactured_date,
                    l.name location_name, sb.quantity, sb.avg_cost,
                    p.cost_price purchase_price, p.sale_price selling_price,
                    (sb.quantity * sb.avg_cost) stock_value,
                    DATEDIFF(b.expiry_date, CURDATE()) days_to_expiry,
                    COALESCE(ps.supplier_name,"—") supplier
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN batches b ON b.id = sb.batch_id
             JOIN locations l ON l.id = sb.location_id
             LEFT JOIN (
               SELECT ps1.product_id, s.name supplier_name
               FROM product_suppliers ps1
               JOIN suppliers s ON s.id = ps1.supplier_id
               WHERE ps1.is_preferred = 1 OR ps1.id = (
                 SELECT MIN(ps2.id) FROM product_suppliers ps2 WHERE ps2.product_id = ps1.product_id
               )
             ) ps ON ps.product_id = p.id
             WHERE sb.company_id = ? AND p.product_type = "stock" AND sb.quantity <> 0'
             . $ctx['stockAnd'] . $catSql . '
             ORDER BY b.expiry_date IS NULL, b.expiry_date ASC, p.name',
            array_merge([$ctx['cid']], $catParams),
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(*) batches, COALESCE(SUM(sb.quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.product_type = "stock" AND sb.quantity <> 0'
             . $ctx['stockAnd'] . $catSql,
            array_merge([$ctx['cid']], $catParams)
        ) ?: [];
        return $page;
    }

    private function outOfStock(array $ctx, array $filters): array
    {
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category, COALESCE(u.name,"—") unit,
                    COALESCE(SUM(sb.available_quantity),0) available_quantity, p.reorder_qty, p.min_qty,
                    COALESCE(ps.supplier_name,"—") supplier
             FROM products p
             LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.company_id = p.company_id' . $ctx['stockAnd'] . '
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN units u ON u.id = p.unit_id
             LEFT JOIN (
               SELECT ps1.product_id, s.name supplier_name
               FROM product_suppliers ps1
               JOIN suppliers s ON s.id = ps1.supplier_id
               WHERE ps1.is_preferred = 1
             ) ps ON ps.product_id = p.id
             WHERE p.company_id = ? AND p.product_type = "stock" AND p.status = "active" AND p.archived_at IS NULL
             GROUP BY p.id
             HAVING available_quantity <= 0
             ORDER BY p.name',
            [$ctx['cid']],
            $filters
        );
        $page['summary'] = ['medicines' => (int) ($page['total'] ?? count($page['rows'] ?? []))];
        return $page;
    }

    /** @deprecated use stockValuation / currentStock */
    private function inventory(array $ctx, array $filters): array
    {
        return $this->stockValuation($ctx, $filters);
    }

    private function stockMovement(array $ctx, array $filters): array
    {
        $page = $this->paged(
            'SELECT t.created_at, t.txn_type, t.reference_no, p.sku, p.name product,
                    COALESCE(b.batch_no,"—") batch_no, l.name location_name,
                    t.qty_before, t.qty_in, t.qty_out, t.qty_after, t.unit_cost, t.total_cost
             FROM inventory_transactions t
             JOIN products p ON p.id = t.product_id
             JOIN locations l ON l.id = t.location_id
             LEFT JOIN batches b ON b.id = t.batch_id
             WHERE t.company_id = ? AND DATE(t.created_at) BETWEEN ? AND ?' . $ctx['txnAnd'] . '
             ORDER BY t.id DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['txn']['params']),
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COALESCE(SUM(t.qty_in),0) qty_in, COALESCE(SUM(t.qty_out),0) qty_out,
                    COALESCE(SUM(t.total_cost),0) total_cost, COUNT(*) lines
             FROM inventory_transactions t
             WHERE t.company_id = ? AND DATE(t.created_at) BETWEEN ? AND ?' . $ctx['txnAnd'],
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['txn']['params'])
        ) ?: [];
        return $page;
    }

    /** Opening + Purchases + Adj − Sales − Returns = Closing (per product) */
    private function stockMovementSummary(array $ctx, array $filters): array
    {
        $sql = 'SELECT p.sku, p.name product, COALESCE(c.name,"—") category,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) < ? THEN t.qty_in - t.qty_out ELSE 0 END),0) opening,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) BETWEEN ? AND ? AND t.txn_type IN ("receive","purchase","grn") THEN t.qty_in ELSE 0 END),0) purchases,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) BETWEEN ? AND ? AND t.txn_type IN ("adjust_in","transfer_in","sales_return","sales_void") THEN t.qty_in ELSE 0 END),0) stock_in,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) BETWEEN ? AND ? AND t.txn_type IN ("issue","sale") THEN t.qty_out ELSE 0 END),0) sales,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) BETWEEN ? AND ? AND t.txn_type IN ("purchase_return") THEN t.qty_out ELSE 0 END),0) purchase_returns,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) BETWEEN ? AND ? AND t.txn_type IN ("adjust_out","transfer_out","damage") THEN t.qty_out ELSE 0 END),0) adjustments_out,
                    COALESCE(SUM(CASE WHEN DATE(t.created_at) <= ? THEN t.qty_in - t.qty_out ELSE 0 END),0) closing
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN inventory_transactions t ON t.product_id = p.id AND t.company_id = p.company_id' . $ctx['txnAnd'] . '
             WHERE p.company_id = ? AND p.product_type = "stock" AND p.archived_at IS NULL
             GROUP BY p.id
             HAVING opening <> 0 OR purchases <> 0 OR stock_in <> 0 OR sales <> 0 OR purchase_returns <> 0 OR adjustments_out <> 0 OR closing <> 0
             ORDER BY p.name';
        $from = $ctx['from'];
        $to = $ctx['to'];
        $params = array_merge(
            [$from, $from, $to, $from, $to, $from, $to, $from, $to, $from, $to, $to],
            $ctx['txn']['params'],
            [$ctx['cid']]
        );
        $page = $this->paged($sql, $params, $filters);
        $rows = $page['rows'] ?? [];
        $page['summary'] = [
            'opening' => array_sum(array_map(fn ($r) => (float) ($r['opening'] ?? 0), $rows)),
            'purchases' => array_sum(array_map(fn ($r) => (float) ($r['purchases'] ?? 0), $rows)),
            'sales' => array_sum(array_map(fn ($r) => (float) ($r['sales'] ?? 0), $rows)),
            'closing' => array_sum(array_map(fn ($r) => (float) ($r['closing'] ?? 0), $rows)),
            'products' => count($rows),
        ];
        return $page;
    }

    private function cogs(array $ctx, array $filters): array
    {
        $cogs = DB::fetchAll(
            'SELECT a.code, a.name, COALESCE(SUM(jl.debit),0) debit, COALESCE(SUM(jl.credit),0) credit,
                    COALESCE(SUM(jl.debit - jl.credit),0) cogs_amount
                     FROM accounts a
             JOIN journal_lines jl ON jl.account_id = a.id
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE a.company_id = ? AND a.account_subtype = "cogs" AND je.status = "posted"
               AND je.entry_date BETWEEN ? AND ?' . $ctx['jeAnd'] . '
                     GROUP BY a.id
                     ORDER BY a.code',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params'])
        );
        return $this->all($cogs);
    }

    private function inventoryProfit(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category,
                    SUM(ii.quantity) qty_sold, SUM(ii.line_total) revenue,
                    SUM(ii.unit_cost * ii.quantity) cost, SUM(ii.line_total - (ii.unit_cost * ii.quantity)) profit,
                    CASE WHEN SUM(ii.line_total) > 0
                         THEN ROUND(SUM(ii.line_total - (ii.unit_cost * ii.quantity)) / SUM(ii.line_total) * 100, 2)
                         ELSE 0 END margin_pct
             FROM sales_invoice_items ii
             JOIN sales_invoices si ON si.id = ii.sales_invoice_id
             JOIN products p ON p.id = ii.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?'
             . $ctx['siAnd'] . $catSql . '
             GROUP BY p.id
             ORDER BY profit DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $catParams),
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COALESCE(SUM(ii.line_total),0) revenue, COALESCE(SUM(ii.unit_cost * ii.quantity),0) cost,
                    COALESCE(SUM(ii.line_total - (ii.unit_cost * ii.quantity)),0) profit
             FROM sales_invoice_items ii
             JOIN sales_invoices si ON si.id = ii.sales_invoice_id
             JOIN products p ON p.id = ii.product_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?'
             . $ctx['siAnd'] . $catSql,
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $catParams)
        ) ?: [];
        return $page;
    }

    private function stockAdjustments(array $ctx, array $filters): array
    {
        $adj = Context::scope('sa.branch_id', 'sa.location_id');
        $and = $adj['sql'] === '1=1' ? '' : ' AND ' . $adj['sql'];
        return $this->paged(
            'SELECT sa.adjustment_no, sa.adjustment_date, sa.adjustment_type, sa.reason, sa.status,
                    b.name branch_name, l.name location_name, p.sku, p.name product,
                    sai.qty_system previous_qty, sai.qty_actual new_qty, sai.qty_diff difference,
                    sai.unit_cost, COALESCE(u.full_name, u.username, "—") user_name
             FROM stock_adjustments sa
             JOIN stock_adjustment_items sai ON sai.stock_adjustment_id = sa.id
             JOIN products p ON p.id = sai.product_id
             JOIN branches b ON b.id = sa.branch_id
             JOIN locations l ON l.id = sa.location_id
             LEFT JOIN users u ON u.id = sa.created_by
             WHERE sa.company_id = ? AND sa.adjustment_date BETWEEN ? AND ?' . $and . '
             ORDER BY sa.adjustment_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $adj['params']),
            $filters
        );
    }

    /**
     * Clothing report: stock per sellable unit (Product × Size × Colour).
     * This replaces the pharmacy "batch / expiry" screens.
     */
    private function variantStock(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $search = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        $searchSql = '';
        $searchParams = [];
        if ($search !== '') {
            $searchSql = ' AND (p.name LIKE ? OR p.sku LIKE ? OR pv.sku LIKE ? OR pv.barcode LIKE ?)';
            $needle = '%' . $search . '%';
            $searchParams = [$needle, $needle, $needle, $needle];
        }
        $page = $this->paged(
            'SELECT p.name product, p.sku, pv.sku variant_sku, pv.barcode,
                    COALESCE(sz.name, "—") size_name, COALESCE(cl.name, "—") color_name, cl.hex_code,
                    pv.cost_price, pv.sale_price,
                    COALESCE(SUM(sb.available_quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value,
                    COALESCE(SUM(sb.available_quantity) * pv.sale_price,0) potential_sales,
                    COALESCE(SUM(sb.available_quantity) * pv.sale_price - SUM(sb.quantity * sb.avg_cost),0) expected_profit
             FROM product_variants pv
             JOIN products p ON p.id = pv.product_id
             LEFT JOIN sizes sz ON sz.id = pv.size_id
             LEFT JOIN colors cl ON cl.id = pv.color_id
             LEFT JOIN stock_balances sb ON sb.variant_id = pv.id' . $ctx['stockAnd'] . '
             WHERE pv.company_id = ? AND pv.is_active = 1' . $catSql . $searchSql . '
             GROUP BY pv.id
             ORDER BY p.name, sz.sort_order, cl.sort_order',
            array_merge([$ctx['cid']], $catParams, $searchParams),
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(DISTINCT pv.id) variants, COALESCE(SUM(sb.quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN product_variants pv ON pv.id = sb.variant_id
             WHERE sb.company_id = ? AND pv.is_active = 1' . $ctx['stockAnd'] . $catSql . $searchSql,
            array_merge([$ctx['cid']], $catParams, $searchParams)
        ) ?: [];
        return $page;
    }

    /** Dimension SQL shared by the "Product by …" / "Sales by …" / "Profit by …" reports. */
    private function variantDimension(string $dim): array
    {
        switch ($dim) {
            case 'size':
                return ['label' => 'COALESCE(sz.name, "—")', 'join' => 'LEFT JOIN sizes sz ON sz.id = pv.size_id', 'group' => 'sz.id', 'order' => 'sz.sort_order, sz.name'];
            case 'color':
                return ['label' => 'COALESCE(cl.name, "—")', 'join' => 'LEFT JOIN colors cl ON cl.id = pv.color_id', 'group' => 'cl.id', 'order' => 'cl.sort_order, cl.name'];
            case 'brand':
                return ['label' => 'COALESCE(b.name, "—")', 'join' => '', 'group' => 'p.brand_id', 'order' => '3 DESC'];
            case 'category':
                return ['label' => 'COALESCE(c.name, "—")', 'join' => '', 'group' => 'p.category_id', 'order' => '3 DESC'];
            default:
                return ['label' => 'COALESCE(p.name, "—")', 'join' => '', 'group' => 'p.id', 'order' => '3 DESC'];
        }
    }

    /**
     * Clothing report: stock grouped by Size / Colour / Brand / Category.
     * Variant-tracked garments are measured on their variants, so a single
     * T-Shirt no longer hides which sizes are actually on the shelf.
     */
    private function productByDimension(array $ctx, array $filters, string $dim): array
    {
        $d = $this->variantDimension($dim);
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $page = $this->paged(
            'SELECT ' . $d['label'] . ' dimension,
                    COUNT(DISTINCT p.id) products,
                    COUNT(DISTINCT pv.id) variants,
                    COALESCE(SUM(sb.available_quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value,
                    COALESCE(SUM(sb.available_quantity) * COALESCE(pv.sale_price, p.sale_price),0) potential_sales
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN product_variants pv ON pv.id = sb.variant_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN categories c ON c.id = p.category_id
             ' . $d['join'] . '
             WHERE sb.company_id = ? AND p.product_type = "stock"' . $ctx['stockAnd'] . $catSql . '
             GROUP BY ' . $d['group'] . '
             ORDER BY ' . $d['order'],
            array_merge([$ctx['cid']], $catParams),
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COUNT(DISTINCT p.id) products, COALESCE(SUM(sb.available_quantity),0) quantity,
                    COALESCE(SUM(sb.quantity * sb.avg_cost),0) stock_value
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.product_type = "stock"' . $ctx['stockAnd'] . $catSql,
            array_merge([$ctx['cid']], $catParams)
        ) ?: [];
        return $page;
    }

    /** Clothing report: units sold (and revenue) grouped by Size / Colour / Brand / Category. */
    private function salesByDimension(array $ctx, array $filters, string $dim): array
    {
        $d = $this->variantDimension($dim);
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $join = $d['join'] . '
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN categories c ON c.id = p.category_id';
        $from = 'FROM sales_invoice_items sii
             JOIN sales_invoices si ON si.id = sii.sales_invoice_id
             JOIN products p ON p.id = sii.product_id
             LEFT JOIN product_variants pv ON pv.id = sii.variant_id
             ' . $join . '
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?'
            . $ctx['siAnd'] . $catSql;
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $catParams);
        $page = $this->paged(
            'SELECT ' . $d['label'] . ' dimension,
                    COUNT(DISTINCT sii.product_id) products,
                    COALESCE(SUM(sii.quantity),0) qty_sold,
                    COALESCE(SUM(sii.line_total),0) revenue,
                    COALESCE(SUM(sii.unit_cost * sii.quantity),0) cost,
                    COALESCE(SUM(sii.line_total - (sii.unit_cost * sii.quantity)),0) profit
             ' . $from . '
             GROUP BY ' . $d['group'] . '
             ORDER BY ' . $d['order'],
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COALESCE(SUM(sii.quantity),0) qty_sold, COALESCE(SUM(sii.line_total),0) revenue,
                    COALESCE(SUM(sii.unit_cost * sii.quantity),0) cost,
                    COALESCE(SUM(sii.line_total - (sii.unit_cost * sii.quantity)),0) profit
             ' . $from,
            $params
        ) ?: [];
        return $page;
    }

    /** Clothing report: gross profit grouped by Size / Colour / Brand / Category. */
    private function profitByDimension(array $ctx, array $filters, string $dim): array
    {
        $d = $this->variantDimension($dim);
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $from = 'FROM sales_invoice_items sii
             JOIN sales_invoices si ON si.id = sii.sales_invoice_id
             JOIN products p ON p.id = sii.product_id
             LEFT JOIN product_variants pv ON pv.id = sii.variant_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN categories c ON c.id = p.category_id
             ' . $d['join'] . '
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?'
            . $ctx['siAnd'] . $catSql;
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $catParams);
        $page = $this->paged(
            'SELECT ' . $d['label'] . ' dimension,
                    COALESCE(SUM(sii.quantity),0) qty_sold,
                    COALESCE(SUM(sii.line_total),0) revenue,
                    COALESCE(SUM(sii.unit_cost * sii.quantity),0) cost,
                    COALESCE(SUM(sii.line_total - (sii.unit_cost * sii.quantity)),0) profit,
                    CASE WHEN COALESCE(SUM(sii.line_total),0) > 0
                         THEN ROUND(SUM(sii.line_total - (sii.unit_cost * sii.quantity)) / SUM(sii.line_total) * 100, 2)
                         ELSE 0 END margin_pct
             ' . $from . '
             GROUP BY ' . $d['group'] . '
             ORDER BY ' . $d['order'],
            $params,
            $filters
        );
        $page['summary'] = DB::fetch(
            'SELECT COALESCE(SUM(sii.line_total),0) revenue, COALESCE(SUM(sii.unit_cost * sii.quantity),0) cost,
                    COALESCE(SUM(sii.line_total - (sii.unit_cost * sii.quantity)),0) profit
             ' . $from,
            $params
        ) ?: [];
        return $page;
    }

    private function moving(array $ctx, array $filters, string $kind): array
    {
        $sold = 'SELECT ii.product_id, SUM(ii.quantity) qty_sold, MAX(si.invoice_date) last_sale
                 FROM sales_invoice_items ii
                 JOIN sales_invoices si ON si.id = ii.sales_invoice_id
                 WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . '
                 GROUP BY ii.product_id';
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], [$ctx['cid']]);
        if ($kind === 'fast') {
            $sql = 'SELECT p.sku, p.name product, COALESCE(s.qty_sold,0) qty_sold, s.last_sale,
                           COALESCE(SUM(sb.quantity),0) on_hand
                    FROM products p
                    JOIN (' . $sold . ') s ON s.product_id = p.id
                    LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.company_id = p.company_id
                    WHERE p.company_id = ? AND p.product_type = "stock"
                    GROUP BY p.id
                    ORDER BY qty_sold DESC';
        } elseif ($kind === 'dead') {
            $sql = 'SELECT p.sku, p.name product, COALESCE(s.qty_sold,0) qty_sold, s.last_sale,
                           COALESCE(SUM(sb.quantity),0) on_hand
                    FROM products p
                    LEFT JOIN (' . $sold . ') s ON s.product_id = p.id
                    LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.company_id = p.company_id
                    WHERE p.company_id = ? AND p.product_type = "stock"
                    GROUP BY p.id
                    HAVING on_hand > 0 AND (qty_sold = 0 OR last_sale IS NULL)
                    ORDER BY on_hand DESC';
        } else {
            $sql = 'SELECT p.sku, p.name product, COALESCE(s.qty_sold,0) qty_sold, s.last_sale,
                           COALESCE(SUM(sb.quantity),0) on_hand
                    FROM products p
                    LEFT JOIN (' . $sold . ') s ON s.product_id = p.id
                    LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.company_id = p.company_id
                    WHERE p.company_id = ? AND p.product_type = "stock"
                    GROUP BY p.id
                    HAVING on_hand > 0 AND (qty_sold = 0 OR DATEDIFF(CURDATE(), last_sale) >= 90)
                    ORDER BY last_sale ASC';
        }
        return $this->paged($sql, $params, $filters);
    }

    private function negativeStock(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT p.sku, p.name product, l.name location_name, sb.quantity, sb.available_quantity, sb.avg_cost
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN locations l ON l.id = sb.location_id
             WHERE sb.company_id = ? AND sb.quantity < 0' . $ctx['stockAnd'] . '
             ORDER BY sb.quantity ASC',
            [$ctx['cid']],
            $filters
        );
    }

    private function stockTransfers(array $ctx, array $filters): array
    {
        $xfer = Context::scopeEither(['st.from_branch_id', 'st.to_branch_id'], ['st.from_location_id', 'st.to_location_id']);
        $and = $xfer['sql'] === '1=1' ? '' : ' AND ' . $xfer['sql'];
        return $this->paged(
            'SELECT st.transfer_no, st.transfer_date, st.status, fb.name from_branch, tb.name to_branch,
                    fl.name from_store, tl.name to_store
             FROM stock_transfers st
             JOIN branches fb ON fb.id = st.from_branch_id
             JOIN branches tb ON tb.id = st.to_branch_id
             JOIN locations fl ON fl.id = st.from_location_id
             JOIN locations tl ON tl.id = st.to_location_id
             WHERE st.company_id = ? AND st.transfer_date BETWEEN ? AND ?' . $and . '
             ORDER BY st.transfer_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $xfer['params']),
            $filters
        );
    }

    private function lowStock(array $ctx, array $filters): array
    {
        $page = $this->paged(
            'SELECT p.sku, p.name product, l.name location_name,
                    sb.available_quantity current_qty, p.min_qty minimum_stock, p.reorder_qty,
                    GREATEST(p.reorder_qty - sb.available_quantity, 0) shortage_qty,
                    COALESCE(ps.supplier_name,"—") supplier
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN locations l ON l.id = sb.location_id
             LEFT JOIN (
               SELECT ps1.product_id, s.name supplier_name
               FROM product_suppliers ps1
               JOIN suppliers s ON s.id = ps1.supplier_id
               WHERE ps1.is_preferred = 1
             ) ps ON ps.product_id = p.id
             WHERE sb.company_id = ? AND p.product_type = "stock" AND p.reorder_qty > 0
               AND sb.available_quantity <= p.reorder_qty' . $ctx['stockAnd'] . '
             ORDER BY shortage_qty DESC, sb.available_quantity ASC',
            [$ctx['cid']],
            $filters
        );
        $page['summary'] = ['medicines' => (int) ($page['total'] ?? 0)];
        return $page;
    }

    private function stockVariance(array $ctx, array $filters): array
    {
        $adj = Context::scope('sa.branch_id', 'sa.location_id');
        $and = $adj['sql'] === '1=1' ? '' : ' AND ' . $adj['sql'];
        return $this->paged(
            'SELECT sa.adjustment_no, sa.adjustment_date, p.sku, p.name product, sai.qty_system, sai.qty_actual,
                    sai.qty_diff, sai.unit_cost, (sai.qty_diff * sai.unit_cost) variance_value
             FROM stock_adjustments sa
             JOIN stock_adjustment_items sai ON sai.stock_adjustment_id = sa.id
             JOIN products p ON p.id = sai.product_id
             WHERE sa.company_id = ? AND sa.adjustment_type = "count_variance"
               AND sa.adjustment_date BETWEEN ? AND ?' . $and . '
             ORDER BY sa.adjustment_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $adj['params']),
            $filters
        );
    }

    /** Clothing: the product catalogue with its clothing attributes. */
    private function productList(array $ctx, array $filters): array
    {
        [$catSql, $catParams] = $this->productFilterSql($filters);
        $search = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        $searchSql = '';
        $searchParams = [];
        if ($search !== '') {
            $searchSql = ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)';
            $needle = '%' . $search . '%';
            $searchParams = [$needle, $needle, $needle];
        }
        $page = $this->paged(
            'SELECT p.sku, p.name product, COALESCE(c.name,"—") category, COALESCE(b.name,"—") brand,
                    COALESCE(u.name,"—") unit, p.variant_mode, p.gender, p.season, p.material,
                    (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) variant_count,
                    p.cost_price purchase_price, p.sale_price selling_price, p.status,
                    p.min_qty, p.reorder_qty
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN units u ON u.id = p.unit_id
             WHERE p.company_id = ? AND p.product_type = "stock" AND p.archived_at IS NULL'
            . $catSql . $searchSql . '
             ORDER BY p.name',
            array_merge([$ctx['cid']], $catParams, $searchParams),
            $filters
        );
        $row = DB::fetch(
            'SELECT COUNT(*) products,
                    SUM(CASE WHEN variant_mode = "none" THEN 1 ELSE 0 END) simple_products,
                    SUM(CASE WHEN variant_mode <> "none" THEN 1 ELSE 0 END) variant_products
             FROM products
             WHERE company_id = ? AND product_type = "stock" AND archived_at IS NULL'
            . $catSql . $searchSql,
            array_merge([$ctx['cid']], $catParams, $searchParams)
        ) ?: [];
        $page['summary'] = [
            'products' => (int) ($row['products'] ?? 0),
            'simple_products' => (int) ($row['simple_products'] ?? 0),
            'variant_products' => (int) ($row['variant_products'] ?? 0),
            'variants' => VariantService::counters($ctx['cid'])['variants'],
        ];
        return $page;
    }

    private function grossProfit(array $ctx, array $filters): array
    {
        // Same COGS/revenue logic as P&L (reuse accounting engine)
        $pnl = $this->pnl($ctx);
        $sum = $pnl['summary'] ?? [];
        $rows = [
            $this->line('Sales revenue', $sum['revenue'] ?? 0, true),
            $this->line('Cost of goods sold', $sum['cogs'] ?? 0),
            $this->line('Gross profit', $sum['gross_profit'] ?? 0, true),
        ];
        return $this->statement($rows, [
            'revenue' => $sum['revenue'] ?? 0,
            'cogs' => $sum['cogs'] ?? 0,
            'gross_profit' => $sum['gross_profit'] ?? 0,
        ]);
    }

    private function paymentsAll(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT p.payment_no, p.payment_date, p.party_type, p.amount, p.allocated_amount, p.direction, p.status,
                    pm.name method_name,
                    COALESCE(c.name, s.name, "—") party_name, b.name branch_name
             FROM payments p
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             JOIN branches b ON b.id = p.branch_id
             LEFT JOIN customers c ON c.id = p.customer_id
             LEFT JOIN suppliers s ON s.id = p.supplier_id
             WHERE p.company_id = ? AND p.payment_date BETWEEN ? AND ? AND p.status <> "void"' . $ctx['payAnd'] . '
             ORDER BY p.payment_date DESC, p.id DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pay']['params']),
            $filters
        );
    }

    private function supplierList(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT s.code, s.name, s.phone, s.email, s.city, s.status,
                    s.opening_balance, s.current_balance, s.credit_limit
             FROM suppliers s
             WHERE s.company_id = ? AND s.archived_at IS NULL
             ORDER BY s.name',
            [$ctx['cid']],
            $filters
        );
    }

    private function moduleAudit(array $ctx, array $filters, string $source): array
    {
        $filters = array_merge($filters, ['source' => $source]);
        return $this->auditTrail($ctx, $filters, true);
    }

    private function taxTransactions(array $ctx, array $filters): array
    {
        $sales = DB::fetchAll(
            'SELECT "Sales" AS side, si.invoice_no AS ref, si.invoice_date AS date, c.name party,
                    si.subtotal, si.tax_amount, si.total_amount
             FROM sales_invoices si
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ? AND si.tax_amount <> 0' . $ctx['siAnd'] . '
             ORDER BY si.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'])
        );
        $purch = DB::fetchAll(
            'SELECT "Purchase" AS side, pi.invoice_no AS ref, pi.invoice_date AS date, s.name party,
                    pi.subtotal, pi.tax_amount, pi.total_amount
             FROM purchase_invoices pi
             LEFT JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND pi.invoice_date BETWEEN ? AND ? AND pi.tax_amount <> 0' . $ctx['piAnd'] . '
             ORDER BY pi.invoice_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params'])
        );
        $rows = array_merge($sales ?: [], $purch ?: []);
        usort($rows, static fn ($a, $b) => strcmp((string) ($b['date'] ?? ''), (string) ($a['date'] ?? '')));
        return $this->all($rows, [
            'lines' => count($rows),
            'output_tax' => array_sum(array_map(static fn ($r) => ($r['side'] ?? '') === 'Sales' ? (float) $r['tax_amount'] : 0, $rows)),
            'input_tax' => array_sum(array_map(static fn ($r) => ($r['side'] ?? '') === 'Purchase' ? (float) $r['tax_amount'] : 0, $rows)),
        ]);
    }

    private function taxSummary(array $ctx, array $filters): array
    {
        $sales = DB::fetch(
            'SELECT COALESCE(SUM(si.tax_amount),0) output_tax, COALESCE(SUM(si.subtotal),0) taxable_sales
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'],
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'])
        );
        $purch = DB::fetch(
            'SELECT COALESCE(SUM(pi.tax_amount),0) input_tax, COALESCE(SUM(pi.subtotal),0) taxable_purchases
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?' . $ctx['piAnd'],
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pi']['params'])
        );
        $out = (float) $sales['output_tax'];
        $in = (float) $purch['input_tax'];
        $rows = [
            $this->line('Taxable sales', $sales['taxable_sales']),
            $this->line('Output tax (sales)', $out),
            $this->line('Taxable purchases', $purch['taxable_purchases']),
            $this->line('Input tax (purchases)', $in),
            $this->line('Tax payable', $out - $in, true),
        ];
        return $this->statement($rows, ['output_tax' => $out, 'input_tax' => $in, 'tax_payable' => $out - $in]);
    }

    private function auditTrail(array $ctx, array $filters, bool $appOnly = false): array
    {
        [$extraSql, $extraParams] = $this->auditExtra($filters, $appOnly);
        $params = array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $extraParams);
        $page = $this->paged(
            'SELECT a.created_at AS time, a.entity_type AS source, COALESCE(u.full_name, u.username, "System") AS user_name,
                    a.action AS type, CONCAT(a.action, " ", a.entity_type, IFNULL(CONCAT(" #", a.entity_id), "")) AS description,
                    a.ip_address AS ip, a.user_agent
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.company_id = ? AND DATE(a.created_at) BETWEEN ? AND ?' . $extraSql . '
             ORDER BY a.id DESC',
            $params,
            $filters
        );
        $page['summary'] = $this->activityStats($ctx);
        return $page;
    }

    private function activityStats(array $ctx): array
    {
        $today = date('Y-m-d');
        return [
            'audit_rows' => (int) DB::fetch(
                'SELECT COUNT(*) c FROM audit_logs a WHERE a.company_id = ? AND DATE(a.created_at) BETWEEN ? AND ?',
                [$ctx['cid'], $ctx['from'], $ctx['to']]
            )['c'],
            'login_rows' => (int) DB::fetch(
                'SELECT COUNT(*) c FROM audit_logs a WHERE a.company_id = ? AND a.action IN ("LOGIN","LOGOUT") AND DATE(a.created_at) BETWEEN ? AND ?',
                [$ctx['cid'], $ctx['from'], $ctx['to']]
            )['c'],
            'recent_activity' => (int) DB::fetch(
                'SELECT COUNT(*) c FROM audit_logs a WHERE a.company_id = ? AND a.action NOT IN ("LOGIN","LOGOUT") AND DATE(a.created_at) BETWEEN ? AND ?',
                [$ctx['cid'], $ctx['from'], $ctx['to']]
            )['c'],
            'today_audit' => (int) DB::fetch(
                'SELECT COUNT(*) c FROM audit_logs a WHERE a.company_id = ? AND DATE(a.created_at) = ?',
                [$ctx['cid'], $today]
            )['c'],
            'today_login' => (int) DB::fetch(
                'SELECT COUNT(*) c FROM audit_logs a WHERE a.company_id = ? AND a.action IN ("LOGIN","LOGOUT") AND DATE(a.created_at) = ?',
                [$ctx['cid'], $today]
            )['c'],
        ];
    }

    private function loginHistory(array $ctx, array $filters): array
    {
        try {
            DB::pdo()->query('SELECT 1 FROM login_attempts LIMIT 1');
        } catch (Throwable $e) {
            DB::pdo()->exec(
                'CREATE TABLE IF NOT EXISTS login_attempts (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                    username VARCHAR(80) NOT NULL,
                    ip_address VARCHAR(45) NOT NULL,
                    success TINYINT(1) NOT NULL DEFAULT 0,
                    attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (id),
                    KEY idx_login_attempts_user_time (username, attempted_at),
                    KEY idx_login_attempts_ip_time (ip_address, attempted_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
            );
        }
        $sql = 'SELECT la.attempted_at AS time, "login" AS source, COALESCE(u.full_name, la.username) AS user_name,
                       CASE WHEN la.success = 1 THEN "LOGIN" ELSE "FAILED" END AS type,
                       CASE WHEN la.success = 1 THEN "Signed in" ELSE "Failed sign-in" END AS description,
                       la.ip_address AS ip
                FROM login_attempts la
                INNER JOIN users u ON u.username = la.username AND u.company_id = ?
                WHERE DATE(la.attempted_at) BETWEEN ? AND ?';
        $params = [$ctx['cid'], $ctx['from'], $ctx['to']];
        if (!empty($filters['user_id'])) {
            $sql .= ' AND u.id = ?';
            $params[] = (int) $filters['user_id'];
        }
        $q = trim((string) ($filters['search'] ?? $filters['q'] ?? ''));
        if ($q !== '') {
            $sql .= ' AND (la.username LIKE ? OR u.full_name LIKE ? OR la.ip_address LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like);
        }
        $sql .= ' ORDER BY la.id DESC';
        $page = $this->paged($sql, $params, $filters);
        $page['summary'] = $this->activityStats($ctx);
        return $page;
    }

    private function unbalanced(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT je.entry_no, je.entry_date, je.memo, je.status, je.total_debit, je.total_credit,
                    (je.total_debit - je.total_credit) difference
             FROM journal_entries je
             WHERE je.company_id = ? AND je.entry_date BETWEEN ? AND ?
               AND ABS(je.total_debit - je.total_credit) > 0.009' . $ctx['jeAnd'] . '
             ORDER BY je.entry_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']),
            $filters
        );
    }

    private function backdated(array $ctx, array $filters): array
    {
        return $this->paged(
            'SELECT je.entry_no, je.entry_date, DATE(je.created_at) created_date, je.memo, je.reference_no, je.total_debit
             FROM journal_entries je
             WHERE je.company_id = ? AND je.entry_date BETWEEN ? AND ?
               AND je.entry_date < DATE(je.created_at)' . $ctx['jeAnd'] . '
             ORDER BY je.entry_date DESC',
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['je']['params']),
            $filters
        );
    }

    private function userActivity(array $ctx, array $filters): array
    {
        $extra = '';
        $params = [$ctx['cid'], $ctx['from'], $ctx['to']];
        if (!empty($filters['user_id'])) {
            $extra .= ' AND a.user_id = ?';
            $params[] = (int) $filters['user_id'];
        }
        $page = $this->paged(
            'SELECT COALESCE(u.full_name, u.username, "System") user_name, a.action, COUNT(*) events
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.company_id = ? AND DATE(a.created_at) BETWEEN ? AND ?' . $extra . '
             GROUP BY user_name, a.action
             ORDER BY events DESC',
            $params,
            $filters
        );
        $page['summary'] = $this->activityStats($ctx);
        return $page;
    }

    private function moneyBalances(): array
    {
        MoneyAccountService::ensureSchema();
        $svc = new MoneyAccountService();
        $data = $svc->list([]);
        $rows = [];
        foreach ($data['rows'] as $row) {
            $rows[] = [
                'code' => $row['code'],
                'name' => $row['name'],
                'type' => $row['account_type'],
                'provider' => $row['provider'],
                'account_no' => $row['account_no'],
                'branch' => $row['branch_name'],
                'gl_account' => $row['gl_name'],
                'status' => ((int) $row['is_active'] === 1) ? 'active' : 'inactive',
                'balance' => $row['balance'],
            ];
        }
        return $this->all($rows, $data['summary'] ?? []);
    }

    private function moneyStatement(array $ctx, array $filters): array
    {
        MoneyAccountService::ensureSchema();
        $svc = new MoneyAccountService();
        $id = (int) ($filters['money_account_id'] ?? 0);
        $search = trim((string) ($filters['search'] ?? ''));
        if ($id <= 0 && $search !== '') {
            $hit = DB::fetch(
                'SELECT id FROM money_accounts WHERE company_id = ? AND (code = ? OR name LIKE ? OR account_no = ?) LIMIT 1',
                [$ctx['cid'], $search, '%' . $search . '%', $search]
            );
            $id = $hit ? (int) $hit['id'] : 0;
        }
        if ($id <= 0) {
            $list = $svc->list(['lookup' => 1]);
            $rows = array_map(fn ($r) => [
                'code' => $r['code'],
                'name' => $r['name'],
                'type' => $r['account_type'],
                'provider' => $r['provider'],
                'account_no' => $r['account_no'],
                'balance' => $r['balance'],
            ], $list['rows']);
            return $this->all($rows, $list['summary'] ?? []);
        }
        $st = $svc->statement($id, ['from' => $ctx['from'], 'to' => $ctx['to']]);
        $rows = [];
        foreach ($st['rows'] as $row) {
            $rows[] = [
                'date' => $row['txn_date'],
                'type' => $row['txn_type'],
                'reference' => $row['reference_no'],
                'memo' => $row['memo'],
                'in' => $row['in_amount'],
                'out' => $row['out_amount'],
                'balance' => $row['running_balance'],
            ];
        }
        return $this->all($rows, [
            'opening' => $st['opening'],
            'in_total' => $st['in_total'],
            'out_total' => $st['out_total'],
            'closing' => $st['closing'],
        ]);
    }

    private function moneyTransfers(array $ctx, array $filters): array
    {
        MoneyAccountService::ensureSchema();
        $svc = new MoneyAccountService();
        $data = $svc->listTransfers(['from' => $ctx['from'], 'to' => $ctx['to']]);
        $rows = [];
        $total = 0.0;
        foreach ($data['rows'] as $row) {
            $total += (float) $row['amount'];
            $rows[] = [
                'no' => $row['transfer_no'],
                'date' => $row['transfer_date'],
                'from_account' => $row['from_name'],
                'to_account' => $row['to_name'],
                'amount' => $row['amount'],
                'status' => $row['status'],
                'notes' => $row['notes'],
            ];
        }
        return $this->all($rows, ['total' => Money::round($total), 'count' => count($rows)]);
    }

    private function moneyActivity(array $ctx, array $filters): array
    {
        MoneyAccountService::ensureSchema();
        $params = [$ctx['cid'], $ctx['from'], $ctx['to']];
        $extra = '';
        $search = trim((string) ($filters['search'] ?? ''));
        if ($search !== '') {
            $extra = ' AND (ma.name LIKE ? OR ma.code LIKE ? OR t.memo LIKE ? OR t.reference_no LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like);
        }
        return $this->paged(
            'SELECT t.txn_date date, ma.name account_name, ma.account_type type, t.txn_type,
                    t.reference_no, t.memo,
                    CASE WHEN t.txn_type IN ("opening","in","transfer_in") THEN t.amount ELSE 0 END in_amount,
                    CASE WHEN t.txn_type IN ("out","transfer_out","adjustment") THEN t.amount ELSE 0 END out_amount
             FROM money_account_txns t
             JOIN money_accounts ma ON ma.id = t.money_account_id
             WHERE t.company_id = ? AND t.txn_date BETWEEN ? AND ?' . $extra . '
             ORDER BY t.txn_date, t.id',
            $params,
            $filters
        );
    }
}
