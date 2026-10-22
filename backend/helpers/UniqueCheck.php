<?php

class UniqueCheck
{
    public static function ensureUserPhone(): void
    {
        $col = DB::fetch("SHOW COLUMNS FROM users LIKE 'phone'");
        if (!$col) {
            DB::execute('ALTER TABLE users ADD COLUMN phone VARCHAR(40) NULL AFTER email');
        }
        $email = DB::fetch("SHOW COLUMNS FROM users LIKE 'email'");
        if ($email && strtoupper((string) ($email['Null'] ?? '')) !== 'YES') {
            DB::execute('ALTER TABLE users MODIFY email VARCHAR(160) NULL');
        }
    }

    public static function email(?string $email, array $ignore = []): void
    {
        $email = strtolower(trim((string) $email));
        if ($email === '') {
            return;
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new AppException('Enter a valid email address', 422);
        }
        $hit = self::find('email', $email, $ignore, false);
        if ($hit) {
            throw new AppException('This email is already used by a ' . $hit['label'] . ' in the system', 422);
        }
    }

    public static function phone(?string $phone, array $ignore = []): void
    {
        $norm = self::normalizePhone($phone);
        if (strlen($norm) < 6) {
            return;
        }
        $hit = self::find('phone', $norm, $ignore, true);
        if ($hit) {
            throw new AppException('This phone number is already used by a ' . $hit['label'] . ' in the system', 422);
        }
    }

    public static function username(?string $username, ?int $ignoreUserId = null): void
    {
        $username = strtolower(trim((string) $username));
        if ($username === '') {
            return;
        }
        $sql = 'SELECT id FROM users WHERE LOWER(username) = ? AND archived_at IS NULL';
        $params = [$username];
        if ($ignoreUserId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreUserId;
        }
        if (DB::fetch($sql, $params)) {
            throw new AppException('This username is already taken', 422);
        }
    }

    public static function contact(?string $email, ?string $phone, array $ignore = []): void
    {
        self::email($email, $ignore);
        self::phone($phone, $ignore);
    }

    /** Staff register: unique email/phone across people tables + no duplicate name in employees. */
    public static function employeePerson(string $first, string $last, ?string $email, ?string $phone, array $ignore = []): void
    {
        self::contact($email, $phone, $ignore);
        self::employeeName($first, $last, $ignore);
    }

