<?php

class AccountingController
{
    public function journals(Request $req): void
    {
        $repo = new CrudRepository('journal_entries', [], ['entry_no', 'memo']);
        $data = $repo->list($req->query);
        $data['rows'] = ReportAccounting::decorateJournalRows($data['rows'] ?? []);
        Response::success($data);
    }

    public function showJournal(Request $req, array $params): void
    {
        $je = DB::fetch('SELECT * FROM journal_entries WHERE id = ? AND company_id = ?', [(int) $params['id'], Context::companyId()]);
        if (!$je) {
            throw new AppException('Journal not found', 404);
        }
        $je['lines'] = DB::fetchAll(
            'SELECT jl.*, a.code, a.name, a.account_type
             FROM journal_lines jl JOIN accounts a ON a.id = jl.account_id
             WHERE journal_entry_id = ?
             ORDER BY jl.id',
            [$je['id']]
        );
        $je['source'] = trim(($je['reference_type'] ?? '') . ' ' . ($je['reference_no'] ?? ''));
        $decorated = ReportAccounting::decorateJournalRows([$je]);
        Response::success($decorated[0] ?? $je);
    }

    public function createJournal(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.post');
        $svc = new AccountingService();
        $id = $svc->postJournal([
            'company_id' => Context::companyId(),
            'branch_id' => $req->input('branch_id') ?: Context::branchId(),
            'entry_date' => $req->input('entry_date') ?: date('Y-m-d'),
            'memo' => $req->input('memo'),
            'reference_type' => 'manual',
        ], $req->body['lines'] ?? []);
        $this->showJournal($req, ['id' => $id]);
    }

    public function reverseJournal(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('accounting.post');
        $id = (new AccountingService())->reverseJournal((int) $params['id'], (string) $req->input('reason', 'Reversal'));
        Response::success(['reversal_id' => $id], 'Reversed');
    }

    public function payments(Request $req): void
    {
        $data = (new PaymentService())->listUnifiedRegister($req->query);
        $data['rows'] = $this->decoratePayments($data['rows'] ?? []);
        Response::success($data);
    }

    public function outstandingInvoices(Request $req): void
    {
        $party = (string) $req->input('party_type');
        if (!in_array($party, ['customer', 'supplier'], true)) {
            throw new AppException('Payment type is required', 422);
        }
        $partyId = $party === 'customer' ? (int) $req->input('customer_id') : (int) $req->input('supplier_id');
        if ($partyId <= 0) {
            Response::success(['rows' => []]);
            return;
        }
        $bf = AuthorizationService::branchFilterSql('branch_id');
        if ($party === 'customer') {
            $rows = DB::fetchAll(
                'SELECT id, invoice_no, invoice_date, due_date, status, total_amount, paid_amount,
                        (total_amount - paid_amount) AS balance, customer_id
                 FROM sales_invoices
                 WHERE company_id = ? AND customer_id = ?
                   AND status IN ("posted","partial")
                   AND total_amount > paid_amount
                   AND ' . $bf['sql'] . '
                 ORDER BY invoice_date ASC, id ASC',
                array_merge([Context::companyId(), $partyId], $bf['params'])
            );
            foreach ($rows as &$r) {
                $r['kind'] = 'invoice';
            }
            unset($r);
            // Booked consultations that are still unpaid. Without these the form
            // says "No outstanding invoices" for a patient who owes the doctor's
            // fee, and the money collected for the booking floats as credit.
            try {
                $fees = (new AppointmentService())->openFees($partyId);
            } catch (Throwable $e) {
                $fees = [];
            }
            if ($fees) {
                $rows = array_merge($rows, $fees);
            }
        } else {
            $rows = DB::fetchAll(
                'SELECT pi.id, pi.invoice_no, pi.invoice_date, pi.due_date, pi.status, pi.total_amount, pi.paid_amount,
                        (pi.total_amount - pi.paid_amount - COALESCE((
                            SELECT SUM(pr.total_amount) FROM purchase_returns pr
                            WHERE pr.purchase_invoice_id = pi.id AND pr.status = "posted"
                        ), 0)) AS balance,
                        pi.supplier_id
                 FROM purchase_invoices pi
                 WHERE pi.company_id = ? AND pi.supplier_id = ?
                   AND pi.status IN ("posted","partial")
                   AND (pi.total_amount - pi.paid_amount - COALESCE((
                            SELECT SUM(pr.total_amount) FROM purchase_returns pr
                            WHERE pr.purchase_invoice_id = pi.id AND pr.status = "posted"
                        ), 0)) > 0.0001
                   AND ' . $bf['sql'] . '
                 ORDER BY pi.invoice_date ASC, pi.id ASC',
                array_merge([Context::companyId(), $partyId], $bf['params'])
            );
        }
        Response::success(['rows' => $rows]);
    }

