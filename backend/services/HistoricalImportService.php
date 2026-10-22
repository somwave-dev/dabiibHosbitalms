<?php

class HistoricalImportService
{
    public static function row(string $type, array $row, ?int $partyId = null): void
    {
        if ($type === 'ar_opening') {
            self::opening('customer', $row, $partyId);
            return;
        }
        if ($type === 'ap_opening') {
            self::opening('supplier', $row, $partyId);
            return;
        }
        if ($type === 'ar_ledger') {
            self::ledger('customer', $row, $partyId);
            return;
        }
        if ($type === 'ap_ledger') {
            self::ledger('supplier', $row, $partyId);
            return;
        }
        throw new AppException('Unknown import type', 404);
    }

    private static function opening(string $party, array $row, ?int $partyId = null): void
    {
        $name = self::cleanName((string) ($row['name'] ?? ''));
        $amount = self::money($row['amount'] ?? 0);
        if ($partyId) {
            $id = $partyId;
            if ($name === '') {
                $name = self::partyLabel($party, $id);
            }
        } else {
            if ($name === '') {
                throw new AppException('Name is required');
            }
            $id = self::ensureParty($party, $name, [
                'phone' => (string) ($row['phone'] ?? ''),
                'city' => (string) ($row['city'] ?? ''),
                'address' => (string) ($row['notes'] ?? ''),
            ]);
        }
        if ($amount <= 0) {
            return;
        }
        $date = self::date($row['date'] ?? '') ?: date('Y-m-d');
        if ($party === 'customer') {
            self::salesInvoice($id, $amount, $date, 'OPEN', $name, true);
        } else {
            self::purchaseInvoice($id, $amount, $date, 'OPEN', $name, true);
        }
    }

    private static function ledger(string $party, array $row, ?int $partyId = null): void
    {
        $memo = self::cleanName((string) ($row['memo'] ?? ''));
        $name = self::cleanName((string) ($row['supplier'] ?? $row['customer'] ?? $row['name'] ?? $memo));
        $typeRaw = (string) ($row['type'] ?? '');
        $kind = self::kind($typeRaw);
        $memoIsOpening = strtolower($memo) === 'opening balance'
            || strtolower($name) === 'opening balance';
        $debit = self::money($row['debit'] ?? 0);
        $credit = self::money($row['credit'] ?? 0);
        $amount = $debit > 0.0001 ? $debit : $credit;
        $date = self::date($row['date'] ?? '') ?: date('Y-m-d');
        $ref = trim((string) ($row['ref'] ?? $row['num'] ?? ''));

        if ($amount <= 0) {
            return;
        }

        // Local AP/AR books: Check + Debit = charge, Check + Credit = payment.
        if ($party === 'supplier') {
            $kind = self::apKind($typeRaw, $debit, $credit, $memoIsOpening);
        } elseif ($party === 'customer') {
            $kind = self::arKind($typeRaw, $debit, $credit, $memoIsOpening);
        } elseif ($kind === 'skip' && $memoIsOpening) {
            $kind = 'opening';
        }

        if ($kind === 'skip') {
            return;
        }

        if ($partyId) {
            $id = $partyId;
            if ($name === '' || $memoIsOpening) {
                $name = self::partyLabel($party, $id);
            }
        } else {
            if ($memoIsOpening) {
                // Need a real supplier/customer name — use supplier column if present
                $name = self::cleanName((string) ($row['supplier'] ?? $row['customer'] ?? ''));
            }
            if ($name === '' || strtolower($name) === 'opening balance') {
                return;
            }
            $id = self::ensureParty($party, $name, []);
        }

        $isInvoice = $kind === 'invoice' || $kind === 'opening';
        $isPayment = $kind === 'payment';
        $method = 'bank';

        if ($party === 'customer') {
            if ($isInvoice) {
                self::salesInvoice($id, $amount, $date, $ref, $name, $kind === 'opening' || $memoIsOpening);
                return;
            }
            if ($isPayment) {
                self::receivePayment($id, $amount, $date, $ref, $name, $method);
            }
            return;
        }

        if ($isInvoice) {
            self::purchaseInvoice($id, $amount, $date, $ref, $name, $kind === 'opening' || $memoIsOpening);
            return;
        }
        if ($isPayment) {
            self::paySupplier($id, $amount, $date, $ref, $name, $method);
        }
    }

