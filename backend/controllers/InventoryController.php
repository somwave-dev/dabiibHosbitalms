<?php

class InventoryController
{
    public function stock(Request $req): void
    {
        $cid = Context::companyId();
        $where = ['sb.company_id = ?'];
        $params = [$cid];
        if ($req->input('branch_id')) {
            AuthorizationService::assertBranch((int) $req->input('branch_id'));
            $where[] = 'sb.branch_id = ?';
            $params[] = (int) $req->input('branch_id');
        }
        if ($req->input('location_id')) {
            AuthorizationService::assertLocation((int) $req->input('location_id'));
            $where[] = 'sb.location_id = ?';
            $params[] = (int) $req->input('location_id');
        }
        if (!$req->input('branch_id') && !$req->input('location_id')) {
            Context::apply($where, $params, 'sb.branch_id', 'sb.location_id');
        } elseif (!$req->input('branch_id')) {
            Context::apply($where, $params, 'sb.branch_id', null);
        }
        if ($req->input('product_id')) {
            $where[] = 'sb.product_id = ?';
            $params[] = (int) $req->input('product_id');
        }
        if ($req->input('category_id')) {
            $where[] = 'p.category_id = ?';
            $params[] = (int) $req->input('category_id');
        }
        // Clothing: filter the balance list down to variant-tracked items.
        $item = (string) $req->input('item', $req->input('variant'));
        if ($item === 'variants') {
            $where[] = 'sb.variant_id IS NOT NULL';
        } elseif ($item === 'simple') {
            $where[] = 'sb.variant_id IS NULL';
        }
        if ($req->input('variant_id')) {
            $where[] = 'sb.variant_id = ?';
            $params[] = (int) $req->input('variant_id');
        }
        if ($req->input('size_id')) {
            $where[] = 'pv.size_id = ?';
            $params[] = (int) $req->input('size_id');
        }
        if ($req->input('color_id')) {
            $where[] = 'pv.color_id = ?';
            $params[] = (int) $req->input('color_id');
        }
        if ($req->input('search')) {
            $where[] = '(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)';
            $s = '%' . $req->input('search') . '%';
            array_push($params, $s, $s, $s);
        }
        $filter = (string) $req->input('filter', '');
        $result = InventoryService::listAggregatedStock([
            'where' => implode(' AND ', $where),
            'params' => $params,
            'filter' => $filter,
            'page' => (int) $req->input('page', 1),
            'per' => (int) $req->input('per_page', 25),
        ]);
        Response::success($result);
    }

    public function summary(Request $req): void
    {
        $cid = Context::companyId();
        $extra = Context::stockExtraSql('sb');
        $row = DB::fetch(
            'SELECT COUNT(DISTINCT agg.product_id) skus,
                    COALESCE(SUM(agg.quantity), 0) qty,
                    COALESCE(SUM(agg.reserved), 0) reserved,
                    COALESCE(SUM(agg.available), 0) available,
                    COALESCE(SUM(agg.value), 0) value,
                    SUM(CASE WHEN agg.available <= 0 THEN 1 ELSE 0 END) out_rows,
                    SUM(CASE WHEN agg.available > 0 AND (
                        (agg.reorder_qty > 0 AND agg.available <= agg.reorder_qty)
                        OR (agg.min_qty > 0 AND agg.available <= agg.min_qty)
                    ) THEN 1 ELSE 0 END) low_rows
             FROM (
               SELECT sb.location_id, sb.product_id,
                      p.reorder_qty, p.min_qty,
                      SUM(sb.quantity) AS quantity,
                      SUM(sb.reserved_quantity) AS reserved,
                      SUM(sb.available_quantity) AS available,
                      SUM(sb.quantity * sb.avg_cost) AS value
               FROM stock_balances sb
               JOIN products p ON p.id = sb.product_id
               WHERE sb.company_id = ?' . $extra . '
               GROUP BY sb.location_id, sb.product_id, p.reorder_qty, p.min_qty
             ) agg',
            [$cid]
        ) ?: [];
        $variantRow = DB::fetch(
            'SELECT COUNT(*) variants,
                    COUNT(DISTINCT CASE WHEN sb.available_quantity > 0 THEN sb.variant_id END) variants_on_hand
             FROM product_variants pv
             LEFT JOIN stock_balances sb ON sb.variant_id = pv.id
             WHERE pv.company_id = ? AND pv.is_active = 1',
            [$cid]
        ) ?: [];
        Response::success([
            'skus' => (int) ($row['skus'] ?? 0),
            'variants' => (int) ($variantRow['variants'] ?? 0),
            'variants_on_hand' => (int) ($variantRow['variants_on_hand'] ?? 0),
            'qty' => (float) ($row['qty'] ?? 0),
            'reserved' => (float) ($row['reserved'] ?? 0),
            'available' => (float) ($row['available'] ?? 0),
            'value' => (float) ($row['value'] ?? 0),
            'out_rows' => (int) ($row['out_rows'] ?? 0),
            'low_rows' => (int) ($row['low_rows'] ?? 0),
        ]);
    }

