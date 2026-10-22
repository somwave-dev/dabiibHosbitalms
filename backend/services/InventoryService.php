<?php

class InventoryService
{
    public function receiveStock(array $ctx): array
    {
        return $this->mutate(array_merge($ctx, [
            'direction' => 'in',
            'txn_type' => $ctx['txn_type'] ?? 'receive',
            'allow_negative' => false,
        ]));
    }

    public function issueStock(array $ctx): array
    {
        $hasBatch = !empty($ctx['batch_id']);
        $hasVariant = !empty($ctx['variant_id']);
        if (!$hasBatch && !$hasVariant) {
            return $this->issueStockFefo($ctx);
        }
        return $this->mutate(array_merge($ctx, [
            'direction' => 'out',
            'txn_type' => $ctx['txn_type'] ?? 'issue',
            'allow_negative' => false,
        ]));
    }

    /**
     * Issue from batch/lot rows at a store (FEFO). Without this, stock stored on
     * batch_id rows is invisible to lockBalance(batch_id IS NULL) and sales fail
     * while the catalog still shows on-hand qty.
     */
    private function issueStockFefo(array $ctx): array
    {
        $locationId = (int) ($ctx['location_id'] ?? 0);
        $productId = (int) ($ctx['product_id'] ?? 0);
        $need = (float) ($ctx['quantity'] ?? 0);
        if ($locationId <= 0 || $productId <= 0 || $need <= 0) {
            return $this->mutate(array_merge($ctx, [
                'direction' => 'out',
                'txn_type' => $ctx['txn_type'] ?? 'issue',
                'allow_negative' => false,
            ]));
        }
        $companyId = (int) ($ctx['company_id'] ?? Context::companyId());
        $rows = DB::fetchAll(
            'SELECT sb.batch_id, sb.available_quantity, sb.avg_cost
             FROM stock_balances sb
             LEFT JOIN batches b ON b.id = sb.batch_id
             WHERE sb.company_id = ? AND sb.location_id = ? AND sb.product_id = ?
               AND sb.variant_id IS NULL AND sb.available_quantity > 0
             ORDER BY (b.expiry_date IS NULL), b.expiry_date ASC, sb.id ASC',
            [$companyId, $locationId, $productId]
        );
        $remaining = $need;
        $costSum = 0.0;
        $issued = 0.0;
        $last = null;
        foreach ($rows as $row) {
            if ($remaining <= 0.0001) {
                break;
            }
            $avail = (float) ($row['available_quantity'] ?? 0);
            if ($avail <= 0) {
                continue;
            }
            $take = min($avail, $remaining);
            $batchId = $row['batch_id'] !== null && $row['batch_id'] !== '' ? (int) $row['batch_id'] : null;
            $last = $this->mutate(array_merge($ctx, [
                'batch_id' => $batchId,
                'quantity' => $take,
                'direction' => 'out',
                'txn_type' => $ctx['txn_type'] ?? 'issue',
                'allow_negative' => false,
                'unit_cost' => (float) ($row['avg_cost'] ?? 0) ?: ($ctx['unit_cost'] ?? null),
            ]));
            $uc = (float) ($last['unit_cost'] ?? 0);
            $costSum += $take * $uc;
            $issued += $take;
            $remaining -= $take;
        }
        if ($remaining > 0.0001) {
            $bal = $this->getBalance($locationId, $productId);
            throw new AppException('Insufficient available stock', 422, [
                'available' => Money::round(max(0, (float) ($bal['available_quantity'] ?? 0))),
                'requested' => Money::round($need),
                'product_id' => $productId,
                'location_id' => $locationId,
            ]);
        }
        $avgCost = $issued > 0 ? $costSum / $issued : (float) ($last['unit_cost'] ?? 0);
        return array_merge($last ?? [], [
            'unit_cost' => Money::round($avgCost),
            'qty_before' => $issued,
            'qty_after' => 0,
            'available' => 0,
        ]);
    }

