<?php

/**
 * Statement Engine — ONE canonical statement for the whole system.
 *
 * Every ledger in the system (money wallet / cash / bank / mobile money / GL account /
 * customer / supplier) is normalised into the same envelope here, so the on-screen
 * statement and the printed A4 statement are produced by a single template instead of
 * one bespoke page per module.
 *
 * ENVELOPE (always the same keys, whatever the ledger)
 *   meta      kind / title / subtitle / layout / landscape
 *   account   the account or party this statement belongs to + info lines
 *   columns   column definitions the renderer consumes
 *   opening   opening balance (amount, label, date) — printed as a band above the table
 *   rows      ledger lines: date, type, ref, particulars, debit, credit, balance, link
 *   summary   debit total, credit total, closing + the Opening + In − Out = Closing check
 *   kpis      summary chips for the header
 *   notes     memo lines printed under the table
 *   warnings  integrity notes (e.g. a statement that does not close, an empty search)
 *
 * RULES OF THE ENGINE
 *   - No new tables and no new posting rules. Each adapter delegates to the service that
 *     already owns that ledger (MoneyAccountService / ReportService) and only re-shapes it,
 *     so the engine can never disagree with the module it came from.
 *   - Every statement prints: opening, then every line with a running balance, then totals
 *     that must satisfy Opening + Credit(In) − Debit(Out) = Closing.
 *   - Ordering is deterministic: transaction date ASC, then row id ASC.
 *   - Voided documents are never turned into statement lines: MoneyAccountService drops them, so
 *     every printed line really moved the balance and In − Out = Closing to the penny.
 */
class StatementService
{
    /** Statement kinds the engine can build. */
    public const KINDS = ['money', 'cash', 'bank', 'mobile', 'wallet', 'account', 'customer', 'supplier'];

    /** The single column set every statement uses (bank-statement layout). */
    public const COLUMNS = [
        ['key' => 'date', 'label' => 'Date', 'align' => 'l', 'type' => 'date', 'width' => '9%'],
        ['key' => 'type', 'label' => 'Type', 'align' => 'l', 'type' => 'text', 'width' => '11%'],
        ['key' => 'ref', 'label' => 'Reference', 'align' => 'l', 'type' => 'text', 'width' => '13%'],
        ['key' => 'particulars', 'label' => 'Particulars', 'align' => 'l', 'type' => 'text', 'width' => '33%'],
        ['key' => 'debit', 'label' => 'Debit (Out)', 'align' => 'r', 'type' => 'money', 'width' => '10%'],
        ['key' => 'credit', 'label' => 'Credit (In)', 'align' => 'r', 'type' => 'money', 'width' => '10%'],
        ['key' => 'balance', 'label' => 'Balance', 'align' => 'r', 'type' => 'money', 'width' => '14%'],
    ];

    private ReportService $reports;
    private MoneyAccountService $money;

    public function __construct()
    {
        $this->reports = new ReportService();
        $this->money = new MoneyAccountService();
    }

    public static function normalizeKind(string $kind): string
    {
        $kind = strtolower(trim($kind));
        if ($kind === 'mobile_money' || $kind === 'mobile-money') {
            $kind = 'mobile';
        }
        if (!in_array($kind, self::KINDS, true)) {
            throw new AppException('Unknown statement: ' . $kind, 404);
        }
        return $kind;
    }

    /** Permission gate that mirrors the module owning each ledger. */
    public static function canAccess(string $kind): bool
    {
        $kind = strtolower(trim($kind));
        if (!in_array($kind, self::KINDS, true)) {
            return false;
        }
        return match ($kind) {
            'customer' => AuthorizationService::can('customers.view')
                || AuthorizationService::can('reports.view'),
            'supplier' => AuthorizationService::can('suppliers.view')
                || AuthorizationService::can('reports.view'),
            'money', 'cash', 'bank', 'mobile', 'wallet' => AuthorizationService::can('money.view')
                || AuthorizationService::can('reports.view'),
            default => AuthorizationService::can('accounting.view')
                || AuthorizationService::can('reports.view'),
        };
    }

    /**
     * Build one statement. $q accepts: from, to, account_id|money_account_id|id,
     * customer_id, supplier_id, subtype (GL book: cash|bank|mobile|card|wallet), search.
     */
    public function build(string $kind, array $q): array
    {
        $kind = self::normalizeKind($kind);
        $partyId = (int) ($q['customer_id'] ?? $q['supplier_id'] ?? 0);
        $fromRaw = trim((string) ($q['from'] ?? ''));
        $toRaw = trim((string) ($q['to'] ?? ''));
        $allDates = !empty($q['all']) && in_array($kind, ['customer', 'supplier'], true);
        if (!$allDates && in_array($kind, ['customer', 'supplier'], true) && $partyId > 0) {
            $allDates = ($fromRaw === '' && $toRaw === '') || $fromRaw === '1970-01-01';
        }

        if ($allDates) {
            $to = self::isoDate($toRaw !== '' ? $toRaw : ($q['as_of'] ?? null), date('Y-m-d'));
            $from = $to;
            $q['_all_dates'] = true;
        } else {
            $from = self::isoDate($q['from'] ?? null, date('Y-m-01'));
            $to = self::isoDate($q['to'] ?? ($q['as_of'] ?? null), date('Y-m-d'));
            if ($to < $from) {
                [$from, $to] = [$to, $from];
            }
        }

        $data = match ($kind) {
            'customer', 'supplier' => $this->party($kind, $from, $to, $q),
            'account' => $this->glAccount($from, $to, $q),
            default => $this->wallet($kind, $from, $to, $q),
        };

        return $this->finalize($data, $kind, $allDates ? '' : $from, $to, $allDates);
    }

