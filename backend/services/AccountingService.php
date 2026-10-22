<?php

class AccountingService
{
    public const MONEY_SUBTYPES = ['cash', 'bank', 'mobile', 'card', 'wallet'];

    /** Leaf GL accounts required for posting (matches seed.php COA). */
    public const CORE_GL_SUBTYPES = ['cash', 'bank', 'ar', 'inventory', 'ap', 'equity', 'revenue', 'sales_returns', 'cogs', 'opex'];

    public static function ensureMoneyGlAccounts(?int $companyId = null): void
    {
        static $done = [];
        $cid = $companyId ?? Context::companyId();
        if ($cid <= 0 || !empty($done[$cid])) {
            return;
        }
        $done[$cid] = true;
        $defs = [
            ['1030', 'Mobile Money', 'asset', 'mobile', null],
            ['1031', 'EVC Plus', 'asset', 'mobile', '1030'],
            ['1032', 'Zaad', 'asset', 'mobile', '1030'],
            ['1033', 'Sahal', 'asset', 'mobile', '1030'],
            ['1040', 'Card & Digital', 'asset', 'card', null],
            ['1041', 'Card Receivables', 'asset', 'card', '1040'],
            ['1051', 'Digital Wallet', 'asset', 'wallet', '1040'],
        ];
        foreach ($defs as $d) {
            $existing = DB::fetch('SELECT id, parent_id FROM accounts WHERE company_id = ? AND code = ?', [$cid, $d[0]]);
            $parentId = null;
            if ($d[4]) {
                $parent = DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND code = ?', [$cid, $d[4]]);
                $parentId = $parent['id'] ?? null;
            }
            if ($existing) {
                if ($parentId && empty($existing['parent_id'])) {
                    DB::update('accounts', ['parent_id' => $parentId], 'id = ?', [(int) $existing['id']]);
                }
                continue;
            }
            DB::insert('accounts', [
                'company_id' => $cid,
                'parent_id' => $parentId,
                'code' => $d[0],
                'name' => $d[1],
                'account_type' => $d[2],
                'account_subtype' => $d[3],
                'is_system' => 1,
                'is_active' => 1,
            ]);
        }
    }

    /** Ensures standard system COA rows exist (inventory, equity, COGS, etc.). */
    public static function ensureCoreGlAccounts(?int $companyId = null, bool $force = false): void
    {
        static $done = [];
        $cid = $companyId ?? Context::companyId();
        if ($cid <= 0) {
            return;
        }
        if ($force) {
            unset($done[$cid]);
        }
        if (!empty($done[$cid])) {
            return;
        }
        $done[$cid] = true;
        $defs = [
            ['1000', 'Cash on Hand', 'asset', 'cash'],
            ['1010', 'Bank', 'asset', 'bank'],
            ['1100', 'Accounts Receivable', 'asset', 'ar'],
            ['1200', 'Inventory Asset', 'asset', 'inventory'],
            ['2000', 'Accounts Payable', 'liability', 'ap'],
            ['2150', 'VAT / Sales Tax Payable', 'liability', 'tax'],
            ['3000', 'Owner Equity', 'equity', 'equity'],
            ['4000', 'Sales Revenue', 'revenue', 'revenue'],
            ['4100', 'Sales Returns', 'revenue', 'sales_returns'],
            ['5000', 'Cost of Goods Sold', 'expense', 'cogs'],
            ['6000', 'Operating Expenses', 'expense', 'opex'],
        ];
        foreach ($defs as $d) {
            self::ensurePostableSubtypeAccount($cid, $d[0], $d[1], $d[2], $d[3]);
        }
    }

