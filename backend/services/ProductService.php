<?php

class ProductService
{
    public function list(array $q): array
    {
        $companyId = Context::companyId();
        // Archived rows are hidden by default; "Archived" in the list asks for
        // them explicitly so they can be restored.
        $archived = (string) ($q['archived'] ?? '');
        $where = [
            'p.company_id = ?',
            in_array($archived, ['1', 'only', 'yes'], true) ? 'p.archived_at IS NOT NULL' : 'p.archived_at IS NULL',
        ];
        $params = [$companyId];
        if ($archived === 'all') {
            $where[1] = '1 = 1';
        }
        if (!empty($q['search'])) {
            $where[] = '(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)';
            $s = '%' . $q['search'] . '%';
            array_push($params, $s, $s, $s);
        }
        if (!empty($q['category_id'])) {
            $where[] = 'p.category_id = ?';
            $params[] = (int) $q['category_id'];
        }
        if (!empty($q['brand_id'])) {
            $where[] = 'p.brand_id = ?';
            $params[] = (int) $q['brand_id'];
        }
        if (!empty($q['lookup']) && empty($q['status'])) {
            $where[] = 'p.status = ?';
            $params[] = 'active';
        }
        if (!empty($q['status'])) {
            $where[] = 'p.status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['product_type'])) {
            $where[] = 'p.product_type = ?';
            $params[] = $q['product_type'];
        }
        // Clothing: filter by the variant axis configuration.
        if (!empty($q['variant_mode'])) {
            if ($q['variant_mode'] === 'variants') {
                $where[] = 'p.variant_mode <> "none"';
            } elseif ($q['variant_mode'] === 'simple') {
                $where[] = 'p.variant_mode = "none"';
            } else {
                $where[] = 'p.variant_mode = ?';
                $params[] = (string) $q['variant_mode'];
            }
        }
        if (!empty($q['gender'])) {
            $where[] = 'p.gender = ?';
            $params[] = (string) $q['gender'];
        }
        if (!empty($q['name_eq'])) {
            $where[] = 'LOWER(TRIM(p.name)) = ?';
            $params[] = mb_strtolower(trim((string) $q['name_eq']));
        }
        $stockExtra = Context::stockExtraSql('sb');
        $wacSub = InventoryCostService::sqlWeightedProductWacSubquery('p', 'sb', $stockExtra);
        $stockSub = '(SELECT COALESCE(SUM(sb.available_quantity), 0) FROM stock_balances sb WHERE sb.product_id = p.id AND sb.company_id = p.company_id' . $stockExtra . ')';
        $expirySub = '(SELECT MIN(bt.expiry_date) FROM stock_balances sb JOIN batches bt ON bt.id = sb.batch_id WHERE sb.product_id = p.id AND COALESCE(sb.available_quantity,0) > 0 AND bt.expiry_date IS NOT NULL' . $stockExtra . ')';
        $batchSub = '(SELECT bt.batch_no FROM stock_balances sb JOIN batches bt ON bt.id = sb.batch_id WHERE sb.product_id = p.id AND COALESCE(sb.available_quantity,0) > 0' . $stockExtra . ' ORDER BY (bt.expiry_date IS NULL), bt.expiry_date ASC LIMIT 1)';
        if (($q['stock'] ?? '') === 'low') {
            $where[] = $stockSub . ' > 0 AND p.reorder_qty > 0 AND ' . $stockSub . ' <= p.reorder_qty';
        } elseif (($q['stock'] ?? '') === 'out') {
            $where[] = $stockSub . ' <= 0';
        } elseif (($q['stock'] ?? '') === 'in') {
            $where[] = $stockSub . ' > GREATEST(p.reorder_qty, 0)';
        }
        if (!empty($q['supplier_id'])) {
            $where[] = 'EXISTS (SELECT 1 FROM product_suppliers psu WHERE psu.product_id = p.id AND psu.supplier_id = ?)';
            $params[] = (int) $q['supplier_id'];
        }
        if (($q['price'] ?? '') === 'none') {
            $where[] = 'COALESCE(p.sale_price, 0) <= 0';
        } elseif (($q['price'] ?? '') === 'set') {
            $where[] = 'COALESCE(p.sale_price, 0) > 0';
        }
        if (($q['expiry'] ?? '') === 'expired') {
            $where[] = $expirySub . ' IS NOT NULL AND ' . $expirySub . ' < CURDATE()';
        } elseif (($q['expiry'] ?? '') === 'near') {
            $where[] = $expirySub . ' IS NOT NULL AND ' . $expirySub . ' >= CURDATE() AND ' . $expirySub . ' <= DATE_ADD(CURDATE(), INTERVAL 90 DAY)';
        }
        $sortMap = [
            'name' => 'p.name',
            'sku' => 'p.sku',
            'sale_price' => 'p.sale_price',
            'created_at' => 'p.id',
            'stock' => 'stock',
            'expiry_date' => 'expiry_date',
            'supplier_name' => 'supplier_name',
        ];
        $sort = $sortMap[$q['sort'] ?? 'name'] ?? 'p.name';
        $dir = strtolower($q['dir'] ?? 'asc') === 'desc' ? 'DESC' : 'ASC';
        $isLookup = !empty($q['lookup']);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min($isLookup ? 500 : 250, max(10, (int) ($q['per_page'] ?? ($isLookup ? 500 : 25))));
        $sqlWhere = implode(' AND ', $where);
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM products p WHERE ' . $sqlWhere, $params)['c'];
        $offset = ($page - 1) * $per;
        // Preferred supplier (highest priority, then latest known cost).
        $supplierIdSub = '(SELECT ps.supplier_id FROM product_suppliers ps WHERE ps.product_id = p.id'
            . ' ORDER BY ps.is_preferred DESC, ps.last_cost DESC, ps.id ASC LIMIT 1)';
        $supplierNameSub = '(SELECT s.name FROM product_suppliers ps JOIN suppliers s ON s.id = ps.supplier_id'
            . ' WHERE ps.product_id = p.id AND s.company_id = p.company_id'
            . ' ORDER BY ps.is_preferred DESC, ps.last_cost DESC, ps.id ASC LIMIT 1)';
        $rows = DB::fetchAll(
            'SELECT p.*, c.name AS category_name, b.name AS brand_name, u.name AS unit_name, t.rate AS tax_rate,
                    ' . $stockSub . ' AS stock,
                    ' . $expirySub . ' AS expiry_date,
                    ' . $batchSub . ' AS batch_number,
                    ' . $supplierIdSub . ' AS supplier_id,
                    ' . $supplierNameSub . ' AS supplier_name,
                    (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS variant_count,
                    (SELECT COALESCE(SUM(sb.available_quantity), 0) FROM stock_balances sb WHERE sb.product_id = p.id AND sb.variant_id IS NOT NULL) AS variant_stock,
                    (SELECT COUNT(*) FROM product_images pi WHERE pi.product_id = p.id) AS image_count,
                    ' . $wacSub . ' AS avg_cost
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN units u ON u.id = p.unit_id
             LEFT JOIN taxes t ON t.id = p.tax_id
             WHERE ' . $sqlWhere . '
             ORDER BY ' . $sort . ' ' . $dir . '
             LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        foreach ($rows as &$r) {
            self::enrichAvgCostFields($r, $companyId);
            $r['min_sell_price'] = self::floorFromRow($r);
        }
        unset($r);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    /** Product picker for sales/POS — includes stock qty and qty-weighted WAC (avg_cost). */
    public function lookupList(string $q = '', string $barcode = ''): array
    {
        $cid = Context::companyId();
        $stockExtra = Context::stockExtraSql('sb');
        $wacSub = InventoryCostService::sqlProductWacCoalesce('p');
        $stockSub = '(SELECT COALESCE(SUM(sb.available_quantity), 0) FROM stock_balances sb WHERE sb.product_id = p.id AND sb.company_id = p.company_id' . $stockExtra . ')';
        $baseSelect = 'SELECT p.id, p.sku, p.barcode, p.name, p.sale_price, p.cost_price, p.unit_id, p.product_type,
                    p.variant_mode, p.gender, u.name AS unit_name,
                    ' . $stockSub . ' AS stock,
                    ' . $wacSub . ' AS wac,
                    ' . $wacSub . ' AS avg_cost,
                    (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS variant_count,
                    t.rate AS tax_rate
             FROM products p
             LEFT JOIN units u ON u.id = p.unit_id
             LEFT JOIN taxes t ON t.id = p.tax_id';
        if ($barcode !== '') {
            $row = DB::fetch(
                $baseSelect . '
                 WHERE p.company_id = ? AND p.status = "active" AND p.archived_at IS NULL
                   AND (p.barcode = ? OR p.sku = ?) LIMIT 1',
                [$cid, $barcode, $barcode]
            );
            if (!$row) {
                return [];
            }
            $row['min_sell_price'] = self::floorFromRow($row);
            return $row;
        }
        $like = '%' . $q . '%';
        $searchSql = $q === ''
            ? ''
            : ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)';
        $params = [$cid];
        if ($q !== '') {
            array_push($params, $like, $like, $like);
        }
        $rows = DB::fetchAll(
            $baseSelect . '
             WHERE p.company_id = ? AND p.status = "active" AND p.archived_at IS NULL' . $searchSql . '
             ORDER BY p.name',
            $params
        );
        foreach ($rows as &$r) {
            $r['min_sell_price'] = self::floorFromRow($r);
        }
        unset($r);
        return $rows;
    }

    /** Minimum unit price floor for sales — stock WAC only (never catalog cost_price). */
    public static function floorFromRow(array $row): float
    {
        $wac = (float) ($row['wac'] ?? $row['avg_cost'] ?? 0);
        return $wac > 0.0000001 ? (float) Money::round($wac) : 0.0;
    }

    public static function minSellPrice(int $productId): float
    {
        $companyId = Context::companyId();
        $locId = (int) Context::locationId();
        $wac = InventoryCostService::stockUnitCostBase($productId, $locId > 0 ? $locId : null, $companyId);
        if ($wac <= 0.0000001) {
            $wac = InventoryCostService::getWeightedProductWac($productId, $companyId, null);
        }
        return (float) Money::round($wac);
    }

    /** Minimum sales price for one unit (cost/WAC is stored per base unit). */
    public static function minSellPriceForUnit(int $productId, int $unitId): float
    {
        $baseMin = self::minSellPrice($productId);
        if ($baseMin <= 0) {
            return 0.0;
        }
        $row = DB::fetch('SELECT unit_id FROM products WHERE id = ?', [$productId]);
        $baseUnitId = (int) ($row['unit_id'] ?? 0);
        if ($unitId <= 0 || $unitId === $baseUnitId) {
            return $baseMin;
        }
        try {
            $factor = (new InventoryService())->convertToBase($productId, $unitId, 1.0);
            if ($factor > 0.0000001) {
                return (float) Money::round($baseMin * $factor);
            }
        } catch (AppException $e) {
            // fall through to base min
        }
        return $baseMin;
    }

    /**
     * Catalog cost is per product base unit (products.unit_id). Push it to every stock layer.
     * Used when cost is edited or after purchase — “last cost” visible everywhere.
     */
    public static function syncStockAvgCostFromCatalog(int $productId, ?float $catalogCost = null, ?int $companyId = null): void
    {
        $cid = $companyId ?? Context::companyId();
        if ($productId <= 0 || $cid <= 0) {
            return;
        }
        $cost = $catalogCost;
        if ($cost === null) {
            $p = DB::fetch('SELECT cost_price FROM products WHERE id = ? AND company_id = ?', [$productId, $cid]);
            $cost = (float) ($p['cost_price'] ?? 0);
        }
        $baseCost = (float) Money::round($cost);
        if ($baseCost <= 0) {
            return;
        }
        DB::execute(
            'UPDATE stock_balances SET avg_cost = ? WHERE product_id = ? AND company_id = ?',
            [$baseCost, $productId, $cid]
        );
    }

    /**
     * Push qty-weighted WAC into products.cost_price so catalog matches inventory everywhere.
     * Does not overwrite stock_balances.avg_cost (layers keep true WAC).
     */
    public static function syncCatalogCostFromWeightedWac(int $productId, ?int $companyId = null): bool
    {
        $cid = $companyId ?? Context::companyId();
        if ($productId <= 0 || $cid <= 0) {
            return false;
        }
        $wac = InventoryCostService::getWeightedProductWac($productId, $cid, null);
        if ($wac <= 0.0000001) {
            return false;
        }
        $wac = (float) Money::round($wac);
        $row = DB::fetch(
            'SELECT cost_price, product_type FROM products WHERE id = ? AND company_id = ?',
            [$productId, $cid]
        );
        if (!$row || ($row['product_type'] ?? '') === 'service') {
            return false;
        }
        $old = (float) ($row['cost_price'] ?? 0);
        if (abs($old - $wac) <= 0.00001) {
            return false;
        }
        DB::update('products', ['cost_price' => $wac], 'id = ? AND company_id = ?', [$productId, $cid]);
        return true;
    }

    /** After stock movement — at most once per product per HTTP request. */
    public static function syncCatalogCostFromWeightedWacQueued(int $productId, ?int $companyId = null): void
    {
        static $done = [];
        $cid = $companyId ?? Context::companyId();
        $key = $cid . ':' . $productId;
        if ($productId <= 0 || isset($done[$key])) {
            return;
        }
        $done[$key] = true;
        self::syncCatalogCostFromWeightedWac($productId, $cid);
    }

    /** Last posted GRN line → catalog cost + all store/batch avg_cost layers (base unit). */
    public static function refreshCatalogCostFromLastReceipt(int $productId, ?int $companyId = null, bool $syncAllLayers = true): void
    {
        $cid = $companyId ?? Context::companyId();
        if ($productId <= 0 || $cid <= 0) {
            return;
        }
        $row = DB::fetch(
            'SELECT gri.unit_cost, gri.unit_id
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE gr.company_id = ? AND gr.status = "posted" AND gri.product_id = ?
             ORDER BY gr.posted_at DESC, gr.id DESC, gri.id DESC LIMIT 1',
            [$cid, $productId]
        );
        if (!$row) {
            return;
        }
        $baseCost = (new InventoryService())->baseUnitCost(
            $productId,
            (int) ($row['unit_id'] ?? 0),
            (float) ($row['unit_cost'] ?? 0)
        );
        $baseCost = (float) Money::round($baseCost);
        if ($baseCost <= 0) {
            return;
        }
        DB::update('products', ['cost_price' => Money::round($baseCost)], 'id = ? AND company_id = ?', [$productId, $cid]);
        if ($syncAllLayers) {
            self::syncStockAvgCostFromCatalog($productId, $baseCost, $cid);
        }
    }

    /** Normalise avg_cost for API/UI (weighted WAC in base unit, else catalog cost). */
    public static function enrichAvgCostFields(array &$p, ?int $companyId = null): void
    {
        $pid = (int) ($p['id'] ?? 0);
        if ($pid <= 0) {
            return;
        }
        $cid = $companyId ?? (int) ($p['company_id'] ?? Context::companyId());
        $locId = (int) Context::locationId();
        $wac = (float) ($p['wac'] ?? 0);
        if ($wac <= 0.0000001) {
            $wac = InventoryCostService::getWeightedProductWac($pid, $cid, $locId > 0 ? $locId : null);
        }
        if ($wac <= 0.0000001 && $locId > 0) {
            $wac = InventoryCostService::getWeightedProductWac($pid, $cid, null);
        }
        $catalog = (float) ($p['cost_price'] ?? 0);
        $p['wac'] = $wac;
        $p['avg_cost'] = $wac > 0.0000001 ? $wac : $catalog;
    }

    public function get(int $id): array
    {
        $p = DB::fetch(
            'SELECT p.*, c.name AS category_name, b.name AS brand_name, u.name AS unit_name, t.rate AS tax_rate,
                    (SELECT COALESCE(SUM(sb.available_quantity), 0) FROM stock_balances sb WHERE sb.product_id = p.id AND sb.company_id = p.company_id' . Context::stockExtraSql('sb') . ') AS stock,
                    (SELECT MIN(bt.expiry_date) FROM stock_balances sb JOIN batches bt ON bt.id = sb.batch_id WHERE sb.product_id = p.id AND COALESCE(sb.available_quantity,0) > 0 AND bt.expiry_date IS NOT NULL' . Context::stockExtraSql('sb') . ') AS expiry_date,
                    (SELECT bt.batch_no FROM stock_balances sb JOIN batches bt ON bt.id = sb.batch_id WHERE sb.product_id = p.id AND COALESCE(sb.available_quantity,0) > 0' . Context::stockExtraSql('sb') . ' ORDER BY (bt.expiry_date IS NULL), bt.expiry_date ASC LIMIT 1) AS batch_number,
                    ' . InventoryCostService::sqlProductWacCoalesce('p') . ' AS wac,
                    ' . InventoryCostService::sqlProductWacCoalesce('p') . ' AS avg_cost
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN units u ON u.id = p.unit_id
             LEFT JOIN taxes t ON t.id = p.tax_id
             WHERE p.id = ? AND p.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$p) {
            throw new AppException('Product not found', 404);
        }
        $p['units'] = DB::fetchAll(
            'SELECT pu.*, u.name, u.code FROM product_units pu JOIN units u ON u.id = pu.unit_id WHERE pu.product_id = ?',
            [$id]
        );
        $p['suppliers'] = DB::fetchAll(
            'SELECT ps.*, s.name AS supplier_name FROM product_suppliers ps JOIN suppliers s ON s.id = ps.supplier_id WHERE ps.product_id = ?',
            [$id]
        );
        $p['bundle_items'] = DB::fetchAll(
            'SELECT bi.*, p.name AS product_name, p.sku FROM product_bundle_items bi JOIN products p ON p.id = bi.item_product_id WHERE bi.bundle_product_id = ?',
            [$id]
        );
        // Clothing: the Size × Colour matrix always travels with the product,
        // so both the form and the POS picker can rely on it.
        $p['variants'] = (new VariantService())->listForProduct($id);
        // …and so does the image gallery (primary first).
        $p['images'] = (new ProductImageService())->listForProduct($id);
        self::enrichAvgCostFields($p);
        if (self::syncCatalogCostFromWeightedWac($id, Context::companyId()) && (float) ($p['wac'] ?? 0) > 0.0000001) {
            $p['cost_price'] = Money::round((float) $p['wac']);
        }
        $p['min_sell_price'] = self::minSellPrice($id);
        return $p;
    }

    /** Full product page: stock by store, sales/purchase counts, recent movements. */
    public function getDetail(int $id): array
    {
        $p = $this->get($id);
        $cid = Context::companyId();
        $stockScope = Context::stockExtraSql('sb');
        $txnScope = Context::stockExtraSql('t');

        $p['locations'] = DB::fetchAll(
            "SELECT l.id AS location_id, l.name AS location_name, b.name AS branch_name,
                    bt.batch_no, bt.expiry_date,
                    SUM(sb.quantity) AS quantity,
                    SUM(sb.available_quantity) AS available_quantity,
                    MAX(sb.avg_cost) AS avg_cost
             FROM stock_balances sb
             JOIN locations l ON l.id = sb.location_id
             LEFT JOIN branches b ON b.id = sb.branch_id
             LEFT JOIN batches bt ON bt.id = sb.batch_id
             WHERE sb.product_id = ? AND sb.company_id = ?{$stockScope}
             GROUP BY l.id, l.name, b.name, bt.batch_no, bt.expiry_date
             HAVING SUM(sb.available_quantity) > 0.0001 OR SUM(sb.quantity) > 0.0001
             ORDER BY l.name, (bt.expiry_date IS NULL), bt.expiry_date",
            [$id, $cid]
        );

        $sales = DB::fetch(
            "SELECT COUNT(DISTINCT si.id) AS times_sold,
                    COALESCE(SUM(sii.quantity), 0) AS qty_sold,
                    COALESCE(SUM(sii.line_total), 0) AS sales_total,
                    MAX(si.invoice_date) AS last_sold_at,
                    MIN(si.invoice_date) AS first_sold_at
             FROM sales_invoice_items sii
             JOIN sales_invoices si ON si.id = sii.sales_invoice_id
             WHERE sii.product_id = ? AND si.company_id = ?
               AND si.status IN ('posted', 'paid', 'partial')",
            [$id, $cid]
        );

        $purchases = DB::fetch(
            "SELECT COUNT(DISTINCT gr.id) AS times_received,
                    COALESCE(SUM(gri.quantity), 0) AS qty_received,
                    MAX(gr.grn_date) AS last_received_at,
                    MIN(gr.grn_date) AS first_received_at
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE gri.product_id = ? AND gr.company_id = ? AND gr.status = 'posted'",
            [$id, $cid]
        );

        $moves = DB::fetch(
            "SELECT COUNT(*) AS movement_count,
                    COALESCE(SUM(t.qty_in), 0) AS qty_in_total,
                    COALESCE(SUM(t.qty_out), 0) AS qty_out_total,
                    MIN(t.created_at) AS first_movement_at,
                    MAX(t.created_at) AS last_movement_at
             FROM inventory_transactions t
             WHERE t.product_id = ? AND t.company_id = ?{$txnScope}",
            [$id, $cid]
        );

        $unitCost = (float) ($p['avg_cost'] ?? 0);
        if ($unitCost <= 0) {
            $unitCost = (float) ($p['cost_price'] ?? 0);
        }
        $p['stats'] = [
            'on_hand' => (float) ($p['stock'] ?? 0),
            'stock_value' => Money::round((float) ($p['stock'] ?? 0) * $unitCost),
            'times_sold' => (int) ($sales['times_sold'] ?? 0),
            'qty_sold' => (float) ($sales['qty_sold'] ?? 0),
            'sales_total' => (float) ($sales['sales_total'] ?? 0),
            'first_sold_at' => $sales['first_sold_at'] ?? null,
            'last_sold_at' => $sales['last_sold_at'] ?? null,
            'times_received' => (int) ($purchases['times_received'] ?? 0),
            'qty_received' => (float) ($purchases['qty_received'] ?? 0),
            'first_received_at' => $purchases['first_received_at'] ?? null,
            'last_received_at' => $purchases['last_received_at'] ?? null,
            'movement_count' => (int) ($moves['movement_count'] ?? 0),
            'qty_in_total' => (float) ($moves['qty_in_total'] ?? 0),
            'qty_out_total' => (float) ($moves['qty_out_total'] ?? 0),
            'first_movement_at' => $moves['first_movement_at'] ?? null,
            'last_movement_at' => $moves['last_movement_at'] ?? null,
        ];

        $p['movements'] = DB::fetchAll(
            "SELECT t.id, t.txn_type, t.qty_in, t.qty_out, t.qty_before, t.qty_after,
                    t.unit_cost, t.reference_type, t.reference_no, t.notes, t.created_at,
                    l.name AS location_name, bt.batch_no
             FROM inventory_transactions t
             JOIN locations l ON l.id = t.location_id
             LEFT JOIN batches bt ON bt.id = t.batch_id
             WHERE t.product_id = ? AND t.company_id = ?{$txnScope}
             ORDER BY t.id DESC
             LIMIT 40",
            [$id, $cid]
        );

        $p['recent_sales'] = DB::fetchAll(
            "SELECT si.id, si.invoice_no, si.invoice_date, si.status, c.name AS customer_name,
                    sii.quantity, sii.unit_price, sii.line_total
             FROM sales_invoice_items sii
             JOIN sales_invoices si ON si.id = sii.sales_invoice_id
             LEFT JOIN customers c ON c.id = si.customer_id
             WHERE sii.product_id = ? AND si.company_id = ?
               AND si.status IN ('posted', 'paid', 'partial')
             ORDER BY si.invoice_date DESC, si.id DESC
             LIMIT 15",
            [$id, $cid]
        );

        $p['recent_receipts'] = DB::fetchAll(
            "SELECT gr.id, gr.grn_no, gr.grn_date, s.name AS supplier_name,
                    gri.quantity, gri.unit_cost, l.name AS location_name
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             LEFT JOIN suppliers s ON s.id = gr.supplier_id
             LEFT JOIN locations l ON l.id = gr.location_id
             WHERE gri.product_id = ? AND gr.company_id = ? AND gr.status = 'posted'
             ORDER BY gr.grn_date DESC, gr.id DESC
             LIMIT 15",
            [$id, $cid]
        );

        // Clothing: stock across the Size × Colour matrix.
        $p['variant_stock'] = array_sum(array_map(static fn ($v) => (float) ($v['stock'] ?? 0), $p['variants'] ?? []));

        return $p;
    }

    public function save(?int $id, array $data): array
    {
        $companyId = Context::companyId();
        $payload = Validator::validate($data, [
            'sku' => 'max:60',
            'name' => 'required|max:200',
            'product_type' => 'required|in:stock,service,bundle',
            'unit_id' => 'required|integer',
            'cost_price' => 'numeric|min:0',
            'sale_price' => 'numeric|min:0',
            'wholesale_price' => 'numeric|min:0',
        ]);
        $currentCat = null;
        if ($id) {
            $existing = DB::fetch('SELECT category_id FROM products WHERE id = ? AND company_id = ?', [$id, $companyId]);
            $currentCat = $existing['category_id'] ?? null;
        }
        self::assertUniqueCatalogName($companyId, (string) $payload['name'], $id);
        $row = [
            'sku' => $payload['sku'] ?? '',
            'barcode' => $data['barcode'] ?? null,
            'name' => $payload['name'],
            'description' => $data['description'] ?? null,
            'product_type' => $payload['product_type'],
            'variant_mode' => self::resolveVariantMode($data['variant_mode'] ?? null),
            'gender' => self::resolveGender($data['gender'] ?? null),
            'season' => self::nullIfBlank($data['season'] ?? null),
            'material' => self::nullIfBlank($data['material'] ?? null),
            'category_id' => self::resolveCategoryId($data['category_id'] ?? null, $companyId, $currentCat),
            'brand_id' => ($data['brand_id'] ?? null) ?: null,
            'unit_id' => (int) $payload['unit_id'],
            'tax_id' => ($data['tax_id'] ?? null) ?: null,
            'cost_price' => Money::round($data['cost_price'] ?? 0),
            'sale_price' => Money::round($data['sale_price'] ?? 0),
            'wholesale_price' => Money::round($data['wholesale_price'] ?? 0),
            'min_qty' => Money::round($data['min_qty'] ?? 0),
            'max_qty' => Money::round($data['max_qty'] ?? 0),
            'reorder_qty' => Money::round($data['reorder_qty'] ?? 0),
            'track_batch' => !empty($data['track_batch']) ? 1 : 0,
            'track_serial' => !empty($data['track_serial']) ? 1 : 0,
            'status' => $data['status'] ?? 'active',
        ];
        if ($row['barcode'] === '') {
            $row['barcode'] = null;
        }
        $wac = 0.0;
        if ($id) {
            self::syncCatalogCostFromWeightedWac((int) $id, $companyId);
            $wac = InventoryCostService::getWeightedProductWac((int) $id, $companyId, null);
            if ($wac > 0.0000001) {
                $row['cost_price'] = Money::round($wac);
            }
        }
        $floor = $wac > 0.0000001 ? $wac : (float) $row['cost_price'];
        if ($row['sale_price'] > 0 && $floor > 0.0000001 && $row['sale_price'] + 0.0001 < $floor) {
            throw new AppException(
                'Sale price cannot be below avg stock cost (WAC) (' . Money::round($floor) . ')',
                422
            );
        }
        return DB::transaction(function () use ($id, $row, $data, $companyId) {
            $isNew = !$id;
            $costChanged = false;
            if ($id) {
                $existing = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$id, $companyId]);
                if (!$existing) {
                    throw new AppException('Product not found', 404);
                }
                if ($row['sku'] === '') {
                    $row['sku'] = $existing['sku'];
                }
                $row['barcode'] = self::resolveBarcode($row['barcode'], $row['sku'], $companyId, $id);
                $oldCost = Money::round($existing['cost_price'] ?? 0);
                $newCost = Money::round($row['cost_price']);
                $costChanged = Money::cmp($oldCost, $newCost) !== 0;
                DB::update('products', $row, 'id = ?', [$id]);
                $auditNew = $row;
                if ($costChanged) {
                    $auditNew['cost_price_old'] = $oldCost;
                    $auditNew['avg_cost_synced'] = true;
                    AuditService::log('COST_UPDATE', 'product', $id, $existing, $auditNew);
                } else {
                    AuditService::log('UPDATE', 'product', $id, $existing, $row);
                }
            } else {
                if ($row['sku'] === '') {
                    $row['sku'] = DocumentNumber::next($companyId, 'SKU', 'SKU-');
                }
                $row['barcode'] = self::resolveBarcode($row['barcode'], $row['sku'], $companyId);
                $row['company_id'] = $companyId;
                $row['created_by'] = Context::userId();
                $id = DB::insert('products', $row);
                AuditService::log('CREATE', 'product', $id, null, $row);
            }
            $opening = Money::round($data['opening_qty'] ?? 0);
            $receiveQty = $isNew ? $opening : Money::round($data['receive_qty'] ?? 0);
            $batchNo = trim((string) ($data['batch_no'] ?? ''));
            $expiry = self::nullIfBlank($data['expiry_date'] ?? null);
            if ($receiveQty > 0 && ($row['track_batch'] || $batchNo !== '' || $expiry !== null)) {
                $row['track_batch'] = 1;
            }
            if ($row['track_batch'] && $receiveQty > 0 && $expiry === null) {
                throw new AppException('Expiry date is required when receiving batch-tracked stock', 422);
            }
            $batchId = null;
            if ($row['track_batch'] && ($batchNo !== '' || $expiry !== null)) {
                $batchId = self::resolveProductBatch($companyId, (int) $id, $batchNo, $expiry);
            }
            if ($receiveQty > 0) {
                $locationId = Context::locationId();
                if (!$locationId) {
                    throw new AppException('Select a store in the header before adding stock quantity', 422);
                }
                (new InventoryService())->receiveStock([
                    'company_id' => $companyId,
                    'branch_id' => Context::branchId(),
                    'location_id' => $locationId,
                    'product_id' => $id,
                    'batch_id' => $batchId,
                    'quantity' => $receiveQty,
                    'unit_cost' => $row['cost_price'],
                    'txn_type' => $isNew ? 'adjust_in' : 'adjust_in',
                    'reference_type' => 'product',
                    'reference_id' => $id,
                    'reference_no' => $row['sku'],
                    'notes' => $isNew ? 'Opening stock' : 'Stock receive from product form',
                ]);
            }
            if ($costChanged) {
                self::syncStockAvgCostFromCatalog((int) $id, null, $companyId);
            } elseif ($receiveQty > 0) {
                self::syncCatalogCostFromWeightedWacQueued((int) $id, $companyId);
            }
            if (isset($data['units']) && is_array($data['units'])) {
                DB::execute('DELETE FROM product_units WHERE product_id = ?', [$id]);
                foreach ($data['units'] as $u) {
                    DB::insert('product_units', [
                        'product_id' => $id,
                        'unit_id' => (int) $u['unit_id'],
                        'factor' => Money::round($u['factor'] ?? 1),
                        'is_purchase' => !empty($u['is_purchase']) ? 1 : 0,
                        'is_sale' => !empty($u['is_sale']) ? 1 : 0,
                        'barcode' => $u['barcode'] ?? null,
                    ]);
                }
            }
            if (isset($data['suppliers']) && is_array($data['suppliers'])) {
                DB::execute('DELETE FROM product_suppliers WHERE product_id = ?', [$id]);
                foreach ($data['suppliers'] as $s) {
                    if (empty($s['supplier_id'])) {
                        continue;
                    }
                    DB::insert('product_suppliers', [
                        'product_id' => $id,
                        'supplier_id' => (int) $s['supplier_id'],
                        'supplier_sku' => $s['supplier_sku'] ?? null,
                        'lead_time_days' => $s['lead_time_days'] ?? null,
                        'last_cost' => $s['last_cost'] ?? null,
                        'is_preferred' => !empty($s['is_preferred']) ? 1 : 0,
                    ]);
                }
            }
            if (isset($data['bundle_items']) && is_array($data['bundle_items'])) {
                DB::execute('DELETE FROM product_bundle_items WHERE bundle_product_id = ?', [$id]);
                foreach ($data['bundle_items'] as $b) {
                    DB::insert('product_bundle_items', [
                        'bundle_product_id' => $id,
                        'item_product_id' => (int) $b['product_id'],
                        'quantity' => Money::round($b['quantity'] ?? 1),
                    ]);
                }
            }
            // Clothing: the Size × Colour matrix. Rows normally arrive with
            // auto-generated SKUs from the product form; the service still
            // validates axis uniqueness and protects stock history.
            if (isset($data['variants']) && is_array($data['variants'])) {
                (new VariantService())->syncForProduct($id, $data['variants']);
            }
            return $this->get($id);
        });
    }

    public function archive(int $id): void
    {
        $p = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$p) {
            throw new AppException('Product not found', 404);
        }
        DB::update('products', [
            'status' => 'archived',
            'archived_at' => date('Y-m-d H:i:s'),
        ], 'id = ?', [$id]);
        AuditService::log('DELETE', 'product', $id, $p, ['status' => 'archived']);
    }

