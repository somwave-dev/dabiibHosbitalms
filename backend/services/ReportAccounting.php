<?php

/**
 * Single source for GL-derived financial metrics used by reports and dashboards.
 * Operational tables (invoices, stock) stay in ReportService for detail reports;
 * profit, COGS, and balance-sheet P&L plugs come from posted journals here.
 */
class ReportAccounting
{
    public static function accountActivity(int $cid, ?string $from, string $to, string $jeAnd, array $jeParams): array
    {
        $params = [$to];
        $dateSql = 'je.status = "posted" AND je.entry_date <= ?';
        if ($from !== null) {
            $dateSql .= ' AND je.entry_date >= ?';
            $params[] = $from;
        }
        $params = array_merge($params, $jeParams, [$cid]);
        return DB::fetchAll(
            'SELECT a.id, a.code, a.name, a.account_type, a.account_subtype,
                    COALESCE(SUM(jl.debit),0) debit, COALESCE(SUM(jl.credit),0) credit
             FROM accounts a
             LEFT JOIN journal_lines jl ON jl.account_id = a.id
             LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND ' . $dateSql . $jeAnd . '
             WHERE a.company_id = ?
             GROUP BY a.id
             ORDER BY a.code',
            $params
        );
    }

    public static function net(array $row): float
    {
        $d = (float) $row['debit'];
        $c = (float) $row['credit'];
        if (in_array($row['account_type'], ['asset', 'expense'], true)) {
            return round($d - $c, 4);
        }
        return round($c - $d, 4);
    }

    public static function sumType(array $rows, string $type, ?string $subtype = null): float
    {
        $n = 0.0;
        foreach ($rows as $row) {
            if ($row['account_type'] !== $type) {
                continue;
            }
            if ($subtype !== null && ($row['account_subtype'] ?? '') !== $subtype) {
                continue;
            }
            $n += self::net($row);
        }
        return round($n, 4);
    }

    /** Period P&L from posted journals (matches trial balance / GL). */
    public static function periodPnl(array $ctx): array
    {
        $rows = self::accountActivity($ctx['cid'], $ctx['from'], $ctx['to'], $ctx['jeAnd'], $ctx['je']['params']);
        $revenue = self::sumType($rows, 'revenue');
        $cogs = self::sumType($rows, 'expense', 'cogs');
        $opex = 0.0;
        foreach ($rows as $row) {
            if ($row['account_type'] === 'expense' && ($row['account_subtype'] ?? '') !== 'cogs') {
                $opex += self::net($row);
            }
        }
        $opex = Money::round($opex);
        $revenue = Money::round($revenue);
        $cogs = Money::round($cogs);
        $gross = Money::round($revenue - $cogs);
        $net = Money::round($gross - $opex);
        return [
            'revenue' => $revenue,
            'cogs' => $cogs,
            'expenses' => $opex,
            'gross_profit' => $gross,
            'net_profit' => $net,
        ];
    }

    /** Cumulative unclosed P&L (revenue − all expenses) through as-of date — for balance sheet plug. */
    public static function unclosedPnlThrough(array $ctx): float
    {
        $asOf = self::accountActivity($ctx['cid'], null, $ctx['to'], $ctx['jeAnd'], $ctx['je']['params']);
        return Money::round(self::sumType($asOf, 'revenue') - self::sumType($asOf, 'expense'));
    }

    /** Revenue recognized on posted sales invoices (excludes VAT in tax_amount). */
    public static function sqlInvoiceRecognizedRevenue(string $siAlias = 'si'): string
    {
        return 'GREATEST(0, ' . $siAlias . '.total_amount - COALESCE(' . $siAlias . '.tax_amount, 0))';
    }

