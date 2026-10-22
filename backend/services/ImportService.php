<?php

class ImportService
{
    public static function types(): array
    {
        return [
            ['key' => 'customers', 'label' => 'Patient accounts', 'icon' => 'people', 'desc' => 'Walk-in and registered patient billing accounts', 'permission' => 'customers.manage'],
            ['key' => 'suppliers', 'label' => 'Suppliers', 'icon' => 'truck', 'desc' => 'Supplier accounts and contacts', 'permission' => 'suppliers.manage'],
            ['key' => 'products', 'label' => 'Products', 'icon' => 'box', 'desc' => 'Items, quantity on hand, and prices', 'permission' => 'products.create'],
            ['key' => 'employees', 'label' => 'Employees', 'icon' => 'person-badge', 'desc' => 'Staff records', 'permission' => 'employees.manage'],
            ['key' => 'categories', 'label' => 'Categories', 'icon' => 'diagram-3', 'desc' => 'Product categories', 'permission' => 'categories.manage'],
            ['key' => 'brands', 'label' => 'Brands', 'icon' => 'award', 'desc' => 'Product brands', 'permission' => 'brands.manage'],
            ['key' => 'units', 'label' => 'Units', 'icon' => 'rulers', 'desc' => 'Units of measure', 'permission' => 'units.manage'],
            ['key' => 'departments', 'label' => 'Departments', 'icon' => 'building', 'desc' => 'HR departments', 'permission' => 'employees.manage'],
            ['key' => 'positions', 'label' => 'Positions', 'icon' => 'briefcase', 'desc' => 'Job positions', 'permission' => 'employees.manage'],
            ['key' => 'ar_opening', 'label' => 'AR opening balances', 'icon' => 'wallet2', 'desc' => 'Patients with outstanding amounts (NAME, Amount, phone, place)', 'permission' => 'settings.manage'],
            ['key' => 'ap_opening', 'label' => 'AP opening balances', 'icon' => 'receipt', 'desc' => 'Suppliers with amounts you still owe', 'permission' => 'settings.manage'],
            ['key' => 'ar_ledger', 'label' => 'AR ledger (old book)', 'icon' => 'journal-text', 'desc' => 'Account receivable Invoice / Check / Payment rows', 'permission' => 'settings.manage'],
            ['key' => 'ap_ledger', 'label' => 'AP ledger (old book)', 'icon' => 'journal-check', 'desc' => 'Account payable Invoice / Check / Payment — pick supplier, then map Excel columns', 'permission' => 'settings.manage'],
        ];
    }

