<?php

class SalesController
{
    private SalesService $svc;

    public function __construct()
    {
        $this->svc = new SalesService();
    }

    public function list(Request $req, array $params): void
    {
        $kind = $params['kind'] ?? '';
        $table = [
            'quotations' => 'quotations',
            'orders' => 'sales_orders',
            'deliveries' => 'deliveries',
            'invoices' => 'sales_invoices',
            'returns' => 'sales_returns',
        ][$kind] ?? '';
        if (!$table) {
            throw new AppException('Unknown resource', 404);
        }
        $noCol = [
            'quotations' => 'quotation_no',
            'orders' => 'so_no',
            'deliveries' => 'delivery_no',
            'invoices' => 'invoice_no',
            'returns' => 'return_no',
        ][$kind];
        $dateCol = [
            'quotations' => 'quotation_date',
            'orders' => 'so_date',
            'deliveries' => 'delivery_date',
            'invoices' => 'invoice_date',
            'returns' => 'return_date',
        ][$kind];
        $cid = Context::companyId();
        $where = ['t.company_id = ?'];
        $bind = [$cid];

        $from = trim((string) $req->input('from', ''));
        $to = trim((string) $req->input('to', ''));
        if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
            $where[] = 't.' . $dateCol . ' >= ?';
            $bind[] = $from;
        }
        if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
            $where[] = 't.' . $dateCol . ' <= ?';
            $bind[] = $to;
        }

        $customerId = (int) $req->input('customer_id', 0);
        if ($customerId > 0 && in_array($kind, ['quotations', 'orders', 'invoices', 'returns'], true)) {
            $where[] = 't.customer_id = ?';
            $bind[] = $customerId;
        }

        $statusWhere = [];
        $statusBind = [];
        $statusIn = trim((string) $req->input('status_in', ''));
        if ($statusIn !== '') {
            $st = array_values(array_filter(array_map('trim', explode(',', $statusIn))));
            if ($st) {
                $statusWhere[] = 't.status IN (' . implode(',', array_fill(0, count($st), '?')) . ')';
                array_push($statusBind, ...$st);
            }
        } elseif ($req->input('status')) {
            $statusWhere[] = 't.status = ?';
            $statusBind[] = $req->input('status');
        }
        $invoiceRetJoin = '';
        $invoiceBalanceExpr = '(t.total_amount - t.paid_amount)';
        if ($kind === 'invoices') {
            // Older DBs may not have the refund columns yet; the service adds them.
            SalesService::touchReturnSchema();
            $invoiceRetJoin = ' LEFT JOIN (
                SELECT sales_invoice_id,
                       COALESCE(SUM(total_amount), 0) AS returned_total,
                       COALESCE(SUM(cash_refund_amount), 0) AS refunded_total
                FROM sales_returns WHERE status = "posted"
                GROUP BY sales_invoice_id
            ) sret ON sret.sales_invoice_id = t.id';
            $invoiceBalanceExpr = '(t.total_amount - t.paid_amount - COALESCE(sret.returned_total, 0))';
        }
        if ($kind === 'invoices' && !$statusIn && !$req->input('status')) {
            $payStatus = trim((string) $req->input('pay_status', ''));
            if ($payStatus === 'unpaid') {
                $statusWhere[] = 't.status NOT IN ("draft","void")';
                $statusWhere[] = $invoiceBalanceExpr . ' > 0.0001';
                $statusWhere[] = 'COALESCE(t.due_date, t.invoice_date) >= CURDATE()';
            } elseif ($payStatus === 'overdue') {
                $statusWhere[] = 't.status NOT IN ("draft","void")';
                $statusWhere[] = $invoiceBalanceExpr . ' > 0.0001';
                $statusWhere[] = 'COALESCE(t.due_date, t.invoice_date) < CURDATE()';
            } elseif ($payStatus === 'partial') {
                $statusWhere[] = 't.status NOT IN ("draft","void")';
                $statusWhere[] = 't.paid_amount > 0.0001';
                $statusWhere[] = $invoiceBalanceExpr . ' > 0.0001';
            } elseif ($payStatus === 'paid') {
                $statusWhere[] = 't.status NOT IN ("draft","void")';
                $statusWhere[] = $invoiceBalanceExpr . ' <= 0.0001';
            }
        }

        if ($req->input('search')) {
            $parts = ['t.' . $noCol . ' LIKE ?'];
            $bind[] = '%' . $req->input('search') . '%';
            if (in_array($kind, ['quotations', 'orders', 'invoices', 'returns'], true)) {
                $parts[] = 'c.name LIKE ?';
                $bind[] = '%' . $req->input('search') . '%';
            }
            $refCol = DocReference::column($table);
            if ($refCol !== null) {
                $parts[] = 't.`' . $refCol . '` LIKE ?';
                $bind[] = '%' . $req->input('search') . '%';
            }
            $where[] = '(' . implode(' OR ', $parts) . ')';
        }
        $locCol = $kind === 'quotations' ? null : 't.location_id';
        Context::apply($where, $bind, 't.branch_id', $locCol);
        $page = max(1, (int) $req->input('page', 1));
        $per = min(100, max(10, (int) $req->input('per_page', 25)));
        $hasCustomer = in_array($kind, ['quotations', 'orders', 'invoices', 'returns'], true);
        $join = $hasCustomer ? ' LEFT JOIN customers c ON c.id = t.customer_id' : '';
        if ($kind === 'invoices') {
            $join .= $invoiceRetJoin;
        }
        $select = $hasCustomer ? 't.*, c.name AS customer_name' : 't.*';
        if ($kind === 'invoices') {
            $select .= ', COALESCE(sret.returned_total, 0) AS returned_total, COALESCE(sret.refunded_total, 0) AS refunded_total';
        }
        $sortMap = [
            'id' => 't.id',
            $noCol => 't.' . $noCol,
            $dateCol => 't.' . $dateCol,
            'status' => 't.status',
            'total_amount' => 't.total_amount',
            'paid_amount' => $kind === 'invoices' ? 't.paid_amount' : 't.total_amount',
            'customer_name' => $hasCustomer ? 'c.name' : 't.id',
            'name' => $hasCustomer ? 'c.name' : 't.id',
            'notes' => 't.notes',
            'date' => 't.' . $dateCol,
            'no' => 't.' . $noCol,
            'reference' => DocReference::column($table) !== null ? 't.`' . DocReference::column($table) . '`' : 't.id',
        ];
        $sort = $sortMap[(string) $req->input('sort', 'id')] ?? 't.id';
        $dir = strtolower((string) $req->input('dir', 'desc')) === 'asc' ? 'ASC' : 'DESC';

        $baseWhere = implode(' AND ', $where);
        $listWhere = $baseWhere;
        $listBind = $bind;
        if ($statusWhere) {
            $listWhere .= ' AND ' . implode(' AND ', $statusWhere);
            $listBind = array_merge($bind, $statusBind);
        }

        $hasAmount = in_array($kind, ['quotations', 'orders', 'invoices', 'returns'], true);
        $sumSql = $hasAmount
            ? 'SELECT t.status, COUNT(*) AS cnt, COALESCE(SUM(t.total_amount),0) AS amount FROM `' . $table . '` t' . $join . ' WHERE ' . $baseWhere . ' GROUP BY t.status'
            : 'SELECT t.status, COUNT(*) AS cnt, 0 AS amount FROM `' . $table . '` t' . $join . ' WHERE ' . $baseWhere . ' GROUP BY t.status';
        $sumRows = DB::fetchAll($sumSql, $bind);
        $byStatus = [];
        $totalCount = 0;
        $totalAmount = 0.0;
        foreach ($sumRows as $sr) {
            $cnt = (int) ($sr['cnt'] ?? 0);
            $amt = (float) ($sr['amount'] ?? 0);
            $totalCount += $cnt;
            $totalAmount += $amt;
            $byStatus[] = [
                'status' => (string) ($sr['status'] ?? ''),
                'count' => $cnt,
                'amount' => $amt,
            ];
        }

        $paymentSummary = null;
        if ($kind === 'invoices') {
            $bal = $invoiceBalanceExpr;
            $payRow = DB::fetch(
                'SELECT COUNT(*) AS invoice_count,
                    COALESCE(SUM(t.total_amount),0) AS total_sales,
                    COALESCE(SUM(t.paid_amount),0) AS total_paid,
                    COALESCE(SUM(GREATEST(' . $bal . ', 0)),0) AS total_unpaid,
                    SUM(CASE WHEN t.status = "draft" THEN 1 ELSE 0 END) AS draft_count,
                    COALESCE(SUM(CASE WHEN t.status = "draft" THEN t.total_amount ELSE 0 END),0) AS draft_amount,
                    SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' <= 0.0001 THEN 1 ELSE 0 END) AS paid_count,
                    COALESCE(SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' <= 0.0001 THEN t.total_amount ELSE 0 END),0) AS paid_amount,
                    SUM(CASE WHEN t.status NOT IN ("draft","void") AND t.paid_amount > 0.0001 AND ' . $bal . ' > 0.0001 THEN 1 ELSE 0 END) AS partial_count,
                    COALESCE(SUM(CASE WHEN t.status NOT IN ("draft","void") AND t.paid_amount > 0.0001 AND ' . $bal . ' > 0.0001 THEN t.total_amount ELSE 0 END),0) AS partial_amount,
                    SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' > 0.0001
                        AND COALESCE(t.due_date, t.invoice_date) >= CURDATE() THEN 1 ELSE 0 END) AS unpaid_count,
                    COALESCE(SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' > 0.0001
                        AND COALESCE(t.due_date, t.invoice_date) >= CURDATE() THEN GREATEST(' . $bal . ', 0) ELSE 0 END),0) AS unpaid_amount,
                    SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' > 0.0001
                        AND COALESCE(t.due_date, t.invoice_date) < CURDATE() THEN 1 ELSE 0 END) AS overdue_count,
                    COALESCE(SUM(CASE WHEN t.status NOT IN ("draft","void") AND ' . $bal . ' > 0.0001
                        AND COALESCE(t.due_date, t.invoice_date) < CURDATE() THEN GREATEST(' . $bal . ', 0) ELSE 0 END),0) AS overdue_amount
                 FROM `' . $table . '` t' . $join . ' WHERE ' . $baseWhere,
                $bind
            ) ?: [];
            $paymentSummary = [
                'invoice_count' => (int) ($payRow['invoice_count'] ?? 0),
                'total_sales' => (float) ($payRow['total_sales'] ?? 0),
                'total_paid' => (float) ($payRow['total_paid'] ?? 0),
                'total_unpaid' => (float) ($payRow['total_unpaid'] ?? 0),
                'draft_count' => (int) ($payRow['draft_count'] ?? 0),
                'draft_amount' => (float) ($payRow['draft_amount'] ?? 0),
                'paid_count' => (int) ($payRow['paid_count'] ?? 0),
                'paid_amount' => (float) ($payRow['paid_amount'] ?? 0),
                'partial_count' => (int) ($payRow['partial_count'] ?? 0),
                'partial_amount' => (float) ($payRow['partial_amount'] ?? 0),
                'unpaid_count' => (int) ($payRow['unpaid_count'] ?? 0),
                'unpaid_amount' => (float) ($payRow['unpaid_amount'] ?? 0),
                'overdue_count' => (int) ($payRow['overdue_count'] ?? 0),
                'overdue_amount' => (float) ($payRow['overdue_amount'] ?? 0),
            ];
        }

        $listSummary = null;
        if ($kind === 'invoices') {
            $bal = $invoiceBalanceExpr;
            $listSumRow = DB::fetch(
                'SELECT COUNT(*) AS cnt,
                    COALESCE(SUM(t.total_amount), 0) AS total_amount,
                    COALESCE(SUM(t.paid_amount), 0) AS paid_amount,
                    COALESCE(SUM(t.paid_amount), 0) + COALESCE(SUM(COALESCE(sret.refunded_total, 0)), 0) AS paid_gross,
                    COALESCE(SUM(GREATEST(' . $bal . ', 0)), 0) AS balance_due
                 FROM `' . $table . '` t' . $join . ' WHERE ' . $listWhere,
                $listBind
            ) ?: [];
            $listSummary = [
                'count' => (int) ($listSumRow['cnt'] ?? 0),
                'total_amount' => (float) ($listSumRow['total_amount'] ?? 0),
                'paid_amount' => (float) ($listSumRow['paid_amount'] ?? 0),
                'paid_gross' => (float) ($listSumRow['paid_gross'] ?? 0),
                'balance_due' => (float) ($listSumRow['balance_due'] ?? 0),
            ];
        }

        $total = (int) DB::fetch('SELECT COUNT(*) AS cnt FROM `' . $table . '` t' . $join . ' WHERE ' . $listWhere, $listBind)['cnt'];
        $rows = DB::fetchAll(
            'SELECT ' . $select . ' FROM `' . $table . '` t' . $join . ' WHERE ' . $listWhere . ' ORDER BY ' . $sort . ' ' . $dir . ', t.id DESC LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $listBind
        );
        // Amounts an invoice row shows: gross cash received (paid_amount plus
        // anything refunded back through a posted return), the net after
        // returns, and what is still owed. paid_amount itself stays net.
        if ($kind === 'invoices' && $rows) {
            foreach ($rows as &$moneyRow) {
                $refunded = Money::round((float) ($moneyRow['refunded_total'] ?? 0));
                $returned = Money::round((float) ($moneyRow['returned_total'] ?? 0));
                $paidNet = Money::round((float) ($moneyRow['paid_amount'] ?? 0));
                $docTotal = (float) ($moneyRow['total_amount'] ?? 0);
                $net = max(0, $docTotal - $returned);
                $moneyRow['returned_total'] = $returned;
                $moneyRow['refunded_total'] = $refunded;
                $moneyRow['paid_gross'] = Money::round($paidNet + $refunded);
                $moneyRow['net_total'] = Money::round($net);
                $moneyRow['balance_due'] = Money::round(max(0, $net - $paidNet));
            }
            unset($moneyRow);
        }
        // Where each invoice came from (prescription / visit / POS / walk-in …).
        // Read-only classification from the existing relationships — see
        // helpers/SalesInvoiceSource.php. Other sales documents are untouched.
        if ($kind === 'invoices' && $rows) {
            $sources = SalesInvoiceSource::forInvoices($rows);
            foreach ($rows as &$row) {
                $src = $sources[(int) $row['id']] ?? null;
                if ($src === null) {
                    continue;
                }
                $row['source_code'] = $src['code'];
                $row['source_label'] = $src['label'];
                $row['source_ref'] = $src['ref'];
                $row['source_route'] = $src['route'];
                $row['source_detail'] = $src['detail'];
                $row['source_basis'] = $src['basis'];
                $row['source_patient'] = $src['patient_name'] ?? '';
                $row['source_mrn'] = $src['mrn'] ?? '';
                $row['source_doctor'] = $src['doctor_name'] ?? '';
                $row['source_visit_no'] = $src['visit_no'] ?? '';
                $row['source_is_legacy'] = !empty($src['is_legacy']);
            }
            unset($row);
        }
        Response::success([
            'rows' => $rows,
            'total' => $total,
            'page' => $page,
            'per_page' => $per,
            'list_summary' => $listSummary,
            'summary' => [
                'total_count' => $totalCount,
                'total_amount' => $totalAmount,
                'by_status' => $byStatus,
                'payment' => $paymentSummary,
            ],
        ]);
    }

    public function show(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $data = match ($params['kind'] ?? '') {
            'quotations' => $this->svc->getQuotation($id),
            'orders' => $this->svc->getOrder($id),
            'deliveries' => $this->svc->getDelivery($id),
            'invoices' => $this->svc->getInvoice($id),
            'returns' => $this->svc->getReturn($id),
            default => throw new AppException('Unknown resource', 404),
        };
        Response::success($data);
    }

    public function store(Request $req, array $params): void
    {
        $kind = $params['kind'] ?? '';
        $data = match ($kind) {
            'quotations' => $this->svc->createQuotation($req->body),
            'orders' => $this->svc->createOrder($req->body),
            'deliveries' => $this->svc->createDelivery($req->body),
            'invoices' => !empty($req->body['pay_now'])
                ? $this->svc->createInvoiceCheckout($req->body)
                : (!empty($req->body['post_credit'])
                    ? $this->svc->createInvoiceCreditSale($req->body)
                    : $this->svc->createInvoice($req->body)),
            'returns' => $this->svc->createReturn($req->body),
            default => throw new AppException('Unknown resource', 404),
        };
        $msg = $kind === 'quotations' ? 'Quotation created successfully' : 'Created';
        Response::success($data, $msg, 201);
    }

    public function action(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $act = $params['action'];
        $kind = $params['kind'] ?? '';
        $data = null;
        if ($kind === 'quotations' && $act === 'convert') {
            $data = $this->svc->convertQuotation($id, $req->body);
        } elseif ($kind === 'orders' && $act === 'reserve') {
            $data = $this->svc->confirmAndReserve($id);
        } elseif ($kind === 'orders' && $act === 'cancel') {
            $data = $this->svc->cancelOrder($id);
        } elseif ($kind === 'deliveries' && $act === 'post') {
            $data = $this->svc->postDelivery($id);
        } elseif ($kind === 'invoices' && $act === 'post') {
            $payRaw = $req->input('payment_amount');
            $paymentAmount = ($payRaw !== null && $payRaw !== '') ? (float) $payRaw : null;
            $data = $this->svc->postInvoice(
                $id,
                (bool) $req->input('cash'),
                false,
                (int) ($req->input('money_account_id') ?? 0),
                $paymentAmount
            );
        } elseif ($kind === 'invoices' && $act === 'void') {
            $data = $this->svc->voidInvoice($id);
        } elseif ($kind === 'invoices' && ($act === 'reverse-draft' || $act === 'reopen')) {
            $data = $this->svc->reverseInvoiceToDraft($id);
        } elseif ($kind === 'returns' && $act === 'post-preview') {
            $data = $this->svc->previewReturnPost($id);
        } elseif ($kind === 'returns' && $act === 'post') {
            $data = $this->svc->postReturn($id, is_array($req->body) ? $req->body : []);
        } elseif ($kind === 'returns' && $act === 'void') {
            $data = $this->svc->voidReturn($id);
        } elseif ($kind === 'returns' && ($act === 'reverse-draft' || $act === 'reopen')) {
            $data = $this->svc->reverseReturnToDraft($id);
        } elseif ($act === 'update') {
            $data = $this->svc->updateDoc($kind, $id, $req->body);
        } elseif ($act === 'delete') {
            $this->svc->deleteDraft($kind, $id);
            Response::success(['ok' => true], 'Removed');
            return;
        } else {
            throw new AppException('Unknown action', 404);
        }
        Response::success($data, 'Updated');
    }

    public function posPaymentMethods(): void
    {
        AuthorizationService::requirePermission('pos.use');
        PaymentService::ensureDefaultPaymentMethods(Context::companyId());
        $rows = DB::fetchAll(
            'SELECT id, name, code, method_type, is_active
             FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY name ASC',
            [Context::companyId()]
        );
        Response::success(['rows' => $rows, 'total' => count($rows)]);
    }

    public function pos(Request $req): void
    {
        Response::success($this->svc->posCheckout($req->body), 'Sale completed', 201);
    }

    public function printInvoice(Request $req, array $params): void
    {
        $inv = $this->svc->getInvoice((int) $params['id']);
        $company = DB::fetch('SELECT * FROM companies WHERE id = ?', [$inv['company_id']]);
        $customer = DB::fetch('SELECT * FROM customers WHERE id = ?', [$inv['customer_id']]);
        $viewToken = DocViewToken::salesInvoice((int) $inv['id'], (string) ($inv['invoice_no'] ?? ''));
        Response::success([
            'invoice' => $inv,
            'company' => $company,
            'customer' => $customer,
            'view_token' => $viewToken,
        ]);
    }

    /** Read-only invoice for QR scan (no login). */
    public function publicInvoice(Request $req, array $params): void
    {
        $id = (int) ($params['id'] ?? 0);
        $token = trim((string) $req->input('v', ''));
        if ($id <= 0 || $token === '') {
            throw new AppException('Invalid link', 404);
        }
        $inv = $this->svc->getInvoice($id);
        if (!DocViewToken::verifySalesInvoice($id, (string) ($inv['invoice_no'] ?? ''), $token)) {
            throw new AppException('Invalid or expired link', 403);
        }
        if (in_array((string) ($inv['status'] ?? ''), ['void'], true)) {
            throw new AppException('This invoice is no longer available', 410);
        }
        // A public (QR) view gets the source label only — never the patient,
        // MRN, doctor or prescription reference behind it.
        if (isset($inv['source']) && is_array($inv['source'])) {
            $inv['source'] = [
                'code' => $inv['source']['code'] ?? SalesInvoiceSource::UNKNOWN,
                'label' => $inv['source']['label'] ?? SalesInvoiceSource::label(SalesInvoiceSource::UNKNOWN),
            ];
        }
        $company = DB::fetch('SELECT * FROM companies WHERE id = ?', [$inv['company_id']]);
        $customer = DB::fetch('SELECT * FROM customers WHERE id = ?', [$inv['customer_id']]);
        Response::success([
            'invoice' => $inv,
            'company' => $company,
            'customer' => $customer,
            'public' => true,
        ]);
    }
}
