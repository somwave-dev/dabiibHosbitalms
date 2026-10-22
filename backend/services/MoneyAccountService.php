<?php

class MoneyAccountService
{
    private AccountingService $accounting;

    public function __construct()
    {
        $this->accounting = new AccountingService();
        self::ensureSchema();
    }

    // ---------------------------------------------------------------------
    // ONE CENTRAL BALANCE POLICY for the money ledger (the ledger is the truth).
    //
    // A money_account_txns row moves money when its DOCUMENT is alive:
    //   payments.status = 'posted', sales invoice not void, expense not void,
    //   money transfer not void. `*_void` rows are pure reversals of an already
    //   voided document, so they must never move money again.
    //
    // A row's DATE never cancels its effect: money that really left or entered a
    // wallet must always be counted, otherwise the wallet KPI would disagree with
    // the GL account that received the same posting. Every consumer therefore reads
    // the same figure:
    //
    //     balance(asOfDate) = opening_balance + SUM(effect of every row <= asOfDate)
    //
    // money_accounts.opening_date is the CUT-OVER of the manual opening balance: the
    // column counts once, on/after that date, and only while the wallet has no
    // explicit txn_type='opening' row. Rows dated before it are NOT deleted, hidden
    // or zeroed — they keep their effect, are listed on the statement like any other
    // movement, and are only totalled in `pre_opening` so the wallet's opening
    // balance can still be entered when it is genuinely missing (a wallet cannot
    // really have paid out money it never received).
    //
    // Never SUM(money_account_txns.amount) for a financial figure: use
    // balanceEffectSql() in SQL and effectOf() in PHP.
    // ---------------------------------------------------------------------
    public const NEUTRAL_REF_TYPES = [
        'payment_void',
        'expense_void',
        'sales_invoice_void',
        'sales_invoice_vat_adj_void',
        'sales_void',
        'money_transfer_void',
        'other_receipt_void',
        'journal_reversal',
    ];

    /** SQL effect (+in / −out) of one ledger row. Joins from balanceEffectJoins() are required. */
    public static function balanceEffectSql(string $t = 'mat'): string
    {
        $neutral = "'" . implode("','", self::NEUTRAL_REF_TYPES) . "'";

        return "CASE
            WHEN {$t}.reference_type IN ({$neutral}) THEN 0
            WHEN {$t}.reference_type = 'payment' AND COALESCE(p_st.status, '') = 'posted' AND {$t}.txn_type = 'in' THEN {$t}.amount
            WHEN {$t}.reference_type = 'payment' AND COALESCE(p_st.status, '') = 'posted' AND {$t}.txn_type = 'out' THEN -{$t}.amount
            WHEN {$t}.reference_type = 'payment' THEN 0
            WHEN {$t}.reference_type = 'money_transfer' AND COALESCE(mt_st.status, 'posted') = 'void' THEN 0
            WHEN {$t}.reference_type = 'money_transfer' AND {$t}.txn_type = 'transfer_in' THEN {$t}.amount
            WHEN {$t}.reference_type = 'money_transfer' THEN -{$t}.amount
            WHEN {$t}.reference_type IN ('sales_invoice','sales') AND COALESCE(si_st.status, '') IN ('void','draft') THEN 0
            WHEN {$t}.reference_type IN ('sales_invoice','sales') AND {$t}.txn_type = 'in' THEN {$t}.amount
            WHEN {$t}.reference_type IN ('sales_invoice','sales') THEN 0
            WHEN {$t}.reference_type = 'sales_invoice_vat_adj' AND {$t}.txn_type = 'in' THEN {$t}.amount
            WHEN {$t}.reference_type = 'expense' AND COALESCE(ex_st.status, '') = 'void' THEN 0
            WHEN {$t}.reference_type = 'expense' THEN -{$t}.amount
            WHEN {$t}.reference_type = 'other_receipt' AND COALESCE(or_st.status, '') = 'void' THEN 0
            WHEN {$t}.reference_type = 'other_receipt' AND {$t}.txn_type = 'in' THEN {$t}.amount
            WHEN {$t}.reference_type = 'other_receipt' THEN 0
            WHEN {$t}.txn_type = 'opening' THEN {$t}.amount
            WHEN {$t}.txn_type = 'in' THEN {$t}.amount
            WHEN {$t}.txn_type = 'out' THEN -{$t}.amount
            WHEN {$t}.txn_type = 'transfer_in' THEN {$t}.amount
            WHEN {$t}.txn_type = 'transfer_out' THEN -{$t}.amount
            ELSE 0
        END";
    }

    /** Document joins the effect policy needs ({$t} = the ledger alias used by the caller). */
    public static function balanceEffectJoins(string $t = 'mat'): string
    {
        return " LEFT JOIN payments p_st ON p_st.id = {$t}.reference_id AND {$t}.reference_type = 'payment'"
            . " LEFT JOIN sales_invoices si_st ON si_st.id = {$t}.reference_id AND {$t}.reference_type IN ('sales_invoice','sales')"
            . " LEFT JOIN expenses ex_st ON ex_st.id = {$t}.reference_id AND {$t}.reference_type = 'expense'"
            . " LEFT JOIN other_receipts or_st ON or_st.id = {$t}.reference_id AND {$t}.reference_type = 'other_receipt'"
            // A transfer is voided by its status, exactly like a payment, so its two ledger
            // rows (and the reversal pair) never move money again once the transfer is void.
            . " LEFT JOIN money_account_transfers mt_st ON mt_st.id = {$t}.reference_id AND {$t}.reference_type IN ('money_transfer','money_transfer_void')";
    }

    /** Ledger table + policy joins, ready for a query that aliases the ledger as {$t}. */
    public static function ledgerSql(string $t = 'mat'): string
    {
        return "money_account_txns {$t}" . self::balanceEffectJoins($t);
    }

    /** Document status of the row (needs the same joins as the effect expression). */
    public static function docStatusSql(string $t = 'mat'): string
    {
        return "CASE WHEN {$t}.reference_type = 'payment' THEN p_st.status
                     WHEN {$t}.reference_type IN ('money_transfer','money_transfer_void') THEN mt_st.status
                     WHEN {$t}.reference_type IN ('sales_invoice','sales') THEN si_st.status
                     WHEN {$t}.reference_type = 'expense' THEN ex_st.status
                     WHEN {$t}.reference_type = 'other_receipt' THEN or_st.status END";
    }

    /**
     * Labels a row as "on/after the account's opening date". This is a WARNING flag
     * only — pre-opening rows keep their effect (the money really moved), they are
     * reported so the user knows the wallet's opening balance still has to be recorded.
     */
    public static function openingGuardSql(string $t = 'mat', string $ma = 'ma'): string
    {
        return "({$ma}.opening_date IS NULL OR {$t}.txn_date >= {$ma}.opening_date)";
    }

    /** Same test in PHP, for rows that already came out of a query. */
    public static function isBeforeOpening(array $row, ?string $openingDate = null): bool
    {
        $open = trim((string) $openingDate);
        $date = trim((string) ($row['txn_date'] ?? ''));
        return $open !== '' && $date !== '' && $date < $open;
    }

    /**
     * PHP mirror of balanceEffectSql(). Accepts a row that already carries
     * `balance_effect` (preferred, straight from SQL) or the raw columns plus
     * `doc_status` / `payment_status`.
     */
    public static function effectOf(array $row): float
    {
        if (array_key_exists('balance_effect', $row) && $row['balance_effect'] !== null && $row['balance_effect'] !== '') {
            return (float) $row['balance_effect'];
        }
        $amt = (float) ($row['amount'] ?? 0);
        $type = strtolower((string) ($row['txn_type'] ?? ''));
        $ref = strtolower((string) ($row['reference_type'] ?? ''));
        $status = strtolower((string) ($row['doc_status'] ?? ($row['payment_status'] ?? '')));

        if (in_array($ref, self::NEUTRAL_REF_TYPES, true)) {
            return 0.0;
        }
        if ($ref === 'payment') {
            return $status === 'posted' ? ($type === 'in' ? $amt : -$amt) : 0.0;
        }
        if ($ref === 'money_transfer') {
            // Voided by the transfer's own status, so both ledger rows (and any reversal
            // pair) stop moving money the moment the transfer is voided.
            if ($status === 'void') {
                return 0.0;
            }
            return $type === 'transfer_in' ? $amt : -$amt;
        }
        if ($ref === 'sales_invoice_vat_adj') {
            return $type === 'in' ? $amt : -$amt;
        }
        if (in_array($ref, ['sales_invoice', 'sales'], true)) {
            return in_array($status, ['void', 'draft'], true) ? 0.0 : ($type === 'in' ? $amt : -$amt);
        }
        if ($ref === 'expense') {
            return $status === 'void' ? 0.0 : -$amt;
        }
        if (in_array($type, ['opening', 'in', 'transfer_in'], true)) {
            return $amt;
        }
        if (in_array($type, ['out', 'transfer_out', 'adjustment'], true)) {
            return -$amt;
        }
        return 0.0;
    }

    /**
     * Why a row moves money or not: live | void | no_effect.
     *
     * A row's DATE is deliberately not part of this test (see the class comment): a
     * movement that really happened is always counted and listed. Rows dated before the
     * account's opening date therefore come back as 'live' too; isBeforeOpening() reports
     * them only as data (the `pre_opening` totals) so the UI can suggest the wallet's real
     * opening balance while editing it — never as a marker on a statement row.
     * `$openingDate` is kept for call-site compatibility.
     */
    public static function effectLabel(array $row, ?string $openingDate = null): string
    {
        $ref = strtolower((string) ($row['reference_type'] ?? ''));
        $status = strtolower((string) ($row['doc_status'] ?? ($row['payment_status'] ?? '')));
        if (in_array($ref, self::NEUTRAL_REF_TYPES, true) || $status === 'void') {
            return 'void';
        }
        if ($ref === 'payment' && $status !== 'posted') {
            return 'void';
        }
        return abs(self::effectOf($row)) < 0.0001 ? 'no_effect' : 'live';
    }

    /** Wallet opening as of a date: opening_balance + effective movement before it. */
    public function openingAsOf(int $id, ?string $date = null): float
    {
        return $this->balanceAt($id, $date, true);
    }

    /** Wallet balance as of a date (every effective movement up to and including it). */
    public function balanceAsOf(int $id, ?string $date = null): float
    {
        return $this->balanceAt($id, $date, false);
    }