    public function adjustStock(array $ctx): array
    {
        $qty = (float) $ctx['quantity'];
        if ($qty >= 0) {
            return $this->mutate(array_merge($ctx, [
                'direction' => 'in',
                'quantity' => abs($qty),
                'txn_type' => $ctx['txn_type'] ?? 'adjust_in',
                'allow_negative' => false,
            ]));
        }
        return $this->mutate(array_merge($ctx, [
            'direction' => 'out',
            'quantity' => abs($qty),
            'txn_type' => $ctx['txn_type'] ?? 'adjust_out',
            'allow_negative' => !empty($ctx['allow_negative']),
        ]));
    }

    public function reserveStock(array $ctx): array
    {
        return DB::transaction(function () use ($ctx) {
            $row = $this->lockBalance($ctx);
            $qty = (float) $ctx['quantity'];
            if ($qty <= 0) {
                throw new AppException('Quantity must be greater than zero', 422);
            }
            $available = (float) $row['available_quantity'];
            if (Money::cmp($available, $qty) < 0) {
                throw new AppException('Insufficient available stock to reserve', 422);
            }
            $reserved = (float) $row['reserved_quantity'] + $qty;
            $avail = (float) $row['quantity'] - $reserved;
            DB::update('stock_balances', [
                'reserved_quantity' => Money::round($reserved),
                'available_quantity' => Money::round($avail),
            ], 'id = ?', [(int) $row['id']]);
            $resId = DB::insert('stock_reservations', [
                'company_id' => $ctx['company_id'],
                'location_id' => $ctx['location_id'],
                'product_id' => $ctx['product_id'],
                'variant_id' => !empty($ctx['variant_id']) ? (int) $ctx['variant_id'] : null,
                'batch_id' => $ctx['batch_id'] ?? null,
                'quantity' => Money::round($qty),
                'reference_type' => $ctx['reference_type'],
                'reference_id' => $ctx['reference_id'],
                'status' => 'active',
                'created_by' => $ctx['user_id'] ?? Context::userId(),
            ]);
            $this->writeTxn($ctx, $row, 0, 0, (float) $row['quantity'], (float) $row['quantity'], 'reserve');
            return ['reservation_id' => $resId, 'available' => $avail];
        });
    }

    public function releaseStock(array $ctx): void
    {
        DB::transaction(function () use ($ctx) {
            $reservations = DB::fetchAll(
                'SELECT * FROM stock_reservations WHERE reference_type = ? AND reference_id = ? AND status = "active" FOR UPDATE',
                [$ctx['reference_type'], $ctx['reference_id']]
            );
            foreach ($reservations as $res) {
                $row = $this->lockBalance([
                    'company_id' => $res['company_id'],
                    'branch_id' => $ctx['branch_id'] ?? null,
                    'location_id' => $res['location_id'],
                    'product_id' => $res['product_id'],
                    'variant_id' => $res['variant_id'] ?? null,
                    'batch_id' => $res['batch_id'],
                ]);
                $reserved = max(0, (float) $row['reserved_quantity'] - (float) $res['quantity']);
                $avail = (float) $row['quantity'] - $reserved;
                DB::update('stock_balances', [
                    'reserved_quantity' => Money::round($reserved),
                    'available_quantity' => Money::round($avail),
                ], 'id = ?', [(int) $row['id']]);
                DB::update('stock_reservations', ['status' => $ctx['consume'] ?? false ? 'consumed' : 'released'], 'id = ?', [(int) $res['id']]);
                $this->writeTxn([
                    'company_id' => $res['company_id'],
                    'branch_id' => $row['branch_id'],
                    'location_id' => $res['location_id'],
                    'product_id' => $res['product_id'],
                    'variant_id' => $res['variant_id'] ?? null,
                    'batch_id' => $res['batch_id'],
                    'reference_type' => $res['reference_type'],
                    'reference_id' => $res['reference_id'],
                    'reference_no' => $ctx['reference_no'] ?? null,
                    'user_id' => $ctx['user_id'] ?? Context::userId(),
                    'unit_cost' => $row['avg_cost'],
                ], $row, 0, 0, (float) $row['quantity'], (float) $row['quantity'], !empty($ctx['consume']) ? 'reserve_consume' : 'release');
            }
        });
    }