    // ------------------------------------------------------------------ wallets

    /** Money wallets: one account by id, otherwise every wallet (optionally of one type). */
    private function wallet(string $kind, string $from, string $to, array $q): array
    {
        $id = (int) ($q['account_id'] ?? $q['money_account_id'] ?? $q['id'] ?? 0);
        $type = in_array($kind, ['cash', 'bank', 'mobile', 'wallet'], true) ? $kind : '';
        $wallets = $this->wallets($id, $type);
        if (!$wallets) {
            if ($id > 0) {
                if ($type !== '') {
                    // A specific wallet was asked for under the wrong kind: say what it actually is
                    // instead of the generic "no match", so the caller can open the right statement.
                    $any = $this->wallets($id, '');
                    if ($any) {
                        $actual = (string) ($any[0]['account_type'] ?? 'money');
                        throw new AppException(
                            'Money account "' . (string) ($any[0]['name'] ?? $id) . '" is a ' . $actual
                            . ' account, not a ' . $type . ' one — open the ' . $actual . ' statement instead.',
                            404
                        );
                    }
                }
                throw new AppException('No money account matches this statement', 404);
            }
            // No account of this kind exists yet. The statements index offers every kind the
            // caller's role covers, so this is a normal state of the business, not an error:
            // answer with an empty statement that says so (exactly like a party statement with
            // no lines) instead of a 404 the UI would have to render as a failure.
            return $this->emptyWallet($type);
        }

        if (count($wallets) === 1) {
            $stmt = $this->money->statement((int) $wallets[0]['id'], ['from' => $from, 'to' => $to]);
            return $this->fromWallet($stmt, $wallets[0]);
        }

        $rows = [];
        $opening = 0.0;
        $credit = 0.0;
        $debit = 0.0;
        foreach ($wallets as $w) {
            $stmt = $this->money->statement((int) $w['id'], ['from' => $from, 'to' => $to]);
            $opening += (float) $stmt['opening'];
            $credit += (float) $stmt['in_total'];
            $debit += (float) $stmt['out_total'];
            foreach (($stmt['rows'] ?? []) as $r) {
                $rows[] = $this->walletRow($r, (string) $w['name'], (string) $w['code']);
            }
        }

        // One merged ledger: the same additive policy, re-ordered and re-balanced so the
        // combined statement still satisfies Opening + In − Out = Closing.
        $this->sortRows($rows);
        $run = Money::round($opening);
        foreach ($rows as $i => $r) {
            $run = Money::round($run + (float) $r['credit'] - (float) $r['debit']);
            $rows[$i]['balance'] = $run;
        }

        $names = array_map(static fn ($w) => (string) $w['name'], $wallets);
        $notes = [count($names) . ' wallets combined: ' . implode(', ', array_slice($names, 0, 8))
            . (count($names) > 8 ? ' +' . (count($names) - 8) . ' more' : '') . '.'];

        $label = $type !== '' ? ucfirst($type) : 'Money';

        return [
            'meta' => [
                'kind' => $type !== '' ? $type : 'money',
                'title' => $label . ' statement',
                'subtitle' => 'All ' . ($type !== '' ? $type . ' ' : '') . 'wallets · opening → closing',
                'layout' => 'bank',
                'landscape' => false,
            ],
            'account' => [
                'id' => 0,
                'type' => $type !== '' ? $type : 'money',
                'type_label' => $label,
                'name' => 'All ' . ($type !== '' ? $type . ' ' : '') . 'wallets',
                'code' => '—',
                'lines' => [['Wallets', (string) count($wallets)]],
            ],
            'opening' => ['label' => 'Opening balance', 'amount' => Money::round($opening), 'date' => null],
            'rows' => $rows,
            'summary' => [
                'opening' => Money::round($opening),
                'debit' => Money::round($debit),
                'credit' => Money::round($credit),
                'closing' => Money::round($run),
                'count' => count($rows),
            ],
            'notes' => $notes,
        ];
    }

    /**
     * A wallet kind the company has no account for yet: a valid, empty statement that names
     * the missing ledger instead of an error, so a "Bank statement" link never dead-ends.
     * It goes through the same finalize() as every other statement, so the envelope, the
     * columns and the Opening ± movements = Closing check stay identical.
     */
    private function emptyWallet(string $type): array
    {
        $label = $type !== '' ? ucfirst($type) : 'Money';
        $what = $type !== '' ? $type . ' ' : '';

        return [
            'meta' => [
                'kind' => $type !== '' ? $type : 'money',
                'title' => $label . ' statement',
                'subtitle' => 'no ' . $what . 'account yet',
                'layout' => 'bank',
                'landscape' => false,
            ],
            'account' => [
                'id' => 0,
                'type' => $type !== '' ? $type : 'money',
                'type_label' => $label,
                'name' => 'No ' . $what . 'account yet',
                'code' => '—',
                'lines' => [],
            ],
            'opening' => ['label' => 'Opening balance', 'amount' => 0.0, 'date' => null],
            'rows' => [],
            'summary' => ['opening' => 0.0, 'debit' => 0.0, 'credit' => 0.0, 'closing' => 0.0, 'count' => 0],
            'notes' => [],
            'warnings' => [
                'This company has no ' . $what . 'money account yet, so there is nothing to show. '
                . 'Create the ' . $what . 'account under Money accounts and every movement will appear here.',
            ],
        ];
    }