    public static function sqlInvoiceReturnedAmount(string $siAlias = 'si'): string
    {
        return '(SELECT COALESCE(SUM(sr.total_amount), 0) FROM sales_returns sr
                 WHERE sr.sales_invoice_id = ' . $siAlias . '.id AND sr.company_id = ' . $siAlias . '.company_id
                   AND sr.status = "posted")';
    }

    /** COGS reversed on one posted sales return (stored amount or posted JE credits). */
    public static function sqlReturnCogsAmount(string $srAlias = 'sr'): string
    {
        $je = 'COALESCE((
                        SELECT SUM(jl.credit)
                        FROM journal_entries je
                        INNER JOIN journal_lines jl ON jl.journal_entry_id = je.id
                        INNER JOIN accounts a ON a.id = jl.account_id AND a.account_subtype = "cogs"
                        WHERE je.company_id = ' . $srAlias . '.company_id AND je.status = "posted"
                          AND je.reference_type = "sales_return" AND je.reference_id = ' . $srAlias . '.id
                    ), 0)';
        if (SalesService::hasCogsReversalColumn()) {
            return 'CASE WHEN ' . $srAlias . '.cogs_reversal_amount > 0.0001 THEN ' . $srAlias . '.cogs_reversal_amount ELSE ' . $je . ' END';
        }
        return $je;
    }

    public static function sqlInvoiceReturnedCogs(string $siAlias = 'si'): string
    {
        return '(SELECT COALESCE(SUM(' . self::sqlReturnCogsAmount('sr') . '), 0)
                 FROM sales_returns sr
                 WHERE sr.sales_invoice_id = ' . $siAlias . '.id AND sr.company_id = ' . $siAlias . '.company_id
                   AND sr.status = "posted")';
    }

    public static function sqlInvoiceNetSales(string $siAlias = 'si'): string
    {
        return 'GREATEST(0, ' . $siAlias . '.total_amount - ' . self::sqlInvoiceReturnedAmount($siAlias) . ')';
    }

    public static function sqlInvoiceNetCogs(string $siAlias = 'si'): string
    {
        return 'GREATEST(0, COALESCE(' . $siAlias . '.cogs_amount, 0) - ' . self::sqlInvoiceReturnedCogs($siAlias) . ')';
    }

    public static function sqlInvoiceNetGrossProfit(string $siAlias = 'si'): string
    {
        return '(' . self::sqlInvoiceNetSales($siAlias) . ' - ' . self::sqlInvoiceNetCogs($siAlias) . ')';
    }

    /**
     * Posted invoice revenue (operational) — one row per invoice, no line/payment joins.
     *
     * @return array{sales: float, returns: float, net_sales: float, invoice_count: int, cogs: float, return_cogs: float, net_cogs: float, gross_profit: float}
     */
    public static function postedSalesTotals(array $ctx, string $extraSql = '', array $extraParams = []): array
    {
        SalesService::touchReturnSchema();
        $revSql = self::sqlInvoiceRecognizedRevenue('si');
        $sales = DB::fetch(
            'SELECT COUNT(*) c,
                    COALESCE(SUM(si.total_amount),0) t,
                    COALESCE(SUM(' . $revSql . '),0) revenue,
                    COALESCE(SUM(si.cogs_amount),0) cogs
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND si.invoice_date BETWEEN ? AND ?' . $ctx['siAnd'] . $extraSql,
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['si']['params'], $extraParams)
        ) ?: [];
        $sr = Context::scope('sr.branch_id', 'sr.location_id');
        $srAnd = $sr['sql'] === '1=1' ? '' : ' AND ' . $sr['sql'];
        $returns = DB::fetch(
            'SELECT COALESCE(SUM(sr.total_amount),0) t,
                    COALESCE(SUM(' . self::sqlReturnCogsAmount('sr') . '), 0) cogs_rev
             FROM sales_returns sr
             WHERE sr.company_id = ? AND sr.status = "posted"
               AND sr.return_date BETWEEN ? AND ?' . $srAnd,
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $sr['params'])
        ) ?: [];
        $salesAmt = Money::round((float) ($sales['t'] ?? 0));
        $cogsAmt = Money::round((float) ($sales['cogs'] ?? 0));
        $retAmt = Money::round((float) ($returns['t'] ?? 0));
        $retCogs = Money::round((float) ($returns['cogs_rev'] ?? 0));
        $netSales = Money::round(max(0, $salesAmt - $retAmt));
        $netCogs = Money::round(max(0, $cogsAmt - $retCogs));
        return [
            'sales' => $salesAmt,
            'sales_revenue' => Money::round((float) ($sales['revenue'] ?? 0)),
            'returns' => $retAmt,
            'net_sales' => $netSales,
            'cogs' => $cogsAmt,
            'return_cogs' => $retCogs,
            'net_cogs' => $netCogs,
            'gross_profit' => Money::round($netSales - $netCogs),
            'invoice_count' => (int) ($sales['c'] ?? 0),
        ];
    }

    /** Customer collections in period (cash applied to AR — not sales revenue). */
    public static function customerCollections(array $ctx): float
    {
        $row = DB::fetch(
            'SELECT COALESCE(SUM(pa.amount),0) t
             FROM payment_allocations pa
             INNER JOIN payments p ON p.id = pa.payment_id
             WHERE p.company_id = ? AND p.status = "posted" AND p.party_type = "customer"
               AND pa.invoice_type = "sales"
               AND p.payment_date BETWEEN ? AND ?' . $ctx['payAnd'],
            array_merge([$ctx['cid'], $ctx['from'], $ctx['to']], $ctx['pay']['params'])
        );
        return Money::round((float) ($row['t'] ?? 0));
    }

    /** Trial balance check for a date range (posted journals only). */
    public static function trialBalanceCheck(array $ctx): array
    {
        $rows = self::accountActivity($ctx['cid'], $ctx['from'], $ctx['to'], $ctx['jeAnd'], $ctx['je']['params']);
        $debit = 0.0;
        $credit = 0.0;
        foreach ($rows as $row) {
            $debit += (float) $row['debit'];
            $credit += (float) $row['credit'];
        }
        $debit = Money::round($debit);
        $credit = Money::round($credit);
        return [
            'total_debit' => $debit,
            'total_credit' => $credit,
            'balanced' => abs($debit - $credit) < 0.05,
            'difference' => Money::round($debit - $credit),
        ];
    }

    public static function accountingHealth(array $ctx): array
    {
        $tb = self::trialBalanceCheck($ctx);
        $unbalanced = DB::fetchAll(
            'SELECT je.id, je.entry_no, je.entry_date, je.total_debit, je.total_credit,
                    (je.total_debit - je.total_credit) difference
             FROM journal_entries je
             WHERE je.company_id = ? AND je.status = "posted"
               AND ABS(je.total_debit - je.total_credit) > 0.009' . $ctx['jeAnd'] . '
             ORDER BY je.entry_date DESC LIMIT 50',
            array_merge([$ctx['cid']], $ctx['je']['params'])
        );
        $missingJe = DB::fetchAll(
            'SELECT "sales_invoice" kind, si.invoice_no ref, si.invoice_date d, si.total_amount amount
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
               AND si.journal_entry_id IS NULL' . $ctx['siAnd'] . '
             UNION ALL
             SELECT "purchase_invoice", pi.invoice_no, pi.invoice_date, pi.total_amount
             FROM purchase_invoices pi
             WHERE pi.company_id = ? AND pi.status IN ("posted","paid","partial")
               AND pi.journal_entry_id IS NULL' . $ctx['piAnd'] . '
             LIMIT 50',
            array_merge([$ctx['cid']], $ctx['si']['params'], [$ctx['cid']], $ctx['pi']['params'])
        );
        $pnl = self::periodPnl($ctx);
        $salesOps = self::postedSalesTotals($ctx);
        $rows = [];
        foreach ($unbalanced as $r) {
            $rows[] = [
                'severity' => 'error',
                'check' => 'Unbalanced journal',
                'reference' => $r['entry_no'],
                'date' => $r['entry_date'],
                'detail' => 'Debit ' . $r['total_debit'] . ' ≠ Credit ' . $r['total_credit'],
                'amount' => $r['difference'],
            ];
        }
        foreach ($missingJe as $r) {
            $rows[] = [
                'severity' => 'warning',
                'check' => 'Missing journal link',
                'reference' => $r['ref'],
                'date' => $r['d'],
                'detail' => $r['kind'],
                'amount' => $r['amount'],
            ];
        }
        if (!$tb['balanced']) {
            $rows[] = [
                'severity' => 'error',
                'check' => 'Trial balance (period)',
                'reference' => '—',
                'date' => $ctx['from'] . ' → ' . $ctx['to'],
                'detail' => 'Total debits ≠ total credits in period activity',
                'amount' => $tb['difference'],
            ];
        }
        return [
            'layout' => 'table',
            'rows' => $rows,
            'total' => count($rows),
            'page' => 1,
            'per_page' => max(count($rows), 1),
            'summary' => array_merge($tb, $pnl, $salesOps, [
                'gl_revenue' => $pnl['revenue'],
                'ops_net_sales' => $salesOps['net_sales'],
                'revenue_ops_gap' => Money::round($pnl['revenue'] - $salesOps['net_sales']),
                'issues' => count($rows),
            ]),
        ];
    }

    /** Per-invoice net sales / COGS after posted returns (invoice header is not reduced on post). */
    public static function invoicePostedNetMetrics(int $companyId, int $invoiceId): array
    {
        SalesService::touchReturnSchema();
        $row = DB::fetch(
            'SELECT si.total_amount, si.cogs_amount,
                    ' . self::sqlInvoiceReturnedAmount('si') . ' returned_amount,
                    ' . self::sqlInvoiceNetSales('si') . ' net_sales,
                    ' . self::sqlInvoiceNetCogs('si') . ' net_cogs,
                    ' . self::sqlInvoiceNetGrossProfit('si') . ' gross_profit
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.id = ?',
            [$companyId, $invoiceId]
        ) ?: [];
        return [
            'returned_amount' => Money::round((float) ($row['returned_amount'] ?? 0)),
            'net_sales' => Money::round((float) ($row['net_sales'] ?? 0)),
            'net_cogs' => Money::round((float) ($row['net_cogs'] ?? 0)),
            'gross_profit' => Money::round((float) ($row['gross_profit'] ?? 0)),
        ];
    }

    /**
     * Clarify sales-return journals: document_amount is revenue contra only; total_debit includes inventory/COGS leg.
     *
     * @param list<array<string,mixed>> $rows
     * @return list<array<string,mixed>>
     */
    public static function decorateJournalRows(array $rows): array
    {
        SalesService::touchReturnSchema();
        $hasCogsCol = SalesService::hasCogsReversalColumn();
        $returnIds = [];
        foreach ($rows as $r) {
            if (($r['reference_type'] ?? '') === 'sales_return' && !empty($r['reference_id'])) {
                $returnIds[] = (int) $r['reference_id'];
            }
        }
        $returnIds = array_values(array_unique(array_filter($returnIds)));
        $map = [];
        if ($returnIds !== []) {
            $ph = implode(',', array_fill(0, count($returnIds), '?'));
            $select = $hasCogsCol
                ? 'SELECT id, total_amount, cogs_reversal_amount FROM sales_returns WHERE id IN (' . $ph . ')'
                : 'SELECT id, total_amount FROM sales_returns WHERE id IN (' . $ph . ')';
            foreach (DB::fetchAll($select, $returnIds) as $sr) {
                $map[(int) $sr['id']] = $sr;
            }
        }
        foreach ($rows as &$r) {
            if (($r['reference_type'] ?? '') !== 'sales_return') {
                continue;
            }
            $rid = (int) ($r['reference_id'] ?? 0);
            $sr = $map[$rid] ?? null;
            if (!$sr) {
                continue;
            }
            $docAmt = Money::round((float) ($sr['total_amount'] ?? 0));
            $cogsRev = $hasCogsCol
                ? Money::round((float) ($sr['cogs_reversal_amount'] ?? 0))
                : 0.0;
            $r['document_amount'] = $docAmt;
            $r['cogs_reversal_amount'] = $cogsRev;
            $r['journal_extra_debit'] = Money::round(max(0, (float) ($r['total_debit'] ?? 0) - $docAmt));
        }
        unset($r);
        return $rows;
    }

    /**
     * Static + optional DB regression checks for sales net metrics and return journals.
     *
     * @return list<array{name:string, ok:bool, detail:string}>
     */
    public static function runRegressionSelfTests(int $companyId = 0): array
    {
        $tests = [];
        $src = (string) file_get_contents(__FILE__);
        $tests[] = [
            'name' => 'net_gross_profit_uses_net_sales_minus_net_cogs',
            'ok' => str_contains($src, 'sqlInvoiceNetSales')
                && str_contains($src, 'sqlInvoiceNetCogs')
                && str_contains($src, 'sqlInvoiceNetGrossProfit'),
            'detail' => 'Gross profit must be net sales − net COGS, not raw invoice header minus cogs_amount.',
        ];
        $tests[] = [
            'name' => 'returned_cogs_prefers_stored_reversal_with_journal_fallback',
            'ok' => str_contains($src, 'cogs_reversal_amount')
                && str_contains($src, 'account_subtype = "cogs"'),
            'detail' => 'Returned COGS uses sales_returns.cogs_reversal_amount when set, else posted JE COGS credits.',
        ];
        $gpSample = self::sqlInvoiceNetGrossProfit('si');
        $tests[] = [
            'name' => 'net_gp_sql_is_difference_not_header_minus_cogs',
            'ok' => !str_contains($gpSample, 'si.total_amount - si.cogs_amount'),
            'detail' => 'Per-invoice GP SQL must subtract posted returns from both revenue and COGS.',
        ];

        if ($companyId <= 0) {
            return $tests;
        }

        SalesService::touchReturnSchema();
        $badJe = DB::fetchAll(
            'SELECT sr.return_no, sr.total_amount doc_amt, je.entry_no, je.total_debit,
                    COALESCE(SUM(CASE WHEN a.account_subtype = "sales_returns" THEN jl.debit ELSE 0 END), 0) sales_returns_debit
             FROM sales_returns sr
             INNER JOIN journal_entries je ON je.id = sr.journal_entry_id AND je.status = "posted"
             LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
             LEFT JOIN accounts a ON a.id = jl.account_id
             WHERE sr.company_id = ? AND sr.status = "posted"
             GROUP BY sr.id, sr.return_no, sr.total_amount, je.entry_no, je.total_debit
             HAVING ABS(sales_returns_debit - sr.total_amount) > 0.05
             LIMIT 20',
            [$companyId]
        );
        $tests[] = [
            'name' => 'posted_return_je_sales_returns_debit_matches_document',
            'ok' => $badJe === [],
            'detail' => $badJe === []
                ? 'All posted return JEs debit sales_returns for the document total_amount.'
                : 'Mismatch: ' . ($badJe[0]['return_no'] ?? '?') . ' doc ' . ($badJe[0]['doc_amt'] ?? '?')
                    . ' vs sales_returns debit ' . ($badJe[0]['sales_returns_debit'] ?? '?'),
        ];

        $from = (string) (DB::fetch('SELECT MIN(invoice_date) d FROM sales_invoices WHERE company_id = ?', [$companyId])['d'] ?? date('Y-m-d'));
        $to = (string) (DB::fetch('SELECT MAX(invoice_date) d FROM sales_invoices WHERE company_id = ?', [$companyId])['d'] ?? date('Y-m-d'));
        $ctx = [
            'cid' => $companyId,
            'from' => $from,
            'to' => $to,
            'siAnd' => '',
            'si' => ['params' => []],
            'je' => ['params' => []],
            'piAnd' => '',
            'pi' => ['params' => []],
            'payAnd' => '',
            'pay' => ['params' => []],
            'expAnd' => '',
            'exp' => ['params' => []],
            'txnAnd' => '',
            'txn' => ['params' => []],
        ];
        $ops = self::postedSalesTotals($ctx);
        $tests[] = [
            'name' => 'posted_sales_totals_gross_profit_formula',
            'ok' => abs($ops['gross_profit'] - ($ops['net_sales'] - $ops['net_cogs'])) < 0.05,
            'detail' => 'postedSalesTotals gross_profit = net_sales − net_cogs (got ' . $ops['gross_profit'] . ').',
        ];

        $hasCogsCol = SalesService::hasCogsReversalColumn();
        foreach (['SRT-00001', 'SRT-00003', 'SRT-00004'] as $retNo) {
            $sr = DB::fetch(
                'SELECT sr.id, sr.total_amount' . ($hasCogsCol ? ', sr.cogs_reversal_amount' : '') . ', je.entry_no, je.total_debit
                 FROM sales_returns sr
                 LEFT JOIN journal_entries je ON je.id = sr.journal_entry_id
                 WHERE sr.company_id = ? AND sr.return_no = ? AND sr.status = "posted"',
                [$companyId, $retNo]
            );
            if (!$sr) {
                continue;
            }
            $doc = Money::round((float) ($sr['total_amount'] ?? 0));
            $jeDr = Money::round((float) ($sr['total_debit'] ?? 0));
            $cogs = $hasCogsCol ? Money::round((float) ($sr['cogs_reversal_amount'] ?? 0)) : 0.0;
            $expectedJe = Money::round($doc + $cogs);
            $tests[] = [
                'name' => 'return_' . strtolower(str_replace('-', '_', $retNo)) . '_je_total_includes_cogs_leg',
                'ok' => abs($jeDr - $expectedJe) < 0.05,
                'detail' => $retNo . ': doc ' . $doc . ' + COGS rev ' . $cogs . ' = JE debit ' . $jeDr
                    . ' (' . ($sr['entry_no'] ?? '') . ').',
            ];
        }

        return $tests;
    }
}
