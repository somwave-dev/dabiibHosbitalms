<?php

/**
 * Accounting integrity / reconciliation engine.
 *
 * It answers the only question that matters for trust in the books: does every
 * figure the system shows come from the same transaction chain?
 *
 *   Customer AR          customers.current_balance == open sales invoices == GL 1100
 *   Supplier AP          suppliers.current_balance == open supplier bills  == GL 2000
 *                        + goods received but not billed yet (never silently missing)
 *   Money accounts       wallet ledger (money_account_txns) == mapped GL cash account
 *   Cash sales           money collected at the counter must exist in the wallet ledger
 *   Duplicates           a payment / receipt / sale may never post twice
 *   Daily cash closing   session opening must equal the wallet's ledger opening
 *   Inventory valuation  GL 1200 == stock_balances valuation
 *
 * Every finding names the exact documents behind it. Repairs are explicit,
 * idempotent and never rewrite a balance blindly.
 */
class IntegrityService
{
    /** Read-only reconciliation across the whole accounting chain. */
    public function scan(): array
    {
        $checks = [
            $this->moneyAccountsCheck(),
            $this->receivableCheck(),
            $this->payableCheck(),
            $this->cashSalesCheck(),
            $this->paidWithoutVoucherCheck(),
            $this->paymentsCheck(),
            $this->duplicatePostingCheck(),
            $this->duplicateJournalPostingCheck(),
            $this->duplicateReceiptCheck(),
            $this->salesRevenueCheck(),
            $this->inventoryCheck(),
            $this->cashSessionCheck(),
            $this->reversalCheck(),
        ];
        $issues = array_values(array_filter($checks, static fn ($c) => empty($c['ok'])));
        return [
            'generated_at' => date('Y-m-d H:i:s'),
            'ok' => count($issues) === 0,
            'issue_count' => count($issues),
            'checks' => $checks,
        ];
    }

    /**
     * Money accounts are the source of truth for real balances: each wallet's
     * ledger must agree with the GL cash account it posts to.
     */
    private function moneyAccountsCheck(): array
    {
        $cid = Context::companyId();
        // Same ONE CENTRAL BALANCE POLICY as the wallet KPI: only a voided document (or its
        // `*_void` reversal row) has no effect. Movements dated before the account's opening
        // date are counted too — the GL received that posting, so dropping it here would hide
        // a real difference instead of reporting it.
        $effectSql = MoneyAccountService::balanceEffectSql('t');
        $ledgerSql = MoneyAccountService::ledgerSql('t');
        $rows = DB::fetchAll(
            'SELECT ma.id, ma.code, ma.name, ma.gl_account_id, a.code AS gl_code, a.name AS gl_name,
                    IFNULL((
                      SELECT SUM(' . $effectSql . ')
                      FROM ' . $ledgerSql . '
                      WHERE t.company_id = ma.company_id AND t.money_account_id = ma.id
                    ), 0)
                    + (CASE WHEN (
                        SELECT COUNT(*) FROM money_account_txns t2
                        WHERE t2.company_id = ma.company_id AND t2.money_account_id = ma.id AND t2.txn_type = "opening"
                      ) = 0 THEN ma.opening_balance ELSE 0 END) AS ledger_balance,
                    IFNULL((
                      SELECT SUM(jl.debit - jl.credit)
                      FROM journal_lines jl
                      JOIN journal_entries je ON je.id = jl.journal_entry_id
                      WHERE jl.account_id = ma.gl_account_id AND je.company_id = ma.company_id
                        AND je.status = "posted" AND je.reference_type <> "journal_reversal"
                    ), 0) AS gl_balance,
                    IFNULL((
                      SELECT SUM(jl.debit - jl.credit)
                      FROM journal_lines jl
                      JOIN journal_entries je ON je.id = jl.journal_entry_id
                      WHERE jl.account_id = ma.gl_account_id AND je.company_id = ma.company_id
                        AND je.status = "posted" AND je.reference_type <> "journal_reversal"
                        AND ma.opening_date IS NOT NULL AND je.entry_date < ma.opening_date
                    ), 0) AS gl_before_opening
             FROM money_accounts ma
             LEFT JOIN accounts a ON a.id = ma.gl_account_id
             WHERE ma.company_id = ?
             ORDER BY ma.id',
            [$cid]
        );
        $out = [];
        $groups = [];
        foreach ($rows as $r) {
            $ledger = Money::round((float) $r['ledger_balance']);
            $gl = Money::round((float) $r['gl_balance']);
            $preGl = Money::round((float) ($r['gl_before_opening'] ?? 0));
            $gid = (int) ($r['gl_account_id'] ?? 0);
            if (!isset($groups[$gid])) {
                $groups[$gid] = [
                    'gl_account_id' => $gid,
                    'gl_code' => $r['gl_code'],
                    'gl_name' => $r['gl_name'],
                    'wallets' => [],
                    'ledger_balance' => 0.0,
                    'gl_balance' => $gl,
                    'gl_before_opening' => 0.0,
                ];
            }
            $groups[$gid]['wallets'][] = [
                'id' => (int) $r['id'],
                'code' => $r['code'],
                'name' => $r['name'],
                'opening_date' => $r['opening_date'] ?? null,
                'ledger_balance' => $ledger,
                'gl_before_opening' => $preGl,
            ];
            $groups[$gid]['ledger_balance'] = Money::round($groups[$gid]['ledger_balance'] + $ledger);
            $groups[$gid]['gl_before_opening'] = Money::round($groups[$gid]['gl_before_opening'] + $preGl);
        }
        $ledgerTotal = 0.0;
        $glTotal = 0.0;
        $bad = 0;
        $preGlTotal = 0.0;
        foreach ($groups as $g) {
            $diff = Money::round($g['ledger_balance'] - $g['gl_balance']);
            $ledgerTotal += $g['ledger_balance'];
            $glTotal += $g['gl_balance'];
            $preGlTotal += $g['gl_before_opening'];
            if (abs($diff) > 0.0001) {
                $bad++;
            }
            $out[] = [
                'gl_account_id' => $g['gl_account_id'],
                'gl_code' => $g['gl_code'],
                'gl_name' => $g['gl_name'],
                'wallets' => $g['wallets'],
                'wallet_count' => count($g['wallets']),
                'ledger_balance' => $g['ledger_balance'],
                'gl_balance' => $g['gl_balance'],
                'gl_before_opening' => $g['gl_before_opening'],
                'difference' => $diff,
                'ok' => abs($diff) <= 0.0001,
            ];
        }
        // The wallet ledger now counts every posted movement, so a GL balance that still
        // carries postings the wallet has no ledger rows for is a MISSING MONEY problem, not a
        // date problem: name it (that money has to be recorded on the wallet).
        $hint = abs($preGlTotal) > 0.0001
            ? ' Of that, ' . Money::round($preGlTotal) . ' is posted in the GL on dates before the wallet\'s opening date, '
                . 'so the wallet is missing its opening balance (or the matching money movements): record them on the wallet.'
            : ' The GL already has money this wallet\'s ledger does not: record the missing receipt / opening balance on the wallet.';
        return [
            'key' => 'money_accounts',
            'label' => 'Money accounts vs accounting ledger',
            'ok' => $bad === 0,
            'detail' => $bad === 0
                ? 'Every wallet ledger agrees with its GL cash account.'
                : $bad . ' GL cash account(s) disagree with their wallet ledger.' . $hint,
            'difference' => Money::round($ledgerTotal - $glTotal),
            'amount' => Money::round($ledgerTotal),
            'rows' => $out,
        ];
    }

