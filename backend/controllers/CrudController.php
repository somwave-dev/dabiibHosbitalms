<?php

class CrudController
{
    private function repo(string $entity): CrudRepository
    {
        $map = [
            'companies' => new CrudRepository('companies', ['code', 'name', 'legal_name', 'tax_number', 'email', 'phone', 'address', 'city', 'country', 'currency_id', 'is_active'], ['name', 'code'], null),
            'branches' => new CrudRepository('branches', ['code', 'name', 'email', 'phone', 'address', 'city', 'is_head_office', 'is_active'], ['name', 'code']),
            'locations' => new CrudRepository('locations', ['branch_id', 'code', 'name', 'location_type', 'address', 'is_default', 'is_active'], ['name', 'code']),
            'categories' => new CrudRepository('categories', ['parent_id', 'name', 'code', 'description', 'is_active'], ['name', 'code']),
            'brands' => new CrudRepository('brands', ['name', 'code', 'is_active'], ['name', 'code']),
            'sizes' => new CrudRepository('sizes', ['name', 'code', 'sort_order', 'is_active'], ['name', 'code']),
            'colors' => new CrudRepository('colors', ['name', 'code', 'hex_code', 'sort_order', 'is_active'], ['name', 'code']),
            'units' => new CrudRepository('units', ['name', 'code', 'is_base', 'is_active'], ['name', 'code']),
            'taxes' => new CrudRepository('taxes', ['name', 'code', 'rate', 'is_inclusive', 'is_active'], ['name', 'code']),
            'payment-methods' => new CrudRepository('payment_methods', ['name', 'code', 'method_type', 'is_active'], ['name', 'code']),
            'payment-terms' => new CrudRepository('payment_terms', ['name', 'code', 'days', 'is_active'], ['name', 'code']),
            'customers' => new CrudRepository('customers', ['code', 'name', 'email', 'phone', 'address', 'city', 'credit_limit', 'payment_term_id', 'opening_balance', 'status'], ['name', 'code', 'phone'], 'archived_at'),
            'suppliers' => new CrudRepository('suppliers', ['code', 'name', 'email', 'phone', 'address', 'city', 'credit_limit', 'payment_term_id', 'opening_balance', 'status'], ['name', 'code', 'phone'], 'archived_at'),
            'departments' => new CrudRepository('departments', ['name', 'code', 'is_active'], ['name', 'code']),
            'positions' => new CrudRepository('positions', ['department_id', 'name', 'code', 'is_active'], ['name', 'code']),
            // Specializations are a plain lookup: one list for every member of
            // staff, whether they practise medicine or anything else.
            'specializations' => new CrudRepository('specializations', ['code', 'name', 'description', 'is_active'], ['name', 'code']),
            'employees' => new CrudRepository('employees', ['branch_id', 'department_id', 'position_id', 'specialization_id', 'employee_no', 'first_name', 'last_name', 'email', 'phone', 'hire_date', 'status'], ['first_name', 'last_name', 'employee_no'], 'archived_at'),
            'accounts' => new CrudRepository('accounts', ['parent_id', 'code', 'name', 'account_type', 'account_subtype', 'is_active'], ['name', 'code']),
        ];
        if ($entity === 'companies') {
            $map['companies']->companyScoped = false;
        }
        if (!isset($map[$entity])) {
            throw new AppException('Unknown resource', 404);
        }
        return $map[$entity];
    }

    private function entity(Request $req, array $params): string
    {
        if (!empty($params['entity'])) {
            return $params['entity'];
        }
        if (preg_match('#/api/v1/([^/]+)#', $req->path, $m)) {
            return $m[1];
        }
        throw new AppException('Unknown resource', 404);
    }

    /**
     * The staff register owns its own lookup (specializations). It is created and
     * migrated on first use, so an existing install needs no manual SQL.
     */
    private function ensureEntitySchema(string $entity): void
    {
        if (in_array($entity, ['employees', 'specializations'], true)) {
            SpecializationService::ensureSchema();
        }
    }

