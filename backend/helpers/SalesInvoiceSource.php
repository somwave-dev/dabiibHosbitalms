<?php

/**
 * Where did this sales invoice come from?
 *
 * The sales table itself only stores `invoice_type` (standard / pos) and the
 * customer. The real origin of a clinic/pharmacy invoice is recorded by the
 * document that raised it, and there is no single `source` column to add to —
 * so this helper reads the relationships that already exist, in order of
 * authority:
 *
 *   1. pharmacy_dispensings.sales_invoice_id   → the dispensing that billed it
 *      (its prescription supplies the patient, MRN and prescribing doctor)
 *   2. prescriptions.draft_sales_invoice_id    → the prescription sales draft
 *   3. visits.sales_invoice_id                 → a consultation / visit bill
 *   4. the document note written at creation   → legacy invoices whose link was
 *      never stored ("Prescription RX-…", "Pharmacy dispensing … (Rx …)",
 *      "Consultation VIS-…"). The note is an explicit reference written by the
 *      system, never a guess from the customer, amount, number or date.
 *   5. invoices.invoice_type = 'pos'           → the pharmacy POS
 *   6. the walk-in customer account (code WALK / name "Walk-in …")
 *   7. sales_order_id / delivery_id             → a converted sales order
 *   8. a named customer account                → a plain customer sale
 *
 * Anything else stays "Unknown / Legacy Source". Nothing here writes: this is a
 * read-only classification, so historical invoices and totals are untouched.
 */
final class SalesInvoiceSource
{
    public const PRESCRIPTION = 'prescription';
    public const VISIT = 'visit';
    public const POS = 'pos';
    public const WALK_IN = 'walk_in';
    public const SALES_ORDER = 'sales_order';
    public const CUSTOMER = 'customer';
    public const UNKNOWN = 'unknown';

    /** Display label per source. Kept here so list, details and print agree. */
    public const LABELS = [
        self::PRESCRIPTION => 'Doctor Prescription',
        self::VISIT => 'Hospital Visit',
        self::POS => 'Pharmacy POS',
        self::WALK_IN => 'Walk-in Sale',
        self::SALES_ORDER => 'Sales Order',
        self::CUSTOMER => 'Customer Sale',
        self::UNKNOWN => 'Unknown / Legacy Source',
    ];

    /** Label for a code (the frontend uses the same wording). */
    public static function label(string $code): string
    {
        return self::LABELS[$code] ?? self::LABELS[self::UNKNOWN];
    }