    /**
     * LEGACY — kept only for call sites written against the old policy. It is NOT a balance
     * cut-off any more: nothing here cancels a movement, so use it for labelling only. Call
     * attachOpeningStatus() / isBeforeOpening() when you need to flag pre-opening rows.
     */
    public function effectiveStart(int $id, ?string $reportStart = null): ?string
    {
        $acc = DB::fetch(
            'SELECT opening_date FROM money_accounts WHERE id = ? AND company_id = ?',
            [$id, Context::companyId()]
        );
        return self::financialStart($acc['opening_date'] ?? '', $reportStart);
    }

    /**
     * Kept for the call sites written against the old policy: a movement's DATE never
     * cancels its effect, so this is now an alias of balanceEffectSql(). The `$ma`
     * argument (money_accounts alias) is unused on purpose — passing the join is harmless.
     */
    public static function guardedEffectSql(string $t = 'mat', string $ma = 'ma'): string
    {
        return self::balanceEffectSql($t);
    }

    /**
     * LEGACY — MAX(report_start_date, money_accounts.opening_date). Kept for call sites that
     * only need a label; no balance, KPI, statement or report starts here any more, because a
     * movement's DATE never cancels its effect.
     */
    public static function financialStart(?string $openingDate, ?string $reportStart = null): ?string
    {
        $open = trim((string) $openingDate);
        $report = trim((string) $reportStart);
        if ($open === '') {
            return $report === '' ? null : $report;
        }
        if ($report === '') {
            return $open;
        }
        return $open > $report ? $open : $report;
    }

