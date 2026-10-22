<?php

class NotificationService
{
    public static function create(
        int $companyId,
        string $type,
        string $title,
        string $message,
        ?int $userId = null,
        ?string $refType = null,
        $refId = null
    ): int {
        return DB::insert('notifications', [
            'company_id' => $companyId,
            'user_id' => $userId,
            'n_type' => $type,
            'title' => $title,
            'message' => $message,
            'reference_type' => $refType,
            'reference_id' => $refId,
            'is_read' => 0,
        ]);
    }

    public static function unreadCount(): int
    {
        $uid = Context::userId();
        $cid = Context::companyId();
        $row = DB::fetch(
            'SELECT COUNT(*) AS c FROM notifications
             WHERE company_id = ? AND is_read = 0 AND (user_id IS NULL OR user_id = ?)',
            [$cid, $uid]
        );
        return (int) ($row['c'] ?? 0);
    }

    public static function list(bool $unreadOnly = false, int $limit = 50): array
    {
        $uid = Context::userId();
        $cid = Context::companyId();
        $sql = 'SELECT * FROM notifications
                WHERE company_id = ? AND (user_id IS NULL OR user_id = ?)';
        $params = [$cid, $uid];
        if ($unreadOnly) {
            $sql .= ' AND is_read = 0';
        }
        $sql .= ' ORDER BY id DESC LIMIT ' . (int) $limit;
        return array_map([self::class, 'decorate'], DB::fetchAll($sql, $params));
    }

    public static function decorate(array $row): array
    {
        $type = (string) ($row['n_type'] ?? '');
        $ref = (string) ($row['reference_id'] ?? '');
        $meta = match ($type) {
            'low_stock' => ['icon' => 'box-seam', 'tone' => 'warning', 'href' => '#/inventory/low', 'group' => 'stock'],
            'out_of_stock' => ['icon' => 'x-octagon', 'tone' => 'danger', 'href' => '#/inventory/low', 'group' => 'stock'],
            'transfer_pending' => ['icon' => 'arrow-left-right', 'tone' => 'info', 'href' => $ref ? '#/inventory/transfers/' . $ref : '#/inventory/transfers', 'group' => 'system'],
            'po_approved' => ['icon' => 'bag-check', 'tone' => 'success', 'href' => '#/purchases/orders', 'group' => 'system'],
            'variant_low' => ['icon' => 'grid-3x3-gap', 'tone' => 'warning', 'href' => '#/variants', 'group' => 'stock'],
            'invoice_overdue' => ['icon' => 'receipt', 'tone' => 'danger', 'href' => $ref ? '#/sales/invoices/' . $ref : '#/sales/invoices', 'group' => 'invoices'],
            'invoice_unpaid' => ['icon' => 'cash-coin', 'tone' => 'warning', 'href' => $ref ? '#/sales/invoices/' . $ref : '#/sales/invoices', 'group' => 'invoices'],
            'bill_overdue' => ['icon' => 'file-earmark-text', 'tone' => 'danger', 'href' => $ref ? '#/purchases/invoices/' . $ref : '#/purchases/invoices', 'group' => 'invoices'],
            'bill_unpaid' => ['icon' => 'wallet2', 'tone' => 'warning', 'href' => $ref ? '#/purchases/invoices/' . $ref : '#/purchases/invoices', 'group' => 'invoices'],
            default => ['icon' => 'bell', 'tone' => 'info', 'href' => '#/notifications', 'group' => 'system'],
        };
        return array_merge($row, $meta);
    }