    public function index(Request $req, array $params): void
    {
        $entity = $this->entity($req, $params);
        $this->ensureEntitySchema($entity);
        if ($entity === 'accounts') {
            AccountingService::ensureCoreGlAccounts();
            AccountingService::ensureMoneyGlAccounts();
        }
        if ($entity === 'customers') {
            UniqueCheck::ensureCustomersFromSuppliers();
        }
        Response::success($this->repo($entity)->list($req->query));
    }

    public function lookup(Request $req, array $params): void
    {
        $allowed = [
            'payment-terms', 'payment-methods', 'categories', 'brands', 'units', 'sizes', 'colors',
            'taxes', 'customers', 'suppliers', 'departments', 'positions', 'specializations', 'locations', 'accounts',
        ];
        $entity = (string) ($params['entity'] ?? '');
        if (!in_array($entity, $allowed, true)) {
            throw new AppException('Unknown lookup', 404);
        }
        $this->ensureEntitySchema($entity);
        $q = $req->query;
        $q['lookup'] = 1;
        if ($entity === 'accounts') {
            AccountingService::ensureCoreGlAccounts();
            AccountingService::ensureMoneyGlAccounts();
        }
        if ($entity === 'customers') {
            UniqueCheck::ensureCustomersFromSuppliers();
        }
        Response::success($this->repo($entity)->list($q));
    }

