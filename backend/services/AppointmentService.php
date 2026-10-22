<?php

/**
 * Appointments — booking, check-in and the front-desk workflow.
 */
class AppointmentService
{
    public const STATUSES = [
        'scheduled', 'confirmed', 'checked_in', 'waiting',
        'in_consultation', 'completed', 'cancelled', 'no_show',
    ];

    /**
     * DDL guards (clinic columns, return columns, wallet tables, journal
     * extensions) commit implicitly in MySQL. They have to run before any
     * transaction that may post money, otherwise a rejected refund or a failed
     * booking leaves half of its writes behind.
     */
    private static function warmMoneySchema(): void
    {
        ClinicService::ensureSchema();
        SalesService::touchReturnSchema();
        MoneyAccountService::ensureSchema();
        JournalPostingGuard::ensureSchema();
    }

    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['a.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], self::STATUSES, true)) {
            $where[] = 'a.status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['doctor_id'])) {
            $where[] = 'a.doctor_id = ?';
            $params[] = (int) $q['doctor_id'];
        }
        if (!empty($q['patient_id'])) {
            $where[] = 'a.patient_id = ?';
            $params[] = (int) $q['patient_id'];
        }
        if (!empty($q['date'])) {
            $where[] = 'a.appointment_date = ?';
            $params[] = $q['date'];
        } elseif (!empty($q['range'])) {
            $today = date('Y-m-d');
            if ($q['range'] === 'today') {
                $where[] = 'a.appointment_date = ?';
                $params[] = $today;
            } elseif ($q['range'] === 'upcoming') {
                $where[] = 'a.appointment_date >= ?';
                $params[] = $today;
            }
        }
        if (!empty($q['from']) && !empty($q['to'])) {
            $where[] = 'a.appointment_date BETWEEN ? AND ?';
            $params[] = $q['from'];
            $params[] = $q['to'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(a.appointment_no LIKE ? OR p.full_name LIKE ? OR p.mrn LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE ' . $sqlWhere,
            $params
        )['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT a.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    d.full_name AS doctor_name, dep.name AS department_name,
                    si.invoice_no, COALESCE(si.total_amount, 0) AS invoice_total,
                    COALESCE(si.paid_amount, 0) AS invoice_paid
             FROM appointments a
             JOIN patients p ON p.id = a.patient_id
             LEFT JOIN doctors d ON d.id = a.doctor_id
             LEFT JOIN departments dep ON dep.id = a.department_id
             LEFT JOIN sales_invoices si ON si.id = a.sales_invoice_id
             WHERE ' . $sqlWhere . '
             ORDER BY a.appointment_date DESC, a.appointment_time ASC, a.id DESC
             LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        // The list says whether the doctor's fee is on the booking yet, so the
        // front desk can see an unpaid consultation without opening each row.
        foreach ($rows as &$r) {
            $net = Money::round(max(0, (float) $r['consultation_fee'] - (float) $r['consultation_discount']));
            $charged = (int) ($r['charge_consultation'] ?? 1) !== 0 && $net > 0;
            $invId = (int) ($r['sales_invoice_id'] ?? 0);
            $paid = $invId > 0 ? (float) $r['invoice_paid'] : 0.0;
            $due = $invId > 0
                ? max(0, (float) $r['invoice_total'] - $paid)
                : ($charged ? $net : 0.0);
            $r['consultation_net'] = $net;
            $r['paid_amount'] = Money::round($paid);
            $r['balance'] = Money::round($due);
            $r['payment_state'] = !$charged
                ? 'not_charged'
                : ($paid > 0 && $due <= 0.0001 ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'));
        }
        unset($r);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT a.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone, p.customer_id,
                    d.full_name AS doctor_name, dep.name AS department_name
             FROM appointments a
             JOIN patients p ON p.id = a.patient_id
             LEFT JOIN doctors d ON d.id = a.doctor_id
             LEFT JOIN departments dep ON dep.id = a.department_id
             WHERE a.id = ? AND a.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Appointment not found', 404);
        }
        $row['visits'] = DB::fetchAll(
            'SELECT id, visit_no, visit_date, status FROM visits WHERE appointment_id = ? ORDER BY id DESC',
            [$id]
        );
        return array_merge($row, $this->billingState($row));
    }

    /**
     * Money side of one booking: the invoice raised for it (if any), what has
     * been paid, what is still due, and whether it can still be refunded.
     *
     * The appointment page prints these numbers, so the counter never has to
     * guess whether the 13 the patient handed over was booked against the visit.
     *
     * @return array<string,mixed>
     */
    private function billingState(array $appt): array
    {
        $cid = Context::companyId();
        $fee = (float) ($appt['consultation_fee'] ?? 0);
        $disc = (float) ($appt['consultation_discount'] ?? 0);
        $net = Money::round(max(0, $fee - $disc));
        $charged = (int) ($appt['charge_consultation'] ?? 1) !== 0 && $net > 0;
        $invoice = null;
        $payments = [];
        $refunded = 0.0;
        $invoiceId = (int) ($appt['sales_invoice_id'] ?? 0);
        if ($invoiceId > 0) {
            $invoice = DB::fetch(
                'SELECT id, invoice_no, invoice_date, status, total_amount, paid_amount,
                        (total_amount - paid_amount) AS balance
                 FROM sales_invoices WHERE id = ? AND company_id = ?',
                [$invoiceId, $cid]
            );
            if ($invoice) {
                $payments = DB::fetchAll(
                    'SELECT p.id, p.payment_no, p.payment_date, p.amount, p.purpose, p.money_account_id,
                            pa.amount AS allocated
                     FROM payment_allocations pa
                     INNER JOIN payments p ON p.id = pa.payment_id
                     WHERE pa.sales_invoice_id = ? AND p.status = "posted"
                     ORDER BY p.payment_date ASC, p.id ASC',
                    [$invoiceId]
                );
                $refunded = (float) (DB::fetch(
                    'SELECT COALESCE(SUM(total_amount), 0) AS t FROM sales_returns
                     WHERE sales_invoice_id = ? AND status = "posted"',
                    [$invoiceId]
                )['t'] ?? 0);
            } else {
                $invoiceId = 0;
            }
        }
        $paid = $invoice ? (float) ($invoice['paid_amount'] ?? 0) : 0.0;
        $balance = $invoice
            ? max(0, (float) ($invoice['total_amount'] ?? 0) - $paid)
            : ($charged ? $net : 0.0);
        $status = (string) ($appt['status'] ?? '');
        $visit = DB::fetch(
            'SELECT id, visit_no, status FROM visits
             WHERE appointment_id = ? AND status <> "cancelled" ORDER BY id DESC LIMIT 1',
            [(int) ($appt['id'] ?? 0)]
        );
        $started = $visit && in_array((string) $visit['status'], ['completed', 'in_consultation'], true);
        return [
            'consultation_net' => $net,
            'invoice' => $invoice ?: null,
            'payments' => $payments,
            'paid_amount' => Money::round($paid),
            'refunded_amount' => Money::round($refunded),
            'balance' => Money::round($balance),
            // What can still be taken at the counter for this booking.
            'can_collect' => $charged && !in_array($status, ['cancelled', 'no_show'], true) && $balance > 0.0001,
            // Money handed over for a consultation that was not delivered.
            'refund_due' => Money::round(max(0, $paid - $refunded)),
            'can_refund' => !$started && ($paid - $refunded) > 0.0001,
            'refund_blocked_reason' => $started
                ? 'The consultation was already opened — refund it from Sales → Returns.'
                : null,
        ];
    }

    public function create(array $data): array
    {
        self::warmMoneySchema();
        // Read once, before the transaction: the setting decides whether the fee
        // is collected here (advance payment) or left for the counter.
        $advanceRequired = ClinicService::bookingAdvanceRequired();
        return DB::transaction(function () use ($data, $advanceRequired) {
            $cid = Context::companyId();
            $patientId = (int) ($data['patient_id'] ?? 0);
            if ($patientId <= 0) {
                throw new AppException('Select a patient', 422);
            }
            $this->assertPatient($patientId);
            $doctorId = (int) ($data['doctor_id'] ?? 0) ?: null;
            if ($doctorId) {
                $this->assertDoctor($doctorId);
            }
            $date = $data['appointment_date'] ?? date('Y-m-d');
            if (empty($date)) {
                throw new AppException('Select an appointment date', 422);
            }
            $branchId = (int) ($data['branch_id'] ?? Context::branchId());
            if ($branchId <= 0) {
                throw new AppException('Select a branch', 422);
            }
            AuthorizationService::assertBranch($branchId);
            $billing = $this->normalizeBillingFields($data, $doctorId);
            $net = Money::round(max(0, $billing['consultation_fee'] - $billing['consultation_discount']));
            // The fee is taken here when the clinic asks for an advance, or when
            // the counter ticked "paid now". Validated BEFORE the row is written,
            // so a booking that cannot be paid is not saved half-done.
            $collect = (int) $billing['charge_consultation'] === 1 && $net > 0
                && ($advanceRequired || !empty($data['pay_now']) || (int) ($data['collect_now'] ?? 0) === 1);
            $payNow = $collect ? $this->normalizeBookingPayment($data, $net, $advanceRequired) : null;
            if ($payNow === []) {
                $payNow = null;
            }
            $no = DocumentNumber::next($cid, 'APPT', 'APPT-');
            $id = DB::insert('appointments', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'department_id' => !empty($data['department_id']) ? (int) $data['department_id'] : null,
                'appointment_no' => $no,
                'appointment_date' => $date,
                'appointment_time' => !empty($data['appointment_time']) ? $data['appointment_time'] : null,
                'reason' => trim((string) ($data['reason'] ?? '')) ?: null,
                'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
                'consultation_fee' => $billing['consultation_fee'],
                'charge_consultation' => $billing['charge_consultation'],
                'consultation_discount' => $billing['consultation_discount'],
                'status' => $this->normalizeStatus($data['status'] ?? 'scheduled'),
                'created_by' => Context::userId(),
            ]);
            if ($payNow) {
                // One step: the booking's invoice is raised and the money is
                // allocated to it, so "Paid" is true the moment the form closes.
                $invoice = $this->invoiceFor($id);
                $this->recordBookingPayment($invoice, $this->findRaw($id), $payNow);
            }
            AuditService::log('CREATE', 'appointment', $id, null, ['appointment_no' => $no, 'patient_id' => $patientId]);
            return $this->get($id);
        });
    }

    /**
     * Where the money for the booking goes. An empty array means "nothing to
     * collect"; a missing wallet is fatal only when the clinic requires the
     * advance (otherwise the counter can take it later).
     *
     * @return array{money_account_id:int, payment_method_id:int, amount:float}|array{}
     */
    private function normalizeBookingPayment(array $data, float $net, bool $required): array
    {
        $moneyAccountId = (int) ($data['money_account_id'] ?? 0);
        if ($moneyAccountId <= 0) {
            if ($required) {
                throw new AppException(
                    'This clinic collects the consultation fee at booking — choose where the money is received (cash, bank or mobile wallet).',
                    422
                );
            }
            return [];
        }
        $raw = $data['pay_now_amount'] ?? null;
        $amount = $raw !== null && $raw !== '' ? Money::round((float) $raw) : $net;
        if ($amount <= 0) {
            return [];
        }
        if ($amount > $net + 0.0001) {
            throw new AppException(
                'The amount paid at booking cannot exceed the consultation fee of ' . Money::round($net),
                422
            );
        }
        if ($required && $amount + 0.0001 < $net) {
            throw new AppException(
                'The consultation fee of ' . Money::round($net) . ' must be paid in full at booking',
                422
            );
        }
        return [
            'money_account_id' => $moneyAccountId,
            'payment_method_id' => (int) ($data['payment_method_id'] ?? 0),
            'amount' => $amount,
        ];
    }

    /** Post the receipt for a booking's invoice (cash / bank / mobile). */
    private function recordBookingPayment(array $invoice, array $appt, array $pay): array
    {
        $amount = Money::round(min((float) $pay['amount'], (float) ($invoice['total_amount'] ?? 0)));
        if ($amount <= 0) {
            throw new AppException('There is nothing to collect on this booking', 422);
        }
        $payload = [
            'branch_id' => (int) $appt['branch_id'],
            'party_type' => 'customer',
            'customer_id' => ClinicService::patientCustomerId((int) $appt['patient_id']),
            'money_account_id' => (int) $pay['money_account_id'],
            'payment_date' => (string) ($invoice['invoice_date'] ?? date('Y-m-d')),
            'amount' => $amount,
            'purpose' => 'consultation',
            'notes' => 'Consultation ' . $appt['appointment_no'] . ' — paid at booking',
            'allocations' => [['invoice_id' => (int) $invoice['id'], 'amount' => $amount]],
        ];
        if (!empty($pay['payment_method_id'])) {
            $payload['payment_method_id'] = (int) $pay['payment_method_id'];
        }
        return (new PaymentService())->createAndPost($payload);
    }

    public function update(int $id, array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($id, $data) {
            $existing = $this->findRaw($id);
            $row = [];
            if (array_key_exists('doctor_id', $data)) {
                $doctorId = (int) $data['doctor_id'] ?: null;
                if ($doctorId) {
                    $this->assertDoctor($doctorId);
                }
                $row['doctor_id'] = $doctorId;
            }
            if (array_key_exists('department_id', $data)) {
                $row['department_id'] = (int) $data['department_id'] ?: null;
            }
            if (array_key_exists('appointment_date', $data)) {
                if (empty($data['appointment_date'])) {
                    throw new AppException('Select an appointment date', 422);
                }
                $row['appointment_date'] = $data['appointment_date'];
            }
            if (array_key_exists('appointment_time', $data)) {
                $row['appointment_time'] = $data['appointment_time'] ?: null;
            }
            foreach (['reason', 'notes'] as $col) {
                if (array_key_exists($col, $data)) {
                    $row[$col] = trim((string) $data[$col]) ?: null;
                }
            }
            $billCols = ['consultation_fee', 'charge_consultation', 'consultation_discount'];
            if (array_intersect(array_keys($data), $billCols)) {
                if (!empty($existing['sales_invoice_id'])) {
                    $inv = DB::fetch(
                        'SELECT invoice_no FROM sales_invoices WHERE id = ? AND company_id = ?',
                        [(int) $existing['sales_invoice_id'], Context::companyId()]
                    );
                    throw new AppException(
                        'This booking is already invoiced'
                        . (!empty($inv['invoice_no']) ? ' (' . $inv['invoice_no'] . ')' : '')
                        . ' — reverse that invoice in Sales → Invoices before changing the fee.',
                        422
                    );
                }
                $docId = (int) ($row['doctor_id'] ?? $existing['doctor_id'] ?? 0);
                $bill = $this->normalizeBillingFields(array_merge($existing, $data), $docId ?: null);
                $row = array_merge($row, $bill);
            }
            if ($row) {
                DB::update('appointments', $row, 'id = ? AND company_id = ?', [$id, Context::companyId()]);
            }
            AuditService::log('UPDATE', 'appointment', $id, $existing, $data);
            return $this->get($id);
        });
    }

