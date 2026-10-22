<?php

class PurchaseService
{
    private const POSTED_INVOICE_LOCKED_MSG = 'Posted supplier invoices cannot be voided or reversed. Record a purchase return (debit note) to adjust.';

    private const POSTED_RETURN_LOCKED_MSG = 'Posted purchase returns cannot be voided. Contact your administrator if a correction is required.';

    private InventoryService $inventory;
    private AccountingService $accounting;
    private PaymentService $payments;

    public function __construct()
    {
        $this->inventory = new InventoryService();
        $this->accounting = new AccountingService();
        $this->payments = new PaymentService();
    }

    public function createRequest(array $data): array
    {
        return $this->createHeaderItems('purchase_requests', 'purchase_request_items', 'purchase_request_id', $data, 'PR', 'PR-', [
            'branch_id' => (int) $data['branch_id'],
            'requested_by' => Context::userId(),
            'request_date' => $data['date'] ?? date('Y-m-d'),
            'needed_date' => $data['needed_date'] ?? null,
            'status' => 'draft',
            'notes' => $data['notes'] ?? null,
        ], function ($item) {
            return [
                'product_id' => (int) $item['product_id'],
                'unit_id' => (int) $item['unit_id'],
                'quantity' => Money::round($item['quantity']),
                'notes' => $item['notes'] ?? null,
            ];
        }, 'request_no');
    }

    public function submitRequest(int $id): array
    {
        return $this->setStatus('purchase_requests', $id, ['draft'], 'pending', 'UPDATE');
    }

    public function approveRequest(int $id): array
    {
        AuthorizationService::requirePermission('purchases.approve');
        return $this->setStatus('purchase_requests', $id, ['pending', 'draft'], 'approved', 'APPROVE');
    }

    public function createOrder(array $data): array
    {
        DocReference::ensureSchema();
        $docRef = DocReference::assertValue('purchase_orders', DocReference::fromPayload($data));
        AuthorizationService::assertBranch((int) $data['branch_id']);
        AuthorizationService::assertLocation((int) $data['location_id']);
        return DB::transaction(function () use ($data, $docRef) {
            $companyId = Context::companyId();
            $totals = $this->withDocDiscount($this->calcLines($data['items'] ?? [], false), $data);
            $no = DocumentNumber::next($companyId, 'PO', 'PO-');
            $id = DB::insert('purchase_orders', [
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                'location_id' => (int) $data['location_id'],
                'supplier_id' => (int) $data['supplier_id'],
                'purchase_request_id' => $data['purchase_request_id'] ?? null,
                'po_no' => $no,
                'po_date' => $data['date'] ?? date('Y-m-d'),
                'expected_date' => $data['expected_date'] ?? null,
                'status' => 'draft',
                'subtotal' => $totals['subtotal'],
                'tax_amount' => $totals['tax'],
                'discount_amount' => $totals['discount'],
                'total_amount' => $totals['total'],
                'notes' => $data['notes'] ?? null,
                'supplier_reference' => $docRef,
                'created_by' => Context::userId(),
            ]);
            foreach ($totals['items'] as $item) {
                DB::insert('purchase_order_items', array_merge($item, ['purchase_order_id' => $id]));
            }
            if (!empty($data['purchase_request_id'])) {
                DB::update('purchase_requests', ['status' => 'closed'], 'id = ?', [(int) $data['purchase_request_id']]);
            }
            AuditService::log('CREATE', 'purchase_order', $id);
            return $this->getOrder($id);
        });
    }

    public function approveOrder(int $id, bool $complete = true): array
    {
        AuthorizationService::requirePermission('purchases.approve');
        return DB::transaction(function () use ($id, $complete) {
            $po = $this->getOrder($id);
            if (in_array($po['status'], ['draft', 'pending'], true)) {
                DB::update('purchase_orders', [
                    'status' => 'approved',
                    'approved_by' => Context::userId(),
                    'approved_at' => date('Y-m-d H:i:s'),
                ], 'id = ?', [$id]);
                AuditService::log('APPROVE', 'purchase_order', $id);
                NotificationService::create(
                    Context::companyId(),
                    'po_approved',
                    'PO approved',
                    $po['po_no'] . ' is ready to receive',
                    null,
                    'purchase_order',
                    $id
                );
                $po = $this->getOrder($id);
            }

            if (!$complete) {
                return $po;
            }

            // Receive all remaining qty into stock
            $this->ensureQtyShort();
            $po = $this->getOrder($id);
            if (in_array($po['status'], ['approved', 'partial'], true)) {
                // Post any draft GRNs first so Approve does not create a second receive for the same lines.
                $draftGrns = DB::fetchAll(
                    "SELECT id FROM goods_receipts
                     WHERE purchase_order_id = ? AND company_id = ? AND status = 'draft'
                     ORDER BY id ASC",
                    [$id, Context::companyId()]
                );
                foreach ($draftGrns as $draft) {
                    $this->postReceipt((int) $draft['id']);
                }
                $po = $this->getOrder($id);
                $payload = [];
                foreach ($po['items'] as $row) {
                    $left = $this->poLineOpen($row) - $this->poLineDraftReserved((int) $row['id']);
                    if ($left > 0.0001) {
                        $payload[] = [
                            'purchase_order_item_id' => (int) $row['id'],
                            'quantity' => $left,
                            'unit_id' => (int) $row['unit_id'],
                            'unit_cost' => $row['unit_cost'],
                        ];
                    }
                }
                if ($payload) {
                    $grn = $this->createReceipt([
                        'purchase_order_id' => $id,
                        'items' => $payload,
                        'notes' => 'Auto-received on approve ' . ($po['po_no'] ?? ''),
                        // System generated while approving: the user typed the
                        // reference on the PO, so the "Reference is required"
                        // rule is skipped (same as Increase stock / POS).
                        '_internal' => true,
                    ]);
                    $this->postReceipt((int) $grn['id']);
                    $po = $this->getOrder($id);
                }
            }

            // Post the supplier bill (AP) for the goods that were received.
            // ONE consistent rule (see postSupplierBillForOrder): the purchase
            // invoice is what raises the liability, and it is created here, on
            // Approve (stock & AP) *and* on every Goods Receipt posting.
            $this->postSupplierBillForOrder($id, 'approve ' . ($po['po_no'] ?? ''));

            AuditService::log('APPROVE_COMPLETE', 'purchase_order', $id, null, [
                'stock' => true,
                'ap' => true,
            ]);
            return $this->getOrder($id);
        });
    }

    public function receiveAndPostOrder(int $id, ?array $items = null): array
    {
        AuthorizationService::requirePermission('purchases.receive');
        return DB::transaction(function () use ($id, $items) {
        $this->ensureQtyShort();
        $this->ensureQtyReturned();
        DB::fetch('SELECT id FROM purchase_orders WHERE id = ? FOR UPDATE', [$id]);
        $po = $this->getOrder($id);
        if (in_array($po['status'], ['draft', 'pending'], true)) {
            $this->approveOrder($id, false);
            $po = $this->getOrder($id);
        }
        // approved / partial / received — received stays allowed when returns reopen qty
        if (!in_array($po['status'], ['approved', 'partial', 'received'], true)) {
            throw new AppException('Nothing left to receive on this purchase order', 422);
        }
        $payload = [];
        if (is_array($items) && $items) {
            foreach ($items as $item) {
                $qty = (float) ($item['quantity'] ?? 0);
                if ($qty <= 0.0001) {
                    continue;
                }
                $payload[] = [
                    'purchase_order_item_id' => (int) ($item['purchase_order_item_id'] ?? 0),
                    'quantity' => $qty,
                    'unit_id' => (int) ($item['unit_id'] ?? 0),
                    'unit_cost' => $item['unit_cost'] ?? null,
                    'batch_no' => $item['batch_no'] ?? null,
                    'expiry_date' => $item['expiry_date'] ?? null,
                ];
            }
        } else {
            foreach ($po['items'] as $row) {
                $left = $this->poLineOpen($row);
                if ($left > 0.0001) {
                    $payload[] = [
                        'purchase_order_item_id' => (int) $row['id'],
                        'quantity' => $left,
                        'unit_id' => (int) $row['unit_id'],
                        'unit_cost' => $row['unit_cost'],
                    ];
                }
            }
        }
        if (!$payload) {
            throw new AppException('Enter a quantity to receive', 422);
        }
        // Drop abandoned draft GRNs for this PO so they do not block remaining qty
        $this->discardDraftReceiptsForOrder($id);
        $grn = $this->createReceipt([
            'purchase_order_id' => $id,
            'items' => $payload,
            'notes' => 'Received from ' . ($po['po_no'] ?? 'PO'),
            '_internal' => true,
        ]);
        $this->postReceipt((int) $grn['id']);
        return $this->getOrder($id);
        });
    }

