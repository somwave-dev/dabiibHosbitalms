<?php

class TransferService
{
    private InventoryService $inventory;
    private AccountingService $accounting;

    public function __construct()
    {
        $this->inventory = new InventoryService();
        $this->accounting = new AccountingService();
    }

    public function create(array $data): array
    {
        AuthorizationService::requirePermission('inventory.transfer');
        return DB::transaction(function () use ($data) {
            $companyId = Context::companyId();
            AuthorizationService::assertLocation((int) $data['from_location_id']);
            if ((int) $data['from_location_id'] === (int) $data['to_location_id']) {
                throw new AppException('Source and destination cannot be the same', 422);
            }
            if (empty($data['items'])) {
                throw new AppException('At least one line is required', 422);
            }
            $fromLoc = DB::fetch('SELECT * FROM locations WHERE id = ?', [(int) $data['from_location_id']]);
            $toLoc = DB::fetch('SELECT * FROM locations WHERE id = ? AND company_id = ?', [(int) $data['to_location_id'], $companyId]);
            if (!$toLoc) {
                throw new AppException('Destination store not found', 404);
            }
            $no = DocumentNumber::next($companyId, 'TR', 'TR-');
            $id = DB::insert('stock_transfers', [
                'company_id' => $companyId,
                'transfer_no' => $no,
                'from_branch_id' => (int) $fromLoc['branch_id'],
                'from_location_id' => (int) $fromLoc['id'],
                'to_branch_id' => (int) $toLoc['branch_id'],
                'to_location_id' => (int) $toLoc['id'],
                'transfer_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => Context::userId(),
            ]);
            foreach ($data['items'] as $item) {
                DB::insert('stock_transfer_items', [
                    'stock_transfer_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'unit_id' => (int) $item['unit_id'],
                    'quantity' => Money::round($item['quantity']),
                    'qty_shipped' => 0,
                    'qty_received' => 0,
                ]);
            }
            AuditService::log('CREATE', 'stock_transfer', $id);
            return $this->get($id);
        });
    }

    public function submit(int $id): array
    {
        return $this->setStatus($id, ['draft'], 'pending');
    }