    /**
     * Move an appointment through the workflow statuses.
     *
     * Cancelling is also a money event: a booking that was paid for but never
     * delivered hands the money back to the patient (a posted return with a cash
     * refund), so the fee cannot stay with the clinic by accident.
     */
    public function setStatus(int $id, string $status): array
    {
        self::warmMoneySchema();
        $status = $this->normalizeStatus($status);
        return DB::transaction(function () use ($id, $status) {
            $existing = $this->findRaw($id);
            $row = ['status' => $status];
            if ($status === 'checked_in' || $status === 'waiting') {
                if (empty($existing['checked_in_at'])) {
                    $row['checked_in_at'] = date('Y-m-d H:i:s');
                }
            }
            if ($status === 'completed') {
                $row['completed_at'] = date('Y-m-d H:i:s');
            }
            DB::update('appointments', $row, 'id = ? AND company_id = ?', [$id, Context::companyId()]);
            $release = null;
            if ($status === 'cancelled' && (string) $existing['status'] !== 'cancelled') {
                $release = $this->releaseBookingMoney($existing);
            }
            AuditService::log('UPDATE', 'appointment', $id, ['status' => $existing['status']], ['status' => $status]);
            $out = $this->get($id);
            if ($release) {
                $out['release'] = $release;
            }
            return $out;
        });
    }