    /** Resolve AR row kind from Type + Debit/Credit (local Excel convention). */
    private static function arKind(string $type, float $debit, float $credit, bool $openingMemo): string
    {
        $t = strtolower(trim(preg_replace('/[^a-z]/', '', $type) ?? ''));
        if ($openingMemo || str_contains($t, 'open')) {
            return 'opening';
        }
        if (str_contains($t, 'pay')) {
            return 'payment';
        }
        if (str_contains($t, 'inv')) {
            return 'invoice';
        }
        if (str_contains($t, 'che') || str_contains($t, 'chk')) {
            return $credit > 0.0001 ? 'payment' : 'invoice';
        }
        if ($debit > 0.0001 && $credit <= 0.0001) {
            return 'invoice';
        }
        if ($credit > 0.0001 && $debit <= 0.0001) {
            return 'payment';
        }
        return 'skip';
    }

    /** Resolve AP row row kind from Type + Debit/Credit (local Excel convention). */
    private static function apKind(string $type, float $debit, float $credit, bool $openingMemo): string
    {
        $t = strtolower(trim(preg_replace('/[^a-z]/', '', $type) ?? ''));
        if ($openingMemo || str_contains($t, 'open')) {
            return 'opening';
        }
        if (str_contains($t, 'pay')) {
            return 'payment';
        }
        if (str_contains($t, 'inv')) {
            return 'invoice';
        }
        // Check / Cheque: debit = charge (bill), credit = payment
        if (str_contains($t, 'che') || str_contains($t, 'chk')) {
            return $credit > 0.0001 ? 'payment' : 'invoice';
        }
        if ($credit > 0.0001) {
            return 'payment';
        }
        if ($debit > 0.0001) {
            return 'invoice';
        }
        return 'skip';
    }

    private static function partyLabel(string $party, int $id): string
    {
        $table = $party === 'customer' ? 'customers' : 'suppliers';
        $row = DB::fetch('SELECT name FROM `' . $table . '` WHERE id = ?', [$id]);
        return $row ? (string) $row['name'] : ('#' . $id);
    }

    private static function salesInvoice(int $customerId, float $amount, string $date, string $ref, string $name, bool $opening): void
    {
        $stamp = self::stamp('AR', $customerId, $date, $ref, $amount, $name);
        if (self::invoiceExists('sales_invoices', $stamp)) {
            return;
        }
        $svc = self::serviceItem($amount);
        $inv = (new SalesService())->createInvoice([
            'branch_id' => Context::branchId(),
            'location_id' => Context::locationId() ?: null,
            'customer_id' => $customerId,
            'date' => $date,
            'invoice_type' => 'standard',
            'notes' => $stamp, // system dedupe key only — not user-facing
            '_internal' => true,
            'doc_reference' => self::importDocRef($stamp),
            'items' => [$svc],
        ]);
        (new SalesService())->postInvoice((int) $inv['id'], false, $opening);
    }

    private static function purchaseInvoice(int $supplierId, float $amount, string $date, string $ref, string $name, bool $opening): void
    {
        $stamp = self::stamp('AP', $supplierId, $date, $ref, $amount, $name);
        if (self::invoiceExists('purchase_invoices', $stamp)) {
            return;
        }
        $svc = self::serviceItem($amount);
        $svc['unit_cost'] = $amount;
        unset($svc['unit_price']);
        $inv = (new PurchaseService())->createInvoice([
            'branch_id' => Context::branchId(),
            'supplier_id' => $supplierId,
            'date' => $date,
            'supplier_invoice_no' => $ref !== '' ? $ref : null,
            'notes' => $stamp,
            '_internal' => true,
            'doc_reference' => self::importDocRef($stamp),
            'items' => [$svc],
        ]);
        (new PurchaseService())->postInvoice((int) $inv['id'], $opening);
    }