    /**
     * Bring an archived product back into the catalogue.
     *
     * Archive is only a soft delete, so nothing was lost — the row, its Size ×
     * Colour matrix, its pictures and its stock balances are all still there.
     */
    public function unarchive(int $id): array
    {
        $p = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$p) {
            throw new AppException('Product not found', 404);
        }
        if (empty($p['archived_at'])) {
            return $this->get($id);
        }
        DB::update('products', [
            'status' => 'active',
            'archived_at' => null,
        ], 'id = ?', [$id]);
        AuditService::log('RESTORE', 'product', $id, $p, ['status' => 'active', 'archived_at' => null]);
        return $this->get($id);
    }

    public function uploadImage(int $id, array $file): array
    {
        // The gallery owns product pictures now; the single-image upload simply
        // adds another picture and keeps products.image_path in sync.
        (new ProductImageService())->add($id, $file);
        return $this->get($id);
    }

    private static function resolveCategoryId($value, int $companyId, $currentId = null): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }
        $id = (int) $value;
        if ($id <= 0) {
            throw new AppException('Select a valid category', 422);
        }
        $row = DB::fetch(
            'SELECT id, is_active FROM categories WHERE id = ? AND company_id = ?',
            [$id, $companyId]
        );
        if (!$row) {
            throw new AppException('The selected category is not available', 422);
        }
        if ((int) $row['is_active'] !== 1 && (int) $row['id'] !== (int) $currentId) {
            throw new AppException('The selected category is not available', 422);
        }
        return (int) $row['id'];
    }

    /** Clothing: which axes the product form / POS picker must show. */
    public static function resolveVariantMode($value): string
    {
        $mode = is_string($value) ? strtolower(trim($value)) : '';
        return in_array($mode, ['none', 'size', 'color', 'size_color'], true) ? $mode : 'none';
    }

    /** Fetch a product belonging to the active company or fail loudly. */
    public function assertCompanyProduct(int $id): array
    {
        $p = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$p) {
            throw new AppException('Product not found', 404);
        }
        return $p;
    }

    private static function resolveGender($value): string
    {
        $gender = is_string($value) ? strtolower(trim($value)) : '';
        $allowed = ['unisex', 'men', 'women', 'boys', 'girls', 'kids', 'baby'];
        return in_array($gender, $allowed, true) ? $gender : 'unisex';
    }

    /** Create or update a batch/lot row for pharmacy expiry tracking. */
    private static function resolveProductBatch(int $companyId, int $productId, string $batchNo, ?string $expiry): int
    {
        $batchNo = trim($batchNo);
        if ($batchNo === '') {
            $batchNo = 'LOT-' . $productId . '-' . date('Ymd');
        }
        $existing = DB::fetch(
            'SELECT id FROM batches WHERE company_id = ? AND product_id = ? AND batch_no = ?',
            [$companyId, $productId, $batchNo]
        );
        if ($existing) {
            if ($expiry !== null) {
                DB::update('batches', ['expiry_date' => $expiry], 'id = ?', [(int) $existing['id']]);
            }
            return (int) $existing['id'];
        }
        return (int) DB::insert('batches', [
            'company_id' => $companyId,
            'product_id' => $productId,
            'batch_no' => $batchNo,
            'expiry_date' => $expiry,
        ]);
    }

    private static function nullIfBlank($value): ?string
    {
        $value = is_string($value) ? trim($value) : $value;
        return ($value === null || $value === '') ? null : (string) $value;
    }

    /**
     * Keep every product scannable: when the Barcode box is left blank the code
     * is derived from the SKU (SKU-00001 → SKU00001), skipping codes already in
     * use. Mirrors VariantService::buildBarcode() for Size × Colour rows.
     */
    private static function resolveBarcode(?string $barcode, string $sku, int $companyId, ?int $selfId = null): ?string
    {
        $barcode = self::nullIfBlank($barcode);
        if ($barcode !== null) {
            return $barcode;
        }
        $base = strtoupper((string) preg_replace('/[^A-Za-z0-9]+/', '', $sku));
        if ($base === '') {
            return null;
        }
        $base = substr($base, 0, 28);
        $candidate = $base;
        $n = 1;
        while (self::barcodeUsed($candidate, $companyId, $selfId)) {
            $n++;
            $candidate = $base . '-' . $n;
        }
        return $candidate;
    }

    private static function barcodeUsed(string $barcode, int $companyId, ?int $selfId): bool
    {
        $sql = 'SELECT id FROM products WHERE company_id = ? AND barcode = ?';
        $params = [$companyId, $barcode];
        if ($selfId) {
            $sql .= ' AND id <> ?';
            $params[] = $selfId;
        }
        return (bool) DB::fetch($sql, $params);
    }

    /** Block accidental duplicate catalog rows (same name, active/archived catalog). */
    private static function assertUniqueCatalogName(int $companyId, string $name, ?int $ignoreId): void
    {
        $norm = mb_strtolower(trim($name));
        if ($norm === '') {
            return;
        }
        $sql = 'SELECT id, sku, name FROM products WHERE company_id = ? AND archived_at IS NULL AND LOWER(TRIM(name)) = ?';
        $params = [$companyId, $norm];
        if ($ignoreId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreId;
        }
        $dup = DB::fetch($sql . ' LIMIT 1', $params);
        if (!$dup) {
            return;
        }
        $ref = trim((string) ($dup['sku'] ?? ''));
        $msg = 'A product named "' . ($dup['name'] ?? $name) . '" already exists';
        if ($ref !== '') {
            $msg .= ' (' . $ref . ')';
        }
        $msg .= '. Open that product or change the name.';
        throw new AppException($msg, 422);
    }
}