    public function show(Request $req, array $params): void
    {
        $entity = $this->entity($req, $params);
        $this->ensureEntitySchema($entity);
        $row = $this->repo($entity)->find((int) $params['id']);
        if ($entity === 'customers') {
            (new PaymentService())->refreshCustomerBalance((int) $row['id']);
            $row = $this->repo($entity)->find((int) $row['id']);
            $where = ['customer_id = ?'];
            $bind = [$row['id']];
            $this->applyPartyBranch($where, $bind);
            $sqlWhere = implode(' AND ', $where);
            $row['invoices'] = DB::fetchAll(
                'SELECT id, invoice_no, invoice_date, due_date, status, total_amount, paid_amount, branch_id
                 FROM sales_invoices WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 80',
                $bind
            );
            $row['orders'] = DB::fetchAll(
                'SELECT id, so_no, so_date, status, total_amount FROM sales_orders WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 40',
                $bind
            );
            $row['returns'] = DB::fetchAll(
                'SELECT id, return_no, return_date, status, total_amount FROM sales_returns WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 40',
                $bind
            );
            $row['payments'] = DB::fetchAll(
                'SELECT p.id, p.payment_no, p.payment_date, p.amount, p.status, p.direction, pm.name AS method_name
                 FROM payments p LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
                 WHERE p.customer_id = ? ORDER BY p.id DESC LIMIT 80',
                [$row['id']]
            );
            if (!empty($row['payment_term_id'])) {
                $term = DB::fetch('SELECT name, days FROM payment_terms WHERE id = ?', [(int) $row['payment_term_id']]);
                $row['payment_term_name'] = $term['name'] ?? '';
                $row['payment_term_days'] = $term['days'] ?? null;
            }
            $invSum = DB::fetch(
                'SELECT COALESCE(SUM(CASE WHEN status IN ("posted","paid","partial") THEN total_amount ELSE 0 END),0) billed,
                        COALESCE(SUM(CASE WHEN status IN ("posted","paid","partial") THEN paid_amount ELSE 0 END),0) paid,
                        COALESCE(SUM(CASE WHEN status IN ("posted","partial") THEN total_amount - paid_amount ELSE 0 END),0) open_amt
                 FROM sales_invoices WHERE ' . $sqlWhere,
                $bind
            );
            $retSum = DB::fetch(
                'SELECT COALESCE(SUM(total_amount),0) returned
                 FROM sales_returns WHERE ' . $sqlWhere . ' AND status IN ("posted","approved")',
                $bind
            );
            $row['billed_total'] = $invSum['billed'] ?? 0;
            $row['paid_total'] = $invSum['paid'] ?? 0;
            $row['open_total'] = $invSum['open_amt'] ?? 0;
            $row['returned_total'] = $retSum['returned'] ?? 0;
            $ledger = [];
            $opening = (float) ($row['opening_balance'] ?? 0);
            if ($opening != 0.0) {
                $ledger[] = [
                    'date' => $row['created_at'] ?? null,
                    'type' => 'Opening',
                    'ref' => $row['code'] ?: 'Opening',
                    'href' => '',
                    'debit' => $opening > 0 ? $opening : 0,
                    'credit' => $opening < 0 ? abs($opening) : 0,
                ];
            }
            foreach ($row['invoices'] as $inv) {
                $ledger[] = [
                    'date' => $inv['invoice_date'],
                    'type' => 'Invoice',
                    'ref' => $inv['invoice_no'],
                    'href' => '#/sales/invoices/' . $inv['id'],
                    'debit' => (float) $inv['total_amount'],
                    'credit' => 0,
                    'status' => $inv['status'],
                ];
            }
            foreach ($row['payments'] as $pay) {
                if (($pay['status'] ?? '') === 'void') {
                    continue;
                }
                $ledger[] = [
                    'date' => $pay['payment_date'],
                    'type' => 'Payment',
                    'ref' => $pay['payment_no'],
                    'href' => '#/accounting/payments',
                    'debit' => 0,
                    'credit' => (float) $pay['amount'],
                    'status' => $pay['status'],
                ];
            }
            foreach ($row['returns'] as $ret) {
                $ledger[] = [
                    'date' => $ret['return_date'],
                    'type' => 'Return',
                    'ref' => $ret['return_no'],
                    'href' => '#/sales/returns/' . $ret['id'],
                    'debit' => 0,
                    'credit' => (float) $ret['total_amount'],
                    'status' => $ret['status'],
                ];
            }
            usort($ledger, static function ($a, $b) {
                return strcmp((string) ($b['date'] ?? ''), (string) ($a['date'] ?? ''));
            });
            $row['ledger'] = array_slice($ledger, 0, 80);
        }
        if ($entity === 'suppliers') {
            (new PaymentService())->refreshSupplierBalance((int) $row['id']);
            $row = $this->repo($entity)->find((int) $params['id']);
            $where = ['supplier_id = ?'];
            $bind = [$row['id']];
            $this->applyPartyBranch($where, $bind);
            $sqlWhere = implode(' AND ', $where);
            $row['invoices'] = DB::fetchAll(
                'SELECT id, invoice_no, invoice_date, due_date, status, total_amount, paid_amount, branch_id
                 FROM purchase_invoices WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 80',
                $bind
            );
            $row['orders'] = DB::fetchAll(
                'SELECT id, po_no, po_date, status, total_amount FROM purchase_orders WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 40',
                $bind
            );
            $row['receipts'] = DB::fetchAll(
                'SELECT id, grn_no, grn_date, status FROM goods_receipts WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 40',
                $bind
            );
            $row['returns'] = DB::fetchAll(
                'SELECT id, return_no, return_date, status, total_amount FROM purchase_returns WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT 40',
                $bind
            );
            $row['payments'] = DB::fetchAll(
                'SELECT p.id, p.payment_no, p.payment_date, p.amount, p.status, p.direction, pm.name AS method_name
                 FROM payments p LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
                 WHERE p.supplier_id = ? ORDER BY p.id DESC LIMIT 80',
                [$row['id']]
            );
            $row['products'] = DB::fetchAll(
                'SELECT p.id, p.sku, p.name, MAX(x.last_cost) AS last_cost, MAX(x.is_preferred) AS is_preferred
                 FROM (
                    SELECT ps.product_id, ps.last_cost, ps.is_preferred
                    FROM product_suppliers ps
                    WHERE ps.supplier_id = ?
                    UNION ALL
                    SELECT pii.product_id, pii.unit_cost, 0
                    FROM purchase_invoice_items pii
                    JOIN purchase_invoices pi ON pi.id = pii.purchase_invoice_id
                    WHERE pi.supplier_id = ?
                 ) x
                 JOIN products p ON p.id = x.product_id
                 GROUP BY p.id, p.sku, p.name
                 ORDER BY p.name
                 LIMIT 80',
                [$row['id'], $row['id']]
            );
            if (!empty($row['payment_term_id'])) {
                $term = DB::fetch('SELECT name, days FROM payment_terms WHERE id = ?', [(int) $row['payment_term_id']]);
                $row['payment_term_name'] = $term['name'] ?? '';
                $row['payment_term_days'] = $term['days'] ?? null;
            }
            $invSum = DB::fetch(
                'SELECT COALESCE(SUM(CASE WHEN status IN ("posted","paid","partial") THEN total_amount ELSE 0 END),0) billed,
                        COALESCE(SUM(CASE WHEN status IN ("posted","paid","partial") THEN paid_amount ELSE 0 END),0) paid,
                        COALESCE(SUM(CASE WHEN status IN ("posted","partial") THEN total_amount - paid_amount ELSE 0 END),0) open_amt
                 FROM purchase_invoices WHERE ' . $sqlWhere,
                $bind
            );
            $retSum = DB::fetch(
                'SELECT COALESCE(SUM(total_amount),0) returned
                 FROM purchase_returns WHERE ' . $sqlWhere . ' AND status IN ("posted","approved")',
                $bind
            );
            $refundTotal = OtherReceiptService::supplierRefundTotal((int) $row['id'], (int) $row['company_id']);
            $row['billed_total'] = $invSum['billed'] ?? 0;
            $row['paid_total'] = $invSum['paid'] ?? 0;
            $returned = (float) ($retSum['returned'] ?? 0);
            $row['refund_total'] = Money::round($refundTotal);
            // Open AP = unpaid bills − returns − cash refunds received from supplier
            $row['open_total'] = Money::round((float) ($invSum['open_amt'] ?? 0) - $returned - $refundTotal);
            $row['returned_total'] = $returned;
            $ledger = [];
            $opening = (float) ($row['opening_balance'] ?? 0);
            if ($opening != 0.0) {
                $ledger[] = [
                    'date' => $row['created_at'] ?? null,
                    'type' => 'Opening',
                    'ref' => $row['code'] ?: 'Opening',
                    'href' => '',
                    'debit' => $opening > 0 ? $opening : 0,
                    'credit' => $opening < 0 ? abs($opening) : 0,
                ];
            }
            foreach ($row['invoices'] as $inv) {
                // Only posted bills hit AP — draft/void do not belong on the statement
                if (!in_array($inv['status'] ?? '', ['posted', 'paid', 'partial'], true)) {
                    continue;
                }
                $ledger[] = [
                    'date' => $inv['invoice_date'],
                    'type' => 'Bill',
                    'ref' => $inv['invoice_no'],
                    'href' => '#/purchases/invoices/' . $inv['id'],
                    'debit' => (float) $inv['total_amount'],
                    'credit' => 0,
                    'status' => $inv['status'],
                ];
            }
            foreach ($row['payments'] as $pay) {
                if (($pay['status'] ?? '') === 'void') {
                    continue;
                }
                $ledger[] = [
                    'date' => $pay['payment_date'],
                    'type' => 'Payment',
                    'ref' => $pay['payment_no'],
                    'href' => '#/accounting/payments',
                    'debit' => 0,
                    'credit' => (float) $pay['amount'],
                    'status' => $pay['status'],
                ];
            }
            foreach ($row['returns'] as $ret) {
                if (($ret['status'] ?? '') === 'void') {
                    continue; // voided return must not look like active AP credit
                }
                $ledger[] = [
                    'date' => $ret['return_date'],
                    'type' => 'Return',
                    'ref' => $ret['return_no'],
                    'href' => '#/purchases/returns/' . $ret['id'],
                    'debit' => 0,
                    'credit' => (float) $ret['total_amount'],
                    'status' => $ret['status'],
                ];
            }
            if (DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
                $refRows = DB::fetchAll(
                    'SELECT id, receipt_no, receipt_date, amount, status
                     FROM other_receipts
                     WHERE company_id = ? AND supplier_id = ? AND receipt_type = "supplier_refund"
                       AND status = "posted"
                     ORDER BY receipt_date DESC, id DESC LIMIT 40',
                    [(int) $row['company_id'], (int) $row['id']]
                );
                foreach ($refRows as $orr) {
                    $ledger[] = [
                        'date' => $orr['receipt_date'],
                        'type' => 'Refund',
                        'ref' => $orr['receipt_no'],
                        'href' => '#/accounting/other_receipts?highlight=' . (int) $orr['id'],
                        'debit' => 0,
                        'credit' => (float) $orr['amount'],
                        'status' => $orr['status'],
                    ];
                }
            }
            usort($ledger, static function ($a, $b) {
                return strcmp((string) ($b['date'] ?? ''), (string) ($a['date'] ?? ''));
            });
            $row['ledger'] = array_slice($ledger, 0, 80);
        }
        Response::success($row);
    }

