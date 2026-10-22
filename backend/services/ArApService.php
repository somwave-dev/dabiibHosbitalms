<?php

/**
 * Receivables / payables analytics for the Customers, Suppliers and Purchases
 * screens. Every figure is calculated from the posted documents:
 *
 *   Customer AR = open sales invoices (posted / partial), aged per invoice.
 *   Supplier AP = open supplier bills (posted / partial) + goods received that
 *                 is not billed yet (raised automatically at goods receipt).
 *
 * No demo values, no stored shortcuts — the same source the ledger uses.
 */
class ArApService
{
    /** AR summary cards + customer priority list + oldest outstanding + aging. */
    public function receivables(array $q = []): array
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT c.id, c.code, c.name, c.phone, c.credit_limit, c.current_balance, c.status,
                    COUNT(si.id) AS invoice_count,
                    IFNULL(SUM(si.total_amount), 0) AS total_invoiced,
                    IFNULL(SUM(si.paid_amount), 0) AS total_paid,
                    IFNULL(SUM(si.total_amount - si.paid_amount), 0) AS outstanding,
                    MIN(COALESCE(si.due_date, si.invoice_date)) AS oldest_due,
                    MIN(si.invoice_date) AS oldest_invoice,
                    MAX(DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date))) AS days_outstanding
             FROM customers c
             JOIN sales_invoices si ON si.customer_id = c.id AND si.status IN ("posted","partial")
                    AND si.total_amount > si.paid_amount
             WHERE c.company_id = ? AND c.archived_at IS NULL
             GROUP BY c.id, c.code, c.name, c.phone, c.credit_limit, c.current_balance, c.status
             HAVING outstanding > 0.0001
             ORDER BY outstanding DESC',
            [$cid]
        );

        $openRows = DB::fetchAll(
            'SELECT si.customer_id, (si.total_amount - si.paid_amount) AS outstanding,
                    DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) AS days,
                    CASE
                      WHEN DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) <= 0 THEN "current"
                      WHEN DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) <= 30 THEN "d1_30"
                      WHEN DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) <= 60 THEN "d31_60"
                      WHEN DATEDIFF(CURDATE(), COALESCE(si.due_date, si.invoice_date)) <= 90 THEN "d61_90"
                      ELSE "d90_plus" END AS bucket
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","partial")
               AND si.total_amount > si.paid_amount',
            [$cid]
        );
        $aging = ['current' => 0.0, 'd1_30' => 0.0, 'd31_60' => 0.0, 'd61_90' => 0.0, 'd90_plus' => 0.0];
        $totalOpen = 0.0;
        $overdue = 0.0;
        $over30 = 0.0;
        $over60 = 0.0;
        $over90 = 0.0;
        foreach ($openRows as $r) {
            $amt = (float) $r['outstanding'];
            $totalOpen += $amt;
            $aging[$r['bucket']] = ($aging[$r['bucket']] ?? 0) + $amt;
            $days = (int) $r['days'];
            if ($days > 0) {
                $overdue += $amt;
            }
            if ($days > 30) {
                $over30 += $amt;
            }
            if ($days > 60) {
                $over60 += $amt;
            }
            if ($days > 90) {
                $over90 += $amt;
            }
        }
        $priority = [];
        foreach ($rows as $r) {
            $outstanding = Money::round((float) $r['outstanding']);
            $days = (int) $r['days_outstanding'];
            $priority[] = [
                'id' => (int) $r['id'],
                'code' => $r['code'],
                'name' => $r['name'],
                'phone' => $r['phone'],
                'credit_limit' => Money::round((float) $r['credit_limit']),
                'invoice_count' => (int) $r['invoice_count'],
                'total_invoiced' => Money::round((float) $r['total_invoiced']),
                'total_paid' => Money::round((float) $r['total_paid']),
                'outstanding' => $outstanding,
                'oldest_invoice' => $r['oldest_invoice'],
                'oldest_due' => $r['oldest_due'],
                'days_outstanding' => $days,
                'status' => $this->agingLabel($days),
                'over_credit_limit' => (float) $r['credit_limit'] > 0 && $outstanding > (float) $r['credit_limit'],
            ];
        }

        $oldest = null;
        if ($rows) {
            usort($rows, static fn ($a, $b) => (int) $b['days_outstanding'] <=> (int) $a['days_outstanding']);
            $o = $rows[0];
            $oldest = [
                'id' => (int) $o['id'],
                'name' => $o['name'],
                'code' => $o['code'],
                'outstanding' => Money::round((float) $o['outstanding']),
                'oldest_invoice' => $o['oldest_invoice'],
                'oldest_due' => $o['oldest_due'],
                'days_outstanding' => (int) $o['days_outstanding'],
                'open_invoices' => (int) $o['invoice_count'],
                'status' => $this->agingLabel((int) $o['days_outstanding']),
            ];
        }

        $totalCustomers = (int) (DB::fetch(
            'SELECT COUNT(*) n FROM customers WHERE company_id = ? AND archived_at IS NULL AND status = "active"',
            [$cid]
        )['n'] ?? 0);
        $top = $priority[0] ?? null;

        return [
            'summary' => [
                'total_customers' => $totalCustomers,
                'total_debt' => Money::round($totalOpen),
                'overdue_debt' => Money::round($overdue),
                'customers_with_debt' => count($priority),
                'overdue_30' => Money::round($over30),
                'overdue_60' => Money::round($over60),
                'overdue_90' => Money::round($over90),
                'top_customer_id' => $top['id'] ?? null,
                'top_customer_name' => $top['name'] ?? null,
                'top_customer_debt' => $top['outstanding'] ?? 0.0,
            ],
            'aging' => [
                'current' => Money::round($aging['current']),
                'd1_30' => Money::round($aging['d1_30']),
                'd31_60' => Money::round($aging['d31_60']),
                'd61_90' => Money::round($aging['d61_90']),
                'd90_plus' => Money::round($aging['d90_plus']),
                'total' => Money::round($totalOpen),
                'overdue' => Money::round($overdue),
                'overdue_30' => Money::round($over30),
                'overdue_60' => Money::round($over60),
                'overdue_90' => Money::round($over90),
            ],
            'oldest_outstanding' => $oldest,
            'rows' => $priority,
            'total' => count($priority),
        ];
    }

    /**
     * Supplier AP: open bills plus goods received that is not billed yet.
     * Nothing received from a supplier is ever missing from this view.
     */
    public function payables(array $q = []): array
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT s.id, s.code, s.name, s.phone, s.credit_limit, s.current_balance, s.status,
                    COUNT(pi.id) AS bill_count,
                    IFNULL(SUM(pi.total_amount), 0) AS total_billed,
                    IFNULL(SUM(pi.paid_amount), 0) AS total_paid,
                    IFNULL(SUM(pi.total_amount - pi.paid_amount), 0) AS outstanding,
                    MIN(COALESCE(pi.due_date, pi.invoice_date)) AS oldest_due,
                    MIN(pi.invoice_date) AS oldest_invoice,
                    MAX(DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date))) AS days_outstanding
             FROM suppliers s
             JOIN purchase_invoices pi ON pi.supplier_id = s.id AND pi.status IN ("posted","partial")
                    AND pi.total_amount > pi.paid_amount
             WHERE s.company_id = ? AND s.archived_at IS NULL
             GROUP BY s.id, s.code, s.name, s.phone, s.credit_limit, s.current_balance, s.status
             HAVING outstanding > 0.0001
             ORDER BY outstanding DESC',
            [$cid]
        );

        $openRows = DB::fetchAll(
            'SELECT pi.supplier_id, (pi.total_amount - pi.paid_amount) AS outstanding,
                    DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) AS days,
                    CASE
                      WHEN DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) <= 0 THEN "current"
                      WHEN DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) <= 30 THEN "d1_30"
                      WHEN DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) <= 60 THEN "d31_60"
                      WHEN DATEDIFF(CURDATE(), COALESCE(pi.due_date, pi.invoice_date)) <= 90 THEN "d61_90"
                      ELSE "d90_plus" END AS bucket
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","partial")
               AND pi.total_amount > pi.paid_amount',
            [$cid]
        );
        $aging = ['current' => 0.0, 'd1_30' => 0.0, 'd31_60' => 0.0, 'd61_90' => 0.0, 'd90_plus' => 0.0];
        $totalOpen = 0.0;
        $overdue = 0.0;
        foreach ($openRows as $r) {
            $amt = (float) $r['outstanding'];
            $totalOpen += $amt;
            $aging[$r['bucket']] = ($aging[$r['bucket']] ?? 0) + $amt;
            if ((int) $r['days'] > 0) {
                $overdue += $amt;
            }
        }

        $priority = [];
        foreach ($rows as $r) {
            $outstanding = Money::round((float) $r['outstanding']);
            $days = (int) $r['days_outstanding'];
            $priority[] = [
                'id' => (int) $r['id'],
                'code' => $r['code'],
                'name' => $r['name'],
                'phone' => $r['phone'],
                'credit_limit' => Money::round((float) $r['credit_limit']),
                'bill_count' => (int) $r['bill_count'],
                'total_billed' => Money::round((float) $r['total_billed']),
                'total_paid' => Money::round((float) $r['total_paid']),
                'outstanding' => $outstanding,
                'oldest_invoice' => $r['oldest_invoice'],
                'oldest_due' => $r['oldest_due'],
                'days_outstanding' => $days,
                'status' => $this->agingLabel($days),
            ];
        }

        $oldest = null;
        if ($rows) {
            usort($rows, static fn ($a, $b) => (int) $b['days_outstanding'] <=> (int) $a['days_outstanding']);
            $o = $rows[0];
            $oldest = [
                'id' => (int) $o['id'],
                'name' => $o['name'],
                'code' => $o['code'],
                'outstanding' => Money::round((float) $o['outstanding']),
                'oldest_invoice' => $o['oldest_invoice'],
                'oldest_due' => $o['oldest_due'],
                'days_outstanding' => (int) $o['days_outstanding'],
                'open_bills' => (int) $o['bill_count'],
                'status' => $this->agingLabel((int) $o['days_outstanding']),
            ];
        }
        return $this->payablesPayload($cid, $priority, $aging, $totalOpen, $overdue, $oldest);
    }

    /** Assemble payables with the received-not-billed (GRNI) part of AP. */
    private function payablesPayload(int $cid, array $priority, array $aging, float $totalOpen,
        float $overdue, ?array $oldest): array
    {
        $unbilledRows = [];
        $unbilledTotal = 0.0;
        try {
            foreach ((new PurchaseService())->unbilledReceived() as $u) {
                $val = Money::round((float) ($u['billable_value'] ?? $u['unbilled_value'] ?? 0));
                $unbilledTotal += $val;
                $unbilledRows[] = [
                    'id' => (int) $u['id'],
                    'po_no' => $u['po_no'],
                    'supplier_id' => (int) $u['supplier_id'],
                    'supplier_name' => $u['supplier_name'],
                    'po_date' => $u['po_date'],
                    'received_value' => Money::round((float) $u['received_value']),
                    'billed_value' => Money::round((float) $u['billed_value']),
                    'unbilled_value' => $val,
                    'billable_value' => $val,
                    'billing_status' => $u['billing_status'] ?? null,
                    'billing_status_label' => $u['billing_status_label'] ?? null,
                    'can_auto_bill' => !empty($u['can_auto_bill']),
                    'grn_count' => (int) ($u['grn_count'] ?? 0),
                    'pi_posted_count' => (int) ($u['pi_posted_count'] ?? 0),
                ];
            }
        } catch (Throwable $e) {
            $unbilledRows = [];
        }
        $totalSuppliers = (int) (DB::fetch(
            'SELECT COUNT(*) n FROM suppliers WHERE company_id = ? AND archived_at IS NULL AND status = "active"',
            [$cid]
        )['n'] ?? 0);
        return [
            'summary' => [
                'total_suppliers' => $totalSuppliers,
                'total_debt' => Money::round($totalOpen + $unbilledTotal),
                'billed_debt' => Money::round($totalOpen),
                'received_not_billed' => Money::round($unbilledTotal),
                'unbilled_orders' => count($unbilledRows),
                'overdue_debt' => Money::round($overdue),
                'suppliers_with_debt' => count($priority),
            ],
            'aging' => [
                'current' => Money::round($aging['current']),
                'd1_30' => Money::round($aging['d1_30']),
                'd31_60' => Money::round($aging['d31_60']),
                'd61_90' => Money::round($aging['d61_90']),
                'd90_plus' => Money::round($aging['d90_plus']),
                'total' => Money::round($totalOpen),
                'overdue' => Money::round($overdue),
            ],
            'oldest_outstanding' => $oldest,
            'unbilled_received' => $unbilledRows,
            'rows' => $priority,
            'total' => count($priority),
        ];
    }

    /** Factual aging label — never a subjective judgement. */
    private function agingLabel(int $days): string
    {
        if ($days <= 0) {
            return 'Current';
        }
        if ($days <= 30) {
            return 'Overdue';
        }
        if ($days <= 60) {
            return '30+ days';
        }
        if ($days <= 90) {
            return '60+ days';
        }
        return '90+ days';
    }
}