    /** Active wallets of the company, optionally narrowed to one id and/or one type. */
    private function wallets(int $id, string $type): array
    {
        $q = [];
        if ($type !== '') {
            $q['account_type'] = $type;
        }
        $rows = $this->money->list($q)['rows'] ?? [];
        $out = [];
        foreach ($rows as $row) {
            if ($id <= 0 && (int) ($row['is_active'] ?? 1) !== 1) {
                continue;
            }
            if ($id > 0 && (int) $row['id'] !== $id) {
                continue;
            }
            $out[] = $row;
        }
        return $out;
    }

    /** Map one MoneyAccountService ledger row into the canonical statement row. */
    private function walletRow(array $r, string $walletName = '', string $walletCode = ''): array
    {
        $debit = (float) ($r['out_amount'] ?? 0);
        $credit = (float) ($r['in_amount'] ?? 0);
        $particulars = trim((string) ($r['party_name'] ?? ''));
        $detail = trim((string) ($r['detail'] ?? ''));
        if ($detail !== '' && $detail !== $particulars) {
            $particulars = $particulars !== '' ? $particulars . ' · ' . $detail : $detail;
        }
        if ($particulars === '') {
            $particulars = trim((string) ($r['memo'] ?? '')) ?: '—';
        }
        // Every listed row is money that really moved: a void document never reaches a wallet
        // statement, so a money row carries no "no effect" / "before opening" flag any more.
        $wallet = trim($walletName . ' ' . $walletCode);
        $ref = trim((string) ($r['reference_no'] ?? ''));
        $kind = trim((string) ($r['kind_label'] ?? ''));
        $memo = trim((string) ($r['memo'] ?? ''));
        if ($ref !== '' && $kind !== '' && stripos($ref, $kind) === false) {
            $ref = $ref . ' · ' . $kind;
        } elseif ($ref === '' && $kind !== '') {
            $ref = $kind;
        } elseif ($ref === '' && $memo !== '') {
            $ref = $memo;
        }

        return [
            'id' => (int) ($r['id'] ?? 0),
            'date' => (string) ($r['txn_date'] ?? ''),
            'type' => (string) ($r['kind_label'] ?? ($r['txn_type'] ?? '')),
            'ref' => $ref !== '' ? $ref : '—',
            'particulars' => $particulars,
            'account' => $wallet,
            'debit' => Money::round($debit),
            'credit' => Money::round($credit),
            'balance' => Money::round((float) ($r['running_balance'] ?? 0)),
            'amount' => Money::round((float) ($r['amount'] ?? 0)),
            'status' => (string) ($r['doc_status'] ?? ($r['payment_status'] ?? '')),
            'link' => (string) ($r['reference_type'] ?? '') !== '' && (int) ($r['reference_id'] ?? 0) > 0
                ? ['type' => (string) $r['reference_type'], 'id' => (int) $r['reference_id']]
                : null,
        ];
    }

    /** Single-wallet statement → canonical envelope. */
    private function fromWallet(array $stmt, array $acc): array
    {
        $rows = [];
        foreach (($stmt['rows'] ?? []) as $r) {
            $rows[] = $this->walletRow($r);
        }
        $this->sortRows($rows);

        $notes = [];
        $moved = $stmt['opening_line'] ?? null;
        if (is_array($moved) && (float) ($moved['amount'] ?? 0) !== 0.0) {
            $notes[] = 'The wallet opening balance ' . Money::round($moved['amount']) . ' falls inside this period, '
                . 'so it is listed as an Opening line on ' . $moved['date'] . ' and counted in Credit.';
        }

        $typeLabel = ucfirst((string) ($acc['account_type'] ?? 'money'));

        return [
            'meta' => [
                'kind' => (string) ($acc['account_type'] ?? 'money'),
                'title' => (string) ($acc['name'] ?? 'Money statement'),
                'subtitle' => trim((string) ($acc['code'] ?? '') . ' · ' . $typeLabel) . ' · opening → closing',
                'layout' => 'bank',
                'landscape' => false,
            ],
            'account' => [
                'id' => (int) ($acc['id'] ?? 0),
                'type' => (string) ($acc['account_type'] ?? 'money'),
                'type_label' => $typeLabel,
                'name' => (string) ($acc['name'] ?? ''),
                'code' => (string) ($acc['code'] ?? ''),
                'holder' => (string) ($acc['holder_name'] ?? ''),
                'number' => (string) ($acc['account_no'] ?? ''),
                'provider' => (string) ($acc['provider'] ?? ''),
                'branch' => (string) ($acc['branch_name'] ?? ''),
                'gl' => trim((string) ($acc['gl_code'] ?? '') . ' ' . (string) ($acc['gl_name'] ?? '')),
                'opening_date' => $stmt['opening_date'] ?? null,
                'opening_field' => Money::round((float) ($stmt['opening_balance'] ?? 0)),
                'lines' => array_values(array_filter([
                    ['Holder', (string) ($acc['holder_name'] ?? '')],
                    ['Account no', (string) ($acc['account_no'] ?? '')],
                    ['Provider', (string) ($acc['provider'] ?? '')],
                    ['GL account', trim((string) ($acc['gl_code'] ?? '') . ' ' . (string) ($acc['gl_name'] ?? ''))],
                    ['Branch', (string) ($acc['branch_name'] ?? '')],
                    ['Opening date', (string) ($stmt['opening_date'] ?? '')],
                    ['Ledger starts', (string) ($stmt['ledger_from'] ?? '')],
                ], static fn ($l) => trim((string) $l[1]) !== '')),
            ],
            'opening' => [
                'label' => 'Opening balance',
                'amount' => Money::round((float) ($stmt['opening'] ?? 0)),
                'date' => null,
            ],
            'rows' => $rows,
            'summary' => [
                'opening' => Money::round((float) ($stmt['opening'] ?? 0)),
                'debit' => Money::round((float) ($stmt['out_total'] ?? 0)),
                'credit' => Money::round((float) ($stmt['in_total'] ?? 0)),
                'closing' => Money::round((float) ($stmt['closing'] ?? 0)),
                'count' => count($rows),
            ],
            'notes' => $notes,
        ];
    }