    private static function receivePayment(int $customerId, float $amount, string $date, string $ref, string $name, string $method): void
    {
        $stamp = self::stamp('PAY-AR', $customerId, $date, $ref, $amount, $name);
        if (self::paymentExists($stamp)) {
            return;
        }
        $alloc = self::allocate('sales_invoices', 'customer_id', $customerId, $amount);
        if (!$alloc) {
            throw new AppException(
                'Payment ' . ($ref !== '' ? $ref . ' ' : '') . Money::round($amount)
                . ' has no open invoice to apply to. Import invoice rows first (sorted by date).'
            );
        }
        (new PaymentService())->createAndPost([
            'branch_id' => Context::branchId(),
            'party_type' => 'customer',
            'customer_id' => $customerId,
            'payment_method_id' => self::methodId($method),
            'amount' => $amount,
            'payment_date' => $date,
            'allocations' => $alloc,
            'notes' => $stamp,
            'historical' => true,
            '_internal' => true,
            'doc_reference' => self::importDocRef($stamp),
        ]);
    }

    private static function paySupplier(int $supplierId, float $amount, string $date, string $ref, string $name, string $method): void
    {
        $stamp = self::stamp('PAY-AP', $supplierId, $date, $ref, $amount, $name);
        if (self::paymentExists($stamp)) {
            return;
        }
        $alloc = self::allocate('purchase_invoices', 'supplier_id', $supplierId, $amount);
        if (!$alloc) {
            throw new AppException(
                'Payment ' . ($ref !== '' ? $ref . ' ' : '') . Money::round($amount)
                . ' has no open bill to apply to. Import invoice rows first (sorted by date).'
            );
        }
        (new PaymentService())->createAndPost([
            'branch_id' => Context::branchId(),
            'party_type' => 'supplier',
            'supplier_id' => $supplierId,
            'payment_method_id' => self::methodId($method),
            'amount' => $amount,
            'payment_date' => $date,
            'allocations' => $alloc,
            'notes' => $stamp,
            'historical' => true,
            '_internal' => true,
            'doc_reference' => self::importDocRef($stamp),
        ]);
    }

    private static function allocate(string $table, string $fk, int $partyId, float $amount): array
    {
        $rows = DB::fetchAll(
            'SELECT id, total_amount, paid_amount FROM `' . $table . '`
             WHERE ' . $fk . ' = ? AND company_id = ? AND status IN ("posted","partial")
               AND total_amount > paid_amount
             ORDER BY invoice_date ASC, id ASC',
            [$partyId, Context::companyId()]
        );
        $left = $amount;
        $out = [];
        foreach ($rows as $row) {
            if ($left <= 0.0001) {
                break;
            }
            $due = (float) $row['total_amount'] - (float) $row['paid_amount'];
            $take = min($due, $left);
            if ($take <= 0) {
                continue;
            }
            $out[] = ['invoice_id' => (int) $row['id'], 'amount' => Money::round($take)];
            $left = Money::round($left - $take);
        }
        return $out;
    }