    /** One leaf GL account per subtype (posting targets for journals). */
    private static function ensurePostableSubtypeAccount(
        int $companyId,
        string $code,
        string $name,
        string $accountType,
        string $subtype
    ): void {
        $postable = DB::fetch(
            'SELECT a.id FROM accounts a
             WHERE a.company_id = ? AND a.account_subtype = ? AND a.is_active = 1
               AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
             LIMIT 1',
            [$companyId, $subtype]
        );
        if ($postable) {
            return;
        }
        $inactiveLeaf = DB::fetch(
            'SELECT a.id FROM accounts a
             WHERE a.company_id = ? AND a.account_subtype = ?
               AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
             ORDER BY a.id ASC LIMIT 1',
            [$companyId, $subtype]
        );
        if ($inactiveLeaf) {
            DB::update('accounts', [
                'is_system' => 1,
                'is_active' => 1,
                'account_type' => $accountType,
                'name' => $name,
            ], 'id = ?', [(int) $inactiveLeaf['id']]);
            return;
        }
        $byCode = DB::fetch(
            'SELECT id, account_subtype FROM accounts WHERE company_id = ? AND code = ?',
            [$companyId, $code]
        );
        if ($byCode) {
            $hasChild = DB::fetch('SELECT id FROM accounts WHERE parent_id = ? LIMIT 1', [(int) $byCode['id']]);
            if (!$hasChild) {
                DB::update('accounts', [
                    'account_subtype' => $subtype,
                    'account_type' => $accountType,
                    'name' => $name,
                    'is_system' => 1,
                    'is_active' => 1,
                ], 'id = ?', [(int) $byCode['id']]);
                return;
            }
            self::insertPostableLeafUnder($companyId, (int) $byCode['id'], $code, $name, $accountType, $subtype);
            return;
        }
        DB::insert('accounts', [
            'company_id' => $companyId,
            'code' => $code,
            'name' => $name,
            'account_type' => $accountType,
            'account_subtype' => $subtype,
            'is_system' => 1,
            'is_active' => 1,
        ]);
    }

    private static function insertPostableLeafUnder(
        int $companyId,
        int $parentId,
        string $parentCode,
        string $name,
        string $accountType,
        string $subtype
    ): void {
        for ($n = 1; $n <= 99; $n++) {
            $code = $parentCode . '-' . str_pad((string) $n, 2, '0', STR_PAD_LEFT);
            if (DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND code = ?', [$companyId, $code])) {
                continue;
            }
            DB::insert('accounts', [
                'company_id' => $companyId,
                'parent_id' => $parentId,
                'code' => $code,
                'name' => $name,
                'account_type' => $accountType,
                'account_subtype' => $subtype,
                'is_system' => 1,
                'is_active' => 1,
            ]);
            return;
        }
    }

    public static function isPostableMoneyGl(array $row): bool
    {
        if (($row['account_type'] ?? '') !== 'asset' || (int) ($row['is_active'] ?? 0) !== 1) {
            return false;
        }
        if (!in_array($row['account_subtype'] ?? '', self::MONEY_SUBTYPES, true)) {
            return false;
        }
        $child = DB::fetch('SELECT id FROM accounts WHERE parent_id = ? LIMIT 1', [(int) $row['id']]);
        return !$child;
    }

    public function accountBySubtype(int $companyId, string $subtype): array
    {
        if (in_array($subtype, self::MONEY_SUBTYPES, true)) {
            self::ensureCoreGlAccounts($companyId);
            self::ensureMoneyGlAccounts($companyId);
        } elseif (in_array($subtype, self::CORE_GL_SUBTYPES, true)) {
            self::ensureCoreGlAccounts($companyId);
        }
        $row = DB::fetch(
            'SELECT a.* FROM accounts a
             WHERE a.company_id = ? AND a.account_subtype = ? AND a.is_active = 1
               AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
             ORDER BY a.code ASC LIMIT 1',
            [$companyId, $subtype]
        );
        if (!$row && in_array($subtype, self::CORE_GL_SUBTYPES, true)) {
            self::ensureCoreGlAccounts($companyId, true);
            $row = DB::fetch(
                'SELECT a.* FROM accounts a
                 WHERE a.company_id = ? AND a.account_subtype = ? AND a.is_active = 1
                   AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
                 ORDER BY a.code ASC LIMIT 1',
                [$companyId, $subtype]
            );
        }
        if (!$row) {
            throw new AppException(
                'Missing system account: ' . $subtype
                . '. Open Accounting → Chart of accounts or ask an admin to restore system accounts.',
                500
            );
        }
        return $row;
    }