    /**
     * "Paid for" for the receipt form, guessed from the invoice being settled.
     * The form auto-fills this so the cashier never types a purpose by hand; the
     * value is only a suggestion and can be changed before saving.
     */
    public function paymentPurposeSuggestion(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.view');
        $invoiceId = (int) $req->input('invoice_id');
        $purpose = $invoiceId > 0 ? PaymentService::purposeFromInvoice($invoiceId) : null;
        Response::success([
            'invoice_id' => $invoiceId,
            'purpose' => $purpose,
            'label' => $purpose ? PaymentService::purposeLabel($purpose) : '',
        ]);
    }

    /** Payment methods for receipts (no Settings permission required). */
    public function paymentMethods(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.view');
        PaymentService::ensureDefaultPaymentMethods(Context::companyId());
        $rows = DB::fetchAll(
            'SELECT id, name, code, method_type, is_active
             FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY name ASC',
            [Context::companyId()]
        );
        Response::success(['rows' => $rows, 'total' => count($rows)]);
    }

    public function showPayment(Request $req, array $params): void
    {
        $p = DB::fetch(
            'SELECT p.*,
                    (SELECT u.full_name FROM users u WHERE u.id = COALESCE(p.posted_by, p.created_by)) AS user_name,
                    (SELECT u.username FROM users u WHERE u.id = COALESCE(p.posted_by, p.created_by)) AS user_username,
                    (SELECT c.phone FROM customers c WHERE c.id = p.customer_id) AS party_phone,
                    (SELECT c.address FROM customers c WHERE c.id = p.customer_id) AS party_address,
                    0 AS discount_amount
             FROM payments p
             WHERE p.id = ? AND p.company_id = ?',
            [(int) $params['id'], Context::companyId()]
        );
        if (!$p) {
            throw new AppException('Payment not found', 404);
        }
        $p['allocations'] = DB::fetchAll(
            'SELECT pa.*,
                    COALESCE(pa.sales_invoice_id, pa.purchase_invoice_id) AS invoice_id,
                    COALESCE(si.invoice_no, pi.invoice_no) AS invoice_no,
                    COALESCE(si.total_amount, pi.total_amount) AS invoice_total,
                    COALESCE(si.paid_amount, pi.paid_amount) AS invoice_paid
             FROM payment_allocations pa
             LEFT JOIN sales_invoices si ON si.id = pa.sales_invoice_id
             LEFT JOIN purchase_invoices pi ON pi.id = pa.purchase_invoice_id
             WHERE pa.payment_id = ?',
            [$p['id']]
        );
        $p = $this->decoratePayments([$p])[0];
        Response::success($p);
    }

    public function storePayment(Request $req): void
    {
        AuthorizationService::requirePermission('payments.manage');
        $body = $req->body;
        $party = $body['party_type'] ?? '';
        if (!in_array($party, ['customer', 'supplier'], true)) {
            throw new AppException('Payment type is required', 422);
        }
        if ($party === 'customer' && empty($body['customer_id'])) {
            throw new AppException('Patient is required', 422);
        }
        if ($party === 'supplier' && empty($body['supplier_id'])) {
            throw new AppException('Supplier is required', 422);
        }
        if (empty($body['money_account_id'])) {
            throw new AppException('Money account is required', 422);
        }
        $row = (new PaymentService())->createAndPost($body);
        Response::success($row, 'Payment posted', 201);
    }

    public function voidPayment(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('payments.manage');
        $row = (new PaymentService())->voidPayment((int) $params['id']);
        Response::success($row, 'Payment voided');
    }

    public function allocatePayment(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('payments.manage');
        $body = $req->body;
        $allocations = $body['allocations'] ?? [];
        if (!$allocations && !empty($body['invoice_id'])) {
            $allocations = [[
                'invoice_id' => (int) $body['invoice_id'],
                'amount' => $body['amount'] ?? null,
            ]];
        }
        $row = (new PaymentService())->allocateToInvoices((int) $params['id'], $allocations);
        Response::success($row, 'Payment allocated');
    }

