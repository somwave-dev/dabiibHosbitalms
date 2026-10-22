<?php

class PaymentService
{
    private AccountingService $accounting;

    public function __construct()
    {
        $this->accounting = new AccountingService();
    }

    /**
     * What the money is for. Every payment must say what it settles so the
     * register reads "medicine", "consultation", "refund" … instead of a
     * nameless amount.
     */
    public const PURPOSES = [
        'medicine' => 'Medicine',
        'consultation' => 'Consultation',
        'appointment' => 'Appointment',
        'laboratory' => 'Laboratory',
        'procedure' => 'Procedure',
        'refund' => 'Refund',
        'other' => 'Other',
    ];

    private static bool $purposeColumnDone = false;
    private static ?bool $purposeColumn = null;

    /** payments.purpose — added in place so existing databases keep working. */
    public static function ensurePurposeColumn(): void
    {
        if (self::$purposeColumnDone) {
            return;
        }
        self::$purposeColumnDone = true;
        try {
            if (!DB::fetch("SHOW COLUMNS FROM `payments` LIKE 'purpose'")) {
                DB::execute('ALTER TABLE `payments` ADD COLUMN `purpose` VARCHAR(40) NULL AFTER `notes`');
            }
        } catch (Throwable $e) {
            Logger::error('Column add failed', ['table' => 'payments', 'column' => 'purpose', 'error' => $e->getMessage()]);
        }
    }

    /** True when the column is really there (hosts may refuse the ALTER). */
    public static function purposeColumnReady(): bool
    {
        if (self::$purposeColumn !== null) {
            return self::$purposeColumn;
        }
        self::ensurePurposeColumn();
        try {
            self::$purposeColumn = (bool) DB::fetch("SHOW COLUMNS FROM `payments` LIKE 'purpose'");
        } catch (Throwable $e) {
            self::$purposeColumn = false;
        }
        return self::$purposeColumn;
    }

    public static function normalizePurpose($value): ?string
    {
        $code = strtolower(trim((string) $value));
        return $code !== '' && isset(self::PURPOSES[$code]) ? $code : null;
    }

    public static function purposeLabel(?string $code): string
    {
        $code = strtolower(trim((string) $code));
        return self::PURPOSES[$code] ?? '';
    }

    /** Auto-pick a purpose from an invoice's lines (medicine vs. service work). */
    public static function purposeFromInvoice(int $invoiceId, int $companyId = 0): ?string
    {
        if ($invoiceId <= 0) {
            return null;
        }
        // An invoice raised by a clinic flow knows exactly what it settled, so the
        // link is checked before the product lines: pharmacy dispensing and a
        // prescription's draft invoice are medicine, a visit invoice is the
        // doctor's consultation. Missing tables/columns (older installs) just fall
        // through to the line scan below.
        $links = [
            'medicine' => [
                'SELECT id FROM pharmacy_dispensings WHERE sales_invoice_id = ? LIMIT 1',
                'SELECT id FROM prescriptions WHERE draft_sales_invoice_id = ? LIMIT 1',
            ],
            'consultation' => [
                'SELECT id FROM visits WHERE sales_invoice_id = ? LIMIT 1',
            ],
        ];
        foreach ($links as $purpose => $queries) {
            foreach ($queries as $sql) {
                try {
                    if (DB::fetch($sql, [$invoiceId])) {
                        return $purpose;
                    }
                } catch (Throwable $e) {
                    // This install has no such table/column — keep looking.
                }
            }
        }
        try {
            $rows = DB::fetchAll(
                'SELECT LOWER(COALESCE(pr.product_type, "")) AS product_type, pr.sku
                 FROM sales_invoice_items sii
                 LEFT JOIN products pr ON pr.id = sii.product_id
                 WHERE sii.sales_invoice_id = ?
                 LIMIT 50',
                [$invoiceId]
            );
        } catch (Throwable $e) {
            return null;
        }
        foreach ($rows as $r) {
            if (($r['sku'] ?? '') === 'SVC-CONSULT') {
                return 'consultation';
            }
        }
        foreach ($rows as $r) {
            if (($r['product_type'] ?? '') === 'service' || ($r['product_type'] ?? '') === 'bundle') {
                return 'other';
            }
        }
        return $rows ? 'medicine' : null;
    }

