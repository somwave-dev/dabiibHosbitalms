<?php

/**
 * Visits / Consultations. A visit connects patient, doctor, appointment and
 * department and carries chief complaint, vitals, diagnosis and treatment
 * plan. It is the parent document for prescriptions and lab orders.
 */
class VisitService
{
    public const STATUSES = ['in_consultation', 'completed', 'cancelled'];

    private SalesService $sales;
    private PaymentService $payments;

    public function __construct()
    {
        $this->sales = new SalesService();
        $this->payments = new PaymentService();
    }

    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['v.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], self::STATUSES, true)) {
            $where[] = 'v.status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['doctor_id'])) {
            $where[] = 'v.doctor_id = ?';
            $params[] = (int) $q['doctor_id'];
        }
        if (!empty($q['patient_id'])) {
            $where[] = 'v.patient_id = ?';
            $params[] = (int) $q['patient_id'];
        }
        if (!empty($q['date'])) {
            $where[] = 'v.visit_date = ?';
            $params[] = $q['date'];
        } elseif (($q['range'] ?? '') === 'today') {
            $where[] = 'v.visit_date = ?';
            $params[] = date('Y-m-d');
        }
        if (!empty($q['from']) && !empty($q['to'])) {
            $where[] = 'v.visit_date BETWEEN ? AND ?';
            $params[] = $q['from'];
            $params[] = $q['to'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(v.visit_no LIKE ? OR p.full_name LIKE ? OR p.mrn LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM visits v JOIN patients p ON p.id = v.patient_id WHERE ' . $sqlWhere,
            $params
        )['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT v.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    d.full_name AS doctor_name, dep.name AS department_name
             FROM visits v
             JOIN patients p ON p.id = v.patient_id
             LEFT JOIN doctors d ON d.id = v.doctor_id
             LEFT JOIN departments dep ON dep.id = v.department_id
             WHERE ' . $sqlWhere . '
             ORDER BY v.visit_date DESC, v.id DESC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT v.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    p.date_of_birth, p.gender, p.blood_group,
                    d.full_name AS doctor_name, dep.name AS department_name
             FROM visits v
             JOIN patients p ON p.id = v.patient_id
             LEFT JOIN doctors d ON d.id = v.doctor_id
             LEFT JOIN departments dep ON dep.id = v.department_id
             WHERE v.id = ? AND v.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Visit not found', 404);
        }
        $row['age'] = PatientService::age($row['date_of_birth'] ?? null);
        // Symptoms were a separate field before the clinical form was merged.
        // The column is kept for history, but the one authoritative complaint
        // shown to the doctor is the combination of both (never twice).
        $row['chief_complaint'] = $this->mergeComplaint(
            $row['chief_complaint'] ?? null,
            $row['symptoms'] ?? null
        );
        $row['examination_findings'] = (new ClinicalFindingService())->forVisit($id);
        $row['vitals'] = DB::fetchAll('SELECT * FROM visit_vitals WHERE visit_id = ? ORDER BY id DESC', [$id]);
        $row['diagnoses'] = DB::fetchAll('SELECT * FROM diagnoses WHERE visit_id = ? ORDER BY id ASC', [$id]);
        $row['prescriptions'] = DB::fetchAll(
            'SELECT r.id, r.prescription_no, r.prescription_date, r.status,
                    (SELECT COUNT(*) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS item_count
             FROM prescriptions r WHERE r.visit_id = ? ORDER BY r.id DESC',
            [$id]
        );
        // The medicines behind those prescriptions, so the consultation page and
        // its printed report can show what was actually ordered without asking
        // the pharmacy module for each prescription separately.
        $row['prescription_items'] = DB::fetchAll(
            'SELECT ri.prescription_id, ri.quantity, ri.dose, ri.frequency, ri.duration,
                    p.name AS product_name
             FROM prescription_items ri
             JOIN prescriptions r ON r.id = ri.prescription_id
             JOIN products p ON p.id = ri.product_id
             WHERE r.visit_id = ?
             ORDER BY ri.id ASC',
            [$id]
        );
        $row['lab_orders'] = DB::fetchAll(
            'SELECT o.id, o.order_no, o.order_date, o.status, o.priority,
                    (SELECT COUNT(*) FROM lab_order_items li WHERE li.lab_order_id = o.id) AS test_count
             FROM lab_orders o WHERE o.visit_id = ? ORDER BY o.id DESC',
            [$id]
        );
        $row['allergies'] = DB::fetchAll(
            'SELECT * FROM patient_allergies WHERE patient_id = ? ORDER BY id DESC',
            [(int) $row['patient_id']]
        );
        if (!empty($row['sales_invoice_id'])) {
            $inv = DB::fetch(
                'SELECT id, invoice_no, status, total_amount, paid_amount FROM sales_invoices WHERE id = ? AND company_id = ?',
                [(int) $row['sales_invoice_id'], Context::companyId()]
            );
            $row['consultation_invoice'] = $inv ?: null;
        } else {
            $row['consultation_invoice'] = null;
        }
        $row['consultation_net'] = Money::round(max(
            0,
            (float) ($row['consultation_fee'] ?? 0) - (float) ($row['consultation_discount'] ?? 0)
        ));
        return $row;
    }

    public function create(array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $patientId = (int) ($data['patient_id'] ?? 0);
            $this->assertPatient($patientId);
            $doctorId = (int) ($data['doctor_id'] ?? 0) ?: null;
            if ($doctorId) {
                $this->assertDoctor($doctorId);
            }
            $branchId = (int) ($data['branch_id'] ?? Context::branchId());
            if ($branchId <= 0) {
                throw new AppException('Select a branch', 422);
            }
            AuthorizationService::assertBranch($branchId);
            $apptId = (int) ($data['appointment_id'] ?? 0) ?: null;
            $appt = null;
            if ($apptId) {
                $appt = DB::fetch('SELECT * FROM appointments WHERE id = ? AND company_id = ?', [$apptId, $cid]);
                if (!$appt) {
                    throw new AppException('Appointment not found', 422);
                }
                if (!empty($appt['doctor_id'])) {
                    $doctorId = (int) $appt['doctor_id'];
                } elseif (!$doctorId) {
                    throw new AppException('This appointment has no doctor assigned', 422);
                }
            }
            // A doctor without a fee is billed the clinic's general fee.
            $doctorFee = ClinicService::feeForDoctor($doctorId, $cid);
            if ($appt) {
                $doctorFee = (float) ($appt['consultation_fee'] ?? $doctorFee);
            }
            if (array_key_exists('consultation_fee', $data) && $data['consultation_fee'] !== '' && $data['consultation_fee'] !== null) {
                $doctorFee = (float) $data['consultation_fee'];
            }
            $billInput = $data;
            if ($appt) {
                // The booking is the one place the consultation fee is decided:
                // the visit starts with exactly what the appointment says (fee,
                // discount and whether the patient is charged at all).
                $billInput = array_merge([
                    'charge_consultation' => (int) ($appt['charge_consultation'] ?? 1),
                    'consultation_discount' => $appt['consultation_discount'] ?? 0,
                ], $data);
            }
            $billing = $this->normalizeBillingFields($billInput, $doctorFee);
            $no = DocumentNumber::next($cid, 'VIS', 'VIS-');
            $id = DB::insert('visits', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'appointment_id' => $apptId,
                // A booking that was already invoiced hands its invoice to the
                // consultation: completing the visit must not bill the fee again.
                'sales_invoice_id' => !empty($appt['sales_invoice_id']) ? (int) $appt['sales_invoice_id'] : null,
                'department_id' => !empty($data['department_id']) ? (int) $data['department_id'] : null,
                'visit_no' => $no,
                'visit_date' => !empty($data['visit_date']) ? $data['visit_date'] : date('Y-m-d'),
                'visit_type' => $this->normalizeType($data['visit_type'] ?? 'opd'),
                'chief_complaint' => $this->complaintFrom($data),
                'clinical_notes' => $this->text($data['clinical_notes'] ?? '', 5000, 'clinical_notes'),
                'diagnosis' => $this->text($data['diagnosis'] ?? '', 5000, 'diagnosis'),
                'treatment_plan' => $this->text($data['treatment_plan'] ?? '', 5000, 'treatment_plan'),
                'follow_up_date' => !empty($data['follow_up_date']) ? $data['follow_up_date'] : null,
                'status' => 'in_consultation',
                'consultation_fee' => Money::round($doctorFee),
                'charge_consultation' => $billing['charge_consultation'],
                'consultation_discount' => $billing['consultation_discount'],
                'created_by' => Context::userId(),
            ]);
            if ($apptId) {
                DB::update('appointments', ['status' => 'in_consultation'], 'id = ? AND company_id = ?', [$apptId, $cid]);
            }
            $this->syncExaminationFindings($id, $data, true);
            AuditService::log('CREATE', 'visit', $id, null, ['visit_no' => $no, 'patient_id' => $patientId]);
            return $this->get($id);
        });
    }

    public function update(int $id, array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($id, $data) {
            $existing = $this->findRaw($id);
            if ($existing['status'] === 'cancelled') {
                throw new AppException('This visit is cancelled', 422);
            }
            $row = [];
            // Chief complaint is now the single complaint field: the merged
            // symptoms text arrives inside it. A client that still posts
            // `symptoms` is merged instead of overwritten, and the legacy column
            // is cleared because the content now lives in chief_complaint.
            if (array_key_exists('chief_complaint', $data) || array_key_exists('symptoms', $data)) {
                $row['chief_complaint'] = array_key_exists('symptoms', $data)
                    ? $this->mergeComplaint(
                        $this->text(
                            array_key_exists('chief_complaint', $data)
                                ? $data['chief_complaint']
                                : $this->mergeComplaint(
                                    $existing['chief_complaint'] ?? null,
                                    $existing['symptoms'] ?? null
                                ),
                            2000,
                            'chief_complaint'
                        ),
                        $this->text($data['symptoms'] ?? '', 2000, 'symptoms')
                    )
                    : $this->text($data['chief_complaint'] ?? '', 2000, 'chief_complaint');
                $row['symptoms'] = null;
            }
            foreach (['clinical_notes', 'diagnosis', 'treatment_plan'] as $col) {
                if (array_key_exists($col, $data)) {
                    $row[$col] = $this->text($data[$col] ?? '', 5000, $col);
                }
            }
            if (array_key_exists('follow_up_date', $data)) {
                $row['follow_up_date'] = !empty($data['follow_up_date']) ? $data['follow_up_date'] : null;
            }
            if (array_key_exists('department_id', $data)) {
                $row['department_id'] = (int) $data['department_id'] ?: null;
            }
            if (array_key_exists('visit_type', $data)) {
                $row['visit_type'] = $this->normalizeType($data['visit_type']);
            }
            $billing = $this->billingUpdateRow($existing, $data);
            if ($billing) {
                $row = array_merge($row, $billing);
            }
            if ($row) {
                DB::update('visits', $row, 'id = ? AND company_id = ?', [$id, Context::companyId()]);
            }
            $this->syncExaminationFindings($id, $data);
            AuditService::log('UPDATE', 'visit', $id, $existing, $data);
            return $this->get($id);
        });
    }

    public function complete(int $id, array $data = []): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($id, $data) {
            $existing = $this->findRaw($id);
            if ($existing['status'] !== 'in_consultation') {
                throw new AppException('This consultation is already ' . $existing['status'], 422);
            }
            if ($data) {
                $this->update($id, $data);
                $existing = $this->findRaw($id);
            }
            $this->postConsultationCharge($existing, $data);
            DB::update('visits', ['status' => 'completed'], 'id = ? AND company_id = ?', [$id, Context::companyId()]);
            if (!empty($existing['appointment_id'])) {
                DB::update('appointments', [
                    'status' => 'completed',
                    'completed_at' => date('Y-m-d H:i:s'),
                ], 'id = ? AND company_id = ?', [(int) $existing['appointment_id'], Context::companyId()]);
            }
            AuditService::log('UPDATE', 'visit', $id, ['status' => $existing['status']], ['status' => 'completed']);
            return $this->get($id);
        });
    }

    public function cancel(int $id): array
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        DB::update('visits', ['status' => 'cancelled'], 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        AuditService::log('UPDATE', 'visit', $id, ['status' => $existing['status']], ['status' => 'cancelled']);
        return $this->get($id);
    }

    public function addVitals(int $visitId, array $data): array
    {
        ClinicService::ensureSchema();
        $this->findRaw($visitId);
        $id = DB::insert('visit_vitals', [
            'company_id' => Context::companyId(),
            'visit_id' => $visitId,
            'temperature' => $this->num($data['temperature'] ?? null),
            'blood_pressure' => trim((string) ($data['blood_pressure'] ?? '')) ?: null,
            'pulse' => $this->intOrNull($data['pulse'] ?? null),
            'respiratory_rate' => $this->intOrNull($data['respiratory_rate'] ?? null),
            'oxygen_saturation' => $this->num($data['oxygen_saturation'] ?? null),
            'weight' => $this->num($data['weight'] ?? null),
            'height' => $this->num($data['height'] ?? null),
            'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
            'recorded_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'visit_vitals', $id, null, ['visit_id' => $visitId]);
        return DB::fetch('SELECT * FROM visit_vitals WHERE id = ?', [$id]);
    }

    public function addDiagnosis(int $visitId, array $data): array
    {
        ClinicService::ensureSchema();
        $visit = $this->findRaw($visitId);
        $description = trim((string) ($data['description'] ?? ''));
        if ($description === '') {
            throw new AppException('Enter the diagnosis', 422);
        }
        $type = in_array($data['diagnosis_type'] ?? '', ['primary', 'secondary', 'differential'], true)
            ? $data['diagnosis_type'] : 'primary';
        $id = DB::insert('diagnoses', [
            'company_id' => Context::companyId(),
            'patient_id' => (int) $visit['patient_id'],
            'visit_id' => $visitId,
            'doctor_id' => !empty($visit['doctor_id']) ? (int) $visit['doctor_id'] : null,
            'icd_code' => trim((string) ($data['icd_code'] ?? '')) ?: null,
            'description' => $description,
            'diagnosis_type' => $type,
            'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
            'created_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'diagnosis', $id, null, ['visit_id' => $visitId, 'description' => $description]);
        return DB::fetch('SELECT * FROM diagnoses WHERE id = ?', [$id]);
    }

    public function deleteDiagnosis(int $visitId, int $id): void
    {
        ClinicService::ensureSchema();
        DB::execute(
            'DELETE FROM diagnoses WHERE id = ? AND visit_id = ? AND company_id = ?',
            [$id, $visitId, Context::companyId()]
        );
        AuditService::log('DELETE', 'diagnosis', $id);
    }

    private function findRaw(int $id): array
    {
        $row = DB::fetch('SELECT * FROM visits WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Visit not found', 404);
        }
        return $row;
    }

    private function assertPatient(int $id): void
    {
        if ($id <= 0 || !DB::fetch('SELECT id FROM patients WHERE id = ? AND company_id = ?', [$id, Context::companyId()])) {
            throw new AppException('Select a patient', 422);
        }
    }

    private function assertDoctor(int $id): void
    {
        if (!DB::fetch('SELECT id FROM doctors WHERE id = ? AND company_id = ? AND archived_at IS NULL', [$id, Context::companyId()])) {
            throw new AppException('Doctor not found', 422);
        }
    }

    private function normalizeType(string $type): string
    {
        return in_array($type, ['opd', 'emergency', 'follow_up', 'inpatient'], true) ? $type : 'opd';
    }

    /**
     * One complaint field. Clients may still send the retired `symptoms` key;
     * its text is folded into the complaint instead of being thrown away.
     */
    private function complaintFrom(array $data): ?string
    {
        $chief = $this->text($data['chief_complaint'] ?? '', 2000, 'chief_complaint');
        $legacy = array_key_exists('symptoms', $data)
            ? $this->text($data['symptoms'] ?? '', 2000, 'symptoms')
            : null;
        return $this->mergeComplaint($chief, $legacy);
    }

    /** Join the old symptoms text into the complaint once, without duplicates. */
    private function mergeComplaint(?string $chief, ?string $symptoms): ?string
    {
        $chief = trim((string) $chief);
        $symptoms = trim((string) $symptoms);
        if ($symptoms === '') {
            return $chief !== '' ? $chief : null;
        }
        if ($chief === '') {
            return $symptoms;
        }
        $hay = mb_strtolower($chief, 'UTF-8');
        if (mb_strpos($hay, mb_strtolower($symptoms, 'UTF-8')) !== false) {
            return $chief;
        }
        $missing = [];
        foreach (preg_split('/[;,]+/', $symptoms) ?: [] as $part) {
            $part = trim($part);
            if ($part !== '' && mb_strpos($hay, mb_strtolower($part, 'UTF-8')) === false) {
                $missing[] = $part;
            }
        }
        if (!$missing) {
            return $chief;
        }
        return rtrim($chief, " \t\n\r\0\x0B.;,") . '; ' . implode(', ', $missing);
    }

    private function text($value, int $max, string $field): ?string
    {
        if (is_array($value) || is_object($value)) {
            throw new AppException('Invalid ' . str_replace('_', ' ', $field) . ' value', 422, [
                $field => 'Invalid value',
            ]);
        }
        $text = trim((string) $value);
        if ($text === '') {
            return null;
        }
        if (mb_strlen($text, 'UTF-8') > $max) {
            $label = ucfirst(str_replace('_', ' ', $field));
            throw new AppException($label . ' is too long (max ' . $max . ' characters)', 422, [
                $field => 'Max ' . $max . ' characters',
            ]);
        }
        return $text;
    }

    /** Only touch the selection when the request actually carries it. */
    private function syncExaminationFindings(int $visitId, array $data, bool $always = false): void
    {
        $hasIds = array_key_exists('examination_finding_ids', $data);
        $hasNames = array_key_exists('examination_findings', $data);
        if (!$always && !$hasIds && !$hasNames) {
            return;
        }
        (new ClinicalFindingService())->syncVisit(
            $visitId,
            $data['examination_finding_ids'] ?? [],
            $data['examination_findings'] ?? []
        );
    }

    private function num($value): ?float
    {
        return ($value === null || $value === '') ? null : Money::round((float) $value);
    }

    private function intOrNull($value): ?int
    {
        return ($value === null || $value === '') ? null : (int) $value;
    }

    private function normalizeBillingFields(array $data, float $fee): array
    {
        // Fee money is owed to the clinic: default ON whenever a fee is set.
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
            'charge_consultation' => $charge ? 1 : 0,
            'consultation_discount' => $discount,
        ];
    }

    /** Billing fields may change only before an invoice exists. */
    private function billingUpdateRow(array $existing, array $data): array
    {
        if (!empty($existing['sales_invoice_id'])) {
            if (array_key_exists('charge_consultation', $data)
                || array_key_exists('consultation_fee', $data)
                || array_key_exists('consultation_discount', $data)) {
                throw new AppException('Consultation fee was already invoiced — adjust it on the sales invoice', 422);
            }
            return [];
        }
        $row = [];
        if (array_key_exists('consultation_fee', $data) && $data['consultation_fee'] !== '' && $data['consultation_fee'] !== null) {
            $row['consultation_fee'] = Money::round((float) $data['consultation_fee']);
        }
        $fee = (float) ($row['consultation_fee'] ?? $existing['consultation_fee'] ?? 0);
        $hasBilling = array_key_exists('charge_consultation', $data)
            || array_key_exists('consultation_discount', $data)
            || isset($row['consultation_fee']);
        if (!$hasBilling) {
            return $row;
        }
        $norm = $this->normalizeBillingFields(array_merge($existing, $data, $row), $fee);
        return array_merge($row, $norm);
    }

    /**
     * Collect the rest of a consultation invoice that was raised at booking.
     *
     * Every number comes from the invoice, never from the visit: the counter
     * agrees with the document the patient already holds.
     */
    private function settleLinkedInvoice(array $visit, array $data): void
    {
        $methodId = (int) ($data['payment_method_id'] ?? 0);
        if ($methodId <= 0) {
            return;
        }
        $cid = Context::companyId();
        $inv = DB::fetch(
            'SELECT id, invoice_no, invoice_date, status, total_amount, paid_amount
             FROM sales_invoices WHERE id = ? AND company_id = ?',
            [(int) $visit['sales_invoice_id'], $cid]
        );
        if (!$inv || !in_array((string) $inv['status'], ['posted', 'partial'], true)) {
            return;
        }
        $due = Money::round((float) $inv['total_amount'] - (float) $inv['paid_amount']);
        if ($due <= 0.0001) {
            return;
        }
        $amount = array_key_exists('payment_amount', $data) && $data['payment_amount'] !== '' && $data['payment_amount'] !== null
            ? Money::round((float) $data['payment_amount'])
            : $due;
        if ($amount <= 0) {
            return;
        }
        if ($amount > $due + 0.0001) {
            throw new AppException('Payment cannot exceed the consultation balance of ' . $due, 422);
        }
        $customerId = ClinicService::patientCustomerId((int) $visit['patient_id']);
        $doctorName = '';
        if (!empty($visit['doctor_id'])) {
            $doc = DB::fetch('SELECT full_name FROM doctors WHERE id = ? AND company_id = ?', [(int) $visit['doctor_id'], $cid]);
            $doctorName = trim((string) ($doc['full_name'] ?? ''));
        }
        $label = trim('Consultation ' . ($visit['visit_no'] ?? '') . ($doctorName !== '' ? ' — ' . $doctorName : ''));
        $pay = [
            'branch_id' => (int) $visit['branch_id'],
            'party_type' => 'customer',
            'customer_id' => $customerId,
            'payment_method_id' => $methodId,
            'amount' => $amount,
            'payment_date' => (string) ($inv['invoice_date'] ?? date('Y-m-d')),
            'allocations' => [['invoice_id' => (int) $inv['id'], 'amount' => $amount]],
            'notes' => $label,
            'purpose' => 'consultation',
        ];
        if (!empty($data['money_account_id'])) {
            $pay['money_account_id'] = (int) $data['money_account_id'];
        }
        $this->payments->createAndPost($pay);
    }

    private function postConsultationCharge(array $visit, array $data): void
    {
        if (empty($visit['charge_consultation'])) {
            return;
        }
        if (!empty($visit['sales_invoice_id'])) {
            // The booking already raised this invoice (paid at the counter or
            // still owed). Do not bill the fee twice — only collect what is left.
            $this->settleLinkedInvoice($visit, $data);
            return;
        }
        $fee = (float) ($visit['consultation_fee'] ?? 0);
        $disc = (float) ($visit['consultation_discount'] ?? 0);
        $net = Money::round(max(0, $fee - $disc));
        if ($net <= 0) {
            return;
        }
        $patient = DB::fetch(
            'SELECT id, customer_id, full_name FROM patients WHERE id = ? AND company_id = ?',
            [(int) $visit['patient_id'], Context::companyId()]
        );
        if (!$patient) {
            throw new AppException('Patient not found', 422);
        }
        $customerId = (int) ($patient['customer_id'] ?? 0);
        if ($customerId <= 0) {
            throw new AppException(
                'This patient has no billing account — open the patient record and save once, or link a customer, before charging the consultation fee.',
                422
            );
        }
        $cid = Context::companyId();
        $productId = ClinicService::consultationProductId($cid);
        $product = DB::fetch('SELECT unit_id FROM products WHERE id = ?', [$productId]);
        $doctorName = '';
        if (!empty($visit['doctor_id'])) {
            $doc = DB::fetch('SELECT full_name FROM doctors WHERE id = ? AND company_id = ?', [(int) $visit['doctor_id'], $cid]);
            $doctorName = trim((string) ($doc['full_name'] ?? ''));
        }
        // The document says what the money is for: "Consultation VIS-00001 — Dr ali".
        $consultLabel = trim('Consultation ' . ($visit['visit_no'] ?? '') . ($doctorName !== '' ? ' — ' . $doctorName : ''));
        $invoice = $this->sales->createInvoice([
            'branch_id' => (int) $visit['branch_id'],
            'customer_id' => $customerId,
            'date' => $visit['visit_date'] ?? date('Y-m-d'),
            'invoice_type' => 'standard',
            'notes' => $consultLabel,
            // Invoice discounts are document-level in SalesService (line-level
            // discount_amount is ignored), so a booked discount has to sit on
            // the header or the patient is billed the full fee.
            'discount_amount' => Money::round($disc),
            'items' => [[
                'product_id' => $productId,
                'unit_id' => (int) ($product['unit_id'] ?? 0),
                'quantity' => 1,
                'unit_price' => Money::round($fee),
            ]],
        ]);
        $invoiceId = (int) $invoice['id'];
        $posted = $this->sales->postInvoice($invoiceId, false);
        DB::update('visits', ['sales_invoice_id' => $invoiceId], 'id = ? AND company_id = ?', [(int) $visit['id'], $cid]);

        $methodId = (int) ($data['payment_method_id'] ?? 0);
        $payAmount = array_key_exists('payment_amount', $data) && $data['payment_amount'] !== '' && $data['payment_amount'] !== null
            ? Money::round((float) $data['payment_amount'])
            : 0.0;
        if ($methodId > 0 && $payAmount <= 0) {
            $payAmount = Money::round((float) $posted['total_amount']);
        }
        if ($methodId > 0 && $payAmount > 0) {
            if ($payAmount > (float) $posted['total_amount'] + 0.0001) {
                throw new AppException('Payment cannot exceed the consultation total', 422);
            }
            $pay = [
                'branch_id' => (int) $visit['branch_id'],
                'party_type' => 'customer',
                'customer_id' => $customerId,
                'payment_method_id' => $methodId,
                'amount' => $payAmount,
                'payment_date' => $posted['invoice_date'],
                'allocations' => [['invoice_id' => $invoiceId, 'amount' => $payAmount]],
                'notes' => $consultLabel,
                'purpose' => 'consultation',
            ];
            if (!empty($data['money_account_id'])) {
                $pay['money_account_id'] = (int) $data['money_account_id'];
            }
            $this->payments->createAndPost($pay);
        }
    }
}