    /**
     * Resolve many invoices in a handful of queries (no per-row N+1).
     *
     * @param array<int,array> $rows Invoice rows (at least id, customer_id,
     *                               invoice_type, notes, sales_order_id,
     *                               delivery_id). Keyed by id or a plain list.
     * @return array<int,array> id => source payload
     */
    public static function forInvoices(array $rows): array
    {
        $byId = [];
        foreach ($rows as $row) {
            $id = (int) ($row['id'] ?? 0);
            if ($id > 0) {
                $byId[$id] = $row;
            }
        }
        if (!$byId) {
            return [];
        }
        $cid = Context::companyId();
        $ids = array_keys($byId);
        $in = implode(',', array_fill(0, count($ids), '?'));
        $out = [];

        // 1. Dispensing → prescription. A dispensing is the strongest evidence:
        //    the stock left the pharmacy against that prescription.
        $dispensed = DB::fetchAll(
            'SELECT pd.sales_invoice_id, rx.id AS prescription_id, rx.prescription_no,
                    rx.patient_id, rx.doctor_id, rx.visit_id, rx.prescription_date,
                    p.full_name AS patient_name, p.mrn,
                    d.full_name AS doctor_name, v.visit_no
             FROM pharmacy_dispensings pd
             JOIN prescriptions rx ON rx.id = pd.prescription_id
             LEFT JOIN patients p ON p.id = rx.patient_id
             LEFT JOIN doctors d ON d.id = rx.doctor_id
             LEFT JOIN visits v ON v.id = rx.visit_id
             WHERE pd.company_id = ? AND pd.sales_invoice_id IN (' . $in . ')
             ORDER BY pd.id ASC',
            array_merge([$cid], $ids)
        );
        foreach ($dispensed as $r) {
            $invId = (int) $r['sales_invoice_id'];
            if (!isset($out[$invId])) {
                $out[$invId] = self::prescriptionSource($r, 'dispensing');
            }
        }

        // 2. Prescription sales draft (created before anything is dispensed).
        $drafts = DB::fetchAll(
            'SELECT rx.draft_sales_invoice_id AS sales_invoice_id, rx.id AS prescription_id,
                    rx.prescription_no, rx.patient_id, rx.doctor_id, rx.visit_id, rx.prescription_date,
                    p.full_name AS patient_name, p.mrn,
                    d.full_name AS doctor_name, v.visit_no
             FROM prescriptions rx
             LEFT JOIN patients p ON p.id = rx.patient_id
             LEFT JOIN doctors d ON d.id = rx.doctor_id
             LEFT JOIN visits v ON v.id = rx.visit_id
             WHERE rx.company_id = ? AND rx.draft_sales_invoice_id IN (' . $in . ')
             ORDER BY rx.id ASC',
            array_merge([$cid], $ids)
        );
        foreach ($drafts as $r) {
            $invId = (int) $r['sales_invoice_id'];
            if (!isset($out[$invId])) {
                $out[$invId] = self::prescriptionSource($r, 'draft');
            }
        }

        // 3. Consultation / visit invoice.
        $visits = DB::fetchAll(
            'SELECT v.sales_invoice_id, v.id AS visit_id, v.visit_no, v.visit_date,
                    v.patient_id, v.doctor_id,
                    p.full_name AS patient_name, p.mrn, d.full_name AS doctor_name
             FROM visits v
             LEFT JOIN patients p ON p.id = v.patient_id
             LEFT JOIN doctors d ON d.id = v.doctor_id
             WHERE v.company_id = ? AND v.sales_invoice_id IN (' . $in . ')
             ORDER BY v.id ASC',
            array_merge([$cid], $ids)
        );
        foreach ($visits as $r) {
            $invId = (int) $r['sales_invoice_id'];
            if (!isset($out[$invId])) {
                $out[$invId] = self::visitSource($r, 'visit');
            }
        }

        // 4. Legacy notes: only for invoices that no relationship explains.
        $pendingNotes = [];
        foreach ($byId as $id => $row) {
            if (isset($out[$id])) {
                continue;
            }
            $note = trim((string) ($row['notes'] ?? ''));
            if ($note === '' || str_starts_with($note, 'IMPORT|')) {
                continue;
            }
            $parsed = self::parseNote($note);
            if ($parsed !== null) {
                $pendingNotes[$id] = $parsed;
            }
        }
        if ($pendingNotes) {
            foreach (self::resolveNoteReferences($pendingNotes, $cid) as $id => $src) {
                $out[$id] = $src;
            }
        }

        // 5–8. Invoice type, customer and converted orders.
        $customerIds = [];
        foreach ($byId as $id => $row) {
            if (isset($out[$id])) {
                continue;
            }
            $cust = (int) ($row['customer_id'] ?? 0);
            if ($cust > 0) {
                $customerIds[$cust] = true;
            }
        }
        $customers = [];
        if ($customerIds) {
            $cids = array_keys($customerIds);
            $cin = implode(',', array_fill(0, count($cids), '?'));
            foreach (DB::fetchAll(
                'SELECT id, code, name, phone FROM customers WHERE id IN (' . $cin . ')',
                $cids
            ) as $c) {
                $customers[(int) $c['id']] = $c;
            }
        }

        foreach ($byId as $id => $row) {
            if (isset($out[$id])) {
                continue;
            }
            $cust = (int) ($row['customer_id'] ?? 0);
            $customer = $customers[$cust] ?? null;
            $walkIn = self::isWalkIn($customer);
            $type = strtolower(trim((string) ($row['invoice_type'] ?? 'standard')));
            $note = trim((string) ($row['notes'] ?? ''));

            // A historical import keeps its own marker in the note and has no
            // reliable channel: say so instead of guessing from the customer.
            if (str_starts_with($note, 'IMPORT|')) {
                $out[$id] = self::flat(self::UNKNOWN, 'legacy', '', 'Imported historical invoice — source not recorded', null);
            } elseif ($type === 'pos') {
                $out[$id] = self::flat(
                    self::POS,
                    'pos',
                    $customer ? (string) ($customer['name'] ?? '') : '',
                    $walkIn ? 'Walk-in counter sale' : 'Pharmacy point of sale',
                    $customer['phone'] ?? null
                );
            } elseif ($walkIn) {
                $out[$id] = self::flat(
                    self::WALK_IN,
                    'customer',
                    $customer ? (string) ($customer['name'] ?? '') : 'Walk-in customer',
                    'Counter sale — no account',
                    $customer['phone'] ?? null
                );
            } elseif (!empty($row['sales_order_id']) || !empty($row['delivery_id'])) {
                $out[$id] = self::flat(
                    self::SALES_ORDER,
                    'sales_order',
                    !empty($row['sales_order_id']) ? 'SO #' . (int) $row['sales_order_id'] : '',
                    'Converted from a sales order',
                    null
                );
            } elseif ($cust > 0) {
                $out[$id] = self::flat(
                    self::CUSTOMER,
                    'customer',
                    $customer ? (string) ($customer['name'] ?? '') : '',
                    $customer && !empty($customer['code']) ? 'Account ' . $customer['code'] : 'Customer account',
                    $customer['phone'] ?? null
                );
            } else {
                $out[$id] = self::flat(self::UNKNOWN, 'none', '', 'Source not recorded', null);
            }
        }

        return $out;
    }