    // ------------------------------------------------------------------ parties

    /** Customer / supplier statement of account, from the AR/AP statement the reports already own. */
    private function party(string $kind, string $from, string $to, array $q): array
    {
        $isCust = $kind === 'customer';
        $table = $isCust ? 'customers' : 'suppliers';
        $partyId = (int) ($q['customer_id'] ?? $q['supplier_id'] ?? $q['party_id'] ?? $q['id'] ?? 0);

        $filters = ['from' => $from, 'to' => $to, 'per_page' => 5000, '_group' => $isCust ? 'customers' : 'suppliers'];
        if ($isCust) {
            $filters['customer_id'] = $partyId;
        } else {
            $filters['supplier_id'] = $partyId;
        }
        if (isset($q['search'])) {
            $filters['search'] = $q['search'];
        }
        if (!empty($q['_all_dates']) || !empty($q['all'])) {
            $filters['all_time'] = true;
        }
        $allDates = !empty($filters['all_time']);
        $report = $this->reports->run($isCust ? 'customer_statement' : 'supplier_statement', $filters);
        $raw = $report['rows'] ?? [];

        // The report carries its own "Brought forward" line — pull it out so the engine prints
        // it as the opening band instead of as just another movement.
        $opening = 0.0;
        $openingDate = null;
        $rows = [];
        foreach ($raw as $i => $r) {
            if (strtolower((string) ($r['type'] ?? '')) === 'opening') {
                $opening += (float) $r['debit'] - (float) $r['credit'];
                $od = trim((string) ($r['date'] ?? ''));
                if ($od !== '') {
                    $openingDate = $od;
                }
                continue;
            }
            $debit = Money::round((float) ($r['debit'] ?? 0));
            $credit = Money::round((float) ($r['credit'] ?? 0));
            $rows[] = [
                'id' => $i + 1,
                'party' => (string) ($r['party'] ?? ''),
                'code' => (string) ($r['code'] ?? ''),
                'date' => (string) ($r['date'] ?? ''),
                'type' => (string) ($r['type'] ?? ''),
                'ref' => (string) ($r['ref'] ?? ''),
                'particulars' => trim((string) ($r['type'] ?? '') . ' ' . (string) ($r['ref'] ?? '')),
                'account' => '',
                'debit' => $debit,
                'credit' => $credit,
                'balance' => 0.0,
                'amount' => Money::round($debit > 0 ? $debit : $credit),
                'status' => (string) ($r['status'] ?? ''),
                'flags' => [],
                'link' => null,
            ];
        }
        $this->sortRows($rows);
        $run = Money::round($opening);
        $debit = 0.0;
        $credit = 0.0;
        foreach ($rows as $i => $r) {
            $debit += (float) $r['debit'];
            $credit += (float) $r['credit'];
            $run = Money::round($run + (float) $r['debit'] - (float) $r['credit']);
            $rows[$i]['balance'] = $run;
        }
        $partyRow = DB::fetch(
            'SELECT id, code, name, phone, email, address, city, opening_balance
             FROM `' . $table . '`
             WHERE id = ? AND company_id = ?',
            [$partyId, Context::companyId()]
        );
        $parties = [];
        foreach ($raw as $r) {
            $key = (string) ($r['code'] ?? $r['party'] ?? '');
            if ($key !== '' && !isset($parties[$key])) {
                $parties[$key] = (string) ($r['party'] ?? $key);
            }
        }
        $partyName = (string) ($partyRow['name'] ?? (count($parties) === 1 ? reset($parties) : ''));

        $notes = [];

        // A party statement's search term selects *which parties* to include, so a term that names
        // no party would otherwise print a silent zero sheet — say what emptied it instead.
        $warnings = [];
        $term = trim((string) ($q['search'] ?? ''));
        if ($term !== '' && !$rows) {
            $warnings[] = 'No ' . $kind . ' matches the search "' . $term . '"'
                . ($partyName !== '' ? ' — clear the search to read ' . $partyName . '\'s lines.' : ' in this period.');
        }

        return [
            'meta' => [
                'kind' => $kind,
                'title' => 'Statement of account',
                'subtitle' => ($isCust ? 'Accounts receivable' : 'Accounts payable')
                    . ($partyName !== '' ? ' · ' . $partyName : ' · all ' . $kind . 's'),
                'layout' => 'bank',
                'landscape' => false,
                'all_dates' => $allDates,
            ],
            'account' => [
                'id' => (int) ($partyRow['id'] ?? $partyId),
                'type' => $kind,
                'type_label' => $isCust ? 'Customer' : 'Supplier',
                'name' => $partyName !== '' ? $partyName : ('All ' . $kind . 's'),
                'code' => (string) ($partyRow['code'] ?? ''),
                'number' => (string) ($partyRow['phone'] ?? ''),
                'address' => (string) ($partyRow['address'] ?? ''),
                'city' => (string) ($partyRow['city'] ?? ''),
                'email' => (string) ($partyRow['email'] ?? ''),
                'lines' => array_values(array_filter([
                    ['ID', (string) ($partyRow['code'] ?? '')],
                    ['Phone', (string) ($partyRow['phone'] ?? '')],
                    ['Email', (string) ($partyRow['email'] ?? '')],
                    ['Address', trim((string) ($partyRow['address'] ?? '') . ' ' . (string) ($partyRow['city'] ?? ''))],
                    ['Parties', count($parties) > 1 ? (string) count($parties) : ''],
                    ['Opening balance field', isset($partyRow['opening_balance'])
                        ? (string) Money::round((float) $partyRow['opening_balance']) : ''],
                ], static fn ($l) => trim((string) $l[1]) !== '')),
            ],
            'opening' => [
                'label' => $allDates ? 'Opening balance' : 'Opening balance (brought forward)',
                'amount' => Money::round($opening),
                'date' => $openingDate ?: ($allDates ? null : $from),
            ],
            'rows' => $rows,
            'summary' => [
                'opening' => Money::round($opening),
                'debit' => Money::round($debit),
                'credit' => Money::round($credit),
                'closing' => Money::round($run),
                'count' => count($rows),
            ],
            'notes' => $notes,
            'warnings' => $warnings,
        ];
    }