    /**
     * Per-account opening status for the cards and the integrity check: where the wallet's
     * ledger really starts and how much of it sits before the manual opening cut-over.
     * `pre_opening.net < 0` means the wallet paid out money it never received, which is the
     * signature of a missing opening balance.
     */
    public function attachOpeningStatus(array &$row): void
    {
        $cid = Context::companyId();
        $id = (int) ($row['id'] ?? 0);
        $openDate = trim((string) ($row['opening_date'] ?? ''));
        $pre = ['count' => 0, 'in' => 0.0, 'out' => 0.0, 'net' => 0.0, 'from' => null];
        $effSql = self::balanceEffectSql('t');
        if ($id > 0 && $openDate !== '') {
            $r = DB::fetch(
                'SELECT COUNT(*) n, MIN(t.txn_date) d,
                        COALESCE(SUM(CASE WHEN (' . $effSql . ') > 0 THEN (' . $effSql . ') ELSE 0 END), 0) in_t,
                        COALESCE(SUM(CASE WHEN (' . $effSql . ') < 0 THEN -(' . $effSql . ') ELSE 0 END), 0) out_t
                 FROM ' . self::ledgerSql('t') . '
                 WHERE t.company_id = ? AND t.money_account_id = ? AND t.txn_date < ?',
                [$cid, $id, $openDate]
            ) ?: [];
            $pre = [
                'count' => (int) ($r['n'] ?? 0),
                'in' => Money::round((float) ($r['in_t'] ?? 0)),
                'out' => Money::round((float) ($r['out_t'] ?? 0)),
                'net' => Money::round((float) ($r['in_t'] ?? 0) - (float) ($r['out_t'] ?? 0)),
                'from' => !empty($r['d']) ? (string) $r['d'] : null,
            ];
        }
        if ($id > 0) {
            $first = DB::fetch(
                'SELECT MIN(txn_date) d FROM money_account_txns WHERE company_id = ? AND money_account_id = ?',
                [$cid, $id]
            );
            $row['ledger_from'] = !empty($first['d']) ? (string) $first['d'] : ($openDate !== '' ? $openDate : null);
        }
        $row['pre_opening'] = $pre;
    }

    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        OtherReceiptService::ensureSchema();
        if (!DB::fetch("SHOW TABLES LIKE 'money_accounts'")) {
            DB::execute("CREATE TABLE money_accounts (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                company_id BIGINT UNSIGNED NOT NULL,
                branch_id BIGINT UNSIGNED DEFAULT NULL,
                name VARCHAR(120) NOT NULL,
                code VARCHAR(40) NOT NULL,
                account_type ENUM('cash','bank','mobile','wallet','card','other') NOT NULL DEFAULT 'mobile',
                provider VARCHAR(80) DEFAULT NULL,
                account_no VARCHAR(80) DEFAULT NULL,
                holder_name VARCHAR(120) DEFAULT NULL,
                gl_account_id BIGINT UNSIGNED NOT NULL,
                opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
                opening_date DATE DEFAULT NULL,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                notes VARCHAR(255) DEFAULT NULL,
                created_by BIGINT UNSIGNED DEFAULT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_money_accounts_code (company_id, code),
                KEY idx_money_accounts_company (company_id),
                KEY idx_money_accounts_type (account_type),
                KEY idx_money_accounts_gl (gl_account_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        }
        if (!DB::fetch("SHOW TABLES LIKE 'money_account_txns'")) {
            DB::execute("CREATE TABLE money_account_txns (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                company_id BIGINT UNSIGNED NOT NULL,
                money_account_id BIGINT UNSIGNED NOT NULL,
                txn_date DATE NOT NULL,
                txn_type ENUM('opening','in','out','transfer_in','transfer_out','adjustment') NOT NULL,
                amount DECIMAL(18,4) NOT NULL,
                reference_type VARCHAR(40) DEFAULT NULL,
                reference_id BIGINT UNSIGNED DEFAULT NULL,
                reference_no VARCHAR(80) DEFAULT NULL,
                transfer_id BIGINT UNSIGNED DEFAULT NULL,
                journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
                memo VARCHAR(255) DEFAULT NULL,
                created_by BIGINT UNSIGNED DEFAULT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_mat_account_date (money_account_id, txn_date, id),
                KEY idx_mat_company (company_id),
                KEY idx_mat_ref (reference_type, reference_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        }
        if (!DB::fetch("SHOW TABLES LIKE 'money_account_transfers'")) {
            DB::execute("CREATE TABLE money_account_transfers (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                company_id BIGINT UNSIGNED NOT NULL,
                branch_id BIGINT UNSIGNED DEFAULT NULL,
                transfer_no VARCHAR(40) NOT NULL,
                transfer_date DATE NOT NULL,
                from_account_id BIGINT UNSIGNED NOT NULL,
                to_account_id BIGINT UNSIGNED NOT NULL,
                amount DECIMAL(18,4) NOT NULL,
                status ENUM('posted','void') NOT NULL DEFAULT 'posted',
                journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
                notes VARCHAR(255) DEFAULT NULL,
                created_by BIGINT UNSIGNED DEFAULT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_money_xfer_no (company_id, transfer_no),
                KEY idx_money_xfer_company (company_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        }
        self::ensureColumn('payments', 'money_account_id', "BIGINT UNSIGNED NULL AFTER payment_method_id");
        self::ensureColumn('expenses', 'money_account_id', "BIGINT UNSIGNED NULL AFTER payment_method_id");
        if (DB::fetch("SHOW TABLES LIKE 'money_account_txns'")) {
            self::ensureColumn('money_account_txns', 'transfer_id', 'BIGINT UNSIGNED NULL');
            self::ensureColumn('money_account_txns', 'journal_entry_id', 'BIGINT UNSIGNED NULL');
        }
        if (DB::fetch("SHOW TABLES LIKE 'money_account_transfers'")) {
            self::ensureColumn('money_account_transfers', 'journal_entry_id', 'BIGINT UNSIGNED NULL');
        }
        self::ensureCardType();
        $cid = Context::companyId();
        if ($cid > 0) {
            AccountingService::ensureCoreGlAccounts($cid);
            AccountingService::ensureMoneyGlAccounts($cid);
        }
        self::relinkMisassignedGl();
        self::repairInvalidGlLinks($cid > 0 ? $cid : null);
    }

    /** Wallets pointing at deleted/wrong GL ids break transfers (journal_lines FK). */
    private static function repairInvalidGlLinks(?int $companyId = null): void
    {
        $cid = $companyId ?? Context::companyId();
        if ($cid <= 0) {
            return;
        }
        $rows = DB::fetchAll(
            'SELECT ma.id, ma.name, ma.provider, ma.account_type, ma.gl_account_id, a.id AS gl_ok
             FROM money_accounts ma
             LEFT JOIN accounts a ON a.id = ma.gl_account_id AND a.company_id = ma.company_id AND a.is_active = 1
             WHERE ma.company_id = ?',
            [$cid]
        );
        foreach ($rows as $row) {
            $oldGl = (int) ($row['gl_account_id'] ?? 0);
            $glRow = $oldGl > 0
                ? DB::fetch('SELECT * FROM accounts WHERE id = ? AND company_id = ?', [$oldGl, $cid])
                : null;
            $valid = $glRow && AccountingService::isPostableMoneyGl($glRow);
            if ($valid) {
                continue;
            }
            $newGl = self::suggestGlId($cid, (string) $row['account_type'], $row['provider'] ?? '', $row['name'] ?? '');
            if ($newGl <= 0) {
                continue;
            }
            DB::update('money_accounts', ['gl_account_id' => $newGl], 'id = ? AND company_id = ?', [(int) $row['id'], $cid]);
            if ($oldGl > 0 && $oldGl !== $newGl) {
                self::reclassJournalLines((int) $row['id'], $oldGl, $newGl);
            }
        }
    }

    private function assertWalletGl(array $wallet): int
    {
        $cid = Context::companyId();
        $glId = (int) ($wallet['gl_account_id'] ?? 0);
        $row = $glId > 0
            ? DB::fetch('SELECT * FROM accounts WHERE id = ? AND company_id = ?', [$glId, $cid])
            : null;
        if ($row && AccountingService::isPostableMoneyGl($row)) {
            return $glId;
        }
        self::repairInvalidGlLinks($cid);
        $fresh = $this->get((int) $wallet['id']);
        $glId = (int) ($fresh['gl_account_id'] ?? 0);
        $row = $glId > 0
            ? DB::fetch('SELECT * FROM accounts WHERE id = ? AND company_id = ?', [$glId, $cid])
            : null;
        if (!$row || !AccountingService::isPostableMoneyGl($row)) {
            throw new AppException(
                'Wallet "' . ($wallet['name'] ?? '') . '" has no valid GL cash/bank/mobile account. Edit the wallet and pick a GL account, then try again.',
                422
            );
        }
        return $glId;
    }

    private static function ensureCardType(): void
    {
        $col = DB::fetch("SHOW COLUMNS FROM money_accounts LIKE 'account_type'");
        $type = strtolower((string) ($col['Type'] ?? ''));
        if ($type !== '' && strpos($type, "'card'") === false) {
            DB::execute("ALTER TABLE money_accounts MODIFY account_type ENUM('cash','bank','mobile','wallet','card','other') NOT NULL DEFAULT 'mobile'");
        }
    }

    private static function relinkMisassignedGl(): void
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT ma.id, ma.name, ma.provider, ma.account_type, ma.gl_account_id, a.account_subtype
             FROM money_accounts ma
             JOIN accounts a ON a.id = ma.gl_account_id
             WHERE ma.company_id = ?
               AND ma.account_type IN ("mobile","wallet","card")
               AND a.account_subtype IN ("cash","bank")',
            [$cid]
        );
        foreach ($rows as $row) {
            $newGl = self::suggestGlId($cid, (string) $row['account_type'], $row['provider'] ?? '', $row['name'] ?? '');
            $oldGl = (int) $row['gl_account_id'];
            if ($newGl <= 0 || $newGl === $oldGl) {
                continue;
            }
            DB::update('money_accounts', ['gl_account_id' => $newGl], 'id = ? AND company_id = ?', [(int) $row['id'], $cid]);
            self::reclassJournalLines((int) $row['id'], $oldGl, $newGl);
        }
    }

    private static function reclassJournalLines(int $moneyAccountId, int $oldGl, int $newGl): void
    {
        if ($oldGl <= 0 || $newGl <= 0 || $oldGl === $newGl) {
            return;
        }
        $cid = Context::companyId();
        DB::execute(
            'UPDATE journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             SET jl.account_id = ?
             WHERE je.company_id = ? AND je.reference_type = "money_opening"
               AND je.reference_id = ? AND jl.account_id = ? AND jl.debit > 0',
            [$newGl, $cid, $moneyAccountId, $oldGl]
        );
        DB::execute(
            'UPDATE journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN payments p ON p.id = je.reference_id AND je.reference_type = "payment"
             SET jl.account_id = ?
             WHERE p.money_account_id = ? AND jl.account_id = ?',
            [$newGl, $moneyAccountId, $oldGl]
        );
        if (DB::fetch("SHOW TABLES LIKE 'expenses'")) {
            $col = DB::fetch("SHOW COLUMNS FROM expenses LIKE 'money_account_id'");
            if ($col) {
                DB::execute(
                    'UPDATE journal_lines jl
                     JOIN journal_entries je ON je.id = jl.journal_entry_id
                     JOIN expenses e ON e.id = je.reference_id AND je.reference_type = "expense"
                     SET jl.account_id = ?
                     WHERE e.money_account_id = ? AND jl.account_id = ?',
                    [$newGl, $moneyAccountId, $oldGl]
                );
            }
        }
        DB::execute(
            'UPDATE journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN money_account_txns t ON t.journal_entry_id = je.id
             SET jl.account_id = ?
             WHERE t.money_account_id = ? AND je.reference_type = "money_transfer" AND jl.account_id = ?',
            [$newGl, $moneyAccountId, $oldGl]
        );
    }

    public static function suggestGlId(int $cid, string $type, string $provider = '', string $name = ''): int
    {
        AccountingService::ensureCoreGlAccounts($cid);
        AccountingService::ensureMoneyGlAccounts($cid);
        $map = [
            'cash' => 'cash',
            'bank' => 'bank',
            'mobile' => 'mobile',
            'card' => 'card',
            'wallet' => 'wallet',
            'other' => 'cash',
        ];
        $sub = $map[$type] ?? 'cash';
        $hay = strtolower(trim($provider . ' ' . $name));
        $preferCode = null;
        if (str_contains($hay, 'evc')) {
            $preferCode = '1031';
        } elseif (str_contains($hay, 'zaad')) {
            $preferCode = '1032';
        } elseif (str_contains($hay, 'sahal')) {
            $preferCode = '1033';
        } elseif (str_contains($hay, 'card') || $type === 'card') {
            $preferCode = '1041';
        } elseif ($type === 'wallet') {
            $preferCode = '1051';
        }
        if ($preferCode) {
            $hit = DB::fetch(
                'SELECT id FROM accounts WHERE company_id = ? AND code = ? AND is_active = 1',
                [$cid, $preferCode]
            );
            if ($hit) {
                return (int) $hit['id'];
            }
        }
        $row = DB::fetch(
            'SELECT a.id FROM accounts a
             WHERE a.company_id = ? AND a.account_type = "asset" AND a.account_subtype = ? AND a.is_active = 1
               AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
             ORDER BY a.code ASC LIMIT 1',
            [$cid, $sub]
        );
        $id = (int) ($row['id'] ?? 0);
        if ($id <= 0) {
            $codeBySub = [
                'cash' => '1000',
                'bank' => '1010',
                'mobile' => '1031',
                'card' => '1041',
                'wallet' => '1051',
            ];
            $code = $codeBySub[$sub] ?? '1000';
            $hit = DB::fetch(
                'SELECT a.id FROM accounts a
                 WHERE a.company_id = ? AND a.code = ? AND a.is_active = 1
                   AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
                 LIMIT 1',
                [$cid, $code]
            );
            $id = (int) ($hit['id'] ?? 0);
        }
        if ($id <= 0) {
            $any = DB::fetch(
                'SELECT a.id FROM accounts a
                 WHERE a.company_id = ? AND a.account_type = "asset" AND a.is_active = 1
                   AND a.account_subtype IN ("cash","bank","mobile","card","wallet")
                   AND NOT EXISTS (SELECT 1 FROM accounts c WHERE c.parent_id = a.id)
                 ORDER BY a.code ASC LIMIT 1',
                [$cid]
            );
            $id = (int) ($any['id'] ?? 0);
        }
        return $id;
    }

    private static function ensureColumn(string $table, string $column, string $ddl): void
    {
        $col = DB::fetch("SHOW COLUMNS FROM `$table` LIKE '$column'");
        if (!$col) {
            DB::execute("ALTER TABLE `$table` ADD COLUMN `$column` $ddl");
        }
    }

    public function list(array $q = []): array
    {
        self::ensureSchema();
        $cid = Context::companyId();
        $where = ['ma.company_id = ?'];
        $params = [$cid];
        if (!empty($q['lookup']) || (isset($q['is_active']) && $q['is_active'] !== '')) {
            $where[] = 'ma.is_active = 1';
        }
        if (!empty($q['account_type'])) {
            $where[] = 'ma.account_type = ?';
            $params[] = $q['account_type'];
        }
        if (!empty($q['q'])) {
            $where[] = '(ma.name LIKE ? OR ma.code LIKE ? OR ma.account_no LIKE ? OR ma.provider LIKE ?)';
            $like = '%' . $q['q'] . '%';
            array_push($params, $like, $like, $like, $like);
        }
        $rows = DB::fetchAll(
            'SELECT ma.*, a.code AS gl_code, a.name AS gl_name, b.name AS branch_name
             FROM money_accounts ma
             LEFT JOIN accounts a ON a.id = ma.gl_account_id
             LEFT JOIN branches b ON b.id = ma.branch_id
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY ma.is_active DESC, ma.name ASC',
            $params
        );
        foreach ($rows as &$row) {
            $row['balance'] = $this->balance((int) $row['id']);
            $this->attachOpeningStatus($row);
        }
        unset($row);
        $summary = [
            'count' => count($rows),
            'active' => count(array_filter($rows, fn ($r) => (int) $r['is_active'] === 1)),
            'total' => 0.0,
            'cash' => 0.0,
            'mobile' => 0.0,
            'bank' => 0.0,
            'wallet' => 0.0,
            'card' => 0.0,
            'other' => 0.0,
        ];
        foreach ($rows as $row) {
            if ((int) $row['is_active'] !== 1) {
                continue;
            }
            $bal = (float) $row['balance'];
            $summary['total'] += $bal;
            $type = $row['account_type'] ?: 'other';
            if (!isset($summary[$type])) {
                $summary[$type] = 0.0;
            }
            $summary[$type] += $bal;
        }
        foreach (['total', 'cash', 'mobile', 'bank', 'wallet', 'card', 'other'] as $k) {
            $summary[$k] = Money::round($summary[$k]);
        }
        return ['rows' => $rows, 'total' => count($rows), 'summary' => $summary];
    }

    public function get(int $id): array
    {
        $row = DB::fetch(
            'SELECT ma.*, a.code AS gl_code, a.name AS gl_name, b.name AS branch_name
             FROM money_accounts ma
             LEFT JOIN accounts a ON a.id = ma.gl_account_id
             LEFT JOIN branches b ON b.id = ma.branch_id
             WHERE ma.id = ? AND ma.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Money account not found', 404);
        }
        $row['balance'] = $this->balance($id);
        $this->attachOpeningStatus($row);
        return $row;
    }

    public function create(array $data): array
    {
        self::ensureSchema();
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $name = trim((string) ($data['name'] ?? ''));
            if ($name === '') {
                throw new AppException('Enter an account name', 422);
            }
            $type = $this->normalizeType($data['account_type'] ?? 'mobile');
            $glId = $this->resolveGl(
                $this->glAccountIdFromPayload($data),
                $type,
                trim((string) ($data['provider'] ?? '')),
                $name
            );
            $code = strtoupper(trim((string) ($data['code'] ?? '')));
            if ($code === '') {
                $code = DocumentNumber::next($cid, 'MAC', 'MAC-');
            }
            $this->assertUniqueCode($code);
            $opening = Money::round($data['opening_balance'] ?? 0);
            if ($opening < 0) {
                throw new AppException('Opening balance cannot be negative', 422);
            }
            // A wallet is created with an opening DATE only when the user really gave one (or when a
            // non-zero opening balance has to be posted on a date). Defaulting it to "today" made
            // every earlier movement look like it predated the account, and the statement then asked
            // for an opening balance that was never needed — the ledger itself is the opening.
            $openingDate = trim((string) ($data['opening_date'] ?? ''));
            $postDate = $openingDate !== '' ? $openingDate : ($opening > 0 ? date('Y-m-d') : null);
            $id = DB::insert('money_accounts', [
                'company_id' => $cid,
                'branch_id' => $data['branch_id'] ?? Context::branchId(),
                'name' => $name,
                'code' => $code,
                'account_type' => $type,
                'provider' => trim((string) ($data['provider'] ?? '')) ?: null,
                'account_no' => trim((string) ($data['account_no'] ?? '')) ?: null,
                'holder_name' => trim((string) ($data['holder_name'] ?? '')) ?: null,
                'gl_account_id' => $glId,
                'opening_balance' => $opening,
                'opening_date' => $postDate,
                'is_active' => isset($data['is_active']) ? ((int) $data['is_active'] ? 1 : 0) : 1,
                'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
                'created_by' => Context::userId(),
            ]);
            $jeId = null;
            if ($opening > 0) {
                $equity = $this->accounting->accountBySubtype($cid, 'equity');
                $jeId = $this->accounting->postJournal([
                    'company_id' => $cid,
                    'branch_id' => $data['branch_id'] ?? Context::branchId(),
                    'entry_date' => $postDate,
                    'reference_type' => 'money_opening',
                    'reference_id' => $id,
                    'reference_no' => $code,
                    'memo' => 'Opening balance · ' . $name,
                ], [
                    ['account_id' => $glId, 'debit' => $opening, 'credit' => 0, 'description' => 'Opening ' . $name],
                    ['account_id' => $equity['id'], 'debit' => 0, 'credit' => $opening, 'description' => 'Opening equity'],
                ]);
                $this->insertTxn([
                    'money_account_id' => $id,
                    'txn_date' => $postDate,
                    'txn_type' => 'opening',
                    'amount' => $opening,
                    'reference_type' => 'money_opening',
                    'reference_id' => $id,
                    'reference_no' => $code,
                    'journal_entry_id' => $jeId,
                    'memo' => 'Opening balance',
                ]);
            }
            AuditService::log('CREATE', 'money_account', $id, null, ['name' => $name, 'code' => $code]);
            return $this->get($id);
        });
    }

    public function update(int $id, array $data): array
    {
        $existing = $this->get($id);
        $name = array_key_exists('name', $data) ? trim((string) $data['name']) : $existing['name'];
        if ($name === '') {
            throw new AppException('Enter an account name', 422);
        }
        $type = $this->normalizeType($data['account_type'] ?? $existing['account_type']);
        $provider = array_key_exists('provider', $data) ? trim((string) $data['provider']) : (string) ($existing['provider'] ?? '');
        $glPick = $this->glAccountIdFromPayload($data);
        $glId = $this->resolveGl(
            $glPick > 0 ? $glPick : (int) ($existing['gl_account_id'] ?? 0),
            $type,
            $provider,
            $name
        );
        $code = strtoupper(trim((string) ($data['code'] ?? $existing['code'])));
        if ($code === '') {
            $code = $existing['code'];
        }
        $this->assertUniqueCode($code, $id);
        // Opening date = the cut-over of the wallet's manual opening balance. It stays
        // editable (it decides from which date the opening_balance column is applied, so
        // moving it decides whether the opening figure counts for a given window). It never
        // hides older movements: those keep their effect and are listed like any other row.
        $openingDate = (string) ($existing['opening_date'] ?? '');
        if (array_key_exists('opening_date', $data) && trim((string) $data['opening_date']) !== '') {
            $candidate = trim((string) $data['opening_date']);
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $candidate)) {
                throw new AppException('Opening date must be a valid date (YYYY-MM-DD)', 422);
            }
            $openingDate = $candidate;
        }
        $fields = [
            'name' => $name,
            'code' => $code,
            'account_type' => $type,
            'provider' => array_key_exists('provider', $data) ? (trim((string) $data['provider']) ?: null) : $existing['provider'],
            'account_no' => array_key_exists('account_no', $data) ? (trim((string) $data['account_no']) ?: null) : $existing['account_no'],
            'holder_name' => array_key_exists('holder_name', $data) ? (trim((string) $data['holder_name']) ?: null) : $existing['holder_name'],
            'gl_account_id' => $glId,
            'branch_id' => array_key_exists('branch_id', $data) ? ($data['branch_id'] ?: null) : $existing['branch_id'],
            'opening_date' => $openingDate !== '' ? $openingDate : null,
            'is_active' => array_key_exists('is_active', $data) ? ((int) $data['is_active'] ? 1 : 0) : (int) $existing['is_active'],
            'notes' => array_key_exists('notes', $data) ? (trim((string) $data['notes']) ?: null) : $existing['notes'],
        ];
        if (array_key_exists('opening_balance', $data) && trim((string) $data['opening_balance']) !== '') {
            $newOpening = Money::round($data['opening_balance']);
            if ((float) $newOpening < 0) {
                throw new AppException('Opening balance cannot be negative', 422);
            }
            // A wallet with movements must be corrected with a journal / transfer, never by
            // rewriting its opening figure, so a typo can never restate a posted balance.
            $moved = DB::fetch(
                'SELECT COUNT(*) n FROM money_account_txns WHERE company_id = ? AND money_account_id = ?',
                [Context::companyId(), $id]
            );
            $hasMoved = (int) ($moved['n'] ?? 0) > 0;
            $oldOpening = Money::round((float) ($existing['opening_balance'] ?? 0));
            if ($hasMoved && (float) $newOpening !== (float) $oldOpening) {
                // The one legitimate correction on a wallet that already has movements is
                // COMPLETING a missing opening balance (its ledger shows money moving before
                // the account's opening date). It restates a posted balance, so the caller has
                // to confirm explicitly; the GL gets the difference posted so the wallet and
                // its cash account keep agreeing.
                if (empty($data['confirm_opening'])) {
                    throw new AppException(
                        'This account already has ledger movements. Tick "Confirm opening balance correction" to restate its opening figure (the GL is adjusted by the difference), or correct it with a transfer / journal entry.',
                        422
                    );
                }
                // A wallet created (or corrected) with an opening figure carries an explicit
                // txn_type='opening' ledger row, and from then on THAT row — not the column — is
                // what every balance sums (ledgerAggregate skips the column while the row
                // exists). It therefore has to move with the figure, or the wallet would keep
                // its old balance while the GL just moved by the difference.
                $openRows = DB::fetchAll(
                    "SELECT id FROM money_account_txns
                     WHERE company_id = ? AND money_account_id = ? AND txn_type = 'opening'
                     ORDER BY id ASC",
                    [Context::companyId(), $id]
                );
                if (count($openRows) > 1) {
                    throw new AppException(
                        'This wallet has ' . count($openRows) . ' opening ledger rows, so its opening balance cannot be '
                        . 'restated safely. Remove the duplicates (or correct the wallet with a transfer / journal entry) first.',
                        422
                    );
                }
                $delta = Money::round((float) $newOpening - (float) $oldOpening);
                $cid = Context::companyId();
                DB::transaction(function () use ($cid, $id, $code, $name, $glId, $openingDate, $existing, $oldOpening, $newOpening, $delta, $openRows) {
                    $jeId = null;
                    if (abs($delta) > 0.0001) {
                        $equity = $this->accounting->accountBySubtype($cid, 'equity');
                        $entryDate = $openingDate !== '' ? $openingDate : date('Y-m-d');
                        $jeId = $this->accounting->postJournal([
                            'company_id' => $cid,
                            'branch_id' => (int) ($existing['branch_id'] ?? 0) ?: Context::branchId(),
                            'entry_date' => $entryDate,
                            'reference_type' => 'money_opening_adjust',
                            'reference_id' => $id,
                            'reference_no' => $code,
                            'memo' => 'Opening balance correction · ' . $name,
                        ], $delta > 0 ? [
                            ['account_id' => $glId, 'debit' => $delta, 'credit' => 0, 'description' => 'Opening ' . $name],
                            ['account_id' => $equity['id'], 'debit' => 0, 'credit' => $delta, 'description' => 'Opening equity'],
                        ] : [
                            ['account_id' => $glId, 'debit' => 0, 'credit' => abs($delta), 'description' => 'Opening ' . $name],
                            ['account_id' => $equity['id'], 'debit' => abs($delta), 'credit' => 0, 'description' => 'Opening equity'],
                        ]);
                    }
                    if ($openRows) {
                        // The row's own DATE is left alone: the money was recorded on that day,
                        // and keeping the date keeps the wallet statement and its journal in step.
                        DB::update(
                            'money_account_txns',
                            ['amount' => $newOpening],
                            'id = ? AND company_id = ?',
                            [(int) $openRows[0]['id'], $cid]
                        );
                    }
                    AuditService::log('UPDATE', 'money_account', $id, ['opening_balance' => $oldOpening], [
                        'opening_balance' => (float) $newOpening,
                        'journal_entry_id' => $jeId,
                        'opening_row_id' => $openRows ? (int) $openRows[0]['id'] : null,
                    ]);
                });
            }
            $fields['opening_balance'] = $newOpening;
        }
        DB::update('money_accounts', $fields, 'id = ?', [$id]);
        if ($glId !== (int) $existing['gl_account_id']) {
            self::reclassJournalLines($id, (int) $existing['gl_account_id'], $glId);
        }
        AuditService::log('UPDATE', 'money_account', $id, $existing, $data);
        return $this->get($id);
    }

    public function deactivate(int $id): array
    {
        $this->get($id);
        DB::update('money_accounts', ['is_active' => 0], 'id = ?', [$id]);
        AuditService::log('UPDATE', 'money_account', $id, null, ['is_active' => 0]);
        return $this->get($id);
    }

    public function transfer(array $data): array
    {
        self::ensureSchema();
        return DB::transaction(function () use ($data) {
            $fromId = (int) ($data['from_account_id'] ?? 0);
            $toId = (int) ($data['to_account_id'] ?? 0);
            $amount = Money::round($data['amount'] ?? 0);
            if ($fromId <= 0 || $toId <= 0) {
                throw new AppException('Select both accounts', 422);
            }
            if ($fromId === $toId) {
                throw new AppException('Choose two different accounts', 422);
            }
            if ($amount <= 0) {
                throw new AppException('Enter a transfer amount', 422);
            }
            $from = $this->get($fromId);
            $to = $this->get($toId);
            if ((int) $from['is_active'] !== 1 || (int) $to['is_active'] !== 1) {
                throw new AppException('Both accounts must be active', 422);
            }
            if (Money::cmp($from['balance'], $amount) < 0) {
                throw new AppException('Insufficient balance on ' . $from['name'], 422);
            }
            $fromGl = $this->assertWalletGl($from);
            $toGl = $this->assertWalletGl($to);
            $cid = Context::companyId();
            $date = date('Y-m-d');
            $no = DocumentNumber::next($cid, 'MAT', 'MAT-');
            $notes = trim((string) ($data['notes'] ?? '')) ?: null;
            $jeId = null;
            if ($fromGl !== $toGl) {
                $jeId = $this->accounting->postJournal([
                    'company_id' => $cid,
                    'branch_id' => Context::branchId(),
                    'entry_date' => $date,
                    'reference_type' => 'money_transfer',
                    'reference_no' => $no,
                    'memo' => 'Transfer ' . $from['name'] . ' → ' . $to['name'],
                ], [
                    ['account_id' => $toGl, 'debit' => $amount, 'credit' => 0, 'description' => 'Transfer in · ' . $to['name']],
                    ['account_id' => $fromGl, 'debit' => 0, 'credit' => $amount, 'description' => 'Transfer out · ' . $from['name']],
                ]);
            }
            $xferId = DB::insert('money_account_transfers', [
                'company_id' => $cid,
                'branch_id' => Context::branchId(),
                'transfer_no' => $no,
                'transfer_date' => $date,
                'from_account_id' => $fromId,
                'to_account_id' => $toId,
                'amount' => $amount,
                'status' => 'posted',
                'journal_entry_id' => $jeId,
                'notes' => $notes,
                'created_by' => Context::userId(),
            ]);
            if ($jeId) {
                DB::update('journal_entries', ['reference_id' => $xferId], 'id = ?', [$jeId]);
            }
            $this->insertTxn([
                'money_account_id' => $fromId,
                'txn_date' => $date,
                'txn_type' => 'transfer_out',
                'amount' => $amount,
                'reference_type' => 'money_transfer',
                'reference_id' => $xferId,
                'reference_no' => $no,
                'transfer_id' => $xferId,
                'journal_entry_id' => $jeId,
                'memo' => 'To ' . $to['name'] . ($notes ? ' · ' . $notes : ''),
            ]);
            $this->insertTxn([
                'money_account_id' => $toId,
                'txn_date' => $date,
                'txn_type' => 'transfer_in',
                'amount' => $amount,
                'reference_type' => 'money_transfer',
                'reference_id' => $xferId,
                'reference_no' => $no,
                'transfer_id' => $xferId,
                'journal_entry_id' => $jeId,
                'memo' => 'From ' . $from['name'] . ($notes ? ' · ' . $notes : ''),
            ]);
            AuditService::log('CREATE', 'money_transfer', $xferId, null, ['from' => $from['name'], 'to' => $to['name'], 'amount' => $amount]);
            return $this->getTransfer($xferId);
        });
    }

    public function voidTransfer(int $id): array
    {
        return DB::transaction(function () use ($id) {
            $xfer = $this->getTransfer($id);
            if ($xfer['status'] === 'void') {
                throw new AppException('Transfer already voided', 422);
            }
            $this->accounting->reverseIfPosted($xfer['journal_entry_id'] ? (int) $xfer['journal_entry_id'] : null, 'Void transfer ' . $xfer['transfer_no']);
            $this->insertTxn([
                'money_account_id' => (int) $xfer['from_account_id'],
                'txn_date' => date('Y-m-d'),
                'txn_type' => 'transfer_in',
                'amount' => $xfer['amount'],
                'reference_type' => 'money_transfer_void',
                'reference_id' => $id,
                'reference_no' => $xfer['transfer_no'],
                'transfer_id' => $id,
                'memo' => 'Void ' . $xfer['transfer_no'],
            ]);
            $this->insertTxn([
                'money_account_id' => (int) $xfer['to_account_id'],
                'txn_date' => date('Y-m-d'),
                'txn_type' => 'transfer_out',
                'amount' => $xfer['amount'],
                'reference_type' => 'money_transfer_void',
                'reference_id' => $id,
                'reference_no' => $xfer['transfer_no'],
                'transfer_id' => $id,
                'memo' => 'Void ' . $xfer['transfer_no'],
            ]);
            DB::update('money_account_transfers', ['status' => 'void'], 'id = ?', [$id]);
            AuditService::log('VOID', 'money_transfer', $id);
            return $this->getTransfer($id);
        });
    }

    public function listTransfers(array $q = []): array
    {
        $cid = Context::companyId();
        $from = $q['from'] ?? date('Y-m-01');
        $to = $q['to'] ?? date('Y-m-d');
        $rows = DB::fetchAll(
            'SELECT t.*, f.name AS from_name, f.code AS from_code, x.name AS to_name, x.code AS to_code
             FROM money_account_transfers t
             JOIN money_accounts f ON f.id = t.from_account_id
             JOIN money_accounts x ON x.id = t.to_account_id
             WHERE t.company_id = ? AND t.transfer_date BETWEEN ? AND ?
             ORDER BY t.id DESC',
            [$cid, $from, $to]
        );
        return ['rows' => $rows, 'total' => count($rows)];
    }

    public function getTransfer(int $id): array
    {
        $row = DB::fetch(
            'SELECT t.*, f.name AS from_name, f.code AS from_code, x.name AS to_name, x.code AS to_code
             FROM money_account_transfers t
             JOIN money_accounts f ON f.id = t.from_account_id
             JOIN money_accounts x ON x.id = t.to_account_id
             WHERE t.id = ? AND t.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Transfer not found', 404);
        }
        return $row;
    }

    public function statement(int $id, array $q = []): array
    {
        $acc = $this->get($id);
        $from = $q['from'] ?? date('Y-m-01');
        $to = $q['to'] ?? date('Y-m-d');
        $openDate = trim((string) ($acc['opening_date'] ?? ''));
        // The caller (wallet view / edit form) needs the same opening status the list rows
        // carry, otherwise it cannot tell that an opening balance is still missing.
        $this->attachOpeningStatus($acc);
        // ONE CENTRAL BALANCE POLICY: the window is exactly the period that was asked for.
        // Every posted movement inside it moves money, and the opening is the wallet's real
        // balance just before the window (void rows excepted — they never move money).
        $openInfo = $this->ledgerAggregate($id, $from, true);
        $opening = Money::round($openInfo['net']);
        $firstRow = DB::fetch(
            'SELECT MIN(txn_date) d FROM money_account_txns WHERE company_id = ? AND money_account_id = ?',
            [Context::companyId(), $id]
        );
        $ledgerFrom = !empty($firstRow['d']) ? (string) $firstRow['d'] : ($openDate !== '' ? $openDate : null);
        $rows = DB::fetchAll(
            'SELECT mat.*, ' . self::balanceEffectSql('mat') . ' AS balance_effect, '
            . self::docStatusSql('mat') . ' AS doc_status
             FROM ' . self::ledgerSql('mat') . '
             WHERE mat.money_account_id = ? AND mat.company_id = ? AND mat.txn_date BETWEEN ? AND ?
             ORDER BY mat.txn_date, mat.id',
            [$id, Context::companyId(), $from, $to]
        );
        // The manual opening_balance column is real money the wallet held at the START of its
        // opening date. When that date falls INSIDE the window it is neither part of the window
        // opening (the balance just before `from`) nor a ledger row, so it is shown as the
        // wallet's own "Opening" line — the same shape create() writes as a ledger row. Without
        // it, a window that starts before the wallet opened would close on a figure the wallet
        // KPI disagrees with.
        $openAmount = (float) ($openInfo['opening_balance'] ?? 0);
        $colLandsInside = $openAmount != 0.0
            && empty($openInfo['opening_row'])
            && $openDate !== ''
            && $openDate > $from
            && $openDate <= $to;
        if ($colLandsInside) {
            $rows[] = [
                'id' => 0,
                'money_account_id' => $id,
                'txn_date' => $openDate,
                'txn_type' => 'opening',
                'amount' => Money::round($openAmount),
                'reference_type' => 'money_opening',
                'reference_id' => $id,
                'reference_no' => $acc['code'] ?? null,
                'memo' => 'Opening balance',
                'balance_effect' => Money::round($openAmount),
                'doc_status' => null,
                'synthetic' => true,
                'src' => 'opening_balance',
                'created_by' => null,
                'created_at' => null,
            ];
            usort($rows, static function (array $a, array $b): int {
                $byDate = strcmp((string) $a['txn_date'], (string) $b['txn_date']);
                return $byDate !== 0 ? $byDate : ((int) $a['id'] <=> (int) $b['id']);
            });
        }
        $run = $opening;
        $in = 0.0;
        $out = 0.0;
        $preCount = 0;
        $preIn = 0.0;
        $preOut = 0.0;
        $preFrom = '';
        // Void documents and their `*_void` reversal rows never moved money, so they are not part of
        // the statement at all: the sheet lists movements only, and its In / Out columns therefore
        // add up exactly to In − Out = Closing. Nothing about them is reported either — no count, no
        // "no effect" text — so the sheet can never be read as if an amount had been left out.
        // `$live` remembers which rows survive, so a delivered row never carries a void /
        // before-opening marker and no page or print can show warning text beside an amount that
        // (by definition) really moved the balance.
        $live = [];
        foreach ($rows as $i => &$row) {
            $eff = (float) self::effectOf($row);
            $label = self::effectLabel($row, $openDate);
            // Only a VOID document (or its reversal row) moves nothing; those rows are dropped from
            // the sheet below. A row dated before the account's opening date keeps its effect — the
            // money really moved — and is only counted in `pre_opening` (data, never a warning).
            $live[$i] = $label === 'live';
            $beforeOpening = $live[$i] && self::isBeforeOpening($row, $openDate);
            if ($beforeOpening) {
                $preCount++;
                $date = (string) ($row['txn_date'] ?? '');
                if ($date !== '') {
                    $preFrom = $preFrom === '' ? $date : min($preFrom, $date);
                }
                if ($eff >= 0) {
                    $preIn += $eff;
                } else {
                    $preOut += abs($eff);
                }
            }
            if ($eff >= 0) {
                $in += $eff;
            } else {
                $out += abs($eff);
            }
            $run += $eff;
            $row['in_amount'] = $eff >= 0 ? $eff : 0.0;
            $row['out_amount'] = $eff < 0 ? abs($eff) : 0.0;
            $row['running_balance'] = Money::round($run);
        }
        unset($row);
        foreach ($live as $i => $keep) {
            if (!$keep) {
                unset($rows[$i]);
            }
        }
        $rows = array_values($rows);
        $rows = $this->decorateStatement($rows, $openDate);
        $preOpening = [
            'count' => $preCount,
            'in' => Money::round($preIn),
            'out' => Money::round($preOut),
            'net' => Money::round($preIn - $preOut),
            'from' => $preFrom !== '' ? $preFrom : null,
        ];
        $lastMove = DB::fetch(
            'SELECT MAX(txn_date) d FROM money_account_txns WHERE company_id = ? AND money_account_id = ?',
            [Context::companyId(), $id]
        );
        $walletBalance = $this->balance($id);
        $acc['balance'] = $walletBalance;
        return [
            'account' => $acc,
            'from' => $from,
            'to' => $to,
            'ledger_from' => $ledgerFrom,
            'opening_date' => $openDate !== '' ? $openDate : null,
            'opening_balance' => $openInfo['opening_balance'],
            'opening_applied' => $openInfo['opening_applied'],
            'opening' => Money::round($opening),
            'in_total' => Money::round($in),
            'out_total' => Money::round($out),
            'closing' => Money::round($run),
            'wallet_balance' => Money::round($walletBalance),
            'last_movement_date' => !empty($lastMove['d']) ? (string) $lastMove['d'] : null,
            'rows' => $rows,
            'in_preview' => $this->inPreview($rows, $in),
            'pre_opening' => $preOpening,
            'opening_line' => $colLandsInside ? [
                'amount' => Money::round($openAmount),
                'date' => $openDate,
            ] : null,
            'warnings' => [],
            'total' => count($rows),
        ];
    }

    private function decorateStatement(array $rows, ?string $openingDate = null): array
    {
        if (!$rows) {
            return $rows;
        }
        $payIds = [];
        $expIds = [];
        $xferIds = [];
        $saleIds = [];
        foreach ($rows as $r) {
            $type = (string) ($r['reference_type'] ?? '');
            $rid = (int) ($r['reference_id'] ?? 0);
            if ($rid <= 0) {
                continue;
            }
            if ($type === 'payment' || $type === 'payment_void') {
                $payIds[] = $rid;
            } elseif ($type === 'expense') {
                $expIds[] = $rid;
            } elseif (str_starts_with($type, 'money_transfer')) {
                $xferIds[] = $rid;
            } elseif (in_array($type, ['sales_invoice', 'sales'], true)) {
                $saleIds[] = $rid;
            }
        }
        $payIds = array_values(array_unique($payIds));
        $expIds = array_values(array_unique($expIds));
        $xferIds = array_values(array_unique($xferIds));
        $saleIds = array_values(array_unique($saleIds));

        $payments = [];
        if ($payIds) {
            $in = implode(',', $payIds);
            $plist = DB::fetchAll(
                'SELECT p.id, p.payment_no, p.party_type, p.customer_id, p.supplier_id, p.amount, p.notes,
                        p.payment_date, p.status, c.name AS customer_name, s.name AS supplier_name, pm.name AS method_name
                 FROM payments p
                 LEFT JOIN customers c ON c.id = p.customer_id
                 LEFT JOIN suppliers s ON s.id = p.supplier_id
                 LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
                 WHERE p.id IN (' . $in . ')'
            );
            foreach ($plist as $p) {
                $p['party_name'] = ($p['party_type'] ?? '') === 'supplier'
                    ? ($p['supplier_name'] ?: 'Supplier')
                    : ($p['customer_name'] ?: 'Walk-in customer');
                $p['allocations'] = [];
                $payments[(int) $p['id']] = $p;
            }
            $allocs = DB::fetchAll(
                'SELECT pa.payment_id, pa.amount,
                        COALESCE(si.invoice_no, pi.invoice_no) AS invoice_no,
                        COALESCE(si.total_amount, pi.total_amount) AS invoice_total,
                        COALESCE(si.paid_amount, pi.paid_amount) AS invoice_paid
                 FROM payment_allocations pa
                 LEFT JOIN sales_invoices si ON si.id = pa.sales_invoice_id
                 LEFT JOIN purchase_invoices pi ON pi.id = pa.purchase_invoice_id
                 WHERE pa.payment_id IN (' . $in . ')'
            );
            foreach ($allocs as $a) {
                $pid = (int) $a['payment_id'];
                if (isset($payments[$pid])) {
                    $payments[$pid]['allocations'][] = $a;
                }
            }
        }

        $expenses = [];
        if ($expIds) {
            $in = implode(',', $expIds);
            $elist = DB::fetchAll(
                'SELECT e.id, e.expense_no, e.description, e.amount, e.status, a.code AS account_code, a.name AS account_name
                 FROM expenses e
                 LEFT JOIN accounts a ON a.id = e.account_id
                 WHERE e.id IN (' . $in . ')'
            );
            foreach ($elist as $e) {
                $expenses[(int) $e['id']] = $e;
            }
        }

        $transfers = [];
        if ($xferIds) {
            $in = implode(',', $xferIds);
            $tlist = DB::fetchAll(
                'SELECT t.id, t.transfer_no, t.notes, t.amount, fa.name AS from_name, ta.name AS to_name
                 FROM money_account_transfers t
                 LEFT JOIN money_accounts fa ON fa.id = t.from_account_id
                 LEFT JOIN money_accounts ta ON ta.id = t.to_account_id
                 WHERE t.id IN (' . $in . ')'
            );
            foreach ($tlist as $t) {
                $transfers[(int) $t['id']] = $t;
            }
        }

        $sales = [];
        if ($saleIds) {
            $in = implode(',', $saleIds);
            $slist = DB::fetchAll(
                'SELECT si.id, si.invoice_no, si.invoice_type, si.status, si.total_amount, si.paid_amount,
                        si.customer_id, c.name AS customer_name
                 FROM sales_invoices si
                 LEFT JOIN customers c ON c.id = si.customer_id
                 WHERE si.id IN (' . $in . ')'
            );
            foreach ($slist as $s) {
                $sales[(int) $s['id']] = $s;
            }
        }

        foreach ($rows as $i => $r) {
            $type = (string) ($r['reference_type'] ?? '');
            $rid = (int) ($r['reference_id'] ?? 0);
            $party = '';
            $detail = '';
            $kind = (string) ($r['txn_type'] ?? '');
            $kindLabel = $this->txnKindLabel($kind);
            $allocs = [];
            $method = '';
            if ($type === 'payment' && isset($payments[$rid])) {
                $p = $payments[$rid];
                $party = $p['party_name'];
                $kind = ($p['party_type'] ?? '') === 'supplier' ? 'supplier_payment' : 'customer_payment';
                $kindLabel = $kind === 'supplier_payment' ? 'Supplier payment' : 'Customer payment';
                $invs = array_values(array_filter(array_column($p['allocations'], 'invoice_no')));
                $detail = $invs ? implode(' · ', $invs) : (trim((string) ($p['notes'] ?? '')) ?: 'On account');
                $allocs = $p['allocations'];
                $method = $p['method_name'] ?? '';
                $rows[$i]['payment_id'] = $p['id'];
                $rows[$i]['payment_status'] = $p['status'] ?? '';
            } elseif ($type === 'payment_void' && isset($payments[$rid])) {
                $p = $payments[$rid];
                $party = $p['party_name'];
                $kind = 'payment_void';
                $kindLabel = 'Payment void (reversal)';
                $detail = trim((string) ($p['payment_no'] ?? ''));
                $rows[$i]['payment_id'] = $p['id'];
                $rows[$i]['payment_status'] = 'void';
            } elseif ($type === 'expense' && isset($expenses[$rid])) {
                $e = $expenses[$rid];
                $party = trim(($e['account_code'] ?? '') . ' ' . ($e['account_name'] ?? '')) ?: 'Expense';
                $kind = 'expense';
                $kindLabel = 'Expense';
                $detail = $e['description'] ?: ($e['expense_no'] ?? '');
                $rows[$i]['expense_id'] = $e['id'];
            } elseif (str_starts_with($type, 'money_transfer') && isset($transfers[$rid])) {
                $t = $transfers[$rid];
                $isIn = in_array($r['txn_type'] ?? '', ['in', 'transfer_in'], true);
                $party = $isIn ? ($t['from_name'] ?: 'Transfer') : ($t['to_name'] ?: 'Transfer');
                $kind = $isIn ? 'transfer_in' : 'transfer_out';
                $kindLabel = $isIn ? 'Transfer in' : 'Transfer out';
                $detail = $isIn
                    ? ('From ' . ($t['from_name'] ?: 'account'))
                    : ('To ' . ($t['to_name'] ?: 'account'));
                if (!empty($t['notes'])) {
                    $detail .= ' · ' . $t['notes'];
                }
            } elseif (in_array($type, ['sales_invoice', 'sales'], true) && isset($sales[$rid])) {
                $s = $sales[$rid];
                $party = $s['customer_name'] ?: 'Walk-in customer';
                $isPos = ($s['invoice_type'] ?? '') === 'pos';
                $kind = $isPos ? 'pos_sale' : 'cash_sale';
                $kindLabel = $isPos ? 'POS sale' : 'Cash sale';
                $detail = trim((string) ($s['invoice_no'] ?? ''));
                if (($s['status'] ?? '') === 'void') {
                    $detail .= ($detail !== '' ? ' · ' : '') . 'voided';
                }
                $rows[$i]['invoice_id'] = (int) $s['id'];
                $rows[$i]['invoice_no'] = $s['invoice_no'];
                $rows[$i]['party_id'] = $s['customer_id'] !== null ? (int) $s['customer_id'] : null;
                $rows[$i]['party_type'] = 'customer';
            } elseif (($r['txn_type'] ?? '') === 'opening') {
                $party = 'Opening balance';
                $kind = 'opening';
                $kindLabel = 'Opening';
                $detail = $r['memo'] ?: 'Brought forward';
            }
            $rows[$i]['party_name'] = $party;
            $rows[$i]['detail'] = $detail;
            $rows[$i]['source_kind'] = $kind;
            $rows[$i]['kind_label'] = $kindLabel;
            $rows[$i]['method_name'] = $method;
            $rows[$i]['allocations'] = $allocs;
            $rows[$i]['summary'] = trim($party . ($detail && $detail !== $party ? ' · ' . $detail : ''));
        }
        return $rows;
    }

    private function inPreview(array $rows, $inTotal): array
    {
        $parties = [];
        foreach ($rows as $r) {
            if ((float) ($r['in_amount'] ?? 0) <= 0) {
                continue;
            }
            $name = trim((string) ($r['party_name'] ?? '')) ?: ($r['kind_label'] ?? 'Receipt');
            $key = strtolower($name);
            if (!isset($parties[$key])) {
                $parties[$key] = [
                    'name' => $name,
                    'kind' => $r['source_kind'] ?? 'in',
                    'kind_label' => $r['kind_label'] ?? 'Receipt',
                    'count' => 0,
                    'amount' => 0.0,
                    'items' => [],
                ];
            }
            $parties[$key]['count']++;
            $parties[$key]['amount'] += (float) $r['in_amount'];
            $parties[$key]['items'][] = [
                'id' => $r['id'] ?? null,
                'date' => $r['txn_date'] ?? '',
                'reference_no' => $r['reference_no'] ?? '',
                'reference_type' => $r['reference_type'] ?? '',
                'reference_id' => $r['reference_id'] ?? null,
                'detail' => $r['detail'] ?? '',
                'amount' => $r['in_amount'],
                'allocations' => $r['allocations'] ?? [],
                'method_name' => $r['method_name'] ?? '',
            ];
        }
        uasort($parties, static fn ($a, $b) => $b['amount'] <=> $a['amount']);
        foreach ($parties as &$p) {
            $p['amount'] = Money::round($p['amount']);
        }
        unset($p);
        return [
            'total' => Money::round($inTotal),
            'parties' => array_values($parties),
        ];
    }

    private function txnKindLabel(string $type): string
    {
        return match ($type) {
            'in' => 'Money in',
            'out' => 'Money out',
            'transfer_in' => 'Transfer in',
            'transfer_out' => 'Transfer out',
            'opening' => 'Opening',
            default => $type ? ucwords(str_replace('_', ' ', $type)) : 'Entry',
        };
    }

    public function recordDocument(int $moneyAccountId, array $doc): int
    {
        if ($moneyAccountId <= 0) {
            return 0;
        }
        $this->get($moneyAccountId);
        $amount = Money::round($doc['amount']);
        $refType = $doc['reference_type'] ?? null;
        $refId = !empty($doc['reference_id']) ? (int) $doc['reference_id'] : null;
        if ($refType !== null && $refId !== null) {
            // Idempotency: one active document leg — but after reverse-to-draft the
            // invoice was voided in the wallet; allow a fresh leg on re-post.
            $reversed = DB::fetch(
                'SELECT id FROM money_account_txns
                  WHERE company_id = ? AND reference_type = ? AND reference_id = ?
                  LIMIT 1',
                [Context::companyId(), $refType . '_void', $refId]
            );
            if (!$reversed) {
                $dupe = DB::fetch(
                    'SELECT id FROM money_account_txns
                      WHERE company_id = ? AND reference_type = ? AND reference_id = ?
                        AND money_account_id = ? AND txn_type = ?
                      LIMIT 1',
                    [Context::companyId(), $refType, $refId, $moneyAccountId, $doc['txn_type']]
                );
                if ($dupe) {
                    return (int) $dupe['id'];
                }
            }
        }
        return $this->insertTxn([
            'money_account_id' => $moneyAccountId,
            'txn_date' => $doc['txn_date'] ?? date('Y-m-d'),
            'txn_type' => $doc['txn_type'],
            'amount' => Money::round($doc['amount']),
            'reference_type' => $doc['reference_type'] ?? null,
            'reference_id' => $doc['reference_id'] ?? null,
            'reference_no' => $doc['reference_no'] ?? null,
            'journal_entry_id' => $doc['journal_entry_id'] ?? null,
            'memo' => $doc['memo'] ?? null,
        ]);
    }

    /**
     * Legacy POS bug: wallet got (total − VAT) while invoice / GL used full total.
     * Adds one top-up row on the same wallet when still short.
     *
     * @return array{adjusted:bool,reason?:string,gap?:float,invoice_no?:string,txn_id?:int}
     */
    public function topUpSalesInvoiceMoneyIfShort(int $invoiceId): array
    {
        $inv = DB::fetch(
            'SELECT * FROM sales_invoices WHERE id = ? AND company_id = ?',
            [$invoiceId, Context::companyId()]
        );
        if (!$inv || !in_array((string) ($inv['status'] ?? ''), ['posted', 'paid', 'partial'], true)) {
            return ['adjusted' => false, 'reason' => 'not_posted'];
        }
        $total = Money::round((float) ($inv['total_amount'] ?? 0));
        $tax = Money::round((float) ($inv['tax_amount'] ?? 0));
        if ($tax <= 0.0001 || $total <= 0) {
            return ['adjusted' => false, 'reason' => 'no_tax'];
        }
        $rows = DB::fetchAll(
            'SELECT mat.*, ' . self::balanceEffectSql('mat') . ' AS balance_effect
             FROM ' . self::ledgerSql('mat') . '
             WHERE mat.company_id = ? AND mat.reference_type IN ("sales_invoice","sales","sales_invoice_vat_adj")
               AND mat.reference_id = ?',
            [Context::companyId(), $invoiceId]
        );
        $netIn = 0.0;
        $primaryWallet = 0;
        foreach ($rows as $row) {
            $eff = (float) self::effectOf($row);
            if ($eff > 0.0001) {
                $netIn += $eff;
                if ($primaryWallet <= 0 && !empty($row['money_account_id'])) {
                    $primaryWallet = (int) $row['money_account_id'];
                }
            }
        }
        $netIn = Money::round($netIn);
        $gap = Money::round($total - $netIn);
        if ($gap <= 0.0001) {
            return ['adjusted' => false, 'reason' => 'ok', 'recorded' => $netIn, 'expected' => $total];
        }
        if ($primaryWallet <= 0) {
            return ['adjusted' => false, 'reason' => 'no_wallet', 'gap' => $gap];
        }
        if (DB::fetch(
            'SELECT id FROM money_account_txns WHERE company_id = ? AND reference_type = "sales_invoice_vat_adj" AND reference_id = ? LIMIT 1',
            [Context::companyId(), $invoiceId]
        )) {
            return ['adjusted' => false, 'reason' => 'already_adjusted', 'gap' => $gap];
        }
        $txnId = $this->recordDocument($primaryWallet, [
            'txn_date' => $inv['invoice_date'] ?? date('Y-m-d'),
            'txn_type' => 'in',
            'amount' => $gap,
            'reference_type' => 'sales_invoice_vat_adj',
            'reference_id' => $invoiceId,
            'reference_no' => $inv['invoice_no'] ?? null,
            'journal_entry_id' => !empty($inv['journal_entry_id']) ? (int) $inv['journal_entry_id'] : null,
            'memo' => 'Sales VAT top-up · ' . (string) ($inv['invoice_no'] ?? ''),
        ]);

        return [
            'adjusted' => true,
            'gap' => $gap,
            'txn_id' => $txnId,
            'invoice_no' => (string) ($inv['invoice_no'] ?? ''),
        ];
    }

    /** @return array{count:int,items:array<int,array<string,mixed>>} */
    public function repairShortVatCashSales(?string $from = null, ?string $to = null): array
    {
        $params = [Context::companyId()];
        $sql = 'SELECT id FROM sales_invoices WHERE company_id = ? AND status IN ("posted","paid","partial") AND tax_amount > 0.0001';
        if ($from !== null && $from !== '') {
            $sql .= ' AND invoice_date >= ?';
            $params[] = $from;
        }
        if ($to !== null && $to !== '') {
            $sql .= ' AND invoice_date <= ?';
            $params[] = $to;
        }
        $done = [];
        foreach (DB::fetchAll($sql, $params) as $row) {
            $r = $this->topUpSalesInvoiceMoneyIfShort((int) $row['id']);
            if (!empty($r['adjusted'])) {
                $done[] = $r;
            }
        }

        return ['count' => count($done), 'items' => $done];
    }

    /**
     * Retire every wallet leg tied to a sales invoice (incl. VAT top-up) so reverse-to-draft
     * can post again without duplicate "Cash sale" lines or inflated balances.
     */
    public function retireSalesInvoiceWalletLegs(int $invoiceId, string $memo): void
    {
        $types = ['sales_invoice', 'sales', 'sales_invoice_vat_adj'];
        foreach ($types as $type) {
            $rows = DB::fetchAll(
                'SELECT id, memo FROM money_account_txns
                 WHERE company_id = ? AND reference_type = ? AND reference_id = ?',
                [Context::companyId(), $type, $invoiceId]
            );
            foreach ($rows as $row) {
                $note = trim((string) ($row['memo'] ?? ''));
                if ($memo !== '' && stripos($note, $memo) === false) {
                    $note = $note !== '' ? ($note . ' · ' . $memo) : $memo;
                }
                DB::update('money_account_txns', [
                    'reference_type' => $type . '_void',
                    'memo' => $note !== '' ? $note : null,
                ], 'id = ?', [(int) $row['id']]);
            }
        }
    }

    /**
     * Legacy: reverse-to-draft left multiple active sales_invoice rows on one invoice.
     *
     * @return array{count:int,items:array<int,array<string,mixed>>}
     */
    public function repairDuplicateSalesInvoiceWalletLegs(?string $from = null, ?string $to = null): array
    {
        $params = [Context::companyId()];
        $sql = 'SELECT si.id, si.invoice_no, si.total_amount, si.invoice_date
                FROM sales_invoices si
                WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
                  AND (
                    SELECT COUNT(*) FROM money_account_txns t
                    WHERE t.company_id = si.company_id
                      AND t.reference_type IN ("sales_invoice","sales")
                      AND t.reference_id = si.id
                  ) > 1';
        if ($from !== null && $from !== '') {
            $sql .= ' AND si.invoice_date >= ?';
            $params[] = $from;
        }
        if ($to !== null && $to !== '') {
            $sql .= ' AND si.invoice_date <= ?';
            $params[] = $to;
        }
        $done = [];
        foreach (DB::fetchAll($sql, $params) as $inv) {
            $invoiceId = (int) $inv['id'];
            $total = Money::round((float) ($inv['total_amount'] ?? 0));
            $rows = DB::fetchAll(
                'SELECT mat.*, ' . self::balanceEffectSql('mat') . ' AS balance_effect
                 FROM ' . self::ledgerSql('mat') . '
                 WHERE mat.company_id = ? AND mat.reference_type IN ("sales_invoice","sales")
                   AND mat.reference_id = ?
                 ORDER BY mat.id ASC',
                [Context::companyId(), $invoiceId]
            );
            $active = array_values(array_filter($rows, static fn (array $r): bool => (float) ($r['balance_effect'] ?? 0) > 0.0001));
            if (count($active) <= 1) {
                continue;
            }
            $keepId = (int) $active[array_key_last($active)]['id'];
            foreach ($active as $row) {
                if ((int) $row['id'] === $keepId) {
                    continue;
                }
                $type = (string) ($row['reference_type'] ?? 'sales_invoice');
                DB::update('money_account_txns', [
                    'reference_type' => $type . '_void',
                    'memo' => trim((string) ($row['memo'] ?? '') . ' · Duplicate leg retired'),
                ], 'id = ?', [(int) $row['id']]);
            }
            $this->topUpSalesInvoiceMoneyIfShort($invoiceId);
            $done[] = [
                'invoice_no' => (string) ($inv['invoice_no'] ?? ''),
                'kept_txn_id' => $keepId,
                'retired' => count($active) - 1,
                'expected_total' => $total,
            ];
        }

        return ['count' => count($done), 'items' => $done];
    }

    public function reverseDocument(string $refType, int $refId, string $memo): void
    {
        $rows = DB::fetchAll(
            'SELECT * FROM money_account_txns WHERE company_id = ? AND reference_type = ? AND reference_id = ?',
            [Context::companyId(), $refType, $refId]
        );
        // Every leg gets its own void row. A document that was posted, reversed and
        // posted again holds a second leg with the same account/amount/direction, so
        // pairing by COUNT (not "a void row already exists") keeps this idempotent for
        // repeated calls without silently dropping the second refund.
        $groups = [];
        foreach ($rows as $row) {
            $flip = in_array($row['txn_type'], ['in', 'transfer_in', 'opening'], true) ? 'out' : 'in';
            if ($row['txn_type'] === 'transfer_out') {
                $flip = 'in';
            }
            $key = (int) $row['money_account_id'] . '|' . $row['amount'] . '|' . $flip;
            if (!isset($groups[$key])) {
                $groups[$key] = ['row' => $row, 'flip' => $flip, 'count' => 0];
            }
            $groups[$key]['count']++;
        }
        foreach ($groups as $group) {
            $row = $group['row'];
            $flip = $group['flip'];
            $voided = DB::fetch(
                'SELECT COUNT(*) AS c FROM money_account_txns
                 WHERE company_id = ? AND reference_type = ? AND reference_id = ?
                   AND money_account_id = ? AND amount = ? AND txn_type = ?',
                [
                    Context::companyId(),
                    $refType . '_void',
                    $refId,
                    (int) $row['money_account_id'],
                    $row['amount'],
                    $flip,
                ]
            );
            $missing = $group['count'] - (int) ($voided['c'] ?? 0);
            for ($i = 0; $i < $missing; $i++) {
                $this->insertTxn([
                    'money_account_id' => (int) $row['money_account_id'],
                    'txn_date' => date('Y-m-d'),
                    'txn_type' => $flip,
                    'amount' => $row['amount'],
                    'reference_type' => $refType . '_void',
                    'reference_id' => $refId,
                    'reference_no' => $row['reference_no'],
                    'memo' => $memo,
                ]);
            }
        }
    }

    public function resolveForPayment(array $data): array
    {
        $moneyId = (int) ($data['money_account_id'] ?? 0);
        if ($moneyId <= 0) {
            return $data;
        }
        $acc = $this->get($moneyId);
        if ((int) $acc['is_active'] !== 1) {
            throw new AppException('This money account is inactive', 422);
        }
        $data['account_id'] = (int) $acc['gl_account_id'];
        $data['money_account_id'] = $moneyId;
        $data['money_account'] = $acc;
        return $data;
    }

    public function balance(int $id): float
    {
        $row = $this->ledgerAggregate($id, null, false);
        return Money::round($row['net']);
    }

    /** Ledger balance strictly before a date — the opening of a statement window. */
    public function openingBefore(int $id, string $date): float
    {
        $row = $this->ledgerAggregate($id, $date, true);
        return Money::round($row['net']);
    }

    /** Active money account that posts to a given GL account (the cash book of that GL). */
    public function accountForGl(int $glId): ?array
    {
        if ($glId <= 0) {
            return null;
        }
        $row = DB::fetch(
            'SELECT * FROM money_accounts
              WHERE company_id = ? AND gl_account_id = ? AND is_active = 1
              ORDER BY id ASC LIMIT 1',
            [Context::companyId(), $glId]
        );
        return $row ?: null;
    }

    /** Active wallet reserved for sales/VAT tax collections (name or code contains tax/vat). */
    public function resolveTaxCollectionAccount(int $companyId, int $branchId = 0): ?array
    {
        $rows = DB::fetchAll(
            'SELECT * FROM money_accounts
             WHERE company_id = ? AND is_active = 1
               AND (
                 LOWER(name) LIKE "%tax%" OR LOWER(name) LIKE "%vat%"
                 OR LOWER(COALESCE(code, "")) LIKE "%tax%" OR LOWER(COALESCE(code, "")) LIKE "%vat%"
               )
             ORDER BY (branch_id = ?) DESC, (branch_id IS NULL) ASC, id ASC
             LIMIT 5',
            [$companyId, $branchId]
        );

        return $rows[0] ?? null;
    }

    /**
     * Preferred wallet → wallet mapped to the GL account → branch cash wallet →
     * any active wallet. Returns null only when no wallet exists at all.
     */
    public function resolveCashAccount(int $preferredId = 0, int $branchId = 0, int $glId = 0): ?array
    {
        $cid = Context::companyId();
        if ($preferredId > 0) {
            $row = DB::fetch(
                'SELECT * FROM money_accounts WHERE id = ? AND company_id = ? AND is_active = 1',
                [$preferredId, $cid]
            );
            if ($row) {
                return $row;
            }
        }
        if ($glId > 0) {
            $row = $this->accountForGl($glId);
            if ($row) {
                return $row;
            }
        }
        if ($branchId > 0) {
            $row = DB::fetch(
                "SELECT * FROM money_accounts
                  WHERE company_id = ? AND is_active = 1 AND account_type = 'cash'
                    AND (branch_id = ? OR branch_id IS NULL)
                  ORDER BY (branch_id IS NULL) ASC, id ASC LIMIT 1",
                [$cid, $branchId]
            );
            if ($row) {
                return $row;
            }
        }
        $row = DB::fetch(
            "SELECT * FROM money_accounts
              WHERE company_id = ? AND is_active = 1 AND account_type = 'cash'
              ORDER BY id ASC LIMIT 1",
            [$cid]
        );
        if (!$row) {
            $row = DB::fetch(
                'SELECT * FROM money_accounts WHERE company_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1',
                [$cid]
            );
        }
        return $row ?: null;
    }

    /**
     * Net of the money ledger under the ONE CENTRAL BALANCE POLICY.
     *
     * OPENING BALANCE + EFFECT of every movement up to the requested date, where a
     * movement's EFFECT is 0 only for voided documents and `*_void` reversal rows
     * (balanceEffectSql()). The date of a movement is never a reason to drop it: money
     * that moved must be counted, or this wallet would contradict the GL account that
     * received the very same posting.
     *
     * `opening_balance` is the wallet's balance as at its opening date, so it counts
     * once on/after that date (it is skipped while an explicit txn_type='opening' row
     * exists, which create() writes). Movements dated before that cut-over are counted
     * too, and the payload says so (`pre_opening`) so the caller can warn the user.
     */
    private function ledgerAggregate(int $id, ?string $date, bool $before): array
    {
        $cid = Context::companyId();
        $acc = DB::fetch(
            'SELECT opening_balance, opening_date FROM money_accounts WHERE id = ? AND company_id = ?',
            [$id, $cid]
        );
        $openAmount = (float) ($acc['opening_balance'] ?? 0);
        $openDate = trim((string) ($acc['opening_date'] ?? ''));

        // No opening-date filter here: every posted movement counts, whenever it happened.
        $where = ['mat.company_id = ?', 'mat.money_account_id = ?'];
        $params = [$cid, $id];
        if ($date !== null && $date !== '') {
            $where[] = $before ? 'mat.txn_date < ?' : 'mat.txn_date <= ?';
            $params[] = $date;
        }
        $row = DB::fetch(
            'SELECT COALESCE(SUM(' . self::balanceEffectSql('mat') . '), 0) t
             FROM ' . self::ledgerSql('mat') . '
             WHERE ' . implode(' AND ', $where),
            $params
        );
        $net = (float) ($row['t'] ?? 0);

        // The manual opening_balance column is the wallet's balance at the START of its opening
        // date, so it counts from that date onward — "now" when no date is asked for, which makes
        // balance() exactly balanceAsOf(today) and keeps the KPI, the statement and the session
        // expected figure on the same story.
        $asOf = ($date === null || $date === '') ? date('Y-m-d') : (string) $date;
        $applied = false;
        $hasOpeningTxn = false;
        if ($openAmount != 0.0) {
            $hasOpeningTxn = (int) (DB::fetch(
                "SELECT COUNT(*) n FROM money_account_txns
                  WHERE company_id = ? AND money_account_id = ? AND txn_type = 'opening'",
                [$cid, $id]
            )['n'] ?? 0) > 0;
            if (!$hasOpeningTxn && ($openDate === '' || $openDate <= $asOf)) {
                $net += $openAmount;
                $applied = true;
            }
        }
        return [
            'net' => $net,
            'opening_balance' => Money::round($openAmount),
            'opening_applied' => $applied,
            'opening_row' => $hasOpeningTxn,
            'opening_date' => $openDate !== '' ? $openDate : null,
        ];
    }

    private function balanceAt(int $id, ?string $date, bool $before): float
    {
        $row = $this->ledgerAggregate($id, $date, $before);
        return Money::round($row['net']);
    }

    private function insertTxn(array $row): int
    {
        $row['company_id'] = Context::companyId();
        $row['created_by'] = Context::userId();
        $row['amount'] = Money::round($row['amount']);
        return DB::insert('money_account_txns', $row);
    }

    private function normalizeType($type): string
    {
        $type = strtolower(trim((string) $type));
        $ok = ['cash', 'bank', 'mobile', 'wallet', 'card', 'other'];
        if (!in_array($type, $ok, true)) {
            throw new AppException('Invalid account type', 422);
        }
        return $type;
    }

    private function glAccountIdFromPayload(array $data): int
    {
        foreach (['gl_account_id', 'gl_account'] as $key) {
            if (!isset($data[$key]) || $data[$key] === '' || $data[$key] === null) {
                continue;
            }
            $raw = $data[$key];
            if (is_array($raw)) {
                $raw = $raw[0] ?? 0;
            }
            $id = (int) $raw;
            if ($id > 0) {
                return $id;
            }
        }
        return 0;
    }

    private function resolveGl(int $glId, string $type, string $provider = '', string $name = ''): int
    {
        $cid = Context::companyId();
        AccountingService::ensureCoreGlAccounts($cid);
        AccountingService::ensureMoneyGlAccounts($cid);
        if ($glId > 0) {
            $row = DB::fetch('SELECT * FROM accounts WHERE id = ? AND company_id = ? AND is_active = 1', [$glId, $cid]);
            if (!$row || ($row['account_type'] ?? '') !== 'asset') {
                throw new AppException('GL account must be an asset. Revenue and expense accounts cannot be linked.', 422);
            }
            if (!AccountingService::isPostableMoneyGl($row)) {
                throw new AppException('Choose a postable cash, bank, or mobile-money GL — not a header, revenue, or expense account.', 422);
            }
            return (int) $row['id'];
        }
        $id = self::suggestGlId($cid, $type, $provider, $name);
        if ($id <= 0) {
            throw new AppException(
                'No matching asset GL account was found. Open Chart of accounts (Cash 1000, Bank 1010, Mobile 1031+) '
                . 'or pick a GL account on the form — revenue/expense accounts cannot be linked to a wallet.',
                422
            );
        }
        return $id;
    }

    private function assertUniqueCode(string $code, ?int $ignoreId = null): void
    {
        $sql = 'SELECT id FROM money_accounts WHERE company_id = ? AND code = ?';
        $params = [Context::companyId(), $code];
        if ($ignoreId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreId;
        }
        if (DB::fetch($sql, $params)) {
            throw new AppException('This account code is already used', 422);
        }
    }
}
