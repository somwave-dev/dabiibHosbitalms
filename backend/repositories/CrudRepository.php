<?php

class CrudRepository
{
    public string $table;
    public array $searchable = [];
    public array $fillable = [];
    public bool $companyScoped = true;
    public ?string $archiveCol = null;

    private static array $branchTables = [
        'locations', 'employees', 'journal_entries', 'payments', 'expenses',
        'quotations', 'sales_orders', 'deliveries', 'sales_invoices', 'sales_returns',
        'purchase_requests', 'purchase_orders', 'goods_receipts', 'purchase_invoices', 'purchase_returns',
        'stock_adjustments', 'stock_counts',
    ];

    private static array $locationTables = [
        'sales_orders', 'deliveries', 'sales_invoices', 'sales_returns',
        'purchase_orders', 'goods_receipts', 'purchase_returns', 'stock_adjustments', 'stock_counts',
    ];

    private static array $statusTables = ['customers', 'suppliers', 'products', 'employees'];

    public function __construct(string $table, array $fillable, array $searchable = [], ?string $archiveCol = null)
    {
        $this->table = $table;
        $this->fillable = $fillable;
        $this->searchable = $searchable;
        $this->archiveCol = $archiveCol;
    }

    public function list(array $q): array
    {
        if ($this->table === 'employees') {
            // The staff register reads its specialization list and the login
            // behind every row; both are created on first use.
            SpecializationService::ensureSchema();
        }
        $where = [];
        $params = [];
        if ($this->companyScoped) {
            $where[] = 'company_id = ?';
            $params[] = Context::companyId();
        }
        if ($this->archiveCol) {
            $where[] = $this->archiveCol . ' IS NULL';
        }
        if (empty($q['search']) && !empty($q['q'])) {
            $q['search'] = $q['q'];
        }
        if (!empty($q['search']) && $this->searchable) {
            $parts = [];
            foreach ($this->searchable as $col) {
                $parts[] = $col . ' LIKE ?';
                $params[] = '%' . $q['search'] . '%';
            }
            $needle = trim((string) $q['search']);
            if (in_array($this->table, ['customers', 'suppliers'], true) && preg_match('/^\d+$/', $needle)) {
                $parts[] = 'id = ?';
                $params[] = (int) $needle;
            }
            // Staff are also searched by the specialization they practise.
            if ($this->table === 'employees') {
                $parts[] = 'specialization_id IN (SELECT id FROM specializations WHERE name LIKE ?)';
                $params[] = '%' . $q['search'] . '%';
            }
            $where[] = '(' . implode(' OR ', $parts) . ')';
        }
        if ($this->table === 'employees' && !empty($q['dup_probe'])) {
            $bits = explode('|', (string) ($q['name_key'] ?? '|'), 2);
            $fn = mb_strtolower(trim($bits[0] ?? ''));
            $ln = mb_strtolower(trim($bits[1] ?? ''));
            if ($fn === '' && $ln !== '') {
                $fn = $ln;
                $ln = '';
            }
            $or = [];
            if ($fn !== '' || $ln !== '') {
                $or[] = '(LOWER(TRIM(first_name)) = ? AND LOWER(TRIM(COALESCE(last_name, \'\'))) = ?)';
                array_push($params, $fn, $ln);
            }
            $em = mb_strtolower(trim((string) ($q['email_eq'] ?? '')));
            if ($em !== '') {
                $or[] = 'LOWER(TRIM(email)) = ?';
                $params[] = $em;
            }
            $norm = UniqueCheck::normalizePhone((string) ($q['phone_eq'] ?? ''));
            if (strlen($norm) >= 6) {
                $expr = 'REPLACE(REPLACE(REPLACE(REPLACE(CONVERT(IFNULL(phone, \'\') USING utf8mb4), \' \', \'\'), \'-\', \'\'), \'+\', \'\'), \'.\', \'\')';
                $or[] = $expr . ' = ?';
                $params[] = $norm;
            }
            if ($or) {
                $where[] = '(' . implode(' OR ', $or) . ')';
            }
        }
        if ($this->table === 'categories') {
            $this->ensureCategoryDescription();
        }
        if (!empty($q['lookup']) && !array_key_exists('is_active', $q) && !array_key_exists('status', $q)) {
            if (in_array($this->table, self::$statusTables, true)) {
                $q['status'] = 'active';
            } else {
                $q['is_active'] = 1;
            }
        }
        if (array_key_exists('is_active', $q) && $q['is_active'] !== '' && $q['is_active'] !== null) {
            $where[] = 'is_active = ?';
            $params[] = (int) $q['is_active'];
        }
        if (!empty($q['status']) && $this->table !== 'categories') {
            $where[] = 'status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['branch_id'])) {
            AuthorizationService::assertBranch((int) $q['branch_id']);
            $where[] = 'branch_id = ?';
            $params[] = (int) $q['branch_id'];
        } elseif (in_array($this->table, self::$branchTables, true) && !$this->skipBranchScope($q)) {
            Context::apply($where, $params, 'branch_id', in_array($this->table, self::$locationTables, true) ? 'location_id' : null);
        }
        $sqlWhere = $where ? implode(' AND ', $where) : '1=1';
        $page = max(1, (int) ($q['page'] ?? 1));
        $maxPer = !empty($q['lookup']) ? 500 : 250;
        $defaultPer = !empty($q['lookup']) ? 500 : 25;
        $per = min($maxPer, max(10, (int) ($q['per_page'] ?? $defaultPer)));
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM `' . $this->table . '` WHERE ' . $sqlWhere, $params)['c'];
        $offset = ($page - 1) * $per;
        $order = ($this->table === 'categories' || !empty($q['lookup'])) ? 'name ASC' : 'id DESC';
        if ($this->table === 'accounts') {
            $order = 'code ASC';
        }
        if ($this->table === 'sizes' || $this->table === 'colors') {
            $order = 'sort_order ASC, name ASC';
        }
        $rows = DB::fetchAll(
            'SELECT * FROM `' . $this->table . '` WHERE ' . $sqlWhere . ' ORDER BY ' . $order . ' LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        if ($this->table === 'accounts' && $rows) {
            $pids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'parent_id')))));
            if ($pids) {
                $in = implode(',', array_fill(0, count($pids), '?'));
                $parents = DB::fetchAll('SELECT id, code, name FROM accounts WHERE id IN (' . $in . ')', $pids);
                $map = [];
                foreach ($parents as $p) {
                    $map[(int) $p['id']] = $p;
                }
                foreach ($rows as &$row) {
                    $pid = (int) ($row['parent_id'] ?? 0);
                    $row['parent_code'] = $map[$pid]['code'] ?? null;
                    $row['parent_name'] = $map[$pid]['name'] ?? null;
                }
                unset($row);
            }
        }
        if ($this->table === 'locations' && $rows) {
            $this->attachBranchNames($rows);
        }
        if ($this->table === 'employees' && $rows) {
            $this->attachEmployeeAccess($rows);
        }
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function find(int $id): array
    {
        $sql = 'SELECT * FROM `' . $this->table . '` WHERE id = ?';
        $params = [$id];
        if ($this->companyScoped) {
            $sql .= ' AND company_id = ?';
            $params[] = Context::companyId();
        }
        $row = DB::fetch($sql, $params);
        if (!$row) {
            throw new AppException('Record not found', 404);
        }
        if (!empty($row['branch_id'])) {
            AuthorizationService::assertBranch((int) $row['branch_id']);
        }
        if ($this->table === 'employees') {
            // The staff form needs the specialization and the login (roles and
            // privileges) of the person it is editing.
            SpecializationService::ensureSchema();
            $rows = [$row];
            $this->attachEmployeeAccess($rows);
            $row = $rows[0];
        }
        return $row;
    }

    /**
     * Attach what makes one member of staff different from another: the
     * specialization they practise and the login behind the row, with its roles
     * and privileges. Nothing else separates a doctor from a cashier here.
     */
    private function attachEmployeeAccess(array &$rows): void
    {
        SpecializationService::attach($rows);
        $ids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'id')))));
        $users = [];
        $roles = [];
        if ($ids) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            $users = DB::fetchAll(
                'SELECT id, username, full_name, status, employee_id FROM users
                 WHERE employee_id IN (' . $in . ') AND archived_at IS NULL',
                $ids
            );
            $userIds = array_values(array_unique(array_filter(array_map('intval', array_column($users, 'id')))));
            if ($userIds) {
                $uin = implode(',', array_fill(0, count($userIds), '?'));
                $roleRows = DB::fetchAll(
                    'SELECT ur.user_id, r.id, r.code, r.name
                     FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                     WHERE ur.user_id IN (' . $uin . ') ORDER BY r.name ASC',
                    $userIds
                );
                foreach ($roleRows as $role) {
                    $roles[(int) $role['user_id']][] = [
                        'id' => (int) $role['id'],
                        'code' => $role['code'],
                        'name' => $role['name'],
                    ];
                }
            }
        }
        $byEmployee = [];
        foreach ($users as $user) {
            $byEmployee[(int) $user['employee_id']] = $user;
        }
        // The clinical profile of the same person, when they practise clinically.
        $profiles = [];
        if ($ids) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            $rows2 = DB::fetchAll(
                'SELECT id, employee_id, doctor_no, specialization_id, license_no, consultation_fee, auto_charge_consultation, status, archived_at
                 FROM doctors WHERE employee_id IN (' . $in . ')
                 ORDER BY (archived_at IS NULL) DESC, (status = \'active\') DESC, id ASC',
                $ids
            );
            foreach ($rows2 as $profile) {
                if (!isset($profiles[(int) $profile['employee_id']])) {
                    $profiles[(int) $profile['employee_id']] = $profile;
                }
            }
        }
        foreach ($rows as &$row) {
            $user = $byEmployee[(int) $row['id']] ?? null;
            $list = $user ? ($roles[(int) $user['id']] ?? []) : [];
            $row['user_id'] = $user ? (int) $user['id'] : null;
            $row['username'] = $user['username'] ?? null;
            $row['user_status'] = $user['status'] ?? null;
            $row['roles'] = $list;
            $row['role_names'] = implode(', ', array_column($list, 'name'));
            $profile = $profiles[(int) $row['id']] ?? null;
            $row['doctor_id'] = $profile ? (int) $profile['id'] : null;
            $row['doctor_no'] = $profile['doctor_no'] ?? null;
            $row['license_no'] = $profile['license_no'] ?? null;
            $row['consultation_fee'] = $profile ? (float) $profile['consultation_fee'] : null;
            $row['salary'] = $profile ? (float) ($profile['salary'] ?? 0) : null;
            $row['auto_charge_consultation'] = $profile ? (int) ($profile['auto_charge_consultation'] ?? 1) : 1;
            // "Sees patients" is the clinical profile; the privileges behind the
            // login decide what the person may actually do with it.
            $row['is_clinician'] = ($profile && empty($profile['archived_at']) && ($profile['status'] ?? '') === 'active') ? 1 : 0;
        }
        unset($row);
        $this->attachEmployeeLookupNames($rows);
    }

    /** Names for branch / department / position (including inactive lookups). */
    private function attachEmployeeLookupNames(array &$rows): void
    {
        if (!$rows) {
            return;
        }
        $maps = [
            'department_id' => ['table' => 'departments', 'key' => 'department_name'],
            'position_id' => ['table' => 'positions', 'key' => 'position_name'],
            'branch_id' => ['table' => 'branches', 'key' => 'branch_name'],
        ];
        foreach ($maps as $col => $meta) {
            $ids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, $col)))));
            if (!$ids) {
                continue;
            }
            $in = implode(',', array_fill(0, count($ids), '?'));
            $found = DB::fetchAll('SELECT id, name FROM `' . $meta['table'] . '` WHERE id IN (' . $in . ')', $ids);
            $byId = [];
            foreach ($found as $f) {
                $byId[(int) $f['id']] = $f['name'];
            }
            foreach ($rows as &$row) {
                $id = (int) ($row[$col] ?? 0);
                if ($id) {
                    $row[$meta['key']] = $byId[$id] ?? null;
                }
            }
            unset($row);
        }
    }

    public function create(array $data): array
    {
        // The staff write reaches into the clinic schema (specializations and the
        // clinical profile of the same person). Those guards have to run BEFORE
        // the transaction: CREATE/ALTER TABLE commit implicitly, which would end
        // the transaction early and leave half a person behind whenever a later
        // step fails — the row saved, the form still open on "already on file".
        $this->ensureWriteSchema();

        return DB::transaction(function () use ($data) {
            $row = $this->only($data);
            if ($this->companyScoped) {
                $row['company_id'] = Context::companyId();
            }
            if (in_array($this->table, ['customers', 'suppliers'], true)) {
                if (empty($row['status'])) {
                    $row['status'] = 'active';
                }
                foreach (['credit_limit', 'opening_balance'] as $num) {
                    if (!isset($row[$num]) || $row[$num] === null || $row[$num] === '') {
                        $row[$num] = 0;
                    }
                }
            }
            if ($this->table === 'categories') {
                $this->ensureCategoryDescription();
                $name = strtolower(trim((string) ($row['name'] ?? '')));
                if ($name === '') {
                    throw new AppException('Category name is required', 422);
                }
                $dup = DB::fetch(
                    'SELECT id FROM categories WHERE company_id = ? AND LOWER(name) = ? LIMIT 1',
                    [$row['company_id'], $name]
                );
                if ($dup) {
                    throw new AppException('A category with that name already exists', 422);
                }
                if (!isset($row['is_active']) || $row['is_active'] === null) {
                    $row['is_active'] = 1;
                }
            }
            if ($this->table === 'employees') {
                $row['first_name'] = trim((string) ($row['first_name'] ?? ''));
                $row['last_name'] = trim((string) ($row['last_name'] ?? ''));
                if ($row['first_name'] === '' && $row['last_name'] === '') {
                    throw new AppException('Enter a first or last name', 422);
                }
                if ($row['first_name'] === '') {
                    $row['first_name'] = $row['last_name'];
                }
                if (empty($row['status'])) {
                    $row['status'] = 'active';
                }
                UniqueCheck::employeePerson(
                    $row['first_name'] ?? '',
                    $row['last_name'] ?? '',
                    $row['email'] ?? null,
                    $row['phone'] ?? null,
                    ['employees' => 0]
                );
            }
            if ($this->table === 'specializations') {
                $name = trim((string) ($row['name'] ?? ''));
                if ($name === '') {
                    throw new AppException('Enter a specialization name', 422);
                }
                $row['name'] = $name;
                $dup = DB::fetch(
                    'SELECT id FROM specializations WHERE company_id = ? AND LOWER(name) = ? LIMIT 1',
                    [$row['company_id'], strtolower($name)]
                );
                if ($dup) {
                    throw new AppException('That specialization is already in the list', 422);
                }
                if (!isset($row['is_active']) || $row['is_active'] === null) {
                    $row['is_active'] = 1;
                }
            }
            if (in_array($this->table, ['customers', 'suppliers'], true)) {
                UniqueCheck::contact($row['email'] ?? null, $row['phone'] ?? null, [$this->table => 0]);
            }
            $this->prepareAccountRow($row, null);
            $this->prepareOrgRow($row, null);
            $this->ensureCode($row);
            if (in_array($this->table, ['branches', 'locations'], true)) {
                $this->assertUniqueOrgCode($row, 0);
            }
            $id = DB::insert($this->table, $row);
            $this->syncOrgFlags($id, $row, []);
            $this->grantOrgAccess($id, $row);
            if ($this->table === 'employees') {
                // Same person, clinical side: written from the staff form.
                $this->syncClinicianProfile($id, $data);
            }
            AuditService::log('CREATE', $this->table, $id, null, $row);
            $created = $this->find($id);
            if ($this->table === 'suppliers') {
                UniqueCheck::ensureCustomerFromSupplier($created);
            }
            return $created;
        });
    }

    public function update(int $id, array $data): array
    {
        // Same rule as create(): no schema guard may run inside a write.
        $this->ensureWriteSchema();
        $existing = $this->find($id);
        $row = $this->only($data);
        if ($this->table === 'employees') {
            if (array_key_exists('first_name', $row)) {
                $row['first_name'] = trim((string) $row['first_name']);
            }
            if (array_key_exists('last_name', $row)) {
                $row['last_name'] = trim((string) ($row['last_name'] ?? ''));
            }
            $first = $row['first_name'] ?? $existing['first_name'];
            $last = $row['last_name'] ?? $existing['last_name'];
            if (trim((string) $first) === '' && trim((string) $last) === '') {
                throw new AppException('Enter a first or last name', 422);
            }
            $ignore = ['employees' => $id];
            $linked = DB::fetch('SELECT id FROM users WHERE employee_id = ? AND archived_at IS NULL', [$id]);
            if ($linked) {
                $ignore['users'] = (int) $linked['id'];
            }
            // The clinical profile of this person carries their email and phone.
            // It is this record's own doctor row, not someone else using them.
            $profileId = $this->linkedDoctorId($id);
            if ($profileId) {
                $ignore['doctors'] = $profileId;
            }
            UniqueCheck::employeePerson(
                (string) $first,
                (string) $last,
                array_key_exists('email', $row) ? $row['email'] : ($existing['email'] ?? null),
                array_key_exists('phone', $row) ? $row['phone'] : ($existing['phone'] ?? null),
                $ignore
            );
        } elseif (in_array($this->table, ['customers', 'suppliers'], true)) {
            UniqueCheck::contact(
                array_key_exists('email', $row) ? $row['email'] : ($existing['email'] ?? null),
                array_key_exists('phone', $row) ? $row['phone'] : ($existing['phone'] ?? null),
                [$this->table => $id]
            );
        }
        if ($this->table === 'specializations') {
            $name = trim((string) ($row['name'] ?? ($existing['name'] ?? '')));
            if ($name === '') {
                throw new AppException('Enter a specialization name', 422);
            }
            $row['name'] = $name;
            $dup = DB::fetch(
                'SELECT id FROM specializations WHERE company_id = ? AND LOWER(name) = ? AND id <> ? LIMIT 1',
                [Context::companyId(), strtolower($name), $id]
            );
            if ($dup) {
                throw new AppException('That specialization is already in the list', 422);
            }
        }
        $this->prepareAccountRow($row, $existing);
        $this->prepareOrgRow($row, $existing);
        if (in_array($this->table, ['branches', 'locations'], true)) {
            $this->assertOrgStatusChange($existing, $row);
            $this->assertUniqueOrgCode(array_merge($existing, $row), $id);
        }
        if ($row) {
            DB::update($this->table, $row, 'id = ?', [$id]);
        }
        $this->syncOrgFlags($id, $row, $existing);
        if ($this->table === 'employees') {
            // The form can change nothing but the clinical side ("sees patients"),
            // which lives outside this table — the profile is still synced.
            $this->syncLinkedUserProfile($id, array_merge($existing, $row));
            $this->syncClinicianProfile($id, $data);
        }
        AuditService::log('UPDATE', $this->table, $id, $existing, $row);
        $updated = $this->find($id);
        if ($this->table === 'suppliers') {
            UniqueCheck::ensureCustomerFromSupplier($updated);
        }
        return $updated;
    }

    public function delete(int $id): void
    {
        $existing = $this->find($id);
        if ($this->table === 'employees') {
            $linked = DB::fetch('SELECT id FROM users WHERE employee_id = ? AND archived_at IS NULL', [$id]);
            if ($linked) {
                throw new AppException('This employee has a login account. Remove or unlink the user first.', 422);
            }
        }
        $this->assertOrgDeletable($existing);
        if ($this->archiveCol) {
            DB::update($this->table, [$this->archiveCol => date('Y-m-d H:i:s')], 'id = ?', [$id]);
        } else {
            DB::execute('DELETE FROM `' . $this->table . '` WHERE id = ?', [$id]);
        }
        AuditService::log('DELETE', $this->table, $id, $existing, null);
    }

    private function ensureCategoryDescription(): void
    {
        $col = DB::fetch("SHOW COLUMNS FROM categories LIKE 'description'");
        if (!$col) {
            DB::execute('ALTER TABLE categories ADD COLUMN description TEXT NULL AFTER name');
        }
        if (!in_array('description', $this->fillable, true)) {
            $this->fillable[] = 'description';
        }
    }

    private function only(array $data): array
    {
        $out = [];
        foreach ($this->fillable as $col) {
            if (array_key_exists($col, $data)) {
                $out[$col] = $data[$col] === '' ? null : $data[$col];
            }
        }
        return $out;
    }

    private function syncLinkedUserProfile(int $employeeId, array $emp): void
    {
        $user = DB::fetch(
            'SELECT id FROM users WHERE employee_id = ? AND company_id = ? AND archived_at IS NULL',
            [$employeeId, Context::companyId()]
        );
        if (!$user) {
            return;
        }
        $full = trim(($emp['first_name'] ?? '') . ' ' . ($emp['last_name'] ?? ''));
        $email = strtolower(trim((string) ($emp['email'] ?? '')));
        $phone = trim((string) ($emp['phone'] ?? ''));
        DB::update('users', [
            'full_name' => $full !== '' ? $full : (string) ($emp['first_name'] ?? 'User'),
            'email' => $email !== '' ? $email : null,
            'phone' => $phone !== '' ? $phone : null,
        ], 'id = ?', [(int) $user['id']]);
    }

    /**
     * Schema the staff write itself needs, created before any transaction opens.
     * The register reads the specialization list and the clinical profile of the
     * person it edits, so both lookups have to exist for the write to be one
     * atomic step.
     */
    private function ensureWriteSchema(): void
    {
        if ($this->table !== 'employees') {
            return;
        }
        SpecializationService::ensureSchema();
        try {
            ClinicService::ensureSchema();
        } catch (Throwable $e) {
            // A clinic table this database cannot create is a clinical problem,
            // not a reason to refuse the staff row itself.
            Logger::error('Staff write: clinic schema unavailable', ['error' => $e->getMessage()]);
        }
    }

    /**
     * The clinical profile of this member of staff, if the clinic layer exists.
     * The profile copies the person's email and phone, so the duplicate check has
     * to leave this row out when the person itself is saved again.
     */
    private function linkedDoctorId(int $employeeId): int
    {
        if (!DB::fetch("SHOW TABLES LIKE 'doctors'")) {
            return 0;
        }
        $row = DB::fetch(
            'SELECT id FROM doctors WHERE employee_id = ? AND company_id = ? AND archived_at IS NULL
             ORDER BY id ASC LIMIT 1',
            [$employeeId, Context::companyId()]
        );
        return $row ? (int) $row['id'] : 0;
    }

    /** Whether this payload carries the clinical side of the staff form. */
    private function hasClinicalInput(array $data): bool
    {
        return array_key_exists('is_clinician', $data)
            || array_key_exists('license_no', $data)
            || array_key_exists('consultation_fee', $data)
            || array_key_exists('salary', $data)
            || array_key_exists('auto_charge_consultation', $data);
    }

    /**
     * One staff form, one row per person: the clinical profile is the same
     * person seen from the clinical side. The form writes it whenever the
     * specialization, licence or fee is filled in, so nobody has to be entered
     * twice — once under Employees and again under Doctors. What a person may
     * actually do is decided by the privileges behind their login.
     */
    private function syncClinicianProfile(int $employeeId, array $data): void
    {
        $hasClinical = $this->hasClinicalInput($data);
        if (!$hasClinical) {
            return;
        }
        if (!AuthorizationService::can('doctors.manage')) {
            // Without the clinical privilege these fields are not part of the
            // staff record this user may change.
            return;
        }
        // The clinic schema was created by ensureWriteSchema() before the
        // transaction opened; no DDL may run from here on.
        $cid = Context::companyId();
        $employee = DB::fetch('SELECT * FROM employees WHERE id = ? AND company_id = ?', [$employeeId, $cid]);
        if (!$employee) {
            return;
        }
        $name = trim((string) ($employee['first_name'] ?? '') . ' ' . (string) ($employee['last_name'] ?? ''));
        if ($name === '') {
            return;
        }
        $profile = DB::fetch(
            'SELECT * FROM doctors WHERE employee_id = ? AND company_id = ?
             ORDER BY (archived_at IS NULL) DESC, (status = \'active\') DESC, id ASC LIMIT 1',
            [$employeeId, $cid]
        );
        $seesPatients = array_key_exists('is_clinician', $data) ? !empty($data['is_clinician']) : ($profile !== null);
        if (!$seesPatients && !$profile) {
            return;
        }
        $specId = (int) ($employee['specialization_id'] ?? 0) ?: null;
        $specName = $specId ? SpecializationService::nameFor($specId) : null;
        if ($specName === null) {
            $specName = trim((string) ($profile['specialization'] ?? '')) ?: null;
        }
        $payload = [
            'full_name' => $name,
            'branch_id' => $employee['branch_id'] !== null ? (int) $employee['branch_id'] : Context::branchId(),
            'department_id' => $employee['department_id'] !== null ? (int) $employee['department_id'] : null,
            'specialization_id' => $specId,
            'specialization' => $specName,
            'phone' => trim((string) ($employee['phone'] ?? '')) ?: null,
            'email' => trim((string) ($employee['email'] ?? '')) ?: null,
            // A profile that no longer sees patients simply leaves the pickers;
            // visits and prescriptions that already name it stay intact.
            'status' => $seesPatients ? 'active' : 'inactive',
        ];
        if (array_key_exists('license_no', $data)) {
            $payload['license_no'] = trim((string) $data['license_no']) ?: null;
        }
        if (array_key_exists('consultation_fee', $data)) {
            $payload['consultation_fee'] = Money::round($data['consultation_fee']);
        }
        if (array_key_exists('salary', $data)) {
            $payload['salary'] = Money::round($data['salary']);
        }
        if (array_key_exists('auto_charge_consultation', $data)) {
            $payload['auto_charge_consultation'] = !empty($data['auto_charge_consultation']) ? 1 : 0;
        }
        if ($profile) {
            DB::update('doctors', $payload, 'id = ? AND company_id = ?', [(int) $profile['id'], $cid]);
            AuditService::log('UPDATE', 'doctor', (int) $profile['id'], $profile, $payload);
            return;
        }
        $user = DB::fetch('SELECT id FROM users WHERE employee_id = ? AND company_id = ? AND archived_at IS NULL', [$employeeId, $cid]);
        $payload['company_id'] = $cid;
        $payload['employee_id'] = $employeeId;
        $payload['user_id'] = $user ? (int) $user['id'] : null;
        $payload['doctor_no'] = DocumentNumber::next($cid, 'DOC', 'DOC-');
        $payload['created_by'] = Context::userId();
        $id = DB::insert('doctors', $payload);
        AuditService::log('CREATE', 'doctor', $id, null, ['doctor_no' => $payload['doctor_no'], 'full_name' => $name]);
    }

    private function ensureCode(array &$row): void
    {
        $map = [
            'customers' => ['code', 'CUST', 'C-'],
            'suppliers' => ['code', 'SUP', 'S-'],
            'employees' => ['employee_no', 'EMP', 'EMP-'],
            'categories' => ['code', 'CAT', 'CAT-'],
            'brands' => ['code', 'BR', 'BR-'],
            'units' => ['code', 'UN', 'UN-'],
            'taxes' => ['code', 'TAX', 'TAX-'],
            'departments' => ['code', 'DEPT', 'DEPT-'],
            'positions' => ['code', 'POSN', 'POS-'],
            'payment_methods' => ['code', 'PM', 'PM-'],
            'payment_terms' => ['code', 'PT', 'PT-'],
            'locations' => ['code', 'LOC', 'LOC-'],
            'branches' => ['code', 'BRN', 'BRN-'],
            'accounts' => ['code', 'ACC', 'ACC-'],
            'companies' => ['code', 'CO', 'CO-'],
        ];
        if (!isset($map[$this->table])) {
            return;
        }
        [$col, $type, $prefix] = $map[$this->table];
        if (!in_array($col, $this->fillable, true)) {
            return;
        }
        if (!empty($row[$col])) {
            return;
        }
        $companyId = (int) ($row['company_id'] ?? 0);
        if ($companyId <= 0 && $this->companyScoped) {
            $companyId = Context::companyId();
        }
        $row[$col] = DocumentNumber::next($companyId ?: 1, $type, $prefix);
    }

    private function skipBranchScope(array $q): bool
    {
        if (empty($q['all'])) {
            return false;
        }
        return AuthorizationService::can('locations.manage')
            || AuthorizationService::can('branches.manage')
            || AuthorizationService::can('settings.manage');
    }

    private function attachBranchNames(array &$rows): void
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'branch_id')))));
        if (!$ids) {
            return;
        }
        $in = implode(',', array_fill(0, count($ids), '?'));
        $branches = DB::fetchAll('SELECT id, code, name FROM branches WHERE id IN (' . $in . ')', $ids);
        $map = [];
        foreach ($branches as $b) {
            $map[(int) $b['id']] = $b;
        }
        foreach ($rows as &$row) {
            $b = $map[(int) ($row['branch_id'] ?? 0)] ?? null;
            $row['branch_code'] = $b['code'] ?? null;
            $row['branch_name'] = $b['name'] ?? null;
        }
        unset($row);
    }

    private function prepareAccountRow(array &$row, ?array $existing): void
    {
        if ($this->table !== 'accounts') {
            return;
        }
        if (array_key_exists('name', $row)) {
            $row['name'] = trim((string) $row['name']);
            if ($row['name'] === '') {
                throw new AppException('Enter a GL account name', 422);
            }
        } elseif (!$existing) {
            throw new AppException('Enter a GL account name', 422);
        }
        $sub = strtolower(trim((string) ($row['account_subtype'] ?? ($existing['account_subtype'] ?? ''))));
        $money = AccountingService::MONEY_SUBTYPES;
        if (in_array($sub, $money, true)) {
            $row['account_type'] = 'asset';
            $row['account_subtype'] = $sub;
            $parentId = (int) ($row['parent_id'] ?? ($existing['parent_id'] ?? 0));
            if ($parentId <= 0 && !$existing) {
                $parentId = $this->moneyGlParentId($sub);
                if ($parentId > 0) {
                    $row['parent_id'] = $parentId;
                }
            }
        }
        if (array_key_exists('code', $row) || !$existing) {
            $code = strtoupper(trim((string) ($row['code'] ?? '')));
            if ($code === '' && !$existing) {
                $code = $this->nextAccountCode((int) ($row['parent_id'] ?? 0), $sub);
            }
            if ($code !== '') {
                $row['code'] = $code;
                $ignore = (int) ($existing['id'] ?? 0);
                $dup = DB::fetch(
                    'SELECT id FROM accounts WHERE company_id = ? AND code = ? AND id <> ?',
                    [Context::companyId(), $code, $ignore]
                );
                if ($dup) {
                    throw new AppException('This GL code is already used', 422);
                }
            }
        }
        if (!$existing && !array_key_exists('is_active', $row)) {
            $row['is_active'] = 1;
        }
    }

    private function moneyGlParentId(string $sub): int
    {
        AccountingService::ensureMoneyGlAccounts();
        $map = [
            'mobile' => '1030',
            'card' => '1040',
            'wallet' => '1040',
        ];
        $code = $map[$sub] ?? '';
        if ($code === '') {
            return 0;
        }
        $parent = DB::fetch(
            'SELECT id FROM accounts WHERE company_id = ? AND code = ?',
            [Context::companyId(), $code]
        );
        return $parent ? (int) $parent['id'] : 0;
    }

    private function nextAccountCode(int $parentId, string $sub): string
    {
        $cid = Context::companyId();
        $max = 0;
        if ($parentId > 0) {
            $kids = DB::fetchAll('SELECT code FROM accounts WHERE company_id = ? AND parent_id = ?', [$cid, $parentId]);
            foreach ($kids as $kid) {
                if (ctype_digit((string) $kid['code'])) {
                    $max = max($max, (int) $kid['code']);
                }
            }
            if ($max <= 0) {
                $parent = DB::fetch('SELECT code FROM accounts WHERE id = ?', [$parentId]);
                if ($parent && ctype_digit((string) $parent['code'])) {
                    $max = (int) $parent['code'];
                }
            }
        }
        if ($max <= 0) {
            $starts = ['cash' => 1001, 'bank' => 1011, 'mobile' => 1034, 'card' => 1042, 'wallet' => 1052];
            $max = ($starts[$sub] ?? 1900) - 1;
        }
        $candidate = (string) ($max + 1);
        while (DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND code = ?', [$cid, $candidate])) {
            $candidate = (string) ((int) $candidate + 1);
            if ((int) $candidate > 99999) {
                throw new AppException('Could not assign a GL code', 422);
            }
        }
        return $candidate;
    }

    private function prepareOrgRow(array &$row, ?array $existing): void
    {
        if (!in_array($this->table, ['branches', 'locations'], true)) {
            return;
        }
        if (array_key_exists('name', $row)) {
            $row['name'] = trim((string) $row['name']);
            if ($row['name'] === '') {
                throw new AppException('Enter a name', 422);
            }
        } elseif (!$existing) {
            throw new AppException('Enter a name', 422);
        }
        foreach (['is_active', 'is_head_office', 'is_default'] as $flag) {
            if (array_key_exists($flag, $row)) {
                $row[$flag] = ((int) $row[$flag]) ? 1 : 0;
            }
        }
        if (array_key_exists('code', $row) && $row['code'] !== null) {
            $row['code'] = strtoupper(trim((string) $row['code']));
            if ($row['code'] === '') {
                $row['code'] = null;
            }
        }
        if ($this->table === 'locations') {
            $branchId = (int) ($row['branch_id'] ?? ($existing['branch_id'] ?? 0));
            if ($branchId <= 0) {
                throw new AppException('Choose a branch', 422);
            }
            $row['branch_id'] = $branchId;
            $type = strtolower((string) ($row['location_type'] ?? ($existing['location_type'] ?? 'store')));
            if (!in_array($type, ['store', 'warehouse', 'bin', 'pos'], true)) {
                throw new AppException('Invalid store type', 422);
            }
            $row['location_type'] = $type;
        }
        if (!$existing && !array_key_exists('is_active', $row)) {
            $row['is_active'] = 1;
        }
    }

    private function assertUniqueOrgCode(array $row, int $ignoreId): void
    {
        $code = strtoupper(trim((string) ($row['code'] ?? '')));
        if ($code === '') {
            return;
        }
        if ($this->table === 'branches') {
            $dup = DB::fetch(
                'SELECT id FROM branches WHERE company_id = ? AND code = ? AND id <> ?',
                [Context::companyId(), $code, $ignoreId]
            );
            if ($dup) {
                throw new AppException('This branch code is already used', 422);
            }
        }
        if ($this->table === 'locations') {
            $dup = DB::fetch(
                'SELECT id FROM locations WHERE branch_id = ? AND code = ? AND id <> ?',
                [(int) $row['branch_id'], $code, $ignoreId]
            );
            if ($dup) {
                throw new AppException('This store code is already used in this branch', 422);
            }
        }
    }

    private function syncOrgFlags(int $id, array $row, array $existing): void
    {
        if ($this->table === 'branches' && !empty($row['is_head_office'])) {
            DB::execute(
                'UPDATE branches SET is_head_office = 0 WHERE company_id = ? AND id <> ?',
                [Context::companyId(), $id]
            );
        }
        if ($this->table === 'locations' && !empty($row['is_default'])) {
            $bid = (int) ($row['branch_id'] ?? ($existing['branch_id'] ?? 0));
            if ($bid) {
                DB::execute('UPDATE locations SET is_default = 0 WHERE branch_id = ? AND id <> ?', [$bid, $id]);
            }
        }
    }

    private function grantOrgAccess(int $id, array $row): void
    {
        $uid = Context::userId();
        if ($this->table === 'branches') {
            $users = DB::fetchAll(
                'SELECT DISTINCT ub.user_id FROM user_branches ub
                 JOIN users u ON u.id = ub.user_id
                 WHERE u.company_id = ?',
                [Context::companyId()]
            );
            $ids = array_unique(array_merge(array_map('intval', array_column($users, 'user_id')), $uid ? [$uid] : []));
            foreach ($ids as $userId) {
                if ($userId <= 0) {
                    continue;
                }
                $exists = DB::fetch('SELECT user_id FROM user_branches WHERE user_id = ? AND branch_id = ?', [$userId, $id]);
                if (!$exists) {
                    DB::insert('user_branches', ['user_id' => $userId, 'branch_id' => $id]);
                }
            }
            $_SESSION['branch_ids'] = array_values(array_unique(array_merge(Context::branchIds(), [$id])));
        }
        if ($this->table === 'locations') {
            $users = DB::fetchAll(
                'SELECT DISTINCT ul.user_id FROM user_locations ul
                 JOIN users u ON u.id = ul.user_id
                 WHERE u.company_id = ?',
                [Context::companyId()]
            );
            $ids = array_unique(array_merge(array_map('intval', array_column($users, 'user_id')), $uid ? [$uid] : []));
            foreach ($ids as $userId) {
                if ($userId <= 0) {
                    continue;
                }
                $exists = DB::fetch('SELECT user_id FROM user_locations WHERE user_id = ? AND location_id = ?', [$userId, $id]);
                if (!$exists) {
                    DB::insert('user_locations', ['user_id' => $userId, 'location_id' => $id]);
                }
            }
            $_SESSION['location_ids'] = array_values(array_unique(array_merge(Context::locationIds(), [$id])));
        }
    }

    private function assertOrgStatusChange(array $existing, array $row): void
    {
        if (!array_key_exists('is_active', $row) || (int) $row['is_active'] === 1) {
            return;
        }
        if ($this->table === 'branches') {
            if ((int) $existing['is_head_office'] === 1) {
                throw new AppException('Assign another head office before deactivating this branch.', 422);
            }
            $others = DB::fetch(
                'SELECT COUNT(*) c FROM branches WHERE company_id = ? AND is_active = 1 AND id <> ?',
                [Context::companyId(), (int) $existing['id']]
            );
            if ((int) ($others['c'] ?? 0) < 1) {
                throw new AppException('Keep at least one active branch.', 422);
            }
        }
        if ($this->table === 'locations' && (int) $existing['is_default'] === 1) {
            $others = DB::fetch(
                'SELECT COUNT(*) c FROM locations WHERE branch_id = ? AND is_active = 1 AND id <> ?',
                [(int) $existing['branch_id'], (int) $existing['id']]
            );
            if ((int) ($others['c'] ?? 0) < 1) {
                throw new AppException('Keep at least one active store on this branch, or pick another default store first.', 422);
            }
        }
    }

    private function assertOrgDeletable(array $existing): void
    {
        $id = (int) $existing['id'];
        if ($this->table === 'branches') {
            if ((int) $existing['is_head_office'] === 1) {
                throw new AppException('Assign another head office before deleting this branch.', 422);
            }
            $n = (int) (DB::fetch('SELECT COUNT(*) c FROM locations WHERE branch_id = ?', [$id])['c'] ?? 0);
            if ($n > 0) {
                throw new AppException('Delete or move the stores in this branch first.', 422);
            }
            $this->assertColumnUnused([
                ['employees', 'branch_id'],
                ['sales_invoices', 'branch_id'],
                ['purchase_invoices', 'branch_id'],
                ['journal_entries', 'branch_id'],
                ['stock_balances', 'branch_id'],
                ['payments', 'branch_id'],
                ['expenses', 'branch_id'],
                ['money_accounts', 'branch_id'],
            ], $id, 'This branch has records. Set it inactive instead of deleting.');
        }
        if ($this->table === 'locations') {
            $this->assertColumnUnused([
                ['stock_balances', 'location_id'],
                ['sales_invoices', 'location_id'],
                ['sales_orders', 'location_id'],
                ['deliveries', 'location_id'],
                ['purchase_orders', 'location_id'],
                ['goods_receipts', 'location_id'],
                ['purchase_invoices', 'location_id'],
            ], $id, 'This store has records. Set it inactive instead of deleting.');
        }
    }

    private function assertColumnUnused(array $checks, int $id, string $message): void
    {
        foreach ($checks as [$table, $col]) {
            if (!DB::fetch("SHOW TABLES LIKE '$table'")) {
                continue;
            }
            $colRow = DB::fetch("SHOW COLUMNS FROM `$table` LIKE '$col'");
            if (!$colRow) {
                continue;
            }
            if (DB::fetch("SELECT id FROM `$table` WHERE `$col` = ? LIMIT 1", [$id])) {
                throw new AppException($message, 422);
            }
        }
    }
}