    // ------------------------------------------------------------------ GL accounts

    /**
     * GL account book: one account (account_id), every account of one subtype (cash|bank|mobile|
     * card|wallet|…), or — with all=1 — the whole chart. The rows come from the same posted-journal
     * predicate ReportService::accountBook uses, and the opening is that same predicate dated
     * before `from`, so the GL statement can never drift from the GL report.
     */
    private function glAccount(string $from, string $to, array $q): array
    {
        $cid = Context::companyId();
        $sc = Context::scope('je.branch_id', null);
        $scope = $sc['sql'] === '1=1' ? '' : ' AND ' . $sc['sql'];
        $base = 'je.company_id = ? AND je.status = "posted" AND je.reference_type <> "journal_reversal"';

        $accountId = (int) ($q['account_id'] ?? $q['gl_account_id'] ?? 0);
        $subtype = strtolower(trim((string) ($q['subtype'] ?? '')));
        $all = !empty($q['all']);
        if ($accountId <= 0 && $subtype === '' && !$all) {
            // No selection at all: default to every money GL account, never a half-defined book.
            $subtype = 'money';
        }

        $filter = '';
        $acctFilter = '';
        $filterParams = [];
        if ($accountId > 0) {
            $filter = ' AND jl.account_id = ?';
            $acctFilter = ' AND id = ?';
            $filterParams[] = $accountId;
        } elseif ($subtype === 'money') {
            $filter = ' AND a.account_subtype IN ("cash","bank","mobile","card","wallet")';
            $acctFilter = ' AND account_subtype IN ("cash","bank","mobile","card","wallet")';
        } elseif ($subtype !== '') {
            $filter = ' AND a.account_subtype = ?';
            $acctFilter = ' AND account_subtype = ?';
            $filterParams[] = $subtype;
        }
        // A search term narrows the whole book, opening included, exactly like the
        // legacy report did — otherwise the running column would not close.
        // It is kept out of $filterParams because that array is shared with the
        // account-side queries, which have no search placeholders of their own.
        $searchFilter = '';
        $searchParams = [];
        $search = trim((string) ($q['search'] ?? ''));
        if ($search !== '') {
            $like = '%' . $search . '%';
            $searchFilter = ' AND (jl.description LIKE ? OR je.memo LIKE ?'
                . ' OR je.reference_no LIKE ? OR je.entry_no LIKE ?)';
            $searchParams = [$like, $like, $like, $like];
        }

        $openRow = DB::fetch(
            'SELECT COALESCE(SUM(jl.debit),0) dr, COALESCE(SUM(jl.credit),0) cr, COUNT(*) cnt
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE ' . $base . ' AND je.entry_date < ?' . $filter . $searchFilter . $scope,
            array_merge([$cid, $from], $filterParams, $searchParams, $sc['params'])
        );

        $acc = $accountId > 0 ? DB::fetch(
            'SELECT id, code, name, account_type, account_subtype, is_system, is_active
             FROM accounts WHERE id = ? AND company_id = ?',
            [$accountId, $cid]
        ) : null;
        if ($accountId > 0 && !$acc) {
            throw new AppException('GL account not found', 404);
        }

        $nature = 'debit';
        if ($acc) {
            $nature = self::nature((string) $acc['account_type'], (string) $acc['account_subtype']);
        } else {
            // Which balance side does this selection carry? A cash book rises with debits, a
            // revenue book rises with credits, so rows and opening must be accumulated that way.
            // A selection that mixes both sides (the whole chart) has no single balance at all:
            // there the balance column is the net position (debit − credit), which stays additive
            // for every journal line, and the engine must not claim a balance side it cannot have.
            $sides = [];
            foreach (DB::fetchAll(
                'SELECT DISTINCT account_type, account_subtype FROM accounts WHERE company_id = ?' . $acctFilter,
                array_merge([$cid], $filterParams)
            ) as $sideRow) {
                $sides[self::nature((string) $sideRow['account_type'], (string) $sideRow['account_subtype'])] = true;
            }
            $nature = count($sides) === 1 ? (string) array_key_first($sides) : 'mixed';
        }

        $dr = (float) ($openRow['dr'] ?? 0);
        $cr = (float) ($openRow['cr'] ?? 0);
        $opening = $nature === 'credit' ? $cr - $dr : $dr - $cr;

        $raw = DB::fetchAll(
            'SELECT jl.id AS line_id, je.id AS entry_id, je.entry_date, je.entry_no, je.reference_no,
                    je.reference_type, je.memo, jl.description, jl.debit, jl.credit,
                    a.id AS account_id, a.code AS account_code, a.name AS account_name,
                    a.account_type, a.account_subtype
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE ' . $base . ' AND je.entry_date BETWEEN ? AND ?' . $filter . $searchFilter . $scope . '
             ORDER BY je.entry_date, je.id, jl.id
             LIMIT 20000',
            array_merge([$cid, $from, $to], $filterParams, $searchParams, $sc['params'])
        );

        $rows = [];
        $debit = 0.0;
        $credit = 0.0;
        $run = $opening;
        $mixed = $nature === 'mixed';
        foreach ($raw as $r) {
            $rowNature = self::nature((string) $r['account_type'], (string) $r['account_subtype']);
            $d = (float) $r['debit'];
            $c = (float) $r['credit'];
            $debit += $d;
            $credit += $c;
            $run += $mixed
                ? $d - $c
                : ($rowNature === 'credit' ? $c - $d : $d - $c);
            $rows[] = [
                'id' => (int) $r['line_id'],
                'entry_id' => (int) $r['entry_id'],
                'date' => (string) $r['entry_date'],
                'type' => (string) ($r['reference_type'] ?? '') !== '' ? ucwords(str_replace('_', ' ', (string) $r['reference_type'])) : 'Journal',
                'ref' => (string) ($r['reference_no'] ?: $r['entry_no']),
                'particulars' => trim((string) ($r['description'] ?? '') . ' ' . (string) ($r['memo'] ?? '')) ?: '—',
                'account' => trim((string) $r['account_code'] . ' ' . (string) $r['account_name']),
                'debit' => Money::round($d),
                'credit' => Money::round($c),
                'balance' => Money::round($run),
                'amount' => Money::round($d > 0 ? $d : $c),
                'status' => 'posted',
                'link' => null,
            ];
        }
        return $this->glEnvelope(
            $from, $to, $acc, $accountId, $subtype, $all, $nature, $rows, $opening, $debit, $credit, $run,
            (int) ($openRow['cnt'] ?? 0)
        );
    }

