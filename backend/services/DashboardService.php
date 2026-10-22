<?php

class DashboardService
{
    /** When from/to omitted, KPIs use all posted history (not “today only”). */
    private function period(array $filters, string $dateColumn = 'invoice_date'): array
    {
        $from = trim((string) ($filters['from'] ?? ''));
        $to = trim((string) ($filters['to'] ?? ''));
        if ($from === '' && $to === '') {
            return ['all_time' => true, 'from' => null, 'to' => null, 'sql' => '', 'params' => []];
        }
        if ($from === '') {
            $from = '1970-01-01';
        }
        if ($to === '') {
            $to = date('Y-m-d');
        }
        return [
            'all_time' => false,
            'from' => $from,
            'to' => $to,
            'sql' => ' AND ' . $dateColumn . ' BETWEEN ? AND ?',
            'params' => [$from, $to],
        ];
    }

    public function summary(array $filters): array
    {
        $cid = Context::companyId();
        $period = $this->period($filters);
        $retPeriod = $this->period($filters, 'return_date');
        $saleScope = Context::scope('branch_id', 'location_id');
        $billScope = Context::scope('branch_id', null);
        $saleAnd = $saleScope['sql'] === '1=1' ? '' : ' AND ' . $saleScope['sql'];
        $billAnd = $billScope['sql'] === '1=1' ? '' : ' AND ' . $billScope['sql'];

        $sales = DB::fetch(
            'SELECT COALESCE(SUM(total_amount),0) t, COALESCE(SUM(cogs_amount),0) c
             FROM sales_invoices
             WHERE company_id = ? AND ' . SalesInvoiceScope::bareStatusInSql() . $period['sql'] . $saleAnd,
            array_merge([$cid], $period['params'], $saleScope['params'])
        );
        $purchases = DB::fetch(
            'SELECT COALESCE(SUM(total_amount),0) t FROM purchase_invoices
             WHERE company_id = ? AND status IN ("posted","paid","partial")' . $period['sql'] . $billAnd,
            array_merge([$cid], $period['params'], $billScope['params'])
        );
        $stock = DB::fetch(
            'SELECT COALESCE(SUM(layer.value), 0) v,
                    SUM(CASE WHEN layer.reorder_qty > 0 AND layer.avail <= layer.reorder_qty THEN 1 ELSE 0 END) low,
                    SUM(CASE WHEN layer.avail <= 0 AND layer.product_type = "stock" THEN 1 ELSE 0 END) oos
             FROM (
               SELECT sb.location_id, sb.product_id,
                      p.product_type,
                      p.reorder_qty,
                      SUM(sb.available_quantity) AS avail,
                      SUM(sb.quantity * sb.avg_cost) AS value
               FROM stock_balances sb
               JOIN products p ON p.id = sb.product_id
               WHERE sb.company_id = ?' . Context::stockExtraSql('sb') . '
               GROUP BY sb.location_id, sb.product_id, p.product_type, p.reorder_qty
             ) layer',
            [$cid]
        );
        $ar = DB::fetch(
            'SELECT COALESCE(SUM(total_amount - paid_amount),0) t FROM sales_invoices
             WHERE company_id = ? AND status IN ("posted","partial")' . $saleAnd,
            array_merge([$cid], $saleScope['params'])
        );
        $ap = DB::fetch(
            'SELECT COALESCE(SUM(total_amount - paid_amount),0) t FROM purchase_invoices
             WHERE company_id = ? AND status IN ("posted","partial")' . $billAnd,
            array_merge([$cid], $billScope['params'])
        );
        // Same total as Money accounts → All balances (active wallets only), not whole-chart GL liquid assets.
        $walletSummary = (new MoneyAccountService())->list([]);
        $walletTotal = (float) ($walletSummary['summary']['total'] ?? 0);
        $xfer = Context::scopeEither(['from_branch_id', 'to_branch_id'], ['from_location_id', 'to_location_id']);
        $xferAnd = $xfer['sql'] === '1=1' ? '' : ' AND ' . $xfer['sql'];
        $poScope = Context::scope('branch_id', 'location_id');
        $poAnd = $poScope['sql'] === '1=1' ? '' : ' AND ' . $poScope['sql'];
        $pendingTransfers = (int) DB::fetch(
            'SELECT COUNT(*) c FROM stock_transfers WHERE company_id = ? AND status IN ("pending","approved","in_transit")' . $xferAnd,
            array_merge([$cid], $xfer['params'])
        )['c'];
        $pendingPurchases = (int) DB::fetch(
            'SELECT COUNT(*) c FROM purchase_orders WHERE company_id = ? AND status IN ("draft","pending","approved","partial")' . $poAnd,
            array_merge([$cid], $poScope['params'])
        )['c'];
        $inventoryQty = DB::fetch(
            'SELECT COALESCE(SUM(sb.available_quantity),0) qty,
                    COUNT(DISTINCT CASE WHEN sb.available_quantity > 0 THEN sb.product_id END) meds
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.product_type = "stock"' . Context::stockExtraSql('sb'),
            [$cid]
        );
        $pendingSales = (int) DB::fetch(
            'SELECT COUNT(*) c FROM sales_orders WHERE company_id = ? AND status IN ("draft","reserved","partial")' . $saleAnd,
            array_merge([$cid], $saleScope['params'])
        )['c'];
        $invoiceStats = DB::fetch(
            'SELECT COUNT(*) cnt,
                    COALESCE(SUM(paid_amount),0) paid,
                    COALESCE(SUM(cogs_amount),0) cogs
             FROM sales_invoices
             WHERE company_id = ? AND ' . SalesInvoiceScope::bareStatusInSql() . $period['sql'] . $saleAnd,
            array_merge([$cid], $period['params'], $saleScope['params'])
        );
        $openAr = DB::fetch(
            'SELECT COALESCE(SUM(CASE WHEN (total_amount - paid_amount) > 0.005 THEN 1 ELSE 0 END),0) unpaid_cnt,
                    COALESCE(SUM(CASE WHEN COALESCE(due_date, invoice_date) < CURDATE() AND (total_amount - paid_amount) > 0.005 THEN (total_amount - paid_amount) ELSE 0 END),0) overdue
             FROM sales_invoices
             WHERE company_id = ? AND status IN ("posted","partial")' . $saleAnd,
            array_merge([$cid], $saleScope['params'])
        );
        $returns = DB::fetch(
            'SELECT COALESCE(SUM(total_amount),0) t FROM sales_returns
             WHERE company_id = ? AND status = "posted"' . $retPeriod['sql'] . $saleAnd,
            array_merge([$cid], $retPeriod['params'], $saleScope['params'])
        );
        $customers = DB::fetch(
            'SELECT COUNT(*) cnt, COALESCE(SUM(current_balance),0) bal
             FROM customers WHERE company_id = ? AND archived_at IS NULL AND status = "active"',
            [$cid]
        );
        $suppliers = DB::fetch(
            'SELECT COUNT(*) cnt, COALESCE(SUM(current_balance),0) bal
             FROM suppliers WHERE company_id = ? AND archived_at IS NULL AND status = "active"',
            [$cid]
        );
        $products = DB::fetch(
            'SELECT COUNT(*) c FROM products WHERE company_id = ? AND archived_at IS NULL',
            [$cid]
        );
        $overdueAp = DB::fetch(
            'SELECT COALESCE(SUM(total_amount - paid_amount),0) t FROM purchase_invoices
             WHERE company_id = ? AND status IN ("posted","partial")
               AND COALESCE(due_date, invoice_date) < CURDATE()' . $billAnd,
            array_merge([$cid], $billScope['params'])
        );
        // "Today" money cards. Guarded so an older schema never breaks the page.
        $payScope = Context::scope('p.branch_id', null);
        $payAnd = $payScope['sql'] === '1=1' ? '' : ' AND ' . $payScope['sql'];
        $revenueToday = $this->safeRow(
            'SELECT COALESCE(SUM(total_amount),0) t FROM sales_invoices
             WHERE company_id = ? AND invoice_date = CURDATE()
               AND status IN ("posted","paid","partial")' . $saleAnd,
            array_merge([$cid], $saleScope['params'])
        );
        $paymentsToday = $this->safeRow(
            'SELECT COALESCE(SUM(amount),0) t FROM payments p
             WHERE p.company_id = ? AND p.direction = "in" AND p.status = "posted"
               AND p.payment_date = CURDATE()' . $payAnd,
            array_merge([$cid], $payScope['params'])
        );
        $expensesMonth = $this->safeRow(
            'SELECT COALESCE(SUM(total_amount),0) t FROM purchase_invoices
             WHERE company_id = ? AND status IN ("posted","paid","partial")
               AND invoice_date BETWEEN DATE_FORMAT(CURDATE(), "%Y-%m-01") AND CURDATE()' . $billAnd,
            array_merge([$cid], $billScope['params'])
        );
        $openApprovalValue = $this->safeRow(
            'SELECT COALESCE(SUM(total_amount),0) t FROM purchase_orders
             WHERE company_id = ? AND status IN ("draft","pending","approved","partial")' . $poAnd,
            array_merge([$cid], $poScope['params'])
        );

        $salesTotal = Money::money($sales['t']);
        $cogs = Money::money($sales['c']);
        $clinicFrom = $period['from'] ?? date('Y-m-01');
        $clinicTo = $period['to'] ?? date('Y-m-d');
        $clinic = $this->clinicKpis($cid, (string) $clinicFrom, (string) $clinicTo);
        return [
            'filters' => [
                'from' => $period['from'],
                'to' => $period['to'],
                'all_time' => $period['all_time'],
            ],
            'kpis' => [
                'patients_total' => $clinic['patients_total'],
                'today_patients' => $clinic['today_patients'],
                'today_appointments' => $clinic['today_appointments'],
                'waiting_patients' => $clinic['waiting_patients'],
                'completed_visits' => $clinic['completed_visits'],
                'pending_prescriptions' => $clinic['pending_prescriptions'],
                'pending_lab_orders' => $clinic['pending_lab_orders'],
                'near_expiry' => $clinic['near_expiry'],
                'expired_stock' => $clinic['expired_stock'],
                'total_sales' => $salesTotal,
                'total_purchases' => Money::money($purchases['t']),
                'gross_profit' => Money::money($salesTotal - $cogs),
                'stock_value' => Money::money($stock['v']),
                'receivables' => Money::money($ar['t']),
                'payables' => Money::money($ap['t']),
                'cash_balance' => Money::money($walletTotal),
                'low_stock' => (int) $stock['low'],
                'out_of_stock' => (int) $stock['oos'],
                'pending_transfers' => $pendingTransfers,
                'pending_purchases' => $pendingPurchases,
                'pending_sales' => $pendingSales,
                'inventory_qty' => (float) ($inventoryQty['qty'] ?? 0),
                'medicines_on_hand' => (int) ($inventoryQty['meds'] ?? 0),
                'invoices_count' => (int) ($invoiceStats['cnt'] ?? 0),
                'paid_sales' => Money::money($invoiceStats['paid'] ?? 0),
                'cogs' => Money::money($invoiceStats['cogs'] ?? $cogs),
                'sales_returns' => Money::money($returns['t'] ?? 0),
                'customers_count' => (int) ($customers['cnt'] ?? 0),
                'customer_balances' => Money::money($customers['bal'] ?? 0),
                'unpaid_invoices' => (int) ($openAr['unpaid_cnt'] ?? 0),
                'overdue_receivables' => Money::money($openAr['overdue'] ?? 0),
                'suppliers_count' => (int) ($suppliers['cnt'] ?? 0),
                'supplier_balances' => Money::money($suppliers['bal'] ?? 0),
                'overdue_payables' => Money::money($overdueAp['t'] ?? 0),
                'products_count' => (int) ($products['c'] ?? 0),
                // Hospital snapshot + today's money (deduped in the dashboard UI).
                'visits_today' => $clinic['visits_today'],
                'appointments_total' => $clinic['appointments_total'],
                'appointments_pending' => $clinic['appointments_pending'],
                'appointments_completed' => $clinic['appointments_completed'],
                'doctors_total' => $clinic['doctors_total'],
                'doctors_active_today' => $clinic['doctors_active_today'],
                'staff_total' => $clinic['staff_total'],
                'lab_today' => $clinic['lab_today'],
                'expired_drugs' => $clinic['expired_stock'],
                'stock_items' => (int) ($inventoryQty['meds'] ?? 0),
                'active_suppliers' => (int) ($suppliers['cnt'] ?? 0),
                'revenue_today' => Money::money($revenueToday['t'] ?? 0),
                'payments_today' => Money::money($paymentsToday['t'] ?? 0),
                'expenses_month' => Money::money($expensesMonth['t'] ?? 0),
                'expenses_month_label' => date('M Y'),
                'pending_approvals' => $pendingPurchases + $pendingTransfers + $pendingSales,
                'pending_approvals_value' => Money::money($openApprovalValue['t'] ?? 0),
                'total_debt' => Money::money((float) ($ar['t'] ?? 0) + (float) ($ap['t'] ?? 0)),
            ],
        ];
    }