    public function transferStock(array $ctx): array
    {
        return DB::transaction(function () use ($ctx) {
            $out = $this->issueStock([
                'company_id' => $ctx['company_id'],
                'branch_id' => $ctx['from_branch_id'],
                'location_id' => $ctx['from_location_id'],
                'product_id' => $ctx['product_id'],
                'variant_id' => $ctx['variant_id'] ?? null,
                'batch_id' => $ctx['batch_id'] ?? null,
                'quantity' => $ctx['quantity'],
                'unit_cost' => $ctx['unit_cost'] ?? null,
                'reference_type' => $ctx['reference_type'] ?? 'stock_transfer',
                'reference_id' => $ctx['reference_id'] ?? null,
                'reference_no' => $ctx['reference_no'] ?? null,
                'user_id' => $ctx['user_id'] ?? Context::userId(),
                'txn_type' => 'transfer_out',
                'notes' => $ctx['notes'] ?? null,
            ]);
            $in = $this->receiveStock([
                'company_id' => $ctx['company_id'],
                'branch_id' => $ctx['to_branch_id'],
                'location_id' => $ctx['to_location_id'],
                'product_id' => $ctx['product_id'],
                'variant_id' => $ctx['variant_id'] ?? null,
                'batch_id' => $ctx['batch_id'] ?? null,
                'quantity' => $ctx['quantity'],
                'unit_cost' => $out['unit_cost'],
                'reference_type' => $ctx['reference_type'] ?? 'stock_transfer',
                'reference_id' => $ctx['reference_id'] ?? null,
                'reference_no' => $ctx['reference_no'] ?? null,
                'user_id' => $ctx['user_id'] ?? Context::userId(),
                'txn_type' => 'transfer_in',
                'notes' => $ctx['notes'] ?? null,
            ]);
            return ['out' => $out, 'in' => $in];
        });
    }

    public function convertToBase(int $productId, int $unitId, float $qty): float
    {
        $product = DB::fetch('SELECT id, name, unit_id FROM products WHERE id = ?', [$productId]);
        if (!$product) {
            throw new AppException('Product not found', 404, ['product_id' => $productId]);
        }
        $baseId = (int) $product['unit_id'];
        if ($unitId === $baseId) {
            return $qty;
        }
        $pu = DB::fetch('SELECT factor FROM product_units WHERE product_id = ? AND unit_id = ?', [$productId, $unitId]);
        if ($pu) {
            return $qty * (float) $pu['factor'];
        }
        $conv = DB::fetch(
            'SELECT factor FROM unit_conversions WHERE from_unit_id = ? AND to_unit_id = ?',
            [$unitId, $baseId]
        );
        if ($conv) {
            return $qty * (float) $conv['factor'];
        }
        $rev = DB::fetch(
            'SELECT factor FROM unit_conversions WHERE from_unit_id = ? AND to_unit_id = ?',
            [$baseId, $unitId]
        );
        if ($rev && (float) $rev['factor'] != 0.0) {
            return $qty / (float) $rev['factor'];
        }
        $fromUnit = DB::fetch('SELECT name FROM units WHERE id = ?', [$unitId]);
        $baseUnit = DB::fetch('SELECT name FROM units WHERE id = ?', [$baseId]);
        $pname = (string) ($product['name'] ?? ('Product #' . $productId));
        $fromName = (string) ($fromUnit['name'] ?? ('unit #' . $unitId));
        $baseName = (string) ($baseUnit['name'] ?? ('unit #' . $baseId));
        throw new AppException(
            'No unit conversion for "' . $pname . '": ' . $fromName . ' → ' . $baseName . '. Open the product and add a unit factor, or fix the line unit.',
            422,
            [
                'product_id' => $productId,
                'product_name' => $pname,
                'unit_id' => $unitId,
                'unit_name' => $fromName,
                'base_unit_id' => $baseId,
                'base_unit_name' => $baseName,
            ]
        );
    }

    /** Purchase/receipt line cost is per line unit; inventory WAC uses cost per base unit. */
    public function baseUnitCost(int $productId, int $unitId, float $unitCost): float
    {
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
        $rev = DB::fetch(
            'SELECT factor FROM unit_conversions WHERE from_unit_id = ? AND to_unit_id = ?',
            [$baseId, $unitId]
        );
        if ($rev && (float) $rev['factor'] != 0.0) {
            return Money::round($unitCost * (float) $rev['factor']);
        }
        return Money::round($unitCost);
    }