    /**
     * Retry handing the money back (used when the cancel could not refund, e.g.
     * the cash drawer was closed or the wallet was missing).
     */
    public function refund(int $id): array
    {
        self::warmMoneySchema();
        return DB::transaction(function () use ($id) {
            $appt = $this->findRaw($id);
            $release = $this->releaseBookingMoney($appt);
            if (($release['refunded'] ?? 0) <= 0.0001 && empty($release['note'])) {
                $release['note'] = 'Nothing to refund on this booking.';
            }
            AuditService::log('UPDATE', 'appointment', $id, null, ['refunded' => $release['refunded'] ?? 0]);
            $out = $this->get($id);
            $out['release'] = $release;
            return $out;
        });
    }

    public function delete(int $id): void
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        $state = $this->billingState($existing);
        if ((float) ($state['paid_amount'] ?? 0) > 0.0001) {
            throw new AppException(
                'This booking has money on it — cancel it instead so the consultation fee is refunded.',
                422
            );
        }
        DB::execute('DELETE FROM appointments WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        AuditService::log('DELETE', 'appointment', $id, $existing, null);
    }

    /**
     * The invoice for this booking, raised once and reused afterwards.
     *
     * Money is never recorded without a document: the counter receipt, the
     * consultation that follows and the refund on cancellation all point at this
     * one invoice, so 13 charged is 13 paid — not 13 plus another 13 at the end
     * of the visit.
     */
    public function invoiceFor(int $id): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $appt = $this->findRaw($id);
        if (!empty($appt['sales_invoice_id'])) {
            $inv = DB::fetch(
                'SELECT id, invoice_no, invoice_date, total_amount, paid_amount, status
                 FROM sales_invoices WHERE id = ? AND company_id = ?',
                [(int) $appt['sales_invoice_id'], $cid]
            );
            if ($inv) {
                return $inv;
            }
        }
        if ((int) ($appt['charge_consultation'] ?? 1) === 0) {
            throw new AppException('This booking is marked “not charged” — turn the charge on before taking money for it.', 422);
        }
        if (in_array((string) $appt['status'], ['cancelled', 'no_show'], true)) {
            throw new AppException(
                'This appointment is ' . str_replace('_', ' ', (string) $appt['status']) . ' — there is nothing to charge',
                422
            );
        }
        $net = Money::round(max(0, (float) $appt['consultation_fee'] - (float) $appt['consultation_discount']));
        if ($net <= 0) {
            throw new AppException('This booking has no consultation fee to charge', 422);
        }
        $doctorName = '';
        if (!empty($appt['doctor_id'])) {
            $doc = DB::fetch(
                'SELECT full_name FROM doctors WHERE id = ? AND company_id = ?',
                [(int) $appt['doctor_id'], $cid]
            );
            $doctorName = trim((string) ($doc['full_name'] ?? ''));
        }
        $label = trim('Consultation ' . $appt['appointment_no'] . ($doctorName !== '' ? ' — ' . $doctorName : ''));
        $invoice = ClinicService::billConsultation([
            'branch_id' => (int) $appt['branch_id'],
            'patient_id' => (int) $appt['patient_id'],
            'date' => (string) $appt['appointment_date'],
            'fee' => (float) $appt['consultation_fee'],
            'discount' => (float) $appt['consultation_discount'],
            'notes' => $label,
        ]);
        DB::update(
            'appointments',
            ['sales_invoice_id' => (int) $invoice['id']],
            'id = ? AND company_id = ?',
            [$id, $cid]
        );
        AuditService::log('UPDATE', 'appointment', $id, null, [
            'sales_invoice_id' => (int) $invoice['id'],
            'invoice_no' => $invoice['invoice_no'],
        ]);
        return DB::fetch(
            'SELECT id, invoice_no, invoice_date, total_amount, paid_amount, status
             FROM sales_invoices WHERE id = ? AND company_id = ?',
            [(int) $invoice['id'], $cid]
        ) ?: $invoice;
    }

    /**
     * Consultation fees still to be collected for one billing customer.
     *
     * Shaped like an outstanding invoice so the Record payment form can put it
     * in the same auto-allocate list: that is what turns "No outstanding
     * invoices" into "Will allocate 13.00" for a booked appointment.
     */
    public function openFees(int $customerId): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        if ($cid <= 0 || $customerId <= 0) {
            return [];
        }
        $bf = AuthorizationService::branchFilterSql('a.branch_id');
        $rows = DB::fetchAll(
            'SELECT a.id, a.appointment_no, a.appointment_date, a.consultation_fee, a.consultation_discount,
                    a.status, p.id AS patient_id, p.full_name AS patient_name, d.full_name AS doctor_name,
                    (a.consultation_fee - a.consultation_discount) AS net
             FROM appointments a
             INNER JOIN patients p ON p.id = a.patient_id
             LEFT JOIN doctors d ON d.id = a.doctor_id
             WHERE a.company_id = ? AND p.customer_id = ?
               AND a.sales_invoice_id IS NULL
               AND a.charge_consultation = 1
               AND a.status NOT IN ("cancelled", "no_show", "completed")
               AND (a.consultation_fee - a.consultation_discount) > 0.0001
               AND NOT EXISTS (
                   SELECT 1 FROM visits v
                   WHERE v.appointment_id = a.id AND v.status IN ("in_consultation", "completed")
               )
               AND ' . $bf['sql'] . '
             ORDER BY a.appointment_date ASC, a.id ASC
             LIMIT 100',
            array_merge([$cid, $customerId], $bf['params'])
        );
        $out = [];
        foreach ($rows as $r) {
            $net = Money::round((float) ($r['net'] ?? 0));
            if ($net <= 0) {
                continue;
            }
            $out[] = [
                'kind' => 'appointment',
                'id' => (int) $r['id'],
                'appointment_id' => (int) $r['id'],
                'invoice_no' => (string) $r['appointment_no'],
                'invoice_date' => (string) $r['appointment_date'],
                'patient_id' => (int) $r['patient_id'],
                'patient_name' => (string) ($r['patient_name'] ?? ''),
                'doctor_name' => (string) ($r['doctor_name'] ?? ''),
                'consultation_fee' => Money::round((float) $r['consultation_fee']),
                'consultation_discount' => Money::round((float) $r['consultation_discount']),
                'total_amount' => $net,
                'paid_amount' => 0.0,
                'balance' => $net,
                'label' => 'Consultation fee · ' . ($r['doctor_name'] ?: 'doctor'),
            ];
        }
        return $out;
    }

    /**
     * Hand back what was paid for a booking that will not happen.
     *
     * The refund is a posted sales return (credit note) with a cash refund from
     * the wallet the money came in on — the same documents Sales uses, so the
     * register, the journal and the cash drawer all agree.
     *
     * @return array{refunded:float, invoice_no:?string, return_no:?string, note:?string}
     */
    private function releaseBookingMoney(array $appt): array
    {
        $cid = Context::companyId();
        $out = ['refunded' => 0.0, 'invoice_no' => null, 'return_no' => null, 'note' => null];
        $invoiceId = (int) ($appt['sales_invoice_id'] ?? 0);
        if ($invoiceId <= 0) {
            return $out;
        }
        $inv = DB::fetch('SELECT * FROM sales_invoices WHERE id = ? AND company_id = ?', [$invoiceId, $cid]);
        if (!$inv) {
            return $out;
        }
        $out['invoice_no'] = (string) ($inv['invoice_no'] ?? '');
        $started = DB::fetch(
            'SELECT visit_no FROM visits
             WHERE appointment_id = ? AND status IN ("in_consultation", "completed") LIMIT 1',
            [(int) $appt['id']]
        );
        if ($started) {
            $out['note'] = 'The consultation (' . $started['visit_no'] . ') was already opened — refund it from Sales → Returns.';
            return $out;
        }
        $paid = (float) ($inv['paid_amount'] ?? 0);
        $returned = (float) (DB::fetch(
            'SELECT COALESCE(SUM(total_amount), 0) AS t FROM sales_returns
             WHERE sales_invoice_id = ? AND status = "posted"',
            [$invoiceId]
        )['t'] ?? 0);
        if ($paid - $returned <= 0.0001) {
            // Nothing was ever paid: the open invoice is the only thing left, so
            // it is reversed and removed instead of becoming a receivable for a
            // consultation the patient will never receive.
            $this->discardUnpaidInvoice($inv, (int) $appt['id'], $out);
            return $out;
        }
        if (!in_array((string) $inv['status'], ['posted', 'partial', 'paid'], true)) {
            return $out;
        }
        $locationId = self::returnLocationId($inv);
        if ($locationId <= 0) {
            $out['note'] = 'No store is configured for this branch — refund it from Sales → Returns.';
            return $out;
        }
        $items = DB::fetchAll(
            'SELECT product_id, unit_id, SUM(quantity) AS quantity
             FROM sales_invoice_items WHERE sales_invoice_id = ?
             GROUP BY product_id, unit_id',
            [$invoiceId]
        );
        if (!$items) {
            $out['note'] = 'The invoice has no lines to refund.';
            return $out;
        }
        $returnItems = [];
        foreach ($items as $i) {
            $returnItems[] = [
                'product_id' => (int) $i['product_id'],
                'unit_id' => (int) $i['unit_id'],
                'quantity' => (float) $i['quantity'],
                // A consultation is a service: nothing goes back on the shelf.
                'restock_to_inventory' => 0,
            ];
        }
        $sales = new SalesService();
        $ret = $sales->createReturn([
            'branch_id' => (int) $inv['branch_id'],
            'location_id' => $locationId,
            'customer_id' => (int) $inv['customer_id'],
            'sales_invoice_id' => $invoiceId,
            'date' => date('Y-m-d'),
            'notes' => 'Cancelled ' . $appt['appointment_no'] . ' — consultation not delivered',
            'items' => $returnItems,
        ]);
        $posted = $sales->postReturn((int) $ret['id'], ['refund_method' => 'wallet']);
        $out['refunded'] = Money::round((float) ($posted['cash_refund_amount'] ?? 0));
        $out['return_no'] = (string) ($posted['return_no'] ?? '');
        return $out;
    }

    /**
     * Remove an invoice nobody paid for (booking cancelled before any money).
     * The money documents stay untouched: there is nothing to refund.
     */
    private function discardUnpaidInvoice(array $inv, int $apptId, array &$out): void
    {
        $invoiceNo = (string) ($inv['invoice_no'] ?? '');
        try {
            $sales = new SalesService();
            $sales->reverseInvoiceToDraft((int) $inv['id']);
            $sales->deleteDraft('invoices', (int) $inv['id']);
            DB::update(
                'appointments',
                ['sales_invoice_id' => null],
                'id = ? AND company_id = ?',
                [$apptId, Context::companyId()]
            );
            $out['note'] = 'Invoice ' . $invoiceNo . ' was cancelled — no money had been paid.';
        } catch (Throwable $e) {
            Logger::error('Unpaid booking invoice could not be removed', [
                'invoice_id' => (int) $inv['id'],
                'error' => $e->getMessage(),
            ]);
            $out['note'] = 'Invoice ' . $invoiceNo . ' is still open — reverse it in Sales → Invoices.';
        }
    }

    /** Where a refund's stock lines would belong (services carry no stock). */
    private static function returnLocationId(array $inv): int
    {
        $cid = Context::companyId();
        foreach ([(int) ($inv['location_id'] ?? 0), (int) Context::locationId()] as $locId) {
            if ($locId <= 0) {
                continue;
            }
            if (DB::fetch('SELECT id FROM locations WHERE id = ? AND company_id = ?', [$locId, $cid])) {
                return $locId;
            }
        }
        $loc = DB::fetch(
            'SELECT id FROM locations WHERE company_id = ? AND branch_id = ? ORDER BY id LIMIT 1',
            [$cid, (int) ($inv['branch_id'] ?? 0)]
        );
        if (!$loc) {
            $loc = DB::fetch('SELECT id FROM locations WHERE company_id = ? ORDER BY id LIMIT 1', [$cid]);
        }
        return (int) ($loc['id'] ?? 0);
    }

    private function findRaw(int $id): array
    {
        $row = DB::fetch('SELECT * FROM appointments WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Appointment not found', 404);
        }
        return $row;
    }

    private function assertPatient(int $id): void
    {
        if (!DB::fetch('SELECT id FROM patients WHERE id = ? AND company_id = ?', [$id, Context::companyId()])) {
            throw new AppException('Patient not found', 422);
        }
    }

    private function assertDoctor(int $id): void
    {
        if (!DB::fetch('SELECT id FROM doctors WHERE id = ? AND company_id = ? AND archived_at IS NULL', [$id, Context::companyId()])) {
            throw new AppException('Doctor not found', 422);
        }
    }

    private function normalizeStatus(string $status): string
    {
        $status = strtolower(trim($status));
        if (!in_array($status, self::STATUSES, true)) {
            throw new AppException('Invalid appointment status', 422);
        }
        return $status;
    }

    /** @return array{consultation_fee: float, charge_consultation: int, consultation_discount: float} */
    private function normalizeBillingFields(array $data, ?int $doctorId): array
    {
        // A doctor without a fee is billed the clinic's general consultation
        // fee, so booking a patient never silently collects nothing.
        $doctorFee = ClinicService::feeForDoctor($doctorId);
        $fee = array_key_exists('consultation_fee', $data) && $data['consultation_fee'] !== '' && $data['consultation_fee'] !== null
            ? (float) $data['consultation_fee']
            : $doctorFee;
        // A doctor with a fee must collect it: the charge defaults ON and can
        // only be switched off by sending charge_consultation = 0 explicitly.
        $charge = array_key_exists('charge_consultation', $data)
            ? !empty($data['charge_consultation'])
            : ($fee > 0);
        $discount = Money::round($data['consultation_discount'] ?? 0);
        if ((float) $discount < 0) {
            throw new AppException('Discount cannot be negative', 422);
        }
        if ((float) $discount > 0) {
            AuthorizationService::requirePermission('visits.discount');
        }
        if ((float) $discount > $fee + 0.0001) {
            throw new AppException('Discount cannot exceed the consultation fee', 422);
        }
        return [
            'consultation_fee' => Money::round($fee),
            'charge_consultation' => $charge ? 1 : 0,
            'consultation_discount' => $discount,
        ];
    }
}