    /** Remove unposted draft GRNs tied to a PO (failed / abandoned Increase stock). */
    private function discardDraftReceiptsForOrder(int $poId): void
    {
        $drafts = DB::fetchAll(
            "SELECT id FROM goods_receipts WHERE purchase_order_id = ? AND status = 'draft'",
            [$poId]
        );
        foreach ($drafts as $d) {
            $gid = (int) $d['id'];
            DB::execute('DELETE FROM goods_receipt_items WHERE goods_receipt_id = ?', [$gid]);
            DB::execute('DELETE FROM goods_receipts WHERE id = ?', [$gid]);
        }
    }

    public function closeShortage(int $id, array $data = []): array
    {
        AuthorizationService::requirePermission('purchases.receive');
        $this->ensureQtyShort();
        $po = $this->getOrder($id);
        if (!in_array($po['status'], ['approved', 'partial'], true)) {
            throw new AppException('Shortage can only be closed on an open purchase order', 422);
        }
        return DB::transaction(function () use ($id, $data, $po) {
            $requested = $data['items'] ?? null;
            $closed = 0;
            foreach ($po['items'] as $row) {
                $left = $this->poLineOpen($row);
                if ($left <= 0.0001) {
                    continue;
                }
                $short = $left;
                if (is_array($requested)) {
                    $short = 0.0;
                    foreach ($requested as $item) {
                        if ((int) ($item['purchase_order_item_id'] ?? 0) === (int) $row['id']) {
                            $short = (float) ($item['quantity'] ?? 0);
                            break;
                        }
                    }
                }
                if ($short <= 0.0001) {
                    continue;
                }
                if ($short > $left + 0.0001) {
                    throw new AppException('Shortage cannot exceed remaining quantity', 422);
                }
                DB::update('purchase_order_items', [
                    'qty_short' => Money::round((float) ($row['qty_short'] ?? 0) + $short),
                ], 'id = ?', [(int) $row['id']]);
                $closed++;
            }
            if ($closed === 0) {
                throw new AppException('Nothing left to record as missing', 422);
            }
            $this->refreshPoReceiveStatus($id);
            AuditService::log('UPDATE', 'purchase_order', $id, null, ['shortage' => 'closed']);
            return $this->getOrder($id);
        });
    }

    public function returnReceivedFromOrder(int $id, array $data = []): array
    {
        AuthorizationService::requirePermission('purchases.return');
        $this->ensureQtyReturned();
        $po = $this->getOrder($id);
        $requested = $data['items'] ?? null;
        $items = [];
        foreach ($po['items'] as $row) {
            $returnable = (float) ($row['qty_received'] ?? 0) - (float) ($row['qty_returned'] ?? 0);
            if ($returnable <= 0.0001) {
                continue;
            }
            $qty = $returnable;
            if (is_array($requested)) {
                $qty = 0.0;
                foreach ($requested as $item) {
                    if ((int) ($item['purchase_order_item_id'] ?? 0) === (int) $row['id']) {
                        $qty = (float) ($item['quantity'] ?? 0);
                        break;
                    }
                }
            }
            if ($qty <= 0.0001) {
                continue;
            }
            if ($qty > $returnable + 0.0001) {
                throw new AppException(
                    'Cannot return more than received for '
                    . ($row['product_name'] ?? 'item')
                    . ' (returnable ' . Money::round($returnable) . ')',
                    422
                );
            }
            $items[] = [
                'product_id' => (int) $row['product_id'],
                'unit_id' => (int) $row['unit_id'],
                'quantity' => $qty,
                'unit_cost' => $row['unit_cost'],
                'purchase_order_item_id' => (int) $row['id'],
            ];
        }
        if (!$items) {
            throw new AppException(
                'No received stock to return on this PO. '
                . 'If status is received only because shortage was closed, there is nothing in inventory to decrease. '
                . 'Open the PO and check the Received column first.',
                422
            );
        }
        return DB::transaction(function () use ($id, $po, $items) {
            $invoiceId = null;
            $existingInv = DB::fetch(
                "SELECT id FROM purchase_invoices
                 WHERE purchase_order_id = ? AND company_id = ? AND status NOT IN ('void')
                 ORDER BY id DESC LIMIT 1",
                [$id, Context::companyId()]
            );
            if ($existingInv) {
                $invoiceId = (int) $existingInv['id'];
            }
            $ret = $this->createReturn([
                'branch_id' => $po['branch_id'],
                'location_id' => $po['location_id'],
                'supplier_id' => $po['supplier_id'],
                'purchase_invoice_id' => $invoiceId,
                'items' => $items,
                'notes' => 'Return from ' . ($po['po_no'] ?? 'PO'),
                // Decrease stock is a row action on the PO, so it never asks for
                // a reference: treat it as system generated like Increase stock.
                '_internal' => true,
            ]);
            $this->postReturn((int) $ret['id']);
            foreach ($items as $item) {
                if (empty($item['purchase_order_item_id'])) {
                    continue;
                }
                $poi = DB::fetch(
                    'SELECT qty_returned FROM purchase_order_items WHERE id = ? FOR UPDATE',
                    [$item['purchase_order_item_id']]
                );
                DB::update('purchase_order_items', [
                    'qty_returned' => Money::round((float) ($poi['qty_returned'] ?? 0) + (float) $item['quantity']),
                ], 'id = ?', [$item['purchase_order_item_id']]);
            }
            $this->refreshPoReceiveStatus($id);
            AuditService::log('RETURN_STOCK', 'purchase_order', $id, null, [
                'items' => count($items),
                'return_id' => (int) $ret['id'],
                'invoice_id' => $invoiceId,
            ]);
            return $this->getOrder($id);
        });
    }

    private function ensureQtyReturned(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $col = DB::fetch("SHOW COLUMNS FROM purchase_order_items LIKE 'qty_returned'");
        if (!$col) {
            DB::execute('ALTER TABLE purchase_order_items ADD COLUMN qty_returned DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER qty_received');
        }
        $done = true;
    }

    private function ensureQtyShort(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $col = DB::fetch("SHOW COLUMNS FROM purchase_order_items LIKE 'qty_short'");
        if (!$col) {
            DB::execute('ALTER TABLE purchase_order_items ADD COLUMN qty_short DECIMAL(18,4) NOT NULL DEFAULT 0');
        }
        $done = true;
    }

    /**
     * Authoritative cumulative qty received on a PO line from posted goods receipts.
     */
    public function getPostedReceivedQtyForPoLine(int $purchaseOrderItemId): float
    {
        return (float) (DB::fetch(
            'SELECT COALESCE(SUM(gri.quantity), 0) AS q
             FROM goods_receipt_items gri
             INNER JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE gri.purchase_order_item_id = ? AND gr.status = ?',
            [$purchaseOrderItemId, 'posted']
        )['q'] ?? 0);
    }

    /**
     * Qty still open to receive on this PO line (excludes draft GRN reservation — subtract via poLineDraftReserved).
     * Uses posted GRN totals, not purchase_order_items.qty_received alone.
     * Gross received (not net of returns) so Decrease stock does not reopen the line for another Increase.
     */
    private function poLineOpen(array $row): float
    {
        $ordered = (float) $row['quantity'];
        $short = (float) ($row['qty_short'] ?? 0);
        $posted = $this->getPostedReceivedQtyForPoLine((int) $row['id']);
        return max(0.0, $ordered - $posted - $short);
    }

    /** Remaining receivable qty after posted GRNs, shortage, and other draft GRNs. */
    private function poLineRemainingForReceive(array $poi, ?int $excludeGrnId = null): float
    {
        $open = $this->poLineOpen($poi);
        $draft = $this->poLineDraftReserved((int) $poi['id'], $excludeGrnId);
        return max(0.0, $open - $draft);
    }

    private function syncPoLineQtyReceivedFromPostedGrns(int $purchaseOrderItemId): void
    {
        $posted = $this->getPostedReceivedQtyForPoLine($purchaseOrderItemId);
        DB::update('purchase_order_items', [
            'qty_received' => Money::round($posted),
        ], 'id = ?', [$purchaseOrderItemId]);
    }

    private function assertReceiveQuantityAllowed(array $poi, float $requestedQty, ?int $excludeGrnId, string $context): void
    {
        if ($requestedQty <= 0.0001) {
            return;
        }
        $ordered = (float) $poi['quantity'];
        $posted = $this->getPostedReceivedQtyForPoLine((int) $poi['id']);
        $remaining = $this->poLineRemainingForReceive($poi, $excludeGrnId);
        if ($requestedQty > $remaining + 0.0001) {
            $label = !empty($poi['product_name']) ? ' (' . $poi['product_name'] . ')' : '';
            throw new AppException(
                'Cannot ' . $context . '. PO line has already received '
                . Money::round($posted)
                . ' of '
                . Money::round($ordered)
                . ' units. Remaining quantity: '
                . Money::round($remaining)
                . '.'
                . $label,
                422
            );
        }
    }

    /** Qty already on other draft GRNs for this PO line (not yet in qty_received). */
    private function poLineDraftReserved(int $poiId, ?int $excludeGrnId = null): float
    {
        $sql = "SELECT COALESCE(SUM(gri.quantity), 0) AS s
                FROM goods_receipt_items gri
                INNER JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
                WHERE gri.purchase_order_item_id = ? AND gr.status = 'draft'";
        $params = [$poiId];
        if ($excludeGrnId) {
            $sql .= ' AND gr.id <> ?';
            $params[] = $excludeGrnId;
        }
        $row = DB::fetch($sql, $params);
        return (float) ($row['s'] ?? 0);
    }