    public function paymentAccount(int $companyId, int $accountId): array
    {
        $row = DB::fetch(
            'SELECT * FROM accounts WHERE id = ? AND company_id = ? AND is_active = 1',
            [$accountId, $companyId]
        );
        if (!$row || !self::isPostableMoneyGl($row)) {
            throw new AppException('Payment must post to a cash, bank, or mobile-money asset account', 422);
        }
        return $row;
    }

    public function postJournal(array $header, array $lines): int
    {
        $debit = 0.0;
        $credit = 0.0;
        foreach ($lines as $line) {
            $debit += (float) ($line['debit'] ?? 0);
            $credit += (float) ($line['credit'] ?? 0);
        }
        if (Money::cmp($debit, $credit) !== 0) {
            throw new AppException('Journal is not balanced', 422, [
                'debit' => $debit,
                'credit' => $credit,
            ]);
        }
        if ($debit <= 0) {
            throw new AppException('Journal has no amounts', 422);
        }
        JournalPostingGuard::ensureSchema();
        return DB::transaction(function () use ($header, $lines, $debit, $credit) {
            $companyId = (int) $header['company_id'];
            $refType = isset($header['reference_type']) ? (string) $header['reference_type'] : '';
            $refId = (int) ($header['reference_id'] ?? 0);
            if (JournalPostingGuard::isIdempotentSource($refType) && $refId > 0) {
                $existing = JournalPostingGuard::findPostedSourceJournal($companyId, $refType, $refId, true);
                if ($existing) {
                    return (int) $existing['id'];
                }
            }
            if ($refType === 'journal_reversal' && $refId > 0) {
                $existing = DB::fetch(
                    'SELECT id FROM journal_entries
                     WHERE company_id = ? AND reference_type = "journal_reversal" AND reference_id = ? AND status = "posted"
                     FOR UPDATE',
                    [$companyId, $refId]
                );
                if ($existing) {
                    return (int) $existing['id'];
                }
            }
            $no = $header['entry_no'] ?? DocumentNumber::next($companyId, 'JE', 'JE-');
            try {
                $id = DB::insert('journal_entries', [
                'company_id' => $companyId,
                'branch_id' => $header['branch_id'] ?? null,
                'entry_no' => $no,
                'entry_date' => $header['entry_date'] ?? date('Y-m-d'),
                'reference_type' => $header['reference_type'] ?? null,
                'reference_id' => $header['reference_id'] ?? null,
                'reference_no' => $header['reference_no'] ?? null,
                'memo' => $header['memo'] ?? null,
                'status' => 'posted',
                'total_debit' => Money::round($debit),
                'total_credit' => Money::round($credit),
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
                'created_by' => Context::userId(),
                ]);
            } catch (PDOException $e) {
                $mapped = JournalPostingGuard::translateDuplicateIndex($e);
                if ($mapped && JournalPostingGuard::isIdempotentSource($refType) && $refId > 0) {
                    $existing = JournalPostingGuard::findPostedSourceJournal($companyId, $refType, $refId, true);
                    if ($existing) {
                        return (int) $existing['id'];
                    }
                }
                throw $mapped ?? $e;
            }
            foreach ($lines as $line) {
                if ((float) ($line['debit'] ?? 0) == 0.0 && (float) ($line['credit'] ?? 0) == 0.0) {
                    continue;
                }
                $acctId = (int) ($line['account_id'] ?? 0);
                if ($acctId <= 0) {
                    throw new AppException('Journal line is missing a GL account', 422);
                }
                $acct = DB::fetch(
                    'SELECT id FROM accounts WHERE id = ? AND company_id = ? AND is_active = 1',
                    [$acctId, $companyId]
                );
                if (!$acct) {
                    throw new AppException(
                        'Invalid GL account (id ' . $acctId . '). Re-save the money wallet with a valid Cash/Bank/Mobile GL account.',
                        422
                    );
                }
                DB::insert('journal_lines', [
                    'journal_entry_id' => $id,
                    'account_id' => $acctId,
                    'description' => $line['description'] ?? ($header['memo'] ?? null),
                    'debit' => Money::round($line['debit'] ?? 0),
                    'credit' => Money::round($line['credit'] ?? 0),
                ]);
            }
            AuditService::log('POST', 'journal_entry', $id, null, ['entry_no' => $no]);
            return $id;
        });
    }

