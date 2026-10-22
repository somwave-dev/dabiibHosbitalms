<?php

declare(strict_types=1);

/**
 * Read-only cost calculations — single source for report/display formulas (STEP 25).
 * Does not mutate products, WAC layers, or historical documents.
 */
class InventoryCostService
{
    /** Money::round returns a decimal string; cost APIs must return float (PHP 8). */
    private static function asFloat(float $value): float
    {
        return (float) Money::round($value);
    }

    /** SQL expr: qty-weighted WAC for aggregated product rows (sb joined, GROUP BY p.id). */
    public static function sqlAggregatedCurrentWac(string $qtyCol = 'sb.quantity', string $avgCol = 'sb.avg_cost'): string
    {
        return 'CASE WHEN COALESCE(SUM(' . $qtyCol . '), 0) > 0.0000001
                THEN SUM(' . $qtyCol . ' * ' . $avgCol . ') / SUM(' . $qtyCol . ')
                ELSE 0 END';
    }

    /** Display WAC aligned with Inventory UI: use catalog when computed WAC is zero. */
    public static function sqlDisplayWac(string $wacExpr, string $catalogCol = 'p.cost_price'): string
    {
        return 'CASE WHEN (' . $wacExpr . ') > 0.0000001 THEN (' . $wacExpr . ')
                ELSE COALESCE(' . $catalogCol . ', 0) END';
    }

    /** Row-level balance WAC for reports (sb.avg_cost + catalog fallback). */
    public static function sqlBalanceDisplayWac(string $avgCol = 'sb.avg_cost', string $catalogCol = 'p.cost_price'): string
    {
        return 'CASE WHEN COALESCE(' . $avgCol . ', 0) > 0.0000001 THEN ' . $avgCol . '
                ELSE COALESCE(' . $catalogCol . ', 0) END';
    }

    /** SQL expr: stock value sum for aggregated rows. */
    public static function sqlAggregatedStockValue(string $qtyCol = 'sb.quantity', string $avgCol = 'sb.avg_cost'): string
    {
        return 'COALESCE(SUM(' . $qtyCol . ' * ' . $avgCol . '), 0)';
    }

    /** Store-scoped WAC, then company-wide — never catalog (sales / COGS floor). */
    public static function sqlProductWacCoalesce(string $productAlias = 'p', string $stockAlias = 'sb'): string
    {
        $locExtra = Context::stockExtraSql($stockAlias);
        $loc = self::sqlWeightedProductWacSubquery($productAlias, $stockAlias, $locExtra);
        $all = self::sqlWeightedProductWacSubquery($productAlias, $stockAlias, '');
        return 'COALESCE(NULLIF(' . $loc . ', 0), NULLIF(' . $all . ', 0), 0)';
    }