    public function otherReceipts(Request $req): void
    {
        $svc = new OtherReceiptService();
        Response::success($svc->list($req->query));
    }

    public function otherReceiptMeta(Request $req): void
    {
        $type = (string) $req->input('receipt_type', 'owner_capital');
        $supplierId = (int) $req->input('supplier_id', 0);
        $lender = trim((string) $req->input('lender_party_type', ''));
        Response::success((new OtherReceiptService())->meta(
            $type,
            $supplierId > 0 ? $supplierId : null,
            $lender !== '' ? $lender : null
        ));
    }

    public function showOtherReceipt(Request $req, array $params): void
    {
        Response::success((new OtherReceiptService())->get((int) $params['id']));
    }

    public function storeOtherReceipt(Request $req): void
    {
        $body = is_array($req->body) ? $req->body : [];
        $body['branch_id'] = $body['branch_id'] ?? Context::branchId();
        Response::success((new OtherReceiptService())->create($body), 'Draft saved', 201);
    }

    public function updateOtherReceipt(Request $req, array $params): void
    {
        Response::success((new OtherReceiptService())->update((int) $params['id'], is_array($req->body) ? $req->body : []), 'Updated');
    }

    public function otherReceiptAction(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $act = $params['action'] ?? '';
        $svc = new OtherReceiptService();
        $body = is_array($req->body) ? $req->body : [];
        $data = match ($act) {
            'post' => $svc->post($id),
            'void' => $svc->void($id),
            'repay-loan' => $svc->createLoanRepayment($id, $body),
            'delete' => null,
            default => throw new AppException('Unknown action', 404),
        };
        if ($act === 'delete') {
            $svc->deleteDraft($id);
            Response::success(['ok' => true], 'Removed');
            return;
        }
        Response::success($data, 'Updated');
    }

    public function expenses(Request $req): void
    {
        $repo = new CrudRepository('expenses', [], ['expense_no', 'description']);
        $data = $repo->list($req->query);
        $data['rows'] = $this->decorateExpenses($data['rows'] ?? []);
        Response::success($data);
    }

    public function showExpense(Request $req, array $params): void
    {
        $exp = DB::fetch('SELECT * FROM expenses WHERE id = ? AND company_id = ?', [(int) $params['id'], Context::companyId()]);
        if (!$exp) {
            throw new AppException('Expense not found', 404);
        }
        $exp = $this->decorateExpenses([$exp])[0];
        Response::success($exp);
    }

    public function storeExpense(Request $req): void
    {
        AuthorizationService::requirePermission('expenses.manage');
        MoneyAccountService::ensureSchema();
        $companyId = Context::companyId();
        AuthorizationService::assertBranch((int) $req->input('branch_id'));
        $no = DocumentNumber::next($companyId, 'EXP', 'EXP-');
        $id = DB::insert('expenses', [
            'company_id' => $companyId,
            'branch_id' => (int) $req->input('branch_id'),
            'expense_no' => $no,
            'expense_date' => $req->input('expense_date') ?: date('Y-m-d'),
            'account_id' => (int) $req->input('account_id'),
            'payment_method_id' => $req->input('payment_method_id') ?: null,
            'money_account_id' => $req->input('money_account_id') ?: null,
            'amount' => Money::round($req->input('amount')),
            'description' => $req->input('description'),
            'status' => 'draft',
            'created_by' => Context::userId(),
        ]);
        Response::success(DB::fetch('SELECT * FROM expenses WHERE id = ?', [$id]), 'Created', 201);
    }