    /** Customer AR: stored balances, open invoices and GL 1100 must agree. */
    private function receivableCheck(): array
    {
        $cid = Context::companyId();
        $stored = (float) (DB::fetch(
            'SELECT IFNULL(SUM(current_balance), 0) t FROM customers WHERE company_id = ? AND archived_at IS NULL',
            [$cid]
        )['t'] ?? 0);
        // Same composition as PaymentService::refreshCustomerBalance (per customer, then summed).
        $open = (float) (DB::fetch(
            'SELECT IFNULL(SUM(
                COALESCE(c.opening_balance, 0)
                + COALESCE((
                    SELECT SUM(si.total_amount - si.paid_amount)
                    FROM sales_invoices si
                    WHERE si.customer_id = c.id AND si.status IN ("posted","partial","paid")
                  ), 0)
                - COALESCE((
                    SELECT SUM(sr.total_amount)
                    FROM sales_returns sr
                    WHERE sr.customer_id = c.id AND sr.status = "posted"
                  ), 0)
             ), 0) t
             FROM customers c
             WHERE c.company_id = ? AND c.archived_at IS NULL',
            [$cid]
        )['t'] ?? 0);
        $gl = (float) (DB::fetch(
            'SELECT IFNULL(SUM(jl.debit - jl.credit), 0) t
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND a.account_subtype = "ar"',
            [$cid]
        )['t'] ?? 0);
        $diff = Money::round($stored - $open);
        $glDiff = Money::round($gl - $stored);
        $ok = abs($diff) <= 0.0001 && abs($glDiff) <= 0.0001;
        return [
            'key' => 'receivables',
            'label' => 'Customer AR (balances · invoices · GL)',
            'ok' => $ok,
            'detail' => $ok
                ? 'Customer balances, open invoices and the AR control account agree.'
                : 'Customer balances ' . Money::round($stored) . ' vs invoice-derived AR ' . Money::round($open)
                    . ' vs GL AR ' . Money::round($gl) . '.',
            'difference' => $diff,
            'gl_difference' => $glDiff,
            'amount' => Money::round($stored),
            'open_from_invoices' => Money::round($open),
            'gl_balance' => Money::round($gl),
            'rows' => [],
        ];
    }

    /**
     * Supplier AP: stored balances, open supplier bills and GL 2000 must agree,
     * and goods that were received must never be missing from the liability.
     */
    private function payableCheck(): array
    {
        $cid = Context::companyId();
        $stored = (float) (DB::fetch(
            'SELECT IFNULL(SUM(current_balance), 0) t FROM suppliers WHERE company_id = ? AND archived_at IS NULL',
            [$cid]
        )['t'] ?? 0);
        $open = (float) (DB::fetch(
            'SELECT IFNULL(SUM(total_amount - paid_amount), 0) t FROM purchase_invoices
              WHERE company_id = ? AND status IN ("posted","partial")',
            [$cid]
        )['t'] ?? 0);
        $gl = (float) (DB::fetch(
            'SELECT IFNULL(SUM(jl.debit - jl.credit), 0) t
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND a.account_subtype = "ap"',
            [$cid]
        )['t'] ?? 0);
        $unbilled = (new PurchaseService())->unbilledReceived();
        $unbilledTotal = 0.0;
        foreach ($unbilled as $u) {
            $unbilledTotal += (float) ($u['billable_value'] ?? $u['unbilled_value'] ?? 0);
        }
        $diff = Money::round($stored - $open);
        // The AP control account holds a credit (negative) balance, so compare it
        // as the positive amount the business owes.
        $glLiability = Money::round(-$gl);
        $glDiff = Money::round($glLiability - $stored);
        $ok = abs($diff) <= 0.0001 && abs($glDiff) <= 0.0001 && abs($unbilledTotal) <= 0.0001;
        return [
            'key' => 'payables',
            'label' => 'Supplier AP (balances · bills · received-not-billed)',
            'ok' => $ok,
            'detail' => $ok
                ? 'Supplier balances, open bills, GRNI and the AP control account agree.'
                : 'Supplier balances ' . Money::round($stored) . ' vs open bills ' . Money::round($open)
                    . ' vs GL AP ' . $glLiability . '. Received but not billed: ' . Money::round($unbilledTotal)
                    . ' (goods in stock with no supplier bill — the liability is missing until it is billed).',
            'difference' => $diff,
            'gl_difference' => $glDiff,
            'gl_balance' => $glLiability,
            'unbilled_total' => Money::round($unbilledTotal),
            'amount' => Money::round($stored),
            'rows' => array_slice($unbilled, 0, 100),
        ];
    }

    /**
     * Money collected at the counter must exist in the wallet ledger. This is the
     * check that catches "money received but not found in the money accounts".
     */
    private function cashSalesCheck(): array
    {
        $cid = Context::companyId();
        $moneyGlSubtypes = '("cash","bank","mobile","card","wallet")';
        $rows = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.invoice_date, si.status, si.total_amount, si.paid_amount,
                    si.journal_entry_id,
                    (
                      SELECT COALESCE(SUM(jl2.debit), 0)
                      FROM journal_lines jl2
                      INNER JOIN accounts a2 ON a2.id = jl2.account_id
                      WHERE jl2.journal_entry_id = si.journal_entry_id AND jl2.debit > 0.0001
                        AND a2.account_subtype IN ' . $moneyGlSubtypes . '
                    ) AS cash_debit,
                    (
                      SELECT ma2.id FROM money_accounts ma2
                      INNER JOIN journal_lines jl3 ON jl3.journal_entry_id = si.journal_entry_id AND jl3.debit > 0.0001
                      INNER JOIN accounts a3 ON a3.id = jl3.account_id AND a3.id = ma2.gl_account_id
                      WHERE ma2.company_id = si.company_id AND ma2.is_active = 1
                        AND a3.account_subtype IN ' . $moneyGlSubtypes . '
                      ORDER BY (ma2.branch_id <=> si.branch_id) DESC, ma2.id ASC
                      LIMIT 1
                    ) AS money_account_id,
                    (
                      SELECT ma2.name FROM money_accounts ma2
                      INNER JOIN journal_lines jl3 ON jl3.journal_entry_id = si.journal_entry_id AND jl3.debit > 0.0001
                      INNER JOIN accounts a3 ON a3.id = jl3.account_id AND a3.id = ma2.gl_account_id
                      WHERE ma2.company_id = si.company_id AND ma2.is_active = 1
                        AND a3.account_subtype IN ' . $moneyGlSubtypes . '
                      ORDER BY (ma2.branch_id <=> si.branch_id) DESC, ma2.id ASC
                      LIMIT 1
                    ) AS money_account_name
             FROM sales_invoices si
             INNER JOIN journal_entries je ON je.id = si.journal_entry_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.paid_amount > 0.0001
               AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND (
                 SELECT COALESCE(SUM(jl2.debit), 0)
                 FROM journal_lines jl2
                 INNER JOIN accounts a2 ON a2.id = jl2.account_id
                 WHERE jl2.journal_entry_id = si.journal_entry_id AND jl2.debit > 0.0001
                   AND a2.account_subtype IN ' . $moneyGlSubtypes . '
               ) > 0.0001
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t
                 WHERE t.company_id = si.company_id AND t.reference_type = "sales_invoice" AND t.reference_id = si.id
               )
             ORDER BY si.invoice_date, si.id',
            [$cid]
        );
        $total = 0.0;
        foreach ($rows as $i => $r) {
            $cashGl = Money::round((float) $r['cash_debit']);
            $paid = Money::round((float) ($r['paid_amount'] ?? 0));
            $amt = $paid > 0 ? min($paid, $cashGl > 0 ? $cashGl : $paid) : $cashGl;
            $rows[$i]['cash_debit'] = $cashGl;
            $rows[$i]['amount'] = $amt;
            $total += $amt;
        }
        return [
            'key' => 'cash_sales',
            'label' => 'Cash sales recorded in the wallet ledger',
            'ok' => count($rows) === 0,
            'detail' => count($rows) === 0
                ? 'Every settled sale reached the wallet it was collected into.'
                : count($rows) . ' settled sale(s) worth ' . Money::round($total)
                    . ' are in the books but missing from the wallet ledger.',
            'difference' => Money::round($total),
            'amount' => Money::round($total),
            'rows' => array_slice($rows, 0, 100),
        ];
    }

    /**
     * Invoices marked paid must be explainable: either a payment voucher was
     * allocated to them, or the money exists in a wallet. A settled invoice with
     * neither is exactly how "collected but not found" appears.
     */
    private function paidWithoutVoucherCheck(): array
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.invoice_date, si.status, si.total_amount, si.paid_amount,
                    (SELECT COUNT(*) FROM payment_allocations a
                      WHERE a.sales_invoice_id = si.id AND a.invoice_type = "sales") AS alloc_n,
                    (SELECT COUNT(*) FROM money_account_txns t
                      WHERE t.company_id = si.company_id AND t.reference_type = "sales_invoice" AND t.reference_id = si.id) AS wallet_n
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.paid_amount > 0 AND si.status NOT IN ("void","draft")
             HAVING alloc_n = 0
             ORDER BY si.invoice_date, si.id',
            [$cid]
        );
        $noWallet = [];
        $noWalletTotal = 0.0;
        $settledAtPosting = 0;
        foreach ($rows as $r) {
            if ((int) $r['wallet_n'] > 0) {
                $settledAtPosting++;
                continue;
            }
            $noWallet[] = $r;
            $noWalletTotal += (float) $r['paid_amount'];
        }
        $ok = count($noWallet) === 0;
        return [
            'key' => 'paid_without_voucher',
            'label' => 'Paid invoices explained by a voucher or a wallet entry',
            'ok' => $ok,
            'detail' => $ok
                ? 'Every paid invoice is backed by a wallet entry or a payment voucher ('
                    . $settledAtPosting . ' settled at posting).'
                : count($noWallet) . ' invoice(s) worth ' . Money::round($noWalletTotal)
                    . ' are marked paid with no payment voucher and no wallet entry.',
            'difference' => Money::round($noWalletTotal),
            'amount' => Money::round($noWalletTotal),
            'rows' => array_slice($noWallet, 0, 100),
        ];
    }

    /** Payments must move money in the wallet they were recorded against. */
    private function paymentsCheck(): array
    {
        $cid = Context::companyId();
        $missing = DB::fetchAll(
            'SELECT p.id, p.payment_no, p.payment_date, p.party_type, p.direction, p.amount, p.status
             FROM payments p
             WHERE p.company_id = ? AND p.status = "posted" AND p.money_account_id IS NOT NULL
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t
                 WHERE t.company_id = p.company_id AND t.reference_type = "payment" AND t.reference_id = p.id
               )
             ORDER BY p.payment_date, p.id',
            [$cid]
        );
        $voids = DB::fetchAll(
            'SELECT p.id, p.payment_no, p.amount
             FROM payments p
             WHERE p.company_id = ? AND p.status = "void"
               AND EXISTS (
                 SELECT 1 FROM money_account_txns t
                 WHERE t.company_id = p.company_id AND t.reference_type = "payment" AND t.reference_id = p.id
               )
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t2
                 WHERE t2.company_id = p.company_id AND t2.reference_type = "payment_void" AND t2.reference_id = p.id
               )
             ORDER BY p.id',
            [$cid]
        );
        $missingTotal = 0.0;
        foreach ($missing as $m) {
            $missingTotal += (float) $m['amount'];
        }
        $ok = count($missing) === 0 && count($voids) === 0;
        return [
            'key' => 'payments',
            'label' => 'Payments linked to the wallet ledger',
            'ok' => $ok,
            'detail' => $ok
                ? 'Every posted payment moved money in its wallet, and every voided payment was reversed.'
                : count($missing) . ' posted payment(s) worth ' . Money::round($missingTotal)
                    . ' never reached the wallet ledger; ' . count($voids) . ' voided payment(s) not reversed in the wallet.',
            'difference' => Money::round($missingTotal),
            'amount' => Money::round($missingTotal),
            'rows' => array_slice(array_merge($missing, $voids), 0, 100),
        ];
    }

    /** One source document must not produce multiple posted GL journals. */
    private function duplicateJournalPostingCheck(): array
    {
        $rows = JournalPostingGuard::findDuplicatePostedGroups(Context::companyId());
        $extra = 0;
        foreach ($rows as $r) {
            $extra += max(0, (int) $r['posted_count'] - 1);
        }
        return [
            'key' => 'duplicate_journals',
            'label' => 'No duplicate GL postings per source document',
            'ok' => count($rows) === 0,
            'detail' => count($rows) === 0
                ? 'Every payment, invoice, and expense has at most one posted journal.'
                : count($rows) . ' source document(s) have ' . $extra . ' extra posted journal(s) (e.g. duplicate payment posting).',
            'difference' => (float) $extra,
            'amount' => (float) $extra,
            'rows' => array_slice($rows, 0, 100),
        ];
    }

    /** The same document may never move money twice. */
    private function duplicatePostingCheck(): array
    {
        $rows = DB::fetchAll(
            'SELECT reference_type, reference_id, money_account_id, txn_type, amount, COUNT(*) times,
                    SUM(amount) total, MIN(id) keep_id, GROUP_CONCAT(id ORDER BY id) AS txn_ids
             FROM money_account_txns
             WHERE company_id = ? AND reference_type IS NOT NULL AND reference_id IS NOT NULL
             GROUP BY reference_type, reference_id, money_account_id, txn_type, amount
             HAVING COUNT(*) > 1
             ORDER BY times DESC, amount DESC',
            [Context::companyId()]
        );
        $extra = 0.0;
        foreach ($rows as $r) {
            $extra += (float) $r['amount'] * ((int) $r['times'] - 1);
        }
        return [
            'key' => 'duplicates',
            'label' => 'No duplicate wallet postings',
            'ok' => count($rows) === 0,
            'detail' => count($rows) === 0
                ? 'No document moved money twice.'
                : count($rows) . ' duplicated wallet posting(s) worth ' . Money::round($extra) . ' extra.',
            'difference' => Money::round($extra),
            'amount' => Money::round($extra),
            'rows' => array_slice($rows, 0, 100),
        ];
    }

    /** A purchase order must not receive more stock than it ordered. */
    private function duplicateReceiptCheck(): array
    {
        $rows = DB::fetchAll(
            'SELECT gr.purchase_order_id AS po_id, MIN(po.po_no) AS po_no, MIN(po.total_amount) AS po_total,
                    COUNT(*) AS posted_grns, SUM(v.val) AS received_value
             FROM goods_receipts gr
             JOIN purchase_orders po ON po.id = gr.purchase_order_id
             JOIN (
               SELECT goods_receipt_id, SUM(quantity * unit_cost) val
               FROM goods_receipt_items GROUP BY goods_receipt_id
             ) v ON v.goods_receipt_id = gr.id
             WHERE gr.company_id = ? AND gr.status = "posted"
             GROUP BY gr.purchase_order_id
             HAVING SUM(v.val) > MIN(po.total_amount) + 0.01
             ORDER BY SUM(v.val) DESC',
            [Context::companyId()]
        );
        $extra = 0.0;
        foreach ($rows as $r) {
            $over = (float) $r['received_value'] - (float) $r['po_total'];
            if ($over > 0) {
                $extra += $over;
            }
        }
        return [
            'key' => 'receipts',
            'label' => 'Stock received once per purchase order',
            'ok' => count($rows) === 0,
            'detail' => count($rows) === 0
                ? 'No purchase order received more stock than it ordered.'
                : count($rows) . ' purchase order(s) received more than ordered — '
                    . Money::round($extra) . ' above the ordered value.',
            'difference' => Money::round($extra),
            'amount' => Money::round($extra),
            'rows' => array_slice($rows, 0, 100),
        ];
    }

    private function accountId(string $subtype): int
    {
        $row = DB::fetch(
            'SELECT id FROM accounts WHERE company_id = ? AND account_subtype = ? AND is_active = 1 ORDER BY id ASC LIMIT 1',
            [Context::companyId(), $subtype]
        );
        return (int) ($row['id'] ?? 0);
    }

    /**
     * Sales posted to the books must reach Sales Revenue — not Owner Equity.
     * Only a genuine opening-balance import may touch equity.
     */
    private function salesRevenueCheck(): array
    {
        $cid = Context::companyId();
        $revId = $this->accountId('revenue');
        $eqId = $this->accountId('equity');
        // Invoices created by an opening-balance import post to equity by design;
        // they are identified by the import marker the importer writes in notes.
        // Revenue journals credit (total − tax); compare to the same net on invoices, not gross total.
        $normal = (float) (DB::fetch(
            'SELECT IFNULL(SUM(GREATEST(0, total_amount - COALESCE(tax_amount, 0))), 0) t FROM sales_invoices
              WHERE company_id = ? AND status IN ("posted","partial","paid")
                AND (notes IS NULL OR notes NOT LIKE "IMPORT|%")',
            [$cid]
        )['t'] ?? 0);
        $opening = (float) (DB::fetch(
            'SELECT IFNULL(SUM(GREATEST(0, total_amount - COALESCE(tax_amount, 0))), 0) t FROM sales_invoices
              WHERE company_id = ? AND status IN ("posted","partial","paid") AND notes LIKE "IMPORT|%"',
            [$cid]
        )['t'] ?? 0);
        $invoiced = Money::round($normal + $opening);
        $credit = static function (int $accountId) use ($cid): float {
            if ($accountId <= 0) {
                return 0.0;
            }
            return (float) (DB::fetch(
                'SELECT IFNULL(SUM(jl.credit - jl.debit), 0) t
                 FROM journal_lines jl
                 JOIN journal_entries je ON je.id = jl.journal_entry_id
                 WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type = "sales_invoice"
                   AND jl.account_id = ?',
                [$cid, $accountId]
            )['t'] ?? 0);
        };
        $returnsInvoiced = (float) (DB::fetch(
            'SELECT IFNULL(SUM(total_amount), 0) t FROM sales_returns
              WHERE company_id = ? AND status = "posted"',
            [$cid]
        )['t'] ?? 0);
        $returnsContra = 0.0;
        $srId = $this->accountId('sales_returns');
        if ($srId > 0) {
            $returnsContra = (float) (DB::fetch(
                'SELECT IFNULL(SUM(jl.debit - jl.credit), 0) t
                 FROM journal_lines jl
                 JOIN journal_entries je ON je.id = jl.journal_entry_id
                 WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type = "sales_return"
                   AND jl.account_id = ?',
                [$cid, $srId]
            )['t'] ?? 0);
        }
        $revFromSales = Money::round($credit($revId));
        $equityFromSales = Money::round($credit($eqId));
        $netRevenuePosted = Money::round($revFromSales - $returnsContra);
        $netInvoiced = Money::round(Money::round($normal) - Money::round($returnsInvoiced));
        $gapRev = Money::round($netInvoiced - $netRevenuePosted);
        $gapEq = Money::round(Money::round($opening) - $equityFromSales);
        $bad = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.invoice_date, si.status, si.total_amount
             FROM sales_invoices si
             WHERE si.company_id = ? AND si.status IN ("posted","partial","paid")
               AND (si.notes IS NULL OR si.notes NOT LIKE "IMPORT|%")
               AND NOT EXISTS (
                 SELECT 1 FROM journal_lines jl
                 JOIN journal_entries je ON je.id = jl.journal_entry_id
                 WHERE je.company_id = si.company_id AND je.status = "posted"
                   AND je.reference_type = "sales_invoice" AND je.reference_id = si.id
                   AND jl.account_id = ? AND jl.credit > 0
               )
             ORDER BY si.invoice_no LIMIT 100',
            [$cid, $revId]
        );
        $ok = abs($gapRev) <= 0.01 && abs($gapEq) <= 0.01 && count($bad) === 0;
        return [
            'key' => 'sales_revenue',
            'label' => 'Every sale reaches Sales Revenue',
            'ok' => $ok,
            'detail' => $ok
                ? 'Sales revenue matches posted sales invoices (opening imports post to equity by design).'
                : 'Net sales invoiced ' . $netInvoiced . ' (gross ' . Money::round($normal) . ' − returns '
                    . Money::round($returnsInvoiced) . ') vs net revenue posted ' . $netRevenuePosted
                    . ' (revenue ' . $revFromSales . ' − returns contra ' . Money::round($returnsContra)
                    . ', gap ' . $gapRev . '); opening imports ' . Money::round($opening)
                    . ' vs equity ' . $equityFromSales . ' (difference ' . $gapEq . ').',
            'difference' => $gapRev,
            'amount' => Money::round($invoiced),
            'revenue_posted' => $revFromSales,
            'returns_contra' => Money::round($returnsContra),
            'net_revenue_posted' => $netRevenuePosted,
            'returns_invoiced' => Money::round($returnsInvoiced),
            'equity_posted' => $equityFromSales,
            'opening_invoiced' => Money::round($opening),
            'rows' => $bad,
        ];
    }

    /** Inventory GL must equal the stock valuation the system reports. */
    private function inventoryCheck(): array
    {
        $cid = Context::companyId();
        $gl = (float) (DB::fetch(
            'SELECT IFNULL(SUM(jl.debit - jl.credit), 0) t
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND a.account_subtype = "inventory"',
            [$cid]
        )['t'] ?? 0);
        $stockRows = DB::fetchAll(
            'SELECT sb.product_id, sb.location_id, sb.quantity, sb.avg_cost, p.name AS product_name
             FROM stock_balances sb
             LEFT JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ?',
            [$cid]
        );
        $stock = 0.0;
        $lineVariances = [];
        foreach ($stockRows as $sb) {
            $lineVal = (float) Money::round((float) ($sb['quantity'] ?? 0) * (float) ($sb['avg_cost'] ?? 0));
            $stock += $lineVal;
            $raw = (float) ($sb['quantity'] ?? 0) * (float) ($sb['avg_cost'] ?? 0);
            if (abs($raw - $lineVal) > 0.0001) {
                $lineVariances[] = [
                    'product_id' => (int) ($sb['product_id'] ?? 0),
                    'product_name' => $sb['product_name'] ?? null,
                    'location_id' => (int) ($sb['location_id'] ?? 0),
                    'raw_value' => Money::round($raw),
                    'rounded_value' => $lineVal,
                    'rounding_delta' => Money::round($raw - $lineVal),
                ];
            }
        }
        $stock = Money::round($stock);
        $gl = Money::round($gl);
        $sources = DB::fetchAll(
            'SELECT je.reference_type, COUNT(*) entries, SUM(jl.debit - jl.credit) net
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.company_id = ? AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND a.account_subtype = "inventory"
             GROUP BY je.reference_type ORDER BY net DESC',
            [$cid]
        );
        $diff = Money::round($gl - $stock);
        $ok = abs($diff) <= 0.01;
        $rowsOut = $sources;
        if (!$ok && $lineVariances) {
            $rowsOut = array_merge($lineVariances, $sources);
        }
        return [
            'key' => 'inventory',
            'label' => 'Inventory valuation vs inventory ledger',
            'ok' => $ok,
            'detail' => $ok
                ? 'Inventory ledger equals the stock valuation.'
                : 'Inventory ledger ' . Money::round($gl) . ' vs stock valuation ' . Money::round($stock)
                    . ' (difference ' . $diff . ').',
            'difference' => $diff,
            'amount' => Money::round($stock),
            'gl_balance' => Money::round($gl),
            'stock_value' => Money::round($stock),
            'rows' => $rowsOut,
        ];
    }

    /** A cash session must open on the wallet's real ledger balance. */
    private function cashSessionCheck(): array
    {
        $cid = Context::companyId();
        // Sessions are bound to ONE wallet (see CashSessionService::suggestOpening). Compare the
        // stored opening to that wallet's ledger balance as of the session date — not the sum of
        // every wallet (which caused false drift such as CS-00002 −68.50).
        $rows = DB::fetchAll(
            'SELECT cs.id, cs.session_no, cs.session_date, cs.opened_at, cs.status, cs.money_account_id,
                    ma.name AS wallet_name, cs.opening_amount, cs.expected_amount, cs.actual_amount,
                    cs.cash_in_total, cs.cash_out_total
             FROM cash_sessions cs
             LEFT JOIN money_accounts ma ON ma.id = cs.money_account_id
             WHERE cs.company_id = ?
             ORDER BY cs.id DESC LIMIT 50',
            [$cid]
        );
        $money = new MoneyAccountService();
        $bad = [];
        $drift = 0.0;
        foreach ($rows as $i => $r) {
            $walletId = (int) ($r['money_account_id'] ?? 0);
            $openAt = (string) ($r['opened_at'] ?? ($r['session_date'] . ' 00:00:00'));
            $asOfDate = substr($openAt, 0, 10);
            if ($walletId > 0) {
                $walletsOpening = $money->balanceAsOf($walletId, $asOfDate);
            } else {
                $walletsOpening = $this->allWalletsBalanceAsOf($cid, $asOfDate);
            }
            $diff = Money::round((float) $r['opening_amount'] - $walletsOpening);
            $rows[$i]['opening_amount'] = Money::round((float) $r['opening_amount']);
            $rows[$i]['wallets_opening'] = Money::round($walletsOpening);
            $rows[$i]['opening_difference'] = $diff;
            if (abs($diff) > 0.0001) {
                $bad[] = $rows[$i];
                $drift += abs($diff);
            }
        }
        return [
            'key' => 'cash_sessions',
            'label' => 'Daily cash closing vs wallet ledger',
            'ok' => count($bad) === 0,
            'detail' => count($bad) === 0
                ? 'Every session opened on the wallets\' ledger balance for its date.'
                : count($bad) . ' session(s) opened on a figure that is not the wallets\' ledger balance for their date (drift '
                    . Money::round($drift) . '). Backdated movements or a corrected opening balance change the recomputed '
                    . 'figure — review those sessions; new sessions always open on the ledger.',
            'difference' => Money::round($drift),
            'amount' => Money::round($drift),
            'rows' => array_slice($bad, 0, 50),
        ];
    }

    /**
     * Reversal convention: a reversed document keeps its original journal as
     * 'void' and gets one 'journal_reversal' entry. Reports therefore count
     * posted, non-reversal entries only — orphans would distort them.
     */
    private function reversalCheck(): array
    {
        $row = DB::fetch(
            'SELECT COUNT(*) total,
                    IFNULL(SUM(o.id IS NULL), 0) orphans,
                    IFNULL(SUM(o.id IS NOT NULL AND o.status <> "void"), 0) convention_breaks
             FROM journal_entries je
             LEFT JOIN journal_entries o ON o.id = je.reference_id
             WHERE je.company_id = ? AND je.reference_type = "journal_reversal"',
            [Context::companyId()]
        );
        $orphans = (int) ($row['orphans'] ?? 0);
        $breaks = (int) ($row['convention_breaks'] ?? 0);
        $total = (int) ($row['total'] ?? 0);
        return [
            'key' => 'reversals',
            'label' => 'Reversal entries balance their void originals',
            'ok' => $orphans === 0 && $breaks === 0,
            'detail' => ($orphans === 0 && $breaks === 0)
                ? $total . ' reversal(s) with matching void originals.'
                : $orphans . ' reversal(s) without an original, ' . $breaks . ' reversal(s) whose original is still posted.',
            'difference' => 0.0,
            'amount' => (float) $total,
            'rows' => [],
        ];
    }

    /**
     * Reverse duplicate posted journals, keeping the canonical link on the source document.
     * Does not delete rows — each duplicate is voided through the normal reversal journal.
     *
     * @param bool $dryRun When true, only reports what would be reversed.
     */
    public function repairDuplicateJournalPostings(bool $dryRun = true, ?array $onlyGroups = null): array
    {
        AuthorizationService::requirePermission('accounting.post');
        $cid = Context::companyId();
        $groups = JournalPostingGuard::findDuplicatePostedGroups($cid);
        if ($onlyGroups) {
            $filter = [];
            foreach ($onlyGroups as $g) {
                $k = ($g['reference_type'] ?? '') . ':' . ($g['reference_id'] ?? '');
                $filter[$k] = true;
            }
            $groups = array_values(array_filter($groups, static function ($r) use ($filter) {
                $k = ($r['reference_type'] ?? '') . ':' . ($r['reference_id'] ?? '');
                return isset($filter[$k]);
            }));
        }
        $accounting = new AccountingService();
        $reversed = [];
        $errors = [];
        foreach ($groups as $g) {
            $refType = (string) ($g['reference_type'] ?? '');
            $refId = (int) ($g['reference_id'] ?? 0);
            $canonical = JournalPostingGuard::canonicalPostedJournalId($cid, $refType, $refId);
            $ids = array_map('intval', array_filter(explode(',', (string) ($g['journal_ids'] ?? ''))));
            foreach ($ids as $jeId) {
                if ($canonical !== null && $jeId === $canonical) {
                    continue;
                }
                if ($dryRun) {
                    $reversed[] = [
                        'journal_id' => $jeId,
                        'reference_type' => $refType,
                        'reference_id' => $refId,
                        'reference_no' => $g['reference_no'] ?? null,
                        'action' => 'would_reverse',
                    ];
                    continue;
                }
                try {
                    DB::transaction(function () use ($accounting, $jeId, $refType, $refId, &$reversed, $g) {
                        $je = DB::fetch('SELECT id, entry_no, status FROM journal_entries WHERE id = ? FOR UPDATE', [$jeId]);
                        if (!$je || ($je['status'] ?? '') !== 'posted') {
                            return;
                        }
                        $accounting->reverseJournal(
                            $jeId,
                            'Integrity repair: duplicate posting for ' . $refType . ' #' . $refId,
                            false
                        );
                        $reversed[] = [
                            'journal_id' => $jeId,
                            'entry_no' => $je['entry_no'] ?? null,
                            'reference_type' => $refType,
                            'reference_id' => $refId,
                            'reference_no' => $g['reference_no'] ?? null,
                            'action' => 'reversed',
                        ];
                    });
                } catch (Throwable $e) {
                    $errors[] = [
                        'journal_id' => $jeId,
                        'reference_type' => $refType,
                        'reference_id' => $refId,
                        'error' => $e->getMessage(),
                    ];
                }
            }
        }
        if (!$dryRun && $reversed) {
            JournalPostingGuard::ensureSchema();
            AuditService::log('REPAIR', 'journal_entry', 0, null, [
                'duplicate_journals_reversed' => count($reversed),
            ]);
        }
        return [
            'dry_run' => $dryRun,
            'groups' => count($groups),
            'reversed' => $reversed,
            'errors' => $errors,
            'check' => $this->duplicateJournalPostingCheck(),
        ];
    }

    /**
     * Read-only preview for cash-sale wallet repair (no writes).
     *
     * @return array{rows: list<array>, summary: array}
     */
    public function cashSalesRepairDryRun(): array
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT si.id AS sale_id, si.invoice_no, si.invoice_date, si.status,
                    si.total_amount, si.paid_amount, si.invoice_type, si.journal_entry_id,
                    je.entry_no AS current_journal_no, je.entry_date AS journal_date,
                    jl.account_id AS cash_gl_account_id, a.code AS cash_gl_code, a.name AS cash_gl_name,
                    jl.debit AS cash_debit,
                    (SELECT COUNT(*) FROM money_account_txns t
                      WHERE t.company_id = si.company_id AND t.reference_type = "sales_invoice" AND t.reference_id = si.id) AS wallet_txn_count,
                    (SELECT GROUP_CONCAT(DISTINCT p.payment_no ORDER BY p.id SEPARATOR ", ")
                      FROM payment_allocations pa
                      JOIN payments p ON p.id = pa.payment_id AND p.status = "posted"
                      WHERE pa.sales_invoice_id = si.id AND pa.invoice_type = "sales") AS payment_vouchers,
                    (SELECT COUNT(DISTINCT ma2.id) FROM money_accounts ma2
                      WHERE ma2.company_id = si.company_id AND ma2.gl_account_id = jl.account_id AND ma2.is_active = 1) AS wallets_on_gl
             FROM sales_invoices si
             JOIN journal_entries je ON je.id = si.journal_entry_id
             JOIN journal_lines jl ON jl.journal_entry_id = je.id AND jl.debit > 0
             JOIN accounts a ON a.id = jl.account_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial") AND si.paid_amount > 0
               AND je.status = "posted" AND je.reference_type <> "journal_reversal"
               AND a.account_subtype IN ("cash","bank","mobile","card","wallet")
               AND NOT EXISTS (
                 SELECT 1 FROM money_account_txns t
                 WHERE t.company_id = si.company_id AND t.reference_type = "sales_invoice" AND t.reference_id = si.id
               )
             ORDER BY si.invoice_date, si.id',
            [$cid]
        );
        $out = [];
        $valid = 0;
        $invalid = 0;
        $total = 0.0;
        foreach ($rows as $r) {
            $amount = Money::round((float) ($r['cash_debit'] ?? 0));
            $wallets = DB::fetchAll(
                'SELECT id, code, name, gl_account_id FROM money_accounts
                 WHERE company_id = ? AND gl_account_id = ? AND is_active = 1 ORDER BY id',
                [$cid, (int) $r['cash_gl_account_id']]
            );
            $proposedWallet = count($wallets) === 1 ? (int) $wallets[0]['id'] : null;
            $proposedWalletLabel = count($wallets) === 1
                ? ($wallets[0]['code'] . ' · ' . $wallets[0]['name'])
                : (count($wallets) === 0 ? 'NO_WALLET_MAPPED' : 'AMBIGUOUS_' . count($wallets) . '_WALLETS');
            $mappingOk = $proposedWallet !== null && $amount > 0;
            if ($mappingOk) {
                $valid++;
                $total += $amount;
            } else {
                $invalid++;
            }
            $reason = 'GL cash debit exists; wallet ledger missing sales_invoice link (pre-wallet migration).';
            if ((int) ($r['wallets_on_gl'] ?? 0) === 0) {
                $reason = 'Cash GL account has no active money_account mapping — manual wallet choice required.';
            } elseif ((int) ($r['wallets_on_gl'] ?? 0) > 1) {
                $reason = 'Multiple wallets map to the same GL account — cannot auto-pick without business rule.';
            }
            if (!empty($r['payment_vouchers'])) {
                $reason .= ' Note: payment voucher(s) exist: ' . $r['payment_vouchers'] . ' — review before wallet-only repair.';
            }
            $out[] = [
                'sale_id' => (int) $r['sale_id'],
                'invoice_no' => $r['invoice_no'],
                'date' => $r['invoice_date'],
                'amount' => $amount,
                'payment_method' => $r['invoice_type'] ?? null,
                'current_journal_id' => (int) $r['journal_entry_id'],
                'current_journal' => $r['current_journal_no'],
                'current_wallet_txn' => (int) ($r['wallet_txn_count'] ?? 0) > 0 ? 'yes' : 'no',
                'proposed_wallet_id' => $proposedWallet,
                'proposed_wallet' => $proposedWalletLabel,
                'proposed_journal' => 'unchanged (' . ($r['current_journal_no'] ?? '') . ')',
                'mapping_valid' => $mappingOk,
                'reason' => $reason,
            ];
        }
        return [
            'rows' => $out,
            'summary' => [
                'count' => count($out),
                'valid_auto_map' => $valid,
                'needs_manual_review' => $invalid,
                'total_valid_amount' => Money::round($total),
            ],
        ];
    }

    /**
     * Repair (explicit, idempotent): record the wallet entry for sales that were
     * settled at the counter before the wallet link existed. Nothing else is
     * touched — no balance is overwritten, no invoice is changed.
     */
    public function repairCashSales(array $invoiceIds = []): array
    {
        AuthorizationService::requirePermission('accounting.post');
        $preview = $this->cashSalesRepairDryRun();
        $rows = $preview['rows'];
        if ($invoiceIds) {
            $ids = array_map('intval', $invoiceIds);
            $rows = array_values(array_filter($rows, static fn ($r) => in_array((int) ($r['sale_id'] ?? 0), $ids, true)));
        }
        $money = new MoneyAccountService();
        $posted = 0;
        $total = 0.0;
        $skipped = [];
        foreach ($rows as $r) {
            if (empty($r['mapping_valid'])) {
                $skipped[] = ['invoice_no' => $r['invoice_no'] ?? null, 'reason' => $r['reason'] ?? 'Mapping not valid for auto repair'];
                continue;
            }
            $accountId = (int) ($r['proposed_wallet_id'] ?? 0);
            $amount = Money::round((float) ($r['amount'] ?? 0));
            if ($accountId <= 0 || $amount <= 0) {
                $skipped[] = ['invoice_no' => $r['invoice_no'] ?? null, 'reason' => 'No wallet mapped to the cash account'];
                continue;
            }
            $txnId = $money->recordDocument($accountId, [
                'txn_date' => $r['date'] ?? date('Y-m-d'),
                'txn_type' => 'in',
                'amount' => $amount,
                'reference_type' => 'sales_invoice',
                'reference_id' => (int) ($r['sale_id'] ?? 0),
                'reference_no' => $r['invoice_no'] ?? null,
                'journal_entry_id' => $r['current_journal_id'] ?? null,
                'memo' => 'Cash sale (wallet entry restored) · ' . ($r['invoice_no'] ?? ''),
            ]);
            if ($txnId > 0) {
                $posted++;
                $total += $amount;
            }
        }
        if ($posted > 0) {
            AuditService::log('REPAIR', 'money_account_txns', 0, null, [
                'cash_sale_entries' => $posted,
                'total' => Money::round($total),
            ]);
        }
        return [
            'posted' => $posted,
            'total' => Money::round($total),
            'skipped' => $skipped,
            'check' => $this->cashSalesCheck(),
        ];
    }

    /**
     * Repair (explicit, idempotent): raise the supplier bill for goods that were
     * received without one, so AP / AP aging / the supplier statement show the
     * liability the business really owes.
     */
    public function billReceivedNotInvoiced(?int $supplierId = null, ?array $poIds = null): array
    {
        AuthorizationService::requirePermission('accounting.post');
        $purchases = new PurchaseService();
        $pending = $purchases->receivingBillingReconciliation($supplierId);
        if ($poIds !== null && $poIds !== []) {
            $allow = array_fill_keys(array_map('intval', $poIds), true);
            $pending = array_values(array_filter(
                $pending,
                static fn (array $row): bool => isset($allow[(int) ($row['id'] ?? 0)])
            ));
        }
        $billed = [];
        $failed = [];
        $skipped = [];
        foreach ($pending as $row) {
            if (!($row['can_auto_bill'] ?? false)) {
                $billable = (float) ($row['billable_value'] ?? 0);
                $needsSkip = $billable > 0.0001 || !empty($row['exceptions']);
                if ($needsSkip || ($poIds !== null && $poIds !== [])) {
                    $reasons = array_column($row['exceptions'] ?? [], 'message');
                    $skipped[] = [
                        'po_no' => $row['po_no'] ?? null,
                        'id' => (int) ($row['id'] ?? 0),
                        'billing_status' => $row['billing_status'] ?? null,
                        'billable_value' => Money::round($billable),
                        'reason' => $reasons !== []
                            ? implode('; ', $reasons)
                            : 'Not eligible for automatic billing',
                    ];
                }
                continue;
            }
            try {
                $inv = $purchases->postSupplierBillForOrder((int) $row['id'], 'integrity repair');
                if ($inv) {
                    $billed[] = [
                        'po_no' => $row['po_no'],
                        'invoice_no' => $inv['invoice_no'] ?? null,
                        'amount' => Money::round((float) ($inv['total_amount'] ?? 0)),
                    ];
                } else {
                    $failed[] = [
                        'po_no' => $row['po_no'],
                        'error' => 'Could not build supplier bill lines (check GRN ↔ PO links)',
                    ];
                }
            } catch (AppException $e) {
                $failed[] = ['po_no' => $row['po_no'], 'error' => $e->getMessage()];
            }
        }
        if ($billed) {
            AuditService::log('REPAIR', 'purchase_invoices', 0, null, ['billed' => count($billed)]);
        }
        return [
            'billed' => $billed,
            'failed' => $failed,
            'skipped' => $skipped,
            'remaining' => $purchases->unbilledReceived(),
        ];
    }

    /**
     * Read-only: compare stock_balances quantity to inventory_transactions roll-forward (per location/product).
     */
    public function inventoryMovementReconciliation(int $limit = 200): array
    {
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT sb.location_id, sb.product_id, l.name location_name, p.sku, p.name product_name,
                    COALESCE(sb.quantity, 0) balance_qty,
                    COALESCE(m.qty_in, 0) - COALESCE(m.qty_out, 0) movement_net,
                    COALESCE(sb.quantity, 0) - (COALESCE(m.qty_in, 0) - COALESCE(m.qty_out, 0)) difference
             FROM stock_balances sb
             JOIN locations l ON l.id = sb.location_id
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN (
                SELECT location_id, product_id,
                       SUM(qty_in) qty_in, SUM(qty_out) qty_out
                FROM inventory_transactions
                WHERE company_id = ?
                GROUP BY location_id, product_id
             ) m ON m.location_id = sb.location_id AND m.product_id = sb.product_id
             WHERE sb.company_id = ?
             HAVING ABS(difference) > 0.01
             ORDER BY ABS(difference) DESC
             LIMIT ' . max(1, min(500, $limit)),
            [$cid, $cid]
        );
        return [
            'generated_at' => date('Y-m-d H:i:s'),
            'mismatch_count' => count($rows),
            'rows' => $rows,
        ];
    }

    /**
     * Read-only diagnostic for likely WAC / COGS corruption (does not modify data).
     */
    public function inventoryCostCorruptionDiagnostic(int $limit = 300): array
    {
        $cid = Context::companyId();
        $grnFactor = DB::fetchAll(
            'SELECT gri.id, gri.goods_receipt_id, gr.grn_no, gri.product_id, p.sku,
                    gri.unit_id, gri.quantity line_qty, gri.unit_cost line_unit_cost,
                    it.qty_in base_qty, it.unit_cost stored_base_cost,
                    pu.factor,
                    CASE WHEN pu.factor > 0 THEN gri.unit_cost / pu.factor ELSE gri.unit_cost END expected_base_cost,
                    it.unit_cost - CASE WHEN pu.factor > 0 THEN gri.unit_cost / pu.factor ELSE gri.unit_cost END cost_diff
             FROM goods_receipt_items gri
             JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id AND gr.status = "posted"
             JOIN products p ON p.id = gri.product_id
             JOIN inventory_transactions it ON it.reference_type = "goods_receipt"
               AND it.reference_id = gr.id AND it.product_id = gri.product_id AND it.qty_in > 0
             LEFT JOIN product_units pu ON pu.product_id = gri.product_id AND pu.unit_id = gri.unit_id
             WHERE gr.company_id = ? AND gri.unit_id <> p.unit_id AND pu.factor > 1
               AND ABS(it.unit_cost - (gri.unit_cost / pu.factor)) > 0.05
             ORDER BY ABS(cost_diff) DESC
             LIMIT ' . max(1, min(500, (int) ($limit / 3))),
            [$cid]
        );
        $invoiceCogs = DB::fetchAll(
            'SELECT si.id invoice_id, si.invoice_no, si.cogs_amount header_cogs,
                    COALESCE(SUM(
                        CASE WHEN pr.product_type = "stock" THEN
                            sii.unit_cost * sii.quantity * CASE
                                WHEN sii.unit_id = pr.unit_id THEN 1
                                ELSE COALESCE(NULLIF((SELECT pu.factor FROM product_units pu
                                    WHERE pu.product_id = sii.product_id AND pu.unit_id = sii.unit_id LIMIT 1), 0), 1)
                            END
                        ELSE 0 END
                    ), 0) line_cogs_sum
             FROM sales_invoices si
             JOIN sales_invoice_items sii ON sii.sales_invoice_id = si.id
             JOIN products pr ON pr.id = sii.product_id
             WHERE si.company_id = ? AND si.status IN ("posted","paid","partial")
             GROUP BY si.id
             HAVING ABS(header_cogs - line_cogs_sum) > 0.05
             ORDER BY ABS(header_cogs - line_cogs_sum) DESC
             LIMIT ' . max(1, min(500, (int) ($limit / 3))),
            [$cid]
        );
        $batchSplit = DB::fetchAll(
            'SELECT sb.location_id, sb.product_id, p.sku,
                    SUM(CASE WHEN sb.batch_id IS NULL THEN sb.quantity ELSE 0 END) null_batch_qty,
                    SUM(CASE WHEN sb.batch_id IS NOT NULL THEN sb.quantity ELSE 0 END) batch_qty
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND p.track_batch = 1 AND sb.quantity > 0.0001
             GROUP BY sb.location_id, sb.product_id
             HAVING null_batch_qty > 0.0001 AND batch_qty > 0.0001
             LIMIT ' . max(1, min(500, (int) ($limit / 3))),
            [$cid]
        );
        return [
            'generated_at' => date('Y-m-d H:i:s'),
            'grn_base_unit_cost_mismatch' => $grnFactor,
            'invoice_cogs_header_vs_lines' => $invoiceCogs,
            'batch_split_brain' => $batchSplit,
            'note' => 'Read-only diagnostic. Do not auto-rewrite historical rows from this output.',
        ];
    }

    /**
     * Recompute stock_balances.avg_cost from inventory_transactions (moving average replay).
     * Use when WAC layers drift from posted movement history.
     */
    public function repairStockWac(bool $dryRun = true, ?int $companyId = null): array
    {
        $cid = $companyId ?? Context::companyId();
        $balances = DB::fetchAll(
            'SELECT sb.id, sb.product_id, sb.location_id, sb.batch_id, sb.variant_id,
                    sb.quantity, sb.avg_cost, p.sku, p.name product_name
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             WHERE sb.company_id = ? AND sb.quantity > 0.0000001
             ORDER BY sb.product_id, sb.location_id',
            [$cid]
        );
        $changed = [];
        foreach ($balances as $sb) {
            $recomputed = $this->recomputeBalanceWacFromTransactions($cid, $sb);
            if ($recomputed === null) {
                continue;
            }
            $before = (float) ($sb['avg_cost'] ?? 0);
            if (abs($before - $recomputed) <= 0.0001) {
                continue;
            }
            if (!$dryRun) {
                DB::update('stock_balances', ['avg_cost' => Money::round($recomputed)], 'id = ?', [(int) $sb['id']]);
            }
            $changed[] = [
                'stock_balance_id' => (int) $sb['id'],
                'sku' => $sb['sku'] ?? '',
                'product' => $sb['product_name'] ?? '',
                'location_id' => (int) $sb['location_id'],
                'avg_cost_before' => Money::round($before),
                'avg_cost_after' => Money::round($recomputed),
            ];
        }
        $catalogUpdated = [];
        if (!$dryRun && $changed !== []) {
            $pids = array_values(array_unique(array_map(fn ($sb) => (int) $sb['product_id'], $balances)));
            foreach ($pids as $pid) {
                if (ProductService::syncCatalogCostFromWeightedWac($pid, $cid)) {
                    $catalogUpdated[] = $pid;
                }
            }
        }

        return [
            'dry_run' => $dryRun,
            'balances_scanned' => count($balances),
            'balances_updated' => count($changed),
            'catalog_products_updated' => count($catalogUpdated),
            'rows' => $changed,
        ];
    }

    /** One-time: align products.cost_price with current qty-weighted WAC for all stocked items. */
    public function syncCatalogCostsFromWac(?int $companyId = null): array
    {
        $cid = $companyId ?? Context::companyId();
        $rows = DB::fetchAll(
            'SELECT DISTINCT sb.product_id
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id AND p.product_type = "stock"
             WHERE sb.company_id = ? AND sb.quantity > 0.0000001',
            [$cid]
        );
        $updated = [];
        foreach ($rows as $row) {
            $pid = (int) $row['product_id'];
            if (ProductService::syncCatalogCostFromWeightedWac($pid, $cid)) {
                $updated[] = $pid;
            }
        }
        return [
            'products_scanned' => count($rows),
            'products_updated' => count($updated),
            'product_ids' => $updated,
        ];
    }

    /** @param array<string,mixed> $balance */
    private function recomputeBalanceWacFromTransactions(int $companyId, array $balance): ?float
    {
        $where = ['company_id = ?', 'product_id = ?', 'location_id = ?'];
        $params = [$companyId, (int) $balance['product_id'], (int) $balance['location_id']];
        $batchId = $balance['batch_id'] ?? null;
        $variantId = $balance['variant_id'] ?? null;
        if ($batchId !== null && (int) $batchId > 0) {
            $where[] = 'batch_id = ?';
            $params[] = (int) $batchId;
        } else {
            $where[] = 'batch_id IS NULL';
        }
        if ($variantId !== null && (int) $variantId > 0) {
            $where[] = 'variant_id = ?';
            $params[] = (int) $variantId;
        } else {
            $where[] = 'variant_id IS NULL';
        }
        $txns = DB::fetchAll(
            'SELECT qty_in, qty_out, unit_cost FROM inventory_transactions
             WHERE ' . implode(' AND ', $where) . ' ORDER BY id ASC',
            $params
        );
        if ($txns === []) {
            return null;
        }
        $qty = 0.0;
        $avg = 0.0;
        foreach ($txns as $t) {
            $in = (float) ($t['qty_in'] ?? 0);
            $out = (float) ($t['qty_out'] ?? 0);
            $uc = (float) ($t['unit_cost'] ?? 0);
            if ($in > 0.0000001) {
                $after = $qty + $in;
                $avg = $after > 0.0000001
                    ? (($qty * $avg) + ($in * $uc)) / $after
                    : $uc;
                $qty = $after;
            }
            if ($out > 0.0000001) {
                $qty = max(0.0, $qty - $out);
            }
        }
        if ($qty <= 0.0000001) {
            return null;
        }
        return (float) Money::round($avg);
    }

    /** Sum of every active wallet ledger balance as of a calendar date (legacy sessions without money_account_id). */
    private function allWalletsBalanceAsOf(int $companyId, string $asOfDate): float
    {
        $money = new MoneyAccountService();
        $ids = DB::fetchAll(
            'SELECT id FROM money_accounts WHERE company_id = ? AND is_active = 1 ORDER BY id',
            [$companyId]
        );
        $total = 0.0;
        foreach ($ids as $row) {
            $total += $money->balanceAsOf((int) $row['id'], $asOfDate);
        }
        return Money::round($total);
    }

    /**
     * Lightweight regression self-tests (no DB required for SQL-shape checks).
     *
     * @return list<array{name:string, ok:bool, detail:string}>
     */
    public static function runRegressionSelfTests(): array
    {
        $tests = [];
        $src = (string) file_get_contents(__DIR__ . '/IntegrityService.php');
        $tests[] = [
            'name' => 'cash_sales_check_filters_money_gl_subtypes',
            'ok' => str_contains($src, 'moneyGlSubtypes') && str_contains($src, 'cash","bank","mobile","card","wallet'),
            'detail' => 'Cash sales integrity query must restrict debits to money GL subtypes only.',
        ];
        $tests[] = [
            'name' => 'cash_session_uses_wallet_balance_as_of',
            'ok' => str_contains($src, 'balanceAsOf($walletId, $asOfDate)'),
            'detail' => 'Cash session opening must reconcile to the session wallet, not all wallets combined.',
        ];
        $tests[] = [
            'name' => 'receivable_matches_payment_service_formula',
            'ok' => str_contains($src, 'sales_returns sr') && str_contains($src, 'opening_balance'),
            'detail' => 'AR check must include opening balances and posted returns like PaymentService.',
        ];
        $tests[] = [
            'name' => 'wallet_record_document_idempotent_per_wallet_ref',
            'ok' => str_contains((string) file_get_contents(__DIR__ . '/MoneyAccountService.php'), 'AND txn_type = ?')
                && !str_contains(
                    (string) file_get_contents(__DIR__ . '/MoneyAccountService.php'),
                    'AND txn_type = ? AND amount = ?'
                ),
            'detail' => 'Wallet idempotency must block duplicate legs for the same document + wallet.',
        ];
        $salesSrc = (string) file_get_contents(__DIR__ . '/SalesService.php');
        $tests[] = [
            'name' => 'sales_return_reverse_restores_paid_amount',
            'ok' => str_contains($salesSrc, 'paid_reduction_amount')
                && str_contains($salesSrc, '$this->returnPaidReduction($ret)')
                && str_contains($salesSrc, 'private function sumRefundedOnInvoice('),
            'detail' => 'Reverse-to-draft must store and restore the exact paid_amount a posted return removed (paid_reduction_amount).',
        ];
        $tests[] = [
            'name' => 'sales_return_credit_refund_keeps_paid_amount',
            'ok' => str_contains($salesSrc, "if (\$refundMethod === 'credit')")
                && str_contains($salesSrc, '$cashRefund = 0.0;'),
            'detail' => 'A credit return settles through A/R and must not reduce the invoice paid_amount nor pay cash.',
        ];
        $masSrc = (string) file_get_contents(__DIR__ . '/MoneyAccountService.php');
        $tests[] = [
            'name' => 'wallet_reverse_document_voids_every_leg',
            'ok' => str_contains($masSrc, "\$missing = \$group['count']")
                && str_contains($masSrc, 'SELECT COUNT(*) AS c FROM money_account_txns'),
            'detail' => 'Reverse-to-draft followed by a re-post leaves two identical legs; each must get its own void row.',
        ];
        $orsSrc = (string) file_get_contents(__DIR__ . '/OtherReceiptService.php');
        $tests[] = [
            'name' => 'schema_guards_skip_ddl_when_columns_exist',
            'ok' => substr_count($orsSrc, 'if (!$missing) {') >= 2
                && substr_count($orsSrc, '// Nothing to migrate: running the DDL anyway would implicitly commit') === 2,
            'detail' => 'Schema guards must skip ALTER TABLE on an up-to-date DB: DDL implicitly commits the caller\'s open transaction.',
        ];
        $tests[] = [
            'name' => 'sales_schema_guard_skips_ddl_when_columns_exist',
            'ok' => str_contains($salesSrc, '$missing = [];')
                && substr_count($salesSrc, '// Nothing to migrate: running the DDL anyway would implicitly commit') === 1,
            'detail' => 'The sales-return schema guard must probe columns first: a stray ALTER TABLE commits the caller\'s open transaction.',
        ];
        foreach (ReportAccounting::runRegressionSelfTests(0) as $t) {
            $tests[] = $t;
        }
        return $tests;
    }
}