    /** Balance side a GL account naturally carries: assets/costs grow on the debit side. */
    private static function nature(string $accountType, string $subtype = ''): string
    {
        if (in_array($accountType, ['liability', 'equity', 'revenue', 'income'], true)) {
            return 'credit';
        }
        if ($subtype === 'revenue' || $subtype === 'equity') {
            return 'credit';
        }
        return 'debit';
    }

    /** Wrap a GL book in the canonical envelope. */
    private function glEnvelope(
        string $from,
        string $to,
        ?array $acc,
        int $accountId,
        string $subtype,
        bool $all,
        string $nature,
        array $rows,
        float $opening,
        float $debit,
        float $credit,
        float $run,
        int $openLines
    ): array {
        $mixed = $nature === 'mixed';
        $side = $mixed ? 'net' : ($nature === 'credit' ? 'Cr' : 'Dr');
        $wallet = $accountId > 0 ? DB::fetch(
            'SELECT ma.name, ma.code, ma.account_type, ma.provider, ma.account_no, ma.holder_name,
                    ma.opening_balance, ma.opening_date, b.name AS branch_name
             FROM money_accounts ma
             LEFT JOIN branches b ON b.id = ma.branch_id
             WHERE ma.gl_account_id = ? AND ma.company_id = ?
             ORDER BY ma.is_active DESC
             LIMIT 1',
            [$accountId, Context::companyId()]
        ) : null;

        if ($acc) {
            $title = (string) $acc['name'];
            $name = (string) $acc['name'];
            $code = (string) $acc['code'];
            $typeLabel = ucfirst(str_replace('_', ' ', (string) $acc['account_type']))
                . ((string) ($acc['account_subtype'] ?? '') !== '' ? ' · ' . (string) $acc['account_subtype'] : '');
        } elseif ($subtype === 'money') {
            $title = 'Money accounts book';
            $name = 'All money GL accounts';
            $code = '—';
            $typeLabel = 'Asset · cash / bank / mobile / card / wallet';
        } elseif ($subtype !== '') {
            $title = ucfirst(str_replace('_', ' ', $subtype)) . ' book';
            $name = 'All ' . str_replace('_', ' ', $subtype) . ' accounts';
            $code = '—';
            $typeLabel = 'General ledger';
        } else {
            $title = 'General ledger book';
            $name = 'All accounts';
            $code = '—';
            $typeLabel = 'General ledger';
        }

        $lines = [];
        if ($acc) {
            $lines[] = ['Type', $typeLabel];
            if (!empty($acc['is_system'])) {
                $lines[] = ['System account', 'Yes'];
            }
            if ($wallet) {
                $lines[] = ['Linked wallet', trim((string) $wallet['code'] . ' ' . (string) $wallet['name'])];
                $lines[] = ['Holder', (string) ($wallet['holder_name'] ?? '')];
                $lines[] = ['Account no', (string) ($wallet['account_no'] ?? '')];
                $lines[] = ['Provider', (string) ($wallet['provider'] ?? '')];
                $lines[] = ['Wallet branch', (string) ($wallet['branch_name'] ?? '')];
                $lines[] = ['Wallet opening date', (string) ($wallet['opening_date'] ?? '')];
            }
        } else {
            $lines[] = ['Selection', $subtype === 'money' ? 'All money GL accounts' : ($all ? 'Every account of the chart' : ucfirst($subtype))];
        }
        $lines[] = ['Balance side', $mixed
            ? 'Net position (debit − credit)'
            : $side . ' (balance rises with ' . ($nature === 'credit' ? 'credit' : 'debit') . ')'];
        $lines[] = ['Opening lines', $openLines > 0 ? (string) $openLines : ''];
        $lines[] = ['Period', $from . ' → ' . $to];

        $notes = [];
        if ($mixed) {
            $notes[] = 'This selection mixes debit and credit accounts, so no single balance exists: '
                . 'the balance column is the net position (debit − credit) and closes back on its opening '
                . 'as soon as the selected accounts net out.';
            if ($all) {
                $notes[] = 'Whole chart: each journal keeps both of its sides here, so the net position is '
                    . 'nil by construction and the line totals only show activity, not a balance.';
            }
        }
        $notes[] = 'Posted journal lines only — drafts and reversed journals are excluded here and shown on their own report.';

        return [
            'meta' => [
                'kind' => 'account',
                'title' => $title,
                'subtitle' => $typeLabel . ' · opening → closing',
                'layout' => 'bank',
                'landscape' => false,
                'balance_label' => $mixed ? 'Net balance (Dr − Cr)' : 'Balance (' . $side . ')',
            ],
            'account' => [
                'id' => $accountId,
                'type' => 'account',
                'type_label' => $typeLabel,
                'name' => $name,
                'code' => $code,
                'gl' => trim($code . ' ' . $name),
                'lines' => array_values(array_filter($lines, static fn ($l) => trim((string) $l[1]) !== '')),
            ],
            'opening' => [
                'label' => $mixed ? 'Opening net position' : 'Opening balance',
                'amount' => Money::round($opening),
                'date' => null,
            ],
            'rows' => $rows,
            'summary' => [
                'opening' => Money::round($opening),
                'debit' => Money::round($debit),
                'credit' => Money::round($credit),
                'closing' => Money::round($run),
                'count' => count($rows),
                'formula' => $nature === 'credit' ? 'add' : 'sub',
                'nature' => $nature,
                'side' => $side,
            ],
            'notes' => $notes,
            'warnings' => [],
        ];
    }
    // ------------------------------------------------------------------ shared

