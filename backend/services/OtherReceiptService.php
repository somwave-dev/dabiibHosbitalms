<?php

class OtherReceiptService
{
    public const TYPES = [
        'owner_capital' => 'Owner capital contribution',
        'loan_received' => 'Loan received',
        'other_income' => 'Other income',
        'customer_advance' => 'Customer advance / deposit',
        'supplier_refund' => 'Supplier refund (cash from supplier)',
        'other_gl' => 'Other (select G/L account)',
    ];

    /** Receipt types where the credit G/L account is fixed by rules (not a free pick). */
    private const LOCKED_CREDIT_TYPES = [
        'owner_capital',
        'loan_received',
        'other_income',
        'customer_advance',
        'supplier_refund',
    ];

    /** Who lent the money for receipt_type = loan_received (stored in party_type). */
    public const LOAN_LENDER_TYPES = [
        'supplier' => 'Existing supplier',
        'individual' => 'Individual (not in supplier list)',
        'owner' => 'Owner / shareholder',
    ];

    /** Posted supplier-refund other receipts for one supplier (cash received from supplier). */
    public static function supplierRefundTotal(int $supplierId, ?int $companyId = null): float
    {
        if ($supplierId <= 0 || !DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
            return 0.0;
        }
        $cid = $companyId ?? Context::companyId();
        $row = DB::fetch(
            'SELECT COALESCE(SUM(amount), 0) AS t FROM other_receipts
             WHERE company_id = ? AND supplier_id = ? AND receipt_type = "supplier_refund"
               AND status = "posted"',
            [$cid, $supplierId]
        );
        return (float) ($row['t'] ?? 0);
    }

    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        if (!DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
            $sql = file_get_contents(__DIR__ . '/../database/other_receipts.sql');
            if ($sql) {
                foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
                    if ($stmt !== '' && stripos($stmt, 'CREATE TABLE') !== false) {
                        DB::execute($stmt);
                    }
                }
            }
        }
        if (!DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
            throw new AppException(
                'Missing database table other_receipts. Run backend/database/other_receipts.sql on this database or deploy the latest PHP.',
                500
            );
        }
        self::ensurePartyColumns();
        self::ensureLoanColumns();
        try {
            $cid = Context::companyId();
            if ($cid > 0) {
                self::ensureReceiptGlAccounts($cid);
            }
        } catch (Throwable $e) {
            // No company context (CLI); table creation is enough.
        }
        $done = true;
    }

    private static function ensurePartyColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        if (!DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
            return;
        }
        $done = true;
        $wanted = [
            ['supplier_id', 'BIGINT UNSIGNED DEFAULT NULL AFTER customer_id'],
            ['party_type', 'VARCHAR(20) DEFAULT NULL AFTER supplier_id'],
            ['link_type', 'VARCHAR(40) DEFAULT NULL AFTER party_type'],
            ['link_id', 'BIGINT UNSIGNED DEFAULT NULL AFTER link_type'],
        ];
        $missing = [];
        foreach ($wanted as [$col, $def]) {
            if (!DB::fetch("SHOW COLUMNS FROM other_receipts LIKE '" . str_replace("'", "''", $col) . "'")) {
                $missing[] = [$col, $def];
            }
        }
        if (!$missing) {
            // Nothing to migrate: running the DDL anyway would implicitly commit
            // whatever transaction the caller has open (MySQL/MariaDB).
            return;
        }
        $partySql = __DIR__ . '/../database/other_receipts_party.sql';
        if (is_readable($partySql)) {
            foreach (array_filter(array_map('trim', explode(';', file_get_contents($partySql)))) as $stmt) {
                if ($stmt !== '' && stripos($stmt, 'ALTER TABLE') !== false) {
                    try {
                        DB::execute($stmt);
                    } catch (Throwable $e) {
                        // Column may already exist on older MySQL without IF NOT EXISTS
                    }
                }
            }
        }
        foreach ($missing as [$col, $def]) {
            if (DB::fetch("SHOW COLUMNS FROM other_receipts LIKE '" . str_replace("'", "''", $col) . "'")) {
                continue;
            }
            try {
                DB::execute('ALTER TABLE other_receipts ADD COLUMN `' . $col . '` ' . $def);
            } catch (Throwable $e) {
                // ignore
            }
        }
    }

    private static function ensureLoanColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        $wanted = [
            ['other_receipts', 'due_date', 'DATE DEFAULT NULL'],
            ['other_receipts', 'repayment_terms', 'VARCHAR(255) DEFAULT NULL'],
            ['expenses', 'reference_type', 'VARCHAR(40) DEFAULT NULL'],
            ['expenses', 'reference_id', 'BIGINT UNSIGNED DEFAULT NULL'],
        ];
        $missing = [];
        foreach ($wanted as [$table, $col, $def]) {
            if (!DB::fetch("SHOW TABLES LIKE '" . str_replace("'", "''", $table) . "'")) {
                continue;
            }
            if (!DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '" . str_replace("'", "''", $col) . "'")) {
                $missing[] = [$table, $col, $def];
            }
        }
        if (!$missing) {
            // Nothing to migrate: running the DDL anyway would implicitly commit
            // whatever transaction the caller has open (MySQL/MariaDB).
            return;
        }
        $sqlFile = __DIR__ . '/../database/other_receipts_loan.sql';
        if (is_readable($sqlFile)) {
            foreach (array_filter(array_map('trim', explode(';', file_get_contents($sqlFile)))) as $stmt) {
                if ($stmt !== '' && stripos($stmt, 'ALTER TABLE') !== false) {
                    try {
                        DB::execute($stmt);
                    } catch (Throwable $e) {
                        // Older MySQL without IF NOT EXISTS on ADD COLUMN
                    }
                }
            }
        }
        foreach ($missing as [$table, $col, $def]) {
            if (DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '" . str_replace("'", "''", $col) . "'")) {
                continue;
            }
            try {
                DB::execute("ALTER TABLE `{$table}` ADD COLUMN `{$col}` {$def}");
            } catch (Throwable $e) {
                // ignore
            }
        }
    }

    /** Supplemental COA rows for other receipts (loans, deposits, other income). */
    public static function ensureReceiptGlAccounts(?int $companyId = null): void
    {
        $cid = $companyId ?? Context::companyId();
        if ($cid <= 0) {
            return;
        }
        AccountingService::ensureCoreGlAccounts($cid);
        $defs = [
            ['2100', 'Loans Payable', 'liability', 'loan'],
            ['2110', 'Due to Owner / Shareholder', 'liability', 'due_to_owner'],
            ['2050', 'Customer Deposits', 'liability', 'customer_deposit'],
            ['4900', 'Other Income', 'revenue', 'other_income'],
        ];
        foreach ($defs as $d) {
            $existing = DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND code = ?', [$cid, $d[0]]);
            if ($existing) {
                continue;
            }
            DB::insert('accounts', [
                'company_id' => $cid,
                'code' => $d[0],
                'name' => $d[1],
                'account_type' => $d[2],
                'account_subtype' => $d[3],
                'is_system' => 1,
                'is_active' => 1,
            ]);
        }
    }

    public function list(array $query): array
    {
        self::ensureSchema();
        $cid = Context::companyId();
        $where = ['r.company_id = ?'];
        $params = [$cid];
        Context::apply($where, $params, 'r.branch_id', null);
        if (!empty($query['status'])) {
            $where[] = 'r.status = ?';
            $params[] = $query['status'];
        }
        if (!empty($query['receipt_type'])) {
            $where[] = 'r.receipt_type = ?';
            $params[] = $query['receipt_type'];
        }
        if (!empty($query['search'])) {
            $where[] = '(r.receipt_no LIKE ? OR r.description LIKE ? OR r.party_name LIKE ?)';
            $s = '%' . $query['search'] . '%';
            array_push($params, $s, $s, $s);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($query['page'] ?? 1));
        $per = min(100, max(10, (int) ($query['per_page'] ?? 25)));
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM other_receipts r WHERE ' . $sqlWhere, $params)['c'];
        $rows = DB::fetchAll(
            'SELECT r.*,
                    ma.name AS money_account_name,
                    cr.code AS credit_account_code, cr.name AS credit_account_name,
                    c.name AS customer_name,
                    s.name AS supplier_name,
                    pm.name AS payment_method_name
             FROM other_receipts r
             LEFT JOIN money_accounts ma ON ma.id = r.money_account_id
             LEFT JOIN accounts cr ON cr.id = r.credit_account_id
             LEFT JOIN customers c ON c.id = r.customer_id
             LEFT JOIN suppliers s ON s.id = r.supplier_id
             LEFT JOIN payment_methods pm ON pm.id = r.payment_method_id
             WHERE ' . $sqlWhere . '
             ORDER BY r.receipt_date DESC, r.id DESC
             LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        self::ensureSchema();
        $row = DB::fetch(
            'SELECT r.*,
                    ma.name AS money_account_name,
                    cr.code AS credit_account_code, cr.name AS credit_account_name,
                    c.name AS customer_name,
                    s.name AS supplier_name,
                    pm.name AS payment_method_name
             FROM other_receipts r
             LEFT JOIN money_accounts ma ON ma.id = r.money_account_id
             LEFT JOIN accounts cr ON cr.id = r.credit_account_id
             LEFT JOIN customers c ON c.id = r.customer_id
             LEFT JOIN suppliers s ON s.id = r.supplier_id
             LEFT JOIN payment_methods pm ON pm.id = r.payment_method_id
             WHERE r.id = ? AND r.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Other receipt not found', 404);
        }
        $row['link_label'] = $this->linkLabel($row);
        if (($row['receipt_type'] ?? '') === 'loan_received' && ($row['status'] ?? '') === 'posted') {
            $row['loan_repaid'] = Money::round($this->loanRepaidTotal((int) $row['id']));
            $row['loan_remaining'] = Money::round(max(0, (float) $row['amount'] - (float) $row['loan_repaid']));
        }
        return $row;
    }

    public function meta(string $receiptType, ?int $supplierId = null, ?string $lenderPartyType = null): array
    {
        self::ensureSchema();
        $cid = Context::companyId();
        self::ensureReceiptGlAccounts($cid);
        $type = $this->normalizeType($receiptType);
        $lender = $this->normalizeLoanLender($lenderPartyType);
        $eligible = $this->eligibleCreditAccounts($type, $lender);
        $default = null;
        $creditWarning = null;
        if ($type !== 'other_gl') {
            try {
                $default = $this->defaultCreditAccount($type, $cid, $lender);
            } catch (AppException $e) {
                $creditWarning = $e->getMessage();
                if ($eligible) {
                    $default = $eligible[0];
                }
            }
        }
        return [
            'receipt_type' => $type,
            'label' => self::TYPES[$type] ?? $type,
            'credit_accounts' => $eligible,
            'credit_account_selectable' => $type === 'other_gl',
            'credit_account_warning' => $creditWarning,
            'default_credit_account_id' => $default ? (int) $default['id'] : null,
            'default_credit_account' => $default ? [
                'id' => (int) $default['id'],
                'code' => $default['code'],
                'name' => $default['name'],
            ] : null,
            'party_type' => $this->partyTypeForReceipt($type),
            'requires_customer' => $type === 'customer_advance',
            'requires_supplier' => $type === 'supplier_refund'
                || ($type === 'loan_received' && $lender === 'supplier'),
            'requires_party_name' => $type === 'loan_received' && $lender === 'individual',
            'lender_party_types' => $type === 'loan_received' ? self::LOAN_LENDER_TYPES : null,
            'lender_party_type' => $type === 'loan_received' ? $lender : null,
            'party_name_label' => match ($type) {
                'owner_capital' => 'Shareholder / owner name (optional)',
                'loan_received' => match ($lender) {
                    'supplier' => 'Note about lender (optional)',
                    'owner' => 'Owner / shareholder name (optional)',
                    default => 'Individual lender name (required)',
                },
                default => 'Party name (optional)',
            },
            'link_options' => $type === 'supplier_refund' && ($supplierId ?? 0) > 0
                ? $this->supplierLinkOptions((int) $supplierId)
                : [],
            'help' => match ($type) {
                'loan_received' => 'Loan received: Dr Cash/Bank · Cr Loans Payable (2100) or Due to Owner (2110). Ma aha AP (2000), Owner Equity (3000), ama Other Income.',
                'owner_capital' => 'Owner capital: Dr Cash/Bank · Cr Owner Equity (3000) — maalgelin milkiile.',
                'supplier_refund' => 'Credits Accounts Payable (2000) — lacag supplier ka soo noqota. Ma aha other income.',
                'other_income' => 'Use only for genuine income unrelated to suppliers or customers (not supplier refunds).',
                default => null,
            },
        ];
    }

    public function create(array $data): array
    {
        AuthorizationService::requirePermission('other_receipts.manage');
        self::ensureSchema();
        DocReference::ensureSchema();
        $companyId = Context::companyId();
        AuthorizationService::assertBranch((int) $data['branch_id']);
        $type = $this->normalizeType($data['receipt_type'] ?? '');
        $amount = Money::money($data['amount'] ?? 0);
        if ($amount <= 0) {
            throw new AppException('Amount must be greater than zero', 422);
        }
        $moneyId = (int) ($data['money_account_id'] ?? 0);
        if ($moneyId <= 0) {
            throw new AppException('Money account is required', 422);
        }
        (new MoneyAccountService())->get($moneyId);
        $party = $this->resolvePartyFields($type, $data, $companyId);
        $this->validateLink($type, $party, $amount, $companyId, null);
        $creditId = $this->resolveCreditAccountId(
            $type,
            (int) ($data['credit_account_id'] ?? 0),
            $companyId,
            $type === 'loan_received' ? ($party['party_type'] ?? null) : null
        );
        $docRef = DocReference::assertValue('other_receipts', DocReference::fromPayload($data), null, 'Reference', DocReference::isInternal($data));
        $no = DocumentNumber::next($companyId, 'ORC', 'ORC-');
        $id = DB::insert('other_receipts', [
            'company_id' => $companyId,
            'branch_id' => (int) $data['branch_id'],
            'receipt_no' => $no,
            'receipt_date' => $data['receipt_date'] ?? date('Y-m-d'),
            'receipt_type' => $type,
            'money_account_id' => $moneyId,
            'credit_account_id' => $creditId,
            'payment_method_id' => !empty($data['payment_method_id']) ? (int) $data['payment_method_id'] : null,
            'customer_id' => $party['customer_id'],
            'supplier_id' => $party['supplier_id'],
            'party_type' => $party['party_type'],
            'party_name' => $party['party_name'],
            'link_type' => $party['link_type'],
            'link_id' => $party['link_id'],
            'amount' => Money::round($amount),
            'description' => trim((string) ($data['description'] ?? '')) ?: null,
            'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
            'doc_reference' => $docRef,
            'due_date' => $this->optionalDate($data['due_date'] ?? null),
            'repayment_terms' => trim((string) ($data['repayment_terms'] ?? '')) ?: null,
            'status' => 'draft',
            'created_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'other_receipt', $id);
        return $this->get($id);
    }

    public function update(int $id, array $data): array
    {
        AuthorizationService::requirePermission('other_receipts.manage');
        $row = $this->get($id);
        if (($row['status'] ?? '') !== 'draft') {
            throw new AppException('Only draft receipts can be edited', 422);
        }
        $type = $this->normalizeType($data['receipt_type'] ?? $row['receipt_type']);
        $amount = Money::money($data['amount'] ?? $row['amount']);
        if ($amount <= 0) {
            throw new AppException('Amount must be greater than zero', 422);
        }
        $moneyId = (int) ($data['money_account_id'] ?? $row['money_account_id']);
        (new MoneyAccountService())->get($moneyId);
        $merged = array_merge($row, $data);
        $party = $this->resolvePartyFields($type, $merged, (int) $row['company_id']);
        $this->validateLink($type, $party, $amount, (int) $row['company_id'], $id);
        $creditId = $this->resolveCreditAccountId(
            $type,
            (int) ($data['credit_account_id'] ?? $row['credit_account_id']),
            (int) $row['company_id'],
            $type === 'loan_received' ? ($party['party_type'] ?? null) : null
        );
        $docRef = array_key_exists('doc_reference', $data)
            ? DocReference::assertValue('other_receipts', DocReference::fromPayload($data), null, 'Reference', DocReference::isInternal($data))
            : ($row['doc_reference'] ?? null);
        DB::update('other_receipts', [
            'receipt_date' => $data['receipt_date'] ?? $row['receipt_date'],
            'receipt_type' => $type,
            'money_account_id' => $moneyId,
            'credit_account_id' => $creditId,
            'payment_method_id' => array_key_exists('payment_method_id', $data)
                ? (!empty($data['payment_method_id']) ? (int) $data['payment_method_id'] : null)
                : $row['payment_method_id'],
            'customer_id' => $party['customer_id'],
            'supplier_id' => $party['supplier_id'],
            'party_type' => $party['party_type'],
            'party_name' => $party['party_name'],
            'link_type' => $party['link_type'],
            'link_id' => $party['link_id'],
            'amount' => Money::round($amount),
            'description' => array_key_exists('description', $data) ? (trim((string) ($data['description'] ?? '')) ?: null) : $row['description'],
            'notes' => array_key_exists('notes', $data) ? (trim((string) ($data['notes'] ?? '')) ?: null) : $row['notes'],
            'doc_reference' => $docRef,
            'due_date' => array_key_exists('due_date', $data)
                ? $this->optionalDate($data['due_date'] ?? null)
                : ($row['due_date'] ?? null),
            'repayment_terms' => array_key_exists('repayment_terms', $data)
                ? (trim((string) ($data['repayment_terms'] ?? '')) ?: null)
                : ($row['repayment_terms'] ?? null),
        ], 'id = ?', [$id]);
        AuditService::log('UPDATE', 'other_receipt', $id, $row, $data);
        return $this->get($id);
    }

    public function deleteDraft(int $id): void
    {
        AuthorizationService::requirePermission('other_receipts.manage');
        $row = $this->get($id);
        if (($row['status'] ?? '') !== 'draft') {
            throw new AppException('Only draft receipts can be removed', 422);
        }
        DB::execute('DELETE FROM other_receipts WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        AuditService::log('DELETE', 'other_receipt', $id, $row);
    }

    public function post(int $id): array
    {
        AuthorizationService::requirePermission('accounting.post');
        return DB::transaction(function () use ($id) {
            self::ensureSchema();
            $row = DB::fetch('SELECT * FROM other_receipts WHERE id = ? AND company_id = ? FOR UPDATE', [$id, Context::companyId()]);
            if (!$row) {
                throw new AppException('Other receipt not found', 404);
            }
            if (($row['status'] ?? '') === 'posted') {
                throw new AppException('Receipt is already posted', 422);
            }
            if (($row['status'] ?? '') === 'void') {
                throw new AppException('Void receipts cannot be posted', 422);
            }
            if ((int) ($row['journal_entry_id'] ?? 0) > 0) {
                throw new AppException('Receipt already has a journal entry', 422);
            }
            $type = (string) ($row['receipt_type'] ?? '');
            $party = [
                'customer_id' => $row['customer_id'] ?? null,
                'supplier_id' => $row['supplier_id'] ?? null,
                'link_type' => $row['link_type'] ?? null,
                'link_id' => $row['link_id'] ?? null,
            ];
            if ($type === 'customer_advance' && empty($party['customer_id'])) {
                throw new AppException('Customer is required for customer advance receipts', 422);
            }
            if ($type === 'supplier_refund' && empty($party['supplier_id'])) {
                throw new AppException('Supplier is required for supplier refund receipts', 422);
            }
            if ($type === 'loan_received') {
                $this->resolvePartyFields($type, $row, (int) $row['company_id']);
            }
            $this->validateLink($type, $party, (float) $row['amount'], (int) $row['company_id'], $id);
            $this->validateCreditForType($type, (int) $row['credit_account_id'], (int) $row['company_id']);
            $je = (new AccountingService())->postOtherReceipt($row);
            DB::update('other_receipts', [
                'status' => 'posted',
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            (new MoneyAccountService())->recordDocument((int) $row['money_account_id'], [
                'txn_date' => $row['receipt_date'],
                'txn_type' => 'in',
                'amount' => $row['amount'],
                'reference_type' => 'other_receipt',
                'reference_id' => $id,
                'reference_no' => $row['receipt_no'],
                'journal_entry_id' => $je,
                'memo' => $row['description'] ?: ('Other receipt ' . $row['receipt_no']),
            ]);
            if (($row['receipt_type'] ?? '') === 'supplier_refund' && !empty($row['supplier_id'])) {
                (new PaymentService())->refreshSupplierBalance((int) $row['supplier_id']);
            }
            AuditService::log('POST', 'other_receipt', $id, $row, ['journal_entry_id' => $je]);
            return $this->get($id);
        });
    }

    public function void(int $id): array
    {
        AuthorizationService::requirePermission('accounting.post');
        return DB::transaction(function () use ($id) {
            $row = $this->get($id);
            if (($row['status'] ?? '') !== 'posted') {
                throw new AppException('Only posted receipts can be voided', 422);
            }
            (new AccountingService())->reverseIfPosted(
                !empty($row['journal_entry_id']) ? (int) $row['journal_entry_id'] : null,
                'Void other receipt ' . $row['receipt_no']
            );
            (new MoneyAccountService())->reverseDocument('other_receipt', $id, 'Void ' . $row['receipt_no']);
            DB::update('other_receipts', ['status' => 'void'], 'id = ?', [$id]);
            if (($row['receipt_type'] ?? '') === 'supplier_refund' && !empty($row['supplier_id'])) {
                (new PaymentService())->refreshSupplierBalance((int) $row['supplier_id']);
            }
            AuditService::log('VOID', 'other_receipt', $id, $row);
            return $this->get($id);
        });
    }

    /**
     * Draft expense to repay principal on a posted loan receipt (Dr Loan Payable · Cr Cash).
     */
    public function createLoanRepayment(int $loanReceiptId, array $data): array
    {
        AuthorizationService::requirePermission('other_receipts.manage');
        AuthorizationService::requirePermission('expenses.manage');
        self::ensureSchema();
        MoneyAccountService::ensureSchema();
        $loan = $this->get($loanReceiptId);
        if (($loan['receipt_type'] ?? '') !== 'loan_received') {
            throw new AppException('Only loan received receipts can be repaid here', 422);
        }
        if (($loan['status'] ?? '') !== 'posted') {
            throw new AppException('Loan must be posted before repayment', 422);
        }
        $amount = Money::money($data['amount'] ?? 0);
        if ($amount <= 0) {
            throw new AppException('Repayment amount must be greater than zero', 422);
        }
        $remaining = max(0, (float) $loan['amount'] - $this->loanRepaidTotal($loanReceiptId));
        if ($amount > $remaining + 0.0001) {
            throw new AppException('Repayment exceeds remaining loan principal (' . Money::round($remaining) . ')', 422);
        }
        $moneyId = (int) ($data['money_account_id'] ?? $loan['money_account_id'] ?? 0);
        if ($moneyId <= 0) {
            throw new AppException('Pay from money account is required', 422);
        }
        (new MoneyAccountService())->get($moneyId);
        $companyId = Context::companyId();
        AuthorizationService::assertBranch((int) ($data['branch_id'] ?? $loan['branch_id']));
        $liabilityId = (int) $loan['credit_account_id'];
        $no = DocumentNumber::next($companyId, 'EXP', 'EXP-');
        $lenderLabel = $this->loanLenderLabel($loan);
        $desc = trim((string) ($data['description'] ?? ''))
            ?: ('Loan principal repayment · ' . ($loan['receipt_no'] ?? '') . ($lenderLabel ? ' · ' . $lenderLabel : ''));
        return DB::transaction(function () use ($companyId, $data, $loan, $loanReceiptId, $amount, $moneyId, $liabilityId, $no, $desc) {
            $id = DB::insert('expenses', [
                'company_id' => $companyId,
                'branch_id' => (int) ($data['branch_id'] ?? $loan['branch_id']),
                'expense_no' => $no,
                'expense_date' => $data['expense_date'] ?? date('Y-m-d'),
                'account_id' => $liabilityId,
                'payment_method_id' => !empty($data['payment_method_id']) ? (int) $data['payment_method_id'] : ($loan['payment_method_id'] ?? null),
                'money_account_id' => $moneyId,
                'amount' => Money::round($amount),
                'description' => $desc,
                'reference_type' => 'other_receipt',
                'reference_id' => $loanReceiptId,
                'status' => 'draft',
                'created_by' => Context::userId(),
            ]);
            AuditService::log('CREATE', 'expense', $id, null, ['loan_repayment_of' => $loanReceiptId]);
            $row = DB::fetch('SELECT * FROM expenses WHERE id = ?', [$id]);
            return [
                'expense' => $row,
                'loan_receipt' => $this->get($loanReceiptId),
                'remaining_after_draft' => Money::round(max(0, (float) $loan['amount'] - $this->loanRepaidTotal($loanReceiptId))),
            ];
        });
    }

    private function normalizeType(string $type): string
    {
        $type = strtolower(trim($type));
        if ($type === 'opening_balance' || $type === 'opening') {
            throw new AppException('Use Cash & bank → edit wallet opening balance for opening balances.', 422);
        }
        if (!isset(self::TYPES[$type])) {
            throw new AppException('Invalid receipt type', 422);
        }
        return $type;
    }

    private function partyTypeForReceipt(string $type): string
    {
        return match ($type) {
            'customer_advance' => 'customer',
            'supplier_refund' => 'supplier',
            'loan_received' => 'individual',
            default => 'other',
        };
    }

    private function normalizeLoanLender(?string $lender): string
    {
        $lender = strtolower(trim((string) $lender));
        if ($lender === '' || !isset(self::LOAN_LENDER_TYPES[$lender])) {
            return 'individual';
        }
        return $lender;
    }

    private function optionalDate($value): ?string
    {
        $v = trim((string) ($value ?? ''));
        return $v !== '' ? $v : null;
    }

    public function loanRepaidTotal(int $loanReceiptId): float
    {
        self::ensureLoanColumns();
        if (!DB::fetch("SHOW COLUMNS FROM expenses LIKE 'reference_type'")) {
            return 0.0;
        }
        return (float) (DB::fetch(
            'SELECT COALESCE(SUM(amount), 0) t FROM expenses
             WHERE company_id = ? AND reference_type = "other_receipt" AND reference_id = ?
               AND status = "posted"',
            [Context::companyId(), $loanReceiptId]
        )['t'] ?? 0);
    }

    private function loanLenderLabel(array $loan): string
    {
        $parts = [];
        $pt = (string) ($loan['party_type'] ?? '');
        if ($pt === 'supplier' && !empty($loan['supplier_name'])) {
            $parts[] = (string) $loan['supplier_name'];
        } elseif (!empty($loan['party_name'])) {
            $parts[] = (string) $loan['party_name'];
        } elseif ($pt !== '') {
            $parts[] = self::LOAN_LENDER_TYPES[$pt] ?? $pt;
        }
        return implode(' · ', $parts);
    }

    /** @return array{customer_id:?int,supplier_id:?int,party_type:?string,party_name:?string,link_type:?string,link_id:?int} */
    private function resolvePartyFields(string $type, array $data, int $companyId): array
    {
        $customerId = null;
        $supplierId = null;
        $partyType = $this->partyTypeForReceipt($type);
        if ($type === 'loan_received') {
            $partyType = $this->normalizeLoanLender($data['lender_party_type'] ?? $data['party_type'] ?? null);
            $partyName = trim((string) ($data['party_name'] ?? '')) ?: null;
            if ($partyType === 'supplier') {
                $supplierId = (int) ($data['supplier_id'] ?? 0) ?: null;
                if (!$supplierId) {
                    throw new AppException('Select the supplier who lent this money', 422);
                }
                $this->assertSupplier($supplierId, $companyId);
            } else {
                $supplierId = null;
            }
            if ($partyType === 'individual' && !$partyName) {
                throw new AppException('Individual lender name is required', 422);
            }
            return [
                'customer_id' => null,
                'supplier_id' => $supplierId,
                'party_type' => $partyType,
                'party_name' => $partyName,
                'link_type' => null,
                'link_id' => null,
            ];
        }
        if ($type === 'customer_advance') {
            $customerId = (int) ($data['customer_id'] ?? 0) ?: null;
            if (!$customerId) {
                throw new AppException('Customer is required for customer advance receipts', 422);
            }
            $this->assertCustomer($customerId, $companyId);
        }
        if ($type === 'supplier_refund') {
            $supplierId = (int) ($data['supplier_id'] ?? 0) ?: null;
            if (!$supplierId) {
                throw new AppException('Supplier is required for supplier refund receipts', 422);
            }
            $this->assertSupplier($supplierId, $companyId);
        }
        $linkType = trim((string) ($data['link_type'] ?? '')) ?: null;
        $linkId = (int) ($data['link_id'] ?? 0) ?: null;
        if ($type !== 'supplier_refund') {
            $linkType = null;
            $linkId = null;
        } elseif ($linkType || $linkId) {
            if (!$linkType || !$linkId) {
                throw new AppException('Both link type and document are required when linking a supplier document', 422);
            }
            if (!in_array($linkType, ['purchase_return', 'purchase_invoice'], true)) {
                throw new AppException('Invalid supplier document link', 422);
            }
        }
        return [
            'customer_id' => $customerId,
            'supplier_id' => $supplierId,
            'party_type' => $partyType,
            'party_name' => trim((string) ($data['party_name'] ?? '')) ?: null,
            'link_type' => $linkType,
            'link_id' => $linkId,
        ];
    }

    private function assertCustomer(int $id, int $companyId): void
    {
        if (!DB::fetch('SELECT id FROM customers WHERE id = ? AND company_id = ?', [$id, $companyId])) {
            throw new AppException('Customer not found', 422);
        }
    }

    private function assertSupplier(int $id, int $companyId): void
    {
        if (!DB::fetch('SELECT id FROM suppliers WHERE id = ? AND company_id = ?', [$id, $companyId])) {
            throw new AppException('Supplier not found', 422);
        }
    }

    private function validateLink(string $type, array $party, float $amount, int $companyId, ?int $excludeReceiptId): void
    {
        if ($type !== 'supplier_refund' || empty($party['link_type']) || empty($party['link_id'])) {
            return;
        }
        $supplierId = (int) ($party['supplier_id'] ?? 0);
        $linkType = (string) $party['link_type'];
        $linkId = (int) $party['link_id'];
        $cap = 0.0;
        $label = '';
        if ($linkType === 'purchase_return') {
            $doc = DB::fetch(
                'SELECT return_no, total_amount, supplier_id, status FROM purchase_returns WHERE id = ? AND company_id = ?',
                [$linkId, $companyId]
            );
            if (!$doc || ($doc['status'] ?? '') !== 'posted') {
                throw new AppException('Linked purchase return must exist and be posted', 422);
            }
            if ((int) $doc['supplier_id'] !== $supplierId) {
                throw new AppException('Purchase return belongs to a different supplier', 422);
            }
            $cap = (float) $doc['total_amount'];
            $label = (string) ($doc['return_no'] ?? 'return');
        } elseif ($linkType === 'purchase_invoice') {
            $doc = DB::fetch(
                'SELECT invoice_no, paid_amount, supplier_id, status FROM purchase_invoices WHERE id = ? AND company_id = ?',
                [$linkId, $companyId]
            );
            if (!$doc || !in_array($doc['status'] ?? '', ['posted', 'partial', 'paid'], true)) {
                throw new AppException('Linked purchase invoice must be posted', 422);
            }
            if ((int) $doc['supplier_id'] !== $supplierId) {
                throw new AppException('Purchase invoice belongs to a different supplier', 422);
            }
            $cap = (float) ($doc['paid_amount'] ?? 0);
            $label = (string) ($doc['invoice_no'] ?? 'invoice');
            if ($cap <= 0.0001) {
                throw new AppException('Linked invoice has no payments to refund against', 422);
            }
        }
        $used = $this->linkedRefundTotal($companyId, $linkType, $linkId, $excludeReceiptId);
        if ($used + $amount - $cap > 0.0001) {
            throw new AppException(
                'Refund amount exceeds remaining for ' . $label . ' (already recorded ' . Money::round($used) . ', max ' . Money::round($cap) . ')',
                422
            );
        }
    }

    private function linkedRefundTotal(int $companyId, string $linkType, int $linkId, ?int $excludeId): float
    {
        $params = [$companyId, 'supplier_refund', $linkType, $linkId];
        $sql = 'SELECT COALESCE(SUM(amount), 0) AS t FROM other_receipts
                WHERE company_id = ? AND receipt_type = ? AND link_type = ? AND link_id = ?
                  AND status IN ("draft","posted")';
        if ($excludeId) {
            $sql .= ' AND id <> ?';
            $params[] = $excludeId;
        }
        return (float) (DB::fetch($sql, $params)['t'] ?? 0);
    }

    private function supplierLinkOptions(int $supplierId): array
    {
        $cid = Context::companyId();
        $this->assertSupplier($supplierId, $cid);
        $returns = DB::fetchAll(
            'SELECT id, return_no, return_date, total_amount, status
             FROM purchase_returns
             WHERE company_id = ? AND supplier_id = ? AND status = "posted"
             ORDER BY return_date DESC, id DESC LIMIT 50',
            [$cid, $supplierId]
        );
        $out = [];
        foreach ($returns as $r) {
            $used = $this->linkedRefundTotal($cid, 'purchase_return', (int) $r['id'], null);
            $remain = max(0, (float) $r['total_amount'] - $used);
            if ($remain <= 0.0001) {
                continue;
            }
            $out[] = [
                'link_type' => 'purchase_return',
                'link_id' => (int) $r['id'],
                'label' => $r['return_no'] . ' · ' . $r['return_date'],
                'amount_max' => Money::round($remain),
                'document_total' => Money::round((float) $r['total_amount']),
                'refunded_so_far' => Money::round($used),
            ];
        }
        $invoices = DB::fetchAll(
            'SELECT id, invoice_no, invoice_date, paid_amount, status
             FROM purchase_invoices
             WHERE company_id = ? AND supplier_id = ? AND status IN ("posted","partial","paid")
               AND paid_amount > 0.0001
             ORDER BY invoice_date DESC, id DESC LIMIT 50',
            [$cid, $supplierId]
        );
        foreach ($invoices as $inv) {
            $used = $this->linkedRefundTotal($cid, 'purchase_invoice', (int) $inv['id'], null);
            $remain = max(0, (float) $inv['paid_amount'] - $used);
            if ($remain <= 0.0001) {
                continue;
            }
            $out[] = [
                'link_type' => 'purchase_invoice',
                'link_id' => (int) $inv['id'],
                'label' => $inv['invoice_no'] . ' · paid ' . Money::round((float) $inv['paid_amount']),
                'amount_max' => Money::round($remain),
                'document_total' => Money::round((float) $inv['paid_amount']),
                'refunded_so_far' => Money::round($used),
            ];
        }
        return $out;
    }

    private function linkLabel(array $row): ?string
    {
        $lt = (string) ($row['link_type'] ?? '');
        $lid = (int) ($row['link_id'] ?? 0);
        if (!$lt || !$lid) {
            return null;
        }
        if ($lt === 'purchase_return') {
            $d = DB::fetch('SELECT return_no FROM purchase_returns WHERE id = ?', [$lid]);
            return $d ? 'Purchase return ' . $d['return_no'] : null;
        }
        if ($lt === 'purchase_invoice') {
            $d = DB::fetch('SELECT invoice_no FROM purchase_invoices WHERE id = ?', [$lid]);
            return $d ? 'Purchase invoice ' . $d['invoice_no'] : null;
        }
        return null;
    }

    private function resolveCreditAccountId(string $type, int $requestedId, int $companyId, ?string $loanLender = null): int
    {
        if ($type === 'other_gl') {
            if ($requestedId <= 0) {
                throw new AppException('Select a credit G/L account for this receipt type', 422);
            }
            $this->assertAccountAllowedForOtherGl($requestedId, $companyId);
            return $requestedId;
        }
        if (!in_array($type, self::LOCKED_CREDIT_TYPES, true)) {
            throw new AppException('Invalid receipt type', 422);
        }
        // Credit side is determined by receipt type — ignore stale UI values (e.g. 3000 on a loan).
        $eligibleIds = array_map('intval', array_column($this->eligibleCreditAccounts($type, $loanLender), 'id'));
        if ($requestedId > 0 && in_array($requestedId, $eligibleIds, true)) {
            $this->validateCreditForType($type, $requestedId, $companyId, $loanLender);
            return $requestedId;
        }
        $default = $this->defaultCreditAccount($type, $companyId, $loanLender);
        $defaultId = (int) $default['id'];
        $this->validateCreditForType($type, $defaultId, $companyId, $loanLender);
        return $defaultId;
    }

    private function loanLiabilityAccount(int $companyId, ?string $lender): array
    {
        $lender = $this->normalizeLoanLender($lender);
        if ($lender === 'owner') {
            self::ensureReceiptGlAccounts($companyId);
            $owner = DB::fetch(
                'SELECT a.* FROM accounts a
                 WHERE a.company_id = ? AND a.is_active = 1
                   AND (a.account_subtype = "due_to_owner" OR a.code = "2110")
                   AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
                 ORDER BY (a.account_subtype = "due_to_owner") DESC, a.code ASC LIMIT 1',
                [$companyId]
            );
            if ($owner) {
                return $owner;
            }
        }
        return $this->accountBySubtypeOrCode($companyId, 'loan', '2100');
    }

    private function defaultCreditAccount(string $type, int $companyId, ?string $loanLender = null): array
    {
        $acct = new AccountingService();
        return match ($type) {
            'owner_capital' => $acct->accountBySubtype($companyId, 'equity'),
            'loan_received' => $this->loanLiabilityAccount($companyId, $loanLender),
            'other_income' => $this->accountBySubtypeOrCode($companyId, 'other_income', '4900'),
            'customer_advance' => $this->accountBySubtypeOrCode($companyId, 'customer_deposit', '2050'),
            'supplier_refund' => $acct->accountBySubtype($companyId, 'ap'),
            default => throw new AppException('Credit account is required', 422),
        };
    }

    private function accountBySubtypeOrCode(int $companyId, string $subtype, string $code): array
    {
        self::ensureReceiptGlAccounts($companyId);
        $row = DB::fetch(
            'SELECT a.* FROM accounts a
             WHERE a.company_id = ? AND a.is_active = 1
               AND (a.account_subtype = ? OR a.code = ?)
               AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
             ORDER BY (a.account_subtype = ?) DESC, a.code ASC LIMIT 1',
            [$companyId, $subtype, $code, $subtype]
        );
        if (!$row) {
            throw new AppException('Missing G/L account for ' . $subtype . '. Restore chart of accounts or add code ' . $code . '.', 422);
        }
        return $row;
    }

    public function eligibleCreditAccounts(string $type, ?string $loanLender = null): array
    {
        $cid = Context::companyId();
        self::ensureReceiptGlAccounts($cid);
        $type = $this->normalizeType($type);
        $lender = $this->normalizeLoanLender($loanLender);
        if ($type === 'other_gl') {
            return DB::fetchAll(
                'SELECT id, code, name, account_type, account_subtype FROM accounts
                 WHERE company_id = ? AND is_active = 1
                   AND account_type IN ("equity","liability","revenue")
                   AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = accounts.id)
                   AND code <> "4000" AND (account_subtype IS NULL OR account_subtype <> "revenue")
                 ORDER BY code ASC',
                [$cid]
            );
        }
        if ($type === 'supplier_refund') {
            $ap = (new AccountingService())->accountBySubtype($cid, 'ap');
            return [$ap];
        }
        $sql = 'SELECT id, code, name, account_type, account_subtype FROM accounts
                WHERE company_id = ? AND is_active = 1
                  AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = accounts.id)';
        $params = [$cid];
        if ($type === 'owner_capital') {
            $sql .= ' AND account_type = "equity" AND (account_subtype = "equity" OR code = "3000")';
        } elseif ($type === 'loan_received') {
            if ($lender === 'owner') {
                $sql .= ' AND account_type = "liability" AND (account_subtype IN ("due_to_owner","loan") OR code IN ("2110","2100"))';
            } else {
                $sql .= ' AND account_type = "liability" AND (account_subtype = "loan" OR code = "2100")';
            }
        } elseif ($type === 'customer_advance') {
            $sql .= ' AND account_type = "liability" AND (account_subtype = "customer_deposit" OR code = "2050")';
        } elseif ($type === 'other_income') {
            $sql .= ' AND account_type = "revenue" AND (account_subtype = "other_income" OR code = "4900")';
        }
        $sql .= ' ORDER BY code ASC';
        return DB::fetchAll($sql, $params);
    }

    private function validateCreditForType(string $type, int $accountId, int $companyId, ?string $loanLender = null): void
    {
        $acc = DB::fetch('SELECT * FROM accounts WHERE id = ? AND company_id = ? AND is_active = 1', [$accountId, $companyId]);
        if (!$acc) {
            throw new AppException('Credit account not found', 422);
        }
        if ($type === 'loan_received' && (string) ($acc['account_subtype'] ?? '') === 'ap') {
            throw new AppException('Loans must not credit Accounts Payable. Use Loans Payable or Due to Owner.', 422);
        }
        if ($type === 'loan_received' && (string) ($acc['account_type'] ?? '') === 'equity') {
            throw new AppException('A loan is a liability, not owner equity. Use Owner Capital for contributions.', 422);
        }
        $child = DB::fetch('SELECT id FROM accounts WHERE parent_id = ? LIMIT 1', [$accountId]);
        if ($child) {
            throw new AppException('Select a postable leaf account, not a parent header', 422);
        }
        $eligible = array_column($this->eligibleCreditAccounts($type, $loanLender), 'id');
        if (!in_array($accountId, array_map('intval', $eligible), true)) {
            throw new AppException('Credit account does not match receipt type', 422);
        }
        if ($type === 'other_gl') {
            $this->assertAccountAllowedForOtherGl($accountId, $companyId);
        }
    }

    private function assertAccountAllowedForOtherGl(int $accountId, int $companyId): void
    {
        $acc = DB::fetch(
            'SELECT account_type, account_subtype, code FROM accounts WHERE id = ? AND company_id = ? AND is_active = 1',
            [$accountId, $companyId]
        );
        if (!$acc || !in_array($acc['account_type'], ['equity', 'liability', 'revenue'], true)) {
            throw new AppException('Other receipt credit must be equity, liability, or revenue (not asset or expense)', 422);
        }
        if ((string) ($acc['code'] ?? '') === '4000' || (string) ($acc['account_subtype'] ?? '') === 'revenue') {
            throw new AppException('Cannot credit Sales Revenue (4000). Choose a specific equity, liability, or other income account.', 422);
        }
        if ((string) ($acc['account_subtype'] ?? '') === 'ap') {
            throw new AppException('Supplier refunds must use receipt type “Supplier refund”, not Other G/L.', 422);
        }
    }
}