    /** One invoice (details screen / print). */
    public static function forInvoice(int $invoiceId, array $row = []): array
    {
        $row['id'] = $invoiceId;
        $all = self::forInvoices([$row]);
        return $all[$invoiceId] ?? self::flat(self::UNKNOWN, 'none', '', 'Source not recorded', null);
    }

    // ---- internals ---------------------------------------------------

    private static function prescriptionSource(array $r, string $basis): array
    {
        $patient = trim((string) ($r['patient_name'] ?? ''));
        $mrn = trim((string) ($r['mrn'] ?? ''));
        $doctor = trim((string) ($r['doctor_name'] ?? ''));
        $ref = trim((string) ($r['prescription_no'] ?? ''));
        $detail = [];
        if ($patient !== '') {
            $detail[] = $mrn !== '' ? $patient . ' · ' . $mrn : $patient;
        }
        if ($doctor !== '') {
            $detail[] = 'Dr ' . $doctor;
        }
        $rxId = (int) ($r['prescription_id'] ?? 0);
        return [
            'code' => self::PRESCRIPTION,
            'label' => self::LABELS[self::PRESCRIPTION],
            'ref' => $ref,
            'route' => $rxId > 0 ? '#/prescriptions/view/' . $rxId : '',
            'detail' => implode(' · ', $detail),
            'basis' => $basis,
            'patient_id' => (int) ($r['patient_id'] ?? 0) ?: null,
            'patient_name' => $patient ?: null,
            'mrn' => $mrn ?: null,
            'doctor_name' => $doctor ?: null,
            'visit_id' => (int) ($r['visit_id'] ?? 0) ?: null,
            'visit_no' => $r['visit_no'] ?? null,
            'prescription_id' => $rxId ?: null,
            'prescription_no' => $ref ?: null,
            'visit_only' => null,
            'is_legacy' => $basis === 'note',
        ];
    }

    private static function visitSource(array $r, string $basis): array
    {
        $patient = trim((string) ($r['patient_name'] ?? ''));
        $mrn = trim((string) ($r['mrn'] ?? ''));
        $doctor = trim((string) ($r['doctor_name'] ?? ''));
        $visitNo = trim((string) ($r['visit_no'] ?? ''));
        $detail = [];
        if ($patient !== '') {
            $detail[] = $mrn !== '' ? $patient . ' · ' . $mrn : $patient;
        }
        if ($doctor !== '') {
            $detail[] = 'Dr ' . $doctor;
        }
        $visitId = (int) ($r['visit_id'] ?? 0);
        return [
            'code' => self::VISIT,
            'label' => self::LABELS[self::VISIT],
            'ref' => $visitNo,
            'route' => $visitId > 0 ? '#/visits/' . $visitId : '',
            'detail' => implode(' · ', $detail),
            'basis' => $basis,
            'patient_id' => (int) ($r['patient_id'] ?? 0) ?: null,
            'patient_name' => $patient ?: null,
            'mrn' => $mrn ?: null,
            'doctor_name' => $doctor ?: null,
            'visit_id' => $visitId ?: null,
            'visit_no' => $visitNo ?: null,
            'prescription_id' => null,
            'prescription_no' => null,
            'visit_only' => true,
            'is_legacy' => $basis === 'note',
        ];
    }

    private static function flat(string $code, string $basis, string $ref, string $detail, ?string $phone): array
    {
        return [
            'code' => $code,
            'label' => self::LABELS[$code] ?? self::LABELS[self::UNKNOWN],
            'ref' => $ref,
            'route' => '',
            'detail' => $detail,
            'basis' => $basis,
            'patient_id' => null,
            'patient_name' => null,
            'mrn' => null,
            'doctor_name' => null,
            'visit_id' => null,
            'visit_no' => null,
            'prescription_id' => null,
            'prescription_no' => null,
            'visit_only' => null,
            'is_legacy' => false,
            'phone' => $phone,
        ];
    }