    /**
     * The one place a statement becomes complete: columns, KPIs, the period stamp and the
     * Opening ± movements = Closing check. Every kind goes through here, so a statement that
     * does not balance is reported instead of printed as if it were correct.
     */
    private function finalize(array $data, string $kind, string $from, string $to, bool $allDates = false): array
    {
        $allDates = $allDates || !empty(($data['meta'] ?? [])['all_dates']);
        $summary = $data['summary'] ?? [];
        $isLedger = in_array($kind, ['customer', 'supplier', 'account'], true);
        $formula = (string) ($summary['formula'] ?? ($isLedger ? 'sub' : 'add'));
        $opening = (float) ($summary['opening'] ?? 0);
        $debit = (float) ($summary['debit'] ?? 0);
        $credit = (float) ($summary['credit'] ?? 0);
        $closing = (float) ($summary['closing'] ?? 0);
        $expected = $formula === 'sub' ? $opening + $debit - $credit : $opening + $credit - $debit;
        $balanced = Money::cmp($expected, $closing) === 0;

        $summary['formula'] = $formula;
        $summary['expected'] = Money::round($expected);
        $summary['balanced'] = $balanced;
        $summary['opening'] = Money::round($opening);
        $summary['debit'] = Money::round($debit);
        $summary['credit'] = Money::round($credit);
        $summary['closing'] = Money::round($closing);
        $summary['count'] = (int) ($summary['count'] ?? count($data['rows'] ?? []));

        $user = Context::user();
        $data['meta'] = ($data['meta'] ?? []) + [
            'kind' => $kind,
            'title' => 'Statement',
            'subtitle' => '',
            'layout' => 'bank',
            'landscape' => false,
        ];
        $data['meta']['all_dates'] = $allDates;
        $data['meta']['from'] = $allDates ? '' : $from;
        $data['meta']['to'] = $to;
        $data['meta']['period'] = $allDates
            ? ('All dates through ' . $to)
            : ($from . ' → ' . $to);
        $data['meta']['generated_at'] = date('Y-m-d H:i');
        $data['meta']['generated_by'] = (string) ($user['name'] ?? $user['username'] ?? 'System');
        $data['meta']['balanced'] = $balanced;
        $data['meta']['balance_label'] = (string) ($data['meta']['balance_label'] ?? 'Balance');
        // The totals row and the A4 sheet label the closing figure from the summary, so the label
        // the adapter chose (e.g. "Net balance (Dr − Cr)" for a mixed GL book) is carried down here.
        // Without it a printed GL statement would read "Closing balance" while its header says otherwise.
        $summary['balance_label'] = (string) ($summary['balance_label'] ?? $data['meta']['balance_label']);

        $data['columns'] = self::columnsFor($kind);
        $data['account'] = $data['account'] ?? [
            'id' => 0, 'type' => $kind, 'type_label' => ucfirst($kind), 'name' => 'Statement', 'code' => '', 'lines' => [],
        ];
        $data['opening'] = $data['opening'] ?? [
            'label' => 'Opening balance', 'amount' => Money::round($opening), 'date' => null,
        ];
        $data['rows'] = array_values($data['rows'] ?? []);
        $data['summary'] = $summary;
        $data['kpis'] = $data['kpis'] ?? $this->kpis($data);
        $data['notes'] = array_values($data['notes'] ?? []);
        $data['warnings'] = array_values($data['warnings'] ?? []);

        if (!$balanced) {
            $data['warnings'][] = 'This statement does not close: the lines total '
                . Money::round($expected) . ' but the last running balance is ' . Money::round($closing)
                . '. Check the module that owns this ledger before printing.';
        }
        return $data;
    }