    public function createReceipt(array $data): array
    {
        AuthorizationService::requirePermission('purchases.receive');
        return DB::transaction(function () use ($data) {
            $poId = (int) $data['purchase_order_id'];
            DB::fetch('SELECT id FROM purchase_orders WHERE id = ? FOR UPDATE', [$poId]);
            $po = $this->getOrder($poId);
            if (!in_array($po['status'], ['approved', 'partial', 'received'], true)) {
                throw new AppException('PO must be approved before receiving', 422);
            }
            AuthorizationService::assertLocation((int) $po['location_id']);
            $companyId = Context::companyId();
            $docRef = DocReference::assertValue(
                'goods_receipts',
                DocReference::fromPayload($data),
                null,
                'Reference',
                DocReference::isInternal($data)
            );
            $no = DocumentNumber::next($companyId, 'GRN', 'GRN-');
            $id = DB::insert('goods_receipts', [
                'company_id' => $companyId,
                'branch_id' => $po['branch_id'],
                'location_id' => $po['location_id'],
                'purchase_order_id' => $po['id'],
                'supplier_id' => $po['supplier_id'],
                'grn_no' => $no,
                'grn_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
                'created_by' => Context::userId(),
            ]);
            foreach ($data['items'] as $item) {
                $poi = null;
                foreach ($po['items'] as $row) {
                    if ((int) $row['id'] === (int) $item['purchase_order_item_id']) {
                        $poi = $row;
                        break;
                    }
                }
                if (!$poi) {
                    throw new AppException('PO line not found', 422);
                }
                DB::fetch('SELECT id FROM purchase_order_items WHERE id = ? FOR UPDATE', [(int) $poi['id']]);
                $poi = DB::fetch(
                    'SELECT poi.*, p.name AS product_name FROM purchase_order_items poi
                     JOIN products p ON p.id = poi.product_id WHERE poi.id = ?',
                    [(int) $poi['id']]
                );
                $qty = (float) $item['quantity'];
                $this->assertReceiveQuantityAllowed($poi, $qty, $id, 'create goods receipt');
                DB::insert('goods_receipt_items', [
                    'goods_receipt_id' => $id,
                    'purchase_order_item_id' => (int) $poi['id'],
                    'product_id' => (int) $poi['product_id'],
                    'unit_id' => (int) ($item['unit_id'] ?? $poi['unit_id']),
                    'quantity' => Money::round($qty),
                    'unit_cost' => $item['unit_cost'] ?? $poi['unit_cost'],
                    'batch_no' => $item['batch_no'] ?? null,
                    'expiry_date' => $item['expiry_date'] ?? null,
                ]);
            }
            AuditService::log('CREATE', 'goods_receipt', $id);
            return $this->getReceipt($id);
        });
    }