    public function getBalance(int $locationId, int $productId, $batchId = null, $variantId = null): array
    {
        if ($batchId) {
            $row = DB::fetch(
                'SELECT * FROM stock_balances WHERE location_id = ? AND product_id = ? AND batch_id = ?',
                [$locationId, $productId, $batchId]
            );
        } elseif ($variantId) {
            $row = DB::fetch(
                'SELECT COALESCE(SUM(quantity),0) qty, COALESCE(SUM(reserved_quantity),0) reserved,
                        COALESCE(SUM(available_quantity),0) available, COALESCE(MAX(avg_cost),0) avg_cost
                 FROM stock_balances WHERE location_id = ? AND product_id = ? AND variant_id = ?',
                [$locationId, $productId, (int) $variantId]
            );
            return [
                'quantity' => $row['qty'] ?? 0,
                'reserved_quantity' => $row['reserved'] ?? 0,
                'available_quantity' => $row['available'] ?? 0,
                'avg_cost' => $row['avg_cost'] ?? 0,
            ];
        } else {
            $row = DB::fetch(
                'SELECT COALESCE(SUM(quantity),0) qty, COALESCE(SUM(reserved_quantity),0) reserved,
                        COALESCE(SUM(available_quantity),0) available, COALESCE(MAX(avg_cost),0) avg_cost
                 FROM stock_balances WHERE location_id = ? AND product_id = ?',
                [$locationId, $productId]
            );
            return [
                'quantity' => $row['qty'] ?? 0,
                'reserved_quantity' => $row['reserved'] ?? 0,
                'available_quantity' => $row['available'] ?? 0,
                'avg_cost' => $row['avg_cost'] ?? 0,
            ];
        }
        return $row ?: ['quantity' => 0, 'reserved_quantity' => 0, 'available_quantity' => 0, 'avg_cost' => 0];
    }

    private function mutate(array $ctx): array
    {
        return DB::transaction(function () use ($ctx) {
            $qty = (float) $ctx['quantity'];
            if ($qty <= 0) {
                throw new AppException('Quantity must be greater than zero', 422);
            }
            $product = DB::fetch('SELECT * FROM products WHERE id = ? FOR UPDATE', [(int) $ctx['product_id']]);
            if (!$product) {
                throw new AppException('Product not found', 404);
            }
            if ($product['product_type'] === 'service') {
                return ['skipped' => true, 'reason' => 'service'];
            }
            $row = $this->lockBalance($ctx);
            $before = (float) $row['quantity'];
            $direction = $ctx['direction'];
            $unitCost = isset($ctx['unit_cost']) && $ctx['unit_cost'] !== null
                ? (float) $ctx['unit_cost']
                : (float) $row['avg_cost'];
            if ($unitCost <= 0) {
                $unitCost = (float) $product['cost_price'];
            }

            if ($direction === 'in') {
                $after = $before + $qty;
                $newAvg = $after > 0
                    ? (($before * (float) $row['avg_cost']) + ($qty * $unitCost)) / $after
                    : $unitCost;
                $reserved = (float) $row['reserved_quantity'];
                $qtyIn = $qty;
                $qtyOut = 0;
            } else {
                $available = (float) $row['available_quantity'];
                if (empty($ctx['allow_negative']) && Money::cmp($available, $qty) < 0) {
                    throw new AppException('Insufficient available stock', 422, [
                        'available' => $available,
                        'requested' => $qty,
                        'product_id' => $ctx['product_id'],
                    ]);
                }
                $after = $before - $qty;
                $newAvg = (float) $row['avg_cost'];
                $unitCost = $newAvg > 0 ? $newAvg : $unitCost;
                $reserved = (float) $row['reserved_quantity'];
                if (!empty($ctx['consume_reservation'])) {
                    $reserved = max(0, $reserved - $qty);
                }
                $qtyIn = 0;
                $qtyOut = $qty;
            }
            $avail = $after - $reserved;
            DB::update('stock_balances', [
                'quantity' => Money::round($after),
                'reserved_quantity' => Money::round($reserved),
                'available_quantity' => Money::round($avail),
                'avg_cost' => Money::round($newAvg),
            ], 'id = ?', [(int) $row['id']]);

            $txnId = $this->writeTxn($ctx, $row, $qtyIn, $qtyOut, $before, $after, $ctx['txn_type'], $unitCost);
            if ($direction === 'in') {
                $this->pruneZeroBalanceShells(
                    (int) $ctx['location_id'],
                    (int) $ctx['product_id'],
                    !empty($ctx['variant_id']) ? (int) $ctx['variant_id'] : null
                );
            }
            if ($direction === 'out' && $product['product_type'] === 'stock') {
                $totalAvail = (float) (DB::fetch(
                    'SELECT COALESCE(SUM(available_quantity), 0) AS t FROM stock_balances
                     WHERE location_id = ? AND product_id = ? AND (variant_id <=> ?)',
                    [(int) $ctx['location_id'], (int) $ctx['product_id'], !empty($ctx['variant_id']) ? (int) $ctx['variant_id'] : null]
                )['t'] ?? 0);
                if ($totalAvail <= 0.0001) {
                    NotificationService::create(
                        (int) $ctx['company_id'],
                        'out_of_stock',
                        'Out of stock: ' . $product['name'],
                        $product['sku'] . ' is out of stock',
                        null,
                        'product',
                        (int) $product['id']
                    );
                }
            }
            if ($product['product_type'] === 'stock') {
                ProductService::syncCatalogCostFromWeightedWacQueued(
                    (int) $ctx['product_id'],
                    (int) ($ctx['company_id'] ?? $product['company_id'] ?? Context::companyId())
                );
            }
            return [
                'transaction_id' => $txnId,
                'qty_before' => $before,
                'qty_after' => $after,
                'unit_cost' => $unitCost,
                'available' => $avail,
            ];
        });
    }