    public function reverseJournal(int $journalId, string $reason = 'Reversal', bool $syncDocument = true): int
    {
        return DB::transaction(function () use ($journalId, $reason, $syncDocument) {
            $je = DB::fetch('SELECT * FROM journal_entries WHERE id = ? FOR UPDATE', [$journalId]);
            if (!$je) {
                throw new AppException('Journal not found', 404);
            }
            if ($je['status'] !== 'posted') {
                if (!empty($je['reversed_by_id'])) {
                    return (int) $je['reversed_by_id'];
                }
                throw new AppException('Only posted journals can be reversed', 422);
            }
            if (!empty($je['reversed_by_id'])) {
                return (int) $je['reversed_by_id'];
            }
            $existingRev = DB::fetch(
                'SELECT id FROM journal_entries
                 WHERE company_id = ? AND reference_type = "journal_reversal" AND reference_id = ? AND status = "posted"
                 FOR UPDATE',
                [(int) $je['company_id'], $journalId]
            );
            if ($existingRev) {
                DB::update('journal_entries', [
                    'status' => 'void',
                    'reversed_by_id' => (int) $existingRev['id'],
                ], 'id = ?', [$journalId]);
                return (int) $existingRev['id'];
            }
            $lines = DB::fetchAll('SELECT * FROM journal_lines WHERE journal_entry_id = ?', [$journalId]);
            $revLines = [];
            foreach ($lines as $line) {
                $revLines[] = [
                    'account_id' => $line['account_id'],
                    'description' => 'Reversal of ' . $je['entry_no'],
                    'debit' => $line['credit'],
                    'credit' => $line['debit'],
                ];
            }
            $newId = $this->postJournal([
                'company_id' => $je['company_id'],
                'branch_id' => $je['branch_id'],
                'entry_date' => $je['entry_date'] ?: date('Y-m-d'),
                'reference_type' => 'journal_reversal',
                'reference_id' => $journalId,
                'reference_no' => $je['entry_no'],
                'memo' => $reason,
            ], $revLines);
            DB::update('journal_entries', [
                'status' => 'void',
                'reversed_by_id' => $newId,
            ], 'id = ?', [$journalId]);
            AuditService::log('VOID', 'journal_entry', $journalId);
            if ($syncDocument) {
                $this->syncDocumentAfterJournalVoid($je);
            }
            return $newId;
        });
    }

    public function reverseIfPosted(?int $journalId, string $reason = 'Reversal'): ?int
    {
        if (!$journalId) {
            return null;
        }
        $je = DB::fetch('SELECT * FROM journal_entries WHERE id = ?', [$journalId]);
        if (!$je || $je['status'] !== 'posted') {
            return null;
        }
        return $this->reverseJournal((int) $journalId, $reason, false);
    }

    public function ensureJournalLink(string $table): void
    {
        static $done = [];
        if (!empty($done[$table])) {
            return;
        }
        $col = DB::fetch('SHOW COLUMNS FROM `' . $table . "` LIKE 'journal_entry_id'");
        if (!$col) {
            DB::execute('ALTER TABLE `' . $table . '` ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL');
        }
        $done[$table] = true;
    }