    /** Correlated subquery: product-level weighted WAC (matches ProductService list). */
    public static function sqlWeightedProductWacSubquery(
        string $productAlias = 'p',
        string $stockAlias = 'sb',
        string $stockExtraSql = ''
    ): string {
        return '(SELECT CASE WHEN COALESCE(SUM(' . $stockAlias . '.quantity), 0) > 0.0000001
                THEN SUM(' . $stockAlias . '.quantity * ' . $stockAlias . '.avg_cost) / SUM(' . $stockAlias . '.quantity)
                ELSE 0 END
         FROM stock_balances ' . $stockAlias . '
         WHERE ' . $stockAlias . '.product_id = ' . $productAlias . '.id
           AND ' . $stockAlias . '.company_id = ' . $productAlias . '.company_id' . $stockExtraSql . ')';
    }

    public static function getCatalogCost(int $productId, ?int $companyId = null): float
    {
        $cid = $companyId ?? Context::companyId();
        $row = DB::fetch('SELECT cost_price FROM products WHERE id = ? AND company_id = ?', [$productId, $cid]);
        return self::asFloat((float) ($row['cost_price'] ?? 0));
    }

    public static function getLastPurchaseCost(int $productId, ?int $companyId = null): ?float
    {
        $cid = $companyId ?? Context::companyId();
        $row = DB::fetch(
            'SELECT gri.unit_cost
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE gr.company_id = ? AND gr.status = "posted" AND gri.product_id = ?
             ORDER BY gr.grn_date DESC, gr.id DESC LIMIT 1',
            [$cid, $productId]
        );
        if (!$row) {
            return null;
        }
        return self::asFloat((float) ($row['unit_cost'] ?? 0));
    }

    public static function getWeightedProductWac(int $productId, ?int $companyId = null, ?int $locationId = null): float
    {
        $cid = $companyId ?? Context::companyId();
        $where = ['product_id = ?', 'company_id = ?'];
        $params = [$productId, $cid];
        if ($locationId) {
            $where[] = 'location_id = ?';
            $params[] = $locationId;
        }
        $row = DB::fetch(
            'SELECT CASE WHEN COALESCE(SUM(quantity), 0) > 0.0000001
                    THEN SUM(quantity * avg_cost) / SUM(quantity) ELSE 0 END wac
             FROM stock_balances WHERE ' . implode(' AND ', $where),
            $params
        );
        return self::asFloat((float) ($row['wac'] ?? 0));
    }

    /** @alias getWeightedProductWac */
    public static function getCurrentWac(int $productId, ?int $companyId = null, ?int $locationId = null): float
    {
        return self::getWeightedProductWac($productId, $companyId, $locationId);
    }

    /**
     * Base-unit inventory cost for sales COGS / restock — WAC from stock layers only (never catalog cost_price).
     */
    public static function stockUnitCostBase(int $productId, ?int $locationId = null, ?int $companyId = null): float
    {
        $wac = self::getWeightedProductWac($productId, $companyId, $locationId);
        if ($wac > 0) {
            return $wac;
        }
        if ($locationId) {
            return self::getWeightedProductWac($productId, $companyId, null);
        }
        return 0.0;
    }

    /** Weighted unit_cost from posted inventory transactions for a document line (restock void / undo). */
    public static function weightedReferenceUnitCost(
        string $referenceType,
        int $referenceId,
        int $productId,
        string $direction = 'in'
    ): ?float {
        $qtyCol = $direction === 'out' ? 'qty_out' : 'qty_in';
        if (!in_array($qtyCol, ['qty_in', 'qty_out'], true)) {
            return null;
        }
        $row = DB::fetch(
            'SELECT COALESCE(SUM(' . $qtyCol . ' * unit_cost), 0) tc, COALESCE(SUM(' . $qtyCol . '), 0) tq
             FROM inventory_transactions
             WHERE reference_type = ? AND reference_id = ? AND product_id = ? AND ' . $qtyCol . ' > 0',
            [$referenceType, $referenceId, $productId]
        );
        if (!$row || (float) ($row['tq'] ?? 0) <= 0.0000001) {
            return null;
        }
        return self::asFloat((float) $row['tc'] / (float) $row['tq']);
    }

    public static function getStockValue(?int $companyId = null, string $stockExtraSql = '', array $extraParams = []): float
    {
        $cid = $companyId ?? Context::companyId();
        $row = DB::fetch(
            'SELECT COALESCE(SUM(quantity * avg_cost), 0) v FROM stock_balances WHERE company_id = ?' . $stockExtraSql,
            array_merge([$cid], $extraParams)
        );
        return self::asFloat((float) ($row['v'] ?? 0));
    }

    public static function getHistoricalPurchaseValue(int $productId, ?string $from = null, ?string $to = null, ?int $companyId = null): float
    {
        $cid = $companyId ?? Context::companyId();
        $where = ['gr.company_id = ?', 'gr.status = "posted"', 'gri.product_id = ?'];
        $params = [$cid, $productId];
        if ($from) {
            $where[] = 'gr.grn_date >= ?';
            $params[] = $from;
        }
        if ($to) {
            $where[] = 'gr.grn_date <= ?';
            $params[] = $to;
        }
        $row = DB::fetch(
            'SELECT COALESCE(SUM(gri.quantity * gri.unit_cost), 0) v
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
             WHERE ' . implode(' AND ', $where),
            $params
        );
        return self::asFloat((float) ($row['v'] ?? 0));
    }

    /** Period metrics from posted invoices — authoritative for dashboard-style GP. */
    public static function getHistoricalGrossProfitMetrics(
        int $companyId,
        string $from,
        string $to,
        string $siExtraSql = '',
        array $siExtraParams = []
    ): array {
        $ctx = [
            'cid' => $companyId,
            'from' => $from,
            'to' => $to,
            'siAnd' => $siExtraSql,
            'si' => ['params' => $siExtraParams],
            'je' => ['params' => []],
        ];
        $ops = ReportAccounting::postedSalesTotals($ctx);
        return [
            'revenue' => $ops['net_sales'],
            'historical_cogs' => $ops['net_cogs'],
            'historical_gross_profit' => $ops['gross_profit'],
            'gross_sales' => $ops['sales'],
            'sales_returns' => $ops['returns'],
            'return_cogs' => $ops['return_cogs'],
        ];
    }

    public static function getCurrentHypotheticalMargin(float $sellingPrice, float $currentWac): float
    {
        return self::asFloat($sellingPrice - $currentWac);
    }

    /** Base-unit factor for line qty (shared with ReportService). */
    public static function lineItemBaseUnitFactorSql(string $itemAlias = 'ii', string $productAlias = 'p'): string
    {
        return 'CASE WHEN ' . $itemAlias . '.unit_id = ' . $productAlias . '.unit_id THEN 1 ELSE COALESCE(
            NULLIF((SELECT pu.factor FROM product_units pu
                    WHERE pu.product_id = ' . $itemAlias . '.product_id AND pu.unit_id = ' . $itemAlias . '.unit_id LIMIT 1), 0),
            1
        ) END';
    }

    public static function lineItemHistoricalCogsSql(string $itemAlias = 'ii', string $productAlias = 'p'): string
    {
        return 'CASE WHEN ' . $productAlias . '.product_type = "stock" THEN '
            . $itemAlias . '.unit_cost * ' . $itemAlias . '.quantity * ' . self::lineItemBaseUnitFactorSql($itemAlias, $productAlias)
            . ' ELSE 0 END';
    }
}