    private function applyPartyBranch(array &$where, array &$bind, string $col = 'branch_id'): void
    {
        $auth = AuthorizationService::branchFilterSql($col);
        if ($auth['sql'] !== '1=1') {
            $where[] = $auth['sql'];
            $bind = array_merge($bind, $auth['params']);
        }
    }

    public function store(Request $req, array $params): void
    {
        $entity = $this->entity($req, $params);
        $this->ensureEntitySchema($entity);
        if ($entity === 'accounts') {
            AccountingService::ensureMoneyGlAccounts();
        }
        $row = $this->repo($entity)->create($req->body);
        if ($entity === 'customers') {
            (new PatientService())->ensurePatientForCustomer((int) $row['id']);
        }
        Response::success($row, 'Created', 201);
    }

    public function update(Request $req, array $params): void
    {
        $entity = $this->entity($req, $params);
        $this->ensureEntitySchema($entity);
        Response::success($this->repo($entity)->update((int) $params['id'], $req->body), 'Updated');
    }

    public function destroy(Request $req, array $params): void
    {
        $entity = $this->entity($req, $params);
        $this->ensureEntitySchema($entity);
        $this->repo($entity)->delete((int) $params['id']);
        Response::success(null, 'Deleted');
    }

    public function unitConversionsIndex(Request $req): void
    {
        $rows = DB::fetchAll(
            'SELECT uc.*, uf.name from_name, ut.name to_name
             FROM unit_conversions uc
             JOIN units uf ON uf.id = uc.from_unit_id
             JOIN units ut ON ut.id = uc.to_unit_id
             WHERE uc.company_id = ? ORDER BY uc.id DESC',
            [Context::companyId()]
        );
        Response::success(['rows' => $rows, 'total' => count($rows)]);
    }

    public function unitConversionsStore(Request $req): void
    {
        $id = DB::insert('unit_conversions', [
            'company_id' => Context::companyId(),
            'from_unit_id' => (int) $req->input('from_unit_id'),
            'to_unit_id' => (int) $req->input('to_unit_id'),
            'factor' => Money::round($req->input('factor')),
        ]);
        AuditService::log('CREATE', 'unit_conversion', $id);
        Response::success(DB::fetch('SELECT * FROM unit_conversions WHERE id = ?', [$id]), 'Created', 201);
    }

    public function unitConversionsDestroy(Request $req, array $params): void
    {
        DB::execute('DELETE FROM unit_conversions WHERE id = ? AND company_id = ?', [(int) $params['id'], Context::companyId()]);
        Response::success(null, 'Deleted');
    }
}