    public static function schema(string $type): array
    {
        $all = [
            'customers' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'phone', 'label' => 'Phone', 'required' => false],
                    ['key' => 'email', 'label' => 'Email', 'required' => false],
                    ['key' => 'address', 'label' => 'Address', 'required' => false],
                    ['key' => 'city', 'label' => 'City', 'required' => false],
                    ['key' => 'credit_limit', 'label' => 'Credit limit', 'required' => false],
                    ['key' => 'opening_balance', 'label' => 'Opening balance (AR)', 'required' => false],
                ],
                'sample' => [['Amina Store', '0630001111', 'amina@example.com', 'Industrial Road', 'Hargeisa', '500', '1200']],
            ],
            'suppliers' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'phone', 'label' => 'Phone', 'required' => false],
                    ['key' => 'email', 'label' => 'Email', 'required' => false],
                    ['key' => 'address', 'label' => 'Address', 'required' => false],
                    ['key' => 'city', 'label' => 'City', 'required' => false],
                    ['key' => 'opening_balance', 'label' => 'Opening balance (AP)', 'required' => false],
                ],
                'sample' => [['Sample Supplier', '0630002222', 'supply@example.com', 'Berbera Road', 'Hargeisa', '8500']],
            ],
            'products' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'quantity', 'label' => 'Quantity', 'required' => false],
                    ['key' => 'unit', 'label' => 'Unit', 'required' => false],
                    ['key' => 'cost_price', 'label' => 'Cost price', 'required' => false],
                    ['key' => 'sale_price', 'label' => 'Sale price', 'required' => false],
                    ['key' => 'category', 'label' => 'Category', 'required' => false],
                    ['key' => 'batch_no', 'label' => 'Batch no', 'required' => false],
                    ['key' => 'expiry_date', 'label' => 'Expiry date', 'required' => false],
                    ['key' => 'barcode', 'label' => 'Barcode', 'required' => false],
                    ['key' => 'reorder_qty', 'label' => 'Reorder qty', 'required' => false],
                ],
                'sample' => [['Paracetamol 500mg', '100', 'PCS', '0.20', '0.50', 'Tablet / Capsule', 'LOT-001', '2029-04-01', '', '20']],
            ],
            'employees' => [
                'fields' => [
                    ['key' => 'first_name', 'label' => 'First name', 'required' => true],
                    ['key' => 'last_name', 'label' => 'Last name', 'required' => true],
                    ['key' => 'email', 'label' => 'Email', 'required' => false],
                    ['key' => 'phone', 'label' => 'Phone', 'required' => false],
                    ['key' => 'department', 'label' => 'Department', 'required' => false],
                    ['key' => 'position', 'label' => 'Position', 'required' => false],
                    ['key' => 'hire_date', 'label' => 'Hire date', 'required' => false],
                ],
                'sample' => [['Hodan', 'Ali', 'hodan@example.com', '0630003333', 'Operations', 'Cashier', '2024-01-15']],
            ],
            'categories' => [
                'fields' => [['key' => 'name', 'label' => 'Name', 'required' => true]],
                'sample' => [['Medicines']],
            ],
            'brands' => [
                'fields' => [['key' => 'name', 'label' => 'Name', 'required' => true]],
                'sample' => [['Generic']],
            ],
            'units' => [
                'fields' => [['key' => 'name', 'label' => 'Name', 'required' => true]],
                'sample' => [['Piece']],
            ],
            'departments' => [
                'fields' => [['key' => 'name', 'label' => 'Name', 'required' => true]],
                'sample' => [['Operations']],
            ],
            'positions' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'department', 'label' => 'Department', 'required' => false],
                ],
                'sample' => [['Cashier', 'Operations']],
            ],
            'ar_opening' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'amount', 'label' => 'Amount', 'required' => true],
                    ['key' => 'phone', 'label' => 'Phone', 'required' => false],
                    ['key' => 'city', 'label' => 'Place / City', 'required' => false],
                    ['key' => 'notes', 'label' => 'Notes', 'required' => false],
                    ['key' => 'date', 'label' => 'Date', 'required' => false],
                ],
                'sample' => [['Mohamed Careysay', '43500', '612144114', 'Suuqa Xoolaha', 'Shaqaale hore', '2023-02-09']],
            ],
            'ap_opening' => [
                'fields' => [
                    ['key' => 'name', 'label' => 'Name', 'required' => true],
                    ['key' => 'amount', 'label' => 'Amount', 'required' => true],
                    ['key' => 'phone', 'label' => 'Phone', 'required' => false],
                    ['key' => 'city', 'label' => 'Place / City', 'required' => false],
                    ['key' => 'notes', 'label' => 'Notes', 'required' => false],
                    ['key' => 'date', 'label' => 'Date', 'required' => false],
                ],
                'sample' => [['Bajaaj', '22557', '615000111', 'Hargeisa', 'Opening payable', '2023-02-09']],
            ],
            'ap_ledger' => [
                'fields' => [
                    ['key' => 'type', 'label' => 'Type', 'required' => false],
                    ['key' => 'date', 'label' => 'Date', 'required' => true],
                    ['key' => 'memo', 'label' => 'Memo', 'required' => false],
                    ['key' => 'supplier', 'label' => 'Supplier name (optional)', 'required' => false],
                    ['key' => 'debit', 'label' => 'Debit', 'required' => false],
                    ['key' => 'credit', 'label' => 'Credit', 'required' => false],
                    ['key' => 'ref', 'label' => 'Number', 'required' => false],
                ],
                'sample' => [
                    ['Invoice', '02/09/2023', 'BAJAJ', '', '3.00', '', '22557'],
                    ['Invoice', '02/11/2023', 'LAND LINE', '', '2.15', '', '31894'],
                    ['Payment', '03/05/2023', 'BAJAJ', '', '', '9860.00', '6359'],
                ],
            ],
            'ar_ledger' => [
                'fields' => [
                    ['key' => 'type', 'label' => 'Type', 'required' => false],
                    ['key' => 'date', 'label' => 'Date', 'required' => true],
                    ['key' => 'memo', 'label' => 'Memo / Name', 'required' => false],
                    ['key' => 'debit', 'label' => 'Debit', 'required' => false],
                    ['key' => 'credit', 'label' => 'Credit', 'required' => false],
                    ['key' => 'ref', 'label' => 'Number', 'required' => false],
                ],
                'sample' => [
                    ['Invoice', '09/02/2023', 'Bajaaj', '22557', '', '1'],
                    ['Check', '16/02/2023', 'Bajaaj', '', '6', '227445'],
                    ['Payment', '01/03/2023', 'Dhaqso + Qaaddo', '', '9860', '6350'],
                ],
            ],
        ];
        if (!isset($all[$type])) {
            throw new AppException('Unknown import type', 404);
        }
        return $all[$type];
    }

    public static function typeMeta(string $type): array
    {
        foreach (self::types() as $row) {
            if ($row['key'] === $type) {
                return $row;
            }
        }
        throw new AppException('Unknown import type', 404);
    }

    public static function sample(string $type): void
    {
        $schema = self::schema($type);
        $headers = array_column($schema['fields'], 'label');
        $bin = XlsxWriter::build($headers, $schema['sample']);
        Response::file($type . '_import_sample.xlsx', $bin, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }

    public static function commit(string $type, array $rows, ?int $partyId = null): array
    {
        $meta = self::typeMeta($type);
        AuthorizationService::requirePermission($meta['permission']);
        $schema = self::schema($type);
        if (!$rows) {
            throw new AppException('No rows to import', 422);
        }
        if ($partyId && in_array($type, ['ap_ledger', 'ap_opening'], true)) {
            $sup = DB::fetch(
                'SELECT id FROM suppliers WHERE id = ? AND company_id = ? AND archived_at IS NULL',
                [$partyId, Context::companyId()]
            );
            if (!$sup) {
                throw new AppException('Selected supplier not found', 422);
            }
        }
        if ($partyId && in_array($type, ['ar_ledger', 'ar_opening'], true)) {
            $cus = DB::fetch(
                'SELECT id FROM customers WHERE id = ? AND company_id = ? AND archived_at IS NULL',
                [$partyId, Context::companyId()]
            );
            if (!$cus) {
                throw new AppException('Selected customer not found', 422);
            }
        }
        if (in_array($type, ['ar_ledger', 'ap_ledger'], true)) {
            $rows = self::sortLedgerRows($type, $rows);
        }
        $ok = 0;
        $failed = [];
        $historical = in_array($type, ['ar_opening', 'ap_opening', 'ar_ledger', 'ap_ledger'], true);
        $importOne = function (array $raw) use ($type, $schema, $partyId, $historical) {
            $work = fn () => self::insertRow($type, self::normalize($schema['fields'], $raw), $partyId);
            if ($historical) {
                DB::transaction($work);
            } else {
                $work();
            }
        };
        $run = function () use ($rows, &$ok, &$failed, $importOne) {
            foreach ($rows as $i => $raw) {
                $line = $i + 2;
                try {
                    $importOne($raw);
                    $ok++;
                } catch (Throwable $e) {
                    $failed[] = ['row' => $line, 'message' => $e->getMessage()];
                    if (count($failed) >= 50) {
                        throw new AppException('Too many row errors. Fix the file and try again.', 422);
                    }
                }
            }
            if ($failed && $ok === 0) {
                throw new AppException('No rows were imported. Check the preview errors.', 422, $failed);
            }
        };
        if ($historical) {
            $run();
        } else {
            DB::transaction($run);
        }
        AuditService::log('CREATE', 'import', null, null, ['type' => $type, 'imported' => $ok, 'failed' => count($failed), 'party_id' => $partyId]);
        return ['imported' => $ok, 'failed' => count($failed), 'errors' => $failed];
    }

    private static function normalize(array $fields, array $raw): array
    {
        $out = [];
        foreach ($fields as $f) {
            $val = $raw[$f['key']] ?? '';
            $out[$f['key']] = is_string($val) ? trim($val) : $val;
            if ($f['required'] && ($out[$f['key']] === '' || $out[$f['key']] === null)) {
                throw new AppException($f['label'] . ' is required');
            }
        }
        return $out;
    }

    private static function insertRow(string $type, array $row, ?int $partyId = null): void
    {
        if ($type === 'customers' || $type === 'suppliers') {
            $isCustomer = $type === 'customers';
            $party = $isCustomer ? 'customer' : 'supplier';
            $id = HistoricalImportService::ensureParty($party, (string) $row['name'], [
                'email' => (string) ($row['email'] ?? ''),
                'phone' => (string) ($row['phone'] ?? ''),
                'address' => (string) ($row['address'] ?? ''),
                'city' => (string) ($row['city'] ?? ''),
                'credit_limit' => $row['credit_limit'] ?? 0,
            ]);
            $opening = self::number($row['opening_balance'] ?? 0);
            if ($opening > 0) {
                HistoricalImportService::row($isCustomer ? 'ar_opening' : 'ap_opening', [
                    'name' => (string) $row['name'],
                    'amount' => $opening,
                    'phone' => (string) ($row['phone'] ?? ''),
                    'city' => (string) ($row['city'] ?? ''),
                    'notes' => 'Opening balance from import',
                    'date' => date('Y-m-d'),
                ], $id);
            }
            return;
        }
        if ($type === 'categories' || $type === 'brands' || $type === 'units' || $type === 'departments') {
            $table = $type;
            $fill = ['name', 'code', 'is_active'];
            if ($type === 'units') {
                $fill[] = 'is_base';
            }
            (new CrudRepository($table, $fill, []))->create([
                'name' => $row['name'],
                'is_active' => 1,
            ]);
            return;
        }
        if ($type === 'positions') {
            (new CrudRepository('positions', ['department_id', 'name', 'code', 'is_active'], []))->create([
                'name' => $row['name'],
                'department_id' => self::lookupId('departments', $row['department'] ?? ''),
                'is_active' => 1,
            ]);
            return;
        }
        if ($type === 'employees') {
            (new CrudRepository('employees', ['branch_id', 'department_id', 'position_id', 'employee_no', 'first_name', 'last_name', 'email', 'phone', 'hire_date', 'status'], [], 'archived_at'))->create([
                'first_name' => $row['first_name'],
                'last_name' => $row['last_name'],
                'email' => $row['email'] ?: null,
                'phone' => $row['phone'] ?: null,
                'department_id' => self::lookupId('departments', $row['department'] ?? ''),
                'position_id' => self::lookupId('positions', $row['position'] ?? ''),
                'hire_date' => $row['hire_date'] ?: null,
                'branch_id' => Context::branchId(),
                'status' => 'active',
            ]);
            return;
        }
        if (in_array($type, ['ar_opening', 'ap_opening', 'ar_ledger', 'ap_ledger'], true)) {
            HistoricalImportService::row($type, $row, $partyId);
            return;
        }
        if ($type === 'products') {
            $companyId = Context::companyId();
            $name = trim((string) ($row['name'] ?? ''));
            $existing = DB::fetch(
                'SELECT id FROM products WHERE company_id = ? AND archived_at IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1',
                [$companyId, $name]
            );
            $productId = $existing ? (int) $existing['id'] : null;
            $unitId = self::findOrCreateUnit((string) ($row['unit'] ?? ''));
            $cost = self::number($row['cost_price'] ?? 0);
            $sale = self::number($row['sale_price'] ?? 0);
            $product = (new ProductService())->save($productId, [
                'name' => $name,
                'unit_id' => $unitId,
                'category_id' => self::findOrCreateCategory((string) ($row['category'] ?? '')),
                'cost_price' => $cost,
                'sale_price' => $sale,
                'wholesale_price' => 0,
                'barcode' => $row['barcode'] ?? '',
                'reorder_qty' => self::number($row['reorder_qty'] ?? 0),
                'product_type' => 'stock',
                'status' => 'active',
            ]);
            $qty = self::number($row['quantity'] ?? 0);
            $locationId = Context::locationId();
            if (!$locationId) {
                if ($qty > 0) {
                    throw new AppException('Select a store in the header before importing quantity');
                }
                return;
            }
            self::syncImportStock(
                (int) $product['id'],
                $locationId,
                $qty,
                $cost,
                trim((string) ($row['batch_no'] ?? '')),
                self::parseImportDate($row['expiry_date'] ?? null)
            );
            return;
        }
        throw new AppException('Unknown import type', 404);
    }

    private static function lookupId(string $table, string $value): ?int
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }
        $row = DB::fetch(
            'SELECT id FROM `' . $table . '` WHERE company_id = ? AND (LOWER(code) = ? OR LOWER(name) = ?) LIMIT 1',
            [Context::companyId(), strtolower($value), strtolower($value)]
        );
        return $row ? (int) $row['id'] : null;
    }

    public static function ensureUnit(string $value): int
    {
        return self::findOrCreateUnit($value);
    }

    private static function findOrCreateUnit(string $value): int
    {
        $value = trim($value);
        $aliases = [
            'pcs' => 'Piece', 'pc' => 'Piece', 'piece' => 'Piece', 'pieces' => 'Piece',
            'box' => 'Box', 'boxes' => 'Box', 'boxeres' => 'Box',
            'ctn' => 'Carton', 'carton' => 'Carton',
            'kg' => 'Kilogram', 'g' => 'Gram',
        ];
        $key = strtolower($value);
        $name = $value === '' ? 'Piece' : ($aliases[$key] ?? $value);
        $id = self::lookupId('units', $name) ?: ($value !== '' ? self::lookupId('units', $value) : null);
        if ($id) {
            return $id;
        }
        $row = (new CrudRepository('units', ['name', 'code', 'is_base', 'is_active'], []))->create([
            'name' => $name,
            'is_active' => 1,
        ]);
        return (int) $row['id'];
    }

    private static function findOrCreateCategory(string $value): ?int
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }
        $id = self::lookupId('categories', $value);
        if ($id) {
            return $id;
        }
        $row = (new CrudRepository('categories', ['name', 'code', 'is_active'], []))->create([
            'name' => $value,
            'is_active' => 1,
        ]);
        return (int) $row['id'];
    }

    private static function parseImportDate($value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if ($value instanceof \DateTimeInterface) {
            return $value->format('Y-m-d');
        }
        $s = trim((string) $value);
        if ($s === '') {
            return null;
        }
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $s, $m)) {
            return $m[1] . '-' . $m[2] . '-' . $m[3];
        }
        if (is_numeric($s) && (float) $s > 20000 && (float) $s < 60000) {
            $base = new \DateTimeImmutable('1899-12-30');
            $d = $base->modify('+' . (int) $s . ' days');
            return $d->format('Y-m-d');
        }
        $ts = strtotime($s);
        if ($ts !== false) {
            return date('Y-m-d', $ts);
        }
        return null;
    }

    private static function resolveImportBatchId(int $productId, string $batchNo, ?string $expiryDate): ?int
    {
        $companyId = Context::companyId();
        $batchNo = trim($batchNo);
        $expiryDate = $expiryDate ?: null;
        if ($batchNo === '' && !$expiryDate) {
            return null;
        }
        if ($batchNo === '' && $expiryDate) {
            $batchNo = 'IMP-' . $productId . '-' . str_replace('-', '', $expiryDate);
        }
        $existing = DB::fetch(
            'SELECT id, expiry_date FROM batches WHERE company_id = ? AND product_id = ? AND batch_no = ? LIMIT 1',
            [$companyId, $productId, $batchNo]
        );
        if ($existing) {
            $batchId = (int) $existing['id'];
            if ($expiryDate && empty($existing['expiry_date'])) {
                DB::update('batches', ['expiry_date' => $expiryDate], 'id = ?', [$batchId]);
            }
            return $batchId;
        }
        return (int) DB::insert('batches', [
            'company_id' => $companyId,
            'product_id' => $productId,
            'batch_no' => $batchNo,
            'expiry_date' => $expiryDate,
        ]);
    }

    /** Set on-hand qty to Excel Qty (not add on top) for this store / batch. */
    private static function syncImportStock(
        int $productId,
        int $locationId,
        float $targetQty,
        float $unitCost,
        string $batchNo = '',
        ?string $expiryDate = null
    ): void {
        $inv = new InventoryService();
        $batchId = self::resolveImportBatchId($productId, $batchNo, $expiryDate);
        $bal = $batchId
            ? $inv->getBalance($locationId, $productId, $batchId)
            : $inv->getBalance($locationId, $productId);
        $current = (float) ($bal['available_quantity'] ?? 0);
        $delta = $targetQty - $current;
        if (abs($delta) < 0.0001) {
            return;
        }
        $ctx = [
            'company_id' => Context::companyId(),
            'branch_id' => Context::branchId(),
            'location_id' => $locationId,
            'product_id' => $productId,
            'batch_id' => $batchId,
            'quantity' => abs($delta),
            'unit_cost' => $unitCost,
            'txn_type' => $delta > 0 ? 'adjust_in' : 'adjust_out',
            'reference_type' => 'import',
            'reference_no' => 'IMPORT',
            'notes' => 'Stock set from import (Excel Qty)',
        ];
        if ($delta > 0) {
            $out = $inv->receiveStock($ctx);
            $txnId = (int) ($out['transaction_id'] ?? 0);
            $unit = (float) ($out['unit_cost'] ?? $unitCost);
            $value = Money::round(abs($delta) * $unit);
            if ($txnId > 0 && $value > 0) {
                (new AccountingService())->postOpeningInventoryJournal(
                    Context::companyId(),
                    'import',
                    $txnId,
                    'IMP-P' . $productId,
                    $value,
                    date('Y-m-d'),
                    'Opening stock from product import'
                );
            }
        } else {
            $inv->issueStock($ctx);
        }
    }

    /** Invoices before payments on the same date so allocations succeed. */
    private static function sortLedgerRows(string $type, array $rows): array
    {
        usort($rows, function ($a, $b) use ($type) {
            $da = HistoricalImportService::date($a['date'] ?? '') ?: '9999-12-31';
            $db = HistoricalImportService::date($b['date'] ?? '') ?: '9999-12-31';
            if ($da !== $db) {
                return strcmp($da, $db);
            }
            return self::ledgerKindPriority($type, $a) <=> self::ledgerKindPriority($type, $b);
        });
        return $rows;
    }

    private static function ledgerKindPriority(string $type, array $raw): int
    {
        $debit = HistoricalImportService::money($raw['debit'] ?? 0);
        $credit = HistoricalImportService::money($raw['credit'] ?? 0);
        $typeRaw = strtolower(preg_replace('/[^a-z]/', '', (string) ($raw['type'] ?? '')) ?? '');
        $isAr = str_starts_with($type, 'ar');
        if (str_contains($typeRaw, 'open')) {
            return 0;
        }
        if (str_contains($typeRaw, 'inv')) {
            return 1;
        }
        if (str_contains($typeRaw, 'pay')) {
            return 3;
        }
        if (str_contains($typeRaw, 'che') || str_contains($typeRaw, 'chk')) {
            return ($credit > 0.0001 && $debit <= 0.0001) ? 3 : 1;
        }
        if ($isAr) {
            if ($debit > 0.0001 && $credit <= 0.0001) {
                return 1;
            }
            if ($credit > 0.0001 && $debit <= 0.0001) {
                return 3;
            }
        } else {
            if ($credit > 0.0001 && $debit <= 0.0001) {
                return 3;
            }
            if ($debit > 0.0001 && $credit <= 0.0001) {
                return 1;
            }
        }
        return 2;
    }

    private static function number($value): float
    {
        if ($value === null || $value === '') {
            return 0.0;
        }
        $n = preg_replace('/[^\d.\-]/', '', str_replace(',', '', (string) $value));
        if (!is_numeric($n)) {
            return 0.0;
        }
        return (float) Money::round((float) $n);
    }
}