    /** Column set for one kind: money ledgers read In/Out, pure ledgers read Debit/Credit. */
    private static function columnsFor(string $kind): array
    {
        if (!in_array($kind, ['customer', 'supplier', 'account'], true)) {
            return self::COLUMNS;
        }
        $cols = [];
        foreach (self::COLUMNS as $c) {
            if ($c['key'] === 'debit') {
                $c['label'] = 'Debit';
            } elseif ($c['key'] === 'credit') {
                $c['label'] = 'Credit';
            }
            $cols[] = $c;
        }
        return $cols;
    }


    /** Header chips: opening, movement, closing and line count — same for every kind. */
    private function kpis(array $data): array
    {
        $s = $data['summary'] ?? [];
        $meta = $data['meta'] ?? [];
        $side = (string) ($s['side'] ?? '');
        $out = [
            ['label' => 'Opening', 'value' => Money::round($s['opening'] ?? 0), 'type' => 'money', 'tone' => 'muted'],
            ['label' => 'Debit' . (($meta['kind'] ?? '') === 'account' ? '' : ' / Out'), 'value' => Money::round($s['debit'] ?? 0), 'type' => 'money', 'tone' => 'out'],
            ['label' => 'Credit' . (($meta['kind'] ?? '') === 'account' ? '' : ' / In'), 'value' => Money::round($s['credit'] ?? 0), 'type' => 'money', 'tone' => 'in'],
            ['label' => 'Closing' . ($side !== '' ? ' (' . $side . ')' : ''), 'value' => Money::round($s['closing'] ?? 0), 'type' => 'money', 'tone' => 'strong'],
            ['label' => 'Lines', 'value' => (string) (int) ($s['count'] ?? 0), 'type' => 'text', 'tone' => 'muted'],
        ];
        return $out;
    }

    /** Deterministic ledger order: transaction date ASC, then the id the owner gave the row. */
    private function sortRows(array &$rows): void
    {
        usort($rows, static function (array $a, array $b): int {
            $byDate = strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? ''));
            if ($byDate !== 0) {
                return $byDate;
            }
            return (int) ($a['id'] ?? 0) <=> (int) ($b['id'] ?? 0);
        });
    }

    /** Accept only a real Y-m-d date; anything else falls back to the default (today/month start). */
    private static function isoDate($value, string $default): string
    {
        $value = trim((string) ($value ?? ''));
        if ($value === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return $default;
        }
        [$y, $m, $d] = array_map('intval', explode('-', $value));
        return checkdate($m, $d, $y) ? $value : $default;
    }
}

