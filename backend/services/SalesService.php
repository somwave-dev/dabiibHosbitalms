<?php

class SalesService
{
    private const POSTED_INVOICE_LOCKED_MSG = 'Posted invoices cannot be voided or reversed to draft. Record a sales return (credit note) to adjust.';

    private const POSTED_RETURN_LOCKED_MSG = 'Posted returns cannot be voided or reversed. Contact your administrator if a correction is required.';

    private InventoryService $inventory;
    private AccountingService $accounting;
    private PaymentService $payments;

    public function __construct()
    {
        $this->inventory = new InventoryService();
        $this->accounting = new AccountingService();
        $this->payments = new PaymentService();
    }

    /** Ensures return-related columns exist (safe on older DBs). Call before reports that read return COGS. */
    public static function touchReturnSchema(): void
    {
        self::ensureSalesReturnExtensions();
    }

    public static function hasCogsReversalColumn(): bool
    {
        self::touchReturnSchema();
        return self::columnExists('sales_returns', 'cogs_reversal_amount');
    }

    private static function columnExists(string $table, string $column): bool
    {
        $row = DB::fetch(
            'SELECT 1 AS ok FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
            [$table, $column]
        );
        return !empty($row);
    }

    /** Optional columns for return restock flag and posted cash refund (safe on older DBs). */
    private static function ensureSalesReturnExtensions(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        $wanted = [
            ['sales_return_items', 'restock_to_inventory', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER line_total'],
            ['sales_returns', 'cash_refund_amount', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER total_amount'],
            ['sales_returns', 'refund_method', 'VARCHAR(20) DEFAULT NULL AFTER cash_refund_amount'],
            ['sales_returns', 'money_account_id', 'BIGINT UNSIGNED DEFAULT NULL AFTER refund_method'],
            // Exact amount this return took off the invoice's paid_amount, so a
            // reverse/void can put back precisely what the posting took away.
            ['sales_returns', 'paid_reduction_amount', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER money_account_id'],
            ['sales_returns', 'cogs_reversal_amount', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER cash_refund_amount'],
        ];
        $missing = [];
        foreach ($wanted as [$table, $col, $def]) {
            if (!DB::fetch("SHOW TABLES LIKE '" . str_replace("'", "''", $table) . "'")) {
                continue;
            }
            if (!self::columnExists($table, $col)) {
                $missing[] = [$table, $col, $def];
            }
        }
        if (!$missing) {
            // Nothing to migrate: running the DDL anyway would implicitly commit
            // whatever transaction the caller has open (MySQL/MariaDB).
            return;
        }
        foreach ($missing as [$table, $col, $def]) {
            if (self::columnExists($table, $col)) {
                continue;
            }
            // Placement variants: AFTER <col> fails when that neighbour is absent
            // on an older schema, so fall back to appending the column.
            $variants = [$def];
            if (preg_match('/^(.+?)\s+AFTER\s+\w+$/i', $def, $m)) {
                $variants[] = $m[1];
            }
            foreach ($variants as $variant) {
                try {
                    DB::execute('ALTER TABLE `' . $table . '` ADD COLUMN `' . $col . '` ' . $variant);
                } catch (Throwable $e) {
                    continue;
                }
                if (self::columnExists($table, $col)) {
                    break;
                }
            }
        }
    }

    public function createQuotation(array $data): array
    {
        $data = $this->prepareQuotation($data);
        return $this->saveDocument('quotations', 'quotation_items', 'quotation_id', 'QT', 'QT-', 'quotation_no', $data, [
            'customer_id' => (int) $data['customer_id'],
            'quotation_date' => $data['date'] ?? date('Y-m-d'),
            'valid_until' => !empty($data['valid_until']) ? $data['valid_until'] : null,
        ], true);
    }

    private function prepareQuotation(array $data): array
    {
        $branchId = (int) ($data['branch_id'] ?? Context::branchId());
        if ($branchId <= 0) {
            throw new AppException('Select a valid branch', 422);
        }
        AuthorizationService::assertBranch($branchId);

        $custId = (int) ($data['customer_id'] ?? 0);
        if ($custId <= 0) {
            throw new AppException('Customer is required', 422);
        }
        $cust = DB::fetch(
            'SELECT id, name, code, phone FROM customers WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$custId, Context::companyId()]
        );
        if (!$cust) {
            throw new AppException('Customer not found', 422);
        }

        $items = $data['items'] ?? [];
        if (!is_array($items) || $items === []) {
            throw new AppException('Add at least one product', 422);
        }

        $prepared = [];
        foreach ($items as $i => $item) {
            $line = $i + 1;
            $pid = (int) ($item['product_id'] ?? 0);
            if ($pid <= 0) {
                throw new AppException('Select a valid product on line ' . $line, 422);
            }
            $p = DB::fetch(
                'SELECT p.id, p.name, p.sku, p.unit_id, p.sale_price, t.rate AS tax_rate
                 FROM products p
                 LEFT JOIN taxes t ON t.id = p.tax_id
                 WHERE p.id = ? AND p.company_id = ? AND p.archived_at IS NULL',
                [$pid, Context::companyId()]
            );
            if (!$p) {
                throw new AppException('Product not found on line ' . $line, 422);
            }
            $qty = (float) ($item['quantity'] ?? 0);
            if ($qty <= 0) {
                throw new AppException('Quantity must be greater than zero on line ' . $line, 422);
            }
            $price = $item['unit_price'] ?? $p['sale_price'];
            if ($price === '' || $price === null) {
                $price = $p['sale_price'];
            }
            $price = (float) $price;
            if ($price < 0) {
                throw new AppException('Price cannot be negative on line ' . $line, 422);
            }
            $unitId = (int) ($item['unit_id'] ?? 0) ?: (int) $p['unit_id'];
            if ($unitId <= 0) {
                throw new AppException('Product is missing a unit on line ' . $line, 422);
            }
            self::assertNotBelowCost($pid, $p['name'], $unitId, $price);
            $disc = (float) ($item['discount_amount'] ?? $item['discount'] ?? 0);
            if ($disc < 0) {
                throw new AppException('Discount cannot be negative on line ' . $line, 422);
            }
            $taxRate = array_key_exists('tax_rate', $item) && $item['tax_rate'] !== '' && $item['tax_rate'] !== null
                ? (float) $item['tax_rate']
                : (float) ($p['tax_rate'] ?? 0);
            $prepared[] = [
                'product_id' => $pid,
                'product_name' => $p['name'],
                'sku' => $p['sku'],
                'unit_id' => $unitId,
                'quantity' => $qty,
                'unit_price' => $price,
                'discount_amount' => $disc,
                'tax_rate' => $taxRate,
            ];
        }

        $branch = DB::fetch('SELECT name FROM branches WHERE id = ?', [$branchId]);
        $locId = (int) Context::locationId();
        $loc = $locId ? DB::fetch('SELECT name FROM locations WHERE id = ?', [$locId]) : null;
        $user = DB::fetch('SELECT full_name, username FROM users WHERE id = ?', [Context::userId()]) ?: [];

        $data['branch_id'] = $branchId;
        $data['customer_id'] = $custId;
        $data['items'] = $prepared;
        $data['_audit_entity'] = 'quotation';
        $data['_audit'] = [
            'customer_id' => $custId,
            'customer' => $cust['name'],
            'customer_code' => $cust['code'],
            'customer_phone' => $cust['phone'],
            'branch_id' => $branchId,
            'branch' => $branch['name'] ?? null,
            'store_id' => $locId ?: null,
            'store' => $loc['name'] ?? null,
            'items' => array_map(static function (array $row): array {
                return [
                    'product_id' => $row['product_id'],
                    'product' => $row['product_name'],
                    'sku' => $row['sku'],
                    'qty' => $row['quantity'],
                    'unit_price' => $row['unit_price'],
                    'discount' => $row['discount_amount'],
                    'tax' => $row['tax_rate'],
                ];
            }, $prepared),
            'created_by' => $user['full_name'] ?? $user['username'] ?? null,
        ];
        return $data;
    }

    public function getQuotation(int $id): array
    {
        return $this->getDoc('quotations', 'quotation_items', 'quotation_id', $id);
    }

    /**
     * Turn a quotation (draft / sent / accepted) into a draft sales invoice.
     * The quote is marked converted; post the invoice from Sales when ready.
     */
    public function convertQuotation(int $id, array $data): array
    {
        $q = $this->getQuotation($id);
        $st = strtolower((string) ($q['status'] ?? ''));
        if ($st === 'converted') {
            throw new AppException('This quotation was already converted to an invoice', 422);
        }
        if (!in_array($st, ['draft', 'sent', 'accepted'], true)) {
            throw new AppException('Only open quotations can become an invoice', 422);
        }
        $locationId = (int) ($data['location_id'] ?? Context::locationId());
        if ($locationId <= 0) {
            throw new AppException('Select a store before converting to an invoice', 422);
        }
        AuthorizationService::assertLocation($locationId);

        $items = [];
        foreach ($q['items'] as $i) {
            $items[] = [
                'product_id' => $i['product_id'],
                'unit_id' => $i['unit_id'],
                'quantity' => $i['quantity'],
                'unit_price' => $i['unit_price'],
                'tax_rate' => $i['tax_rate'],
                'discount_amount' => $i['discount_amount'],
            ];
        }
        $note = trim((string) ($q['notes'] ?? ''));
        $fromQuote = 'From quotation ' . ($q['quotation_no'] ?? ('#' . $id));
        $notes = $note === '' ? $fromQuote : $note . "\n" . $fromQuote;

        return DB::transaction(function () use ($id, $q, $data, $locationId, $items, $notes) {
            $inv = $this->createInvoice([
                'branch_id' => (int) ($data['branch_id'] ?? $q['branch_id']),
                'location_id' => $locationId,
                'customer_id' => (int) $q['customer_id'],
                'date' => $data['date'] ?? date('Y-m-d'),
                'due_date' => $data['due_date'] ?? ($q['valid_until'] ?? null),
                'discount_amount' => $q['discount_amount'] ?? 0,
                'notes' => $notes,
                'doc_reference' => $q['doc_reference'] ?? null,
                'items' => $items,
                '_internal' => true,
            ]);
            DB::update('quotations', ['status' => 'converted'], 'id = ?', [$id]);
            AuditService::log('CONVERT', 'quotation', $id, $q, ['invoice_id' => $inv['id'], 'invoice_no' => $inv['invoice_no'] ?? '']);
            return $inv;
        });
    }

    public function createOrder(array $data): array
    {
        AuthorizationService::assertLocation((int) $data['location_id']);
        return $this->saveDocument('sales_orders', 'sales_order_items', 'sales_order_id', 'SO', 'SO-', 'so_no', $data, [
            'location_id' => (int) $data['location_id'],
            'customer_id' => (int) $data['customer_id'],
            'quotation_id' => $data['quotation_id'] ?? null,
            'so_date' => $data['date'] ?? date('Y-m-d'),
            'reserved' => 0,
        ], true);
    }

    public function getOrder(int $id): array
    {
        return $this->getDoc('sales_orders', 'sales_order_items', 'sales_order_id', $id);
    }

    public function confirmAndReserve(int $id): array
    {
        return DB::transaction(function () use ($id) {
            $so = $this->getOrder($id);
            if ($so['reserved']) {
                throw new AppException('Order already reserved', 422);
            }
            foreach ($so['items'] as $item) {
                $p = DB::fetch('SELECT product_type FROM products WHERE id = ?', [$item['product_id']]);
                if (($p['product_type'] ?? '') !== 'stock') {
                    continue;
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $this->inventory->reserveStock([
                    'company_id' => $so['company_id'],
                    'branch_id' => $so['branch_id'],
                    'location_id' => $so['location_id'],
                    'product_id' => $item['product_id'],
                    'quantity' => $baseQty,
                    'reference_type' => 'sales_order',
                    'reference_id' => $id,
                    'user_id' => Context::userId(),
                ]);
            }
            DB::update('sales_orders', ['status' => 'reserved', 'reserved' => 1], 'id = ?', [$id]);
            AuditService::log('APPROVE', 'sales_order', $id);
            return $this->getOrder($id);
        });
    }

    public function cancelOrder(int $id): array
    {
        return DB::transaction(function () use ($id) {
            $so = $this->getOrder($id);
            if ($so['reserved']) {
                $this->inventory->releaseStock([
                    'reference_type' => 'sales_order',
                    'reference_id' => $id,
                    'branch_id' => $so['branch_id'],
                    'reference_no' => $so['so_no'],
                    'consume' => false,
                ]);
            }
            DB::update('sales_orders', ['status' => 'cancelled', 'reserved' => 0], 'id = ?', [$id]);
            AuditService::log('UPDATE', 'sales_order', $id, $so, ['status' => 'cancelled']);
            return $this->getOrder($id);
        });
    }

    public function createDelivery(array $data): array
    {
        AuthorizationService::requirePermission('sales.deliver');
        return DB::transaction(function () use ($data) {
            $so = $this->getOrder((int) $data['sales_order_id']);
            if (!in_array($so['status'], ['reserved', 'partial', 'approved'], true)) {
                throw new AppException('Order must be reserved before delivery', 422);
            }
            $companyId = Context::companyId();
            $no = DocumentNumber::next($companyId, 'DN', 'DN-');
            $id = DB::insert('deliveries', [
                'company_id' => $companyId,
                'branch_id' => $so['branch_id'],
                'location_id' => $so['location_id'],
                'sales_order_id' => $so['id'],
                'customer_id' => $so['customer_id'],
                'delivery_no' => $no,
                'delivery_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => Context::userId(),
            ]);
            foreach ($data['items'] as $item) {
                DB::insert('delivery_items', [
                    'delivery_id' => $id,
                    'sales_order_item_id' => $item['sales_order_item_id'] ?? null,
                    'product_id' => (int) $item['product_id'],
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                ]);
            }
            return $this->getDelivery($id);
        });
    }

    public function postDelivery(int $id): array
    {
        AuthorizationService::requirePermission('sales.deliver');
        return DB::transaction(function () use ($id) {
            $dn = $this->getDelivery($id);
            if ($dn['status'] === 'posted') {
                throw new AppException('Delivery already posted', 422);
            }
            foreach ($dn['items'] as $item) {
                $p = DB::fetch('SELECT product_type FROM products WHERE id = ?', [$item['product_id']]);
                if (($p['product_type'] ?? '') !== 'stock') {
                    continue;
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $this->inventory->issueStock([
                    'company_id' => $dn['company_id'],
                    'branch_id' => $dn['branch_id'],
                    'location_id' => $dn['location_id'],
                    'product_id' => $item['product_id'],
                    'quantity' => $baseQty,
                    'consume_reservation' => true,
                    'reference_type' => 'delivery',
                    'reference_id' => $id,
                    'reference_no' => $dn['delivery_no'],
                    'txn_type' => 'issue',
                ]);
                if (!empty($item['sales_order_item_id'])) {
                    $soi = DB::fetch('SELECT * FROM sales_order_items WHERE id = ? FOR UPDATE', [(int) $item['sales_order_item_id']]);
                    DB::update('sales_order_items', [
                        'qty_delivered' => Money::round((float) $soi['qty_delivered'] + (float) $item['quantity']),
                    ], 'id = ?', [(int) $soi['id']]);
                }
            }
            $this->inventory->releaseStock([
                'reference_type' => 'sales_order',
                'reference_id' => $dn['sales_order_id'],
                'branch_id' => $dn['branch_id'],
                'reference_no' => $dn['delivery_no'],
                'consume' => true,
            ]);
            DB::update('deliveries', [
                'status' => 'posted',
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            $this->refreshSoStatus((int) $dn['sales_order_id']);
            AuditService::log('POST', 'delivery', $id);
            return $this->getDelivery($id);
        });
    }

    public function getDelivery(int $id): array
    {
        return $this->getDoc('deliveries', 'delivery_items', 'delivery_id', $id);
    }

    public function createInvoice(array $data): array
    {
        AuthorizationService::requirePermission('sales.invoice');
        return $this->saveDocument('sales_invoices', 'sales_invoice_items', 'sales_invoice_id', 'SI', 'INV-', 'invoice_no', $data, [
            'location_id' => $data['location_id'] ?? null,
            'customer_id' => (int) $data['customer_id'],
            'sales_order_id' => $data['sales_order_id'] ?? null,
            'delivery_id' => $data['delivery_id'] ?? null,
            'invoice_date' => $data['date'] ?? date('Y-m-d'),
            'due_date' => $data['due_date'] ?? null,
            'invoice_type' => $data['invoice_type'] ?? 'standard',
            'paid_amount' => 0,
            'cogs_amount' => 0,
        ], true);
    }

    /**
     * Create a sales invoice, post it, and optionally record payment (full cash or partial on account).
     */
    public function createInvoiceCheckout(array $data): array
    {
        $inv = $this->createInvoice($data);
        if (empty($data['pay_now'])) {
            return $inv;
        }
        $total = Money::round((float) ($inv['total_amount'] ?? 0));
        if ($total <= 0) {
            throw new AppException('Invoice total must be greater than zero before recording payment', 422);
        }
        $moneyAccountId = (int) ($data['money_account_id'] ?? 0);
        $mode = strtolower(trim((string) ($data['payment_mode'] ?? 'full')));
        $payAmount = Money::money($data['payment_amount'] ?? 0);
        if ($mode !== 'partial' || $payAmount <= 0) {
            $payAmount = $total;
        }
        if ($payAmount > $total + 0.0001) {
            throw new AppException('Payment cannot exceed invoice total', 422);
        }
        if ($this->isWalkInCustomer((int) ($inv['customer_id'] ?? 0)) && $payAmount < $total - 0.0001) {
            throw new AppException('Walk-in customer must pay in full (no account / dayn).', 422);
        }
        if ($payAmount >= $total - 0.0001) {
            return $this->postInvoice((int) $inv['id'], true, false, $moneyAccountId);
        }
        $posted = $this->postInvoice((int) $inv['id'], false);
        $this->payments->createAndPost([
            'branch_id' => (int) $posted['branch_id'],
            'party_type' => 'customer',
            'customer_id' => (int) $posted['customer_id'],
            'payment_method_id' => !empty($data['payment_method_id']) ? (int) $data['payment_method_id'] : null,
            'money_account_id' => $moneyAccountId > 0 ? $moneyAccountId : null,
            'amount' => $payAmount,
            'payment_date' => $posted['invoice_date'] ?? date('Y-m-d'),
            'allocations' => [['invoice_id' => (int) $posted['id'], 'amount' => $payAmount]],
            'notes' => 'Payment on ' . (string) ($posted['invoice_no'] ?? 'invoice'),
            '_internal' => true,
        ]);
        return $this->getInvoice((int) $posted['id']);
    }

    /** Create invoice and post full amount to customer A/R (no wallet payment). */
    public function createInvoiceCreditSale(array $data): array
    {
        AuthorizationService::requirePermission('sales.invoice');
        $inv = $this->createInvoice($data);
        if ($this->isWalkInCustomer((int) ($inv['customer_id'] ?? 0))) {
            throw new AppException('Walk-in customer cannot be invoiced on account. Use Paid now (cash / wallet).', 422);
        }
        return $this->postInvoice((int) $inv['id'], false);
    }

    public function getInvoice(int $id, int $excludeReturnId = 0): array
    {
        $row = $this->getDoc('sales_invoices', 'sales_invoice_items', 'sales_invoice_id', $id);
        if (in_array((string) ($row['status'] ?? ''), ['posted', 'paid', 'partial'], true)) {
            foreach ($row['items'] as &$item) {
                $pid = (int) ($item['product_id'] ?? 0);
                $uid = (int) ($item['unit_id'] ?? 0);
                $sold = (float) ($item['quantity'] ?? 0);
                $returned = $this->returnedQtyOnInvoice($id, $pid, $uid, $excludeReturnId);
                $item['returned_qty'] = Money::round($returned);
                $item['returnable_qty'] = Money::round(max(0, $sold - $returned));
            }
            unset($item);
            $returnedTotal = $this->sumPostedReturnsOnInvoice($id, $excludeReturnId);
            $row['returned_total'] = Money::round($returnedTotal);
            // paid_amount is net of money refunded back to the customer; the
            // gross the customer actually paid is what the documents show.
            $refundedTotal = $this->sumRefundedOnInvoice($id, $excludeReturnId);
            $row['refunded_total'] = Money::round($refundedTotal);
            $row['paid_gross'] = Money::round((float) ($row['paid_amount'] ?? 0) + $refundedTotal);
            $netTotal = max(0, (float) ($row['total_amount'] ?? 0) - $returnedTotal);
            $row['net_total'] = Money::round($netTotal);
            $row['balance_due'] = Money::round(max(0, $netTotal - (float) ($row['paid_amount'] ?? 0)));
            $refundAcct = $this->resolveInvoiceRefundMoneyAccount($id);
            $row['refund_money_account_id'] = $refundAcct > 0 ? $refundAcct : null;
        }
        // Where this invoice came from (prescription / visit / POS / walk-in …).
        $row['source'] = SalesInvoiceSource::forInvoice($id, $row);
        return $row;
    }

    /**
     * Store to use when a draft invoice arrives without one (prescription
     * sales drafts, clinic bills). The user's current store is preferred when
     * it belongs to the invoice branch; otherwise the branch default (usually
     * the pharmacy/main store) is used. Returns 0 when none is available.
     */
    private function resolveInvoiceStockLocation(array $inv): int
    {
        $cid = (int) ($inv['company_id'] ?? 0);
        $branchId = (int) ($inv['branch_id'] ?? 0);
        if ($cid <= 0 || $branchId <= 0) {
            return 0;
        }
        $ctxLoc = (int) Context::locationId();
        if ($ctxLoc > 0) {
            $ok = DB::fetch(
                'SELECT id FROM locations WHERE id = ? AND company_id = ? AND branch_id = ? AND is_active = 1',
                [$ctxLoc, $cid, $branchId]
            );
            if ($ok) {
                return $ctxLoc;
            }
        }
        $row = DB::fetch(
            'SELECT id FROM locations WHERE company_id = ? AND branch_id = ? AND is_active = 1
             ORDER BY is_default DESC, id ASC LIMIT 1',
            [$cid, $branchId]
        );
        return (int) ($row['id'] ?? 0);
    }

    public function postInvoice(
        int $id,
        bool $cash = false,
        bool $opening = false,
        int $moneyAccountId = 0,
        ?float $paymentAmount = null
    ): array {
        AuthorizationService::requirePermission('sales.invoice');
        return DB::transaction(function () use ($id, $cash, $opening, $moneyAccountId, $paymentAmount) {
            $inv = $this->getInvoice($id);
            $this->accounting->assertNotPosted($inv, 'Sales invoice');
            $walkIn = $this->isWalkInCustomer((int) ($inv['customer_id'] ?? 0));
            if ($walkIn && !$cash) {
                throw new AppException('Walk-in customer cannot be posted on account (no A/R / dayn). Use full cash payment.', 422);
            }
            if (!$opening) {
                $this->assertCreditLimit($inv);
            }
            $cogs = 0.0;
            // A pharmacy dispensing has already issued the stock and stored the
            // real batch cost on the line. Such an invoice must NOT issue again.
            $hasPostedStockCost = false;
            foreach ($inv['items'] as $line) {
                if ((float) ($line['unit_cost'] ?? 0) > 0) {
                    $hasPostedStockCost = true;
                    break;
                }
            }
            // A pharmacy dispensing may have a zero-cost batch: the invoice then
            // has no positive unit_cost, but the stock was still issued there.
            $fromDispensing = false;
            try {
                $fromDispensing = (bool) DB::fetch(
                    'SELECT id FROM pharmacy_dispensings WHERE sales_invoice_id = ? LIMIT 1',
                    [$id]
                );
            } catch (Throwable $e) {
                // Clinic tables are optional for a pure sales company.
                $fromDispensing = false;
            }
            $issueStock = empty($inv['delivery_id']) && ($inv['location_id'] ?? null);
            // Drafts created outside Sales (prescription → sales draft, clinic
            // bill) may arrive without a store. Resolve one so posting really
            // moves the stock instead of failing with "needs a posted issue".
            if (!$issueStock && empty($inv['delivery_id']) && !$hasPostedStockCost && !$fromDispensing) {
                $storeId = $this->resolveInvoiceStockLocation($inv);
                if ($storeId > 0) {
                    $issueStock = true;
                    $inv['location_id'] = $storeId;
                    DB::update('sales_invoices', ['location_id' => $storeId], 'id = ?', [$id]);
                }
            }
            $lineNo = 0;
            foreach ($inv['items'] as $item) {
                $lineNo++;
                $p = DB::fetch('SELECT * FROM products WHERE id = ?', [$item['product_id']]);
                // Posted cost from a dispensing (or a previous issue) is the
                // fallback for invoices that do not move stock themselves.
                $cost = (float) ($item['unit_cost'] ?? 0);
                $baseQty = null;
                if ($p['product_type'] === 'stock' && $issueStock) {
                    try {
                        $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                    } catch (AppException $e) {
                        $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                        throw new AppException(
                            'Invoice line ' . $lineNo . ' — ' . $pname . ': ' . $e->getMessage(),
                            $e->getCode() ?: 422,
                            array_merge($e->errors ?? [], [
                                'line' => $lineNo,
                                'product_id' => (int) $item['product_id'],
                                'product_name' => $pname,
                                'item_id' => (int) ($item['id'] ?? 0),
                            ])
                        );
                    }
                    try {
                        $out = $this->inventory->issueStock([
                            'company_id' => $inv['company_id'],
                            'branch_id' => $inv['branch_id'],
                            'location_id' => $inv['location_id'],
                            'product_id' => $item['product_id'],
                            'quantity' => $baseQty,
                            'reference_type' => 'sales_invoice',
                            'reference_id' => $id,
                            'reference_no' => $inv['invoice_no'],
                        ]);
                    } catch (AppException $e) {
                        $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                        throw new AppException(
                            'Invoice line ' . $lineNo . ' — ' . $pname . ': ' . $e->getMessage(),
                            $e->getCode() ?: 422,
                            array_merge($e->errors ?? [], [
                                'line' => $lineNo,
                                'product_id' => (int) $item['product_id'],
                                'product_name' => $pname,
                                'item_id' => (int) ($item['id'] ?? 0),
                            ])
                        );
                    }
                    $cost = (float) ($out['unit_cost'] ?? 0);
                    if ($cost <= 0) {
                        $cost = InventoryCostService::stockUnitCostBase(
                            (int) $item['product_id'],
                            (int) $inv['location_id'],
                            (int) $inv['company_id']
                        );
                    }
                    if ($cost <= 0) {
                        $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                        throw new AppException(
                            'Invoice line ' . $lineNo . ' — ' . $pname . ': no inventory cost (WAC). '
                            . 'Catalog cost is not used for COGS — receive stock or fix layers first.',
                            422,
                            ['line' => $lineNo, 'product_id' => (int) $item['product_id']]
                        );
                    }
                    DB::update('sales_invoice_items', ['unit_cost' => Money::round($cost)], 'id = ?', [(int) $item['id']]);
                } elseif ($p['product_type'] === 'stock' && !empty($inv['delivery_id'])) {
                    $delCost = $this->deliveryIssueUnitCostPerBase((int) $inv['delivery_id'], (int) $item['product_id']);
                    if ($delCost === null || $delCost <= 0) {
                        $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                        throw new AppException(
                            'Invoice line ' . $lineNo . ' — ' . $pname . ': no posted delivery issue cost found for this product',
                            422,
                            ['line' => $lineNo, 'product_id' => (int) $item['product_id'], 'delivery_id' => (int) $inv['delivery_id']]
                        );
                    }
                    $cost = $delCost;
                    DB::update('sales_invoice_items', ['unit_cost' => Money::round($cost)], 'id = ?', [(int) $item['id']]);
                } elseif ($p['product_type'] === 'stock') {
                    if ($cost <= 0) {
                        // No stock move and no posted cost: use the real WAC
                        // layers (never the catalog cost_price) as a last resort.
                        $cost = InventoryCostService::stockUnitCostBase(
                            (int) $item['product_id'],
                            !empty($inv['location_id']) ? (int) $inv['location_id'] : null,
                            (int) $inv['company_id']
                        );
                    }
                    if ($cost <= 0 && !$fromDispensing) {
                        $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                        throw new AppException(
                            'Invoice line ' . $lineNo . ' — ' . $pname . ': stock line needs a posted issue or delivery cost (not catalog cost).',
                            422,
                            ['line' => $lineNo, 'product_id' => (int) $item['product_id']]
                        );
                    }
                    DB::update('sales_invoice_items', ['unit_cost' => Money::round($cost)], 'id = ?', [(int) $item['id']]);
                }
                if ($p['product_type'] === 'stock') {
                    if ($baseQty === null) {
                        try {
                            $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                        } catch (AppException $e) {
                            $baseQty = (float) $item['quantity'];
                        }
                    }
                    $cogs += $cost * (float) $baseQty;
                }
                // Catalog sale_price / cost_price are not overwritten from sales — edit medicines manually.
            }
            $inv['cogs_amount'] = Money::round($cogs);
            $invoiceTotal = Money::round((float) ($inv['total_amount'] ?? 0));
            $cashCollected = null;
            $cashGlId = 0;
            if ($cash) {
                $walkIn = $this->isWalkInCustomer((int) ($inv['customer_id'] ?? 0));
                if ($walkIn) {
                    $cashCollected = $invoiceTotal;
                } elseif ($paymentAmount !== null && $paymentAmount > 0) {
                    $cashCollected = Money::money($paymentAmount);
                } else {
                    $cashCollected = $invoiceTotal;
                }
                if ($cashCollected > $invoiceTotal + 0.0001) {
                    throw new AppException('Payment cannot exceed invoice total', 422);
                }
                if ($cashCollected <= 0) {
                    throw new AppException('Enter the cash amount collected at the counter', 422);
                }
                $cashGlId = $this->resolveCashWalletGlId($inv, $moneyAccountId);
            }
            $je = $this->accounting->postSalesInvoice(
                $inv,
                $cash,
                $cogs,
                $opening,
                $cash ? $cashCollected : null,
                $cashGlId
            );
            $status = 'posted';
            $paid = 0.0;
            if ($cash) {
                $paid = Money::round($cashCollected ?? 0);
                $status = $paid >= $invoiceTotal - 0.0001 ? 'paid' : 'partial';
            }
            DB::update('sales_invoices', [
                'status' => $status,
                'paid_amount' => Money::round($paid),
                'cogs_amount' => Money::round($cogs),
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            $this->payments->refreshCustomerBalance((int) $inv['customer_id']);
            if ($cash) {
                // A sale that is settled at the counter is money IN: the journal
                // already debits the cash GL, so the matching money-account entry
                // must exist too — otherwise the Money Accounts page (the single
                // source of truth for real balances) would not show the money.
                $this->recordCashSaleMovement($inv, (int) $je, $moneyAccountId, $paid);
                (new MoneyAccountService())->topUpSalesInvoiceMoneyIfShort($id);
            } elseif (!$cash && (float) $inv['total_amount'] > 0) {
                $cust = DB::fetch('SELECT name, current_balance, credit_limit FROM customers WHERE id = ?', [$inv['customer_id']]);
                if ($cust && (float) $cust['credit_limit'] > 0 && (float) $cust['current_balance'] >= (float) $cust['credit_limit'] * 0.9) {
                    NotificationService::create(Context::companyId(), 'credit_limit', 'Credit limit warning', $cust['name'] . ' is near credit limit', null, 'customer', (int) $inv['customer_id']);
                }
            }
            AuditService::log('POST', 'sales_invoice', $id);
            return $this->getInvoice($id);
        });
    }

    /**
     * Record the money-account leg of a cash/counter sale.
     *
     * The Money Accounts ledger (money_account_txns) is the source of truth for
     * every real balance, so a sale that is settled immediately must move money
     * there as well — the sales journal alone used to leave the cash invisible on
     * the Money Accounts page. Idempotent: one invoice can never be recorded twice.
     */
    /**
     * Read-only net active effects for a sales invoice (money, inventory qty, GL).
     *
     * @return array{money_net:float,inventory_net_by_product:array<int,float>,unreversed_posted_journals:int}
     */
    public function invoiceActiveEffectSummary(int $id): array
    {
        $inv = $this->getInvoice($id);
        $companyId = (int) $inv['company_id'];
        $status = strtolower((string) ($inv['status'] ?? ''));

        $moneyNet = 0.0;
        $moneyRows = DB::fetchAll(
            'SELECT * FROM money_account_txns
             WHERE company_id = ? AND reference_id = ?
               AND reference_type IN ("sales_invoice","sales","sales_invoice_void")',
            [$companyId, $id]
        );
        foreach ($moneyRows as $row) {
            $row['doc_status'] = $status;
            $moneyNet += MoneyAccountService::effectOf($row);
        }

        $invNet = [];
        foreach ($inv['items'] as $item) {
            $pid = (int) $item['product_id'];
            $invNet[$pid] = (float) (DB::fetch(
                'SELECT COALESCE(SUM(quantity), 0) q FROM inventory_transactions
                 WHERE reference_type = "sales_invoice" AND reference_id = ? AND product_id = ?',
                [$id, $pid]
            )['q'] ?? 0);
        }

        $unreversed = 0;
        $jeRows = DB::fetchAll(
            'SELECT id, status FROM journal_entries
             WHERE company_id = ? AND reference_type IN ("sales_invoice","sales") AND reference_id = ?',
            [$companyId, $id]
        );
        foreach ($jeRows as $je) {
            if (($je['status'] ?? '') !== 'posted') {
                continue;
            }
            $rev = DB::fetch(
                'SELECT id FROM journal_entries
                 WHERE reference_type = "journal_reversal" AND reference_id = ? AND status = "posted" LIMIT 1',
                [(int) $je['id']]
            );
            if (!$rev) {
                $unreversed++;
            }
        }
        $jid = (int) ($inv['journal_entry_id'] ?? 0);
        if ($jid > 0) {
            $je = DB::fetch('SELECT id, status FROM journal_entries WHERE id = ?', [$jid]);
            if ($je && ($je['status'] ?? '') === 'posted') {
                $rev = DB::fetch(
                    'SELECT id FROM journal_entries
                     WHERE reference_type = "journal_reversal" AND reference_id = ? AND status = "posted" LIMIT 1',
                    [$jid]
                );
                if (!$rev) {
                    $unreversed++;
                }
            }
        }

        return [
            'money_net' => Money::round($moneyNet),
            'inventory_net_by_product' => $invNet,
            'unreversed_posted_journals' => $unreversed,
        ];
    }

    private function invoiceRequiresEffectUndo(array $inv): bool
    {
        $summary = $this->invoiceActiveEffectSummary((int) $inv['id']);
        if (abs((float) $summary['money_net']) > 0.0001) {
            return true;
        }
        foreach ($summary['inventory_net_by_product'] as $net) {
            if (abs((float) $net) > 0.0001) {
                return true;
            }
        }
        return ((int) $summary['unreversed_posted_journals']) > 0;
    }

    /** Block reverse-to-draft when posted returns would desync stock/AR from the invoice. */
    private function assertInvoiceReversibleToDraft(int $invoiceId): void
    {
        $posted = DB::fetch(
            'SELECT COUNT(*) c FROM sales_returns
             WHERE sales_invoice_id = ? AND status = "posted"',
            [$invoiceId]
        );
        if ((int) ($posted['c'] ?? 0) > 0) {
            throw new AppException(
                'Void or reverse posted sales returns on this invoice before reversing it to draft.',
                422
            );
        }
    }

    /**
     * Wallet, stock, and linked payment vouchers — without touching journals
     * (used when the sales JE was already reversed from Accounting → Journals).
     */
    public function undoMoneyStockAndPaymentsForInvoice(int $invoiceId, string $memo): void
    {
        $inv = $this->getInvoice($invoiceId);
        if (!in_array((string) ($inv['status'] ?? ''), ['posted', 'paid', 'partial'], true)) {
            return;
        }
        $this->undoMoneyStockAndPaymentEffects($inv, $memo);
    }

    /** Undo GL, stock, customer receipts, and money-account legs for a posted sales invoice. */
    private function undoPostedSalesInvoiceEffects(array $inv, string $memo): void
    {
        $this->undoMoneyStockAndPaymentEffects($inv, $memo);
        $id = (int) $inv['id'];
        $companyId = (int) $inv['company_id'];
        $jeIds = [];
        foreach (DB::fetchAll(
            'SELECT id FROM journal_entries
             WHERE company_id = ? AND reference_type IN ("sales_invoice","sales") AND reference_id = ?',
            [$companyId, $id]
        ) as $je) {
            $jeIds[(int) $je['id']] = true;
        }
        $jid = (int) ($inv['journal_entry_id'] ?? 0);
        if ($jid > 0) {
            $jeIds[$jid] = true;
        }
        foreach (array_keys($jeIds) as $jeId) {
            $this->accounting->reverseIfPosted($jeId, $memo);
        }
    }

    private function undoMoneyStockAndPaymentEffects(array $inv, string $memo): void
    {
        $id = (int) $inv['id'];
        $allocs = DB::fetchAll('SELECT DISTINCT payment_id FROM payment_allocations WHERE sales_invoice_id = ?', [$id]);
        foreach ($allocs as $a) {
            $this->payments->voidPayment((int) $a['payment_id']);
        }
        (new MoneyAccountService())->retireSalesInvoiceWalletLegs($id, $memo);
        $issueStock = empty($inv['delivery_id']) && ($inv['location_id'] ?? null);
        if (!$issueStock) {
            return;
        }
        $seen = [];
        foreach ($inv['items'] as $item) {
            $pid = (int) $item['product_id'];
            if (isset($seen[$pid])) {
                continue;
            }
            $seen[$pid] = true;
            $p = DB::fetch('SELECT * FROM products WHERE id = ?', [$pid]);
            if (($p['product_type'] ?? '') !== 'stock') {
                continue;
            }
            $net = (float) (DB::fetch(
                'SELECT COALESCE(SUM(quantity), 0) q FROM inventory_transactions
                 WHERE reference_type = "sales_invoice" AND reference_id = ? AND product_id = ?',
                [$id, $pid]
            )['q'] ?? 0);
            if ($net >= -0.0001) {
                continue;
            }
            $this->inventory->receiveStock([
                'company_id' => $inv['company_id'],
                'branch_id' => $inv['branch_id'],
                'location_id' => $inv['location_id'],
                'product_id' => $pid,
                'quantity' => abs($net),
                'unit_cost' => $this->restockCostForInvoiceVoid($inv, $item),
                'reference_type' => 'sales_invoice',
                'reference_id' => $id,
                'reference_no' => $inv['invoice_no'],
                'txn_type' => 'sales_void',
            ]);
        }
    }

    private function isWalkInCustomer(int $customerId): bool
    {
        if ($customerId <= 0) {
            return true;
        }
        $c = DB::fetch('SELECT code, name FROM customers WHERE id = ?', [$customerId]);
        if (!$c) {
            return false;
        }
        $code = strtoupper(trim((string) ($c['code'] ?? '')));
        $name = strtolower(trim((string) ($c['name'] ?? '')));
        if ($code === 'WALK') {
            return true;
        }
        return (bool) preg_match('/^walk[\s-]?in\b/', $name)
            || $name === 'walk-in'
            || $name === 'walk in';
    }

    private function resolveCashWalletGlId(array $inv, int $moneyAccountId): int
    {
        $cashGlId = 0;
        try {
            $cashGlId = (int) ($this->accounting->accountBySubtype((int) $inv['company_id'], 'cash')['id'] ?? 0);
        } catch (AppException $e) {
            $cashGlId = 0;
        }
        $money = new MoneyAccountService();
        $account = $money->resolveCashAccount($moneyAccountId, (int) ($inv['branch_id'] ?? 0), $cashGlId);
        return (int) ($account['gl_account_id'] ?? 0);
    }

    private function recordCashSaleMovement(array $inv, int $journalEntryId, int $moneyAccountId = 0, float $collected = 0): void
    {
        $total = Money::round($inv['total_amount'] ?? 0);
        if ($total <= 0) {
            return;
        }
        $collected = $collected > 0 ? Money::round(min($collected, $total)) : $total;
        if ($collected <= 0) {
            return;
        }
        $tax = Money::round((float) ($inv['tax_amount'] ?? 0));
        $sub = Money::round((float) ($inv['subtotal'] ?? 0));
        $disc = Money::round((float) ($inv['discount_amount'] ?? 0));
        $netBeforeVat = Money::round(max(0, $sub - $disc));
        // Grand total = (subtotal − discount) − VAT — full amount was received in one wallet.
        $deductedVat = $tax > 0.0001
            && $total + 0.0001 < $netBeforeVat
            && abs(($netBeforeVat - $tax) - $total) < 0.02;
        $cashGlId = 0;
        try {
            $cashGlId = (int) ($this->accounting->accountBySubtype((int) $inv['company_id'], 'cash')['id'] ?? 0);
        } catch (AppException $e) {
            $cashGlId = 0;
        }
        $money = new MoneyAccountService();
        $account = $money->resolveCashAccount($moneyAccountId, (int) ($inv['branch_id'] ?? 0), $cashGlId);
        if (!$account) {
            throw new AppException(
                'No cash money account is set up. Open Money accounts, add a Cash wallet for this branch, then post the sale again.',
                422
            );
        }
        $cust = DB::fetch('SELECT name FROM customers WHERE id = ?', [(int) $inv['customer_id']]);
        $ref = [
            'txn_date' => $inv['invoice_date'] ?? date('Y-m-d'),
            'reference_type' => 'sales_invoice',
            'reference_id' => (int) $inv['id'],
            'reference_no' => $inv['invoice_no'],
            'journal_entry_id' => $journalEntryId,
        ];
        if ($collected + 0.0001 < $total) {
            $money->recordDocument((int) $account['id'], array_merge($ref, [
                'txn_type' => 'in',
                'amount' => $collected,
                'memo' => 'Cash collected · ' . (string) ($cust['name'] ?? 'Walk-in customer'),
            ]));
            return;
        }
        if ($deductedVat) {
            $money->recordDocument((int) $account['id'], array_merge($ref, [
                'txn_type' => 'in',
                'amount' => $collected,
                'memo' => 'Cash sale · ' . (string) ($cust['name'] ?? 'Walk-in customer'),
            ]));
            return;
        }

        $taxWallet = $tax > 0.0001
            ? $money->resolveTaxCollectionAccount((int) $inv['company_id'], (int) ($inv['branch_id'] ?? 0))
            : null;
        $splitVatToSeparateWallet = $taxWallet
            && (int) $taxWallet['id'] !== (int) $account['id'];

        if (!$splitVatToSeparateWallet) {
            // Full tender in one drawer — must match GL Dr Cash (= invoice total incl. VAT).
            $money->recordDocument((int) $account['id'], array_merge($ref, [
                'txn_type' => 'in',
                'amount' => $collected,
                'memo' => $tax > 0.0001
                    ? 'Cash sale (incl. tax) · ' . (string) ($cust['name'] ?? 'Walk-in customer')
                    : 'Cash sale · ' . (string) ($cust['name'] ?? 'Walk-in customer'),
            ]));
            return;
        }

        $net = Money::round(max(0, $collected - $tax));
        if ($net > 0.0001) {
            $money->recordDocument((int) $account['id'], array_merge($ref, [
                'txn_type' => 'in',
                'amount' => $net,
                'memo' => 'Cash sale · ' . (string) ($cust['name'] ?? 'Walk-in customer'),
            ]));
        }
        $money->recordDocument((int) $taxWallet['id'], array_merge($ref, [
            'txn_type' => 'in',
            'amount' => $tax,
            'memo' => 'Sales tax · ' . (string) ($inv['invoice_no'] ?? ''),
        ]));
    }

    public function posCheckout(array $data): array
    {
        AuthorizationService::requirePermission('pos.use');
        PaymentService::ensureDefaultPaymentMethods(Context::companyId());
        // POS sales are system generated: no external reference is required.
        $data['_internal'] = true;
        return DB::transaction(function () use ($data) {
            AuthorizationService::assertLocation((int) $data['location_id']);
            $data['invoice_type'] = 'pos';
            $data['date'] = $data['date'] ?? date('Y-m-d');
            $inv = $this->createInvoice($data);
            $isCredit = ($data['payment_type'] ?? 'cash') === 'credit';
            if ($isCredit) {
                $cust = DB::fetch('SELECT code, name FROM customers WHERE id = ?', [(int) ($data['customer_id'] ?? 0)]);
                $walk = $cust && (
                    strtoupper((string) ($cust['code'] ?? '')) === 'WALK'
                    || (bool) preg_match('/walk[\s-]?in/i', (string) ($cust['name'] ?? ''))
                );
                if ($walk) {
                    throw new AppException('Walk-in customer cannot buy on account', 422);
                }
            }
            $moneyId = (int) ($data['money_account_id'] ?? 0);
            if (!$isCredit && $moneyId > 0) {
                return $this->postInvoice((int) $inv['id'], true, false, $moneyId);
            }
            $posted = $this->postInvoice((int) $inv['id'], false);
            if (!$isCredit && !empty($data['payment_method_id'])) {
                $pay = [
                    'branch_id' => $posted['branch_id'],
                    'party_type' => 'customer',
                    'customer_id' => $posted['customer_id'],
                    'payment_method_id' => $data['payment_method_id'],
                    'amount' => $posted['total_amount'],
                    'payment_date' => $posted['invoice_date'],
                    'allocations' => [['invoice_id' => $posted['id'], 'amount' => $posted['total_amount']]],
                    'notes' => 'POS ' . $posted['invoice_no'],
                    '_internal' => true,
                ];
                if (!empty($data['money_account_id'])) {
                    $pay['money_account_id'] = (int) $data['money_account_id'];
                }
                if (!empty($data['account_id'])) {
                    $pay['account_id'] = (int) $data['account_id'];
                }
                $this->payments->createAndPost($pay);
                $posted = $this->getInvoice((int) $posted['id']);
            }
            return $posted;
        });
    }

    public function createReturn(array $data): array
    {
        AuthorizationService::requirePermission('sales.return');
        self::ensureSalesReturnExtensions();
        $docRef = DocReference::assertValue('sales_returns', DocReference::fromPayload($data));
        $this->validateReturnPayload($data, 0);
        $invoiceId = (int) ($data['sales_invoice_id'] ?? 0);
        $data['items'] = $this->priceReturnItemsFromInvoice($invoiceId, $data['items'] ?? []);
        return DB::transaction(function () use ($data, $docRef, $invoiceId) {
            $companyId = Context::companyId();
            AuthorizationService::assertLocation((int) $data['location_id']);
            $total = 0;
            $no = DocumentNumber::next($companyId, 'SRT', 'SRT-');
            $id = DB::insert('sales_returns', [
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                'location_id' => (int) $data['location_id'],
                'customer_id' => (int) $data['customer_id'],
                'sales_invoice_id' => $data['sales_invoice_id'] ?? null,
                'return_no' => $no,
                'return_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'total_amount' => 0,
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
                'created_by' => Context::userId(),
            ]);
            $subtotal = 0.0;
            foreach ($data['items'] as $item) {
                $lt = (float) ($item['line_total'] ?? ((float) $item['quantity'] * (float) $item['unit_price']));
                $subtotal += $lt;
                $restock = !array_key_exists('restock_to_inventory', $item) || (int) $item['restock_to_inventory'] !== 0;
                $lineRow = [
                    'sales_return_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                    'unit_price' => Money::round($item['unit_price']),
                    'line_total' => Money::round($lt),
                ];
                if ($restock) {
                    $lineRow['restock_to_inventory'] = 1;
                } else {
                    $lineRow['restock_to_inventory'] = 0;
                }
                DB::insert('sales_return_items', $lineRow);
            }
            $totals = $this->computeReturnTotalsFromInvoice($invoiceId, $subtotal);
            $returnExtras = $this->returnDraftMoneyFields($data);
            if ($returnExtras) {
                DB::update('sales_returns', $returnExtras, 'id = ?', [$id]);
            }
            DB::update('sales_returns', ['total_amount' => Money::round($totals['total'])], 'id = ?', [$id]);
            return $this->getReturn($id);
        });
    }

    /** Settlement preview before posting (refund method + money account). */
    public function previewReturnPost(int $id): array
    {
        AuthorizationService::requirePermission('sales.return');
        self::ensureSalesReturnExtensions();
        $ret = $this->getReturn($id);
        if (($ret['status'] ?? '') !== 'draft') {
            throw new AppException('Only draft returns can be posted', 422);
        }
        $this->assertReturnCanPost($ret, $id);
        $invoiceId = (int) ($ret['sales_invoice_id'] ?? 0);
        if ($invoiceId <= 0) {
            $invoiceId = $this->resolveReturnSalesInvoiceId($ret, $id);
        }
        $returnAmt = Money::round($ret['total_amount'] ?? 0);
        $settlement = $this->computeReturnSettlement($invoiceId, $returnAmt, (int) $ret['company_id'], $id);
        $suggested = $invoiceId > 0 ? $this->resolveInvoiceRefundMoneyAccount($invoiceId) : 0;
        if ($suggested <= 0 && !empty($ret['money_account_id'])) {
            $suggested = (int) $ret['money_account_id'];
        }
        $inv = $invoiceId > 0
            ? DB::fetch('SELECT invoice_no FROM sales_invoices WHERE id = ? AND company_id = ?', [$invoiceId, Context::companyId()])
            : null;
        return [
            'return_id' => $id,
            'return_no' => $ret['return_no'] ?? '',
            'return_amount' => $returnAmt,
            'sales_invoice_id' => $invoiceId > 0 ? $invoiceId : null,
            'invoice_no' => $inv['invoice_no'] ?? '',
            'settlement' => $settlement,
            'suggested_money_account_id' => $suggested > 0 ? $suggested : null,
            'money_account_id' => !empty($ret['money_account_id']) ? (int) $ret['money_account_id'] : null,
            'requires_money_account' => $settlement['refundable_cash'] > 0.0001,
        ];
    }

    public function postReturn(int $id, array $payload = []): array
    {
        AuthorizationService::requirePermission('sales.return');
        self::ensureSalesReturnExtensions();
        return DB::transaction(function () use ($id, $payload) {
            $ret = $this->getReturn($id);
            if ($ret['status'] === 'posted') {
                throw new AppException('Return already posted', 422);
            }
            $this->assertReturnCanPost($ret, $id);
            $invoiceId = (int) ($ret['sales_invoice_id'] ?? 0);
            if ($invoiceId <= 0) {
                $invoiceId = $this->resolveReturnSalesInvoiceId($ret, $id);
            }
            if ($invoiceId > 0 && empty($ret['sales_invoice_id'])) {
                DB::update('sales_returns', ['sales_invoice_id' => $invoiceId], 'id = ?', [$id]);
                $ret['sales_invoice_id'] = $invoiceId;
            }
            $returnAmt = Money::round($ret['total_amount']);
            $settlement = $this->computeReturnSettlement($invoiceId, $returnAmt, (int) $ret['company_id'], $id);
            $refundMethod = strtolower(trim((string) ($payload['refund_method'] ?? 'wallet')));
            if (!in_array($refundMethod, ['wallet', 'credit'], true)) {
                throw new AppException('Refund method must be wallet or credit', 422);
            }
            $arCredit = (float) $settlement['ar_credit'];
            $cashRefund = 0.0;
            $moneyAccountId = 0;
            if ($settlement['refundable_cash'] > 0.0001) {
                if ($refundMethod === 'credit') {
                    $arCredit = Money::round($arCredit + (float) $settlement['refundable_cash']);
                } else {
                    $cashRefund = (float) $settlement['refundable_cash'];
                    $moneyAccountId = (int) ($payload['money_account_id'] ?? $ret['money_account_id'] ?? 0);
                    if ($moneyAccountId <= 0 && $invoiceId > 0) {
                        $moneyAccountId = $this->resolveInvoiceRefundMoneyAccount($invoiceId);
                    }
                    if ($moneyAccountId <= 0) {
                        throw new AppException('Select a money account for the cash refund', 422, [
                            'refundable_cash' => $cashRefund,
                        ]);
                    }
                    $this->assertMoneyAccountForRefund($moneyAccountId, (int) $ret['company_id'], $cashRefund);
                }
            }
            $cogs = 0;
            foreach ($ret['items'] as $item) {
                $p = DB::fetch('SELECT * FROM products WHERE id = ?', [$item['product_id']]);
                $shouldRestock = !isset($item['restock_to_inventory']) || (int) $item['restock_to_inventory'] !== 0;
                if (!$shouldRestock) {
                    continue;
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $cost = $this->resolveSalesReturnUnitCost($ret, $item, $p);
                if ($p['product_type'] === 'stock' && $cost <= 0) {
                    $pname = (string) ($item['product_name'] ?? $p['name'] ?? ('Product #' . $item['product_id']));
                    throw new AppException(
                        $pname . ': no inventory cost (WAC) for return restock. Receive stock or link to a posted invoice line first.',
                        422,
                        ['product_id' => (int) $item['product_id']]
                    );
                }
                if ($p['product_type'] === 'stock') {
                    $this->inventory->receiveStock([
                        'company_id' => $ret['company_id'],
                        'branch_id' => $ret['branch_id'],
                        'location_id' => $ret['location_id'],
                        'product_id' => $item['product_id'],
                        'quantity' => $baseQty,
                        'unit_cost' => $cost,
                        'reference_type' => 'sales_return',
                        'reference_id' => $id,
                        'reference_no' => $ret['return_no'],
                        'txn_type' => 'sales_return',
                    ]);
                    $cogs += $cost * $baseQty;
                }
            }
            $salesReturns = $this->accounting->accountBySubtype((int) $ret['company_id'], 'sales_returns');
            $ar = $this->accounting->accountBySubtype((int) $ret['company_id'], 'ar');
            $arCredit = Money::round($arCredit);
            $cashRefund = Money::round($cashRefund);
            if ($arCredit + $cashRefund + 0.0001 < $returnAmt) {
                throw new AppException('Return settlement does not match return total', 422);
            }
            if ($arCredit + $cashRefund > $returnAmt + 0.0001) {
                throw new AppException('Return settlement exceeds return total', 422);
            }
            $lines = [
                ['account_id' => $salesReturns['id'], 'debit' => $returnAmt, 'credit' => 0],
            ];
            if ($arCredit > 0.0001) {
                $lines[] = ['account_id' => $ar['id'], 'debit' => 0, 'credit' => $arCredit];
            }
            if ($cashRefund > 0.0001) {
                $refundGlId = $this->moneyAccountGlId($moneyAccountId, (int) $ret['company_id']);
                $lines[] = ['account_id' => $refundGlId, 'debit' => 0, 'credit' => $cashRefund];
            }
            if ($cogs > 0) {
                $invAcc = $this->accounting->accountBySubtype((int) $ret['company_id'], 'inventory');
                $cogsAcc = $this->accounting->accountBySubtype((int) $ret['company_id'], 'cogs');
                $lines[] = ['account_id' => $invAcc['id'], 'debit' => $cogs, 'credit' => 0];
                $lines[] = ['account_id' => $cogsAcc['id'], 'debit' => 0, 'credit' => $cogs];
            }
            $this->accounting->ensureJournalLink('sales_returns');
            $je = $this->accounting->postJournal([
                'company_id' => $ret['company_id'],
                'branch_id' => $ret['branch_id'],
                'entry_date' => $ret['return_date'],
                'reference_type' => 'sales_return',
                'reference_id' => $id,
                'reference_no' => $ret['return_no'],
                'memo' => 'Sales return ' . $ret['return_no'],
            ], $lines);
            DB::update('sales_returns', [
                'status' => 'posted',
                'cash_refund_amount' => $cashRefund,
                'cogs_reversal_amount' => Money::round($cogs),
                'refund_method' => $refundMethod,
                'money_account_id' => $moneyAccountId > 0 ? $moneyAccountId : null,
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            $ret['cash_refund_amount'] = $cashRefund;
            $ret['refund_method'] = $refundMethod;
            $ret['money_account_id'] = $moneyAccountId > 0 ? $moneyAccountId : null;
            $ret = $this->getReturn($id);
            $this->applyPostedReturnToInvoice($ret, $id, (int) $je, $moneyAccountId, $cashRefund);
            $this->payments->refreshCustomerBalance((int) $ret['customer_id']);
            AuditService::log('POST', 'sales_return', $id);
            return $this->getReturn($id);
        });
    }

    public function voidInvoice(int $id): array
    {
        AuthorizationService::requirePermission('sales.invoice');
        throw new AppException(self::POSTED_INVOICE_LOCKED_MSG, 422);
        return DB::transaction(function () use ($id) {
            $inv = $this->getInvoice($id);
            if (($inv['status'] ?? '') === 'void') {
                throw new AppException('Invoice already voided', 422);
            }
            if (!in_array($inv['status'], ['posted', 'paid', 'partial'], true)) {
                throw new AppException('Only posted invoices can be voided', 422);
            }
            $this->undoPostedSalesInvoiceEffects($inv, 'Void invoice ' . $inv['invoice_no']);
            DB::update('sales_invoices', ['status' => 'void', 'paid_amount' => 0], 'id = ?', [$id]);
            $this->payments->refreshCustomerBalance((int) $inv['customer_id']);
            AuditService::log('VOID', 'sales_invoice', $id, $inv, ['status' => 'void']);
            return $this->getInvoice($id);
        });
    }

    /** Undo stock/journal (if still posted) and set invoice back to draft for re-editing. */
    public function reverseInvoiceToDraft(int $id): array
    {
        AuthorizationService::requirePermission('sales.invoice');
        return DB::transaction(function () use ($id) {
            $inv = $this->getInvoice($id);
            $st = (string) ($inv['status'] ?? '');
            if ($st === 'draft') {
                throw new AppException('Invoice is already a draft', 422);
            }
            $this->assertInvoiceReversibleToDraft($id);
            if (in_array($st, ['posted', 'paid', 'partial'], true)) {
                $this->undoPostedSalesInvoiceEffects($inv, 'Reverse to draft ' . $inv['invoice_no']);
            } elseif ($st === 'void') {
                if ($this->invoiceRequiresEffectUndo($inv)) {
                    $this->undoPostedSalesInvoiceEffects($inv, 'Repair void invoice before draft ' . $inv['invoice_no']);
                }
            } else {
                throw new AppException('Only posted or void invoices can be reversed to draft', 422);
            }
            DB::update('sales_invoices', [
                'status' => 'draft',
                'paid_amount' => 0,
                'cogs_amount' => 0,
                'journal_entry_id' => null,
                'posted_by' => null,
                'posted_at' => null,
            ], 'id = ?', [$id]);
            DB::execute('UPDATE sales_invoice_items SET unit_cost = 0 WHERE sales_invoice_id = ?', [$id]);
            $this->payments->refreshCustomerBalance((int) $inv['customer_id']);
            AuditService::log('REVERSE_DRAFT', 'sales_invoice', $id, $inv, ['status' => 'draft']);
            return $this->getInvoice($id);
        });
    }

    /**
     * Replace the lines of a DRAFT invoice whose stock has already left the
     * shelves (pharmacy dispensing).
     *
     * Unlike a normal draft edit, the per-line unit cost supplied here is kept:
     * the medicines were issued batch by batch when they were dispensed, so
     * posting this draft must book that real COGS and must NOT issue stock again
     * (postInvoice() skips the issue when the invoice is linked to a dispensing).
     */
    public function replaceDraftInvoiceLines(int $invoiceId, array $items, ?string $notes = null): array
    {
        AuthorizationService::requirePermission('sales.invoice');
        return DB::transaction(function () use ($invoiceId, $items, $notes) {
            $inv = DB::fetch(
                'SELECT * FROM sales_invoices WHERE id = ? AND company_id = ? FOR UPDATE',
                [$invoiceId, Context::companyId()]
            );
            if (!$inv) {
                throw new AppException('Invoice not found', 404);
            }
            if ((string) $inv['status'] !== 'draft') {
                throw new AppException('Only a draft invoice can be rewritten', 422);
            }
            $mapped = [];
            $subtotal = 0.0;
            foreach ($items as $item) {
                $qty = (float) ($item['quantity'] ?? 0);
                $productId = (int) ($item['product_id'] ?? 0);
                $unitId = (int) ($item['unit_id'] ?? 0);
                if ($qty <= 0.0001) {
                    continue;
                }
                if ($productId <= 0 || $unitId <= 0) {
                    throw new AppException('Each invoice line needs a product and a unit', 422);
                }
                $price = (float) ($item['unit_price'] ?? 0);
                $subtotal += $qty * $price;
                $mapped[] = [
                    'sales_invoice_id' => $invoiceId,
                    'product_id' => $productId,
                    'unit_id' => $unitId,
                    'quantity' => Money::round($qty),
                    'unit_price' => Money::round($price),
                    'unit_cost' => Money::round((float) ($item['unit_cost'] ?? 0)),
                    'tax_rate' => 0,
                    'discount_amount' => 0,
                    'line_total' => Money::round($qty * $price),
                ];
            }
            if (!$mapped) {
                throw new AppException('At least one invoice line is required', 422);
            }
            $header = [
                'subtotal' => Money::round($subtotal),
                'discount_amount' => 0,
                'tax_amount' => 0,
                'total_amount' => Money::round($subtotal),
                'paid_amount' => 0,
            ];
            if ($notes !== null) {
                $header['notes'] = $notes;
            }
            DB::update('sales_invoices', $header, 'id = ?', [$invoiceId]);
            DB::execute('DELETE FROM sales_invoice_items WHERE sales_invoice_id = ?', [$invoiceId]);
            foreach ($mapped as $line) {
                DB::insert('sales_invoice_items', $line);
            }
            AuditService::log('UPDATE_LINES', 'sales_invoice', $invoiceId, $inv, [
                'total_amount' => $header['total_amount'],
                'lines' => count($mapped),
            ]);
            return $this->getInvoice($invoiceId);
        });
    }


    public function reverseReturnToDraft(int $id): array
    {
        AuthorizationService::requirePermission('sales.return');
        return DB::transaction(function () use ($id) {
            $ret = $this->getReturn($id);
            $st = (string) ($ret['status'] ?? '');
            if ($st === 'draft') {
                throw new AppException('Return is already a draft', 422);
            }
            if ($st === 'posted') {
                $this->revertReturnOnInvoice($ret, $id);
                (new MoneyAccountService())->reverseDocument('sales_return', $id, 'Reverse to draft ' . $ret['return_no']);
                foreach ($ret['items'] as $item) {
                    if (isset($item['restock_to_inventory']) && (int) $item['restock_to_inventory'] === 0) {
                        continue;
                    }
                    $p = DB::fetch('SELECT * FROM products WHERE id = ?', [$item['product_id']]);
                    if (($p['product_type'] ?? '') !== 'stock') {
                        continue;
                    }
                    $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                    $this->inventory->adjustStock([
                        'company_id' => $ret['company_id'],
                        'branch_id' => $ret['branch_id'],
                        'location_id' => $ret['location_id'],
                        'product_id' => $item['product_id'],
                        'quantity' => -$baseQty,
                        'unit_cost' => $this->restockCostForReturnVoid($ret, $item, $p),
                        'reference_type' => 'sales_return',
                        'reference_id' => $id,
                        'reference_no' => $ret['return_no'],
                        'allow_negative' => true,
                        'txn_type' => 'sales_return_void',
                    ]);
                }
                $this->accounting->reverseIfPosted(
                    !empty($ret['journal_entry_id']) ? (int) $ret['journal_entry_id'] : null,
                    'Reverse to draft ' . $ret['return_no']
                );
            } elseif ($st !== 'void') {
                throw new AppException('Only posted or void returns can be reversed to draft', 422);
            }
            DB::update('sales_returns', [
                'status' => 'draft',
                'cash_refund_amount' => 0,
                'posted_by' => null,
                'posted_at' => null,
            ], 'id = ?', [$id]);
            try {
                DB::update('sales_returns', ['journal_entry_id' => null], 'id = ?', [$id]);
            } catch (\Throwable $e) {
                // column may be missing on older DBs
            }
            $this->payments->refreshCustomerBalance((int) $ret['customer_id']);
            AuditService::log('REVERSE_DRAFT', 'sales_return', $id, $ret, ['status' => 'draft']);
            return $this->getReturn($id);
        });
    }

    public function voidReturn(int $id): array
    {
        AuthorizationService::requirePermission('sales.return');
        return DB::transaction(function () use ($id) {
            $ret = $this->getReturn($id);
            if (($ret['status'] ?? '') === 'void') {
                throw new AppException('Return already voided', 422);
            }
            if ($ret['status'] !== 'posted') {
                throw new AppException('Only posted returns can be voided', 422);
            }
            $this->revertReturnOnInvoice($ret, $id);
            (new MoneyAccountService())->reverseDocument('sales_return', $id, 'Void return ' . $ret['return_no']);
            foreach ($ret['items'] as $item) {
                if (isset($item['restock_to_inventory']) && (int) $item['restock_to_inventory'] === 0) {
                    continue;
                }
                $p = DB::fetch('SELECT * FROM products WHERE id = ?', [$item['product_id']]);
                if (($p['product_type'] ?? '') !== 'stock') {
                    continue;
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $this->inventory->adjustStock([
                    'company_id' => $ret['company_id'],
                    'branch_id' => $ret['branch_id'],
                    'location_id' => $ret['location_id'],
                    'product_id' => $item['product_id'],
                    'quantity' => -$baseQty,
                    'unit_cost' => $this->restockCostForReturnVoid($ret, $item, $p),
                    'reference_type' => 'sales_return',
                    'reference_id' => $id,
                    'reference_no' => $ret['return_no'],
                    'allow_negative' => true,
                    'txn_type' => 'sales_return_void',
                ]);
            }
            $this->accounting->reverseIfPosted(!empty($ret['journal_entry_id']) ? (int) $ret['journal_entry_id'] : null, 'Void return ' . $ret['return_no']);
            DB::update('sales_returns', ['status' => 'void', 'cash_refund_amount' => 0], 'id = ?', [$id]);
            $this->payments->refreshCustomerBalance((int) $ret['customer_id']);
            AuditService::log('VOID', 'sales_return', $id, $ret, ['status' => 'void']);
            return $this->getReturn($id);
        });
    }

    public function getReturn(int $id): array
    {
        $row = $this->getDoc('sales_returns', 'sales_return_items', 'sales_return_id', $id);
        if (!empty($row['sales_invoice_id'])) {
            $inv = DB::fetch(
                'SELECT invoice_no FROM sales_invoices WHERE id = ? AND company_id = ?',
                [(int) $row['sales_invoice_id'], Context::companyId()]
            );
            $row['invoice_no'] = $inv['invoice_no'] ?? '';
            if ($row['invoice_no'] !== '' && empty($row['doc_reference'])) {
                $row['doc_reference'] = $row['invoice_no'];
            }
        }
        return $row;
    }

    private function assertCreditLimit(array $inv): void
    {
        $cust = DB::fetch('SELECT * FROM customers WHERE id = ?', [$inv['customer_id']]);
        if (!$cust) {
            return;
        }
        $limit = (float) $cust['credit_limit'];
        if ($limit <= 0) {
            return;
        }
        $projected = (float) $cust['current_balance'] + (float) $inv['total_amount'];
        if ($projected - $limit > 0.0001 && !AuthorizationService::can('sales.approve')) {
            throw new AppException('Customer credit limit exceeded', 422);
        }
    }

    private function refreshSoStatus(int $soId): void
    {
        $items = DB::fetchAll('SELECT quantity, qty_delivered FROM sales_order_items WHERE sales_order_id = ?', [$soId]);
        $all = true;
        $any = false;
        foreach ($items as $i) {
            if ((float) $i['qty_delivered'] > 0) {
                $any = true;
            }
            if ((float) $i['qty_delivered'] + 0.0001 < (float) $i['quantity']) {
                $all = false;
            }
        }
        DB::update('sales_orders', ['status' => $all ? 'delivered' : ($any ? 'partial' : 'reserved')], 'id = ?', [$soId]);
    }

    private function saveDocument(string $table, string $itemsTable, string $fk, string $seq, string $prefix, string $noCol, array $data, array $extra, bool $priced): array
    {
        return DB::transaction(function () use ($table, $itemsTable, $fk, $seq, $prefix, $noCol, $data, $extra, $priced) {
            DocReference::ensureSchema();
            $internal = DocReference::isInternal($data)
                || (string) ($extra['invoice_type'] ?? $data['invoice_type'] ?? '') === 'pos';
            $docRef = DocReference::fromPayload($data);
            if (!$internal) {
                DocReference::assertIfRequired($docRef);
            }
            $companyId = Context::companyId();
            AuthorizationService::assertBranch((int) $data['branch_id']);
            $items = $data['items'] ?? [];
            if (!$items) {
                throw new AppException('At least one line is required', 422);
            }
            $subtotal = $tax = $discount = 0;
            $mapped = [];
            $exclusiveSalesTax = $itemsTable === 'sales_invoice_items';
            foreach ($items as $item) {
                $qty = (float) $item['quantity'];
                if ($qty <= 0) {
                    throw new AppException('Quantity must be greater than zero', 422);
                }
                $price = (float) ($item['unit_price'] ?? $item['unit_cost'] ?? 0);
                if ($price < 0) {
                    throw new AppException('Price cannot be negative', 422);
                }
                $unitId = (int) ($item['unit_id'] ?? 0);
                if ($unitId <= 0) {
                    throw new AppException('Each line needs a valid unit', 422);
                }
                $pid = (int) ($item['product_id'] ?? 0);
                if ($pid <= 0) {
                    throw new AppException('Each line needs a valid product', 422);
                }
                if ($priced) {
                    $pRow = DB::fetch('SELECT name FROM products WHERE id = ? AND company_id = ?', [$pid, $companyId]);
                    $pname = (string) ($pRow['name'] ?? 'Product');
                    self::assertNotBelowCost($pid, $pname, $unitId, $price);
                }
                $disc = 0.0; // document-level discount only
                $rate = (float) ($item['tax_rate'] ?? 0);
                $base = ($qty * $price) - $disc;
                $taxAmt = $exclusiveSalesTax ? 0.0 : ($base * ($rate / 100));
                $subtotal += $qty * $price;
                $tax += $taxAmt;
                $discount += $disc;
                $row = [
                    'product_id' => $pid,
                    'unit_id' => $unitId,
                    'quantity' => Money::round($qty),
                    'tax_rate' => Money::round($rate),
                    'discount_amount' => Money::round($disc),
                    'line_total' => Money::round($exclusiveSalesTax ? ($qty * $price) : ($base + $taxAmt)),
                ];
                if ($priced) {
                    $row['unit_price'] = Money::round($price);
                }
                // COGS on sales invoices is frozen at post — never from catalog on
                // create. A pharmacy dispensing, however, has ALREADY issued the
                // stock and passes the real batch cost here; keep that posted cost
                // so postInvoice() can book COGS without moving stock a second time.
                if ($itemsTable !== 'sales_invoice_items') {
                    if (isset($item['unit_cost'])) {
                        $row['unit_cost'] = Money::round($item['unit_cost']);
                    }
                } elseif (isset($item['unit_cost']) && (float) $item['unit_cost'] > 0) {
                    $row['unit_cost'] = Money::round($item['unit_cost']);
                }
                $mapped[] = $row;
            }
            $totals = $this->withDocDiscount([
                'subtotal' => $subtotal,
                'tax' => $exclusiveSalesTax ? 0 : $tax,
                'discount' => $discount,
            ], $data);
            if ($exclusiveSalesTax) {
                $totals = $this->applyExclusiveSalesInvoiceTotals($totals, $mapped, $items);
            }
            $no = DocumentNumber::next($companyId, $seq, $prefix);
            $header = array_merge([
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                $noCol => $no,
                'status' => 'draft',
                'subtotal' => Money::round($totals['subtotal']),
                'tax_amount' => Money::round($totals['tax']),
                'discount_amount' => Money::round($totals['discount']),
                'total_amount' => Money::round($totals['total']),
                'notes' => $data['notes'] ?? null,
                'created_by' => Context::userId(),
            ], $extra);
            $refCol = DocReference::column($table);
            if ($docRef !== null && $refCol !== null) {
                if (!$internal) {
                    DocReference::assertUnique($table, $docRef);
                }
                $header[$refCol] = $docRef;
            }
            $id = DB::insert($table, $header);
            foreach ($mapped as $row) {
                DB::insert($itemsTable, array_merge($row, [$fk => $id]));
            }
            $auditEntity = $data['_audit_entity'] ?? $table;
            $auditNew = $data['_audit'] ?? null;
            if (is_array($auditNew)) {
                $auditNew[$noCol] = $no;
                $auditNew['subtotal'] = $header['subtotal'];
                $auditNew['discount_amount'] = $header['discount_amount'];
                $auditNew['tax_amount'] = $header['tax_amount'];
                $auditNew['total_amount'] = $header['total_amount'];
                AuditService::log('CREATE', $auditEntity, $id, null, $auditNew);
            } else {
                AuditService::log('CREATE', $table, $id);
            }
            return $this->getDoc($table, $itemsTable, $fk, $id);
        });
    }

    private function getDoc(string $table, string $itemsTable, string $fk, int $id): array
    {
        $row = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Record not found', 404);
        }
        if (!empty($row['branch_id'])) {
            AuthorizationService::assertBranch((int) $row['branch_id']);
        }
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku, u.name AS unit_name
             FROM `' . $itemsTable . '` i
             JOIN products p ON p.id = i.product_id
             LEFT JOIN units u ON u.id = i.unit_id
             WHERE i.`' . $fk . '` = ?',
            [$id]
        );
        if (!empty($row['customer_id'])) {
            $c = DB::fetch('SELECT name, phone FROM customers WHERE id = ?', [(int) $row['customer_id']]) ?: [];
            $row['customer_name'] = $c['name'] ?? '';
            $row['customer_phone'] = $c['phone'] ?? '';
        }
        return $row;
    }

    public function updateDoc(string $kind, int $id, array $data): array
    {
        return match ($kind) {
            'quotations' => $this->updatePricedDraft($id, $data, 'quotations', 'quotation_items', 'quotation_id', ['draft', 'sent'], [
                'customer_id' => (int) ($data['customer_id'] ?? 0),
                'quotation_date' => $data['date'] ?? date('Y-m-d'),
                'valid_until' => !empty($data['valid_until']) ? $data['valid_until'] : null,
                'notes' => $data['notes'] ?? null,
            ], true),
            'orders' => $this->updatePricedDraft($id, $data, 'sales_orders', 'sales_order_items', 'sales_order_id', ['draft'], [
                'customer_id' => (int) ($data['customer_id'] ?? 0),
                'location_id' => $data['location_id'] ?? null,
                'so_date' => $data['date'] ?? date('Y-m-d'),
                'notes' => $data['notes'] ?? null,
            ], true),
            'invoices' => $this->updatePricedDraft($id, $data, 'sales_invoices', 'sales_invoice_items', 'sales_invoice_id', ['draft'], [
                'customer_id' => (int) ($data['customer_id'] ?? 0),
                'location_id' => $data['location_id'] ?? null,
                'invoice_date' => $data['date'] ?? date('Y-m-d'),
                'due_date' => $data['due_date'] ?? null,
                'notes' => $data['notes'] ?? null,
            ], true),
            'returns' => $this->updatePricedDraft($id, $data, 'sales_returns', 'sales_return_items', 'sales_return_id', ['draft'], [
                'customer_id' => (int) ($data['customer_id'] ?? 0),
                'location_id' => $data['location_id'] ?? null,
                'return_date' => $data['date'] ?? date('Y-m-d'),
                'sales_invoice_id' => !empty($data['sales_invoice_id']) ? (int) $data['sales_invoice_id'] : null,
                'notes' => $data['notes'] ?? null,
            ], true),
            default => throw new AppException('This document cannot be edited', 422),
        };
    }

    public function deleteDraft(string $kind, int $id): void
    {
        $map = [
            'quotations' => ['quotations', 'quotation_items', 'quotation_id', ['draft', 'sent']],
            'orders' => ['sales_orders', 'sales_order_items', 'sales_order_id', ['draft']],
            'deliveries' => ['deliveries', 'delivery_items', 'delivery_id', ['draft']],
            'invoices' => ['sales_invoices', 'sales_invoice_items', 'sales_invoice_id', ['draft']],
            'returns' => ['sales_returns', 'sales_return_items', 'sales_return_id', ['draft']],
        ];
        if (!isset($map[$kind])) {
            throw new AppException('This document cannot be removed', 422);
        }
        [$table, $items, $fk, $ok] = $map[$kind];
        $row = $this->getDoc($table, $items, $fk, $id);
        if (!in_array($row['status'], $ok, true)) {
            throw new AppException('Only draft documents can be removed', 422);
        }
        DB::transaction(function () use ($table, $items, $fk, $id, $row) {
            DB::execute('DELETE FROM `' . $items . '` WHERE `' . $fk . '` = ?', [$id]);
            DB::execute('DELETE FROM `' . $table . '` WHERE id = ?', [$id]);
            AuditService::log('DELETE', $table, $id, $row, null);
        });
    }

    private function updatePricedDraft(int $id, array $data, string $table, string $itemsTable, string $fk, array $ok, array $header, bool $priced): array
    {
        $row = $this->getDoc($table, $itemsTable, $fk, $id);
        if (!in_array($row['status'], $ok, true)) {
            throw new AppException('Only draft documents can be edited', 422);
        }
        if (!empty($header['customer_id']) && (int) $header['customer_id'] <= 0) {
            $header['customer_id'] = (int) ($row['customer_id'] ?? 0);
        }
        $items = $data['items'] ?? [];
        if (!$items) {
            throw new AppException('At least one line is required', 422);
        }
        if ($table === 'sales_returns') {
            $linkedInvId = (int) ($header['sales_invoice_id'] ?? $row['sales_invoice_id'] ?? $data['sales_invoice_id'] ?? 0);
            $this->validateReturnPayload(array_merge($data, [
                'items' => $items,
                'customer_id' => (int) ($header['customer_id'] ?? $row['customer_id'] ?? 0),
                'sales_invoice_id' => $linkedInvId,
            ]), $id);
            if ($linkedInvId > 0) {
                $items = $this->priceReturnItemsFromInvoice($linkedInvId, $items);
            }
        }
        $refCol = DocReference::column($table);
        if ($refCol !== null && (array_key_exists('doc_reference', $data) || array_key_exists('supplier_reference', $data))) {
            $refValue = DocReference::fromPayload($data);
            if (DocReference::isInternal($data)) {
                $header[$refCol] = $refValue;
            } else {
                $header[$refCol] = DocReference::assertValue($table, $refValue, $id);
            }
        }
        return DB::transaction(function () use ($id, $items, $table, $itemsTable, $fk, $header, $priced, $row, $data) {
            $subtotal = $tax = $discount = 0;
            $mapped = [];
            $exclusiveSalesTax = $itemsTable === 'sales_invoice_items';
            foreach ($items as $item) {
                $qty = (float) $item['quantity'];
                if ($qty <= 0) {
                    throw new AppException('Quantity must be greater than zero', 422);
                }
                $price = (float) ($item['unit_price'] ?? $item['unit_cost'] ?? 0);
                $pid = (int) ($item['product_id'] ?? 0);
                $unitId = (int) ($item['unit_id'] ?? 0);
                if ($pid <= 0 || $unitId <= 0) {
                    throw new AppException('Each line needs a valid product and unit', 422);
                }
                $disc = 0.0; // document-level discount only
                $rate = (float) ($item['tax_rate'] ?? 0);
                $base = ($qty * $price) - $disc;
                $taxAmt = $exclusiveSalesTax ? 0.0 : ($base * ($rate / 100));
                $subtotal += $qty * $price;
                $tax += $taxAmt;
                $discount += $disc;
                $line = [
                    $fk => $id,
                    'product_id' => $pid,
                    'unit_id' => $unitId,
                    'quantity' => Money::round($qty),
                    'line_total' => Money::round($exclusiveSalesTax ? ($qty * $price) : ($base + $taxAmt)),
                ];
                if ($itemsTable !== 'sales_return_items') {
                    $line['tax_rate'] = Money::round($rate);
                    $line['discount_amount'] = Money::round($disc);
                }
                if ($priced) {
                    $line['unit_price'] = Money::round($price);
                }
                if ($itemsTable !== 'sales_invoice_items' && isset($item['unit_cost']) && $itemsTable !== 'sales_return_items') {
                    $line['unit_cost'] = Money::round($item['unit_cost']);
                }
                if ($itemsTable === 'sales_return_items') {
                    self::ensureSalesReturnExtensions();
                    $line['restock_to_inventory'] = !array_key_exists('restock_to_inventory', $item)
                        || (int) $item['restock_to_inventory'] !== 0 ? 1 : 0;
                }
                $mapped[] = $line;
            }
            if ($itemsTable === 'sales_return_items') {
                $linkedInvId = (int) ($header['sales_invoice_id'] ?? $row['sales_invoice_id'] ?? 0);
                $totals = $this->computeReturnTotalsFromInvoice($linkedInvId, $subtotal);
                $header['total_amount'] = Money::round($totals['total']);
                $header = array_merge($header, $this->returnDraftMoneyFields($data));
            } else {
                $totals = $this->withDocDiscount([
                    'subtotal' => $subtotal,
                    'tax' => $exclusiveSalesTax ? 0 : $tax,
                    'discount' => $discount,
                ], $data);
                if ($exclusiveSalesTax) {
                    $totals = $this->applyExclusiveSalesInvoiceTotals($totals, $mapped, $items);
                }
                $header['subtotal'] = Money::round($totals['subtotal']);
                $header['tax_amount'] = Money::round($totals['tax']);
                $header['discount_amount'] = Money::round($totals['discount']);
                $header['total_amount'] = Money::round($totals['total']);
            }
            DB::update($table, $header, 'id = ?', [$id]);
            DB::execute('DELETE FROM `' . $itemsTable . '` WHERE `' . $fk . '` = ?', [$id]);
            foreach ($mapped as $line) {
                DB::insert($itemsTable, $line);
            }
            AuditService::log('UPDATE', $table, $id, $row, $header);
            return $this->getDoc($table, $itemsTable, $fk, $id);
        });
    }

    /**
     * Return credit mirrors linked invoice: document discount & tax scale with returned line subtotal.
     */
    private function computeReturnTotalsFromInvoice(int $invoiceId, float $returnLineSubtotal): array
    {
        $returnLineSubtotal = max(0, $returnLineSubtotal);
        if ($invoiceId <= 0) {
            return [
                'subtotal' => Money::round($returnLineSubtotal),
                'discount' => 0,
                'tax' => 0,
                'total' => Money::round($returnLineSubtotal),
            ];
        }
        $inv = DB::fetch(
            'SELECT subtotal, discount_amount, tax_amount, total_amount FROM sales_invoices WHERE id = ? AND company_id = ?',
            [$invoiceId, Context::companyId()]
        );
        if (!$inv) {
            return [
                'subtotal' => Money::round($returnLineSubtotal),
                'discount' => 0,
                'tax' => 0,
                'total' => Money::round($returnLineSubtotal),
            ];
        }
        $invSub = (float) ($inv['subtotal'] ?? 0);
        if ($invSub <= 0.0001) {
            $invSub = (float) (DB::fetch(
                'SELECT COALESCE(SUM(line_total), 0) s FROM sales_invoice_items WHERE sales_invoice_id = ?',
                [$invoiceId]
            )['s'] ?? 0);
        }
        if ($invSub <= 0.0001) {
            return [
                'subtotal' => Money::round($returnLineSubtotal),
                'discount' => 0,
                'tax' => 0,
                'total' => Money::round($returnLineSubtotal),
            ];
        }
        $share = min(1, max(0, $returnLineSubtotal / $invSub));
        $invTotal = (float) ($inv['total_amount'] ?? 0);
        $discShare = Money::round((float) ($inv['discount_amount'] ?? 0) * $share);
        $taxShare = Money::round((float) ($inv['tax_amount'] ?? 0) * $share);
        $total = Money::round($returnLineSubtotal * ($invTotal / $invSub));
        return [
            'subtotal' => Money::round($returnLineSubtotal),
            'discount' => $discShare,
            'tax' => $taxShare,
            'total' => $total,
        ];
    }

    private function withDocDiscount(array $totals, ?array $data = null): array
    {
        $data = $data ?? [];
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
        $sub = (float) $totals['subtotal'];
        $tax = (float) $totals['tax'];
        $net = max(0, $sub - $disc);
        if ($disc > 0.0001 && $sub > 0.0001 && $tax > 0.0001) {
            // Document discount reduces taxable sales; VAT is on net after discount.
            $totals['tax'] = Money::round($tax * ($net / $sub));
        }
        $totals['total'] = Money::round($net + (float) $totals['tax']);
        return $totals;
    }

    /** VAT on sales invoices: % of (subtotal − discount), added to grand total; line_total excludes tax. */
    private function salesInvoiceVatRateFromPayload(array $items): float
    {
        $rate = 0.0;
        foreach ($items as $item) {
            $r = (float) ($item['tax_rate'] ?? 0);
            if ($r > 0.0001) {
                $rate = max($rate, $r);
            }
        }
        return $rate;
    }

    private function applyExclusiveSalesInvoiceTotals(array $totals, array &$mapped, array $payloadItems): array
    {
        $rate = $this->salesInvoiceVatRateFromPayload($payloadItems);
        $sub = (float) $totals['subtotal'];
        $disc = (float) $totals['discount'];
        $net = max(0, $sub - $disc);
        if ($rate <= 0.0001) {
            $totals['tax'] = 0.0;
            $totals['total'] = Money::round($net);
        } else {
            $totals['tax'] = Money::round($net * ($rate / 100));
            $totals['total'] = Money::round(max(0, $net + (float) $totals['tax']));
        }
        foreach ($mapped as &$row) {
            $qty = (float) ($row['quantity'] ?? 0);
            $price = (float) ($row['unit_price'] ?? 0);
            $row['line_total'] = Money::round($qty * $price);
            $row['tax_rate'] = Money::round($rate > 0.0001 ? $rate : 0);
        }
        unset($row);
        return $totals;
    }

    private static function assertNotBelowCost(int $productId, string $name, int $unitId, float $unitPrice): void
    {
        $floor = ProductService::minSellPriceForUnit($productId, $unitId);
        if ($floor <= 0) {
            return;
        }
        if ($floor > 0 && $unitPrice + 0.0001 < $floor) {
            throw new AppException(
                $name . ' — sales price cannot be below stock avg cost (WAC) (' . Money::round($floor) . ')',
                422,
                ['product_id' => $productId, 'min_price' => $floor, 'unit_price' => $unitPrice]
            );
        }
    }

    /** Weighted average base-unit cost from posted delivery inventory issues. */
    private function deliveryIssueUnitCostPerBase(int $deliveryId, int $productId): ?float
    {
        $row = DB::fetch(
            'SELECT COALESCE(SUM(qty_out * unit_cost), 0) tc, COALESCE(SUM(qty_out), 0) tq
             FROM inventory_transactions
             WHERE reference_type = "delivery" AND reference_id = ? AND product_id = ? AND qty_out > 0',
            [$deliveryId, $productId]
        );
        if (!$row || (float) ($row['tq'] ?? 0) <= 0.0000001) {
            return null;
        }
        return (float) $row['tc'] / (float) $row['tq'];
    }

    /**
     * Return credit follows the linked invoice: effective unit = line_total ÷ sold qty (incl. line tax).
     * Browser-sent prices and totals are ignored.
     */
    private function priceReturnItemsFromInvoice(int $invoiceId, array $items): array
    {
        if ($invoiceId <= 0) {
            return $items;
        }
        $out = [];
        foreach ($items as $item) {
            $rq = (float) ($item['quantity'] ?? 0);
            if ($rq <= 0.0001) {
                continue;
            }
            $pid = (int) ($item['product_id'] ?? 0);
            $uid = (int) ($item['unit_id'] ?? 0);
            $invLine = DB::fetch(
                'SELECT quantity, unit_price, line_total, tax_rate, discount_amount
                 FROM sales_invoice_items
                 WHERE sales_invoice_id = ? AND product_id = ? AND unit_id = ?
                 ORDER BY id ASC LIMIT 1',
                [$invoiceId, $pid, $uid]
            );
            if (!$invLine) {
                throw new AppException('Product is not on the selected invoice', 422, ['product_id' => $pid]);
            }
            $soldQty = (float) ($invLine['quantity'] ?? 0);
            $lineTotal = (float) ($invLine['line_total'] ?? 0);
            $unitEff = $soldQty > 0.0001
                ? ($lineTotal / $soldQty)
                : (float) ($invLine['unit_price'] ?? 0);
            $out[] = array_merge($item, [
                'product_id' => $pid,
                'unit_id' => $uid,
                'quantity' => $rq,
                'unit_price' => Money::round($unitEff),
            ]);
        }
        if (!$out) {
            throw new AppException('At least one line is required', 422);
        }
        return $out;
    }

    /** Draft save + post: return lines must fit a linked posted invoice. */
    private function validateReturnPayload(array $data, int $excludeReturnId = 0): void
    {
        $items = $data['items'] ?? [];
        if (!$items) {
            throw new AppException('At least one line is required', 422);
        }
        $invoiceId = (int) ($data['sales_invoice_id'] ?? 0);
        if ($invoiceId <= 0) {
            throw new AppException('Select a posted sales invoice for this return', 422);
        }
        $companyId = Context::companyId();
        $inv = DB::fetch('SELECT * FROM sales_invoices WHERE id = ? AND company_id = ?', [$invoiceId, $companyId]);
        if (!$inv) {
            throw new AppException('Sales invoice not found', 404);
        }
        if (!in_array((string) ($inv['status'] ?? ''), ['posted', 'paid', 'partial'], true)) {
            throw new AppException('Only posted, paid, or partial invoices can be returned against', 422);
        }
        $custId = (int) ($data['customer_id'] ?? 0);
        if ($custId <= 0) {
            $custId = (int) ($inv['customer_id'] ?? 0);
        }
        if ((int) $inv['customer_id'] !== $custId) {
            throw new AppException('Return customer must match the invoice customer', 422);
        }
        foreach ($items as $item) {
            $qty = (float) ($item['quantity'] ?? 0);
            if ($qty <= 0.0001) {
                continue;
            }
            $pid = (int) ($item['product_id'] ?? 0);
            $uid = (int) ($item['unit_id'] ?? 0);
            $onInv = (float) (DB::fetch(
                'SELECT COALESCE(SUM(quantity), 0) q FROM sales_invoice_items
                 WHERE sales_invoice_id = ? AND product_id = ? AND unit_id = ?',
                [$invoiceId, $pid, $uid]
            )['q'] ?? 0);
            if ($onInv <= 0.0001) {
                throw new AppException('Product is not on the selected invoice', 422, ['product_id' => $pid]);
            }
            $already = $this->returnedQtyOnInvoice($invoiceId, $pid, $uid, $excludeReturnId);
            $max = $onInv - $already;
            if ($qty > $max + 0.0001) {
                throw new AppException(
                    'Return qty ' . Money::round($qty) . ' exceeds remaining on invoice (' . Money::round(max(0, $max)) . ')',
                    422,
                    ['product_id' => $pid, 'max_qty' => max(0, $max)]
                );
            }
        }
    }

    private function assertReturnCanPost(array $ret, int $returnId): void
    {
        if (empty($ret['items'])) {
            throw new AppException('Add at least one product line before posting', 422);
        }
        $this->validateReturnPayload($ret, $returnId);
    }

    /** Qty already returned (posted) against an invoice line identity. */
    private function returnedQtyOnInvoice(int $invoiceId, int $productId, int $unitId, int $excludeReturnId = 0): float
    {
        $row = DB::fetch(
            'SELECT COALESCE(SUM(sri.quantity), 0) q
             FROM sales_return_items sri
             INNER JOIN sales_returns sr ON sr.id = sri.sales_return_id
             WHERE sr.sales_invoice_id = ? AND sr.status = "posted"
               AND sr.id != ? AND sri.product_id = ? AND sri.unit_id = ?',
            [$invoiceId, $excludeReturnId, $productId, $unitId]
        );
        return (float) ($row['q'] ?? 0);
    }

    /** Pick linked invoice or the only customer invoice that fits these return lines. */
    private function resolveReturnSalesInvoiceId(array $ret, int $returnId): int
    {
        $explicit = (int) ($ret['sales_invoice_id'] ?? 0);
        if ($explicit > 0) {
            return $explicit;
        }
        $companyId = (int) $ret['company_id'];
        $custId = (int) $ret['customer_id'];
        $candidates = DB::fetchAll(
            'SELECT id FROM sales_invoices
             WHERE company_id = ? AND customer_id = ?
               AND status IN ("posted","paid","partial")
             ORDER BY id DESC LIMIT 40',
            [$companyId, $custId]
        );
        $matches = [];
        foreach ($candidates as $row) {
            $invId = (int) $row['id'];
            if ($this->returnFitsInvoice($ret, $invId, $returnId)) {
                $matches[] = $invId;
            }
        }
        if (count($matches) === 1) {
            return $matches[0];
        }
        if (count($matches) > 1) {
            throw new AppException(
                'Several invoices match this return. Open the original invoice and use Sales return, or set sales invoice on the return.',
                422
            );
        }
        return 0;
    }

    private function returnFitsInvoice(array $ret, int $invoiceId, int $excludeReturnId): bool
    {
        foreach ($ret['items'] as $item) {
            $need = (float) $item['quantity'];
            if ($need <= 0.0001) {
                continue;
            }
            $onInv = (float) (DB::fetch(
                'SELECT COALESCE(SUM(quantity), 0) q FROM sales_invoice_items
                 WHERE sales_invoice_id = ? AND product_id = ? AND unit_id = ?',
                [$invoiceId, (int) $item['product_id'], (int) $item['unit_id']]
            )['q'] ?? 0);
            if ($need > $onInv + 0.0001) {
                return false;
            }
        }
        return !empty($ret['items']);
    }

    /** After post: keep invoice lines intact; adjust paid/status and wallet refund only. */
    /**
     * Apply a freshly posted return to its invoice: only the money actually
     * refunded out of a wallet may lower paid_amount. A return kept as
     * customer credit ("credit" method) settles through A/R instead, so the
     * invoice keeps showing the cash the customer really paid.
     *
     * @param float|null $cashRefund Amount refunded from a money account (as
     *                               decided by the poster); null = stored value.
     */
    private function applyPostedReturnToInvoice(
        array $ret,
        int $returnId,
        int $journalEntryId,
        int $moneyAccountId = 0,
        ?float $cashRefund = null
    ): void {
        $invoiceId = $this->resolveReturnSalesInvoiceId($ret, $returnId);
        if ($invoiceId <= 0) {
            return;
        }
        if (empty($ret['sales_invoice_id'])) {
            DB::update('sales_returns', ['sales_invoice_id' => $invoiceId], 'id = ?', [$returnId]);
        }
        $inv = DB::fetch(
            'SELECT * FROM sales_invoices WHERE id = ? AND company_id = ? FOR UPDATE',
            [$invoiceId, (int) $ret['company_id']]
        );
        if (!$inv) {
            throw new AppException('Linked sales invoice not found', 404);
        }
        if ((int) $inv['customer_id'] !== (int) $ret['customer_id']) {
            throw new AppException('Return customer does not match the sales invoice', 422);
        }
        if (!in_array((string) ($inv['status'] ?? ''), ['posted', 'paid', 'partial'], true)) {
            throw new AppException('Linked invoice must be posted before applying a return', 422);
        }

        $refundCash = Money::round(max(0, $cashRefund !== null
            ? $cashRefund
            : (float) ($ret['cash_refund_amount'] ?? 0)));
        $oldPaid = (float) ($inv['paid_amount'] ?? 0);
        $newPaid = Money::round(max(0, $oldPaid - $refundCash));
        $paidReduction = Money::round($oldPaid - $newPaid);
        $returnedTotal = $this->sumPostedReturnsOnInvoice($invoiceId);
        $invoiceTotal = (float) ($inv['total_amount'] ?? 0);
        $status = $this->salesInvoiceStatusAfterReturns($invoiceTotal, $newPaid, $returnedTotal);

        DB::update('sales_invoices', [
            'paid_amount' => $newPaid,
            'status' => $status,
        ], 'id = ?', [$invoiceId]);
        try {
            DB::update('sales_returns', ['paid_reduction_amount' => $paidReduction], 'id = ?', [$returnId]);
        } catch (\Throwable $e) {
            // column may be missing on older DBs (only the exact restore loses precision)
        }

        if ($refundCash > 0.0001) {
            $walletId = $moneyAccountId > 0 ? $moneyAccountId : (int) ($ret['money_account_id'] ?? 0);
            $this->recordReturnRefund($inv, $ret, $returnId, $journalEntryId, $refundCash, $walletId);
        }
    }

    /** How much of this return hits AR vs can be refunded from a money account. */
    private function computeReturnSettlement(int $invoiceId, float $returnAmt, int $companyId, int $excludeReturnId = 0): array
    {
        $returnAmt = Money::round(max(0, $returnAmt));
        $paid = 0.0;
        $netInv = 0.0;
        $outstanding = 0.0;
        if ($invoiceId > 0) {
            $inv = DB::fetch(
                'SELECT total_amount, paid_amount FROM sales_invoices WHERE id = ? AND company_id = ?',
                [$invoiceId, $companyId]
            );
            if ($inv) {
                $paid = (float) ($inv['paid_amount'] ?? 0);
                $returnedBefore = $this->sumPostedReturnsOnInvoice($invoiceId, $excludeReturnId);
                $netInv = max(0, (float) ($inv['total_amount'] ?? 0) - $returnedBefore);
                $outstanding = max(0, $netInv - $paid);
            }
        }
        $arCredit = min($returnAmt, $outstanding);
        $refundableCash = max(0, $returnAmt - $arCredit);
        return [
            'return_amount' => $returnAmt,
            'net_invoice_before' => Money::round($netInv),
            'paid_on_invoice' => Money::round($paid),
            'outstanding_before' => Money::round($outstanding),
            'ar_credit' => Money::round($arCredit),
            'refundable_cash' => Money::round($refundableCash),
        ];
    }

    private function assertMoneyAccountForRefund(int $moneyAccountId, int $companyId, float $amount): void
    {
        if ($moneyAccountId <= 0 || $amount <= 0.0001) {
            return;
        }
        $row = DB::fetch(
            'SELECT id, company_id, is_active, gl_account_id, name FROM money_accounts WHERE id = ?',
            [$moneyAccountId]
        );
        if (!$row || (int) ($row['company_id'] ?? 0) !== $companyId) {
            throw new AppException('Money account not found', 404);
        }
        if ((int) ($row['is_active'] ?? 0) !== 1) {
            throw new AppException('Money account is not active', 422);
        }
        if (empty($row['gl_account_id'])) {
            throw new AppException('Money account has no linked GL account', 422);
        }
        $money = new MoneyAccountService();
        $bal = $money->balance($moneyAccountId);
        if ($bal + 0.0001 < $amount) {
            throw new AppException(
                'Insufficient balance in ' . ($row['name'] ?? 'account') . ' (available ' . Money::round($bal) . ')',
                422,
                ['available' => Money::round($bal), 'required' => Money::round($amount)]
            );
        }
    }

    private function moneyAccountGlId(int $moneyAccountId, int $companyId): int
    {
        $row = DB::fetch(
            'SELECT gl_account_id FROM money_accounts WHERE id = ? AND company_id = ? AND is_active = 1',
            [$moneyAccountId, $companyId]
        );
        if (!$row || empty($row['gl_account_id'])) {
            throw new AppException('Invalid money account for refund', 422);
        }
        return (int) $row['gl_account_id'];
    }

    /** Undo paid/status adjustments when a posted return is voided or reversed (invoice lines unchanged). */
    private function revertReturnOnInvoice(array $ret, int $returnId): void
    {
        $invoiceId = (int) ($ret['sales_invoice_id'] ?? 0);
        if ($invoiceId <= 0) {
            return;
        }
        $inv = DB::fetch(
            'SELECT * FROM sales_invoices WHERE id = ? AND company_id = ? FOR UPDATE',
            [$invoiceId, (int) $ret['company_id']]
        );
        if (!$inv) {
            return;
        }
        $restore = $this->returnPaidReduction($ret);
        $invoiceTotal = (float) ($inv['total_amount'] ?? 0);
        $newPaid = Money::round(min($invoiceTotal, (float) ($inv['paid_amount'] ?? 0) + $restore));
        $returnedTotal = $this->sumPostedReturnsOnInvoice($invoiceId, $returnId);
        $status = $this->salesInvoiceStatusAfterReturns($invoiceTotal, $newPaid, $returnedTotal);
        DB::update('sales_invoices', [
            'paid_amount' => $newPaid,
            'status' => $status,
        ], 'id = ?', [$invoiceId]);
        // The reduction has been handed back once; never restore it twice.
        try {
            DB::update('sales_returns', ['paid_reduction_amount' => 0], 'id = ?', [$returnId]);
        } catch (\Throwable $e) {
            // column may be missing on older DBs
        }
    }

    /**
     * How much of the invoice's paid_amount this posted return took away.
     * New rows store it exactly; older rows are recovered from the cash
     * refund they recorded, and — because a "credit" return could previously
     * be paid out of a wallet by mistake — from that wallet payout.
     */
    private function returnPaidReduction(array $ret): float
    {
        $stored = Money::round((float) ($ret['paid_reduction_amount'] ?? 0));
        if ($stored > 0.0001) {
            return $stored;
        }
        $method = strtolower(trim((string) ($ret['refund_method'] ?? '')));
        $cash = Money::round((float) ($ret['cash_refund_amount'] ?? 0));
        if ($cash > 0.0001 && ($method === '' || $method === 'wallet')) {
            return $cash;
        }
        if ($method === 'credit') {
            $row = DB::fetch(
                'SELECT COALESCE(SUM(amount), 0) AS s FROM money_account_txns
                 WHERE reference_type = "sales_return" AND reference_id = ? AND txn_type = "out"',
                [(int) ($ret['id'] ?? 0)]
            );
            return Money::round((float) ($row['s'] ?? 0));
        }
        return 0.0;
    }

    private function sumPostedReturnsOnInvoice(int $invoiceId, int $excludeReturnId = 0): float
    {
        $sql = 'SELECT COALESCE(SUM(total_amount), 0) t FROM sales_returns
                WHERE sales_invoice_id = ? AND status = "posted"';
        $params = [$invoiceId];
        if ($excludeReturnId > 0) {
            $sql .= ' AND id != ?';
            $params[] = $excludeReturnId;
        }
        $row = DB::fetch($sql, $params);
        return (float) ($row['t'] ?? 0);
    }

    /** Cash actually paid back to the customer for posted returns on this invoice. */
    private function sumRefundedOnInvoice(int $invoiceId, int $excludeReturnId = 0): float
    {
        self::touchReturnSchema();
        $sql = 'SELECT COALESCE(SUM(cash_refund_amount), 0) t FROM sales_returns
                WHERE sales_invoice_id = ? AND status = "posted"';
        $params = [$invoiceId];
        if ($excludeReturnId > 0) {
            $sql .= ' AND id != ?';
            $params[] = $excludeReturnId;
        }
        try {
            $row = DB::fetch($sql, $params);
        } catch (\Throwable $e) {
            // column may be missing on older DBs
            return 0.0;
        }
        return (float) ($row['t'] ?? 0);
    }

    private function salesInvoiceStatusAfterReturns(float $invoiceTotal, float $paidAmount, float $returnedTotal): string
    {
        $net = max(0, $invoiceTotal - $returnedTotal);
        if ($net <= 0.0001) {
            return 'posted';
        }
        if ($paidAmount >= $net - 0.0001) {
            return 'paid';
        }
        if ($paidAmount > 0.0001) {
            return 'partial';
        }
        return 'posted';
    }

    private function resolveInvoiceRefundMoneyAccount(int $invoiceId): int
    {
        $companyId = Context::companyId();
        $row = DB::fetch(
            'SELECT p.money_account_id FROM payment_allocations pa
             INNER JOIN payments p ON p.id = pa.payment_id
             WHERE pa.sales_invoice_id = ? AND pa.invoice_type = "sales"
               AND p.status = "posted" AND p.money_account_id IS NOT NULL
             ORDER BY pa.amount DESC, pa.id DESC LIMIT 1',
            [$invoiceId]
        );
        if (!empty($row['money_account_id'])) {
            return (int) $row['money_account_id'];
        }
        $row2 = DB::fetch(
            'SELECT money_account_id FROM money_account_txns
             WHERE company_id = ? AND reference_type = "sales_invoice" AND reference_id = ?
               AND txn_type IN ("in","transfer_in") AND money_account_id IS NOT NULL
             ORDER BY amount DESC, id DESC LIMIT 1',
            [$companyId, $invoiceId]
        );
        if (!empty($row2['money_account_id'])) {
            return (int) $row2['money_account_id'];
        }
        $row3 = DB::fetch(
            'SELECT money_account_id FROM money_account_txns
             WHERE company_id = ? AND reference_type IN ("sales","sales_invoice") AND reference_id = ?
               AND txn_type IN ("in","transfer_in") AND money_account_id IS NOT NULL
             ORDER BY amount DESC, id DESC LIMIT 1',
            [$companyId, $invoiceId]
        );
        return (int) ($row3['money_account_id'] ?? 0);
    }

    /** Optional refund wallet saved on draft returns (used when posting). */
    private function returnDraftMoneyFields(array $data): array
    {
        self::ensureSalesReturnExtensions();
        $out = [];
        if (array_key_exists('money_account_id', $data)) {
            $mid = (int) ($data['money_account_id'] ?? 0);
            $out['money_account_id'] = $mid > 0 ? $mid : null;
        }
        if (!empty($data['refund_method'])) {
            $rm = strtolower(trim((string) $data['refund_method']));
            if (in_array($rm, ['wallet', 'credit'], true)) {
                $out['refund_method'] = $rm;
            }
        }
        return $out;
    }

    private function recordReturnRefund(array $inv, array $ret, int $returnId, int $journalEntryId, float $amount, int $moneyAccountId = 0): void
    {
        $accountId = $moneyAccountId > 0 ? $moneyAccountId : $this->resolveInvoiceRefundMoneyAccount((int) $inv['id']);
        if ($accountId <= 0) {
            throw new AppException('Money account is required to record this refund', 422);
        }
        $money = new MoneyAccountService();
        $money->recordDocument($accountId, [
            'txn_date' => $ret['return_date'] ?? date('Y-m-d'),
            'txn_type' => 'out',
            'amount' => Money::round($amount),
            'reference_type' => 'sales_return',
            'reference_id' => $returnId,
            'reference_no' => $ret['return_no'] ?? '',
            'journal_entry_id' => $journalEntryId,
            'memo' => 'Customer refund · ' . ($inv['invoice_no'] ?? '') . ' · ' . ($ret['return_no'] ?? ''),
        ]);
    }

    /** Per-base-unit cost to restore on sales return (historical invoice line cost when linked). */
    private function resolveSalesReturnUnitCost(array $ret, array $item, array $product): float
    {
        $invoiceId = (int) ($ret['sales_invoice_id'] ?? 0);
        if ($invoiceId > 0) {
            $line = DB::fetch(
                'SELECT unit_cost FROM sales_invoice_items
                 WHERE sales_invoice_id = ? AND product_id = ?
                 ORDER BY id ASC LIMIT 1',
                [$invoiceId, (int) $item['product_id']]
            );
            $hist = (float) ($line['unit_cost'] ?? 0);
            if ($hist > 0) {
                return $hist;
            }
        }
        $locId = (int) ($ret['location_id'] ?? 0);
        return InventoryCostService::stockUnitCostBase(
            (int) $item['product_id'],
            $locId > 0 ? $locId : null,
            (int) ($ret['company_id'] ?? Context::companyId())
        );
    }

    /** Posted invoice line COGS (base unit) when voiding / reversing stock. */
    private function restockCostForInvoiceVoid(array $inv, array $item): float
    {
        $posted = Money::round((float) ($item['unit_cost'] ?? 0));
        if ($posted > 0) {
            return $posted;
        }
        return InventoryCostService::stockUnitCostBase(
            (int) $item['product_id'],
            (int) ($inv['location_id'] ?? 0) ?: null,
            (int) ($inv['company_id'] ?? Context::companyId())
        );
    }

    /** Cost layer used when undoing a posted sales return restock. */
    private function restockCostForReturnVoid(array $ret, array $item, array $product): float
    {
        $fromTxn = InventoryCostService::weightedReferenceUnitCost(
            'sales_return',
            (int) $ret['id'],
            (int) $item['product_id'],
            'in'
        );
        if ($fromTxn !== null && $fromTxn > 0) {
            return $fromTxn;
        }
        return $this->resolveSalesReturnUnitCost($ret, $item, $product);
    }
}
