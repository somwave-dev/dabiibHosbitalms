<?php

class TransferController
{
    private TransferService $svc;

    public function __construct()
    {
        $this->svc = new TransferService();
    }

    public function listTransfers(Request $req): void
    {
        Response::success($this->listTable('stock_transfers', 'transfer_no', $req));
    }

    public function showTransfer(Request $req, array $params): void
    {
        Response::success($this->svc->get((int) $params['id']));
    }

    public function storeTransfer(Request $req): void
    {
        Response::success($this->svc->create($req->body), 'Created', 201);
    }

    public function transferAction(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $data = match ($params['action']) {
            'submit' => $this->svc->submit($id),
            'approve' => $this->svc->approve($id),
            'ship' => $this->svc->ship($id),
            'receive' => $this->svc->receive($id, $req->body['items'] ?? []),
            'cancel' => $this->svc->cancel($id),
            default => throw new AppException('Unknown action', 404),
        };
        Response::success($data, 'Updated');
    }

    public function listAdjustments(Request $req): void
    {
        $where = ['a.company_id = ?'];
        $bind = [Context::companyId()];
        if ($req->input('status')) {
            $where[] = 'a.status = ?';
            $bind[] = $req->input('status');
        }
        if ($req->input('search')) {
            $s = '%' . $req->input('search') . '%';
            $where[] = '(a.adjustment_no LIKE ? OR a.reason LIKE ? OR EXISTS (
                SELECT 1 FROM stock_adjustment_items i2
                JOIN products p2 ON p2.id = i2.product_id
                WHERE i2.stock_adjustment_id = a.id AND (p2.name LIKE ? OR p2.sku LIKE ?)
            ))';
            array_push($bind, $s, $s, $s, $s);
        }
        Context::apply($where, $bind, 'a.branch_id', 'a.location_id');
        $page = max(1, (int) $req->input('page', 1));
        $per = min(100, max(10, (int) $req->input('per_page', 25)));
        $sqlWhere = implode(' AND ', $where);
        $total = (int) DB::fetch(
            'SELECT COUNT(*) c FROM stock_adjustments a WHERE ' . $sqlWhere,
            $bind
        )['c'];
        $rows = DB::fetchAll(
            'SELECT a.*,
                    (SELECT p.name FROM stock_adjustment_items i
                     JOIN products p ON p.id = i.product_id
                     WHERE i.stock_adjustment_id = a.id
                     ORDER BY i.id ASC LIMIT 1) AS product_name,
                    (SELECT COUNT(*) FROM stock_adjustment_items i WHERE i.stock_adjustment_id = a.id) AS item_count,
                    (SELECT COALESCE(SUM(i.qty_diff), 0) FROM stock_adjustment_items i WHERE i.stock_adjustment_id = a.id) AS qty_diff
             FROM stock_adjustments a
             WHERE ' . $sqlWhere . '
             ORDER BY a.id DESC
             LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $bind
        );
        Response::success(['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per]);
    }

    public function showAdjustment(Request $req, array $params): void
    {
        Response::success($this->svc->getAdjustment((int) $params['id']));
    }

    public function storeAdjustment(Request $req): void
    {
        Response::success($this->svc->createAdjustment($req->body), 'Created', 201);
    }

    public function adjustmentAction(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $data = match ($params['action']) {
            'approve' => $this->svc->approveAdjustment($id),
            'post' => $this->svc->postAdjustment($id),
            'void' => $this->svc->voidAdjustment($id),
            default => throw new AppException('Unknown action', 404),
        };
        Response::success($data, 'Updated');
    }

    public function listCounts(Request $req): void
    {
        Response::success($this->listTable('stock_counts', 'count_no', $req));
    }

    public function showCount(Request $req, array $params): void
    {
        Response::success($this->svc->getCount((int) $params['id']));
    }

    public function storeCount(Request $req): void
    {
        Response::success($this->svc->createCount($req->body), 'Created', 201);
    }

    public function saveCount(Request $req, array $params): void
    {
        Response::success($this->svc->saveCountLines((int) $params['id'], $req->body['items'] ?? []), 'Saved');
    }

    public function postCount(Request $req, array $params): void
    {
        Response::success($this->svc->approveAndPostCount((int) $params['id']), 'Posted');
    }

    private function listTable(string $table, string $noCol, Request $req): array
    {
        $where = ['company_id = ?'];
        $bind = [Context::companyId()];
        if ($req->input('status')) {
            $where[] = 'status = ?';
            $bind[] = $req->input('status');
        }
        if ($req->input('search')) {
            $where[] = $noCol . ' LIKE ?';
            $bind[] = '%' . $req->input('search') . '%';
        }
        if ($table === 'stock_transfers') {
            $scope = Context::scopeEither(['from_branch_id', 'to_branch_id'], ['from_location_id', 'to_location_id']);
            if ($scope['sql'] !== '1=1') {
                $where[] = $scope['sql'];
                $bind = array_merge($bind, $scope['params']);
            }
        } else {
            Context::apply($where, $bind, 'branch_id', 'location_id');
        }
        $page = max(1, (int) $req->input('page', 1));
        $per = min(100, max(10, (int) $req->input('per_page', 25)));
        $sqlWhere = implode(' AND ', $where);
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM `' . $table . '` WHERE ' . $sqlWhere, $bind)['c'];
        $rows = DB::fetchAll(
            'SELECT * FROM `' . $table . '` WHERE ' . $sqlWhere . ' ORDER BY id DESC LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $bind
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }
}