    public static function ensureParty(string $party, string $name, array $extra = []): int
    {
        $table = $party === 'customer' ? 'customers' : 'suppliers';
        $cid = Context::companyId();
        $phone = trim((string) ($extra['phone'] ?? ''));
        $email = trim((string) ($extra['email'] ?? ''));
        $phoneHit = UniqueCheck::lookup('phone', $phone);
        $emailHit = UniqueCheck::lookup('email', $email);

        if ($phoneHit && $phoneHit['table'] === $table) {
            self::touchParty($table, (int) $phoneHit['id'], $extra, (int) $phoneHit['id']);
            return (int) $phoneHit['id'];
        }
        if ($emailHit && $emailHit['table'] === $table) {
            self::touchParty($table, (int) $emailHit['id'], $extra, (int) $emailHit['id']);
            return (int) $emailHit['id'];
        }

        $needle = strtolower($name);
        $found = DB::fetch(
            'SELECT id FROM `' . $table . '` WHERE company_id = ? AND archived_at IS NULL AND LOWER(TRIM(name)) = ? LIMIT 1',
            [$cid, $needle]
        );
        // Soft match: registered name contains memo, or memo contains registered name (min 3 chars)
        if (!$found && strlen($needle) >= 3) {
            $found = DB::fetch(
                'SELECT id FROM `' . $table . '`
                 WHERE company_id = ? AND archived_at IS NULL
                   AND (
                     LOWER(TRIM(name)) LIKE ?
                     OR ? LIKE CONCAT(\'%\', LOWER(TRIM(name)), \'%\')
                   )
                 ORDER BY LENGTH(name) ASC
                 LIMIT 1',
                [$cid, '%' . $needle . '%', $needle]
            );
        }
        if ($found) {
            self::touchParty($table, (int) $found['id'], $extra, (int) $found['id']);
            return (int) $found['id'];
        }

        $partyTables = ['customers', 'suppliers'];
        $phoneTaken = $phoneHit && !in_array($phoneHit['table'], $partyTables, true);
        $emailTaken = $emailHit && !in_array($emailHit['table'], $partyTables, true);
        $row = (new CrudRepository($table, ['code', 'name', 'email', 'phone', 'address', 'city', 'credit_limit', 'status'], [], 'archived_at'))->create([
            'name' => $name,
            'phone' => ($phone !== '' && !$phoneTaken) ? $phone : null,
            'email' => ($email !== '' && !$emailTaken) ? $email : null,
            'city' => trim((string) ($extra['city'] ?? '')) ?: null,
            'address' => trim((string) ($extra['address'] ?? '')) ?: null,
            'credit_limit' => $extra['credit_limit'] ?? 0,
            'status' => 'active',
        ]);
        return (int) $row['id'];
    }

    private static function touchParty(string $table, int $id, array $extra, int $selfId): void
    {
        $existing = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ?', [$id]);
        if (!$existing) {
            return;
        }
        $patch = [];
        foreach (['city', 'address'] as $col) {
            $val = trim((string) ($extra[$col] ?? ''));
            if ($val !== '' && trim((string) ($existing[$col] ?? '')) === '') {
                $patch[$col] = $val;
            }
        }
        $email = trim((string) ($extra['email'] ?? ''));
        if ($email !== '' && trim((string) ($existing['email'] ?? '')) === '') {
            $hit = UniqueCheck::lookup('email', $email);
            if (!$hit || ((int) $hit['id'] === $selfId && $hit['table'] === $table)) {
                $patch['email'] = $email;
            }
        }
        $phone = trim((string) ($extra['phone'] ?? ''));
        if ($phone !== '' && trim((string) ($existing['phone'] ?? '')) === '') {
            $hit = UniqueCheck::lookup('phone', $phone);
            if (!$hit || ((int) $hit['id'] === $selfId && $hit['table'] === $table)) {
                $patch['phone'] = $phone;
            }
        }
        if ($patch) {
            DB::update($table, $patch, 'id = ?', [$id]);
        }
    }

    private static function serviceItem(float $amount): array
    {
        $product = self::balanceProduct();
        return [
            'product_id' => (int) $product['id'],
            'unit_id' => (int) $product['unit_id'],
            'quantity' => 1,
            'unit_price' => $amount,
            'tax_rate' => 0,
            'discount_amount' => 0,
        ];
    }

    private static function balanceProduct(): array
    {
        $cid = Context::companyId();
        $row = DB::fetch(
            'SELECT * FROM products WHERE company_id = ? AND sku = ? AND archived_at IS NULL LIMIT 1',
            [$cid, 'HIST-BAL']
        );
        if ($row) {
            return $row;
        }
        $unitId = ImportService::ensureUnit('Piece');
        return (new ProductService())->save(null, [
            'sku' => 'HIST-BAL',
            'name' => 'Opening / historical balance',
            'product_type' => 'service',
            'unit_id' => $unitId,
            'cost_price' => 0,
            'sale_price' => 0,
            'status' => 'active',
        ]);
    }

    private static function methodId(string $prefer): int
    {
        $cid = Context::companyId();
        $want = $prefer === 'bank' ? ['bank', 'cash'] : ['cash', 'bank'];
        foreach ($want as $type) {
            $row = DB::fetch(
                'SELECT id FROM payment_methods WHERE company_id = ? AND method_type = ? AND is_active = 1 ORDER BY id LIMIT 1',
                [$cid, $type]
            );
            if ($row) {
                return (int) $row['id'];
            }
        }
        $any = DB::fetch('SELECT id FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [$cid]);
        if ($any) {
            return (int) $any['id'];
        }
        return DB::insert('payment_methods', [
            'company_id' => $cid,
            'name' => 'Cash',
            'code' => 'CASH',
            'method_type' => 'cash',
            'is_active' => 1,
        ]);
    }

    private static function invoiceExists(string $table, string $stamp): bool
    {
        $cid = Context::companyId();
        if (DB::fetch(
            'SELECT id FROM `' . $table . '` WHERE company_id = ? AND notes LIKE ? LIMIT 1',
            [$cid, $stamp . '%']
        )) {
            return true;
        }
        $ref = self::importDocRef($stamp);
        return (bool) DB::fetch(
            'SELECT id FROM `' . $table . '` WHERE company_id = ? AND doc_reference = ? LIMIT 1',
            [$cid, $ref]
        );
    }

    private static function paymentExists(string $stamp): bool
    {
        $cid = Context::companyId();
        if (DB::fetch(
            'SELECT id FROM payments WHERE company_id = ? AND notes LIKE ? LIMIT 1',
            [$cid, $stamp . '%']
        )) {
            return true;
        }
        $ref = self::importDocRef($stamp);
        return (bool) DB::fetch(
            'SELECT id FROM payments WHERE company_id = ? AND doc_reference = ? LIMIT 1',
            [$cid, $ref]
        );
    }

    private static function importDocRef(string $stamp): string
    {
        return 'IMP-' . substr(hash('sha256', $stamp), 0, 24);
    }

    private static function stamp(string $kind, int $partyId, string $date, string $ref, float $amount, string $name = ''): string
    {
        $tail = $name !== '' ? '|' . substr(sha1(strtolower(trim($name))), 0, 10) : '';
        return 'IMPORT|' . $kind . '|' . $partyId . '|' . $date . '|' . $ref . '|' . Money::round($amount) . $tail;
    }

    private static function kind(string $type): string
    {
        $t = strtolower(trim($type));
        $t = preg_replace('/[^a-z]/', '', $t);
        if ($t === '' || in_array($t, ['balance', 'total'], true)) {
            return 'skip';
        }
        if (str_contains($t, 'open')) {
            return 'opening';
        }
        if (str_contains($t, 'inv')) {
            return 'invoice';
        }
        if (str_contains($t, 'pay') || str_contains($t, 'che') || str_contains($t, 'chk')) {
            return 'payment';
        }
        return 'skip';
    }

    private static function cleanName(string $name): string
    {
        $name = trim(preg_replace('/\s+/', ' ', $name));
        return $name;
    }

    public static function money($value): float
    {
        if ($value === null || $value === '') {
            return 0.0;
        }
        $raw = trim((string) $value);
        $neg = str_contains($raw, '(') || str_starts_with($raw, '-');
        $n = preg_replace('/[^\d.]/', '', str_replace(',', '', $raw));
        $n = is_numeric($n) ? (float) $n : 0.0;
        return $neg ? -abs($n) : $n;
    }

    public static function date($value): string
    {
        if ($value instanceof DateTimeInterface) {
            return $value->format('Y-m-d');
        }
        $v = trim((string) $value);
        if ($v === '') {
            return '';
        }
        if (is_numeric($v) && (float) $v > 20000 && (float) $v < 80000) {
            $unix = (int) round(((float) $v - 25569) * 86400);
            return gmdate('Y-m-d', $unix);
        }
        if (preg_match('/^(\d{4})-(\d{1,2})-(\d{1,2})/', $v, $m)) {
            return sprintf('%04d-%02d-%02d', $m[1], $m[2], $m[3]);
        }
        if (preg_match('/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/', $v, $m)) {
            $year = (int) $m[3];
            if ($year < 100) {
                $year += 2000;
            }
            $left = (int) $m[1];
            $right = (int) $m[2];
            if ($left > 12 && $right <= 12) {
                return sprintf('%04d-%02d-%02d', $year, $right, $left);
            }
            return sprintf('%04d-%02d-%02d', $year, $left, $right);
        }
        $ts = strtotime($v);
        return $ts ? date('Y-m-d', $ts) : '';
    }
}