    public function ledger(Request $req): void
    {
        $cid = Context::companyId();
        $where = ['t.company_id = ?'];
        $params = [$cid];
        Context::apply($where, $params, 't.branch_id', 't.location_id');
        if ($req->input('product_id')) {
            $where[] = 't.product_id = ?';
            $params[] = (int) $req->input('product_id');
        }
        if ($req->input('location_id')) {
            AuthorizationService::assertLocation((int) $req->input('location_id'));
            $where[] = 't.location_id = ?';
            $params[] = (int) $req->input('location_id');
        }
        if ($req->input('from')) {
            $where[] = 'DATE(t.created_at) >= ?';
            $params[] = $req->input('from');
        }
        if ($req->input('to')) {
            $where[] = 'DATE(t.created_at) <= ?';
            $params[] = $req->input('to');
        }
        if ($req->input('txn_type')) {
            $where[] = 't.txn_type = ?';
            $params[] = $req->input('txn_type');
        }
        if ($req->input('search')) {
            $where[] = '(p.sku LIKE ? OR p.name LIKE ? OR t.reference_no LIKE ?)';
            $s = '%' . $req->input('search') . '%';
            array_push($params, $s, $s, $s);
        }
        $page = max(1, (int) $req->input('page', 1));
        $per = min(100, max(10, (int) $req->input('per_page', 25)));
        $sqlWhere = implode(' AND ', $where);
        $total = (int) DB::fetch(
            'SELECT COUNT(*) c FROM inventory_transactions t JOIN products p ON p.id = t.product_id WHERE ' . $sqlWhere,
            $params
        )['c'];
        $rows = DB::fetchAll(
            'SELECT t.*, p.sku, p.name, p.name product_name, l.name location_name
             FROM inventory_transactions t
             JOIN products p ON p.id = t.product_id
             JOIN locations l ON l.id = t.location_id
             WHERE ' . $sqlWhere . '
             ORDER BY t.id DESC LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $params
        );
        Response::success(['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per]);
    }

    public function valuation(Request $req): void
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT p.id product_id, p.sku, p.name, c.name category_name,
                    SUM(sb.quantity) quantity, SUM(sb.quantity * sb.avg_cost) stock_value
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE sb.company_id = ?' . Context::stockExtraSql('sb') . '
             GROUP BY p.id, p.sku, p.name, c.name
             ORDER BY stock_value DESC',
            [$cid]
        );
        Response::success(['rows' => $rows, 'total' => count($rows)]);
    }

    public function serials(Request $req): void
    {
        $where = ['s.company_id = ?'];
        $params = [Context::companyId()];
        Context::apply($where, $params, null, 's.location_id');
        if ($req->input('status')) {
            $where[] = 's.status = ?';
            $params[] = $req->input('status');
        }
        if ($req->input('search')) {
            $where[] = '(s.serial_no LIKE ? OR p.name LIKE ?)';
            $params[] = '%' . $req->input('search') . '%';
            $params[] = '%' . $req->input('search') . '%';
        }
        $rows = DB::fetchAll(
            'SELECT s.*, p.name product_name, p.sku, l.name location_name
             FROM serial_numbers s
             JOIN products p ON p.id = s.product_id
             LEFT JOIN locations l ON l.id = s.location_id
             WHERE ' . implode(' AND ', $where) . ' ORDER BY s.id DESC LIMIT 200',
            $params
        );
        Response::success(['rows' => $rows]);
    }
}