    public static function employeeName(string $first, string $last, array $ignore = []): void
    {
        $first = mb_strtolower(trim($first));
        $last = mb_strtolower(trim($last));
        if ($first === '' && $last === '') {
            return;
        }
        if ($first === '') {
            $first = $last;
            $last = '';
        }
        $cid = Context::companyId();
        $ignoreId = (int) ($ignore['employees'] ?? 0);
        $dup = DB::fetch(
            'SELECT id, employee_no, first_name, last_name FROM employees
             WHERE company_id = ? AND archived_at IS NULL
               AND LOWER(TRIM(first_name)) = ? AND LOWER(TRIM(COALESCE(last_name, \'\'))) = ?
               AND id <> ? LIMIT 1',
            [$cid, $first, $last, $ignoreId]
        );
        if ($dup) {
            $label = trim(($dup['first_name'] ?? '') . ' ' . ($dup['last_name'] ?? ''));
            $ref = trim((string) ($dup['employee_no'] ?? ''));
            throw new AppException(
                'An employee named "' . ($label !== '' ? $label : 'this person') . '"'
                . ($ref !== '' ? ' (' . $ref . ')' : '')
                . ' already exists. Open that record instead of creating a duplicate.',
                422
            );
        }
    }

    public static function lookup(string $col, ?string $value, array $ignore = []): ?array
    {
        if ($col === 'email') {
            $email = strtolower(trim((string) $value));
            if ($email === '') {
                return null;
            }
            return self::find('email', $email, $ignore, false);
        }
        if ($col === 'phone') {
            $norm = self::normalizePhone($value);
            if (strlen($norm) < 6) {
                return null;
            }
            return self::find('phone', $norm, $ignore, true);
        }
        return null;
    }

    public static function normalizePhone(?string $phone): string
    {
        return preg_replace('/\D+/', '', (string) $phone) ?: '';
    }

    public static function uniqueUsername(string $base, ?int $ignoreUserId = null): string
    {
        $base = strtolower(preg_replace('/[^a-z0-9._-]+/i', '', $base) ?: 'user');
        $candidate = $base;
        $n = 1;
        while (true) {
            $sql = 'SELECT id FROM users WHERE LOWER(username) = ? AND archived_at IS NULL';
            $params = [$candidate];
            if ($ignoreUserId) {
                $sql .= ' AND id <> ?';
                $params[] = $ignoreUserId;
            }
            if (!DB::fetch($sql, $params)) {
                return $candidate;
            }
            $n++;
            $candidate = $base . $n;
        }
    }

    private static function find(string $col, string $value, array $ignore, bool $asPhone): ?array
    {
        $cid = Context::companyId();
        $sources = [
            ['users', 'user', 'archived_at'],
            ['employees', 'employee', 'archived_at'],
            ['doctors', 'doctor', 'archived_at'],
            ['customers', 'customer', 'archived_at'],
            ['suppliers', 'supplier', 'archived_at'],
        ];
        foreach ($sources as [$table, $label, $archive]) {
            if ($col === 'phone' && $table === 'users') {
                self::ensureUserPhone();
            }
            $skip = $ignore['_skip'] ?? [];
            if (array_key_exists('customers', $ignore) && !array_key_exists('suppliers', $ignore)) {
                $skip[] = 'suppliers';
            }
            if (array_key_exists('suppliers', $ignore) && !array_key_exists('customers', $ignore)) {
                $skip[] = 'customers';
            }
            if (in_array($table, $skip, true)) {
                continue;
            }
            $ignoreId = (int) ($ignore[$table] ?? 0);
            $expr = 'CONVERT(IFNULL(`' . $col . '`, \'\') USING utf8mb4)';
            $sql = 'SELECT id FROM `' . $table . '` WHERE company_id = ? AND `' . $col . '` IS NOT NULL AND `' . $col . '` <> \'\'';
            $params = [$cid];
            if ($asPhone) {
                $sql .= ' AND REPLACE(REPLACE(REPLACE(REPLACE(' . $expr . ', \' \', \'\'), \'-\', \'\'), \'+\', \'\'), \'.\', \'\') = ?';
            } else {
                $sql .= ' AND LOWER(' . $expr . ') = ?';
            }
            $params[] = $value;
            if ($archive) {
                $sql .= ' AND `' . $archive . '` IS NULL';
            }
            if ($ignoreId > 0) {
                $sql .= ' AND id <> ?';
                $params[] = $ignoreId;
            }
            $row = DB::fetch($sql, $params);
            if ($row) {
                return ['table' => $table, 'label' => $label, 'id' => (int) $row['id']];
            }
        }
        return null;
    }

    public static function ensureCustomersFromSuppliers(): void
    {
        $cid = Context::companyId();
        if ($cid <= 0) {
            return;
        }
        self::ensureSupplierCustomerLink();
        $rows = DB::fetchAll(
            'SELECT s.id, s.name, s.email, s.phone, s.address, s.city, s.status
             FROM suppliers s
             LEFT JOIN customers c ON c.company_id = s.company_id AND c.supplier_id = s.id AND c.archived_at IS NULL
             WHERE s.company_id = ? AND s.archived_at IS NULL AND c.id IS NULL',
            [$cid]
        );
        foreach ($rows as $row) {
            self::ensureCustomerFromSupplier($row);
        }
    }

    public static function ensureCustomerFromSupplier(array $supplier): int
    {
        self::ensureSupplierCustomerLink();
        $cid = Context::companyId();
        $sid = (int) ($supplier['id'] ?? 0);
        $name = trim((string) ($supplier['name'] ?? ''));
        $phone = trim((string) ($supplier['phone'] ?? ''));
        $email = trim((string) ($supplier['email'] ?? ''));
        $norm = self::normalizePhone($phone);

        $existing = null;
        if ($sid > 0) {
            $existing = DB::fetch(
                'SELECT id FROM customers WHERE company_id = ? AND supplier_id = ? AND archived_at IS NULL LIMIT 1',
                [$cid, $sid]
            );
        }
        if (!$existing && strlen($norm) >= 6) {
            $existing = DB::fetch(
                'SELECT id FROM customers WHERE company_id = ? AND archived_at IS NULL
                 AND REPLACE(REPLACE(REPLACE(REPLACE(CONVERT(IFNULL(phone, \'\') USING utf8mb4), \' \', \'\'), \'-\', \'\'), \'+\', \'\'), \'.\', \'\') = ?
                 LIMIT 1',
                [$cid, $norm]
            );
        }

        $payload = [
            'name' => $name !== '' ? $name : 'Supplier',
            'phone' => $phone !== '' ? $phone : null,
            'email' => $email !== '' ? $email : null,
            'address' => $supplier['address'] ?? null,
            'city' => $supplier['city'] ?? null,
            'status' => ($supplier['status'] ?? 'active') ?: 'active',
            'supplier_id' => $sid > 0 ? $sid : null,
        ];
        if ($existing) {
            DB::update('customers', $payload, 'id = ? AND company_id = ?', [(int) $existing['id'], $cid]);
            return (int) $existing['id'];
        }

        $payload['company_id'] = $cid;
        $payload['code'] = DocumentNumber::next($cid ?: 1, 'CUST', 'C-');
        $payload['credit_limit'] = 0;
        $payload['opening_balance'] = 0;
        return (int) DB::insert('customers', $payload);
    }

    private static function ensureSupplierCustomerLink(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $col = DB::fetch("SHOW COLUMNS FROM customers LIKE 'supplier_id'");
        if (!$col) {
            DB::execute('ALTER TABLE customers ADD COLUMN supplier_id INT NULL AFTER phone');
        }
        $done = true;
    }
}
