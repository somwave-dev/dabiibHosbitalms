<?php

class PurchaseController
{
    private PurchaseService $svc;

    public function __construct()
    {
        $this->svc = new PurchaseService();
    }

    public function list(Request $req, array $params): void
    {
        $kind = $params['kind'] ?? '';
        $table = $this->table($kind);
        if ($table === '') {
            throw new AppException('Unknown resource', 404);
        }
        $q = $req->query;
        $cid = Context::companyId();
        $where = ['t.company_id = ?'];
        $bind = [$cid];
        $hasSupplier = in_array($table, ['purchase_orders', 'goods_receipts', 'purchase_invoices', 'purchase_returns'], true);
        $dateCol = [
            'requests' => 'request_date',
            'orders' => 'po_date',
            'receipts' => 'grn_date',
            'invoices' => 'invoice_date',
            'returns' => 'return_date',
        ][$kind] ?? 'id';

        $from = trim((string) ($q['from'] ?? ''));
        $to = trim((string) ($q['to'] ?? ''));
        if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
            $where[] = 't.' . $dateCol . ' >= ?';
            $bind[] = $from;
        }
        if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
            $where[] = 't.' . $dateCol . ' <= ?';
            $bind[] = $to;
        }

        // Status filter for the list rows (summary ignores this so cards stay complete for the date range)
        $statusWhere = [];
        $statusBind = [];
        if (!empty($q['status_in'])) {
            $st = array_values(array_filter(array_map('trim', explode(',', (string) $q['status_in']))));
            if ($st) {
                $statusWhere[] = 't.status IN (' . implode(',', array_fill(0, count($st), '?')) . ')';
                array_push($statusBind, ...$st);
            }
        } elseif (!empty($q['status'])) {
            $statusWhere[] = 't.status = ?';
            $statusBind[] = $q['status'];
        }
        // Invoice money wording: unpaid = posted (billed, not paid)
        if ($kind === 'invoices' && (($q['pay_status'] ?? '') === 'unpaid')) {
            $statusWhere = ['t.status = ?'];
            $statusBind = ['posted'];
        }

        // Invoice form: only POs without an active (non-void) purchase invoice
        if ($kind === 'orders' && !empty($q['unbilled'])) {
            $where[] = 'NOT EXISTS (
                SELECT 1 FROM purchase_invoices pi
                WHERE pi.purchase_order_id = t.id
                  AND pi.status <> \'void\'
            )';
        }
        if (!empty($q['search'])) {
            $col = 't.' . $this->noCol($kind);
            $parts = [$col . ' LIKE ?'];
            $bind[] = '%' . $q['search'] . '%';
            if ($hasSupplier) {
                $parts[] = 's.name LIKE ?';
                $bind[] = '%' . $q['search'] . '%';
            }
            $where[] = '(' . implode(' OR ', $parts) . ')';
        }
        $locCol = in_array($table, ['purchase_orders', 'goods_receipts', 'purchase_returns'], true) ? 't.location_id' : null;
        Context::apply($where, $bind, 't.branch_id', $locCol);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(100, max(10, (int) ($q['per_page'] ?? 25)));
        $join = $hasSupplier ? ' LEFT JOIN suppliers s ON s.id = t.supplier_id' : '';
        $select = $hasSupplier ? 't.*, s.name AS supplier_name' : 't.*';
        $noCol = $this->noCol($kind);
        $sortMap = [
            'id' => 't.id',
            $noCol => 't.' . $noCol,
            $dateCol => 't.' . $dateCol,
            'status' => 't.status',
            'total_amount' => 't.total_amount',
            'paid_amount' => $kind === 'invoices' ? 't.paid_amount' : 't.total_amount',
            'supplier_name' => $hasSupplier ? 's.name' : 't.id',
            'name' => $hasSupplier ? 's.name' : 't.id',
            'date' => 't.' . $dateCol,
            'no' => 't.' . $noCol,
        ];
        $sort = $sortMap[(string) ($q['sort'] ?? 'id')] ?? 't.id';
        $dir = strtolower((string) ($q['dir'] ?? 'desc')) === 'asc' ? 'ASC' : 'DESC';

        $baseWhere = implode(' AND ', $where);
        $listWhere = $baseWhere;
        $listBind = $bind;
        if ($statusWhere) {
            $listWhere .= ' AND ' . implode(' AND ', $statusWhere);
            $listBind = array_merge($bind, $statusBind);
        }

        $hasAmount = in_array($table, ['purchase_orders', 'purchase_invoices', 'purchase_returns'], true);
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

        $total = (int) DB::fetch('SELECT COUNT(*) c FROM `' . $table . '` t' . $join . ' WHERE ' . $listWhere, $listBind)['c'];
        $rows = DB::fetchAll(
            'SELECT ' . $select . ' FROM `' . $table . '` t' . $join . ' WHERE ' . $listWhere . ' ORDER BY ' . $sort . ' ' . $dir . ', t.id DESC LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $listBind
        );
        Response::success([
            'rows' => $rows,
            'total' => $total,
            'page' => $page,
            'per_page' => $per,
            'summary' => [
                'total_count' => $totalCount,
                'total_amount' => $totalAmount,
                'by_status' => $byStatus,
            ],
        ]);
    }

    public function show(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $data = match ($params['kind'] ?? '') {
            'requests' => $this->svc->getRequest($id),
            'orders' => $this->svc->getOrder($id),
            'receipts' => $this->svc->getReceipt($id),
            'invoices' => $this->svc->getInvoice($id),
            'returns' => $this->svc->getReturn($id),
            default => throw new AppException('Unknown resource', 404),
        };
        Response::success($data);
    }

    public function store(Request $req, array $params): void
    {
        $data = match ($params['kind'] ?? '') {
            'requests' => $this->svc->createRequest($req->body),
            'orders' => $this->svc->createOrder($req->body),
            'receipts' => $this->svc->createReceipt($req->body),
            'invoices' => $this->svc->createInvoice($req->body),
            'returns' => $this->svc->createReturn($req->body),
            default => throw new AppException('Unknown resource', 404),
        };
        Response::success($data, 'Created', 201);
    }

    public function action(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $act = $params['action'];
        $kind = $params['kind'] ?? '';
        $data = null;
        if ($kind === 'requests' && $act === 'submit') {
            $data = $this->svc->submitRequest($id);
        } elseif ($kind === 'requests' && $act === 'approve') {
            $data = $this->svc->approveRequest($id);
        } elseif ($kind === 'orders' && $act === 'approve') {
            $data = $this->svc->approveOrder($id);
        } elseif ($kind === 'orders' && $act === 'receive') {
            $data = $this->svc->receiveAndPostOrder($id, $req->body['items'] ?? null);
        } elseif ($kind === 'orders' && ($act === 'close-shortage' || $act === 'close_shortage')) {
            $data = $this->svc->closeShortage($id, $req->body);
        } elseif ($kind === 'orders' && ($act === 'return-stock' || $act === 'return_stock')) {
            $data = $this->svc->returnReceivedFromOrder($id, $req->body);
        } elseif ($act === 'update') {
            $data = $this->svc->updateDoc($kind, $id, $req->body);
        } elseif ($act === 'delete') {
            $this->svc->deleteDraft($kind, $id);
            Response::success(['ok' => true], 'Removed');
            return;
        } elseif ($kind === 'receipts' && $act === 'post') {
            $data = $this->svc->postReceipt($id);
        } elseif ($kind === 'invoices' && $act === 'post') {
            $data = $this->svc->postInvoice($id);
        } elseif ($kind === 'invoices' && $act === 'void') {
            $data = $this->svc->voidInvoice($id);
        } elseif ($kind === 'returns' && $act === 'post') {
            $data = $this->svc->postReturn($id);
        } elseif ($kind === 'returns' && $act === 'void') {
            $data = $this->svc->voidReturn($id);
        } else {
            throw new AppException('Unknown action', 404);
        }
        Response::success($data, 'Updated');
    }

    private function table(string $kind): string
    {
        return [
            'requests' => 'purchase_requests',
            'orders' => 'purchase_orders',
            'receipts' => 'goods_receipts',
            'invoices' => 'purchase_invoices',
            'returns' => 'purchase_returns',
        ][$kind] ?? '';
    }

    private function noCol(string $kind): string
    {
        return [
            'requests' => 'request_no',
            'orders' => 'po_no',
            'receipts' => 'grn_no',
            'invoices' => 'invoice_no',
            'returns' => 'return_no',
        ][$kind] ?? 'id';
    }
}