    public function postReceipt(int $id): array
    {
        AuthorizationService::requirePermission('purchases.receive');
        return DB::transaction(function () use ($id) {
            $grnRow = DB::fetch('SELECT * FROM goods_receipts WHERE id = ? FOR UPDATE', [$id]);
            if (!$grnRow) {
                throw new AppException('Goods receipt not found', 404);
            }
            if (($grnRow['status'] ?? '') === 'posted') {
                throw new AppException('GRN already posted', 422);
            }
            if (($grnRow['status'] ?? '') !== 'draft') {
                throw new AppException('Only draft goods receipts can be posted', 422);
            }
            DB::fetch('SELECT id FROM purchase_orders WHERE id = ? FOR UPDATE', [(int) $grnRow['purchase_order_id']]);
            $grn = $this->getReceipt($id);
            AuthorizationService::assertLocation((int) $grn['location_id']);
            $poiTouched = [];
            $receiptProducts = [];
            foreach ($grn['items'] as $item) {
                $receiptProducts[(int) $item['product_id']] = true;
                if (!empty($item['purchase_order_item_id'])) {
                    $poiId = (int) $item['purchase_order_item_id'];
                    $poi = DB::fetch(
                        'SELECT poi.*, p.name AS product_name FROM purchase_order_items poi
                         JOIN products p ON p.id = poi.product_id WHERE poi.id = ? FOR UPDATE',
                        [$poiId]
                    );
                    if (!$poi) {
                        throw new AppException('PO line not found', 422);
                    }
                    $this->assertReceiveQuantityAllowed(
                        $poi,
                        (float) $item['quantity'],
                        $id,
                        'post receipt'
                    );
                    $poiTouched[$poiId] = true;
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $batchId = null;
                $batchNo = trim((string) ($item['batch_no'] ?? ''));
                $expiry = $item['expiry_date'] ?? null;
                if ($batchNo === '' && $expiry) {
                    $prod = DB::fetch('SELECT track_batch FROM products WHERE id = ?', [(int) $item['product_id']]);
                    if ($prod && (int) ($prod['track_batch'] ?? 0) === 1) {
                        $batchNo = 'GRN-' . ($grn['grn_no'] ?? $id) . '-' . (int) $item['product_id'];
                    }
                }
                if ($batchNo !== '') {
                    $existing = DB::fetch('SELECT id FROM batches WHERE product_id = ? AND batch_no = ?', [$item['product_id'], $batchNo]);
                    $batchId = $existing
                        ? (int) $existing['id']
                        : DB::insert('batches', [
                            'company_id' => $grn['company_id'],
                            'product_id' => $item['product_id'],
                            'batch_no' => $batchNo,
                            'expiry_date' => $expiry,
                        ]);
                }
                $baseUnitCost = $this->receiptLineUnitCostBase(
                    (int) $item['product_id'],
                    (int) $item['unit_id'],
                    (float) ($item['unit_cost'] ?? 0)
                );
                $this->inventory->receiveStock([
                    'company_id' => $grn['company_id'],
                    'branch_id' => $grn['branch_id'],
                    'location_id' => $grn['location_id'],
                    'product_id' => $item['product_id'],
                    'batch_id' => $batchId,
                    'quantity' => $baseQty,
                    'unit_cost' => $baseUnitCost,
                    'reference_type' => 'goods_receipt',
                    'reference_id' => $id,
                    'reference_no' => $grn['grn_no'],
                    'user_id' => Context::userId(),
                ]);
            }
            DB::update('goods_receipts', [
                'status' => 'posted',
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            foreach (array_keys($poiTouched) as $poiId) {
                $this->syncPoLineQtyReceivedFromPostedGrns((int) $poiId);
            }
            $this->refreshPoReceiveStatus((int) $grn['purchase_order_id']);
            foreach (array_keys($receiptProducts) as $pid) {
                ProductService::syncCatalogCostFromWeightedWac((int) $pid, (int) $grn['company_id']);
            }
            // Stock is in → the supplier liability must exist too (AP rule).
            $this->postSupplierBillForOrder((int) $grn['purchase_order_id'], 'goods receipt ' . ($grn['grn_no'] ?? ''));
            AuditService::log('POST', 'goods_receipt', $id);
            return $this->getReceipt($id);
        });
    }

    public function createInvoice(array $data): array
    {
        AuthorizationService::requirePermission('purchases.invoice');
        return DB::transaction(function () use ($data) {
            $companyId = Context::companyId();
            $poId = !empty($data['purchase_order_id']) ? (int) $data['purchase_order_id'] : null;
            if ($poId) {
                $existing = DB::fetch(
                    "SELECT id, invoice_no, status FROM purchase_invoices
                     WHERE purchase_order_id = ? AND company_id = ? AND status <> 'void'
                     ORDER BY id DESC LIMIT 1",
                    [$poId, $companyId]
                );
                if ($existing) {
                    throw new AppException(
                        'This purchase order already has invoice ' . $existing['invoice_no']
                        . ' (' . $existing['status'] . '). Void it first to bill again.',
                        422
                    );
                }
            }
            $totals = $this->withDocDiscount($this->calcLines($data['items'] ?? [], false), $data);
            $docRef = DocReference::assertValue(
                'purchase_invoices',
                DocReference::fromPayload($data),
                null,
                'Reference',
                DocReference::isInternal($data)
            );
            $no = DocumentNumber::next($companyId, 'PI', 'PI-');
            $id = DB::insert('purchase_invoices', [
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                'supplier_id' => (int) $data['supplier_id'],
                'purchase_order_id' => $poId,
                'goods_receipt_id' => $data['goods_receipt_id'] ?? null,
                'invoice_no' => $no,
                'supplier_invoice_no' => $data['supplier_invoice_no'] ?? null,
                'invoice_date' => $data['date'] ?? date('Y-m-d'),
                'due_date' => $data['due_date'] ?? null,
                'status' => 'draft',
                'subtotal' => $totals['subtotal'],
                'tax_amount' => $totals['tax'],
                'discount_amount' => $totals['discount'],
                'total_amount' => $totals['total'],
                'paid_amount' => 0,
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
                'created_by' => Context::userId(),
            ]);
            foreach ($totals['items'] as $item) {
                DB::insert('purchase_invoice_items', array_merge($item, ['purchase_invoice_id' => $id]));
            }
            AuditService::log('CREATE', 'purchase_invoice', $id);
            return $this->getInvoice($id);
        });
    }

    public function updateDoc(string $kind, int $id, array $data): array
    {
        return match ($kind) {
            'requests' => $this->updateRequest($id, $data),
            'orders' => $this->updateOrder($id, $data),
            'invoices' => $this->updateInvoiceDraft($id, $data),
            'returns' => $this->updateReturnDraft($id, $data),
            default => throw new AppException('This document cannot be edited', 422),
        };
    }

    public function deleteDraft(string $kind, int $id): void
    {
        $map = [
            'requests' => ['purchase_requests', 'purchase_request_items', 'purchase_request_id', ['draft', 'pending']],
            'orders' => ['purchase_orders', 'purchase_order_items', 'purchase_order_id', ['draft', 'pending']],
            'receipts' => ['goods_receipts', 'goods_receipt_items', 'goods_receipt_id', ['draft']],
            'invoices' => ['purchase_invoices', 'purchase_invoice_items', 'purchase_invoice_id', ['draft']],
            'returns' => ['purchase_returns', 'purchase_return_items', 'purchase_return_id', ['draft']],
        ];
        if (!isset($map[$kind])) {
            throw new AppException('This document cannot be removed', 422);
        }
        [$table, $items, $fk, $ok] = $map[$kind];
        $row = $this->must($table, $id);
        if (!in_array($row['status'], $ok, true)) {
            throw new AppException('Only draft documents can be removed', 422);
        }
        DB::transaction(function () use ($table, $items, $fk, $id, $row) {
            DB::execute('DELETE FROM `' . $items . '` WHERE `' . $fk . '` = ?', [$id]);
            DB::execute('DELETE FROM `' . $table . '` WHERE id = ?', [$id]);
            AuditService::log('DELETE', $table, $id, $row, null);
        });
    }

    private function updateRequest(int $id, array $data): array
    {
        $row = $this->must('purchase_requests', $id);
        if (!in_array($row['status'], ['draft', 'pending'], true)) {
            throw new AppException('Only draft requests can be edited', 422);
        }
        if (empty($data['items'])) {
            throw new AppException('At least one line is required', 422);
        }
        return DB::transaction(function () use ($id, $data) {
            DB::update('purchase_requests', [
                'request_date' => $data['date'] ?? date('Y-m-d'),
                'notes' => $data['notes'] ?? null,
            ], 'id = ?', [$id]);
            DB::execute('DELETE FROM purchase_request_items WHERE purchase_request_id = ?', [$id]);
            foreach ($data['items'] as $item) {
                DB::insert('purchase_request_items', [
                    'purchase_request_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                    'notes' => $item['notes'] ?? null,
                ]);
            }
            AuditService::log('UPDATE', 'purchase_request', $id);
            return $this->getRequest($id);
        });
    }

    private function updateOrder(int $id, array $data): array
    {
        DocReference::ensureSchema();
        $po = $this->getOrder($id);
        if (!in_array($po['status'], ['draft', 'pending'], true)) {
            throw new AppException('Only draft orders can be edited', 422);
        }
        $refGiven = array_key_exists('doc_reference', $data) || array_key_exists('supplier_reference', $data);
        $docRef = DocReference::assertValue(
            'purchase_orders',
            $refGiven ? DocReference::fromPayload($data) : ($po['supplier_reference'] ?? null),
            $id
        );
        AuthorizationService::assertLocation((int) ($data['location_id'] ?? $po['location_id']));
        return DB::transaction(function () use ($id, $data, $po, $docRef) {
            $totals = $this->withDocDiscount($this->calcLines($data['items'] ?? [], false), $data);
            DB::update('purchase_orders', [
                'supplier_id' => (int) ($data['supplier_id'] ?? $po['supplier_id']),
                'location_id' => (int) ($data['location_id'] ?? $po['location_id']),
                'po_date' => $data['date'] ?? $po['po_date'],
                'subtotal' => $totals['subtotal'],
                'tax_amount' => $totals['tax'],
                'discount_amount' => $totals['discount'],
                'total_amount' => $totals['total'],
                'notes' => $data['notes'] ?? null,
                'supplier_reference' => $docRef,
            ], 'id = ?', [$id]);
            DB::execute('DELETE FROM purchase_order_items WHERE purchase_order_id = ?', [$id]);
            foreach ($totals['items'] as $item) {
                DB::insert('purchase_order_items', array_merge($item, ['purchase_order_id' => $id]));
            }
            AuditService::log('UPDATE', 'purchase_order', $id);
            return $this->getOrder($id);
        });
    }

    private function updateInvoiceDraft(int $id, array $data): array
    {
        $inv = $this->getInvoice($id);
        if ($inv['status'] !== 'draft') {
            throw new AppException('Only draft invoices can be edited', 422);
        }
        AuthorizationService::requirePermission('purchases.invoice');
        $refGiven = array_key_exists('doc_reference', $data) || array_key_exists('supplier_reference', $data);
        $docRef = DocReference::assertValue(
            'purchase_invoices',
            $refGiven ? DocReference::fromPayload($data) : ($inv['doc_reference'] ?? null),
            $id
        );
        return DB::transaction(function () use ($id, $data, $inv, $docRef) {
            $totals = $this->withDocDiscount($this->calcLines($data['items'] ?? [], false), $data);
            DB::update('purchase_invoices', [
                'supplier_id' => (int) ($data['supplier_id'] ?? $inv['supplier_id']),
                'purchase_order_id' => array_key_exists('purchase_order_id', $data)
                    ? (!empty($data['purchase_order_id']) ? (int) $data['purchase_order_id'] : null)
                    : $inv['purchase_order_id'],
                'supplier_invoice_no' => $data['supplier_invoice_no'] ?? $inv['supplier_invoice_no'],
                'invoice_date' => $data['date'] ?? $inv['invoice_date'],
                'due_date' => $data['due_date'] ?? $inv['due_date'],
                'subtotal' => $totals['subtotal'],
                'tax_amount' => $totals['tax'],
                'discount_amount' => $totals['discount'],
                'total_amount' => $totals['total'],
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
            ], 'id = ?', [$id]);
            DB::execute('DELETE FROM purchase_invoice_items WHERE purchase_invoice_id = ?', [$id]);
            foreach ($totals['items'] as $item) {
                DB::insert('purchase_invoice_items', array_merge($item, ['purchase_invoice_id' => $id]));
            }
            AuditService::log('UPDATE', 'purchase_invoice', $id);
            return $this->getInvoice($id);
        });
    }

    private function updateReturnDraft(int $id, array $data): array
    {
        DocReference::ensureSchema();
        $ret = $this->getReturn($id);
        if ($ret['status'] !== 'draft') {
            throw new AppException('Only draft returns can be edited', 422);
        }
        $refGiven = array_key_exists('doc_reference', $data) || array_key_exists('supplier_reference', $data);
        $docRef = DocReference::assertValue(
            'purchase_returns',
            $refGiven ? DocReference::fromPayload($data) : ($ret['doc_reference'] ?? null),
            $id
        );
        AuthorizationService::requirePermission('purchases.return');
        return DB::transaction(function () use ($id, $data, $ret, $docRef) {
            $total = 0;
            DB::execute('DELETE FROM purchase_return_items WHERE purchase_return_id = ?', [$id]);
            foreach ($data['items'] ?? [] as $item) {
                $lt = (float) $item['quantity'] * (float) $item['unit_cost'];
                $total += $lt;
                DB::insert('purchase_return_items', [
                    'purchase_return_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                    'unit_cost' => Money::round($item['unit_cost']),
                    'line_total' => Money::round($lt),
                ]);
            }
            $disc = (float) ($data['discount_amount'] ?? 0);
            $patch = [
                'supplier_id' => (int) ($data['supplier_id'] ?? $ret['supplier_id']),
                'location_id' => (int) ($data['location_id'] ?? $ret['location_id']),
                'return_date' => $data['date'] ?? $ret['return_date'],
                'total_amount' => Money::round($total - $disc),
                'notes' => $data['notes'] ?? null,
            ];
            if (array_key_exists('doc_reference', $data) || array_key_exists('supplier_reference', $data)) {
                $patch['doc_reference'] = $docRef;
            }
            DB::update('purchase_returns', $patch, 'id = ?', [$id]);
            AuditService::log('UPDATE', 'purchase_return', $id);
            return $this->getReturn($id);
        });
    }

    public function postInvoice(int $id, bool $opening = false): array
    {
        AuthorizationService::requirePermission('purchases.invoice');
        return DB::transaction(function () use ($id, $opening) {
            $inv = $this->getInvoice($id);
            $this->accounting->assertNotPosted($inv, 'Purchase invoice');
            $je = $this->accounting->postPurchaseInvoice($inv, $opening);
            DB::update('purchase_invoices', [
                'status' => 'posted',
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            $this->payments->refreshSupplierBalance((int) $inv['supplier_id']);
            AuditService::log('POST', 'purchase_invoice', $id);
            return $this->getInvoice($id);
        });
    }

    /**
     * ONE consistent AP rule for the whole system.
     *
     * The supplier liability is raised by the supplier bill (purchase invoice) for
     * the quantity that was actually received. Every path that puts stock in —
     * "Approve (stock & AP)", "Receive", or Create GRN + Post — calls this, so a
     * received purchase can never be missing from the supplier balance, supplier
     * statement, AP report, AP aging or the accounting ledger.
     *
     * Idempotent by design:
     *   • a PO that already has a non-void bill is never billed again (a draft bill
     *     is posted, a posted bill is left untouched);
     *   • only received quantities are billed, never ordered quantities;
     *   • re-posting a receipt cannot create a second liability.
     */
    public function postSupplierBillForOrder(int $poId, string $origin = 'goods receipt'): ?array
    {
        $po = $this->getOrder($poId);
        $existing = DB::fetch(
            "SELECT id, status, invoice_no FROM purchase_invoices
              WHERE purchase_order_id = ? AND company_id = ? AND status <> 'void'
              ORDER BY id DESC LIMIT 1",
            [$poId, Context::companyId()]
        );
        if ($existing && ($existing['status'] ?? '') === 'draft') {
            return $this->postInvoice((int) $existing['id']);
        }
        $items = $this->unbilledLineItemsForPo($poId);
        if (!$items) {
            return null;
        }
        $hasPostedBill = $existing && in_array($existing['status'] ?? '', ['posted', 'paid', 'partial'], true);
        $notePrefix = $hasPostedBill ? 'Additional received · ' : 'Received value · ';
        $inv = $this->createInternalSupplierBill([
            'branch_id' => $po['branch_id'],
            'supplier_id' => $po['supplier_id'],
            'purchase_order_id' => $poId,
            'date' => $po['po_date'] ?? date('Y-m-d'),
            'discount_amount' => $hasPostedBill ? 0 : ($po['discount_amount'] ?? 0),
            'notes' => $notePrefix . ($po['po_no'] ?? ('PO #' . $poId)) . ' (' . $origin . ')',
            '_internal' => true,
        ], $items);
        return $this->postInvoice((int) $inv['id']);
    }

    /**
     * PO ↔ GRN ↔ PI reconciliation (line-level billable qty, duplicate GRN flags).
     * Supplier statement / AP only move on posted PIs; this is the safe gate before auto-billing.
     */
    public function receivingBillingReconciliation(?int $supplierId = null, ?int $poId = null): array
    {
        $params = [Context::companyId()];
        $and = '';
        if ($poId) {
            $and .= ' AND po.id = ?';
            $params[] = $poId;
        }
        if ($supplierId) {
            $and .= ' AND po.supplier_id = ?';
            $params[] = $supplierId;
        }
        $rows = DB::fetchAll(
            'SELECT po.id, po.po_no, po.status, po.supplier_id, s.name supplier_name, po.po_date,
                    po.total_amount ordered_value,
                    IFNULL(r.received_value, 0) received_value,
                    IFNULL(b.billed_value, 0) billed_value,
                    IFNULL(r.received_value, 0) - IFNULL(b.billed_value, 0) header_unbilled_value
             FROM purchase_orders po
             LEFT JOIN suppliers s ON s.id = po.supplier_id
             LEFT JOIN (
               SELECT gr.purchase_order_id, SUM(gri.quantity * gri.unit_cost) received_value
               FROM goods_receipts gr
               JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id
               WHERE gr.status = "posted"
               GROUP BY gr.purchase_order_id
             ) r ON r.purchase_order_id = po.id
             LEFT JOIN (
               SELECT pi.purchase_order_id, SUM(pi.total_amount) billed_value
               FROM purchase_invoices pi
               WHERE pi.status IN ("posted","partial","paid")
               GROUP BY pi.purchase_order_id
             ) b ON b.purchase_order_id = po.id
             WHERE po.company_id = ?' . $and . '
             HAVING received_value > 0.0001 OR billed_value > 0.0001
             ORDER BY (received_value - billed_value) DESC, po.id DESC',
            $params
        );
        $out = [];
        foreach ($rows as $row) {
            $out[] = array_merge($row, $this->assessPoReceivingBilling((int) $row['id'], $row));
        }
        return $out;
    }

    /**
     * Posted GRN qty/value minus qty already on supplier bills — not raw GRN count.
     */
    public function unbilledReceived(?int $poId = null): array
    {
        return array_values(array_filter(
            $this->receivingBillingReconciliation(null, $poId),
            static fn (array $row): bool => ((float) ($row['billable_value'] ?? 0)) > 0.0001
        ));
    }

    /** @param array{received_value?:mixed,billed_value?:mixed,header_unbilled_value?:mixed} $header */
    private function assessPoReceivingBilling(int $poId, array $header = []): array
    {
        $companyId = Context::companyId();
        $receivedValue = Money::round((float) ($header['received_value'] ?? 0));
        $billedValue = Money::round((float) ($header['billed_value'] ?? 0));
        $headerUnbilled = Money::round((float) ($header['header_unbilled_value'] ?? ($receivedValue - $billedValue)));

        $grns = DB::fetchAll(
            'SELECT id, grn_no FROM goods_receipts
             WHERE purchase_order_id = ? AND company_id = ? AND status = "posted"
             ORDER BY id',
            [$poId, $companyId]
        );
        $grnCount = count($grns);
        $piPostedCount = (int) (DB::fetch(
            'SELECT COUNT(*) n FROM purchase_invoices
             WHERE purchase_order_id = ? AND company_id = ? AND status IN ("posted","partial","paid")',
            [$poId, $companyId]
        )['n'] ?? 0);

        $exceptions = [];
        $po = $this->getOrder($poId);
        foreach ($po['items'] as $line) {
            if (empty($line['id'])) {
                continue;
            }
            $ordered = (float) $line['quantity'];
            $received = $this->getPostedReceivedQtyForPoLine((int) $line['id']);
            if ($received > $ordered + 0.0001) {
                $exceptions[] = [
                    'code' => 'over_received',
                    'message' => 'Received quantity exceeds ordered on a PO line',
                    'purchase_order_item_id' => (int) $line['id'],
                ];
            }
        }

        if ($grnCount >= 2) {
            $lineSignatures = [];
            $totalAmounts = [];
            foreach ($grns as $g) {
                $gid = (int) $g['id'];
                $lines = DB::fetchAll(
                    'SELECT product_id, unit_id, quantity, unit_cost
                     FROM goods_receipt_items WHERE goods_receipt_id = ?
                     ORDER BY product_id, unit_id, quantity, unit_cost',
                    [$gid]
                );
                $sigParts = [];
                foreach ($lines as $l) {
                    $sigParts[] = (int) $l['product_id'] . ':'
                        . (int) $l['unit_id'] . ':'
                        . Money::round((float) $l['quantity']) . ':'
                        . Money::round((float) $l['unit_cost']);
                }
                $sig = implode('|', $sigParts);
                if ($sig !== '' && isset($lineSignatures[$sig])) {
                    $exceptions[] = [
                        'code' => 'duplicate_grn_suspect',
                        'message' => 'Two posted GRNs have identical lines — review before billing',
                        'grn_ids' => [$lineSignatures[$sig], $gid],
                    ];
                } elseif ($sig !== '') {
                    $lineSignatures[$sig] = $gid;
                }
                $total = Money::round((float) (DB::fetch(
                    'SELECT SUM(quantity * unit_cost) t FROM goods_receipt_items WHERE goods_receipt_id = ?',
                    [$gid]
                )['t'] ?? 0));
                if (isset($totalAmounts[$total])) {
                    $exceptions[] = [
                        'code' => 'duplicate_grn_total_suspect',
                        'message' => 'Multiple posted GRNs share the same total — review before billing',
                    ];
                }
                $totalAmounts[$total] = true;
            }
        }

        $billLines = $this->unbilledLineItemsForPo($poId);
        $billableValue = 0.0;
        foreach ($billLines as $bl) {
            $billableValue += (float) $bl['quantity'] * (float) $bl['unit_cost'];
        }
        $billableValue = Money::round($billableValue);

        if ($headerUnbilled > 0.05 && $billableValue <= 0.0001) {
            $exceptions[] = [
                'code' => 'unbilled_mismatch',
                'message' => 'Receipt value is not billed but no billable lines could be built — check GRN ↔ PO links',
            ];
        }
        if ($billedValue > $receivedValue + 0.05) {
            $exceptions[] = [
                'code' => 'over_billed',
                'message' => 'Posted supplier bills exceed posted receipt value',
            ];
        }

        $exceptions = $this->uniqueBillingExceptions($exceptions);
        $hasExceptions = $exceptions !== [];

        if ($receivedValue <= 0.0001) {
            $billingStatus = 'no_receipt';
        } elseif ($hasExceptions) {
            $billingStatus = 'exception';
        } elseif ($billableValue <= 0.0001 && $billedValue >= $receivedValue - 0.0001) {
            $billingStatus = 'fully_billed';
        } elseif ($billedValue > 0.0001 && $billableValue > 0.0001) {
            $billingStatus = 'partially_billed';
        } elseif ($billableValue > 0.0001) {
            $billingStatus = 'received_unbilled';
        } elseif ($billedValue > 0.0001) {
            $billingStatus = 'received_billed';
        } else {
            $billingStatus = 'no_receipt';
        }

        $canAutoBill = $billableValue > 0.0001 && !$hasExceptions;

        return [
            'grn_count' => $grnCount,
            'pi_posted_count' => $piPostedCount,
            'billable_value' => $billableValue,
            'unbilled_value' => $billableValue,
            'header_unbilled_value' => $headerUnbilled,
            'billing_status' => $billingStatus,
            'billing_status_label' => $this->receivingBillingStatusLabel($billingStatus),
            'can_auto_bill' => $canAutoBill,
            'exceptions' => $exceptions,
        ];
    }

    /** @param list<array<string,mixed>> $exceptions */
    private function uniqueBillingExceptions(array $exceptions): array
    {
        $seen = [];
        $out = [];
        foreach ($exceptions as $ex) {
            $key = ($ex['code'] ?? '') . '|' . ($ex['message'] ?? '');
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $out[] = $ex;
        }
        return $out;
    }

    private function receivingBillingStatusLabel(string $status): string
    {
        return match ($status) {
            'received_billed' => 'Received + billed',
            'received_unbilled' => 'Received + unbilled',
            'partially_billed' => 'Partially billed',
            'fully_billed' => 'Fully billed',
            'exception' => 'Duplicate / exception',
            default => 'No posted receipt',
        };
    }

    /** Lines of a purchase order that were received on a posted GRN. */
    private function receivedLineItems(array $po): array
    {
        return $this->unbilledLineItemsForPo((int) $po['id']);
    }

    /**
     * Received qty on posted GRNs minus qty already on non-void supplier bills for this PO.
     */
    private function unbilledLineItemsForPo(int $poId): array
    {
        $po = $this->getOrder($poId);
        $companyId = Context::companyId();
        $items = [];
        $seen = [];
        foreach ($po['items'] as $row) {
            if (empty($row['id'])) {
                continue;
            }
            $received = $this->getPostedReceivedQtyForPoLine((int) $row['id']);
            $billed = (float) (DB::fetch(
                'SELECT IFNULL(SUM(pii.quantity), 0) q
                 FROM purchase_invoice_items pii
                 JOIN purchase_invoices pi ON pi.id = pii.purchase_invoice_id
                 WHERE pi.purchase_order_id = ? AND pi.company_id = ? AND pi.status <> ?
                   AND pii.product_id = ? AND pii.unit_id = ?',
                [$poId, $companyId, 'void', (int) $row['product_id'], (int) $row['unit_id']]
            )['q'] ?? 0);
            $open = Money::round($received - $billed);
            if ($open <= 0.0001) {
                continue;
            }
            $key = (int) $row['product_id'] . ':' . (int) $row['unit_id'];
            $seen[$key] = true;
            $items[] = [
                'product_id' => (int) $row['product_id'],
                'unit_id' => (int) $row['unit_id'],
                'quantity' => $open,
                'unit_cost' => $row['unit_cost'],
                'tax_rate' => $row['tax_rate'] ?? 0,
                'discount_amount' => 0,
            ];
        }
        $orphans = DB::fetchAll(
            'SELECT gri.product_id, gri.unit_id,
                    SUM(gri.quantity) received_qty,
                    MAX(gri.unit_cost) unit_cost
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE gr.status = "posted" AND gr.purchase_order_id = ?
               AND (gri.purchase_order_item_id IS NULL OR gri.purchase_order_item_id = 0)
             GROUP BY gri.product_id, gri.unit_id',
            [$poId]
        );
        foreach ($orphans as $orphan) {
            $pid = (int) $orphan['product_id'];
            $uid = (int) $orphan['unit_id'];
            $key = $pid . ':' . $uid;
            if (!empty($seen[$key])) {
                continue;
            }
            $received = (float) ($orphan['received_qty'] ?? 0);
            $billed = (float) (DB::fetch(
                'SELECT IFNULL(SUM(pii.quantity), 0) q
                 FROM purchase_invoice_items pii
                 JOIN purchase_invoices pi ON pi.id = pii.purchase_invoice_id
                 WHERE pi.purchase_order_id = ? AND pi.company_id = ? AND pi.status <> ?
                   AND pii.product_id = ? AND pii.unit_id = ?',
                [$poId, $companyId, 'void', $pid, $uid]
            )['q'] ?? 0);
            $open = Money::round($received - $billed);
            if ($open <= 0.0001) {
                continue;
            }
            $items[] = [
                'product_id' => $pid,
                'unit_id' => $uid,
                'quantity' => $open,
                'unit_cost' => (float) ($orphan['unit_cost'] ?? 0),
                'tax_rate' => 0,
                'discount_amount' => 0,
            ];
        }
        return $items;
    }

    /**
     * System generated supplier bill (no reference prompt, no user permission —
     * exactly like the POS/approval generated documents). Only reached through
     * postSupplierBillForOrder().
     */
    private function createInternalSupplierBill(array $data, array $items): array
    {
        DocReference::ensureSchema();
        $companyId = Context::companyId();
        $data['_internal'] = true;
        $docRef = DocReference::assertValue(
            'purchase_invoices',
            DocReference::fromPayload($data),
            null,
            'Reference',
            DocReference::isInternal($data)
        );
        $totals = $this->withDocDiscount($this->calcLines($items, false), $data);
        $no = DocumentNumber::next($companyId, 'PI', 'PI-');
        $id = DB::insert('purchase_invoices', [
            'company_id' => $companyId,
            'branch_id' => (int) $data['branch_id'],
            'supplier_id' => (int) $data['supplier_id'],
            'purchase_order_id' => $data['purchase_order_id'] ?? null,
            'goods_receipt_id' => $data['goods_receipt_id'] ?? null,
            'invoice_no' => $no,
            'supplier_invoice_no' => null,
            'invoice_date' => $data['date'] ?? date('Y-m-d'),
            'due_date' => $data['due_date'] ?? null,
            'status' => 'draft',
            'subtotal' => $totals['subtotal'],
            'tax_amount' => $totals['tax'],
            'discount_amount' => $totals['discount'],
            'total_amount' => $totals['total'],
            'paid_amount' => 0,
            'notes' => $data['notes'] ?? null,
            'doc_reference' => $docRef,
            'created_by' => Context::userId(),
        ]);
        foreach ($totals['items'] as $item) {
            DB::insert('purchase_invoice_items', array_merge($item, ['purchase_invoice_id' => $id]));
        }
        AuditService::log('CREATE', 'purchase_invoice', $id, null, [
            'auto' => true,
            'reason' => $data['notes'] ?? null,
        ]);
        return $this->getInvoice($id);
    }

    public function createReturn(array $data): array
    {
        AuthorizationService::requirePermission('purchases.return');
        DocReference::ensureSchema();
        $docRef = DocReference::assertValue(
            'purchase_returns',
            DocReference::fromPayload($data),
            null,
            'Reference',
            DocReference::isInternal($data)
        );
        return DB::transaction(function () use ($data, $docRef) {
            $companyId = Context::companyId();
            AuthorizationService::assertLocation((int) $data['location_id']);
            $total = 0;
            $no = DocumentNumber::next($companyId, 'PRT', 'PRT-');
            $id = DB::insert('purchase_returns', [
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                'location_id' => (int) $data['location_id'],
                'supplier_id' => (int) $data['supplier_id'],
                'purchase_invoice_id' => $data['purchase_invoice_id'] ?? null,
                'return_no' => $no,
                'return_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'total_amount' => 0,
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
                'created_by' => Context::userId(),
            ]);
            foreach ($data['items'] as $item) {
                $lt = (float) $item['quantity'] * (float) $item['unit_cost'];
                $total += $lt;
                DB::insert('purchase_return_items', [
                    'purchase_return_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                    'unit_cost' => Money::round($item['unit_cost']),
                    'line_total' => Money::round($lt),
                ]);
            }
            $disc = (float) ($data['discount_amount'] ?? 0);
            if ($disc < 0) {
                throw new AppException('Discount cannot be negative', 422);
            }
            if ($disc > $total + 0.0001) {
                throw new AppException('Discount cannot exceed subtotal', 422);
            }
            DB::update('purchase_returns', [
                'total_amount' => Money::round($total - $disc),
                'notes' => $disc > 0
                    ? trim(($data['notes'] ?? '') . "\nDiscount: " . Money::round($disc))
                    : ($data['notes'] ?? null),
            ], 'id = ?', [$id]);
            return $this->getReturn($id);
        });
    }

    public function postReturn(int $id): array
    {
        AuthorizationService::requirePermission('purchases.return');
        return DB::transaction(function () use ($id) {
            $ret = $this->getReturn($id);
            if ($ret['status'] === 'posted') {
                throw new AppException('Return already posted', 422);
            }
            $inventoryCredit = 0.0;
            foreach ($ret['items'] as $item) {
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $out = $this->inventory->issueStock([
                    'company_id' => $ret['company_id'],
                    'branch_id' => $ret['branch_id'],
                    'location_id' => $ret['location_id'],
                    'product_id' => $item['product_id'],
                    'quantity' => $baseQty,
                    'reference_type' => 'purchase_return',
                    'reference_id' => $id,
                    'reference_no' => $ret['return_no'],
                    'txn_type' => 'purchase_return',
                ]);
                $inventoryCredit += (float) ($out['unit_cost'] ?? 0) * $baseQty;
            }
            $inventoryCredit = Money::round($inventoryCredit);
            $ap = $this->accounting->accountBySubtype((int) $ret['company_id'], 'ap');
            $inv = $this->accounting->accountBySubtype((int) $ret['company_id'], 'inventory');
            $this->accounting->ensureJournalLink('purchase_returns');
            $jeLines = [
                ['account_id' => $ap['id'], 'debit' => $ret['total_amount'], 'credit' => 0],
                ['account_id' => $inv['id'], 'debit' => 0, 'credit' => $inventoryCredit],
            ];
            $bookDiff = Money::round((float) $ret['total_amount'] - $inventoryCredit);
            if (abs($bookDiff) > 0.01) {
                $cogsAcc = $this->accounting->accountBySubtype((int) $ret['company_id'], 'cogs');
                if ($bookDiff > 0) {
                    $jeLines[] = ['account_id' => $cogsAcc['id'], 'debit' => 0, 'credit' => $bookDiff];
                } else {
                    $jeLines[] = ['account_id' => $cogsAcc['id'], 'debit' => abs($bookDiff), 'credit' => 0];
                }
            }
            $je = $this->accounting->postJournal([
                'company_id' => $ret['company_id'],
                'branch_id' => $ret['branch_id'],
                'entry_date' => $ret['return_date'],
                'reference_type' => 'purchase_return',
                'reference_id' => $id,
                'reference_no' => $ret['return_no'],
                'memo' => 'Purchase return ' . $ret['return_no'],
            ], $jeLines);
            DB::update('purchase_returns', [
                'status' => 'posted',
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            if (!empty($ret['supplier_id'])) {
                $this->payments->refreshSupplierBalance((int) $ret['supplier_id']);
            }
            AuditService::log('POST', 'purchase_return', $id);
            return $this->getReturn($id);
        });
    }

    /** Reverse the posted journal only; invoice status and payments stay unchanged. */
    public function reverseInvoiceBooks(int $id): array
    {
        AuthorizationService::requirePermission('purchases.invoice');
        throw new AppException(self::POSTED_INVOICE_LOCKED_MSG, 422);
        return DB::transaction(function () use ($id) {
            $inv = $this->getInvoice($id);
            if (($inv['status'] ?? '') === 'void') {
                throw new AppException('Invoice is voided', 422);
            }
            if (!in_array($inv['status'], ['posted', 'paid', 'partial'], true)) {
                throw new AppException('Only posted invoices can have books reversed', 422);
            }
            if ((float) ($inv['paid_amount'] ?? 0) > 0.0001) {
                throw new AppException('Cannot reverse books while payments are allocated. Void the invoice instead.', 422);
            }
            $jeId = !empty($inv['journal_entry_id']) ? (int) $inv['journal_entry_id'] : null;
            if (!$jeId) {
                throw new AppException('Invoice has no posted journal to reverse', 422);
            }
            $je = DB::fetch('SELECT id, status, reversed_by_id FROM journal_entries WHERE id = ?', [$jeId]);
            if (!$je || ($je['status'] ?? '') !== 'posted') {
                throw new AppException('Invoice journal is already reversed or not posted', 422);
            }
            $this->accounting->reverseIfPosted($jeId, 'Reverse books ' . $inv['invoice_no']);
            $this->payments->refreshSupplierBalance((int) $inv['supplier_id']);
            AuditService::log('REVERSE_BOOKS', 'purchase_invoice', $id, $inv);
            return $this->getInvoice($id);
        });
    }

    public function voidInvoice(int $id): array
    {
        AuthorizationService::requirePermission('purchases.invoice');
        throw new AppException(self::POSTED_INVOICE_LOCKED_MSG, 422);
        return DB::transaction(function () use ($id) {
            $inv = $this->getInvoice($id);
            if (($inv['status'] ?? '') === 'void') {
                throw new AppException('Invoice already voided', 422);
            }
            if (!in_array($inv['status'], ['posted', 'paid', 'partial'], true)) {
                throw new AppException('Only posted invoices can be voided', 422);
            }
            $allocs = DB::fetchAll('SELECT DISTINCT payment_id FROM payment_allocations WHERE purchase_invoice_id = ?', [$id]);
            foreach ($allocs as $a) {
                $this->payments->voidPayment((int) $a['payment_id']);
            }
            $this->accounting->reverseIfPosted(!empty($inv['journal_entry_id']) ? (int) $inv['journal_entry_id'] : null, 'Void purchase invoice ' . $inv['invoice_no']);
            DB::update('purchase_invoices', ['status' => 'void', 'paid_amount' => 0], 'id = ?', [$id]);
            $this->payments->refreshSupplierBalance((int) $inv['supplier_id']);
            AuditService::log('VOID', 'purchase_invoice', $id, $inv, ['status' => 'void']);
            return $this->getInvoice($id);
        });
    }

    public function voidReturn(int $id): array
    {
        AuthorizationService::requirePermission('purchases.return');
        throw new AppException(self::POSTED_RETURN_LOCKED_MSG, 422);
        return DB::transaction(function () use ($id) {
            $ret = $this->getReturn($id);
            if (($ret['status'] ?? '') === 'void') {
                throw new AppException('Return already voided', 422);
            }
            if ($ret['status'] !== 'posted') {
                throw new AppException('Only posted returns can be voided', 422);
            }
            // Find source PO before restocking
            $poId = null;
            if (!empty($ret['purchase_invoice_id'])) {
                $inv = DB::fetch('SELECT purchase_order_id FROM purchase_invoices WHERE id = ?', [(int) $ret['purchase_invoice_id']]);
                $poId = $inv ? (int) ($inv['purchase_order_id'] ?? 0) : 0;
            }
            if (!$poId && preg_match('/Return from\s+(PO-\S+)/i', (string) ($ret['notes'] ?? ''), $m)) {
                $poRow = DB::fetch(
                    'SELECT id FROM purchase_orders WHERE po_no = ? AND company_id = ?',
                    [$m[1], Context::companyId()]
                );
                $poId = $poRow ? (int) $poRow['id'] : 0;
            }
            // Block void when PO was re-received after this return (would double stock / qty)
            if ($poId > 0) {
                $this->ensureQtyReturned();
                foreach ($ret['items'] as $item) {
                    $poi = DB::fetch(
                        'SELECT id, quantity, qty_received, qty_returned, qty_short FROM purchase_order_items
                         WHERE purchase_order_id = ? AND product_id = ? FOR UPDATE',
                        [$poId, (int) $item['product_id']]
                    );
                    if (!$poi) {
                        continue;
                    }
                    // Only block void if PO was re-received beyond ordered (Increase after return)
                    if ((float) ($poi['qty_received'] ?? 0) > (float) $poi['quantity'] + 0.0001) {
                        throw new AppException(
                            'Cannot void this return: this PO was received again after the return (Increase stock), '
                            . 'so voiding would double stock. Leave the return as posted.',
                            422
                        );
                    }
                }
            }
            foreach ($ret['items'] as $item) {
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $this->inventory->receiveStock([
                    'company_id' => $ret['company_id'],
                    'branch_id' => $ret['branch_id'],
                    'location_id' => $ret['location_id'],
                    'product_id' => $item['product_id'],
                    'quantity' => $baseQty,
                    'unit_cost' => $item['unit_cost'],
                    'reference_type' => 'purchase_return',
                    'reference_id' => $id,
                    'reference_no' => $ret['return_no'],
                    'txn_type' => 'purchase_return_void',
                ]);
            }
            $this->accounting->reverseIfPosted(!empty($ret['journal_entry_id']) ? (int) $ret['journal_entry_id'] : null, 'Void purchase return ' . $ret['return_no']);
            DB::update('purchase_returns', ['status' => 'void'], 'id = ?', [$id]);
            if ($poId > 0) {
                foreach ($ret['items'] as $item) {
                    $poi = DB::fetch(
                        'SELECT id, qty_returned FROM purchase_order_items
                         WHERE purchase_order_id = ? AND product_id = ? FOR UPDATE',
                        [$poId, (int) $item['product_id']]
                    );
                    if (!$poi) {
                        continue;
                    }
                    $next = max(0.0, (float) ($poi['qty_returned'] ?? 0) - (float) $item['quantity']);
                    DB::update('purchase_order_items', ['qty_returned' => Money::round($next)], 'id = ?', [(int) $poi['id']]);
                }
                $this->refreshPoReceiveStatus($poId);
            }
            if (!empty($ret['supplier_id'])) {
                $this->payments->refreshSupplierBalance((int) $ret['supplier_id']);
            }
            AuditService::log('VOID', 'purchase_return', $id, $ret, ['status' => 'void']);
            return $this->getReturn($id);
        });
    }

    public function getOrder(int $id): array
    {
        $this->ensureQtyReturned();
        $this->ensureQtyShort();
        DocReference::ensureSchema();
        $row = $this->attachSupplier($this->must('purchase_orders', $id));
        $items = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM purchase_order_items i JOIN products p ON p.id = i.product_id WHERE purchase_order_id = ?',
            [$id]
        );
        foreach ($items as &$item) {
            $posted = $this->getPostedReceivedQtyForPoLine((int) $item['id']);
            $draft = $this->poLineDraftReserved((int) $item['id']);
            $item['qty_posted_grn'] = Money::round($posted);
            $item['qty_remaining_to_receive'] = Money::round($this->poLineRemainingForReceive($item));
            $item['qty_draft_grn_reserved'] = Money::round($draft);
        }
        unset($item);
        $row['items'] = $items;
        return $row;
    }

    public function getReceipt(int $id): array
    {
        $row = $this->attachSupplier($this->must('goods_receipts', $id));
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM goods_receipt_items i JOIN products p ON p.id = i.product_id WHERE goods_receipt_id = ?',
            [$id]
        );
        return $row;
    }

    public function getInvoice(int $id): array
    {
        $row = $this->attachSupplier($this->must('purchase_invoices', $id));
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM purchase_invoice_items i JOIN products p ON p.id = i.product_id WHERE purchase_invoice_id = ?',
            [$id]
        );
        if (!empty($row['purchase_order_id'])) {
            $po = DB::fetch('SELECT po_no FROM purchase_orders WHERE id = ?', [(int) $row['purchase_order_id']]);
            $row['po_no'] = $po['po_no'] ?? '';
        }
        return $row;
    }

    public function getRequest(int $id): array
    {
        $row = $this->must('purchase_requests', $id);
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM purchase_request_items i JOIN products p ON p.id = i.product_id WHERE purchase_request_id = ?',
            [$id]
        );
        return $row;
    }

    public function getReturn(int $id): array
    {
        $row = $this->attachSupplier($this->must('purchase_returns', $id));
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM purchase_return_items i JOIN products p ON p.id = i.product_id WHERE purchase_return_id = ?',
            [$id]
        );
        return $row;
    }

    private function refreshPoReceiveStatus(int $poId): void
    {
        $this->ensureQtyReturned();
        $this->ensureQtyShort();
        $items = DB::fetchAll(
            'SELECT quantity, qty_received, qty_returned, qty_short FROM purchase_order_items WHERE purchase_order_id = ?',
            [$poId]
        );
        $all = true;
        $any = false;
        foreach ($items as $i) {
            $got = (float) ($i['qty_received'] ?? 0);
            $short = (float) ($i['qty_short'] ?? 0);
            if ($got > 0.0001 || $short > 0.0001) {
                $any = true;
            }
            if ($got + $short + 0.0001 < (float) $i['quantity']) {
                $all = false;
            }
        }
        DB::update('purchase_orders', ['status' => $all ? 'received' : ($any ? 'partial' : 'approved')], 'id = ?', [$poId]);
    }

    private function withDocDiscount(array $totals, array $data): array
    {
        $disc = array_key_exists('discount_amount', $data) && $data['discount_amount'] !== '' && $data['discount_amount'] !== null
            ? (float) $data['discount_amount']
            : (float) $totals['discount'];
        if ($disc < 0) {
            throw new AppException('Discount cannot be negative', 422);
        }
        if ($disc > (float) $totals['subtotal'] + 0.0001) {
            throw new AppException('Discount cannot exceed subtotal', 422);
        }
        $totals['discount'] = Money::round($disc);
        $totals['total'] = Money::round((float) $totals['subtotal'] - $disc + (float) $totals['tax']);
        return $totals;
    }

    private function attachSupplier(array $row): array
    {
        if (!empty($row['supplier_id'])) {
            $s = DB::fetch('SELECT name, code, phone, address, city FROM suppliers WHERE id = ?', [$row['supplier_id']]) ?: [];
            $row['supplier_name'] = $s['name'] ?? '';
            $row['supplier_code'] = $s['code'] ?? '';
            $row['supplier_phone'] = $s['phone'] ?? '';
            $row['supplier_address'] = $s['address'] ?? '';
            $row['supplier_city'] = $s['city'] ?? '';
        }
        return $row;
    }

    private function calcLines(array $items, bool $isSale): array
    {
        if (!$items) {
            throw new AppException('At least one line is required', 422);
        }
        $subtotal = 0;
        $tax = 0;
        $discount = 0;
        $out = [];
        foreach ($items as $item) {
            $qty = (float) $item['quantity'];
            if ($qty <= 0) {
                throw new AppException('Line quantity must be greater than zero', 422);
            }
            $price = (float) ($isSale ? ($item['unit_price'] ?? 0) : ($item['unit_cost'] ?? 0));
            $disc = (float) ($item['discount_amount'] ?? 0);
            $rate = (float) ($item['tax_rate'] ?? 0);
            $base = ($qty * $price) - $disc;
            $taxAmt = $base * ($rate / 100);
            $line = $base + $taxAmt;
            $subtotal += $qty * $price;
            $tax += $taxAmt;
            $discount += $disc;
            $row = [
                'product_id' => (int) $item['product_id'],
                'unit_id' => (int) $item['unit_id'],
                'quantity' => Money::round($qty),
                'tax_rate' => Money::round($rate),
                'discount_amount' => Money::round($disc),
                'line_total' => Money::round($line),
            ];
            if ($isSale) {
                $row['unit_price'] = Money::round($price);
            } else {
                $row['unit_cost'] = Money::round($price);
            }
            $out[] = $row;
        }
        return [
            'items' => $out,
            'subtotal' => Money::round($subtotal),
            'tax' => Money::round($tax),
            'discount' => Money::round($discount),
            'total' => Money::round($subtotal - $discount + $tax),
        ];
    }

    private function createHeaderItems(string $table, string $itemTable, string $fk, array $data, string $seq, string $prefix, array $header, callable $mapItem, string $noCol): array
    {
        return DB::transaction(function () use ($table, $itemTable, $fk, $data, $seq, $prefix, $header, $mapItem, $noCol) {
            $companyId = Context::companyId();
            AuthorizationService::assertBranch((int) $data['branch_id']);
            if (empty($data['items'])) {
                throw new AppException('At least one line is required', 422);
            }
            $no = DocumentNumber::next($companyId, $seq, $prefix);
            $header = array_merge(['company_id' => $companyId, $noCol => $no], $header);
            $id = DB::insert($table, $header);
            foreach ($data['items'] as $item) {
                DB::insert($itemTable, array_merge($mapItem($item), [$fk => $id]));
            }
            AuditService::log('CREATE', $table, $id);
            $row = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ?', [$id]);
            $row['items'] = DB::fetchAll('SELECT * FROM `' . $itemTable . '` WHERE `' . $fk . '` = ?', [$id]);
            return $row;
        });
    }

    private function setStatus(string $table, int $id, array $from, string $to, string $action): array
    {
        $row = $this->must($table, $id);
        if (!in_array($row['status'], $from, true)) {
            throw new AppException('Invalid status transition', 422);
        }
        DB::update($table, ['status' => $to], 'id = ?', [$id]);
        AuditService::log($action, $table, $id, $row, ['status' => $to]);
        return DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ?', [$id]);
    }

    private function must(string $table, int $id): array
    {
        $row = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Record not found', 404);
        }
        if (!empty($row['branch_id'])) {
            AuthorizationService::assertBranch((int) $row['branch_id']);
        }
        return $row;
    }

    /** Line unit cost → base unit cost for GRN / PO approve (InventoryService::baseUnitCost). */
    private function receiptLineUnitCostBase(int $productId, int $unitId, float $unitCost): float
    {
        if (method_exists($this->inventory, 'baseUnitCost')) {
            return $this->inventory->baseUnitCost($productId, $unitId, $unitCost);
        }
        $unitCost = (float) $unitCost;
        if ($unitCost <= 0) {
            return 0.0;
        }
        $product = DB::fetch('SELECT id, unit_id FROM products WHERE id = ?', [$productId]);
        if (!$product) {
            return Money::round($unitCost);
        }
        $baseId = (int) $product['unit_id'];
        if ($unitId <= 0 || $unitId === $baseId) {
            return Money::round($unitCost);
        }
        $pu = DB::fetch('SELECT factor FROM product_units WHERE product_id = ? AND unit_id = ?', [$productId, $unitId]);
        if ($pu && (float) $pu['factor'] > 0) {
            return Money::round($unitCost / (float) $pu['factor']);
        }
        $conv = DB::fetch(
            'SELECT factor FROM unit_conversions WHERE from_unit_id = ? AND to_unit_id = ?',
            [$unitId, $baseId]
        );
        if ($conv && (float) $conv['factor'] > 0) {
            return Money::round($unitCost / (float) $conv['factor']);
        }
        return Money::round($unitCost);
    }
}