    private function lockBalance(array $ctx): array
    {
        $locationId = (int) $ctx['location_id'];
        $productId = (int) $ctx['product_id'];
        $batchId = $ctx['batch_id'] ?? null;
        $variantId = !empty($ctx['variant_id']) ? (int) $ctx['variant_id'] : null;
        $location = DB::fetch('SELECT * FROM locations WHERE id = ? FOR UPDATE', [$locationId]);
        if (!$location) {
            throw new AppException('Location not found', 404);
        }
        $branchId = (int) ($ctx['branch_id'] ?? $location['branch_id']);
        // Clothing: a balance row is (store × product × size/colour variant × lot).
        // NULL-safe SQL is built explicitly so legacy (non-variant) products keep
        // exactly one balance row per lot and never duplicate.
        $hasVariant = $variantId !== null && $variantId > 0;
        $hasBatch = $batchId !== null && (int) $batchId > 0;
        $sql = 'SELECT * FROM stock_balances WHERE location_id = ? AND product_id = ?';
        $params = [$locationId, $productId];
        if ($hasVariant) {
            $sql .= ' AND variant_id = ?';
            $params[] = $variantId;
        } else {
            $sql .= ' AND variant_id IS NULL';
        }
        if ($hasBatch) {
            $sql .= ' AND batch_id = ?';
            $params[] = (int) $batchId;
        } else {
            $sql .= ' AND batch_id IS NULL';
        }
        $row = DB::fetch($sql . ' FOR UPDATE', $params);
        if (!$row) {
            $id = DB::insert('stock_balances', [
                'company_id' => $ctx['company_id'] ?? $location['company_id'],
                'branch_id' => $branchId,
                'location_id' => $locationId,
                'product_id' => $productId,
                'variant_id' => $variantId,
                'batch_id' => $batchId,
                'quantity' => 0,
                'reserved_quantity' => 0,
                'available_quantity' => 0,
                'avg_cost' => 0,
            ]);
            $row = DB::fetch('SELECT * FROM stock_balances WHERE id = ? FOR UPDATE', [$id]);
        }
        return $row;
    }