    /**
     * Opening / migration stock that hit inventory_transactions but had no bill
     * (product import, CSV import, manual opening qty on new product).
     * Dr Inventory · Cr Equity — same economic intent as opening purchase to equity.
     */
    public function postOpeningInventoryJournal(
        int $companyId,
        string $referenceType,
        int $referenceId,
        string $referenceNo,
        float $amount,
        string $entryDate,
        string $memo
    ): int {
        $amount = Money::round($amount);
        if ($amount <= 0 || $referenceId <= 0) {
            return 0;
        }
        if (!JournalPostingGuard::isIdempotentSource($referenceType)) {
            throw new AppException('Unsupported opening inventory reference type', 422);
        }
        $invAcc = $this->accountBySubtype($companyId, 'inventory');
        $equityAcc = $this->accountBySubtype($companyId, 'equity');
        return $this->postJournal([
            'company_id' => $companyId,
            'branch_id' => Context::branchId(),
            'entry_date' => $entryDate ?: date('Y-m-d'),
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'reference_no' => $referenceNo,
            'memo' => $memo,
        ], [
            ['account_id' => $invAcc['id'], 'debit' => $amount, 'credit' => 0, 'description' => 'Opening inventory'],
            ['account_id' => $equityAcc['id'], 'debit' => 0, 'credit' => $amount, 'description' => 'Opening balance equity'],
        ]);
    }