    public function approve(int $id): array
    {
        AuthorizationService::requirePermission('inventory.approve');
        return DB::transaction(function () use ($id) {
            $tr = $this->get($id);
            if (!in_array($tr['status'], ['draft', 'pending'], true)) {
                throw new AppException('Transfer cannot be approved', 422);
            }
            DB::update('stock_transfers', [
                'status' => 'approved',
                'approved_by' => Context::userId(),
                'approved_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            AuditService::log('APPROVE', 'stock_transfer', $id);
            NotificationService::create(Context::companyId(), 'transfer_pending', 'Transfer approved', $tr['transfer_no'] . ' ready to ship', null, 'stock_transfer', $id);
            return $this->get($id);
        });
    }

    public function ship(int $id): array
    {
        AuthorizationService::requirePermission('inventory.transfer');
        return DB::transaction(function () use ($id) {
            $tr = $this->get($id);
            if (!in_array($tr['status'], ['approved'], true)) {
                throw new AppException('Transfer must be approved before shipping', 422);
            }
            AuthorizationService::assertLocation((int) $tr['from_location_id']);
            foreach ($tr['items'] as $item) {
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], (float) $item['quantity']);
                $this->inventory->issueStock([
                    'company_id' => $tr['company_id'],
                    'branch_id' => $tr['from_branch_id'],
                    'location_id' => $tr['from_location_id'],
                    'product_id' => $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'quantity' => $baseQty,
                    'reference_type' => 'stock_transfer',
                    'reference_id' => $id,
                    'reference_no' => $tr['transfer_no'],
                    'txn_type' => 'transfer_out',
                ]);
                DB::update('stock_transfer_items', [
                    'qty_shipped' => Money::round($item['quantity']),
                ], 'id = ?', [(int) $item['id']]);
            }
            DB::update('stock_transfers', [
                'status' => 'in_transit',
                'shipped_by' => Context::userId(),
                'shipped_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            AuditService::log('TRANSFER', 'stock_transfer', $id, null, ['status' => 'in_transit']);
            NotificationService::create(Context::companyId(), 'transfer_pending', 'Transfer in transit', $tr['transfer_no'] . ' is in transit', null, 'stock_transfer', $id);
            return $this->get($id);
        });
    }

    public function receive(int $id, array $items): array
    {
        AuthorizationService::requirePermission('inventory.transfer');
        return DB::transaction(function () use ($id, $items) {
            $tr = $this->get($id);
            if ($tr['status'] === 'cancelled') {
                throw new AppException('Cannot receive a cancelled transfer', 422);
            }
            if (!in_array($tr['status'], ['in_transit', 'partial'], true)) {
                throw new AppException('Transfer is not in transit', 422);
            }
            AuthorizationService::assertLocation((int) $tr['to_location_id']);
            $map = [];
            foreach ($items as $i) {
                $map[(int) $i['item_id']] = (float) $i['quantity'];
            }
            foreach ($tr['items'] as $item) {
                $qty = $map[(int) $item['id']] ?? ((float) $item['qty_shipped'] - (float) $item['qty_received']);
                if ($qty <= 0) {
                    continue;
                }
                $remaining = (float) $item['qty_shipped'] - (float) $item['qty_received'];
                if ($qty - $remaining > 0.0001) {
                    throw new AppException('Cannot receive more than shipped quantity', 422);
                }
                $baseQty = $this->inventory->convertToBase((int) $item['product_id'], (int) $item['unit_id'], $qty);
                $this->inventory->receiveStock([
                    'company_id' => $tr['company_id'],
                    'branch_id' => $tr['to_branch_id'],
                    'location_id' => $tr['to_location_id'],
                    'product_id' => $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'quantity' => $baseQty,
                    'reference_type' => 'stock_transfer',
                    'reference_id' => $id,
                    'reference_no' => $tr['transfer_no'],
                    'txn_type' => 'transfer_in',
                ]);
                DB::update('stock_transfer_items', [
                    'qty_received' => Money::round((float) $item['qty_received'] + $qty),
                ], 'id = ?', [(int) $item['id']]);
            }
            $fresh = DB::fetchAll('SELECT qty_shipped, qty_received FROM stock_transfer_items WHERE stock_transfer_id = ?', [$id]);
            $all = true;
            foreach ($fresh as $r) {
                if ((float) $r['qty_received'] + 0.0001 < (float) $r['qty_shipped']) {
                    $all = false;
                }
            }
            DB::update('stock_transfers', ['status' => $all ? 'received' : 'partial'], 'id = ?', [$id]);
            AuditService::log('TRANSFER', 'stock_transfer', $id, null, ['status' => $all ? 'received' : 'partial']);
            return $this->get($id);
        });
    }

    public function cancel(int $id): array
    {
        $tr = $this->get($id);
        if (in_array($tr['status'], ['in_transit', 'partial', 'received'], true)) {
            throw new AppException('Cannot cancel a shipped transfer', 422);
        }
        return $this->setStatus($id, ['draft', 'pending', 'approved'], 'cancelled');
    }

    public function createAdjustment(array $data): array
    {
        AuthorizationService::requirePermission('inventory.adjust');
        return DB::transaction(function () use ($data) {
            $companyId = Context::companyId();
            AuthorizationService::assertLocation((int) $data['location_id']);
            $loc = DB::fetch('SELECT * FROM locations WHERE id = ?', [(int) $data['location_id']]);
            $no = DocumentNumber::next($companyId, 'ADJ', 'ADJ-');
            $id = DB::insert('stock_adjustments', [
                'company_id' => $companyId,
                'branch_id' => (int) $loc['branch_id'],
                'location_id' => (int) $loc['id'],
                'adjustment_no' => $no,
                'adjustment_date' => $data['date'] ?? date('Y-m-d'),
                'adjustment_type' => $data['adjustment_type'],
                'reason' => $data['reason'] ?? null,
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => Context::userId(),
            ]);
            foreach ($data['items'] as $item) {
                $bal = (new InventoryService())->getBalance((int) $loc['id'], (int) $item['product_id']);
                $system = (float) $bal['quantity'];
                $actual = isset($item['qty_actual']) ? (float) $item['qty_actual'] : $system + (float) ($item['qty_diff'] ?? 0);
                $diff = $actual - $system;
                DB::insert('stock_adjustment_items', [
                    'stock_adjustment_id' => $id,
                    'product_id' => (int) $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'unit_id' => (int) $item['unit_id'],
                    'qty_system' => Money::round($system),
                    'qty_actual' => Money::round($actual),
                    'qty_diff' => Money::round($diff),
                    'unit_cost' => Money::round($item['unit_cost'] ?? $bal['avg_cost']),
                ]);
            }
            AuditService::log('CREATE', 'stock_adjustment', $id);
            return $this->getAdjustment($id);
        });
    }

    public function approveAdjustment(int $id): array
    {
        AuthorizationService::requirePermission('inventory.approve');
        $adj = $this->getAdjustment($id);
        if (!in_array($adj['status'], ['draft', 'pending'], true)) {
            throw new AppException('Adjustment cannot be approved', 422);
        }
        DB::update('stock_adjustments', [
            'status' => 'approved',
            'approved_by' => Context::userId(),
            'approved_at' => date('Y-m-d H:i:s'),
        ], 'id = ?', [$id]);
        AuditService::log('APPROVE', 'stock_adjustment', $id);
        return $this->getAdjustment($id);
    }

    public function postAdjustment(int $id): array
    {
        AuthorizationService::requirePermission('inventory.adjust');
        return DB::transaction(function () use ($id) {
            $adj = $this->getAdjustment($id);
            if ($adj['status'] === 'posted') {
                throw new AppException('Adjustment already posted', 422);
            }
            if (!in_array($adj['status'], ['approved', 'draft'], true)) {
                throw new AppException('Adjustment must be approved', 422);
            }
            if ($adj['status'] === 'draft') {
                AuthorizationService::requirePermission('inventory.approve');
            }
            foreach ($adj['items'] as $item) {
                $diff = (float) $item['qty_diff'];
                if (abs($diff) < 0.0001) {
                    continue;
                }
                $this->inventory->adjustStock([
                    'company_id' => $adj['company_id'],
                    'branch_id' => $adj['branch_id'],
                    'location_id' => $adj['location_id'],
                    'product_id' => $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'quantity' => $diff,
                    'unit_cost' => $item['unit_cost'],
                    'reference_type' => 'stock_adjustment',
                    'reference_id' => $id,
                    'reference_no' => $adj['adjustment_no'],
                    'notes' => $adj['reason'],
                    'allow_negative' => false,
                ]);
            }
            $this->accounting->ensureJournalLink('stock_adjustments');
            $je = $this->accounting->postStockAdjustment($adj);
            DB::update('stock_adjustments', [
                'status' => 'posted',
                'journal_entry_id' => $je ?: null,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            AuditService::log('ADJUSTMENT', 'stock_adjustment', $id);
            return $this->getAdjustment($id);
        });
    }

    public function voidAdjustment(int $id): array
    {
        AuthorizationService::requirePermission('inventory.adjust');
        return DB::transaction(function () use ($id) {
            $adj = $this->getAdjustment($id);
            if ($adj['status'] === 'void') {
                throw new AppException('Adjustment already voided', 422);
            }
            if ($adj['status'] !== 'posted') {
                throw new AppException('Only posted adjustments can be voided', 422);
            }
            foreach ($adj['items'] as $item) {
                $diff = (float) $item['qty_diff'];
                if (abs($diff) < 0.0001) {
                    continue;
                }
                $this->inventory->adjustStock([
                    'company_id' => $adj['company_id'],
                    'branch_id' => $adj['branch_id'],
                    'location_id' => $adj['location_id'],
                    'product_id' => $item['product_id'],
                    'variant_id' => (int) ($item['variant_id'] ?? 0) ?: null,
                    'quantity' => -$diff,
                    'unit_cost' => $item['unit_cost'],
                    'reference_type' => 'stock_adjustment',
                    'reference_id' => $id,
                    'reference_no' => $adj['adjustment_no'],
                    'notes' => 'Void ' . $adj['adjustment_no'],
                    'allow_negative' => true,
                    'txn_type' => 'adjust_void',
                ]);
            }
            $this->accounting->reverseIfPosted(!empty($adj['journal_entry_id']) ? (int) $adj['journal_entry_id'] : null, 'Void adjustment ' . $adj['adjustment_no']);
            DB::update('stock_adjustments', ['status' => 'void'], 'id = ?', [$id]);
            AuditService::log('VOID', 'stock_adjustment', $id, $adj, ['status' => 'void']);
            return $this->getAdjustment($id);
        });
    }

    public function createCount(array $data): array
    {
        AuthorizationService::requirePermission('inventory.count');
        return DB::transaction(function () use ($data) {
            $companyId = Context::companyId();
            AuthorizationService::assertLocation((int) $data['location_id']);
            $loc = DB::fetch('SELECT * FROM locations WHERE id = ?', [(int) $data['location_id']]);
            $no = DocumentNumber::next($companyId, 'CNT', 'CNT-');
            $id = DB::insert('stock_counts', [
                'company_id' => $companyId,
                'branch_id' => (int) $loc['branch_id'],
                'location_id' => (int) $loc['id'],
                'count_no' => $no,
                'count_date' => $data['date'] ?? date('Y-m-d'),
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => Context::userId(),
            ]);
            $products = $data['product_ids'] ?? [];
            if (!$products) {
                $balances = DB::fetchAll(
                    'SELECT product_id FROM stock_balances WHERE location_id = ? AND quantity <> 0',
                    [(int) $loc['id']]
                );
                $products = array_column($balances, 'product_id');
            }
            foreach ($products as $pid) {
                $p = DB::fetch('SELECT id, unit_id FROM products WHERE id = ? AND company_id = ?', [(int) $pid, $companyId]);
                if (!$p) {
                    continue;
                }
                $bal = $this->inventory->getBalance((int) $loc['id'], (int) $p['id']);
                DB::insert('stock_count_items', [
                    'stock_count_id' => $id,
                    'product_id' => $p['id'],
                    'unit_id' => $p['unit_id'],
                    'qty_system' => Money::round($bal['quantity']),
                    'qty_counted' => null,
                    'qty_diff' => 0,
                ]);
            }
            AuditService::log('CREATE', 'stock_count', $id);
            return $this->getCount($id);
        });
    }

    public function saveCountLines(int $id, array $items): array
    {
        $cnt = $this->getCount($id);
        if (!in_array($cnt['status'], ['draft', 'counting'], true)) {
            throw new AppException('Count is locked', 422);
        }
        foreach ($items as $item) {
            $line = DB::fetch('SELECT * FROM stock_count_items WHERE id = ? AND stock_count_id = ?', [(int) $item['id'], $id]);
            if (!$line) {
                continue;
            }
            $counted = (float) $item['qty_counted'];
            DB::update('stock_count_items', [
                'qty_counted' => Money::round($counted),
                'qty_diff' => Money::round($counted - (float) $line['qty_system']),
            ], 'id = ?', [(int) $line['id']]);
        }
        DB::update('stock_counts', ['status' => 'counting'], 'id = ?', [$id]);
        return $this->getCount($id);
    }

    public function approveAndPostCount(int $id): array
    {
        AuthorizationService::requirePermission('inventory.approve');
        return DB::transaction(function () use ($id) {
            $cnt = $this->getCount($id);
            $adjItems = [];
            foreach ($cnt['items'] as $item) {
                if ($item['qty_counted'] === null) {
                    throw new AppException('All lines must be counted before posting', 422);
                }
                if (abs((float) $item['qty_diff']) > 0.0001) {
                    $adjItems[] = [
                        'product_id' => $item['product_id'],
                        'unit_id' => $item['unit_id'],
                        'qty_actual' => $item['qty_counted'],
                    ];
                }
            }
            $adjId = null;
            if ($adjItems) {
                $adj = $this->createAdjustment([
                    'location_id' => $cnt['location_id'],
                    'date' => $cnt['count_date'],
                    'adjustment_type' => 'count_variance',
                    'reason' => 'Stock count ' . $cnt['count_no'],
                    'items' => $adjItems,
                ]);
                $this->approveAdjustment((int) $adj['id']);
                $this->postAdjustment((int) $adj['id']);
                $adjId = $adj['id'];
            }
            DB::update('stock_counts', [
                'status' => 'posted',
                'approved_by' => Context::userId(),
                'approved_at' => date('Y-m-d H:i:s'),
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
                'stock_adjustment_id' => $adjId,
            ], 'id = ?', [$id]);
            AuditService::log('POST', 'stock_count', $id);
            return $this->getCount($id);
        });
    }

    public function get(int $id): array
    {
        $row = DB::fetch('SELECT * FROM stock_transfers WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Transfer not found', 404);
        }
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM stock_transfer_items i JOIN products p ON p.id = i.product_id WHERE stock_transfer_id = ?',
            [$id]
        );
        return $row;
    }

    public function getAdjustment(int $id): array
    {
        $row = DB::fetch('SELECT * FROM stock_adjustments WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Adjustment not found', 404);
        }
        AuthorizationService::assertBranch((int) $row['branch_id']);
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM stock_adjustment_items i JOIN products p ON p.id = i.product_id WHERE stock_adjustment_id = ?',
            [$id]
        );
        return $row;
    }

    public function getCount(int $id): array
    {
        $row = DB::fetch('SELECT * FROM stock_counts WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Count not found', 404);
        }
        AuthorizationService::assertBranch((int) $row['branch_id']);
        $row['items'] = DB::fetchAll(
            'SELECT i.*, p.name AS product_name, p.sku FROM stock_count_items i JOIN products p ON p.id = i.product_id WHERE stock_count_id = ?',
            [$id]
        );
        return $row;
    }

    private function setStatus(int $id, array $from, string $to): array
    {
        $tr = $this->get($id);
        if (!in_array($tr['status'], $from, true)) {
            throw new AppException('Invalid status transition', 422);
        }
        DB::update('stock_transfers', ['status' => $to], 'id = ?', [$id]);
        return $this->get($id);
    }
}