    private function writeTxn(array $ctx, array $row, $qtyIn, $qtyOut, $before, $after, string $type, $unitCost = null): int
    {
        $cost = $unitCost !== null ? (float) $unitCost : (float) ($ctx['unit_cost'] ?? $row['avg_cost']);
        $signed = (float) $qtyIn - (float) $qtyOut;
        return DB::insert('inventory_transactions', [
            'company_id' => $ctx['company_id'] ?? $row['company_id'],
            'branch_id' => $ctx['branch_id'] ?? $row['branch_id'],
            'location_id' => $ctx['location_id'] ?? $row['location_id'],
            'product_id' => $ctx['product_id'] ?? $row['product_id'],
            'variant_id' => $ctx['variant_id'] ?? ($row['variant_id'] ?? null),
            'batch_id' => $ctx['batch_id'] ?? ($row['batch_id'] ?? null),
            'txn_type' => $type,
            'qty_in' => Money::round($qtyIn),
            'qty_out' => Money::round($qtyOut),
            'quantity' => Money::round($signed),
            'qty_before' => Money::round($before),
            'qty_after' => Money::round($after),
            'unit_cost' => Money::round($cost),
            'total_cost' => Money::round(abs($signed) * $cost),
            'reference_type' => $ctx['reference_type'] ?? null,
            'reference_id' => $ctx['reference_id'] ?? null,
            'reference_no' => $ctx['reference_no'] ?? null,
            'notes' => $ctx['notes'] ?? null,
            'created_by' => $ctx['user_id'] ?? Context::userId(),
        ]);
    }

    /** GROUP BY keys: one inventory row per store × product × variant (all batch layers summed). */
    public static function stockAggregateGroupBySql(): string
    {
        return 'sb.company_id, sb.branch_id, sb.location_id, sb.product_id, sb.variant_id';
    }

    public static function stockAggregatedMetricsSelect(): string
    {
        return 'MIN(sb.id) AS id,
                sb.company_id,
                sb.branch_id,
                sb.location_id,
                sb.product_id,
                sb.variant_id,
                SUM(sb.quantity) AS quantity,
                SUM(sb.reserved_quantity) AS reserved_quantity,
                SUM(sb.available_quantity) AS available_quantity,
                CASE WHEN SUM(sb.quantity) > 0.0001
                  THEN SUM(sb.quantity * sb.avg_cost) / SUM(sb.quantity)
                  ELSE COALESCE(MAX(CASE WHEN sb.avg_cost > 0 THEN sb.avg_cost END), 0)
                END AS avg_cost';
    }

