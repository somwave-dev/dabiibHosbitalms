<?php

/**
 * Prescriptions. A doctor writes a prescription against a patient (and usually
 * a visit); items reference real inventory products. The pharmacy queue and
 * dispensing live in PharmacyService.
 */
class PrescriptionService
{
    public const STATUSES = ['pending', 'partially_dispensed', 'dispensed', 'completed', 'cancelled'];

    /** Doctor may list a medicine without qty; pharmacy dispenses up to stock. */
    public const OPEN_LINE_QUANTITY = 999999.0;

    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['r.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], self::STATUSES, true)) {
            $where[] = 'r.status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['doctor_id'])) {
            $where[] = 'r.doctor_id = ?';
            $params[] = (int) $q['doctor_id'];
        }
        if (!empty($q['patient_id'])) {
            $where[] = 'r.patient_id = ?';
            $params[] = (int) $q['patient_id'];
        }
        if (($q['range'] ?? '') === 'active') {
            $where[] = "r.status IN ('pending','partially_dispensed')";
        }
        if (!empty($q['from']) && !empty($q['to'])) {
            $where[] = 'r.prescription_date BETWEEN ? AND ?';
            $params[] = $q['from'];
            $params[] = $q['to'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(r.prescription_no LIKE ? OR p.full_name LIKE ? OR p.mrn LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $offset = ($page - 1) * $per;

        // Money side of the prescription: the pharmacy raises a posted sales
        // invoice when it dispenses, the cashier's "Sales draft invoice" leaves a
        // draft behind. Both live in sales_invoices, so the list can show Paid /
        // Partial / Unpaid next to the dispensing status without a second call.
        $inner = 'SELECT r.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    d.full_name AS doctor_name,
                    (SELECT COUNT(*) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS item_count,
                    (SELECT COALESCE(SUM(ri.quantity),0) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS total_qty,
                    (SELECT COALESCE(SUM(ri.dispensed_quantity),0) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS dispensed_qty,
                    si.id AS sale_invoice_id,
                    si.invoice_no AS sale_invoice_no,
                    si.status AS sale_status,
                    si.total_amount AS sale_total,
                    si.paid_amount AS sale_paid,
                    si.invoice_date AS sale_invoice_date,
                    si.due_date AS sale_due_date,
                    CASE WHEN disp.inv_id IS NULL THEN 0 ELSE 1 END AS sale_from_dispensing
             FROM prescriptions r
             JOIN patients p ON p.id = r.patient_id
             LEFT JOIN doctors d ON d.id = r.doctor_id
             LEFT JOIN (
                 SELECT pd.prescription_id, MAX(si2.id) AS inv_id
                 FROM pharmacy_dispensings pd
                 JOIN sales_invoices si2 ON si2.id = pd.sales_invoice_id AND si2.status <> "void"
                 GROUP BY pd.prescription_id
             ) disp ON disp.prescription_id = r.id
             LEFT JOIN sales_invoices si ON si.id = COALESCE(disp.inv_id, r.draft_sales_invoice_id)
             WHERE ' . $sqlWhere;

        // Payment filter (?payment=paid|partial|unpaid|unbilled). Applied on the
        // aliases, so the count and the page use the very same rule.
        $payment = strtolower(trim((string) ($q['payment'] ?? '')));
        $outer = '';
        if ($payment === 'paid') {
            $outer = ' WHERE sale_status IN ("posted","partial","paid") AND sale_total > 0.0001 AND sale_paid + 0.0001 >= sale_total';
        } elseif ($payment === 'partial') {
            $outer = ' WHERE sale_status IN ("posted","partial","paid") AND sale_paid > 0.0001 AND sale_paid + 0.0001 < sale_total';
        } elseif ($payment === 'unpaid') {
            $outer = ' WHERE sale_status IN ("posted","partial") AND sale_total > 0.0001 AND sale_paid <= 0.0001';
        } elseif ($payment === 'unbilled') {
            $outer = ' WHERE sale_invoice_id IS NULL OR sale_status IN ("draft","void")';
        } else {
            $payment = '';
        }

        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM (' . $inner . ') t' . $outer,
            $params
        )['c'] ?? 0);
        $rows = DB::fetchAll(
            'SELECT * FROM (' . $inner . ') t' . $outer . '
             ORDER BY prescription_date DESC, id DESC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per, 'payment' => $payment];
    }

    /**
     * The pharmacy queue only shows prescriptions that still have work to do.
     * A pharmacist must not see every patient in the hospital.
     */
    public function queue(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['r.company_id = ?', "r.status IN ('pending','partially_dispensed')"];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], ['pending', 'partially_dispensed'], true)) {
            $where[] = 'r.status = ?';
            $params[] = $q['status'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(r.prescription_no LIKE ? OR p.full_name LIKE ? OR p.mrn LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM prescriptions r JOIN patients p ON p.id = r.patient_id WHERE ' . $sqlWhere,
            $params
        )['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT r.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    d.full_name AS doctor_name,
                    (SELECT COUNT(*) FROM prescription_items ri WHERE ri.prescription_id = r.id) AS item_count,
                    (SELECT COUNT(*) FROM prescription_items ri
                        WHERE ri.prescription_id = r.id AND ri.dispensed_quantity < ri.quantity) AS open_items
             FROM prescriptions r
             JOIN patients p ON p.id = r.patient_id
             LEFT JOIN doctors d ON d.id = r.doctor_id
             WHERE ' . $sqlWhere . '
             ORDER BY r.prescription_date ASC, r.id ASC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT r.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    p.date_of_birth, p.gender, d.full_name AS doctor_name,
                    v.visit_no, v.diagnosis, v.treatment_plan AS visit_treatment_plan
             FROM prescriptions r
             JOIN patients p ON p.id = r.patient_id
             LEFT JOIN doctors d ON d.id = r.doctor_id
             LEFT JOIN visits v ON v.id = r.visit_id
             WHERE r.id = ? AND r.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Prescription not found', 404);
        }
        $row['age'] = PatientService::age($row['date_of_birth'] ?? null);
        $row['allergies'] = DB::fetchAll(
            'SELECT allergen, severity, reaction FROM patient_allergies WHERE patient_id = ? ORDER BY id DESC',
            [(int) $row['patient_id']]
        );
        $row['items'] = DB::fetchAll(
            'SELECT ri.*, p.name AS product_name, p.sku, p.sale_price, p.track_batch,
                    u.name AS unit_name
             FROM prescription_items ri
             JOIN products p ON p.id = ri.product_id
             LEFT JOIN units u ON u.id = ri.unit_id
             WHERE ri.prescription_id = ?
             ORDER BY ri.id ASC',
            [$id]
        );
        $row['dispensings'] = DB::fetchAll(
            'SELECT id, dispensing_no, dispensing_date, status, total_amount
             FROM pharmacy_dispensings WHERE prescription_id = ? ORDER BY id DESC',
            [$id]
        );
        // Every invoice that carries these medicines: the posted one raised by
        // dispensing, plus any draft the cashier prepared in Sales.
        $row['invoices'] = DB::fetchAll(
            'SELECT si.id, si.invoice_no, si.invoice_date, si.due_date, si.status,
                    si.total_amount, si.paid_amount
             FROM sales_invoices si
             WHERE si.company_id = ?
               AND (si.id = ? OR si.id IN (
                    SELECT pd.sales_invoice_id FROM pharmacy_dispensings pd
                    WHERE pd.prescription_id = ? AND pd.sales_invoice_id IS NOT NULL))
             ORDER BY si.id ASC',
            [Context::companyId(), (int) ($row['draft_sales_invoice_id'] ?? 0), $id]
        );
        // The badge the page shows: the live (posted) bill wins over a draft.
        $billing = null;
        foreach ($row['invoices'] as $inv) {
            if ((string) ($inv['status'] ?? '') === 'void') {
                continue;
            }
            if ($billing === null
                || ((string) ($inv['status'] ?? '') !== 'draft' && (string) ($billing['status'] ?? '') === 'draft')) {
                $billing = $inv;
            }
        }
        $row['billing'] = $billing;
        return $row;
    }

    public function create(array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $patientId = (int) ($data['patient_id'] ?? 0);
            if ($patientId <= 0 || !DB::fetch('SELECT id FROM patients WHERE id = ? AND company_id = ?', [$patientId, $cid])) {
                throw new AppException('Select a patient', 422);
            }
            $items = $data['items'] ?? [];
            if (!is_array($items) || !$items) {
                throw new AppException('Add at least one medicine', 422);
            }
            $doctorId = (int) ($data['doctor_id'] ?? 0) ?: null;
            $visitId = (int) ($data['visit_id'] ?? 0) ?: null;
            if ($visitId) {
                $visit = DB::fetch('SELECT id, doctor_id FROM visits WHERE id = ? AND company_id = ?', [$visitId, $cid]);
                if (!$visit) {
                    throw new AppException('Visit not found', 422);
                }
                if (!$doctorId) {
                    $doctorId = $visit['doctor_id'] ? (int) $visit['doctor_id'] : null;
                }
            }
            $branchId = (int) ($data['branch_id'] ?? Context::branchId());
            if ($branchId <= 0) {
                throw new AppException('Select a branch', 422);
            }
            AuthorizationService::assertBranch($branchId);
            $no = DocumentNumber::next($cid, 'RX', 'RX-');
            $id = DB::insert('prescriptions', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'visit_id' => $visitId,
                'prescription_no' => $no,
                'prescription_date' => !empty($data['prescription_date']) ? $data['prescription_date'] : date('Y-m-d'),
                'status' => 'pending',
                'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
                'created_by' => Context::userId(),
            ]);
            $line = 0;
            foreach ($items as $item) {
                $line++;
                $pid = (int) ($item['product_id'] ?? 0);
                if ($pid <= 0) {
                    throw new AppException('Select a medicine on line ' . $line, 422);
                }
                $product = DB::fetch('SELECT id, unit_id FROM products WHERE id = ? AND company_id = ?', [$pid, $cid]);
                if (!$product) {
                    throw new AppException('Medicine not found on line ' . $line, 422);
                }
                $qty = (float) ($item['quantity'] ?? 0);
                if ($qty <= 0) {
                    $qty = self::OPEN_LINE_QUANTITY;
                }
                DB::insert('prescription_items', [
                    'prescription_id' => $id,
                    'product_id' => $pid,
                    'unit_id' => (int) ($item['unit_id'] ?? 0) ?: ((int) $product['unit_id'] ?: null),
                    'quantity' => Money::round($qty),
                    'dispensed_quantity' => 0,
                    'dose' => trim((string) ($item['dose'] ?? '')) ?: null,
                    'frequency' => trim((string) ($item['frequency'] ?? '')) ?: null,
                    'duration' => trim((string) ($item['duration'] ?? '')) ?: null,
                    'route' => trim((string) ($item['route'] ?? '')) ?: null,
                    'instructions' => trim((string) ($item['instructions'] ?? '')) ?: null,
                    'status' => 'pending',
                ]);
            }
            AuditService::log('CREATE', 'prescription', $id, null, ['prescription_no' => $no, 'patient_id' => $patientId]);
            return $this->get($id);
        });
    }

    /** Branch store used when a sales draft has to issue stock on posting. */
    private function defaultLocationId(int $branchId, int $companyId): ?int
    {
        if ($branchId <= 0 || $companyId <= 0) {
            return null;
        }
        $row = DB::fetch(
            'SELECT id FROM locations WHERE company_id = ? AND branch_id = ? AND is_active = 1
             ORDER BY is_default DESC, id ASC LIMIT 1',
            [$companyId, $branchId]
        );
        return $row ? (int) $row['id'] : null;
    }

    /**
     * Build a draft sales invoice from remaining Rx lines (no stock move until post).
     * Cashier edits in Sales → Invoices, then posts when ready.
     */
    public function createSalesDraft(int $id): array
    {
        ClinicService::ensureSchema();
        AuthorizationService::requirePermission('sales.invoice');
        $raw = $this->findRaw($id);
        if (in_array((string) ($raw['status'] ?? ''), ['cancelled'], true)) {
            throw new AppException('Cancelled prescriptions cannot be invoiced', 422);
        }
        $cid = Context::companyId();
        if (!empty($raw['draft_sales_invoice_id'])) {
            $invRow = DB::fetch(
                'SELECT id, status FROM sales_invoices WHERE id = ? AND company_id = ?',
                [(int) $raw['draft_sales_invoice_id'], $cid]
            );
            if ($invRow && ($invRow['status'] ?? '') === 'draft') {
                $sales = new SalesService();
                return [
                    'invoice_id' => (int) $invRow['id'],
                    'invoice' => $sales->getInvoice((int) $invRow['id']),
                    'reused' => true,
                ];
            }
        }
        $rx = $this->get($id);
        $patient = DB::fetch(
            'SELECT customer_id FROM patients WHERE id = ? AND company_id = ?',
            [(int) $rx['patient_id'], $cid]
        );
        $customerId = (int) ($patient['customer_id'] ?? 0);
        if ($customerId <= 0) {
            throw new AppException(
                'This patient has no billing account — open the patient record and save once, or link a customer, before creating an invoice.',
                422
            );
        }
        $invoiceItems = [];
        $openLines = 0;
        foreach ($rx['items'] as $item) {
            $lineQty = (float) ($item['quantity'] ?? 0);
            $dispensed = (float) ($item['dispensed_quantity'] ?? 0);
            if ($lineQty >= self::OPEN_LINE_QUANTITY - 1) {
                // Open line: the doctor left the quantity to the pharmacy. A
                // dispensing already raised its own invoice, so never bill that
                // twice. An undispensed open line becomes ONE editable unit in
                // the draft; the cashier sets the real quantity before posting.
                if ($dispensed > 0.0001) {
                    continue;
                }
                $remain = 1.0;
                $openLines++;
            } else {
                $remain = $lineQty - $dispensed;
                if ($remain <= 0.0001) {
                    continue;
                }
            }
            $price = (float) ($item['sale_price'] ?? 0);
            $invoiceItems[] = [
                'product_id' => (int) $item['product_id'],
                'unit_id' => (int) ($item['unit_id'] ?? 0) ?: null,
                'quantity' => Money::round($remain),
                'unit_price' => Money::round($price),
            ];
        }
        if (!$invoiceItems) {
            throw new AppException(
                'Every medicine on this prescription is already dispensed and invoiced — open the pharmacy dispensing from the bill to see its sales invoice.',
                422
            );
        }
        $sales = new SalesService();
        $note = 'Prescription ' . ($rx['prescription_no'] ?? '')
            . ($openLines ? ' — open quantities start at 1, edit before posting' : ' — review lines then post');
        $payload = [
            'branch_id' => (int) $rx['branch_id'],
            'customer_id' => $customerId,
            'date' => date('Y-m-d'),
            'invoice_type' => 'standard',
            'notes' => $note,
            'items' => $invoiceItems,
        ];
        // A draft without a store cannot post: posting would have no place to
        // issue the stock from. Use the branch default (pharmacy/main store).
        $locationId = $this->defaultLocationId((int) $rx['branch_id'], $cid);
        if ($locationId !== null) {
            $payload['location_id'] = $locationId;
        }
        $invoice = $sales->createInvoice($payload);
        $invoiceId = (int) $invoice['id'];
        DB::update(
            'prescriptions',
            ['draft_sales_invoice_id' => $invoiceId],
            'id = ? AND company_id = ?',
            [$id, $cid]
        );
        AuditService::log('CREATE', 'prescription', $id, null, [
            'draft_sales_invoice_id' => $invoiceId,
            'prescription_no' => $rx['prescription_no'] ?? '',
        ]);
        return ['invoice_id' => $invoiceId, 'invoice' => $invoice, 'reused' => false];
    }

    public function cancel(int $id): array
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        $dispensed = DB::fetch(
            'SELECT COALESCE(SUM(dispensed_quantity),0) q FROM prescription_items WHERE prescription_id = ?',
            [$id]
        );
        if ((float) ($dispensed['q'] ?? 0) > 0.0001) {
            throw new AppException('Cannot cancel a prescription that has already been dispensed', 422);
        }
        DB::update('prescriptions', ['status' => 'cancelled'], 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        DB::update('prescription_items', ['status' => 'cancelled'], 'prescription_id = ?', [$id]);
        AuditService::log('UPDATE', 'prescription', $id, ['status' => $existing['status']], ['status' => 'cancelled']);
        return $this->get($id);
    }

    /**
     * Recompute a prescription's status from its items' dispensed quantities.
     * Called by PharmacyService after each dispensing.
     */
    public static function refreshStatus(int $id): string
    {
        $items = DB::fetchAll(
            'SELECT quantity, dispensed_quantity FROM prescription_items WHERE prescription_id = ?',
            [$id]
        );
        $allDone = true;
        $anyDone = false;
        foreach ($items as $i) {
            $qty = (float) $i['quantity'];
            $done = (float) $i['dispensed_quantity'];
            if ($done > 0.0001) {
                $anyDone = true;
            }
            if (Money::cmp($done, $qty) < 0) {
                $allDone = false;
            }
        }
        $status = $allDone && $anyDone ? 'completed' : ($anyDone ? 'partially_dispensed' : 'pending');
        DB::update('prescriptions', ['status' => $status], 'id = ?', [$id]);
        foreach ($items as $i) {
            // item-level status mirrored for reporting
        }
        DB::execute(
            "UPDATE prescription_items SET status = CASE
                WHEN dispensed_quantity >= quantity THEN 'dispensed'
                WHEN dispensed_quantity > 0 THEN 'partially_dispensed'
                ELSE status END
             WHERE prescription_id = ?",
            [$id]
        );
        return $status;
    }

    private function findRaw(int $id): array
    {
        $row = DB::fetch('SELECT * FROM prescriptions WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Prescription not found', 404);
        }
        return $row;
    }
}