    /** Standard POS/payment methods (matches seed.php). Safe to call repeatedly. */
    public static function ensureDefaultPaymentMethods(?int $companyId = null): void
    {
        static $done = [];
        $cid = $companyId ?? Context::companyId();
        if ($cid <= 0 || !empty($done[$cid])) {
            return;
        }
        $done[$cid] = true;
        $defs = [
            ['Cash', 'CASH', 'cash'],
            ['Bank Transfer', 'BANK', 'bank'],
            ['Card', 'CARD', 'card'],
            ['Mobile Money', 'MOB', 'mobile'],
            ['On Account', 'CR', 'credit'],
        ];
        foreach ($defs as $d) {
            $exists = DB::fetch(
                'SELECT id FROM payment_methods WHERE company_id = ? AND code = ? LIMIT 1',
                [$cid, $d[1]]
            );
            if ($exists) {
                continue;
            }
            DB::insert('payment_methods', [
                'company_id' => $cid,
                'name' => $d[0],
                'code' => $d[1],
                'method_type' => $d[2],
                'is_active' => 1,
            ]);
        }
    }

    public function createAndPost(array $data): array
    {
        DocReference::ensureSchema();
        self::ensurePurposeColumn();
        $docRef = DocReference::assertValue(
            'payments',
            DocReference::fromPayload($data),
            null,
            'Reference',
            DocReference::isInternal($data)
        );
        // DDL guards commit implicitly, so they run before the transaction: the
        // wallet tables and the journal's idempotency column must exist already
        // when the receipt starts writing. A receipt that names a booking also
        // raises that booking's invoice, which touches the clinic tables.
        MoneyAccountService::ensureSchema();
        JournalPostingGuard::ensureSchema();
        $namesAppointment = !empty($data['appointment_id']);
        if (!$namesAppointment && is_array($data['allocations'] ?? null)) {
            foreach ($data['allocations'] as $alloc) {
                if (is_array($alloc) && !empty($alloc['appointment_id'])) {
                    $namesAppointment = true;
                    break;
                }
            }
        }
        if ($namesAppointment) {
            ClinicService::ensureSchema();
            SalesService::touchReturnSchema();
        }
        return DB::transaction(function () use ($data, $docRef) {
            $money = new MoneyAccountService();
            $data = $money->resolveForPayment($data);
            $companyId = Context::companyId();
            AuthorizationService::assertBranch((int) $data['branch_id']);
            $party = $data['party_type'] ?? '';
            if (!in_array($party, ['customer', 'supplier'], true)) {
                throw new AppException('Payment type is required', 422);
            }
            if ($party === 'customer') {
                $data['customer_id'] = (int) ($data['customer_id'] ?? 0) ?: null;
                $data['supplier_id'] = null;
                if (!$data['customer_id']) {
                    throw new AppException('Customer is required', 422);
                }
            } else {
                $data['supplier_id'] = (int) ($data['supplier_id'] ?? 0) ?: null;
                $data['customer_id'] = null;
                if (!$data['supplier_id']) {
                    throw new AppException('Supplier is required', 422);
                }
            }
            if (empty($data['payment_method_id'])) {
                self::ensureDefaultPaymentMethods($companyId);
                $prefer = 'cash';
                if (!empty($data['money_account_id'])) {
                    $ma = DB::fetch('SELECT account_type FROM money_accounts WHERE id = ? AND company_id = ?', [
                        (int) $data['money_account_id'],
                        $companyId,
                    ]);
                    $t = strtolower((string) ($ma['account_type'] ?? ''));
                    if ($t === 'bank') {
                        $prefer = 'bank';
                    } elseif ($t === 'mobile' || $t === 'wallet') {
                        $prefer = 'mobile';
                    }
                } elseif (!empty($data['account_id'])) {
                    $gl = DB::fetch('SELECT account_subtype FROM accounts WHERE id = ? AND company_id = ?', [
                        (int) $data['account_id'],
                        $companyId,
                    ]);
                    $prefer = ($gl['account_subtype'] ?? '') === 'bank' ? 'bank' : 'cash';
                }
                $method = DB::fetch(
                    'SELECT id FROM payment_methods
                     WHERE company_id = ? AND is_active = 1 AND method_type = ?
                     ORDER BY id ASC LIMIT 1',
                    [$companyId, $prefer]
                );
                if (!$method) {
                    $method = DB::fetch(
                        'SELECT id FROM payment_methods WHERE company_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1',
                        [$companyId]
                    );
                }
                if (!$method) {
                    throw new AppException('No payment method configured. Add payment methods under Settings.', 422);
                }
                $data['payment_method_id'] = (int) $method['id'];
            }
            $amount = Money::money(str_replace([',', ' '], '', (string) ($data['amount'] ?? '0')));
            $allocations = $data['allocations'] ?? [];
            $invoiceId = (int) ($data['invoice_id'] ?? 0);
            if (!$allocations && $invoiceId) {
                $allocations = [['invoice_id' => $invoiceId, 'amount' => $amount]];
            }
            // A booked consultation is payable before Sales has an invoice for
            // it. The receipt names the appointment; its invoice is raised here,
            // inside the same transaction, so the money lands on a document
            // instead of floating as unallocated customer credit.
            $appointmentId = (int) ($data['appointment_id'] ?? 0);
            if (!$allocations && $appointmentId > 0 && $party === 'customer') {
                $apptInvoice = (new AppointmentService())->invoiceFor($appointmentId);
                $allocations = [['invoice_id' => (int) $apptInvoice['id'], 'amount' => $amount]];
            }
            if ($allocations && $party === 'customer') {
                $appointments = null;
                foreach ($allocations as $i => $a) {
                    $apptId = (int) ($a['appointment_id'] ?? 0);
                    if ($apptId <= 0 || (int) ($a['invoice_id'] ?? 0) > 0) {
                        continue;
                    }
                    $appointments ??= new AppointmentService();
                    $apptInvoice = $appointments->invoiceFor($apptId);
                    $allocations[$i]['invoice_id'] = (int) $apptInvoice['id'];
                    unset($allocations[$i]['appointment_id']);
                }
            }
            if ($amount <= 0 && count($allocations) === 1) {
                $aid = (int) ($allocations[0]['invoice_id'] ?? 0);
                if ($aid) {
                    $table = $party === 'supplier' ? 'purchase_invoices' : 'sales_invoices';
                    $dueInv = DB::fetch(
                        'SELECT total_amount, paid_amount FROM `' . $table . '` WHERE id = ? AND company_id = ?',
                        [$aid, $companyId]
                    );
                    if ($dueInv) {
                        $due = Money::money((float) $dueInv['total_amount'] - (float) $dueInv['paid_amount']);
                        if ($due > 0) {
                            $amount = $due;
                            $allocations[0]['amount'] = $due;
                        }
                    }
                }
            }
            if ($amount <= 0) {
                throw new AppException('Payment amount must be greater than zero', 422);
            }
            $historical = !empty($data['historical']);
            if ($party === 'supplier' && empty($data['money_account_id']) && !$historical) {
                throw new AppException('Select a money account (cash, bank or mobile wallet) for this supplier payment.', 422);
            }
            if (!$historical && !empty($data['money_account_id']) && $party !== 'customer') {
                $bal = $money->balance((int) $data['money_account_id']);
                if (Money::cmp($bal, $amount) < 0) {
                    throw new AppException('Insufficient balance on the selected money account', 422);
                }
            }
            $allocTotal = 0.0;
            foreach ($allocations as $i => $a) {
                $allocations[$i]['amount'] = Money::money($a['amount'] ?? 0);
                $allocTotal += $allocations[$i]['amount'];
            }
            if ($allocTotal - $amount > 0.0001) {
                throw new AppException('Allocations exceed payment amount', 422);
            }
            $no = DocumentNumber::next($companyId, 'PAY', 'PAY-');
            $purpose = self::normalizePurpose($data['purpose'] ?? null);
            if ($purpose === null) {
                $firstInvoice = (int) ($data['invoice_id'] ?? 0);
                if ($firstInvoice <= 0 && !empty($allocations[0]['invoice_id'])) {
                    $firstInvoice = (int) $allocations[0]['invoice_id'];
                }
                if ($firstInvoice > 0) {
                    $purpose = self::purposeFromInvoice($firstInvoice);
                }
            }
            $paymentRow = [
                'company_id' => $companyId,
                'branch_id' => (int) $data['branch_id'],
                'payment_no' => $no,
                'payment_date' => $data['payment_date'] ?? date('Y-m-d'),
                'party_type' => $data['party_type'],
                'customer_id' => $data['customer_id'] ?? null,
                'supplier_id' => $data['supplier_id'] ?? null,
                'payment_method_id' => (int) $data['payment_method_id'],
                'money_account_id' => !empty($data['money_account_id']) ? (int) $data['money_account_id'] : null,
                'amount' => Money::round($amount),
                'allocated_amount' => Money::round($allocTotal),
                'direction' => $data['party_type'] === 'customer' ? 'in' : 'out',
                'status' => 'posted',
                'notes' => $data['notes'] ?? null,
                'doc_reference' => $docRef,
                'posted_by' => Context::userId(),
                'posted_at' => date('Y-m-d H:i:s'),
                'created_by' => Context::userId(),
            ];
            if (self::purposeColumnReady()) {
                $paymentRow['purpose'] = $purpose;
            }
            $id = DB::insert('payments', $paymentRow);
            foreach ($allocations as $a) {
                if (empty($a['invoice_id']) || Money::money($a['amount'] ?? 0) <= 0) {
                    continue;
                }
                if ($party === 'customer') {
                    $inv = DB::fetch('SELECT * FROM sales_invoices WHERE id = ? AND company_id = ? FOR UPDATE', [(int) $a['invoice_id'], $companyId]);
                    if (!$inv) {
                        throw new AppException('Sales invoice not found', 404);
                    }
                    if ((int) $inv['customer_id'] !== (int) $data['customer_id']) {
                        throw new AppException('Invoice does not belong to the selected customer', 422);
                    }
                    if (!in_array($inv['status'], ['posted', 'partial'], true)) {
                        throw new AppException('Invoice is not open for payment', 422);
                    }
                    $newPaid = (float) $inv['paid_amount'] + (float) $a['amount'];
                    if ($newPaid - (float) $inv['total_amount'] > 0.0001) {
                        throw new AppException('Amount exceeds invoice balance', 422);
                    }
                    $status = Money::cmp($newPaid, $inv['total_amount']) >= 0 ? 'paid' : 'partial';
                    DB::update('sales_invoices', ['paid_amount' => Money::round($newPaid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                    DB::insert('payment_allocations', [
                        'payment_id' => $id,
                        'invoice_type' => 'sales',
                        'sales_invoice_id' => (int) $inv['id'],
                        'purchase_invoice_id' => null,
                        'amount' => Money::round($a['amount']),
                    ]);
                } else {
                    $inv = DB::fetch('SELECT * FROM purchase_invoices WHERE id = ? AND company_id = ? FOR UPDATE', [(int) $a['invoice_id'], $companyId]);
                    if (!$inv) {
                        throw new AppException('Purchase invoice not found', 404);
                    }
                    if ((int) $inv['supplier_id'] !== (int) $data['supplier_id']) {
                        throw new AppException('Invoice does not belong to the selected supplier', 422);
                    }
                    if (!in_array($inv['status'], ['posted', 'partial'], true)) {
                        throw new AppException('Invoice is not open for payment', 422);
                    }
                    $newPaid = (float) $inv['paid_amount'] + (float) $a['amount'];
                    if ($newPaid - (float) $inv['total_amount'] > 0.0001) {
                        throw new AppException('Amount exceeds invoice balance', 422);
                    }
                    $status = Money::cmp($newPaid, $inv['total_amount']) >= 0 ? 'paid' : 'partial';
                    DB::update('purchase_invoices', ['paid_amount' => Money::round($newPaid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                    DB::insert('payment_allocations', [
                        'payment_id' => $id,
                        'invoice_type' => 'purchase',
                        'sales_invoice_id' => null,
                        'purchase_invoice_id' => (int) $inv['id'],
                        'amount' => Money::round($a['amount']),
                    ]);
                }
            }
            $method = DB::fetch('SELECT * FROM payment_methods WHERE id = ?', [(int) $data['payment_method_id']]);
            $subtype = 'cash';
            if ($method && in_array($method['method_type'], ['bank', 'card', 'mobile'], true)) {
                $subtype = 'bank';
            }
            $payment = DB::fetch('SELECT * FROM payments WHERE id = ? FOR UPDATE', [$id]);
            $payment['method_subtype'] = $subtype;
            if (!empty($data['account_id'])) {
                $payment['account_id'] = (int) $data['account_id'];
            }
            $jeId = (int) ($payment['journal_entry_id'] ?? 0);
            if ($jeId <= 0) {
                $jeId = $historical
                    ? $this->accounting->postHistoricalPayment($payment)
                    : $this->accounting->postPayment($payment);
                DB::update('payments', ['journal_entry_id' => $jeId], 'id = ?', [$id]);
            }
            $walletId = (int) ($data['money_account_id'] ?? 0);
            if ($historical) {
                $walletId = 0;
            } elseif ($walletId <= 0 && $party === 'customer') {
                $cashGlId = !empty($data['account_id'])
                    ? (int) $data['account_id']
                    : (int) ($this->accounting->accountBySubtype($companyId, $subtype)['id'] ?? 0);
                $resolved = $money->resolveCashAccount(0, (int) $data['branch_id'], $cashGlId);
                if ($resolved) {
                    $walletId = (int) $resolved['id'];
                }
            }
            $methodType = strtolower((string) ($method['method_type'] ?? ''));
            $needsWallet = !in_array($methodType, ['credit'], true);
            if ($needsWallet && $walletId <= 0 && !$historical) {
                throw new AppException(
                    'Every payment must post to a money account. Select a wallet or add Cash / Mobile money under Money accounts.',
                    422
                );
            }
            if ($walletId > 0) {
                $dir = ($data['party_type'] === 'customer') ? 'in' : 'out';
                $money->recordDocument($walletId, [
                    'txn_date' => $payment['payment_date'],
                    'txn_type' => $dir,
                    'amount' => $amount,
                    'reference_type' => 'payment',
                    'reference_id' => $id,
                    'reference_no' => $no,
                    'journal_entry_id' => $jeId,
                    'memo' => ($dir === 'in' ? 'Received' : 'Paid') . ' · ' . $no,
                ]);
                if ((int) ($payment['money_account_id'] ?? 0) !== $walletId) {
                    DB::update('payments', ['money_account_id' => $walletId], 'id = ?', [$id]);
                    $payment['money_account_id'] = $walletId;
                }
            }

            if ($data['party_type'] === 'customer' && !empty($data['customer_id'])) {
                $this->refreshCustomerBalance((int) $data['customer_id']);
            }
            if ($data['party_type'] === 'supplier' && !empty($data['supplier_id'])) {
                $this->refreshSupplierBalance((int) $data['supplier_id']);
            }
            AuditService::log('PAYMENT', 'payment', $id, null, $payment);
            return DB::fetch('SELECT * FROM payments WHERE id = ?', [$id]);
        });
    }

    /** Apply unallocated portion of a posted payment to open invoices (no new journal). */
    public function allocateToInvoices(int $id, array $allocations): array
    {
        return DB::transaction(function () use ($id, $allocations) {
            $companyId = Context::companyId();
            $pay = DB::fetch('SELECT * FROM payments WHERE id = ? AND company_id = ? FOR UPDATE', [$id, $companyId]);
            if (!$pay) {
                throw new AppException('Payment not found', 404);
            }
            if (($pay['status'] ?? '') !== 'posted') {
                throw new AppException('Only posted payments can be allocated', 422);
            }
            $party = $pay['party_type'] ?? '';
            if (!in_array($party, ['customer', 'supplier'], true)) {
                throw new AppException('Invalid payment type', 422);
            }
            $remaining = Money::money((float) $pay['amount'] - (float) ($pay['allocated_amount'] ?? 0));
            if ($remaining <= 0.0001) {
                throw new AppException('This payment is fully allocated', 422);
            }
            $allocTotal = 0.0;
            foreach ($allocations as $i => $a) {
                $allocations[$i]['amount'] = Money::money($a['amount'] ?? 0);
                $allocations[$i]['invoice_id'] = (int) ($a['invoice_id'] ?? 0);
                if ($allocations[$i]['invoice_id'] <= 0 || $allocations[$i]['amount'] <= 0) {
                    continue;
                }
                $allocTotal += $allocations[$i]['amount'];
            }
            if ($allocTotal <= 0) {
                throw new AppException('Enter an amount to allocate', 422);
            }
            if ($allocTotal - $remaining > 0.0001) {
                throw new AppException('Allocation exceeds unallocated balance of ' . Money::round($remaining), 422);
            }
            foreach ($allocations as $a) {
                if (empty($a['invoice_id']) || ($a['amount'] ?? 0) <= 0) {
                    continue;
                }
                if ($party === 'customer') {
                    $inv = DB::fetch('SELECT * FROM sales_invoices WHERE id = ? AND company_id = ? FOR UPDATE', [(int) $a['invoice_id'], $companyId]);
                    if (!$inv) {
                        throw new AppException('Sales invoice not found', 404);
                    }
                    if ((int) $inv['customer_id'] !== (int) $pay['customer_id']) {
                        throw new AppException('Invoice does not belong to this customer', 422);
                    }
                    if (!in_array($inv['status'], ['posted', 'partial'], true)) {
                        throw new AppException('Invoice is not open for payment', 422);
                    }
                    $newPaid = (float) $inv['paid_amount'] + (float) $a['amount'];
                    if ($newPaid - (float) $inv['total_amount'] > 0.0001) {
                        throw new AppException('Amount exceeds invoice balance', 422);
                    }
                    $status = Money::cmp($newPaid, $inv['total_amount']) >= 0 ? 'paid' : 'partial';
                    DB::update('sales_invoices', ['paid_amount' => Money::round($newPaid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                    DB::insert('payment_allocations', [
                        'payment_id' => $id,
                        'invoice_type' => 'sales',
                        'sales_invoice_id' => (int) $inv['id'],
                        'purchase_invoice_id' => null,
                        'amount' => Money::round($a['amount']),
                    ]);
                } else {
                    $inv = DB::fetch('SELECT * FROM purchase_invoices WHERE id = ? AND company_id = ? FOR UPDATE', [(int) $a['invoice_id'], $companyId]);
                    if (!$inv) {
                        throw new AppException('Purchase invoice not found', 404);
                    }
                    if ((int) $inv['supplier_id'] !== (int) $pay['supplier_id']) {
                        throw new AppException('Invoice does not belong to this supplier', 422);
                    }
                    if (!in_array($inv['status'], ['posted', 'partial'], true)) {
                        throw new AppException('Invoice is not open for payment', 422);
                    }
                    $newPaid = (float) $inv['paid_amount'] + (float) $a['amount'];
                    if ($newPaid - (float) $inv['total_amount'] > 0.0001) {
                        throw new AppException('Amount exceeds invoice balance', 422);
                    }
                    $status = Money::cmp($newPaid, $inv['total_amount']) >= 0 ? 'paid' : 'partial';
                    DB::update('purchase_invoices', ['paid_amount' => Money::round($newPaid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                    DB::insert('payment_allocations', [
                        'payment_id' => $id,
                        'invoice_type' => 'purchase',
                        'sales_invoice_id' => null,
                        'purchase_invoice_id' => (int) $inv['id'],
                        'amount' => Money::round($a['amount']),
                    ]);
                }
            }
            $newAllocated = Money::round((float) ($pay['allocated_amount'] ?? 0) + $allocTotal);
            DB::update('payments', ['allocated_amount' => $newAllocated], 'id = ?', [$id]);
            if ($party === 'customer' && !empty($pay['customer_id'])) {
                $this->refreshCustomerBalance((int) $pay['customer_id']);
            }
            if ($party === 'supplier' && !empty($pay['supplier_id'])) {
                $this->refreshSupplierBalance((int) $pay['supplier_id']);
            }
            AuditService::log('ALLOCATE', 'payment', $id, null, ['allocated' => $allocTotal]);
            return DB::fetch('SELECT * FROM payments WHERE id = ?', [$id]);
        });
    }

    public function unallocate(int $paymentId): void
    {
        $allocs = DB::fetchAll('SELECT * FROM payment_allocations WHERE payment_id = ?', [$paymentId]);
        foreach ($allocs as $a) {
            $amt = (float) $a['amount'];
            if (!empty($a['sales_invoice_id'])) {
                $inv = DB::fetch('SELECT * FROM sales_invoices WHERE id = ?', [(int) $a['sales_invoice_id']]);
                if ($inv && ($inv['status'] ?? '') !== 'void') {
                    $paid = max(0, (float) $inv['paid_amount'] - $amt);
                    $status = $paid <= 0.0001 ? 'posted' : (Money::cmp($paid, $inv['total_amount']) >= 0 ? 'paid' : 'partial');
                    DB::update('sales_invoices', ['paid_amount' => Money::round($paid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                }
            }
            if (!empty($a['purchase_invoice_id'])) {
                $inv = DB::fetch('SELECT * FROM purchase_invoices WHERE id = ?', [(int) $a['purchase_invoice_id']]);
                if ($inv && ($inv['status'] ?? '') !== 'void') {
                    $paid = max(0, (float) $inv['paid_amount'] - $amt);
                    $status = $paid <= 0.0001 ? 'posted' : (Money::cmp($paid, $inv['total_amount']) >= 0 ? 'paid' : 'partial');
                    DB::update('purchase_invoices', ['paid_amount' => Money::round($paid), 'status' => $status], 'id = ?', [(int) $inv['id']]);
                }
            }
        }
        DB::execute('DELETE FROM payment_allocations WHERE payment_id = ?', [$paymentId]);
    }

    public function voidPayment(int $id): array
    {
        return DB::transaction(function () use ($id) {
            $pay = DB::fetch('SELECT * FROM payments WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
            if (!$pay) {
                throw new AppException('Payment not found', 404);
            }
            if (($pay['status'] ?? '') === 'void') {
                throw new AppException('Payment already voided', 422);
            }
            $this->accounting->reverseIfPosted($pay['journal_entry_id'] ? (int) $pay['journal_entry_id'] : null, 'Void payment ' . $pay['payment_no']);
            $this->unallocate($id);
            if (!empty($pay['money_account_id'])) {
                (new MoneyAccountService())->reverseDocument('payment', $id, 'Void ' . $pay['payment_no']);
            }
            DB::update('payments', ['status' => 'void'], 'id = ?', [$id]);
            if (!empty($pay['customer_id'])) {
                $this->refreshCustomerBalance((int) $pay['customer_id']);
            }
            if (!empty($pay['supplier_id'])) {
                $this->refreshSupplierBalance((int) $pay['supplier_id']);
            }
            AuditService::log('VOID', 'payment', $id, $pay, ['status' => 'void']);
            return DB::fetch('SELECT * FROM payments WHERE id = ?', [$id]);
        });
    }

    public function refreshCustomerBalance(int $customerId): void
    {
        $row = DB::fetch(
            'SELECT COALESCE(SUM(total_amount - paid_amount),0) AS bal
             FROM sales_invoices WHERE customer_id = ? AND status IN ("posted","partial","paid")',
            [$customerId]
        );
        $retRow = DB::fetch(
            'SELECT COALESCE(SUM(total_amount), 0) AS ret
             FROM sales_returns WHERE customer_id = ? AND status = "posted"',
            [$customerId]
        );
        $opening = DB::fetch('SELECT opening_balance FROM customers WHERE id = ?', [$customerId]);
        $bal = (float) ($opening['opening_balance'] ?? 0)
            + (float) ($row['bal'] ?? 0)
            - (float) ($retRow['ret'] ?? 0);
        DB::update('customers', ['current_balance' => Money::round($bal)], 'id = ?', [$customerId]);
    }

    /**
     * Payments register: posted payment vouchers + counter cash collected on sales invoices
     * (no PAY-xxx row — money recorded on the invoice / wallet only).
     *
     * @return array{rows:array<int,array<string,mixed>>,total:int,page:int,per_page:int}
     */
    public function listUnifiedRegister(array $q): array
    {
        AuthorizationService::requirePermission('accounting.view');
        self::ensurePurposeColumn();
        $cid = Context::companyId();
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(250, max(10, (int) ($q['per_page'] ?? 25)));
        $search = trim((string) ($q['search'] ?? $q['q'] ?? ''));

        $payWhere = ['p.company_id = ?'];
        $payParams = [$cid];
        $branchWhere = [];
        $branchParams = [];
        Context::apply($branchWhere, $branchParams, 'p.branch_id', null);
        if ($branchWhere) {
            $payWhere[] = implode(' AND ', $branchWhere);
            $payParams = array_merge($payParams, $branchParams);
        }
        if ($search !== '') {
            $payWhere[] = '(p.payment_no LIKE ? OR p.notes LIKE ?)';
            $like = '%' . $search . '%';
            array_push($payParams, $like, $like);
        }
        if (!empty($q['status'])) {
            $payWhere[] = 'p.status = ?';
            $payParams[] = $q['status'];
        }

        $siWhere = ['si.company_id = ?', 'si.status IN ("paid","partial")'];
        $siParams = [$cid];
        $siBranch = [];
        $siBranchParams = [];
        Context::apply($siBranch, $siBranchParams, 'si.branch_id', null);
        if ($siBranch) {
            $siWhere[] = implode(' AND ', $siBranch);
            $siParams = array_merge($siParams, $siBranchParams);
        }
        $siWhere[] = 'si.paid_amount > COALESCE(alloc.paid_via_payment, 0) + 0.0001';
        if ($search !== '') {
            $siWhere[] = '(si.invoice_no LIKE ? OR c.name LIKE ?)';
            $like = '%' . $search . '%';
            array_push($siParams, $like, $like);
        }
        if (!empty($q['status']) && !in_array((string) $q['status'], ['paid', 'partial', 'posted'], true)) {
            $siWhere[] = '1=0';
        }

        $purposeCol = self::purposeColumnReady() ? 'p.purpose' : 'NULL';
        $paySql = 'SELECT p.id, p.payment_no, p.payment_date, p.party_type, p.direction, p.customer_id, p.supplier_id,
                          p.payment_method_id, p.money_account_id, p.amount, p.status, p.notes, ' . $purposeCol . ' AS purpose, p.branch_id,
                          p.created_at, 0 AS discount_amount,
                          (SELECT GROUP_CONCAT(si2.invoice_no ORDER BY pa2.id SEPARATOR ", ")
                             FROM payment_allocations pa2
                             INNER JOIN sales_invoices si2 ON si2.id = pa2.sales_invoice_id
                            WHERE pa2.payment_id = p.id) AS invoice_nos,
                          (SELECT u.full_name FROM users u WHERE u.id = COALESCE(p.posted_by, p.created_by)) AS user_name,
                          (SELECT u.username FROM users u WHERE u.id = COALESCE(p.posted_by, p.created_by)) AS user_username,
                          "payment" AS row_kind, NULL AS sales_invoice_id, NULL AS tax_amount, NULL AS total_invoice
                   FROM payments p
                   WHERE ' . implode(' AND ', $payWhere);

        $cashSql = 'SELECT si.id, si.invoice_no AS payment_no,
                           COALESCE(DATE(si.posted_at), si.invoice_date) AS payment_date,
                           "customer" AS party_type, "in" AS direction,
                           si.customer_id, NULL AS supplier_id, NULL AS payment_method_id,
                           (SELECT mat.money_account_id FROM money_account_txns mat
                             WHERE mat.company_id = si.company_id
                               AND mat.reference_type IN ("sales_invoice","sales","sales_invoice_vat_adj")
                               AND mat.reference_id = si.id
                               AND mat.txn_type = "in"
                             ORDER BY mat.id DESC LIMIT 1) AS money_account_id,
                           GREATEST(0, si.paid_amount - COALESCE(alloc.paid_via_payment, 0)) AS amount,
                           si.status, si.notes AS notes,
                           (SELECT CASE
                              WHEN SUM(pr2.sku = "SVC-CONSULT") > 0 THEN "consultation"
                              WHEN SUM(pr2.product_type IN ("service","bundle")) > 0 THEN "other"
                              WHEN COUNT(*) > 0 THEN "medicine"
                              ELSE NULL END
                             FROM sales_invoice_items sii2
                             LEFT JOIN products pr2 ON pr2.id = sii2.product_id
                            WHERE sii2.sales_invoice_id = si.id) AS purpose,
                           si.branch_id,
                           si.created_at, COALESCE(si.discount_amount, 0) AS discount_amount,
                           si.invoice_no AS invoice_nos,
                           (SELECT u.full_name FROM users u WHERE u.id = COALESCE(si.posted_by, si.created_by)) AS user_name,
                           (SELECT u.username FROM users u WHERE u.id = COALESCE(si.posted_by, si.created_by)) AS user_username,
                           "cash_sale" AS row_kind, si.id AS sales_invoice_id,
                           COALESCE(si.tax_amount, 0) AS tax_amount, si.total_amount AS total_invoice
                    FROM sales_invoices si
                    LEFT JOIN customers c ON c.id = si.customer_id
                    LEFT JOIN (
                        SELECT pa.sales_invoice_id, SUM(pa.amount) AS paid_via_payment
                        FROM payment_allocations pa
                        INNER JOIN payments p2 ON p2.id = pa.payment_id AND p2.status = "posted"
                        WHERE pa.sales_invoice_id IS NOT NULL
                        GROUP BY pa.sales_invoice_id
                    ) alloc ON alloc.sales_invoice_id = si.id
                    WHERE ' . implode(' AND ', $siWhere);

        $union = '(' . $paySql . ') UNION ALL (' . $cashSql . ')';
        $countParams = array_merge($payParams, $siParams);
        $total = (int) DB::fetch('SELECT COUNT(*) c FROM (' . $union . ') u', $countParams)['c'];
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT * FROM (' . $union . ') u ORDER BY payment_date DESC, id DESC LIMIT ' . (int) $per . ' OFFSET ' . (int) $offset,
            $countParams
        );

        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function refreshSupplierBalance(int $supplierId): void
    {
        // If an invoice was voided only in SQL, reverse any still-posted journal so AP/GL stay clean
        $orphans = DB::fetchAll(
            'SELECT id, invoice_no, journal_entry_id FROM purchase_invoices
             WHERE supplier_id = ? AND status = \'void\' AND journal_entry_id IS NOT NULL',
            [$supplierId]
        );
        if ($orphans) {
            $accounting = new AccountingService();
            foreach ($orphans as $inv) {
                $jeId = (int) ($inv['journal_entry_id'] ?? 0);
                if ($jeId <= 0) {
                    continue;
                }
                $je = DB::fetch('SELECT id, status, reversed_by_id FROM journal_entries WHERE id = ?', [$jeId]);
                if ($je && ($je['status'] ?? '') === 'posted' && empty($je['reversed_by_id'])) {
                    $accounting->reverseIfPosted($jeId, 'Auto-reverse void invoice ' . ($inv['invoice_no'] ?? ''));
                }
            }
        }
        $inv = DB::fetch(
            'SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS bal
             FROM purchase_invoices
             WHERE supplier_id = ? AND status IN ("posted","partial","paid")',
            [$supplierId]
        );
        $ret = DB::fetch(
            'SELECT COALESCE(SUM(total_amount), 0) AS bal
             FROM purchase_returns
             WHERE supplier_id = ? AND status = "posted"',
            [$supplierId]
        );
        $refunds = ['t' => 0];
        if (DB::fetch("SHOW TABLES LIKE 'other_receipts'")) {
            $refunds = DB::fetch(
                'SELECT COALESCE(SUM(amount), 0) AS t FROM other_receipts
                 WHERE company_id = ? AND supplier_id = ? AND receipt_type = "supplier_refund"
                   AND status = "posted"',
                [Context::companyId(), $supplierId]
            ) ?: ['t' => 0];
        }
        $opening = DB::fetch('SELECT opening_balance FROM suppliers WHERE id = ?', [$supplierId]);
        $bal = (float) ($opening['opening_balance'] ?? 0)
            + (float) ($inv['bal'] ?? 0)
            - (float) ($ret['bal'] ?? 0)
            - (float) ($refunds['t'] ?? 0);
        DB::update('suppliers', ['current_balance' => Money::round($bal)], 'id = ?', [$supplierId]);
    }
}
