<?php

/**
 * Look90 — clothing variants (Size × Colour).
 *
 * A variant is the sellable unit of a garment: "Men T-Shirt / L / Black".
 * Stock, purchases and sales still key on products.id; variant_id narrows a
 * line down to one Size × Colour so the POS grid and the reports can be exact.
 */
class VariantService
{
    /** Variant rows joined with their size / colour names and live stock. */
    public function listForProduct(int $productId): array
    {
        return DB::fetchAll(
            'SELECT pv.*,
                    s.name AS size_name, s.code AS size_code, s.sort_order AS size_order,
                    c.name AS color_name, c.code AS color_code, c.hex_code, c.sort_order AS color_order,
                    COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb
                              WHERE sb.variant_id = pv.id AND sb.company_id = pv.company_id), 0) AS stock,
                    COALESCE((SELECT SUM(sb.quantity * sb.avg_cost) FROM stock_balances sb
                              WHERE sb.variant_id = pv.id AND sb.company_id = pv.company_id), 0) AS stock_value,
                    COALESCE((SELECT MAX(sb.avg_cost) FROM stock_balances sb
                              WHERE sb.variant_id = pv.id AND sb.company_id = pv.company_id), 0) AS avg_cost
             FROM product_variants pv
             LEFT JOIN sizes s ON s.id = pv.size_id
             LEFT JOIN colors c ON c.id = pv.color_id
             WHERE pv.product_id = ? AND pv.company_id = ?
             ORDER BY s.sort_order, s.name, c.sort_order, c.name, pv.id',
            [$productId, Context::companyId()]
        );
    }

    /** Variant stock board: every variant of every product (Product × Size × Colour). */
    public function stockBoard(array $q): array
    {
        $cid = Context::companyId();
        $where = ['pv.company_id = ?'];
        $params = [$cid];

        if (empty($q['include_inactive'])) {
            $where[] = 'pv.is_active = 1';
        }
        if (!empty($q['product_id'])) {
            $where[] = 'pv.product_id = ?';
            $params[] = (int) $q['product_id'];
        }
        if (!empty($q['size_id'])) {
            $where[] = 'pv.size_id = ?';
            $params[] = (int) $q['size_id'];
        }
        if (!empty($q['color_id'])) {
            $where[] = 'pv.color_id = ?';
            $params[] = (int) $q['color_id'];
        }
        if (!empty($q['category_id'])) {
            $where[] = 'p.category_id = ?';
            $params[] = (int) $q['category_id'];
        }
        if (!empty($q['brand_id'])) {
            $where[] = 'p.brand_id = ?';
            $params[] = (int) $q['brand_id'];
        }
        if (!empty($q['search'])) {
            $where[] = '(p.name LIKE ? OR p.sku LIKE ? OR pv.sku LIKE ? OR pv.barcode LIKE ?)';
            $s = '%' . $q['search'] . '%';
            array_push($params, $s, $s, $s, $s);
        }
        $stockSub = '(SELECT COALESCE(SUM(sb.available_quantity), 0) FROM stock_balances sb WHERE sb.variant_id = pv.id'
            . Context::stockExtraSql('sb') . ')';
        if (($q['stock'] ?? '') === 'low') {
            $where[] = $stockSub . ' > 0 AND p.reorder_qty > 0 AND ' . $stockSub . ' <= p.reorder_qty';
        } elseif (($q['stock'] ?? '') === 'out') {
            $where[] = $stockSub . ' <= 0';
        } elseif (($q['stock'] ?? '') === 'in') {
            $where[] = $stockSub . ' > 0';
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(500, max(10, (int) ($q['per_page'] ?? 50)));
        $total = (int) DB::fetch(
            'SELECT COUNT(*) c FROM product_variants pv JOIN products p ON p.id = pv.product_id WHERE ' . $sqlWhere,
            $params
        )['c'];
        $rows = DB::fetchAll(
            'SELECT pv.id, pv.id AS variant_id, pv.product_id, pv.sku, pv.barcode, pv.cost_price, pv.sale_price,
                    pv.is_active,
                    p.name AS product_name, p.sku AS product_sku, p.unit_id, p.reorder_qty,
                    s.name AS size_name, s.code AS size_code,
                    c.name AS color_name, c.code AS color_code, c.hex_code,
                    cat.name AS category_name, b.name AS brand_name, u.name AS unit_name,
                    ' . $stockSub . ' AS stock,
                    (SELECT COALESCE(SUM(sb.quantity * sb.avg_cost), 0) FROM stock_balances sb WHERE sb.variant_id = pv.id) AS stock_value,
                    (SELECT COALESCE(MAX(sb.avg_cost), 0) FROM stock_balances sb WHERE sb.variant_id = pv.id) AS avg_cost
             FROM product_variants pv
             JOIN products p ON p.id = pv.product_id
             LEFT JOIN sizes s ON s.id = pv.size_id
             LEFT JOIN colors c ON c.id = pv.color_id
             LEFT JOIN categories cat ON cat.id = p.category_id
             LEFT JOIN brands b ON b.id = p.brand_id
             LEFT JOIN units u ON u.id = p.unit_id
             WHERE ' . $sqlWhere . '
             ORDER BY p.name, s.sort_order, c.sort_order, pv.id
             LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }
    /**
     * Replace the variant matrix of a product.
     * Rows are matched on (product_id, size_id, color_id). Rows that disappear
     * from the payload are deleted only when they have never moved stock —
     * otherwise they are deactivated so history stays intact.
     */
    public function syncForProduct(int $productId, array $rows): array
    {
        $cid = Context::companyId();
        $product = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$productId, $cid]);
        if (!$product) {
            throw new AppException('Product not found', 404);
        }

        $mode = (string) ($product['variant_mode'] ?? 'none');
        $seen = [];
        $position = 0;

        foreach ($rows as $row) {
            $sizeId = self::refId($row['size_id'] ?? null, 'sizes', $cid, 'size');
            $colorId = self::refId($row['color_id'] ?? null, 'colors', $cid, 'colour');
            if ($mode === 'size') {
                $colorId = null;
            } elseif ($mode === 'color') {
                $sizeId = null;
            } elseif ($mode === 'none') {
                continue;
            }

            $key = (string) $sizeId . ':' . (string) $colorId;
            if (isset($seen[$key])) {
                throw new AppException('Duplicate Size / Colour combination on the variant grid', 422);
            }
            $seen[$key] = true;

            $sku = trim((string) ($row['sku'] ?? ''));
            if ($sku === '') {
                throw new AppException('Every variant needs a SKU', 422);
            }
            $clash = DB::fetch(
                'SELECT id FROM product_variants WHERE company_id = ? AND sku = ? AND product_id <> ?',
                [$cid, $sku, $productId]
            );
            if ($clash) {
                throw new AppException('Variant SKU "' . $sku . '" is already used by another product', 422);
            }

            $existing = DB::fetch(
                'SELECT id FROM product_variants WHERE product_id = ? AND size_id <=> ? AND color_id <=> ?',
                [$productId, $sizeId, $colorId]
            );
            $existingId = $existing ? (int) $existing['id'] : null;

            $payload = [
                'company_id' => $cid,
                'size_id' => $sizeId,
                'color_id' => $colorId,
                'sku' => $sku,
                // A blank barcode is filled from the SKU so every variant stays
                // scannable at the till.
                'barcode' => self::nullIfBlank($row['barcode'] ?? null)
                    ?? self::buildBarcode($sku, $cid, $existingId),
                'cost_price' => Money::round($row['cost_price'] ?? $product['cost_price']),
                'sale_price' => Money::round($row['sale_price'] ?? $product['sale_price']),
                'position' => $position++,
                'is_active' => ((int) ($row['is_active'] ?? 1) === 1) ? 1 : 0,
            ];
            if ($existingId) {
                DB::update('product_variants', $payload, 'id = ?', [$existingId]);
            } else {
                DB::insert('product_variants', array_merge($payload, ['product_id' => $productId]));
            }
        }

        foreach ($this->listForProduct($productId) as $variant) {
            $key = (string) ($variant['size_id'] ?? '') . ':' . (string) ($variant['color_id'] ?? '');
            if (isset($seen[$key])) {
                continue;
            }
            if ((float) ($variant['stock'] ?? 0) !== 0.0 || $this->hasMovements((int) $variant['id'])) {
                DB::update('product_variants', ['is_active' => 0], 'id = ?', [(int) $variant['id']]);
                continue;
            }
            DB::execute('DELETE FROM product_variants WHERE id = ?', [(int) $variant['id']]);
        }

        return $this->listForProduct($productId);
    }



    /**
     * Barcode / SKU scanner for the POS.
     * A variant code wins over a product code so "TS-BLK-L" lands on the exact
     * Size × Colour row instead of the parent garment.
     */
    public function scan(string $code): ?array
    {
        $code = trim($code);
        if ($code === '') {
            return null;
        }
        $cid = Context::companyId();
        $variant = DB::fetch(
            'SELECT pv.id AS variant_id, pv.product_id, pv.sku AS variant_sku, pv.barcode AS variant_barcode,
                    pv.cost_price AS variant_cost, pv.sale_price AS variant_price,
                    s.name AS size_name, c.name AS color_name, c.hex_code,
                    p.id, p.name, p.sku, p.barcode, p.unit_id, p.product_type, p.tax_id,
                    p.sale_price, p.cost_price, p.wholesale_price, p.variant_mode, p.reorder_qty,
                    t.rate AS tax_rate
             FROM product_variants pv
             JOIN products p ON p.id = pv.product_id
             LEFT JOIN sizes s ON s.id = pv.size_id
             LEFT JOIN colors c ON c.id = pv.color_id
             LEFT JOIN taxes t ON t.id = p.tax_id
             WHERE pv.company_id = ? AND pv.is_active = 1 AND p.status = "active"
               AND (pv.barcode = ? OR pv.sku = ?)
             LIMIT 1',
            [$cid, $code, $code]
        );
        if ($variant) {
            $variant['match'] = 'variant';
            $variant['label'] = $variant['name'] . ' — ' . trim(($variant['size_name'] ?? '') . ' ' . ($variant['color_name'] ?? ''));
            return $variant;
        }
        $product = DB::fetch(
            'SELECT p.id, p.name, p.sku, p.barcode, p.unit_id, p.product_type, p.tax_id,
                    p.sale_price, p.cost_price, p.wholesale_price, p.variant_mode, p.reorder_qty,
                    t.rate AS tax_rate
             FROM products p LEFT JOIN taxes t ON t.id = p.tax_id
             WHERE p.company_id = ? AND p.status = "active" AND p.archived_at IS NULL
               AND (p.barcode = ? OR p.sku = ?)
             LIMIT 1',
            [$cid, $code, $code]
        );
        if (!$product) {
            return null;
        }
        $product['match'] = 'product';
        $product['label'] = $product['name'];
        return $product;
    }

    /** Variant totals used by the dashboard ("Products on hand" / "Stock variants"). */
    public static function counters(int $companyId): array
    {
        $row = DB::fetch(
            'SELECT
                (SELECT COUNT(*) FROM products WHERE company_id = ? AND product_type = "stock" AND archived_at IS NULL) AS products,
                (SELECT COUNT(*) FROM product_variants WHERE company_id = ? AND is_active = 1) AS variants',
            [$companyId, $companyId]
        );
        return [
            'products' => (int) ($row['products'] ?? 0),
            'variants' => (int) ($row['variants'] ?? 0),
        ];
    }

    /**
     * Barcode for a variant, derived from its SKU (CAP-001-BLK → CAP001BLK).
     *
     * Alphanumeric only, so any USB / Bluetooth scanner reads it, and made
     * unique across the company before it is handed back.
     */
    public static function buildBarcode(string $sku, int $companyId, ?int $selfId = null): string
    {
        $base = strtoupper((string) preg_replace('/[^A-Za-z0-9]+/', '', $sku));
        if ($base === '') {
            $base = 'ITEM';
        }
        $base = substr($base, 0, 28);
        $candidate = $base;
        $n = 1;
        while (self::barcodeTaken($candidate, $companyId, $selfId)) {
            $n++;
            $candidate = $base . '-' . $n;
        }
        return $candidate;
    }

    private static function barcodeTaken(string $barcode, int $companyId, ?int $selfId = null): bool
    {
        $row = $selfId
            ? DB::fetch(
                'SELECT id FROM product_variants WHERE company_id = ? AND barcode = ? AND id <> ?',
                [$companyId, $barcode, $selfId]
            )
            : DB::fetch(
                'SELECT id FROM product_variants WHERE company_id = ? AND barcode = ?',
                [$companyId, $barcode]
            );
        return (bool) $row;
    }

    /** Auto-build SKUs for a Size × Colour matrix (TS-BLK-L style). */
    public static function buildSku(string $productSku, ?string $sizeCode, ?string $colorCode, int $companyId): string
    {
        $base = strtoupper((string) preg_replace('/[^A-Za-z0-9]+/', '-', $productSku));
        $base = trim($base, '-');
        if ($base === '') {
            $base = 'ITEM';
        }
        $base = substr($base, 0, 24);
        $parts = [$base];
        if ($colorCode !== null && $colorCode !== '') {
            $parts[] = strtoupper($colorCode);
        }
        if ($sizeCode !== null && $sizeCode !== '') {
            $parts[] = strtoupper($sizeCode);
        }
        $sku = implode('-', $parts);
        $candidate = $sku;
        $n = 1;
        while (DB::fetch('SELECT id FROM product_variants WHERE company_id = ? AND sku = ?', [$companyId, $candidate])) {
            $n++;
            $candidate = $sku . '-' . $n;
        }
        return $candidate;
    }

    private function hasMovements(int $variantId): bool
    {
        $row = DB::fetch('SELECT COUNT(*) c FROM inventory_transactions WHERE variant_id = ?', [$variantId]);
        if ((int) ($row['c'] ?? 0) > 0) {
            return true;
        }
        foreach (['sales_invoice_items', 'purchase_order_items', 'goods_receipt_items', 'purchase_invoice_items'] as $table) {
            $hit = DB::fetch('SELECT COUNT(*) c FROM `' . $table . '` WHERE variant_id = ?', [$variantId]);
            if ((int) ($hit['c'] ?? 0) > 0) {
                return true;
            }
        }
        return false;
    }

    private static function refId($value, string $table, int $companyId, string $label): ?int
    {
        if ($value === null || $value === '' || $value === '0') {
            return null;
        }
        $id = (int) $value;
        if ($id <= 0) {
            return null;
        }
        $row = DB::fetch('SELECT id FROM `' . $table . '` WHERE id = ? AND company_id = ?', [$id, $companyId]);
        if (!$row) {
            throw new AppException('The selected ' . $label . ' is not available', 422);
        }
        return (int) $row['id'];
    }

    private static function nullIfBlank($value): ?string
    {
        $value = is_string($value) ? trim($value) : $value;
        return ($value === null || $value === '') ? null : (string) $value;
    }
}