    public function charts(array $filters): array
    {
        $cid = Context::companyId();
        $period = $this->period($filters);
        $periodSi = $this->period($filters, 'si.invoice_date');
        $from = $period['from'] ?? date('Y-m-d');
        $to = $period['to'] ?? date('Y-m-d');
        $saleScope = Context::scope('branch_id', 'location_id');
        $saleAnd = $saleScope['sql'] === '1=1' ? '' : ' AND ' . $saleScope['sql'];
        $siScope = Context::scope('si.branch_id', 'si.location_id');
        $siAnd = $siScope['sql'] === '1=1' ? '' : ' AND ' . $siScope['sql'];
        $billScope = Context::scope('branch_id', null);
        $billAnd = $billScope['sql'] === '1=1' ? '' : ' AND ' . $billScope['sql'];
        $salesByMonth = DB::fetchAll(
            'SELECT DATE_FORMAT(invoice_date, "%Y-%m") m, SUM(total_amount) total, SUM(total_amount - cogs_amount) profit
             FROM sales_invoices
             WHERE company_id = ? AND status IN ("posted","paid","partial")
               AND invoice_date >= DATE_FORMAT(DATE_SUB(?, INTERVAL 11 MONTH), "%Y-%m-01")
               AND invoice_date <= ?' . $saleAnd . '
             GROUP BY DATE_FORMAT(invoice_date, "%Y-%m") ORDER BY m',
            array_merge([$cid, $to, $to], $saleScope['params'])
        );
        $salesByDay = DB::fetchAll(
            'SELECT invoice_date d, SUM(total_amount) total, SUM(total_amount - cogs_amount) profit
             FROM sales_invoices
             WHERE company_id = ? AND status IN ("posted","paid","partial")' . $period['sql'] . $saleAnd . '
             GROUP BY invoice_date ORDER BY invoice_date',
            array_merge([$cid], $period['params'], $saleScope['params'])
        );
        $purchasesByMonth = DB::fetchAll(
            'SELECT DATE_FORMAT(invoice_date, "%Y-%m") m, SUM(total_amount) total
             FROM purchase_invoices
             WHERE company_id = ? AND status IN ("posted","paid","partial")' . $period['sql'] . $billAnd . '
             GROUP BY DATE_FORMAT(invoice_date, "%Y-%m") ORDER BY m',
            array_merge([$cid], $period['params'], $billScope['params'])
        );
        $salesByBranch = DB::fetchAll(
            'SELECT b.name, SUM(si.total_amount) total
             FROM sales_invoices si JOIN branches b ON b.id = si.branch_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")' . $periodSi['sql'] . $siAnd . '
             GROUP BY si.branch_id, b.name ORDER BY total DESC',
            array_merge([$cid], $periodSi['params'], $siScope['params'])
        );
        $topProducts = DB::fetchAll(
            'SELECT p.id AS product_id, p.name, SUM(i.quantity) qty, SUM(i.line_total) total
             FROM sales_invoice_items i
             JOIN sales_invoices si ON si.id = i.sales_invoice_id
             JOIN products p ON p.id = i.product_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")' . $periodSi['sql'] . $siAnd . '
             GROUP BY i.product_id, p.name ORDER BY total DESC LIMIT 8',
            array_merge([$cid], $periodSi['params'], $siScope['params'])
        );
        $lowStock = DB::fetchAll(
            'SELECT p.id AS product_id, p.name, p.sku, agg.available_quantity, p.reorder_qty, p.min_qty, l.name AS location_name
             FROM (
               SELECT sb.location_id, sb.product_id, SUM(sb.available_quantity) AS available_quantity
               FROM stock_balances sb
               WHERE sb.company_id = ?' . Context::stockExtraSql('sb') . '
               GROUP BY sb.location_id, sb.product_id
             ) agg
             JOIN products p ON p.id = agg.product_id
             JOIN locations l ON l.id = agg.location_id
             WHERE p.product_type = "stock" AND p.archived_at IS NULL
               AND (
                 agg.available_quantity <= 0
                 OR (p.reorder_qty > 0 AND agg.available_quantity <= p.reorder_qty)
                 OR (p.min_qty > 0 AND agg.available_quantity <= p.min_qty)
               )
             ORDER BY agg.available_quantity ASC, p.name ASC LIMIT 10',
            [$cid]
        );
        $valueByCategory = DB::fetchAll(
            'SELECT COALESCE(c.name, "Uncategorized") name, SUM(sb.quantity * sb.avg_cost) value
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE sb.company_id = ?' . Context::stockExtraSql('sb') . '
             GROUP BY c.id, c.name ORDER BY value DESC LIMIT 8',
            [$cid]
        );
        $topCustomers = DB::fetchAll(
            'SELECT c.id AS customer_id, c.name, COUNT(si.id) invoices, SUM(si.total_amount) total
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")' . $periodSi['sql'] . $siAnd . '
             GROUP BY si.customer_id, c.name ORDER BY total DESC LIMIT 8',
            array_merge([$cid], $periodSi['params'], $siScope['params'])
        );
        $recentInvoices = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.invoice_date, si.status, si.total_amount, si.paid_amount,
                    si.customer_id, c.name AS customer_name
             FROM sales_invoices si
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ?' . $siAnd . '
             ORDER BY si.id DESC LIMIT 8',
            array_merge([$cid], $siScope['params'])
        );
        $payScope = Context::scope('p.branch_id', null);
        $payAnd = $payScope['sql'] === '1=1' ? '' : ' AND ' . $payScope['sql'];
        PaymentService::ensurePurposeColumn();
        $purposeCol = PaymentService::purposeColumnReady() ? 'p.purpose' : 'NULL';
        $recentPayments = DB::fetchAll(
            'SELECT p.id, p.payment_no, p.payment_date, p.amount, p.status, p.party_type, p.direction,
                    p.customer_id, p.supplier_id, ' . $purposeCol . ' AS purpose,
                    COALESCE(c.name, s.name) AS party_name
             FROM payments p
             LEFT JOIN customers c ON c.id = p.customer_id
             LEFT JOIN suppliers s ON s.id = p.supplier_id
             WHERE p.company_id = ?' . $payAnd . '
             ORDER BY p.id DESC LIMIT 8',
            array_merge([$cid], $payScope['params'])
        );
        foreach ($recentPayments as $i => $pay) {
            $recentPayments[$i]['purpose_label'] = PaymentService::purposeLabel($pay['purpose'] ?? null);
        }
        $recentAudit = [];
        try {
            $recentAudit = AuditService::list([], 1, 8)['rows'] ?? [];
        } catch (Throwable $e) {
            $recentAudit = [];
        }
        $expiring = DB::fetchAll(
            'SELECT p.id AS product_id, p.name, p.sku, b.batch_no, b.expiry_date, COALESCE(sb.available_quantity, 0) qty, l.name AS location_name
             FROM batches b
             JOIN products p ON p.id = b.product_id
             LEFT JOIN stock_balances sb ON sb.batch_id = b.id
             LEFT JOIN locations l ON l.id = sb.location_id
             WHERE b.company_id = ? AND b.expiry_date IS NOT NULL
               AND b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 90 DAY)
               AND COALESCE(sb.available_quantity, 0) > 0' . Context::stockExtraSql('sb') . '
             ORDER BY b.expiry_date ASC LIMIT 8',
            [$cid]
        );
        // Patient-flow / demographics / status mix (clinic tables may not exist yet).
        $visitsByDay = $this->safeRows(
            'SELECT visit_date d, COUNT(*) total,
                    SUM(CASE WHEN status = "completed" THEN 1 ELSE 0 END) completed
             FROM visits
             WHERE company_id = ? AND visit_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
             GROUP BY visit_date ORDER BY visit_date',
            [$cid]
        );
        $appointmentsByDay = $this->safeRows(
            'SELECT appointment_date d, COUNT(*) total
             FROM appointments
             WHERE company_id = ? AND appointment_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
             GROUP BY appointment_date ORDER BY appointment_date',
            [$cid]
        );
        $genderMix = $this->safeRows(
            'SELECT COALESCE(gender, "unknown") label, COUNT(*) c
             FROM patients
             WHERE company_id = ? AND archived_at IS NULL
             GROUP BY COALESCE(gender, "unknown") ORDER BY c DESC',
            [$cid]
        );
        $ageMix = $this->safeRows(
            'SELECT CASE
                      WHEN date_of_birth IS NULL THEN "Unknown"
                      WHEN TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) < 18 THEN "0-17"
                      WHEN TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) < 35 THEN "18-34"
                      WHEN TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) < 50 THEN "35-49"
                      WHEN TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) < 65 THEN "50-64"
                      ELSE "65+"
                    END grp, COUNT(*) c
             FROM patients
             WHERE company_id = ? AND archived_at IS NULL
             GROUP BY grp ORDER BY grp',
            [$cid]
        );
        $invoiceStatus = $this->safeRows(
            'SELECT si.status, COUNT(*) c, COALESCE(SUM(si.total_amount),0) total
             FROM sales_invoices si
             WHERE si.company_id = ?' . $siAnd . '
             GROUP BY si.status ORDER BY c DESC',
            array_merge([$cid], $siScope['params'])
        );
        $recentCharges = $this->safeRows(
            'SELECT i.id, si.invoice_no, si.invoice_date, si.customer_id,
                    c.name AS customer_name, p.name AS item_name, i.quantity, i.line_total
             FROM sales_invoice_items i
             JOIN sales_invoices si ON si.id = i.sales_invoice_id
             JOIN products p ON p.id = i.product_id
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ?' . $siAnd . '
             ORDER BY i.id DESC LIMIT 8',
            array_merge([$cid], $siScope['params'])
        );
        $recentAppointments = $this->safeRows(
            'SELECT a.id, a.appointment_no, a.appointment_date, a.appointment_time, a.status,
                    a.patient_id, p.full_name AS patient_name, d.full_name AS doctor_name
             FROM appointments a
             JOIN patients p ON p.id = a.patient_id
             LEFT JOIN doctors d ON d.id = a.doctor_id
             WHERE a.company_id = ?
             ORDER BY a.appointment_date DESC, a.appointment_time DESC, a.id DESC LIMIT 8',
            [$cid]
        );
        return [
            'sales_by_day' => $salesByDay,
            'sales_by_month' => $salesByMonth,
            'purchases_by_month' => $purchasesByMonth,
            'profit_trend' => $salesByDay,
            'sales_by_branch' => $salesByBranch,
            'top_products' => $topProducts,
            'low_stock' => $lowStock,
            'stock_value_by_category' => $valueByCategory,
            'top_customers' => $topCustomers,
            'recent_invoices' => $recentInvoices,
            'recent_payments' => $recentPayments,
            'recent_audit' => $recentAudit,
            'expiring' => $expiring,
            'today_schedule' => $this->todaySchedule($cid),
            'visits_by_day' => $visitsByDay,
            'appointments_by_day' => $appointmentsByDay,
            'gender_mix' => $genderMix,
            'age_mix' => $ageMix,
            'invoice_status' => $invoiceStatus,
            'recent_charges' => $recentCharges,
            'recent_appointments' => $recentAppointments,
        ];
    }

    /** Today's appointment list for the clinic dashboard. */
    private function todaySchedule(int $cid): array
    {
        try {
            ClinicService::ensureSchema();
            return DB::fetchAll(
                'SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.patient_id,
                        p.full_name AS patient_name, p.mrn, d.full_name AS doctor_name
                 FROM appointments a
                 JOIN patients p ON p.id = a.patient_id
                 LEFT JOIN doctors d ON d.id = a.doctor_id
                 WHERE a.company_id = ? AND a.appointment_date = CURDATE()
                 ORDER BY a.appointment_time ASC, a.id ASC
                 LIMIT 15',
                [$cid]
            );
        } catch (Throwable $e) {
            return [];
        }
    }

    /** Healthcare KPIs — guarded when clinic tables are not installed yet. */
    private function clinicKpis(int $cid, string $from, string $to): array
    {
        $out = [
            'patients_total' => 0,
            'today_patients' => 0,
            'today_appointments' => 0,
            'waiting_patients' => 0,
            'completed_visits' => 0,
            'pending_prescriptions' => 0,
            'pending_lab_orders' => 0,
            'near_expiry' => 0,
            'expired_stock' => 0,
            'visits_today' => 0,
            'appointments_total' => 0,
            'appointments_pending' => 0,
            'appointments_completed' => 0,
            'doctors_total' => 0,
            'doctors_active_today' => 0,
            'staff_total' => 0,
            'lab_today' => 0,
        ];
        try {
            ClinicService::ensureSchema();
            $today = date('Y-m-d');
            $out['patients_total'] = (int) (DB::fetch(
                'SELECT COUNT(*) c FROM patients WHERE company_id = ? AND archived_at IS NULL',
                [$cid]
            )['c'] ?? 0);
            $out['today_patients'] = (int) (DB::fetch(
                'SELECT COUNT(*) c FROM patients WHERE company_id = ? AND DATE(registered_at) = ? AND archived_at IS NULL',
                [$cid, $today]
            )['c'] ?? 0);
            $out['today_appointments'] = (int) (DB::fetch(
                'SELECT COUNT(*) c FROM appointments WHERE company_id = ? AND appointment_date = ?',
                [$cid, $today]
            )['c'] ?? 0);
            $out['waiting_patients'] = (int) (DB::fetch(
                "SELECT COUNT(*) c FROM appointments WHERE company_id = ? AND status IN ('checked_in','waiting')",
                [$cid]
            )['c'] ?? 0);
            $out['completed_visits'] = (int) (DB::fetch(
                "SELECT COUNT(*) c FROM visits WHERE company_id = ? AND visit_date = ? AND status = 'completed'",
                [$cid, $today]
            )['c'] ?? 0);
            $out['pending_prescriptions'] = (int) (DB::fetch(
                "SELECT COUNT(*) c FROM prescriptions WHERE company_id = ? AND status IN ('pending','partially_dispensed')",
                [$cid]
            )['c'] ?? 0);
            $out['pending_lab_orders'] = (int) (DB::fetch(
                "SELECT COUNT(*) c FROM lab_orders WHERE company_id = ? AND status NOT IN ('completed','cancelled')",
                [$cid]
            )['c'] ?? 0);
            $out['near_expiry'] = (int) (DB::fetch(
                'SELECT COUNT(*) c FROM batches b
                 JOIN stock_balances sb ON sb.batch_id = b.id
                 WHERE b.company_id = ? AND sb.available_quantity > 0
                   AND b.expiry_date IS NOT NULL
                   AND b.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 90 DAY)' . Context::stockExtraSql('sb'),
                [$cid]
            )['c'] ?? 0);
            $out['expired_stock'] = (int) (DB::fetch(
                'SELECT COUNT(*) c FROM batches b
                 JOIN stock_balances sb ON sb.batch_id = b.id
                 WHERE b.company_id = ? AND sb.available_quantity > 0
                   AND b.expiry_date IS NOT NULL AND b.expiry_date < CURDATE()' . Context::stockExtraSql('sb'),
                [$cid]
            )['c'] ?? 0);
            // Hospital snapshot (dashboard parity): flow, staff and lab counters.
            $out['visits_today'] = $this->safeCount(
                'SELECT COUNT(*) c FROM visits WHERE company_id = ? AND visit_date = ?',
                [$cid, $today]
            );
            $out['appointments_total'] = $this->safeCount(
                'SELECT COUNT(*) c FROM appointments WHERE company_id = ?',
                [$cid]
            );
            $out['appointments_pending'] = $this->safeCount(
                "SELECT COUNT(*) c FROM appointments
                 WHERE company_id = ? AND status IN ('pending','scheduled','checked_in','waiting')",
                [$cid]
            );
            $out['appointments_completed'] = $this->safeCount(
                "SELECT COUNT(*) c FROM appointments
                 WHERE company_id = ? AND status = 'completed'
                   AND appointment_date >= DATE_SUB(?, INTERVAL 30 DAY)",
                [$cid, $today]
            );
            $out['doctors_total'] = $this->safeCount(
                "SELECT COUNT(*) c FROM doctors
                 WHERE company_id = ? AND archived_at IS NULL AND status = 'active'",
                [$cid]
            );
            $out['doctors_active_today'] = $this->safeCount(
                'SELECT COUNT(DISTINCT doctor_id) c FROM (
                   SELECT doctor_id FROM appointments
                   WHERE company_id = ? AND appointment_date = ? AND doctor_id IS NOT NULL
                   UNION
                   SELECT doctor_id FROM visits
                   WHERE company_id = ? AND visit_date = ? AND doctor_id IS NOT NULL
                 ) t',
                [$cid, $today, $cid, $today]
            );
            $out['staff_total'] = $this->safeCount(
                "SELECT COUNT(*) c FROM users
                 WHERE company_id = ? AND archived_at IS NULL AND status = 'active'",
                [$cid]
            );
            $out['lab_today'] = $this->safeCount(
                'SELECT COUNT(*) c FROM lab_orders WHERE company_id = ? AND DATE(created_at) = ?',
                [$cid, $today]
            );
        } catch (Throwable $e) {
            // Clinic tables not present yet — keep zeros.
        }
        return $out;
    }

    /** COUNT query that degrades to 0 when its table/column is not installed yet. */
    private function safeCount(string $sql, array $params = []): int
    {
        try {
            return (int) (DB::fetch($sql, $params)['c'] ?? 0);
        } catch (Throwable $e) {
            return 0;
        }
    }

    /** Rows query that degrades to an empty list when its table is not installed yet. */
    private function safeRows(string $sql, array $params = []): array
    {
        try {
            return DB::fetchAll($sql, $params);
        } catch (Throwable $e) {
            return [];
        }
    }

    /** Single-row query that degrades to an empty row when its table is missing. */
    private function safeRow(string $sql, array $params = []): array
    {
        try {
            return DB::fetch($sql, $params) ?: [];
        } catch (Throwable $e) {
            return [];
        }
    }
}