    /** Walk-in convention already used by SalesService::isWalkInCustomer(). */
    public static function isWalkIn(?array $customer): bool
    {
        if (!$customer) {
            return false;
        }
        $code = strtoupper(trim((string) ($customer['code'] ?? '')));
        $name = strtolower(trim((string) ($customer['name'] ?? '')));
        if ($code === 'WALK') {
            return true;
        }
        return (bool) preg_match('/^walk[\s-]?in\b/', $name)
            || $name === 'walk-in'
            || $name === 'walk in';
    }

    /**
     * The notes written by the raising document, e.g.
     *   "Prescription RX-00012 — review lines then post"
     *   "Pharmacy dispensing DSP-0003 (Rx RX-00012)"
     *   "Consultation VIS-00007 — Dr Ali"
     * Returns ['kind' => prescription|visit, 'no' => 'RX-00012'] or null.
     */
    public static function parseNote(string $note): ?array
    {
        $note = trim($note);
        if ($note === '') {
            return null;
        }
        if (preg_match('/\(Rx\s+([A-Za-z0-9._-]+)\)/i', $note, $m)) {
            return ['kind' => self::PRESCRIPTION, 'no' => strtoupper($m[1])];
        }
        if (preg_match('/^Prescription\s+([A-Za-z0-9._-]+)/i', $note, $m)) {
            return ['kind' => self::PRESCRIPTION, 'no' => strtoupper($m[1])];
        }
        if (preg_match('/^Pharmac(?:y|eutical)\s+dispensing\b/i', $note)
            && preg_match('/\b(RX[-\s]?[A-Za-z0-9._-]+)/i', $note, $m)) {
            return ['kind' => self::PRESCRIPTION, 'no' => strtoupper(preg_replace('/\s+/', '-', $m[1]))];
        }
        if (preg_match('/^Consultation\s+([A-Za-z0-9._-]+)/i', $note, $m)) {
            return ['kind' => self::VISIT, 'no' => strtoupper($m[1])];
        }
        return null;
    }

    /**
     * Resolve note references to real prescriptions / visits of this company.
     * A reference that matches nothing is ignored: a broken note must never
     * point at another patient's document.
     *
     * @param array<int,array{kind:string,no:string}> $pending invoiceId => parsed note
     */
    private static function resolveNoteReferences(array $pending, int $cid): array
    {
        $rxNos = [];
        $visitNos = [];
        foreach ($pending as $parsed) {
            if ($parsed['kind'] === self::PRESCRIPTION) {
                $rxNos[$parsed['no']] = true;
            } else {
                $visitNos[$parsed['no']] = true;
            }
        }
        $rxByNo = [];
        if ($rxNos) {
            $nos = array_keys($rxNos);
            $in = implode(',', array_fill(0, count($nos), '?'));
            foreach (DB::fetchAll(
                'SELECT rx.id AS prescription_id, rx.prescription_no, rx.patient_id, rx.doctor_id,
                        rx.visit_id, p.full_name AS patient_name, p.mrn,
                        d.full_name AS doctor_name, v.visit_no
                 FROM prescriptions rx
                 LEFT JOIN patients p ON p.id = rx.patient_id
                 LEFT JOIN doctors d ON d.id = rx.doctor_id
                 LEFT JOIN visits v ON v.id = rx.visit_id
                 WHERE rx.company_id = ? AND rx.prescription_no IN (' . $in . ')',
                array_merge([$cid], $nos)
            ) as $r) {
                $rxByNo[strtoupper((string) $r['prescription_no'])] = $r;
            }
        }
        $visitByNo = [];
        if ($visitNos) {
            $nos = array_keys($visitNos);
            $in = implode(',', array_fill(0, count($nos), '?'));
            foreach (DB::fetchAll(
                'SELECT v.id AS visit_id, v.visit_no, v.patient_id, v.doctor_id,
                        p.full_name AS patient_name, p.mrn, d.full_name AS doctor_name
                 FROM visits v
                 LEFT JOIN patients p ON p.id = v.patient_id
                 LEFT JOIN doctors d ON d.id = v.doctor_id
                 WHERE v.company_id = ? AND v.visit_no IN (' . $in . ')',
                array_merge([$cid], $nos)
            ) as $r) {
                $visitByNo[strtoupper((string) $r['visit_no'])] = $r;
            }
        }
        $out = [];
        foreach ($pending as $id => $parsed) {
            $no = strtoupper($parsed['no']);
            if ($parsed['kind'] === self::PRESCRIPTION && isset($rxByNo[$no])) {
                $out[$id] = self::prescriptionSource($rxByNo[$no], 'note');
            } elseif ($parsed['kind'] === self::VISIT && isset($visitByNo[$no])) {
                $out[$id] = self::visitSource($visitByNo[$no], 'note');
            }
        }
        return $out;
    }
}