    public function postStockAdjustment(array $adj): int
    {
        $cid = (int) $adj['company_id'];
        $invAcc = $this->accountBySubtype($cid, 'inventory');
        $cogsAcc = $this->accountBySubtype($cid, 'cogs');
        $increase = 0.0;
        $decrease = 0.0;
        foreach ($adj['items'] ?? [] as $item) {
            $diff = (float) ($item['qty_diff'] ?? 0);
            $cost = (float) ($item['unit_cost'] ?? 0);
            $value = abs($diff) * $cost;
            if ($diff > 0.0001) {
                $increase += $value;
            } elseif ($diff < -0.0001) {
                $decrease += $value;
            }
        }
        $increase = Money::round($increase);
        $decrease = Money::round($decrease);
        if ($increase < 0.0001 && $decrease < 0.0001) {
            return 0;
        }
        $lines = [];
        if ($increase > 0) {
            // Count increases are inventory found — do NOT credit COGS (that fake-inflates profit).
            $gainAcc = $this->accountBySubtype($cid, 'equity');
            $lines[] = ['account_id' => $invAcc['id'], 'debit' => $increase, 'credit' => 0, 'description' => 'Stock found / increase'];
            $lines[] = ['account_id' => $gainAcc['id'], 'debit' => 0, 'credit' => $increase, 'description' => 'Inventory count gain'];
        }
        if ($decrease > 0) {
            $lines[] = ['account_id' => $cogsAcc['id'], 'debit' => $decrease, 'credit' => 0, 'description' => 'Stock shrinkage'];
            $lines[] = ['account_id' => $invAcc['id'], 'debit' => 0, 'credit' => $decrease, 'description' => 'Inventory write-off'];
        }
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $adj['branch_id'] ?? null,
            'entry_date' => $adj['adjustment_date'] ?? date('Y-m-d'),
            'reference_type' => 'stock_adjustment',
            'reference_id' => $adj['id'] ?? null,
            'reference_no' => $adj['adjustment_no'] ?? null,
            'memo' => 'Stock adjustment ' . ($adj['adjustment_no'] ?? '') . ($adj['reason'] ? ' · ' . $adj['reason'] : ''),
        ], $lines);
    }

    private function syncDocumentAfterJournalVoid(array $je): void
    {
        $type = (string) ($je['reference_type'] ?? '');
        $id = (int) ($je['reference_id'] ?? 0);
        if ($id <= 0) {
            return;
        }
        $tables = [
            'sales_invoice' => 'sales_invoices',
            'purchase_invoice' => 'purchase_invoices',
            'expense' => 'expenses',
            'payment' => 'payments',
            'sales_return' => 'sales_returns',
            'purchase_return' => 'purchase_returns',
            'stock_adjustment' => 'stock_adjustments',
        ];
        if (!isset($tables[$type])) {
            return;
        }
        $table = $tables[$type];
        $doc = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ?', [$id]);
        if (!$doc || ($doc['status'] ?? '') === 'void') {
            return;
        }
        if ($type === 'payment') {
            (new PaymentService())->unallocate((int) $id);
        }
        if ($type === 'sales_invoice') {
            (new SalesService())->undoMoneyStockAndPaymentsForInvoice(
                $id,
                'Journal reversed ' . (string) ($je['entry_no'] ?? '')
            );
        }
        $voidPatch = ['status' => 'void'];
        if ($type === 'sales_invoice') {
            $voidPatch['paid_amount'] = 0;
        }
        DB::update($table, $voidPatch, 'id = ?', [$id]);
        if (!empty($doc['customer_id'])) {
            (new PaymentService())->refreshCustomerBalance((int) $doc['customer_id']);
        }
        if (!empty($doc['supplier_id'])) {
            (new PaymentService())->refreshSupplierBalance((int) $doc['supplier_id']);
        }
        AuditService::log('VOID', $type, $id, $doc, ['status' => 'void', 'via' => 'journal_reversal']);
    }

    public function postPurchaseInvoice(array $invoice, bool $opening = false): int
    {
        $dr = $this->accountBySubtype((int) $invoice['company_id'], $opening ? 'equity' : 'inventory');
        $ap = $this->accountBySubtype((int) $invoice['company_id'], 'ap');
        return $this->postJournal([
            'company_id' => $invoice['company_id'],
            'branch_id' => $invoice['branch_id'],
            'entry_date' => $invoice['invoice_date'],
            'reference_type' => 'purchase_invoice',
            'reference_id' => $invoice['id'],
            'reference_no' => $invoice['invoice_no'],
            'memo' => ($opening ? 'Opening AP ' : 'Purchase invoice ') . $invoice['invoice_no'],
        ], [
            ['account_id' => $dr['id'], 'debit' => $invoice['total_amount'], 'credit' => 0],
            ['account_id' => $ap['id'], 'debit' => 0, 'credit' => $invoice['total_amount']],
        ]);
    }

    private function taxPayableAccount(int $companyId): ?array
    {
        self::ensureCoreGlAccounts($companyId);
        $row = DB::fetch(
            'SELECT * FROM accounts WHERE company_id = ? AND is_active = 1 AND account_type = "liability"
             AND (
               account_subtype = "tax"
               OR code IN ("2150", "2105")
               OR (name LIKE "%Tax Payable%" OR name LIKE "%VAT Payable%" OR name LIKE "%Sales Tax%")
             )
             AND account_subtype NOT IN ("loan", "deposit", "ap")
             AND code NOT IN ("2100", "2110", "2000")
             AND name NOT LIKE "%Loan%"
             ORDER BY (account_subtype = "tax") DESC, (code = "2150") DESC, id ASC LIMIT 1',
            [$companyId]
        );

        return $row ?: null;
    }

    public function postSalesInvoice(
        array $invoice,
        bool $cash,
        float $cogs,
        bool $opening = false,
        ?float $cashCollected = null,
        int $cashGlAccountId = 0
    ): int {
        $cid = (int) $invoice['company_id'];
        self::ensureCoreGlAccounts($cid);
        $rev = $this->accountBySubtype($cid, $opening ? 'equity' : 'revenue');
        $cogsAcc = $this->accountBySubtype($cid, 'cogs');
        $invAcc = $this->accountBySubtype($cid, 'inventory');
        $total = Money::round((float) ($invoice['total_amount'] ?? 0));
        $taxAmt = Money::round((float) ($invoice['tax_amount'] ?? 0));
        $revenue = Money::round(max(0, $total - $taxAmt));
        $refLabel = ($opening ? 'Opening AR ' : 'Sales ') . $invoice['invoice_no'];
        if (!$cash) {
            $drAcc = $this->accountBySubtype($cid, 'ar');
            $lines = [
                ['account_id' => $drAcc['id'], 'debit' => $total, 'credit' => 0, 'description' => $refLabel],
            ];
        } else {
            $paid = $cashCollected !== null && $cashCollected > 0
                ? Money::round(min($cashCollected, $total))
                : $total;
            $arRemain = Money::round(max(0, $total - $paid));
            $cashAcc = $cashGlAccountId > 0
                ? ['id' => $cashGlAccountId]
                : $this->accountBySubtype($cid, 'cash');
            if ($arRemain > 0.0001) {
                $arAcc = $this->accountBySubtype($cid, 'ar');
                $lines = [
                    ['account_id' => $cashAcc['id'], 'debit' => $paid, 'credit' => 0, 'description' => 'Cash collected · ' . $invoice['invoice_no']],
                    ['account_id' => $arAcc['id'], 'debit' => $arRemain, 'credit' => 0, 'description' => 'Sales on account · ' . $invoice['invoice_no']],
                ];
            } else {
                $lines = [
                    ['account_id' => $cashAcc['id'], 'debit' => $total, 'credit' => 0, 'description' => $refLabel],
                ];
            }
        }
        $lines[] = ['account_id' => $rev['id'], 'debit' => 0, 'credit' => $revenue > 0 ? $revenue : $total, 'description' => $opening ? 'Opening balance equity' : 'Revenue'];
        if ($taxAmt > 0.0001) {
            $taxAcc = $this->taxPayableAccount($cid);
            if ($taxAcc) {
                $lines[] = ['account_id' => (int) $taxAcc['id'], 'debit' => 0, 'credit' => $taxAmt, 'description' => 'Sales tax'];
            } elseif ($revenue > 0 && $revenue + 0.0001 < $total) {
                $revIdx = count($lines) - 1;
                $lines[$revIdx]['credit'] = Money::round((float) $lines[$revIdx]['credit'] + $taxAmt);
            }
        }
        if ($cogs > 0) {
            $lines[] = ['account_id' => $cogsAcc['id'], 'debit' => $cogs, 'credit' => 0, 'description' => 'COGS'];
            $lines[] = ['account_id' => $invAcc['id'], 'debit' => 0, 'credit' => $cogs, 'description' => 'Inventory'];
        }
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $invoice['branch_id'],
            'entry_date' => $invoice['invoice_date'],
            'reference_type' => 'sales_invoice',
            'reference_id' => $invoice['id'],
            'reference_no' => $invoice['invoice_no'],
            'memo' => 'Sales invoice ' . $invoice['invoice_no'],
        ], $lines);
    }

    public function postPayment(array $payment): int
    {
        $cid = (int) $payment['company_id'];
        $cash = !empty($payment['account_id'])
            ? $this->paymentAccount($cid, (int) $payment['account_id'])
            : $this->accountBySubtype($cid, $payment['method_subtype'] ?? 'cash');
        if ($payment['party_type'] === 'customer') {
            $ar = $this->accountBySubtype($cid, 'ar');
            $lines = [
                ['account_id' => $cash['id'], 'debit' => $payment['amount'], 'credit' => 0],
                ['account_id' => $ar['id'], 'debit' => 0, 'credit' => $payment['amount']],
            ];
        } else {
            $ap = $this->accountBySubtype($cid, 'ap');
            $lines = [
                ['account_id' => $ap['id'], 'debit' => $payment['amount'], 'credit' => 0],
                ['account_id' => $cash['id'], 'debit' => 0, 'credit' => $payment['amount']],
            ];
        }
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $payment['branch_id'],
            'entry_date' => $payment['payment_date'],
            'reference_type' => 'payment',
            'reference_id' => $payment['id'],
            'reference_no' => $payment['payment_no'],
            'memo' => 'Payment ' . $payment['payment_no'],
        ], $lines);
    }

    /**
     * Old-book payment import: clear AR/AP without moving cash or the money wallet
     * (the cash was already in the past; only the subledger is being migrated).
     */
    public function postHistoricalPayment(array $payment): int
    {
        $cid = (int) $payment['company_id'];
        $equity = $this->accountBySubtype($cid, 'equity');
        if ($payment['party_type'] === 'customer') {
            $ar = $this->accountBySubtype($cid, 'ar');
            $lines = [
                ['account_id' => $equity['id'], 'debit' => $payment['amount'], 'credit' => 0, 'description' => 'Historical AR settlement'],
                ['account_id' => $ar['id'], 'debit' => 0, 'credit' => $payment['amount'], 'description' => 'Historical payment import'],
            ];
        } else {
            $ap = $this->accountBySubtype($cid, 'ap');
            $lines = [
                ['account_id' => $ap['id'], 'debit' => $payment['amount'], 'credit' => 0, 'description' => 'Historical AP settlement'],
                ['account_id' => $equity['id'], 'debit' => 0, 'credit' => $payment['amount'], 'description' => 'Historical payment import'],
            ];
        }
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $payment['branch_id'],
            'entry_date' => $payment['payment_date'],
            'reference_type' => 'payment',
            'reference_id' => $payment['id'],
            'reference_no' => $payment['payment_no'],
            'memo' => 'Historical payment ' . $payment['payment_no'],
        ], $lines);
    }

    public function postOtherReceipt(array $receipt): int
    {
        $cid = (int) $receipt['company_id'];
        $ma = (new MoneyAccountService())->get((int) $receipt['money_account_id']);
        $cashGlId = (int) $ma['gl_account_id'];
        if ($cashGlId <= 0) {
            throw new AppException('Money account has no linked G/L account', 422);
        }
        $creditId = (int) $receipt['credit_account_id'];
        $amount = Money::round((float) ($receipt['amount'] ?? 0));
        $memo = $receipt['description'] ?? ('Other receipt ' . ($receipt['receipt_no'] ?? ''));
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $receipt['branch_id'],
            'entry_date' => $receipt['receipt_date'],
            'reference_type' => 'other_receipt',
            'reference_id' => $receipt['id'],
            'reference_no' => $receipt['receipt_no'],
            'memo' => $memo,
        ], [
            ['account_id' => $cashGlId, 'debit' => $amount, 'credit' => 0],
            ['account_id' => $creditId, 'debit' => 0, 'credit' => $amount],
        ]);
    }

    public function postExpense(array $expense): int
    {
        $cid = (int) $expense['company_id'];
        $cashSubtype = 'cash';
        if (!empty($expense['payment_method_id'])) {
            $method = DB::fetch('SELECT * FROM payment_methods WHERE id = ?', [(int) $expense['payment_method_id']]);
            if ($method && in_array($method['method_type'], ['bank', 'card', 'mobile'], true)) {
                $cashSubtype = 'bank';
            }
        }
        $cash = $this->accountBySubtype($cid, $cashSubtype);
        if (!empty($expense['money_account_id'])) {
            $ma = (new MoneyAccountService())->get((int) $expense['money_account_id']);
            $cash = ['id' => $ma['gl_account_id']];
        }
        return $this->postJournal([
            'company_id' => $cid,
            'branch_id' => $expense['branch_id'],
            'entry_date' => $expense['expense_date'],
            'reference_type' => 'expense',
            'reference_id' => $expense['id'],
            'reference_no' => $expense['expense_no'],
            'memo' => $expense['description'] ?? 'Expense',
        ], [
            ['account_id' => $expense['account_id'], 'debit' => $expense['amount'], 'credit' => 0],
            ['account_id' => $cash['id'], 'debit' => 0, 'credit' => $expense['amount']],
        ]);
    }

    public function assertNotPosted(array $doc, string $label = 'Document'): void
    {
        $st = (string) ($doc['status'] ?? '');
        if ($st === 'void') {
            throw new AppException($label . ' is voided. Create a new document if needed.', 422);
        }
        if (in_array($st, ['posted', 'paid', 'partial'], true)) {
            throw new AppException($label . ' is already posted to the books. Use Reverse books to undo the journal posting.', 422);
        }
    }
}
