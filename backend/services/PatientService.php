<?php

/**
 * Patients, allergies, medical history and doctor profiles.
 *
 * Patients are registered as real rows in `patients`. A linked ERP
 * `customer` row is created/linked on demand so pharmacy dispensing can
 * reuse the existing sales + accounting pipeline without duplicating it.
 */
class PatientService
{
    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        if (empty($q['lookup']) && (int) ($q['page'] ?? 1) === 1) {
            $this->backfillCustomersWithoutPatients(40);
        }
        $where = ['p.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], ['active', 'inactive'], true)) {
            $where[] = 'p.status = ?';
            $params[] = $q['status'];
        }
        if (empty($q['include_archived'])) {
            $where[] = 'p.archived_at IS NULL';
        }
        // "mine" scope: a doctor only sees the patients they actually ordered
        // for / consulted; admins, reception and laboratory staff keep the full
        // list so walk-ins can still be registered and billed.
        if (!empty($q['mine'])) {
            $doctorId = DoctorService::idForUser(Context::userId());
            if ($doctorId) {
                $where[] = '(EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.id AND a.doctor_id = ?)
                          OR EXISTS (SELECT 1 FROM visits v WHERE v.patient_id = p.id AND v.doctor_id = ?)
                          OR EXISTS (SELECT 1 FROM lab_orders lo WHERE lo.patient_id = p.id AND lo.doctor_id = ?)
                          OR EXISTS (SELECT 1 FROM prescriptions pr WHERE pr.patient_id = p.id AND pr.doctor_id = ?))';
                array_push($params, $doctorId, $doctorId, $doctorId, $doctorId);
            }
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(p.full_name LIKE ? OR p.mrn LIKE ? OR p.phone LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like, $like);
        }
        if (!empty($q['customer_id'])) {
            $where[] = 'p.customer_id = ?';
            $params[] = (int) $q['customer_id'];
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(500, max(10, (int) ($q['per_page'] ?? 25)));
        $fromJoin = 'FROM patients p LEFT JOIN customers c ON c.id = p.customer_id';
        $total = (int) (DB::fetch('SELECT COUNT(*) c ' . $fromJoin . ' WHERE ' . $sqlWhere, $params)['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT p.*, c.code AS customer_code, c.name AS customer_name,
                    COALESCE(c.current_balance, 0) AS balance
             FROM patients p
             LEFT JOIN customers c ON c.id = p.customer_id
             WHERE ' . $sqlWhere . '
             ORDER BY p.id DESC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        foreach ($rows as &$row) {
            $row['age'] = self::age($row['date_of_birth'] ?? null);
            $row['balance'] = Money::round((float) ($row['balance'] ?? 0));
        }
        unset($row);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT p.*, c.code AS customer_code
             FROM patients p
             LEFT JOIN customers c ON c.id = p.customer_id
             WHERE p.id = ? AND p.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Patient not found', 404);
        }
        $row['age'] = self::age($row['date_of_birth'] ?? null);
        $row['allergies'] = DB::fetchAll(
            'SELECT * FROM patient_allergies WHERE patient_id = ? AND company_id = ? ORDER BY id DESC',
            [$id, Context::companyId()]
        );
        $row['history'] = DB::fetchAll(
            'SELECT * FROM patient_medical_history WHERE patient_id = ? AND company_id = ? ORDER BY id DESC',
            [$id, Context::companyId()]
        );
        $row['appointments'] = DB::fetchAll(
            'SELECT a.*, d.full_name AS doctor_name
             FROM appointments a
             LEFT JOIN doctors d ON d.id = a.doctor_id
             WHERE a.patient_id = ? AND a.company_id = ?
             ORDER BY a.id DESC LIMIT 100',
            [$id, Context::companyId()]
        );
        $row['visits'] = DB::fetchAll(
            'SELECT v.*, d.full_name AS doctor_name
             FROM visits v
             LEFT JOIN doctors d ON d.id = v.doctor_id
             WHERE v.patient_id = ? AND v.company_id = ?
             ORDER BY v.id DESC LIMIT 100',
            [$id, Context::companyId()]
        );
        $row['diagnoses'] = DB::fetchAll(
            'SELECT * FROM diagnoses WHERE patient_id = ? AND company_id = ? ORDER BY id DESC LIMIT 100',
            [$id, Context::companyId()]
        );
        $row['prescriptions'] = DB::fetchAll(
            'SELECT r.*, d.full_name AS doctor_name,
                    (SELECT COUNT(*) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS item_count
             FROM prescriptions r
             LEFT JOIN doctors d ON d.id = r.doctor_id
             WHERE r.patient_id = ? AND r.company_id = ?
             ORDER BY r.id DESC LIMIT 100',
            [$id, Context::companyId()]
        );
        $row['lab_orders'] = DB::fetchAll(
            'SELECT o.*, d.full_name AS doctor_name,
                    (SELECT COUNT(*) FROM lab_order_items li WHERE li.lab_order_id = o.id) AS test_count
             FROM lab_orders o
             LEFT JOIN doctors d ON d.id = o.doctor_id
             WHERE o.patient_id = ? AND o.company_id = ?
             ORDER BY o.id DESC LIMIT 100',
            [$id, Context::companyId()]
        );
        if (!empty($row['customer_id'])) {
            $row['invoices'] = DB::fetchAll(
                'SELECT id, invoice_no, invoice_date, status, total_amount, paid_amount
                 FROM sales_invoices WHERE customer_id = ? ORDER BY id DESC LIMIT 100',
                [(int) $row['customer_id']]
            );
            $purposeCol = PaymentService::purposeColumnReady() ? ', p.purpose' : '';
            $row['payments'] = DB::fetchAll(
                'SELECT p.id, p.payment_no, p.payment_date, p.amount, p.status, p.direction' . $purposeCol . ', pm.name AS method_name
                 FROM payments p
                 LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
                 WHERE p.customer_id = ? ORDER BY p.id DESC LIMIT 100',
                [(int) $row['customer_id']]
            );
        } else {
            $row['invoices'] = [];
            $row['payments'] = [];
        }
        $row['financial_summary'] = $this->financialSummary($row);
        $row['ledger'] = $this->buildLedger($row);
        return $row;
    }

    private function invoiceAffectsPatientBalance(string $status): bool
    {
        return in_array(strtolower($status), ['posted', 'partial', 'paid'], true);
    }

    /** Billed / paid / balance for the patient profile dashboard. */
    private function financialSummary(array $row): array
    {
        $billed = 0.0;
        foreach ($row['invoices'] ?? [] as $inv) {
            if (!$this->invoiceAffectsPatientBalance((string) ($inv['status'] ?? ''))) {
                continue;
            }
            $billed += (float) ($inv['total_amount'] ?? 0);
        }
        foreach ($row['lab_orders'] ?? [] as $lo) {
            $st = strtolower((string) ($lo['status'] ?? ''));
            if (in_array($st, ['void', 'cancelled', 'draft'], true)) {
                continue;
            }
            $billed += (float) ($lo['total_amount'] ?? 0);
        }
        $paid = 0.0;
        $payRows = $row['payments'] ?? [];
        if ($payRows) {
            foreach ($payRows as $pay) {
                if (($pay['direction'] ?? 'in') !== 'in') {
                    continue;
                }
                if (strtolower((string) ($pay['status'] ?? '')) !== 'posted') {
                    continue;
                }
                $paid += (float) ($pay['amount'] ?? 0);
            }
            foreach ($row['invoices'] ?? [] as $inv) {
                if (!$this->invoiceAffectsPatientBalance((string) ($inv['status'] ?? ''))) {
                    continue;
                }
                $cashOnInv = (float) ($inv['paid_amount'] ?? 0);
                if ($cashOnInv <= 0.0001) {
                    continue;
                }
                $hasPayAlloc = DB::fetch(
                    'SELECT 1 FROM payment_allocations pa
                     INNER JOIN payments p ON p.id = pa.payment_id AND p.status = "posted"
                     WHERE pa.sales_invoice_id = ? LIMIT 1',
                    [(int) $inv['id']]
                );
                if (!$hasPayAlloc) {
                    $paid += $cashOnInv;
                }
            }
        } else {
            foreach ($row['invoices'] ?? [] as $inv) {
                if (!$this->invoiceAffectsPatientBalance((string) ($inv['status'] ?? ''))) {
                    continue;
                }
                $paid += (float) ($inv['paid_amount'] ?? 0);
            }
        }
        $billed = Money::round($billed);
        $paid = Money::round($paid);
        $outstanding = Money::round(max(0, $billed - $paid));

        return [
            'total_billed' => $billed,
            'total_paid' => $paid,
            'outstanding' => $outstanding,
        ];
    }

    /** Chronological ledger rows (oldest first) with running balance. */
    private function buildLedger(array $row): array
    {
        $entries = [];
        foreach ($row['invoices'] ?? [] as $inv) {
            $st = (string) ($inv['status'] ?? '');
            if (!$this->invoiceAffectsPatientBalance($st)) {
                continue;
            }
            $entries[] = [
                'at' => ($inv['invoice_date'] ?? '') . ' 00:00:00',
                'type' => 'invoice',
                'label' => 'Invoice',
                'ref' => $inv['invoice_no'] ?? '',
                'description' => 'Sales invoice',
                'charged' => (float) ($inv['total_amount'] ?? 0),
                'paid' => 0.0,
                'entity' => 'invoice',
                'entity_id' => (int) ($inv['id'] ?? 0),
                'status' => $st,
            ];
        }
        foreach ($row['lab_orders'] ?? [] as $lo) {
            $entries[] = [
                'at' => ($lo['order_date'] ?? '') . ' 00:00:00',
                'type' => 'lab',
                'label' => 'Lab order',
                'ref' => $lo['order_no'] ?? '',
                'description' => 'Laboratory tests',
                'charged' => (float) ($lo['total_amount'] ?? 0),
                'paid' => 0.0,
                'entity' => 'lab_order',
                'entity_id' => (int) ($lo['id'] ?? 0),
                'status' => $lo['status'] ?? '',
            ];
        }
        foreach ($row['payments'] ?? [] as $pay) {
            if (($pay['direction'] ?? 'in') !== 'in') {
                continue;
            }
            if (strtolower((string) ($pay['status'] ?? '')) !== 'posted') {
                continue;
            }
            $purposeText = PaymentService::purposeLabel($pay['purpose'] ?? null);
            $entries[] = [
                'at' => ($pay['payment_date'] ?? '') . ' 00:00:00',
                'type' => 'payment',
                'label' => 'Payment',
                'ref' => $pay['payment_no'] ?? '',
                'description' => trim(($purposeText !== '' ? $purposeText . ' · ' : '')
                    . (string) ($pay['method_name'] ?? 'Payment received')),
                'charged' => 0.0,
                'paid' => (float) ($pay['amount'] ?? 0),
                'entity' => 'payment',
                'entity_id' => (int) ($pay['id'] ?? 0),
                'status' => $pay['status'] ?? '',
            ];
        }
        usort($entries, static fn ($a, $b) => strcmp((string) $a['at'], (string) $b['at']));
        $balance = 0.0;
        foreach ($entries as &$e) {
            $balance += (float) $e['charged'] - (float) $e['paid'];
            $e['balance'] = Money::round($balance);
            $e['charged'] = Money::round((float) $e['charged']);
            $e['paid'] = Money::round((float) $e['paid']);
        }
        unset($e);

        return $entries;
    }

    public function create(array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $name = trim((string) ($data['full_name'] ?? ''));
            if ($name === '') {
                throw new AppException('Enter the patient name', 422);
            }
            $mrn = trim((string) ($data['mrn'] ?? ''));
            if ($mrn === '') {
                $mrn = DocumentNumber::next($cid, 'MRN', 'PAT-');
            }
            $this->assertUniqueMrn($cid, $mrn);
            $row = $this->fillable($data);
            $row['company_id'] = $cid;
            $row['mrn'] = $mrn;
            $row['full_name'] = $name;
            $row['registered_at'] = date('Y-m-d H:i:s');
            $row['created_by'] = Context::userId();
            $row['customer_id'] = $this->ensureCustomer($data, $name);
            $id = DB::insert('patients', $row);
            AuditService::log('CREATE', 'patient', $id, null, ['mrn' => $mrn, 'full_name' => $name]);
            return $this->get($id);
        });
    }

    public function update(int $id, array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($id, $data) {
            $cid = Context::companyId();
            $existing = $this->findRaw($id);
            if (array_key_exists('mrn', $data)) {
                $mrn = trim((string) $data['mrn']);
                if ($mrn === '') {
                    throw new AppException('MRN cannot be empty', 422);
                }
                $this->assertUniqueMrn($cid, $mrn, $id);
            }
            if (array_key_exists('full_name', $data) && trim((string) $data['full_name']) === '') {
                throw new AppException('Enter the patient name', 422);
            }
            $row = $this->fillable($data);
            if ($row) {
                DB::update('patients', $row, 'id = ? AND company_id = ?', [$id, $cid]);
            }
            $this->syncCustomer($existing, array_merge($existing, $data));
            AuditService::log('UPDATE', 'patient', $id, $existing, $data);
            return $this->get($id);
        });
    }

    public function delete(int $id): void
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        DB::update('patients', ['archived_at' => date('Y-m-d H:i:s')], 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        AuditService::log('DELETE', 'patient', $id, $existing, null);
    }

    // ---- allergies -------------------------------------------------

    public function addAllergy(int $patientId, array $data): array
    {
        ClinicService::ensureSchema();
        $this->findRaw($patientId);
        $allergen = trim((string) ($data['allergen'] ?? ''));
        if ($allergen === '') {
            throw new AppException('Enter the allergen', 422);
        }
        $severity = in_array($data['severity'] ?? '', ['mild', 'moderate', 'severe'], true) ? $data['severity'] : 'mild';
        $id = DB::insert('patient_allergies', [
            'company_id' => Context::companyId(),
            'patient_id' => $patientId,
            'allergen' => $allergen,
            'reaction' => trim((string) ($data['reaction'] ?? '')) ?: null,
            'severity' => $severity,
            'recorded_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'patient_allergy', $id, null, ['patient_id' => $patientId, 'allergen' => $allergen]);
        return DB::fetch('SELECT * FROM patient_allergies WHERE id = ?', [$id]);
    }

    public function deleteAllergy(int $patientId, int $id): void
    {
        ClinicService::ensureSchema();
        DB::execute(
            'DELETE FROM patient_allergies WHERE id = ? AND patient_id = ? AND company_id = ?',
            [$id, $patientId, Context::companyId()]
        );
        AuditService::log('DELETE', 'patient_allergy', $id);
    }

    // ---- medical history -------------------------------------------

    public function addHistory(int $patientId, array $data): array
    {
        ClinicService::ensureSchema();
        $this->findRaw($patientId);
        $condition = trim((string) ($data['condition_name'] ?? ''));
        if ($condition === '') {
            throw new AppException('Enter the condition', 422);
        }
        $status = ($data['status'] ?? 'active') === 'resolved' ? 'resolved' : 'active';
        $id = DB::insert('patient_medical_history', [
            'company_id' => Context::companyId(),
            'patient_id' => $patientId,
            'condition_name' => $condition,
            'details' => trim((string) ($data['details'] ?? '')) ?: null,
            'since_date' => !empty($data['since_date']) ? $data['since_date'] : null,
            'status' => $status,
            'recorded_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'patient_history', $id, null, ['patient_id' => $patientId, 'condition' => $condition]);
        return DB::fetch('SELECT * FROM patient_medical_history WHERE id = ?', [$id]);
    }

    public function deleteHistory(int $patientId, int $id): void
    {
        ClinicService::ensureSchema();
        DB::execute(
            'DELETE FROM patient_medical_history WHERE id = ? AND patient_id = ? AND company_id = ?',
            [$id, $patientId, Context::companyId()]
        );
        AuditService::log('DELETE', 'patient_history', $id);
    }

    // ---- helpers ---------------------------------------------------

    public static function age(?string $dob): ?int
    {
        if (!$dob) {
            return null;
        }
        try {
            $d = new DateTime($dob);
        } catch (Throwable $e) {
            return null;
        }
        return $d->diff(new DateTime('today'))->y;
    }

    private function findRaw(int $id): array
    {
        $row = DB::fetch('SELECT * FROM patients WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Patient not found', 404);
        }
        return $row;
    }

    private function fillable(array $data): array
    {
        $cols = [
            'mrn', 'full_name', 'phone', 'gender', 'date_of_birth', 'blood_group',
            'address', 'city', 'emergency_contact_name', 'emergency_contact_phone',
            'document_type', 'document_no', 'status', 'notes',
        ];
        $out = [];
        foreach ($cols as $col) {
            if (!array_key_exists($col, $data)) {
                continue;
            }
            $value = $data[$col];
            $out[$col] = ($value === '' ? null : $value);
        }
        if (array_key_exists('gender', $out) && $out['gender'] !== null && !in_array($out['gender'], ['male', 'female', 'other'], true)) {
            $out['gender'] = null;
        }
        if (array_key_exists('document_type', $out) && $out['document_type'] !== null && !in_array($out['document_type'], ['passport', 'national_id'], true)) {
            $out['document_type'] = null;
        }
        if (array_key_exists('status', $out) && !in_array($out['status'], ['active', 'inactive'], true)) {
            $out['status'] = 'active';
        }
        return $out;
    }

    private function assertUniqueMrn(int $cid, string $mrn, ?int $ignoreId = null): void
    {
        $sql = 'SELECT id FROM patients WHERE company_id = ? AND mrn = ?';
        $params = [$cid, $mrn];
        if ($ignoreId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreId;
        }
        if (DB::fetch($sql, $params)) {
            throw new AppException('This MRN is already used', 422);
        }
    }

    /**
     * Sales / AR creates rows in `customers` first. Mirror them here so #/patients
     * is the single register (skip system walk-in billing account).
     */
    public function ensurePatientForCustomer(int $customerId): int
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $existing = DB::fetch(
            'SELECT id FROM patients WHERE company_id = ? AND customer_id = ? AND archived_at IS NULL',
            [$cid, $customerId]
        );
        if ($existing) {
            return (int) $existing['id'];
        }
        $cust = DB::fetch(
            'SELECT * FROM customers WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$customerId, $cid]
        );
        if (!$cust || self::isWalkInCustomerRow($cust)) {
            return 0;
        }
        $name = trim((string) ($cust['name'] ?? ''));
        if ($name === '') {
            return 0;
        }
        $mrn = DocumentNumber::next($cid, 'MRN', 'PAT-');
        $id = DB::insert('patients', [
            'company_id' => $cid,
            'customer_id' => $customerId,
            'mrn' => $mrn,
            'full_name' => $name,
            'phone' => trim((string) ($cust['phone'] ?? '')) ?: null,
            'address' => trim((string) ($cust['address'] ?? '')) ?: null,
            'city' => trim((string) ($cust['city'] ?? '')) ?: null,
            'status' => 'active',
            'registered_at' => date('Y-m-d H:i:s'),
            'created_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'patient', $id, null, ['from_customer' => $customerId, 'mrn' => $mrn]);
        return (int) $id;
    }

    /** @param positive-int $limit */
    private function backfillCustomersWithoutPatients(int $limit): void
    {
        $cid = Context::companyId();
        $orphans = DB::fetchAll(
            'SELECT c.id FROM customers c
             LEFT JOIN patients p ON p.customer_id = c.id AND p.company_id = c.company_id AND p.archived_at IS NULL
             WHERE c.company_id = ? AND c.archived_at IS NULL AND p.id IS NULL
               AND UPPER(TRIM(c.code)) <> ?
             ORDER BY c.id DESC LIMIT ' . max(1, min(100, $limit)),
            [$cid, 'WALK']
        );
        foreach ($orphans as $row) {
            $this->ensurePatientForCustomer((int) $row['id']);
        }
    }

    /** @param array<string, mixed> $cust */
    private static function isWalkInCustomerRow(array $cust): bool
    {
        $code = strtoupper(trim((string) ($cust['code'] ?? '')));
        $name = strtolower(trim((string) ($cust['name'] ?? '')));
        return $code === 'WALK' || preg_match('/^walk[\s-]?in\b/', $name) === 1;
    }

    /**
     * Link (or create) the ERP customer used by pharmacy sales for this patient.
     */
    private function ensureCustomer(array $data, string $name): ?int
    {
        $cid = Context::companyId();
        $customerId = (int) ($data['customer_id'] ?? 0);
        if ($customerId > 0) {
            $row = DB::fetch('SELECT id FROM customers WHERE id = ? AND company_id = ?', [$customerId, $cid]);
            return $row ? $customerId : null;
        }
        $code = DocumentNumber::next($cid, 'CUST', 'C-');
        return (int) DB::insert('customers', [
            'company_id' => $cid,
            'code' => $code,
            'name' => $name,
            'phone' => trim((string) ($data['phone'] ?? '')) ?: null,
            'address' => trim((string) ($data['address'] ?? '')) ?: null,
            'city' => trim((string) ($data['city'] ?? '')) ?: null,
            'credit_limit' => 0,
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);
    }

    private function syncCustomer(array $existing, array $merged): void
    {
        $customerId = (int) ($existing['customer_id'] ?? 0);
        if ($customerId <= 0) {
            return;
        }
        DB::update('customers', [
            'name' => trim((string) ($merged['full_name'] ?? $existing['full_name'])),
            'phone' => trim((string) ($merged['phone'] ?? '')) ?: null,
            'address' => trim((string) ($merged['address'] ?? '')) ?: null,
            'city' => trim((string) ($merged['city'] ?? '')) ?: null,
        ], 'id = ?', [$customerId]);
    }
}