    /**
     * Paginated stock list with batch/lot layers rolled up (fixes duplicate out-of-stock rows).
     *
     * @param array{where:string,params:array,filter:string,page:int,per:int} $opts
     */
    public static function listAggregatedStock(array $opts): array
    {
        $where = $opts['where'];
        $params = $opts['params'];
        $filter = (string) ($opts['filter'] ?? '');
        $page = max(1, (int) ($opts['page'] ?? 1));
        $per = min(100, max(10, (int) ($opts['per'] ?? 25)));
        $having = [];
        if ($filter === 'low') {
            $having[] = '(SUM(sb.available_quantity) <= 0
                OR (MAX(p.reorder_qty) > 0 AND SUM(sb.available_quantity) <= MAX(p.reorder_qty))
                OR (MAX(p.min_qty) > 0 AND SUM(sb.available_quantity) <= MAX(p.min_qty)))';
        } elseif ($filter === 'out') {
            $having[] = 'SUM(sb.available_quantity) <= 0';
        } elseif ($filter === 'in') {
            $having[] = 'SUM(sb.available_quantity) > 0
                AND (MAX(p.reorder_qty) <= 0 OR SUM(sb.available_quantity) > MAX(p.reorder_qty))
                AND (MAX(p.min_qty) <= 0 OR SUM(sb.available_quantity) > MAX(p.min_qty))';
        } elseif ($filter === 'reserved') {
            $having[] = 'SUM(sb.reserved_quantity) > 0';
        }
        $havingSql = $having ? ' HAVING ' . implode(' AND ', $having) : '';
        $groupBy = self::stockAggregateGroupBySql();
        $joins = ' FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             JOIN locations l ON l.id = sb.location_id
             JOIN branches b ON b.id = sb.branch_id
             LEFT JOIN categories c ON c.id = p.category_id
             LEFT JOIN product_variants pv ON pv.id = sb.variant_id
             LEFT JOIN sizes sz ON sz.id = pv.size_id
             LEFT JOIN colors cl ON cl.id = pv.color_id
             WHERE ' . $where;
        $total = (int) DB::fetch(
            'SELECT COUNT(*) c FROM (
                SELECT 1 ' . $joins . '
                GROUP BY ' . $groupBy . $havingSql . '
             ) agg',
            $params
        )['c'];
        $onOrderSql = self::sqlPoOnOrderQtySelect('sb');
        $batchHint = '(SELECT bt2.batch_no FROM stock_balances sb2
             JOIN batches bt2 ON bt2.id = sb2.batch_id
             WHERE sb2.location_id = sb.location_id AND sb2.product_id = sb.product_id
               AND (sb2.variant_id <=> sb.variant_id) AND sb2.available_quantity > 0
             ORDER BY (bt2.expiry_date IS NULL), bt2.expiry_date ASC LIMIT 1) AS batch_no,
             (SELECT bt2.expiry_date FROM stock_balances sb2
             JOIN batches bt2 ON bt2.id = sb2.batch_id
             WHERE sb2.location_id = sb.location_id AND sb2.product_id = sb.product_id
               AND (sb2.variant_id <=> sb.variant_id) AND sb2.available_quantity > 0
             ORDER BY (bt2.expiry_date IS NULL), bt2.expiry_date ASC LIMIT 1) AS expiry_date';
        $rows = DB::fetchAll(
            'SELECT ' . self::stockAggregatedMetricsSelect() . ', ' . $onOrderSql . ', ' . $batchHint . ',
                    p.sku, p.name, p.barcode, p.reorder_qty, p.min_qty, p.max_qty, p.track_batch,
                    p.cost_price, p.sale_price, p.category_id, p.variant_mode, c.name category_name,
                    l.name location_name, b.name branch_name,
                    pv.sku AS variant_sku, pv.barcode AS variant_barcode,
                    pv.cost_price AS variant_cost, pv.sale_price AS variant_price,
                    sz.name AS size_name, sz.code AS size_code,
                    cl.name AS color_name, cl.code AS color_code, cl.hex_code
             ' . $joins . '
             GROUP BY ' . $groupBy . ',
                    p.sku, p.name, p.barcode, p.reorder_qty, p.min_qty, p.max_qty, p.track_batch,
                    p.cost_price, p.sale_price, p.category_id, p.variant_mode, c.name,
                    l.name, b.name,
                    pv.sku, pv.barcode, pv.cost_price, pv.sale_price,
                    sz.name, sz.code, cl.name, cl.code, cl.hex_code
             ' . $havingSql . '
             ORDER BY p.name, sz.sort_order, cl.sort_order
             LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    /** Remove empty batch / lot rows when the same product still has stock at the store. */
    private function pruneZeroBalanceShells(int $locationId, int $productId, ?int $variantId): void
    {
        $total = (float) (DB::fetch(
            'SELECT COALESCE(SUM(available_quantity), 0) AS t FROM stock_balances
             WHERE location_id = ? AND product_id = ? AND (variant_id <=> ?)',
            [$locationId, $productId, $variantId]
        )['t'] ?? 0);
        if ($total <= 0.0001) {
            return;
        }
        DB::execute(
            'DELETE FROM stock_balances
             WHERE location_id = ? AND product_id = ? AND (variant_id <=> ?)
               AND quantity <= 0 AND available_quantity <= 0 AND reserved_quantity <= 0',
            [$locationId, $productId, $variantId]
        );
    }

    /** Open PO qty (not yet received) for the same product + store as a stock_balances row. */
    public static function sqlPoOnOrderQtySelect(string $sbAlias = 'sb'): string
    {
        $sb = preg_replace('/[^a-zA-Z0-9_]/', '', $sbAlias) ?: 'sb';
        return "(SELECT COALESCE(SUM(GREATEST(0,
                    poi.quantity - COALESCE(poi.qty_received, 0) - COALESCE(poi.qty_short, 0)
                )), 0)
             FROM purchase_order_items poi
             INNER JOIN purchase_orders po ON po.id = poi.purchase_order_id
             WHERE po.company_id = {$sb}.company_id
               AND poi.product_id = {$sb}.product_id
               AND po.location_id = {$sb}.location_id
               AND po.status IN ('draft', 'pending', 'approved', 'partial')
        ) AS on_order_qty";
    }
}
