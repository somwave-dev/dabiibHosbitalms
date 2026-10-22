<?php

class CashSessionService
{
    public function __construct()
    {
        self::ensureSchema();
    }

    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;

        if (!DB::fetch("SHOW TABLES LIKE 'cash_sessions'")) {
            DB::execute("CREATE TABLE cash_sessions (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                company_id BIGINT UNSIGNED NOT NULL,
                branch_id BIGINT UNSIGNED NOT NULL,
                location_id BIGINT UNSIGNED DEFAULT NULL,
                money_account_id BIGINT UNSIGNED NOT NULL,
                session_no VARCHAR(40) NOT NULL,
                session_date DATE NOT NULL,
                cashier_id BIGINT UNSIGNED NOT NULL,
                opened_at DATETIME NOT NULL,
                opening_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
                closed_at DATETIME DEFAULT NULL,
                expected_amount DECIMAL(18,4) DEFAULT NULL,
                actual_amount DECIMAL(18,4) DEFAULT NULL,
                variance_amount DECIMAL(18,4) DEFAULT NULL,
                cash_in_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
                cash_out_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
                breakdown_json LONGTEXT DEFAULT NULL,
                variance_reason VARCHAR(120) DEFAULT NULL,
                notes TEXT DEFAULT NULL,
                status ENUM('open','closed','void') NOT NULL DEFAULT 'open',
                closed_by BIGINT UNSIGNED DEFAULT NULL,
                created_by BIGINT UNSIGNED DEFAULT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_cash_session_no (company_id, session_no),
                KEY idx_cash_session_open (company_id, branch_id, cashier_id, status),
                KEY idx_cash_session_date (company_id, session_date),
                KEY idx_cash_session_account (money_account_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        }

        if (!DB::fetch("SHOW TABLES LIKE 'cash_session_counts'")) {
            DB::execute("CREATE TABLE cash_session_counts (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                cash_session_id BIGINT UNSIGNED NOT NULL,
                denomination DECIMAL(18,4) NOT NULL,
                quantity INT NOT NULL DEFAULT 0,
                line_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
                PRIMARY KEY (id),
                KEY idx_csc_session (cash_session_id),
                CONSTRAINT fk_csc_session FOREIGN KEY (cash_session_id) REFERENCES cash_sessions (id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        }
    }

    public function list(array $filters = []): array
    {
        $cid = Context::companyId();
        $where = ['cs.company_id = ?'];
        $params = [$cid];
        if (!empty($filters['status'])) {
            $where[] = 'cs.status = ?';
            $params[] = $filters['status'];
        }
        if (!empty($filters['from'])) {
            $where[] = 'cs.session_date >= ?';
            $params[] = $filters['from'];
        }
        if (!empty($filters['to'])) {
            $where[] = 'cs.session_date <= ?';
            $params[] = $filters['to'];
        }
        if (!empty($filters['branch_id'])) {
            $where[] = 'cs.branch_id = ?';
            $params[] = (int) $filters['branch_id'];
        }
        if (!empty($filters['cashier_id'])) {
            $where[] = 'cs.cashier_id = ?';
            $params[] = (int) $filters['cashier_id'];
        }
        $sql = 'SELECT cs.*, u.full_name AS cashier_name, u.username AS cashier_username,
                       b.name AS branch_name, l.name AS location_name, ma.name AS money_account_name, ma.code AS money_account_code
                FROM cash_sessions cs
                LEFT JOIN users u ON u.id = cs.cashier_id
                LEFT JOIN branches b ON b.id = cs.branch_id
                LEFT JOIN locations l ON l.id = cs.location_id
                LEFT JOIN money_accounts ma ON ma.id = cs.money_account_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY cs.session_date DESC, cs.id DESC
                LIMIT 200';
        return DB::fetchAll($sql, $params);
    }

    public function current(?int $cashierId = null): ?array
    {
        $cid = Context::companyId();
        $uid = $cashierId ?: Context::userId();
        $row = DB::fetch(
            'SELECT cs.* FROM cash_sessions cs
             WHERE cs.company_id = ? AND cs.cashier_id = ? AND cs.status = "open"
             ORDER BY cs.id DESC LIMIT 1',
            [$cid, $uid]
        );
        return $row ? $this->enrich($row) : null;
    }

    /**
     * Auto-close sessions older than 24h, then ensure this user has an open session.
     * Called on login and Cash closing — no manual Open required.
     */
    public function ensureActive(?string &$error = null): ?array
    {
        $error = null;
        self::ensureSchema();
        try {
            $this->autoCloseStale();
        } catch (Throwable $e) {
            // ignore
        }
        $open = $this->current();
        if ($open) {
            return $open;
        }
        try {
            return $this->open([
                'branch_id' => Context::branchId(),
                'location_id' => Context::locationId(),
                'session_date' => date('Y-m-d'),
            ]);
        } catch (Throwable $e) {
            $error = $e instanceof AppException ? $e->getMessage() : 'Could not open cash session';
            Logger::error('Cash session ensure failed', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /** Close any open session open 24+ hours (actual = expected, no user click). */
    public function autoCloseStale(): int
    {
        self::ensureSchema();
        $cid = Context::companyId();
        $stale = DB::fetchAll(
            'SELECT id FROM cash_sessions
             WHERE company_id = ? AND status = "open"
               AND opened_at <= DATE_SUB(NOW(), INTERVAL 24 HOUR)',
            [$cid]
        );
        $n = 0;
        foreach ($stale as $row) {
            try {
                DB::transaction(function () use ($row, &$n) {
                    $locked = DB::fetch(
                        'SELECT * FROM cash_sessions WHERE id = ? AND status = "open" FOR UPDATE',
                        [(int) $row['id']]
                    );
                    if (!$locked) {
                        return;
                    }
                    $calc = $this->calculate($locked);
                    $expected = (float) $calc['expected_cash'];
                    DB::update('cash_sessions', [
                        'closed_at' => date('Y-m-d H:i:s'),
                        'expected_amount' => $expected,
                        'actual_amount' => $expected,
                        'variance_amount' => 0,
                        'cash_in_total' => $calc['cash_in_total'],
                        'cash_out_total' => $calc['cash_out_total'],
                        'breakdown_json' => json_encode($calc['breakdown']),
                        'variance_reason' => 'Auto-closed after 24 hours',
                        'notes' => trim(((string) ($locked['notes'] ?? '')) . "\nAuto-closed after 24 hours"),
                        'status' => 'closed',
                        'closed_by' => Context::userId() ?: (int) $locked['cashier_id'],
                    ], 'id = ?', [(int) $locked['id']]);
                    $n++;
                });
            } catch (Throwable $e) {
                // continue
            }
        }
        return $n;
    }

    public function get(int $id): array
    {
        $row = DB::fetch(
            'SELECT cs.*, u.full_name AS cashier_name, u.username AS cashier_username,
                    b.name AS branch_name, l.name AS location_name, ma.name AS money_account_name, ma.code AS money_account_code
             FROM cash_sessions cs
             LEFT JOIN users u ON u.id = cs.cashier_id
             LEFT JOIN branches b ON b.id = cs.branch_id
             LEFT JOIN locations l ON l.id = cs.location_id
             LEFT JOIN money_accounts ma ON ma.id = cs.money_account_id
             WHERE cs.id = ? AND cs.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Cash session not found', 404);
        }
        return $this->enrich($row);
    }

    public function suggestOpening(array $opts = []): array
    {
        MoneyAccountService::ensureSchema();
        $cid = Context::companyId();
        $branchId = (int) ($opts['branch_id'] ?? Context::branchId());
        $account = $this->resolveCashAccount($branchId, (int) ($opts['money_account_id'] ?? 0));
        $prev = DB::fetch(
            'SELECT id, session_no, actual_amount, closed_at, session_date
             FROM cash_sessions
             WHERE company_id = ? AND branch_id = ? AND status = "closed"
             ORDER BY closed_at DESC, id DESC LIMIT 1',
            [$cid, $branchId]
        );
        // Real money in the system (all wallets) — never carry previous expected
        // (that caused Close early to keep adding the same day net over and over).
        $allBal = $this->allWalletsBalance();
        $cashBal = (new MoneyAccountService())->balance((int) $account['id']);
        return [
            'money_account' => [
                'id' => (int) $account['id'],
                'name' => $account['name'],
                'code' => $account['code'],
                'balance' => Money::round($cashBal),
            ],
            'all_wallets_balance' => Money::round($allBal),
            'previous_session' => $prev ? [
                'id' => (int) $prev['id'],
                'session_no' => $prev['session_no'],
                'session_date' => $prev['session_date'],
                'closing_amount' => Money::round((float) ($prev['actual_amount'] ?? 0)),
                'closed_at' => $prev['closed_at'],
            ] : null,
            // The session is bound to ONE wallet, so its opening must be that
            // wallet's ledger balance — suggesting the all-wallets total made
            // Expected/Actual impossible to reconcile against the wallet.
            'suggested_opening' => Money::round($cashBal),
            'source' => 'wallet_balance',
        ];
    }

    /**
     * Sum of every active money account (Cash + EVC + Zaad + Bank…) — the real money.
     *
     * Uses the ONE CENTRAL BALANCE POLICY without any date filter: a movement that really
     * happened always moves the balance, whenever it is dated. Each wallet's manual
     * opening_balance is added once (only when it has no explicit 'opening' ledger row).
     */
    public function allWalletsBalance(): float
    {
        MoneyAccountService::ensureSchema();
        $cid = Context::companyId();
        $row = DB::fetch(
            'SELECT COALESCE(SUM(' . MoneyAccountService::balanceEffectSql('t') . '), 0) t
             FROM ' . MoneyAccountService::ledgerSql('t') . '
             INNER JOIN money_accounts ma ON ma.id = t.money_account_id
             WHERE t.company_id = ? AND ma.company_id = ? AND ma.is_active = 1',
            [$cid, $cid]
        );
        $bal = (float) ($row['t'] ?? 0);
        // The column opening_balance is real money at the wallet's opening date and counts once
        // per wallet that has no explicit 'opening' ledger entry — and only once that date has
        // been reached, exactly like balanceAsOf(), so this figure always equals the wallet KPI.
        $col = DB::fetch(
            "SELECT COALESCE(SUM(ma.opening_balance), 0) t
             FROM money_accounts ma
             WHERE ma.company_id = ? AND ma.is_active = 1
               AND (ma.opening_date IS NULL OR ma.opening_date <= CURDATE())
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t2
                 WHERE t2.company_id = ma.company_id AND t2.money_account_id = ma.id
                   AND t2.txn_type = 'opening'
               )",
            [$cid]
        );
        return Money::round($bal + (float) ($col['t'] ?? 0));
    }

    public function open(array $data): array
    {
        AuthorizationService::requirePermission('money.view');
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $uid = Context::userId();
            $branchId = (int) ($data['branch_id'] ?? Context::branchId() ?? 0);
            if ($branchId <= 0) {
                $fallback = DB::fetch(
                    'SELECT id FROM branches WHERE company_id = ? ORDER BY is_head_office DESC, id ASC LIMIT 1',
                    [$cid]
                );
                $branchId = (int) ($fallback['id'] ?? 0);
            }
            if ($branchId <= 0) {
                throw new AppException('No branch found. Create a branch under Settings → Organization.', 422);
            }
            $locationId = !empty($data['location_id']) ? (int) $data['location_id'] : (Context::locationId() ?: null);
            if (!$locationId) {
                $loc = DB::fetch(
                    'SELECT id FROM locations WHERE company_id = ? AND branch_id = ? ORDER BY is_default DESC, id ASC LIMIT 1',
                    [$cid, $branchId]
                );
                $locationId = $loc ? (int) $loc['id'] : null;
            }
            AuthorizationService::assertBranch($branchId);

            $open = DB::fetch(
                'SELECT id, session_no FROM cash_sessions
                 WHERE company_id = ? AND cashier_id = ? AND status = "open" LIMIT 1',
                [$cid, $uid]
            );
            if ($open) {
                return $this->get((int) $open['id']);
            }

            $account = $this->resolveCashAccount($branchId, (int) ($data['money_account_id'] ?? 0));
            $suggest = $this->suggestOpening([
                'branch_id' => $branchId,
                'money_account_id' => (int) $account['id'],
            ]);
            $opening = array_key_exists('opening_amount', $data) && $data['opening_amount'] !== '' && $data['opening_amount'] !== null
                ? Money::round($data['opening_amount'])
                : (float) $suggest['suggested_opening'];
            if ($opening < 0) {
                throw new AppException('Opening cash cannot be negative', 422);
            }

            $no = DocumentNumber::next($cid, 'CS', 'CS-');
            $id = DB::insert('cash_sessions', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'location_id' => $locationId,
                'money_account_id' => (int) $account['id'],
                'session_no' => $no,
                'session_date' => $data['session_date'] ?? date('Y-m-d'),
                'cashier_id' => $uid,
                'opened_at' => date('Y-m-d H:i:s'),
                'opening_amount' => $opening,
                'status' => 'open',
                'created_by' => $uid,
            ]);
            AuditService::log('CREATE', 'cash_session', $id);
            return $this->get($id);
        });
    }

    public function preview(int $id): array
    {
        $session = $this->get($id);
        if ($session['status'] !== 'open') {
            return $session;
        }
        $calc = $this->calculate($session);
        return array_merge($session, [
            'preview' => $calc,
            'expected_amount' => $calc['expected_cash'],
            'cash_in_total' => $calc['cash_in_total'],
            'cash_out_total' => $calc['cash_out_total'],
            'breakdown' => $calc['breakdown'],
            'wallet_reconciliation' => $calc['wallet_reconciliation'],
        ]);
    }

    public function close(int $id, array $data): array
    {
        AuthorizationService::requirePermission('money.view');
        return DB::transaction(function () use ($id, $data) {
            $session = DB::fetch(
                'SELECT * FROM cash_sessions WHERE id = ? AND company_id = ? FOR UPDATE',
                [$id, Context::companyId()]
            );
            if (!$session) {
                throw new AppException('Cash session not found', 404);
            }
            if ($session['status'] !== 'open') {
                throw new AppException('Session is already ' . $session['status'], 422);
            }
            $uid = Context::userId();
            $isOwner = (int) $session['cashier_id'] === $uid;
            $isManager = AuthorizationService::can('money.update') || AuthorizationService::can('accounting.manage');
            if (!$isOwner && !$isManager) {
                throw new AppException('Only the cashier or a manager can close this session', 403);
            }

            $calc = $this->calculate($session);
            $actual = Money::round($data['actual_amount'] ?? 0);
            if ($actual < 0) {
                throw new AppException('Actual cash cannot be negative', 422);
            }
            $expected = (float) $calc['expected_cash'];
            $variance = Money::round($actual - $expected);
            $reason = trim((string) ($data['variance_reason'] ?? ''));
            $notes = trim((string) ($data['notes'] ?? ''));
            if (abs($variance) > 0.0001 && $reason === '') {
                throw new AppException('Variance reason is required when counted cash differs from expected', 422);
            }

            DB::execute('DELETE FROM cash_session_counts WHERE cash_session_id = ?', [$id]);
            $counts = $data['counts'] ?? [];
            if (is_array($counts)) {
                foreach ($counts as $c) {
                    $den = Money::round($c['denomination'] ?? 0);
                    $qty = (int) ($c['quantity'] ?? 0);
                    if ($den <= 0 || $qty <= 0) {
                        continue;
                    }
                    DB::insert('cash_session_counts', [
                        'cash_session_id' => $id,
                        'denomination' => $den,
                        'quantity' => $qty,
                        'line_amount' => Money::round($den * $qty),
                    ]);
                }
            }

            DB::update('cash_sessions', [
                'opening_amount' => $calc['opening_cash'],
                'closed_at' => date('Y-m-d H:i:s'),
                'expected_amount' => $expected,
                'actual_amount' => $actual,
                'variance_amount' => $variance,
                'cash_in_total' => $calc['cash_in_total'],
                'cash_out_total' => $calc['cash_out_total'],
                'breakdown_json' => json_encode($calc['breakdown']),
                'variance_reason' => $reason !== '' ? $reason : null,
                'notes' => $notes !== '' ? $notes : null,
                'status' => 'closed',
                'closed_by' => $uid,
            ], 'id = ?', [$id]);

            AuditService::log('CLOSE', 'cash_session', $id, $session, [
                'expected' => $expected,
                'actual' => $actual,
                'variance' => $variance,
            ]);
            return $this->get($id);
        });
    }

    /**
     * All money in/out across wallets during THIS session only
     * (from opened_at → now/close). Opening is real all-wallets balance at open;
     * expected tracks live wallet total and never double-counts after Close early.
     */
    private function calculate(array $session): array
    {
        $openedAt = (string) ($session['opened_at'] ?? date('Y-m-d H:i:s'));
        $from = $openedAt;
        $closedAt = $session['closed_at'] ?: date('Y-m-d H:i:s');
        $cid = Context::companyId();
        $walletsNow = $this->allWalletsBalance();

        $txns = DB::fetchAll(
            'SELECT t.*, p.party_type, p.direction AS pay_direction, ma.account_type, ma.name AS wallet_name,
                    ' . MoneyAccountService::balanceEffectSql('t') . ' AS balance_effect,
                    ' . MoneyAccountService::docStatusSql('t') . ' AS doc_status
             FROM ' . MoneyAccountService::ledgerSql('t') . '
             LEFT JOIN payments p ON t.reference_type = "payment" AND p.id = t.reference_id
             INNER JOIN money_accounts ma ON ma.id = t.money_account_id
             WHERE t.company_id = ?
               AND t.created_at > ? AND t.created_at <= ?
               AND t.txn_type <> "opening"
             ORDER BY t.id ASC',
            [$cid, $from, $closedAt]
        );

        // Fallback: posted payments in the window that somehow lack a money txn.
        // Posted only, and every wallet counts from its own ledger (money that moved
        // cannot be dropped just because its date is before the wallet's opening date).
        $payRows = DB::fetchAll(
            'SELECT p.*, "payment" AS reference_type, p.id AS reference_id
             FROM payments p
             WHERE p.company_id = ? AND p.status = "posted"
               AND COALESCE(p.posted_at, p.created_at) > ? AND COALESCE(p.posted_at, p.created_at) <= ?
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t
                 WHERE t.company_id = p.company_id AND t.reference_type = "payment" AND t.reference_id = p.id
               )',
            [$cid, $from, $closedAt]
        );

        $buckets = [
            'cash_sales' => 0.0,
            'customer_payments' => 0.0,
            'other_cash_in' => 0.0,
            'transfers_in' => 0.0,
            'expenses' => 0.0,
            'refunds' => 0.0,
            'supplier_payments' => 0.0,
            'transfers_out' => 0.0,
            'other_cash_out' => 0.0,
        ];

        foreach ($txns as $t) {
            // A row with effect 0 is a void document / `*_void` reversal / unknown txn type:
            // it must not move a session bucket (the buckets have to sum to the real balance
            // movement). A row dated before its wallet's opening date is NOT one of those:
            // that money really moved, so it is counted like everywhere else.
            if (abs(MoneyAccountService::effectOf($t)) < 0.0001) {
                continue;
            }
            $this->bucketTxn($buckets, $t);
        }
        foreach ($payRows as $p) {
            $amt = Money::round($p['amount'] ?? 0);
            if ($amt <= 0) {
                continue;
            }
            $dir = (string) ($p['direction'] ?? '');
            $party = (string) ($p['party_type'] ?? '');
            if ($dir === 'in' || $party === 'customer') {
                $refNo = (string) ($p['payment_no'] ?? '');
                if (stripos($refNo, 'POS') !== false) {
                    $buckets['cash_sales'] += $amt;
                } else {
                    $buckets['customer_payments'] += $amt;
                }
            } elseif ($dir === 'out' || $party === 'supplier') {
                $buckets['supplier_payments'] += $amt;
            }
        }

        foreach ($buckets as $k => $v) {
            $buckets[$k] = Money::round($v);
        }

        $cashIn = Money::round(
            $buckets['cash_sales'] + $buckets['customer_payments'] + $buckets['other_cash_in'] + $buckets['transfers_in']
        );
        $cashOut = Money::round(
            $buckets['expenses'] + $buckets['refunds'] + $buckets['supplier_payments'] + $buckets['transfers_out'] + $buckets['other_cash_out']
        );

        // For open sessions: opening = wallets now − session net (keeps Expected = real money).
        // For closed sessions: keep the stored opening used when closed.
        if (($session['status'] ?? '') === 'open' || empty($session['closed_at'])) {
            $opening = Money::round($walletsNow - $cashIn + $cashOut);
            $expected = Money::round($walletsNow);
        } else {
            $opening = Money::round($session['opening_amount']);
            $expected = Money::round($opening + $cashIn - $cashOut);
        }

        // ---- Selected-wallet reconciliation -------------------------------
        // The session is bound to one money account, so the wallet must reconcile
        // on its own ledger too: opening + in − out = expected, and any gap against
        // the wallet's real ledger balance is reported, never hidden.
        $walletId = (int) ($session['money_account_id'] ?? 0);
        $wallet = null;
        $walletOpening = 0.0;
        $walletIn = 0.0;
        $walletOut = 0.0;
        $walletActual = 0.0;
        if ($walletId > 0) {
            $money = new MoneyAccountService();
            try {
                $wallet = $money->get($walletId);
            } catch (AppException $e) {
                $wallet = null;
            }
            if ($wallet) {
                // Same ONE CENTRAL BALANCE POLICY as everywhere else: the session's wallet
                // view must not resurrect a voided / pre-opening movement.
                $walletOpening = $money->balanceAsOf($walletId, $from);
                foreach ($txns as $t) {
                    if ((int) $t['money_account_id'] !== $walletId) {
                        continue;
                    }
                    $eff = Money::round(MoneyAccountService::effectOf($t));
                    if ($eff > 0) {
                        $walletIn += $eff;
                    } elseif ($eff < 0) {
                        $walletOut += abs($eff);
                    }
                }
                $asOf = !empty($session['closed_at']) ? (string) $session['closed_at'] : $closedAt;
                $walletActual = $money->balanceAsOf($walletId, $asOf);
            }
        }
        $walletExpected = Money::round($walletOpening + $walletIn - $walletOut);
        $walletReconciliation = [
            'wallet_id' => $walletId ?: null,
            'wallet_name' => $wallet['name'] ?? null,
            'opening' => Money::round($walletOpening),
            'opening_recorded' => Money::round((float) ($session['opening_amount'] ?? 0)),
            'money_in' => Money::round($walletIn),
            'money_out' => Money::round($walletOut),
            'expected' => $walletExpected,
            'actual' => Money::round($walletActual),
            'difference' => Money::round($walletActual - $walletExpected),
            'opening_difference' => Money::round((float) ($session['opening_amount'] ?? 0) - $walletOpening),
        ];

        return [
            'opening_cash' => $opening,
            'cash_in_total' => $cashIn,
            'cash_out_total' => $cashOut,
            'expected_cash' => $expected,
            'all_wallets_balance' => Money::round($walletsNow),
            'breakdown' => $buckets,
            'wallet_reconciliation' => $walletReconciliation,
            'txn_count' => count($txns) + count($payRows),
            'window' => ['from' => $from, 'to' => $closedAt],
            'scope' => 'all_wallets',
        ];
    }

    private function bucketTxn(array &$buckets, array $t): void
    {
        $amt = Money::round($t['amount']);
        $type = (string) $t['txn_type'];
        $ref = (string) ($t['reference_type'] ?? '');
        $isIn = in_array($type, ['in', 'transfer_in'], true);

        if ($type === 'transfer_in') {
            $buckets['transfers_in'] += $amt;
            return;
        }
        if ($type === 'transfer_out') {
            $buckets['transfers_out'] += $amt;
            return;
        }
        if ($isIn) {
            if ($ref === 'payment' && ($t['party_type'] ?? '') === 'customer') {
                if (stripos((string) ($t['memo'] ?? ''), 'pos') !== false
                    || stripos((string) ($t['reference_no'] ?? ''), 'POS') !== false) {
                    $buckets['cash_sales'] += $amt;
                } else {
                    $buckets['customer_payments'] += $amt;
                }
            } elseif (in_array($ref, ['sales_invoice', 'sales', 'pos'], true)) {
                $buckets['cash_sales'] += $amt;
            } else {
                $buckets['other_cash_in'] += $amt;
            }
            return;
        }
        if ($ref === 'expense') {
            $buckets['expenses'] += $amt;
        } elseif (in_array($ref, ['sales_return', 'refund', 'payment_void'], true)) {
            $buckets['refunds'] += $amt;
        } elseif ($ref === 'payment' && ($t['party_type'] ?? '') === 'supplier') {
            $buckets['supplier_payments'] += $amt;
        } else {
            $buckets['other_cash_out'] += $amt;
        }
    }

    /**
     * Comprehensive Daily Cash Closing.
     * Opening → Money In / Money Out by real source → Expected per wallet → counted / variance.
     * Cash movement is the single source of truth (money_account_txns), enriched with
     * payment allocations so "today's sales" and "old receivables / payables" are separated.
     */
    public function dayReport(array $filters = []): array
    {
        self::ensureSchema();
        MoneyAccountService::ensureSchema();
        $cid = Context::companyId();
        $from = !empty($filters['from']) ? (string) $filters['from'] : date('Y-m-d');
        $to = !empty($filters['to']) ? (string) $filters['to'] : $from;
        if ($to < $from) {
            [$from, $to] = [$to, $from];
        }
        $branchId = (int) ($filters['branch_id'] ?? 0);
        $cashierId = (int) ($filters['cashier_id'] ?? 0);
        $walletId = (int) ($filters['money_account_id'] ?? 0);

        // 1) Wallets — Cash + EVC + Zaad + Bank + every active money account.
        $wSql = 'SELECT ma.id, ma.name, ma.code, ma.account_type, ma.provider, ma.opening_date, ma.opening_balance,
                        (SELECT COUNT(*) FROM money_account_txns t
                         WHERE t.company_id = ma.company_id AND t.money_account_id = ma.id
                           AND t.txn_type = "opening") AS opening_rows
                 FROM money_accounts ma
                 WHERE ma.company_id = ? AND ma.is_active = 1';
        $wParams = [$cid];
        if ($branchId > 0) {
            $wSql .= ' AND (ma.branch_id IS NULL OR ma.branch_id = ?)';
            $wParams[] = $branchId;
        }
        if ($walletId > 0) {
            $wSql .= ' AND ma.id = ?';
            $wParams[] = $walletId;
        }
        $wSql .= ' ORDER BY FIELD(ma.account_type, "cash", "mobile", "bank", "wallet", "card", "other"), ma.name';
        $wallets = DB::fetchAll($wSql, $wParams);
        if ($walletId > 0 && !$wallets) {
            throw new AppException('Money account not found', 404);
        }
        $walletIds = array_map(static fn ($w) => (int) $w['id'], $wallets);

        // 2) Opening per wallet = the wallet's REAL balance just before the period starts:
        //    its opening_balance plus every posted movement dated before `from`. No row is
        //    dropped for being dated before the wallet's opening date (that money really
        //    moved); those rows are reported separately as `pre_opening` so a still-missing
        //    opening balance is impossible to miss.
        $moneySvc = new MoneyAccountService();
        $opening = [];
        $openingTotal = 0.0;
        $walletOpenDates = [];
        $ledgerStarts = [];
        foreach ($wallets as $w) {
            $wid = (int) $w['id'];
            $walletOpenDates[$wid] = trim((string) ($w['opening_date'] ?? ''));
            $bal = $moneySvc->openingAsOf($wid, $from);
            $opening[$wid] = $bal;
            $openingTotal += $bal;
        }
        $openingTotal = Money::round($openingTotal);
        // Where each wallet's ledger really starts (its first movement), for the UI note.
        foreach (DB::fetchAll(
            'SELECT money_account_id wid, MIN(txn_date) d FROM money_account_txns
              WHERE company_id = ?'
            . ($walletIds ? ' AND money_account_id IN (' . implode(',', array_map('intval', $walletIds)) . ')' : '') . '
              GROUP BY money_account_id',
            [$cid]
        ) as $r) {
            $ledgerStarts[(int) $r['wid']] = (string) $r['d'];
        }
        // Headline ledger start: the earliest ledger date in scope (period start when empty).
        $ledgerFrom = $ledgerStarts ? min($ledgerStarts) : $from;

        // 3) Payments in range with allocation split (today's invoice vs older balance vs unallocated).
        $payments = DB::fetchAll(
            'SELECT p.id, p.payment_no, p.party_type, p.direction, p.amount, p.money_account_id, p.payment_date, p.notes,
                    COALESCE(c.name, s.name, "—") AS party_name,
                    COALESCE(al.today_amt,0) today_amt, COALESCE(al.old_amt,0) old_amt, COALESCE(al.alloc_total,0) alloc_total
             FROM payments p
             LEFT JOIN customers c ON c.id = p.customer_id
             LEFT JOIN suppliers s ON s.id = p.supplier_id
             LEFT JOIN (
                 SELECT pa.payment_id,
                        SUM(CASE WHEN (si.invoice_date BETWEEN ? AND ?) OR (pi.invoice_date BETWEEN ? AND ?) THEN pa.amount ELSE 0 END) today_amt,
                        SUM(CASE WHEN (si.invoice_date < ?) OR (pi.invoice_date < ?) THEN pa.amount ELSE 0 END) old_amt,
                        SUM(pa.amount) alloc_total
                 FROM payment_allocations pa
                 LEFT JOIN sales_invoices si ON si.id = pa.sales_invoice_id
                 LEFT JOIN purchase_invoices pi ON pi.id = pa.purchase_invoice_id
                 GROUP BY pa.payment_id
             ) al ON al.payment_id = p.id
             WHERE p.company_id = ? AND p.status = "posted" AND p.payment_date BETWEEN ? AND ?',
            [$from, $to, $from, $to, $from, $from, $cid, $from, $to]
        );
        $payMap = [];
        foreach ($payments as $p) {
            $payMap[(int) $p['id']] = $p;
        }

        // 4) Cash movements in range — the source of truth.
        $tSql = 'SELECT t.id, t.money_account_id, t.txn_type, t.amount, t.reference_type, t.reference_id,
                        t.reference_no, t.memo, t.txn_date,
                        ' . MoneyAccountService::balanceEffectSql('t') . ' AS balance_effect,
                        ' . MoneyAccountService::docStatusSql('t') . ' AS doc_status
                 FROM ' . MoneyAccountService::ledgerSql('t') . '
                 INNER JOIN money_accounts ma ON ma.id = t.money_account_id
                 WHERE t.company_id = ? AND t.txn_date BETWEEN ? AND ? AND t.txn_type <> "opening"';
        $tParams = [$cid, $from, $to];
        if ($walletIds) {
            $tSql .= ' AND t.money_account_id IN (' . implode(',', array_map('intval', $walletIds)) . ')';
        } else {
            $tSql .= ' AND 1 = 0';
        }
        if ($cashierId > 0) {
            $tSql .= ' AND t.created_by = ?';
            $tParams[] = $cashierId;
        }
        $tSql .= ' ORDER BY t.id';
        $txns = DB::fetchAll($tSql, $tParams);

        // 5) Buckets
        $inB = [
            'sales' => ['key' => 'sales', 'label' => "Today's sales collected", 'wallets' => []],
            'ar' => ['key' => 'ar', 'label' => 'Customer receivables collected (old debt)', 'wallets' => []],
            'advances' => ['key' => 'advances', 'label' => 'Customer advances / deposits', 'wallets' => []],
            'other_in' => ['key' => 'other_in', 'label' => 'Other receipts', 'wallets' => []],
            'transfers_in' => ['key' => 'transfers_in', 'label' => 'Transfers in', 'wallets' => []],
        ];
        $outB = [
            'purchase' => ['key' => 'purchase', 'label' => "Today's purchase payments", 'wallets' => []],
            'ap' => ['key' => 'ap', 'label' => 'Old supplier payables paid', 'wallets' => []],
            'supplier_advances' => ['key' => 'supplier_advances', 'label' => 'Supplier advances', 'wallets' => []],
            'expenses' => ['key' => 'expenses', 'label' => 'Operating expenses', 'wallets' => []],
            'refunds' => ['key' => 'refunds', 'label' => 'Customer refunds', 'wallets' => []],
            'other_out' => ['key' => 'other_out', 'label' => 'Other payments', 'wallets' => []],
            'transfers_out' => ['key' => 'transfers_out', 'label' => 'Transfers out', 'wallets' => []],
        ];
        $walletNames = [];
        foreach ($wallets as $w) {
            $walletNames[(int) $w['id']] = $w['name'];
        }
        // Record both the amount and a drill-down line (party / ref / wallet) per bucket.
        $add = function (array &$bank, string $key, int $w, float $amt, array $line = []) use ($walletNames): void {
            if ($amt <= 0.0001) {
                return;
            }
            if (!isset($bank[$key]['lines'])) {
                $bank[$key]['lines'] = [];
            }
            $eff = (float) ($line['effect'] ?? $amt);
            $line['wallet_id'] = $w;
            $line['wallet'] = $walletNames[$w] ?? ('#' . $w);
            $line['amount'] = Money::round($amt);
            if (abs($eff) < 0.0001) {
                // A void document / `*_void` reversal / unknown txn type never moved money, so it
                // is not part of this report at all: every listed line is money that really moved,
                // which is what lets In / Out / Expected add up to the penny.
                return;
            }
            $bank[$key]['wallets'][$w] = Money::round(($bank[$key]['wallets'][$w] ?? 0) + $amt);
            // A payment split across sources (today's sales / old debt / advance) is added once per
            // slice, so each line carries what ITS OWN slice moved — never the whole document again,
            // which would count the same money twice in the statement's In / Out columns and leave
            // the running balance short of Expected closing.
            $line['effect'] = Money::round($eff < 0 ? -$amt : $amt);
            $bank[$key]['lines'][] = $line;
        };

        // Movements dated before their wallet's opening date DO move money and are still tracked
        // per wallet, so the report can say where each wallet's ledger really starts.
        $preOpeningStats = [];
        foreach ($txns as $t) {
            $w = (int) $t['money_account_id'];
            $eff = Money::round(MoneyAccountService::effectOf($t));
            $effectLabel = MoneyAccountService::effectLabel($t, $walletOpenDates[$w] ?? null);
            $beforeOpening = $effectLabel === 'live'
                && MoneyAccountService::isBeforeOpening($t, (string) ($walletOpenDates[$w] ?? ''));
            // A void document (or its `*_void` reversal row) never moved money, so it is not part of
            // the cash report at all: every line it lists is money that really moved, and In / Out /
            // Expected add up to the penny.
            if ($effectLabel !== 'live') {
                continue;
            }
            $amt = abs($eff);
            if ($amt <= 0) {
                continue;
            }
            $type = (string) $t['txn_type'];
            $ref = (string) ($t['reference_type'] ?? '');
            if ($beforeOpening) {
                $p = $preOpeningStats[$w] ?? ['count' => 0, 'in' => 0.0, 'out' => 0.0, 'net' => 0.0, 'from' => ''];
                $p['count']++;
                $d = (string) ($t['txn_date'] ?? '');
                if ($d !== '') {
                    $p['from'] = $p['from'] === '' ? $d : min($p['from'], $d);
                }
                if ($eff >= 0) {
                    $p['in'] += $eff;
                } else {
                    $p['out'] += abs($eff);
                }
                $p['net'] = Money::round($p['in'] - $p['out']);
                $preOpeningStats[$w] = $p;
            }
            $base = [
                'txn_id' => (int) $t['id'],
                'date' => $t['txn_date'] ?? null,
                'ref' => $t['reference_no'] ?? null,
                'party' => null,
                'memo' => $t['memo'] ?? null,
                'reference_type' => $ref !== '' ? $ref : null,
                'reference_id' => (int) ($t['reference_id'] ?? 0),
                'effect' => $eff,
                'doc_status' => $t['doc_status'] ?? null,
            ];
            if ($type === 'transfer_in') {
                $add($inB, 'transfers_in', $w, $amt, $base);
                continue;
            }
            if ($type === 'transfer_out') {
                $add($outB, 'transfers_out', $w, $amt, $base);
                continue;
            }
            if ($ref === 'payment') {
                $p = $payMap[(int) $t['reference_id']] ?? null;
                $line = array_merge($base, [
                    'date' => $p['payment_date'] ?? ($t['txn_date'] ?? null),
                    'ref' => $p['payment_no'] ?? ($t['reference_no'] ?? null),
                    'party' => $p['party_name'] ?? null,
                    // The ledger memo usually carries the richer text; a payment's own
                    // note is the fallback so the statement never shows a blank detail.
                    'memo' => ($base['memo'] ?? null) ?: ($p['notes'] ?? null),
                ]);
                $isOut = $type === 'out'
                    || ($p && (($p['direction'] ?? '') === 'out' || ($p['party_type'] ?? '') === 'supplier'));
                if ($isOut) {
                    $ta = $p ? Money::round($p['today_amt']) : 0.0;
                    $oa = $p ? Money::round($p['old_amt']) : 0.0;
                    $un = Money::round(max(0, $amt - $ta - $oa));
                    if ($ta > 0) {
                        $add($outB, 'purchase', $w, $ta, $line);
                    }
                    if ($oa > 0) {
                        $add($outB, 'ap', $w, $oa, $line);
                    }
                    if ($un > 0) {
                        $add($outB, 'supplier_advances', $w, $un, $line);
                    }
                } else {
                    $ta = $p ? Money::round($p['today_amt']) : 0.0;
                    $oa = $p ? Money::round($p['old_amt']) : 0.0;
                    $un = Money::round(max(0, $amt - $ta - $oa));
                    if ($ta > 0) {
                        $add($inB, 'sales', $w, $ta, $line);
                    }
                    if ($oa > 0) {
                        $add($inB, 'ar', $w, $oa, $line);
                    }
                    if ($un > 0) {
                        $add($inB, 'advances', $w, $un, $line);
                    }
                }
                continue;
            }
            if ($ref === 'expense') {
                $add($outB, 'expenses', $w, $amt, $base);
                continue;
            }
            if (in_array($ref, ['sales_return', 'refund', 'payment_void'], true)) {
                $add($outB, 'refunds', $w, $amt, $base);
                continue;
            }
            if ($type === 'in') {
                $add($inB, 'other_in', $w, $amt, $base);
                continue;
            }
            $add($outB, 'other_out', $w, $amt, $base);
        }

        // 5b) Opening money that lands INSIDE the period. A wallet created with an opening
        //     figure carries either an explicit txn_type='opening' ledger row (skipped by the
        //     movement query above, so it is never double counted) or only the opening_balance
        //     column. Either way, when its date falls inside the window that money entered the
        //     wallet during the period and belongs in In — otherwise Expected would miss it and
        //     the day report would disagree with the wallet KPI.
        $openBuckets = ['opening' => ['key' => 'opening', 'label' => 'Wallet opening balance', 'wallets' => []]];
        if ($walletIds) {
            $oRows = DB::fetchAll(
                'SELECT t.id, t.money_account_id, t.txn_date, t.amount, t.memo, t.reference_no,
                        ' . MoneyAccountService::balanceEffectSql('t') . ' AS balance_effect
                 FROM ' . MoneyAccountService::ledgerSql('t') . '
                 WHERE t.company_id = ? AND t.txn_type = "opening" AND t.txn_date BETWEEN ? AND ?
                   AND t.money_account_id IN (' . implode(',', array_map('intval', $walletIds)) . ')
                 ORDER BY t.id',
                [$cid, $from, $to]
            );
            foreach ($oRows as $t) {
                $eff = Money::round(MoneyAccountService::effectOf($t));
                if (abs($eff) < 0.0001) {
                    continue;
                }
                $add($openBuckets, 'opening', (int) $t['money_account_id'], abs($eff), [
                    'txn_id' => (int) $t['id'],
                    'date' => $t['txn_date'],
                    'ref' => $t['reference_no'],
                    'party' => 'Opening balance',
                    'memo' => $t['memo'] ?: 'Opening balance',
                    'reference_type' => 'money_opening',
                    'reference_id' => (int) $t['money_account_id'],
                    'balance_effect' => $eff,
                    'effect' => $eff,
                    'note' => 'Wallet opening balance · counted in In',
                ]);
            }
        }
        foreach ($wallets as $w) {
            // The column form only: the wallet has no 'opening' ledger row of its own.
            if ((int) ($w['opening_rows'] ?? 0) > 0) {
                continue;
            }
            $wid = (int) $w['id'];
            $col = Money::round((float) ($w['opening_balance'] ?? 0));
            $od = trim((string) ($w['opening_date'] ?? ''));
            if ($col <= 0.0001 || $od === '' || $od <= $from || $od > $to) {
                continue;
            }
            $add($openBuckets, 'opening', $wid, $col, [
                'txn_id' => 0,
                'date' => $od,
                'ref' => $w['code'] ?? null,
                'party' => 'Opening balance',
                'memo' => 'Opening balance counted on its opening date',
                'reference_type' => 'money_opening',
                'reference_id' => $wid,
                'balance_effect' => $col,
                'effect' => $col,
                'synthetic' => true,
                'note' => 'Wallet opening balance · counted in In',
            ]);
        }
        if (!empty($openBuckets['opening']['wallets'])) {
            $inB['opening'] = $openBuckets['opening'];
        }

        // 6) Per-wallet expected closing + counted (from closed sessions in range).
        $sessSql = 'SELECT money_account_id, actual_amount, session_no
                    FROM cash_sessions
                    WHERE company_id = ? AND session_date BETWEEN ? AND ? AND status = "closed"';
        $sessParams = [$cid, $from, $to];
        if ($cashierId > 0) {
            $sessSql .= ' AND cashier_id = ?';
            $sessParams[] = $cashierId;
        }
        $sessActual = [];
        $sessCount = [];
        foreach (DB::fetchAll($sessSql, $sessParams) as $s) {
            $wid = (int) $s['money_account_id'];
            $sessActual[$wid] = Money::round(($sessActual[$wid] ?? 0) + (float) $s['actual_amount']);
            $sessCount[$wid] = ($sessCount[$wid] ?? 0) + 1;
        }

        $walletRows = [];
        $totIn = 0.0;
        $totOut = 0.0;
        $totActual = 0.0;
        foreach ($wallets as $w) {
            $wid = (int) $w['id'];
            $in = 0.0;
            $out = 0.0;
            foreach ($inB as $k => $b) {
                $in += (float) ($b['wallets'][$wid] ?? 0);
            }
            foreach ($outB as $k => $b) {
                $out += (float) ($b['wallets'][$wid] ?? 0);
            }
            $open = (float) ($opening[$wid] ?? 0);
            $expected = Money::round($open + $in - $out);
            $actual = array_key_exists($wid, $sessActual) ? Money::round($sessActual[$wid]) : null;
            $openDate = (string) ($walletOpenDates[$wid] ?? '');
            $pre = $preOpeningStats[$wid] ?? ['count' => 0, 'in' => 0.0, 'out' => 0.0, 'net' => 0.0, 'from' => ''];
            $walletRows[] = [
                'id' => $wid,
                'name' => $w['name'],
                'code' => $w['code'],
                'type' => $w['account_type'],
                'type_label' => $this->walletTypeLabel((string) $w['account_type']),
                'provider' => $w['provider'],
                'opening_date' => $openDate !== '' ? $openDate : null,
                'ledger_from' => $ledgerStarts[$wid] ?? ($openDate !== '' ? $openDate : null),
                'opening' => Money::round($open),
                'in_total' => Money::round($in),
                'out_total' => Money::round($out),
                'expected' => $expected,
                'actual' => $actual,
                'variance' => $actual === null ? null : Money::round($actual - $expected),
                'sessions' => $sessCount[$wid] ?? 0,
                'pre_opening_lines' => (int) $pre['count'],
                'pre_opening_in' => Money::round((float) $pre['in']),
                'pre_opening_out' => Money::round((float) $pre['out']),
                'pre_opening_net' => Money::round((float) $pre['net']),
                'pre_opening_from' => !empty($pre['from']) ? (string) $pre['from'] : null,
                'warnings' => [],
            ];
            $totIn += $in;
            $totOut += $out;
            if ($actual !== null) {
                $totActual += $actual;
            }
        }

        // 7) Money In / Money Out summaries (with per-wallet split + drill-down lines).
        $moneyIn = [];
        foreach ($inB as $b) {
            $moneyIn[] = [
                'key' => $b['key'],
                'label' => $b['label'],
                'amount' => Money::round(array_sum(array_values($b['wallets']))),
                'wallets' => $b['wallets'],
                'lines' => $b['lines'] ?? [],
            ];
        }
        $moneyOut = [];
        foreach ($outB as $b) {
            $moneyOut[] = [
                'key' => $b['key'],
                'label' => $b['label'],
                'amount' => Money::round(array_sum(array_values($b['wallets']))),
                'wallets' => $b['wallets'],
                'lines' => $b['lines'] ?? [],
            ];
        }

        // 8) Sales vs cash received (today's invoicing, for the "Sale ≠ Cash" note).
        $scope = Context::scope('si.branch_id', 'si.location_id');
        $sales = DB::fetch(
            'SELECT COUNT(*) cnt, COALESCE(SUM(si.total_amount),0) invoiced, COALESCE(SUM(si.paid_amount),0) paid
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.invoice_date BETWEEN ? AND ?'
             . ($scope['sql'] !== '1=1' ? ' AND ' . $scope['sql'] : ''),
            array_merge([$cid, $from, $to], $scope['params'])
        ) ?: [];
        $invoiced = Money::round($sales['invoiced'] ?? 0);
        $paid = Money::round($sales['paid'] ?? 0);

        $scopeP = Context::scope('pi.branch_id', null);
        $purchase = DB::fetch(
            'SELECT COUNT(*) cnt, COALESCE(SUM(pi.total_amount),0) invoiced, COALESCE(SUM(pi.paid_amount),0) paid
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial") AND pi.invoice_date BETWEEN ? AND ?'
             . ($scopeP['sql'] !== '1=1' ? ' AND ' . $scopeP['sql'] : ''),
            array_merge([$cid, $from, $to], $scopeP['params'])
        ) ?: [];

        // Movements dated before their wallet's opening date ARE counted in the totals, so the
        // report still says how many they are (and their in / out) — data, never a warning.
        $preLines = 0;
        $preIn = 0.0;
        $preOut = 0.0;
        foreach ($preOpeningStats as $p) {
            $preLines += (int) $p['count'];
            $preIn += (float) $p['in'];
            $preOut += (float) $p['out'];
        }

        $expectedTotal = Money::round($openingTotal + $totIn - $totOut);
        $varianceTotal = $sessActual ? Money::round($totActual - $expectedTotal) : null;

        return [
            'from' => $from,
            'to' => $to,
            'ledger_from' => $ledgerFrom,
            'branch_id' => $branchId ?: null,
            'cashier_id' => $cashierId ?: null,
            'wallet_id' => $walletId ?: null,
            'wallets' => $walletRows,
            'opening_total' => $openingTotal,
            'money_in' => $moneyIn,
            'money_out' => $moneyOut,
            'in_total' => Money::round($totIn),
            'out_total' => Money::round($totOut),
            'expected_total' => $expectedTotal,
            'actual_total' => $sessActual ? Money::round($totActual) : null,
            'variance_total' => $varianceTotal,
            'pre_opening' => [
                'lines' => $preLines,
                'in' => Money::round($preIn),
                'out' => Money::round($preOut),
                'net' => Money::round($preIn - $preOut),
            ],
            'sales' => [
                'invoices' => (int) ($sales['cnt'] ?? 0),
                'invoiced' => $invoiced,
                'paid' => $paid,
                'credit' => Money::round($invoiced - $paid),
            ],
            'purchases' => [
                'invoices' => (int) ($purchase['cnt'] ?? 0),
                'invoiced' => Money::round($purchase['invoiced'] ?? 0),
                'paid' => Money::round($purchase['paid'] ?? 0),
                'credit' => Money::round(($purchase['invoiced'] ?? 0) - ($purchase['paid'] ?? 0)),
            ],
        ];
    }

    private function walletTypeLabel(string $type): string
    {
        return [
            'cash' => 'Cash',
            'bank' => 'Bank',
            'mobile' => 'Mobile money',
            'wallet' => 'Digital wallet',
            'card' => 'Card',
            'other' => 'Other',
        ][$type] ?? ucfirst($type);
    }

    private function enrich(array $row): array
    {
        $row['opening_amount'] = Money::round($row['opening_amount'] ?? 0);
        $row['expected_amount'] = $row['expected_amount'] !== null ? Money::round($row['expected_amount']) : null;
        $row['actual_amount'] = $row['actual_amount'] !== null ? Money::round($row['actual_amount']) : null;
        $row['variance_amount'] = $row['variance_amount'] !== null ? Money::round($row['variance_amount']) : null;
        $row['cash_in_total'] = Money::round($row['cash_in_total'] ?? 0);
        $row['cash_out_total'] = Money::round($row['cash_out_total'] ?? 0);
        $row['breakdown'] = [];
        if (!empty($row['breakdown_json'])) {
            $decoded = json_decode((string) $row['breakdown_json'], true);
            if (is_array($decoded)) {
                $row['breakdown'] = $decoded;
            }
        }
        unset($row['breakdown_json']);
        $row['counts'] = DB::fetchAll(
            'SELECT denomination, quantity, line_amount FROM cash_session_counts WHERE cash_session_id = ? ORDER BY denomination DESC',
            [(int) $row['id']]
        );
        if ($row['status'] === 'open') {
            $calc = $this->calculate($row);
            // Persist corrected opening so Close early / next session don't inherit junk
            $openAmt = Money::round($calc['opening_cash']);
            if (abs($openAmt - (float) ($row['opening_amount'] ?? 0)) > 0.0001) {
                DB::update('cash_sessions', ['opening_amount' => $openAmt], 'id = ?', [(int) $row['id']]);
            }
            $row['opening_amount'] = $openAmt;
            $row['preview'] = $calc;
            $row['expected_amount'] = $calc['expected_cash'];
            $row['cash_in_total'] = $calc['cash_in_total'];
            $row['cash_out_total'] = $calc['cash_out_total'];
            $row['breakdown'] = $calc['breakdown'];
            $row['all_wallets_balance'] = $calc['all_wallets_balance'];
        }
        $var = (float) ($row['variance_amount'] ?? 0);
        $row['variance_status'] = abs($var) < 0.0001 ? 'balanced' : ($var < 0 ? 'shortage' : 'over');
        return $row;
    }

    private function resolveCashAccount(int $branchId, int $preferredId = 0): array
    {
        MoneyAccountService::ensureSchema();
        $cid = Context::companyId();
        if ($preferredId > 0) {
            $acc = DB::fetch(
                'SELECT * FROM money_accounts WHERE id = ? AND company_id = ? AND is_active = 1',
                [$preferredId, $cid]
            );
            if (!$acc) {
                throw new AppException('Money account not found', 404);
            }
            if (($acc['account_type'] ?? '') !== 'cash') {
                throw new AppException('Daily cash closing must use a Cash money account (Cash on Hand)', 422);
            }
            return $acc;
        }
        $acc = DB::fetch(
            'SELECT * FROM money_accounts
             WHERE company_id = ? AND account_type = "cash" AND is_active = 1
               AND (branch_id IS NULL OR branch_id = ?)
             ORDER BY (branch_id = ?) DESC, id ASC LIMIT 1',
            [$cid, $branchId, $branchId]
        );
        if ($acc) {
            return $acc;
        }

        return $this->bootstrapDefaultCashAccount($branchId);
    }

    /** Auto-create Cash on Hand so daily session can open without manual setup. */
    private function bootstrapDefaultCashAccount(int $branchId): array
    {
        $cid = Context::companyId();
        $existing = DB::fetch(
            'SELECT * FROM money_accounts
             WHERE company_id = ? AND account_type = "cash" AND is_active = 1 LIMIT 1',
            [$cid]
        );
        if ($existing) {
            return $existing;
        }

        try {
            $created = (new MoneyAccountService())->create([
                'name' => 'Cash on Hand',
                'code' => 'CASH',
                'account_type' => 'cash',
                'branch_id' => $branchId,
                'opening_balance' => 0,
                'notes' => 'Auto-created for daily cash closing',
            ]);
            $row = DB::fetch(
                'SELECT * FROM money_accounts WHERE id = ? AND company_id = ?',
                [(int) $created['id'], $cid]
            );
            if ($row) {
                AuditService::log('CREATE', 'money_account', (int) $row['id'], null, ['auto' => 'cash_session']);
                return $row;
            }
        } catch (Throwable $e) {
            Logger::error('Auto cash account failed', ['error' => $e->getMessage()]);
        }

        throw new AppException(
            'Could not start daily cash session. Add a Cash money account under Money accounts, then refresh.',
            422
        );
    }
}