    public function expenseAction(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $exp = DB::fetch('SELECT * FROM expenses WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$exp) {
            throw new AppException('Expense not found', 404);
        }
        if ($params['action'] === 'approve') {
            AuthorizationService::requirePermission('accounting.post');
            if (!in_array($exp['status'], ['draft', 'pending'], true)) {
                throw new AppException('Only draft expenses can be approved', 422);
            }
            DB::update('expenses', [
                'status' => 'approved',
                'approved_by' => Context::userId(),
                'approved_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
        } elseif ($params['action'] === 'post') {
            AuthorizationService::requirePermission('accounting.post');
            if (!in_array($exp['status'], ['approved', 'draft'], true)) {
                throw new AppException('Expense cannot be posted', 422);
            }
            if ($exp['status'] === 'draft') {
                DB::update('expenses', [
                    'status' => 'approved',
                    'approved_by' => Context::userId(),
                    'approved_at' => date('Y-m-d H:i:s'),
                ], 'id = ?', [$id]);
                $exp['status'] = 'approved';
            }
            $je = (new AccountingService())->postExpense($exp);
            DB::update('expenses', [
                'status' => 'posted',
                'journal_entry_id' => $je,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
            ], 'id = ?', [$id]);
            if (!empty($exp['money_account_id'])) {
                (new MoneyAccountService())->recordDocument((int) $exp['money_account_id'], [
                    'txn_date' => $exp['expense_date'],
                    'txn_type' => 'out',
                    'amount' => $exp['amount'],
                    'reference_type' => 'expense',
                    'reference_id' => $id,
                    'reference_no' => $exp['expense_no'],
                    'journal_entry_id' => $je,
                    'memo' => $exp['description'] ?: ('Expense ' . $exp['expense_no']),
                ]);
            }
        } elseif ($params['action'] === 'void') {
            AuthorizationService::requirePermission('accounting.post');
            if (!in_array($exp['status'], ['posted', 'paid'], true)) {
                throw new AppException('Only posted expenses can be voided', 422);
            }
            (new AccountingService())->reverseIfPosted($exp['journal_entry_id'] ? (int) $exp['journal_entry_id'] : null, 'Void expense ' . $exp['expense_no']);
            if (!empty($exp['money_account_id'])) {
                (new MoneyAccountService())->reverseDocument('expense', $id, 'Void ' . $exp['expense_no']);
            }
            DB::update('expenses', ['status' => 'void'], 'id = ?', [$id]);
        } else {
            throw new AppException('Unknown action', 404);
        }
        Response::success(DB::fetch('SELECT * FROM expenses WHERE id = ?', [$id]), 'Updated');
    }

    private function decoratePayments(array $rows): array
    {
        if (!$rows) {
            return $rows;
        }
        $cids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'customer_id')))));
        $sids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'supplier_id')))));
        $mids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'payment_method_id')))));
        $wids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'money_account_id')))));
        $customers = $cids ? DB::fetchAll('SELECT id, name FROM customers WHERE id IN (' . implode(',', $cids) . ')') : [];
        $suppliers = $sids ? DB::fetchAll('SELECT id, name FROM suppliers WHERE id IN (' . implode(',', $sids) . ')') : [];
        $methods = $mids ? DB::fetchAll('SELECT id, name FROM payment_methods WHERE id IN (' . implode(',', $mids) . ')') : [];
        $cmap = array_column($customers, 'name', 'id');
        $smap = array_column($suppliers, 'name', 'id');
        $mmap = array_column($methods, 'name', 'id');
        $wmap = [];
        if ($wids) {
            try {
                $wallets = DB::fetchAll('SELECT id, name FROM money_accounts WHERE id IN (' . implode(',', $wids) . ')');
                $wmap = array_column($wallets, 'name', 'id');
            } catch (Throwable $e) {
                $wmap = [];
            }
        }
        foreach ($rows as $i => $r) {
            $rows[$i]['party_name'] = ($r['party_type'] ?? '') === 'supplier'
                ? ($smap[$r['supplier_id'] ?? 0] ?? 'Supplier')
                : ($cmap[$r['customer_id'] ?? 0] ?? 'Customer');
            $rows[$i]['method_name'] = $mmap[$r['payment_method_id'] ?? 0] ?? '';
            $rows[$i]['money_account_name'] = $wmap[$r['money_account_id'] ?? 0] ?? '';
            $rows[$i]['purpose_label'] = PaymentService::purposeLabel($r['purpose'] ?? null);
            $kind = (string) ($r['row_kind'] ?? 'payment');
            if ($kind === 'cash_sale') {
                $rows[$i]['payment_type_label'] = 'Cash sale (counter)';
                $rows[$i]['direction'] = 'in';
                $rows[$i]['party_type'] = 'customer';
            } else {
                $rows[$i]['payment_type_label'] = ($r['party_type'] ?? '') === 'supplier'
                    ? 'Supplier payment'
                    : 'Customer payment';
            }
            // "Username" column: the account that received/paid the money.
            $rows[$i]['username'] = trim((string) ($r['user_username'] ?? ''))
                ?: (trim((string) ($r['user_name'] ?? '')) ?: 'System');
            $rows[$i]['user_full_name'] = trim((string) ($r['user_name'] ?? '')) ?: $rows[$i]['username'];
            $rows[$i]['discount_amount'] = (float) ($r['discount_amount'] ?? 0);
            $rows[$i]['description'] = $this->paymentDescription($rows[$i]);
        }
        return $rows;
    }

    /**
     * One human line that says what the money was for — printed in the register
     * and on the receipt: invoice cover, purpose, wallet and who took it.
     */
    private function paymentDescription(array $r): string
    {
        $kind = (string) ($r['row_kind'] ?? 'payment');
        $purpose = trim((string) ($r['purpose_label'] ?? ''));
        $refs = trim((string) ($r['invoice_nos'] ?? ''));
        if ($refs === '' && !empty($r['allocations']) && is_array($r['allocations'])) {
            $refs = implode(', ', array_values(array_filter(array_map(
                static fn($a) => trim((string) ($a['invoice_no'] ?? '')),
                $r['allocations']
            ))));
        }
        if ($kind === 'cash_sale') {
            $for = '#' . trim((string) ($r['payment_no'] ?? ''))
                . ((int) ($r['sales_invoice_id'] ?? 0) ? ' (Sale ID: ' . (int) $r['sales_invoice_id'] . ')' : '');
        } elseif ($refs !== '') {
            $for = '#' . str_replace(', ', ', #', $refs);
        } else {
            $for = $purpose !== '' ? $purpose : 'Account settlement';
        }
        $parts = ['Payment for: ' . $for];
        if ($purpose !== '') {
            $parts[] = 'Paid for: ' . $purpose;
        }
        $wallet = trim((string) ($r['money_account_name'] ?? '')) ?: trim((string) ($r['method_name'] ?? ''));
        $parts[] = 'Account: ' . ($wallet !== '' ? $wallet : '—');
        $who = trim((string) ($r['username'] ?? ''));
        $parts[] = ((string) ($r['direction'] ?? 'in')) === 'out' ? 'Paid by: ' . ($who ?: '—') : 'Received by: ' . ($who ?: '—');
        $note = trim((string) ($r['notes'] ?? ''));
        if ($note !== '' && $note !== $refs && $kind !== 'cash_sale') {
            $parts[] = 'Note: ' . $note;
        }
        return implode(' | ', $parts);
    }

    private function decorateExpenses(array $rows): array
    {
        if (!$rows) {
            return $rows;
        }
        $aids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'account_id')))));
        $mids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'money_account_id')))));
        $pmids = array_values(array_unique(array_filter(array_map('intval', array_column($rows, 'payment_method_id')))));
        $accounts = $aids ? DB::fetchAll('SELECT id, code, name FROM accounts WHERE id IN (' . implode(',', $aids) . ')') : [];
        $methods = $pmids ? DB::fetchAll('SELECT id, name FROM payment_methods WHERE id IN (' . implode(',', $pmids) . ')') : [];
        $amap = [];
        foreach ($accounts as $a) {
            $amap[(int) $a['id']] = $a;
        }
        $mmap = array_column($methods, 'name', 'id');
        $wmap = [];
        if ($mids) {
            try {
                $wallets = DB::fetchAll('SELECT id, name FROM money_accounts WHERE id IN (' . implode(',', $mids) . ')');
                $wmap = array_column($wallets, 'name', 'id');
            } catch (Throwable $e) {
                $wmap = [];
            }
        }
        foreach ($rows as $i => $r) {
            $acc = $amap[(int) ($r['account_id'] ?? 0)] ?? null;
            $rows[$i]['account_code'] = $acc['code'] ?? '';
            $rows[$i]['account_name'] = $acc['name'] ?? '';
            $rows[$i]['method_name'] = $mmap[$r['payment_method_id'] ?? 0] ?? '';
            $rows[$i]['money_account_name'] = $wmap[$r['money_account_id'] ?? 0] ?? '';
        }
        return $rows;
    }

    /**
     * Read-only reconciliation of the whole accounting chain: wallet ledgers vs
     * GL, customer AR, supplier AP (including received-not-billed), cash sales,
     * duplicates, inventory and daily cash closings.
     */
    public function integrity(Request $req): void
    {
        Response::success((new IntegrityService())->scan());
    }

    /** Restore missing wallet entries for counter sales (explicit, idempotent). */
    public function repairCashSales(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.post');
        $ids = $req->input('invoice_ids', []);
        if (!is_array($ids)) {
            $ids = array_filter(array_map('intval', explode(',', (string) $ids)));
        }
        $result = (new IntegrityService())->repairCashSales($ids);
        Response::success($result, $result['posted'] . ' wallet entry(ies) recorded');
    }

    /** Bill goods that were received without a supplier bill (explicit, idempotent). */
    public function billReceived(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.post');
        $supplierId = (int) $req->input('supplier_id', 0);
        $poIds = $req->input('po_ids', []);
        if (!is_array($poIds)) {
            $poIds = array_filter(array_map('intval', explode(',', (string) $poIds)));
        } else {
            $poIds = array_values(array_filter(array_map('intval', $poIds)));
        }
        $result = (new IntegrityService())->billReceivedNotInvoiced(
            $supplierId > 0 ? $supplierId : null,
            $poIds !== [] ? $poIds : null
        );
        $msg = count($result['billed']) . ' supplier bill(s) raised';
        $skipped = $result['skipped'] ?? [];
        if ($skipped !== []) {
            $msg .= '; ' . count($skipped) . ' order(s) skipped (review required)';
        }
        Response::success($result, $msg);
    }

    /** Preview PO ↔ GRN ↔ PI billing status before raising supplier bills. */
    public function receivingBilling(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.view');
        $supplierId = (int) $req->input('supplier_id', 0);
        $poId = (int) $req->input('po_id', 0);
        $rows = (new PurchaseService())->receivingBillingReconciliation(
            $supplierId > 0 ? $supplierId : null,
            $poId > 0 ? $poId : null
        );
        Response::success(['rows' => $rows, 'total' => count($rows)]);
    }

    /** Preview or reverse duplicate posted journals for the same source document. */
    public function repairDuplicateJournals(Request $req): void
    {
        AuthorizationService::requirePermission('accounting.post');
        $apply = filter_var($req->input('apply', false), FILTER_VALIDATE_BOOLEAN);
        $paymentNo = trim((string) $req->input('payment_no', ''));
        $only = null;
        if ($paymentNo !== '') {
            $pay = DB::fetch(
                'SELECT id FROM payments WHERE company_id = ? AND payment_no = ?',
                [Context::companyId(), $paymentNo]
            );
            if (!$pay) {
                throw new AppException('Payment not found: ' . $paymentNo, 404);
            }
            $only = [['reference_type' => 'payment', 'reference_id' => (int) $pay['id']]];
        }
        $result = (new IntegrityService())->repairDuplicateJournalPostings(!$apply, $only);
        $msg = $apply
            ? count($result['reversed']) . ' duplicate journal(s) reversed'
            : count($result['reversed']) . ' duplicate journal(s) would be reversed (dry run)';
        Response::success($result, $msg);
    }

    /** Replay inventory movements to fix stock_balances.avg_cost (WAC) layers. */
    public function repairStockWac(Request $req): void
    {
        AuthorizationService::requirePermission('reconciliation.repair');
        $apply = filter_var($req->input('apply', false), FILTER_VALIDATE_BOOLEAN);
        $result = (new IntegrityService())->repairStockWac(!$apply);
        $msg = $apply
            ? $result['balances_updated'] . ' stock layer(s) updated'
            : $result['balances_updated'] . ' stock layer(s) would be updated (dry run; send apply=1)';
        Response::success($result, $msg);
    }

    /** Push weighted WAC into products.cost_price for all items with stock (catalog catch-up). */
    public function syncCatalogFromWac(Request $req): void
    {
        AuthorizationService::requirePermission('reconciliation.repair');
        $result = (new IntegrityService())->syncCatalogCostsFromWac();
        Response::success(
            $result,
            $result['products_updated'] . ' product catalog cost(s) updated from avg stock (WAC)'
        );
    }

    /** AR summary cards, customer priority list, aging and oldest outstanding. */
    public function receivables(Request $req): void
    {
        Response::success((new ArApService())->receivables($req->query));
    }

    /** AP summary cards, supplier priority list, aging and received-not-billed. */
    public function payables(Request $req): void
    {
        Response::success((new ArApService())->payables($req->query));
    }
}