    public static function summary(): array
    {
        $cid = Context::companyId();
        $stockAnd = Context::stockExtraSql('sb');
        $si = Context::scope('branch_id', 'location_id');
        $siAnd = $si['sql'] === '1=1' ? '' : ' AND ' . $si['sql'];
        $pi = Context::scope('branch_id', null);
        $piAnd = $pi['sql'] === '1=1' ? '' : ' AND ' . $pi['sql'];
        $low = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.status = "active" AND p.product_type = "stock"
               AND p.reorder_qty > 0 AND sb.available_quantity <= p.reorder_qty' . $stockAnd,
            [$cid]
        )['c'] ?? 0);
        $expired = (int) (DB::fetch(
            'SELECT COUNT(DISTINCT sb.variant_id) c FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.status = "active" AND p.product_type = "stock"
               AND sb.variant_id IS NOT NULL AND sb.available_quantity <= 0' . $stockAnd,
            [$cid]
        )['c'] ?? 0);
        $expiring = (int) (DB::fetch(
            'SELECT COUNT(DISTINCT sb.variant_id) c FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.status = "active" AND p.product_type = "stock"
               AND sb.variant_id IS NOT NULL AND sb.available_quantity > 0
               AND p.reorder_qty > 0 AND sb.available_quantity <= p.reorder_qty' . $stockAnd,
            [$cid]
        )['c'] ?? 0);
        $overdueAr = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM sales_invoices
             WHERE company_id = ? AND status = "posted" AND paid_amount < total_amount
               AND COALESCE(due_date, DATE_ADD(invoice_date, INTERVAL 14 DAY)) < CURDATE()' . $siAnd,
            array_merge([$cid], $si['params'])
        )['c'] ?? 0);
        $unpaidAr = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM sales_invoices
             WHERE company_id = ? AND status = "posted" AND paid_amount < total_amount' . $siAnd,
            array_merge([$cid], $si['params'])
        )['c'] ?? 0);
        $overdueAp = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM purchase_invoices
             WHERE company_id = ? AND status = "posted" AND paid_amount < total_amount
               AND COALESCE(due_date, DATE_ADD(invoice_date, INTERVAL 14 DAY)) < CURDATE()' . $piAnd,
            array_merge([$cid], $pi['params'])
        )['c'] ?? 0);
        return [
            'low_stock' => $low,
            'expired' => $expired,
            'expiring' => $expiring,
            'overdue_invoices' => $overdueAr,
            'unpaid_invoices' => $unpaidAr,
            'overdue_bills' => $overdueAp,
            'unread' => self::unreadCount(),
        ];
    }

    private static function once(int $cid, string $type, string $refType, $refId, string $title, string $message): void
    {
        $exists = DB::fetch(
            'SELECT id FROM notifications
             WHERE company_id = ? AND n_type = ? AND reference_type = ? AND reference_id = ?
               AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)',
            [$cid, $type, $refType, $refId]
        );
        if (!$exists) {
            self::create($cid, $type, $title, $message, null, $refType, $refId);
        }
    }

    public static function markRead($id = null): void
    {
        $uid = Context::userId();
        $cid = Context::companyId();
        if ($id) {
            DB::execute(
                'UPDATE notifications SET is_read = 1 WHERE id = ? AND company_id = ? AND (user_id IS NULL OR user_id = ?)',
                [(int) $id, $cid, $uid]
            );
            return;
        }
        DB::execute(
            'UPDATE notifications SET is_read = 1 WHERE company_id = ? AND (user_id IS NULL OR user_id = ?)',
            [$cid, $uid]
        );
    }

    public static function scanOperationalAlerts(): void
    {
        $cid = Context::companyId();
        $si = Context::scope('si.branch_id', 'si.location_id');
        $siAnd = $si['sql'] === '1=1' ? '' : ' AND ' . $si['sql'];
        $pi = Context::scope('pi.branch_id', null);
        $piAnd = $pi['sql'] === '1=1' ? '' : ' AND ' . $pi['sql'];
        $low = DB::fetchAll(
            'SELECT p.id, p.name, p.sku, sb.available_quantity, p.reorder_qty, l.name AS location_name
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN locations l ON l.id = sb.location_id
             WHERE sb.company_id = ? AND p.status = "active" AND p.product_type = "stock"
               AND sb.available_quantity <= p.reorder_qty AND p.reorder_qty > 0' . Context::stockExtraSql('sb') . '
             LIMIT 30',
            [$cid]
        );
        foreach ($low as $row) {
            self::once(
                $cid,
                'low_stock',
                'product',
                $row['id'],
                'Low stock: ' . $row['name'],
                $row['sku'] . ' at ' . $row['location_name'] . ' — qty ' . $row['available_quantity']
            );
        }

        // Clothing: warn about Size × Colour variants that have run out so the
        // shop can re-order the exact size / colour instead of a vague product.
        $variantOut = DB::fetchAll(
            'SELECT sb.id, sb.available_quantity, p.name, p.sku, pv.sku AS variant_sku,
                    sz.name AS size_name, cl.name AS color_name, l.name AS location_name
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN product_variants pv ON pv.id = sb.variant_id
             LEFT JOIN sizes sz ON sz.id = pv.size_id
             LEFT JOIN colors cl ON cl.id = pv.color_id
             LEFT JOIN locations l ON l.id = sb.location_id
             WHERE sb.company_id = ? AND p.status = "active" AND p.product_type = "stock"
               AND sb.available_quantity <= 0' . Context::stockExtraSql('sb') . '
             LIMIT 40',
            [$cid]
        );
        foreach ($variantOut as $row) {
            $axis = trim(($row['color_name'] ?? '') . ' ' . ($row['size_name'] ?? ''));
            self::once(
                $cid,
                'variant_low',
                'stock_balance',
                $row['id'],
                'Sold out: ' . $row['name'] . ($axis !== '' ? ' — ' . $axis : ''),
                $row['sku'] . ($row['variant_sku'] ? ' / ' . $row['variant_sku'] : '')
                . ($row['location_name'] ? ' at ' . $row['location_name'] : '')
                . ' — qty 0'
            );
        }

        $sales = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.due_date, si.invoice_date, si.total_amount, si.paid_amount, c.name customer_name
             FROM sales_invoices si
             JOIN customers c ON c.id = si.customer_id
             WHERE si.company_id = ? AND si.status = "posted" AND si.paid_amount < si.total_amount' . $siAnd . '
             LIMIT 40',
            array_merge([$cid], $si['params'])
        );
        foreach ($sales as $row) {
            $due = $row['due_date'] ?: date('Y-m-d', strtotime($row['invoice_date'] . ' +14 days'));
            $overdue = $due < date('Y-m-d');
            $balance = (float) $row['total_amount'] - (float) $row['paid_amount'];
            self::once(
                $cid,
                $overdue ? 'invoice_overdue' : 'invoice_unpaid',
                'sales_invoice',
                $row['id'],
                ($overdue ? 'Overdue invoice: ' : 'Unpaid invoice: ') . $row['invoice_no'],
                $row['customer_name'] . ' — balance ' . number_format($balance, 2) . ' due ' . $due
            );
        }

        $purchases = DB::fetchAll(
            'SELECT pi.id, pi.invoice_no, pi.due_date, pi.invoice_date, pi.total_amount, pi.paid_amount, s.name supplier_name
             FROM purchase_invoices pi
             JOIN suppliers s ON s.id = pi.supplier_id
             WHERE pi.company_id = ? AND pi.status = "posted" AND pi.paid_amount < pi.total_amount' . $piAnd . '
             LIMIT 40',
            array_merge([$cid], $pi['params'])
        );
        foreach ($purchases as $row) {
            $due = $row['due_date'] ?: date('Y-m-d', strtotime($row['invoice_date'] . ' +14 days'));
            $overdue = $due < date('Y-m-d');
            $balance = (float) $row['total_amount'] - (float) $row['paid_amount'];
            self::once(
                $cid,
                $overdue ? 'bill_overdue' : 'bill_unpaid',
                'purchase_invoice',
                $row['id'],
                ($overdue ? 'Overdue bill: ' : 'Unpaid bill: ') . $row['invoice_no'],
                $row['supplier_name'] . ' — balance ' . number_format($balance, 2) . ' due ' . $due
            );
        }
    }
}
