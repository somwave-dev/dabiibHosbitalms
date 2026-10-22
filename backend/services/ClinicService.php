<?php

/**
 * Clinic / Pharmacy layer.
 *
 * Sits on top of the existing Inventory ERP and never duplicates its
 * concepts: patients link to customers, doctors link to users/employees,
 * clinical departments reuse the HR `departments` table, and dispensing
 * flows through the real InventoryService, SalesService and
 * AccountingService.
 */
class ClinicService
{
    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        self::createPatients();
        self::ensurePatientDocumentColumns();
        self::createDoctors();
        self::createAppointments();
        self::createVisits();
        self::createClinicalFindings();
        self::createPrescriptions();
        self::createDispensing();
        self::createLaboratory();
        self::createLabCatalog();
        self::ensureLabOrderColumns();
        self::ensureLabItemColumns();
        self::ensureLabTestColumns();
        self::ensureLabScanColumns();
        self::ensureVisitBillingColumns();
        self::ensureAppointmentBillingColumns();
        self::ensureDoctorBillingColumns();
        self::ensurePrescriptionSalesColumns();
        self::ensurePermissions();
    }

    /** Draft sales invoice prepared from a prescription (edit/post in Sales). */
    private static function ensurePrescriptionSalesColumns(): void
    {
        self::ensureColumn('prescriptions', 'draft_sales_invoice_id', 'BIGINT UNSIGNED DEFAULT NULL', 'notes');
    }

    /** Consultation fee billing on visits (toggle, discount, invoice link). */
    private static function ensureVisitBillingColumns(): void
    {
        self::ensureColumn('visits', 'charge_consultation', 'TINYINT(1) NOT NULL DEFAULT 1', 'consultation_fee');
        self::ensureColumn('visits', 'consultation_discount', 'DECIMAL(18,4) NOT NULL DEFAULT 0.0000', 'charge_consultation');
        self::ensureColumn('visits', 'sales_invoice_id', 'BIGINT UNSIGNED DEFAULT NULL', 'consultation_discount');
    }

    /** Planned consultation billing when the appointment is booked. */
    private static function ensureAppointmentBillingColumns(): void
    {
        self::ensureColumn('appointments', 'consultation_fee', 'DECIMAL(18,4) NOT NULL DEFAULT 0.0000', 'notes');
        self::ensureColumn('appointments', 'charge_consultation', 'TINYINT(1) NOT NULL DEFAULT 1', 'consultation_fee');
        self::ensureColumn('appointments', 'consultation_discount', 'DECIMAL(18,4) NOT NULL DEFAULT 0.0000', 'charge_consultation');
        // The invoice raised for this booking. Money collected at the counter is
        // allocated to it, and the consultation opened from the booking reuses it
        // instead of billing the fee a second time.
        self::ensureColumn('appointments', 'sales_invoice_id', 'BIGINT UNSIGNED DEFAULT NULL', 'consultation_discount');
    }

    /** Default whether new consultations auto-bill the doctor fee. */
    private static function ensureDoctorBillingColumns(): void
    {
        self::ensureColumn('doctors', 'auto_charge_consultation', 'TINYINT(1) NOT NULL DEFAULT 1', 'consultation_fee');
        // Payroll figure kept on the clinical profile: the staff form edits it,
        // nothing in billing reads it.
        self::ensureColumn('doctors', 'salary', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00', 'consultation_fee');
    }

    /**
     * Service product used on sales invoices for consultation fees (no stock).
     */
    public static function consultationProductId(int $companyId): int
    {
        $sku = 'SVC-CONSULT';
        $row = DB::fetch(
            'SELECT id FROM products WHERE company_id = ? AND sku = ? AND archived_at IS NULL LIMIT 1',
            [$companyId, $sku]
        );
        if ($row) {
            return (int) $row['id'];
        }
        $unit = DB::fetch('SELECT id FROM units WHERE company_id = ? ORDER BY id ASC LIMIT 1', [$companyId]);
        $unitId = (int) ($unit['id'] ?? 0);
        if ($unitId <= 0) {
            throw new AppException('No unit of measure — add a unit before billing consultations', 422);
        }
        return (int) DB::insert('products', [
            'company_id' => $companyId,
            'sku' => $sku,
            'name' => 'Consultation fee',
            'description' => 'Clinic consultation / OPD fee',
            'product_type' => 'service',
            'unit_id' => $unitId,
            'cost_price' => 0,
            'sale_price' => 0,
            'status' => 'active',
            'created_by' => Context::userId(),
        ]);
    }

    /* ------------------------------------------------------------------ *
     * Clinic billing settings
     *
     * Two numbers decide how a consultation is paid for, and both belong to
     * the clinic — not to one doctor, not to the browser:
     *
     *   clinic_consultation_fee  the general fee. A doctor's own fee wins; this
     *                            is what a doctor without one charges.
     *   clinic_booking_advance   '1' = the fee is collected when the patient
     *                            books (advance payment), '0' = it can be paid
     *                            at the counter or when the visit completes.
     *
     * Stored in the shared `settings` table (setting_key/setting_value), so the
     * Settings → Clinic tab and the booking form read the same row.
     * ------------------------------------------------------------------ */

    public const SETTING_FEE = 'clinic_consultation_fee';
    public const SETTING_ADVANCE = 'clinic_booking_advance';

    /** @return array{consultation_fee: float, booking_advance: bool} */
    public static function settings(?int $companyId = null): array
    {
        $cid = (int) ($companyId ?? Context::companyId());
        $out = ['consultation_fee' => 0.0, 'booking_advance' => false];
        if ($cid <= 0) {
            return $out;
        }
        try {
            $rows = DB::fetchAll(
                'SELECT setting_key, setting_value FROM settings WHERE company_id = ? AND setting_key IN (?, ?)',
                [$cid, self::SETTING_FEE, self::SETTING_ADVANCE]
            );
        } catch (Throwable $e) {
            return $out;
        }
        foreach ($rows as $r) {
            $key = (string) ($r['setting_key'] ?? '');
            $val = (string) ($r['setting_value'] ?? '');
            if ($key === self::SETTING_FEE) {
                $out['consultation_fee'] = Money::round(max(0, (float) $val));
            } elseif ($key === self::SETTING_ADVANCE) {
                $out['booking_advance'] = in_array(strtolower(trim($val)), ['1', 'on', 'yes', 'true'], true);
            }
        }
        return $out;
    }

    /** Save the clinic billing settings. No DDL — safe inside a request. */
    public static function saveSettings(array $in, ?int $companyId = null): array
    {
        $cid = (int) ($companyId ?? Context::companyId());
        if ($cid <= 0) {
            throw new AppException('Company context is missing', 422);
        }
        $values = [];
        if (array_key_exists('consultation_fee', $in)) {
            $fee = Money::round((float) ($in['consultation_fee'] ?? 0));
            if ($fee < 0) {
                throw new AppException('The consultation fee cannot be negative', 422);
            }
            $values[self::SETTING_FEE] = (string) $fee;
        }
        if (array_key_exists('booking_advance', $in)) {
            $values[self::SETTING_ADVANCE] = !empty($in['booking_advance']) ? '1' : '0';
        }
        foreach ($values as $key => $value) {
            $existing = DB::fetch(
                'SELECT id FROM settings WHERE company_id = ? AND setting_key = ?',
                [$cid, $key]
            );
            if ($existing) {
                DB::update('settings', ['setting_value' => $value], 'id = ?', [(int) $existing['id']]);
            } else {
                DB::insert('settings', [
                    'company_id' => $cid,
                    'setting_key' => $key,
                    'setting_value' => $value,
                ]);
            }
        }
        if ($values) {
            AuditService::log('UPDATE', 'settings', $cid, null, $values);
        }
        return self::settings($cid);
    }

    /**
     * The fee a doctor charges. Their own fee wins; a doctor without one is
     * billed the clinic's general consultation fee (never silently zero).
     */
    public static function feeForDoctor(?int $doctorId, ?int $companyId = null): float
    {
        $cid = (int) ($companyId ?? Context::companyId());
        $fee = 0.0;
        if ($doctorId && $cid > 0) {
            $doc = DB::fetch(
                'SELECT consultation_fee FROM doctors WHERE id = ? AND company_id = ?',
                [$doctorId, $cid]
            );
            $fee = (float) ($doc['consultation_fee'] ?? 0);
        }
        if ($fee <= 0) {
            $fee = self::settings($cid)['consultation_fee'];
        }
        return Money::round(max(0, $fee));
    }

    /** True when this clinic collects the consultation fee at booking. */
    public static function bookingAdvanceRequired(?int $companyId = null): bool
    {
        return self::settings($companyId)['booking_advance'];
    }

    /**
     * The billing customer behind a patient. Every charge needs one, and the
     * message says exactly what to do when it is missing (patients registered
     * before customer linking, or imported rows).
     */
    public static function patientCustomerId(int $patientId, ?int $companyId = null): int
    {
        $cid = (int) ($companyId ?? Context::companyId());
        $row = DB::fetch(
            'SELECT customer_id FROM patients WHERE id = ? AND company_id = ?',
            [$patientId, $cid]
        );
        $customerId = (int) ($row['customer_id'] ?? 0);
        if ($customerId <= 0) {
            throw new AppException(
                'This patient has no billing account — open the patient record and save once, or link a customer, before charging the consultation fee.',
                422
            );
        }
        return $customerId;
    }

    /**
     * Raise and post the consultation invoice for a booked appointment.
     *
     * Returns the posted invoice. The caller links it to the appointment; the
     * consultation opened from that booking reuses it, so the patient is billed
     * the fee once — whether it was paid at booking or at the counter.
     *
     * @return array{id:int, invoice_no:string, total_amount:float, invoice_date:string}
     */
    public static function billConsultation(array $opts): array
    {
        $cid = Context::companyId();
        $fee = Money::round((float) ($opts['fee'] ?? 0));
        $discount = Money::round((float) ($opts['discount'] ?? 0));
        $net = Money::round(max(0, $fee - $discount));
        if ($net <= 0) {
            throw new AppException('There is nothing to charge on this booking', 422);
        }
        $customerId = (int) ($opts['customer_id'] ?? 0);
        if ($customerId <= 0) {
            $customerId = self::patientCustomerId((int) ($opts['patient_id'] ?? 0), $cid);
        }
        $productId = self::consultationProductId($cid);
        $product = DB::fetch('SELECT unit_id FROM products WHERE id = ?', [$productId]);
        $sales = new SalesService();
        $invoice = $sales->createInvoice([
            'branch_id' => (int) ($opts['branch_id'] ?? Context::branchId()),
            'customer_id' => $customerId,
            'date' => $opts['date'] ?? date('Y-m-d'),
            'invoice_type' => 'standard',
            'notes' => (string) ($opts['notes'] ?? 'Consultation fee'),
            // The discount belongs on the header: SalesService ignores the
            // line-level discount, and the patient must not be billed the full fee.
            'discount_amount' => $discount,
            'items' => [[
                'product_id' => $productId,
                'unit_id' => (int) ($product['unit_id'] ?? 0),
                'quantity' => 1,
                'unit_price' => $fee,
            ]],
        ]);
        $posted = $sales->postInvoice((int) $invoice['id'], false);
        return [
            'id' => (int) $invoice['id'],
            'invoice_no' => (string) ($posted['invoice_no'] ?? $invoice['invoice_no'] ?? ''),
            'total_amount' => Money::round((float) ($posted['total_amount'] ?? $net)),
            'invoice_date' => (string) ($posted['invoice_date'] ?? ($opts['date'] ?? date('Y-m-d'))),
        ];
    }

    private static function createPatients(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS patients (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            customer_id BIGINT UNSIGNED DEFAULT NULL,
            mrn VARCHAR(40) NOT NULL,
            full_name VARCHAR(160) NOT NULL,
            phone VARCHAR(40) DEFAULT NULL,
            gender ENUM('male','female','other') DEFAULT NULL,
            date_of_birth DATE DEFAULT NULL,
            blood_group VARCHAR(8) DEFAULT NULL,
            address TEXT,
            city VARCHAR(80) DEFAULT NULL,
            emergency_contact_name VARCHAR(120) DEFAULT NULL,
            emergency_contact_phone VARCHAR(40) DEFAULT NULL,
            document_type ENUM('passport','national_id') DEFAULT NULL,
            document_no VARCHAR(40) DEFAULT NULL,
            status ENUM('active','inactive') NOT NULL DEFAULT 'active',
            registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            notes VARCHAR(255) DEFAULT NULL,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            archived_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_patients_company_mrn (company_id, mrn),
            KEY idx_patients_name (full_name),
            KEY idx_patients_phone (phone),
            KEY idx_patients_customer (customer_id),
            CONSTRAINT fk_patients_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_patients_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS patient_allergies (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            allergen VARCHAR(160) NOT NULL,
            reaction VARCHAR(255) DEFAULT NULL,
            severity ENUM('mild','moderate','severe') NOT NULL DEFAULT 'mild',
            recorded_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_allergy_patient (patient_id),
            CONSTRAINT fk_allergy_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_allergy_patient FOREIGN KEY (patient_id) REFERENCES patients (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS patient_medical_history (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            condition_name VARCHAR(160) NOT NULL,
            details TEXT,
            since_date DATE DEFAULT NULL,
            status ENUM('active','resolved') NOT NULL DEFAULT 'active',
            recorded_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_history_patient (patient_id),
            CONSTRAINT fk_history_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_history_patient FOREIGN KEY (patient_id) REFERENCES patients (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    /** Migrate existing installs that already created the patients table. */
    /**
     * Migrate existing installs that raise lab orders without a discount column.
     * Lab discounts belong to the order, never to a single line, because the
     * laboratory bills the order as one invoice.
     *
     * The workflow columns added here follow the same rule as the rest of the
     * clinic layer: nothing is ever deleted to "undo" a test. A status change
     * carries its own reason, notes, who and when on the row, and the full
     * sequence lives in `audit_logs`.
     */
    private static function ensureLabOrderColumns(): void
    {
        self::ensureColumn('lab_orders', 'discount_amount', 'DECIMAL(18,4) NOT NULL DEFAULT 0.0000', 'total_amount');
        self::ensureColumn('lab_orders', 'status_reason', 'VARCHAR(255) DEFAULT NULL', 'status');
        self::ensureColumn('lab_orders', 'status_notes', 'VARCHAR(255) DEFAULT NULL', 'status_reason');
        self::ensureColumn('lab_orders', 'status_at', 'DATETIME DEFAULT NULL', 'status_notes');
        self::ensureColumn('lab_orders', 'status_by', 'BIGINT UNSIGNED DEFAULT NULL', 'status_at');
    }

    /**
     * Laboratory test (item) workflow columns: the reason and notes of the
     * current state, who recorded it and when, plus the recollection counter so
     * a repeated collection is visible without adding a samples table.
     *
     * The order/item relationship is preserved: a rejected or lost sample keeps
     * its original row and the recollection is tracked on that same row.
     */
    private static function ensureLabItemColumns(): void
    {
        self::ensureColumn('lab_order_items', 'status_reason', 'VARCHAR(255) DEFAULT NULL', 'status');
        self::ensureColumn('lab_order_items', 'status_notes', 'VARCHAR(255) DEFAULT NULL', 'status_reason');
        self::ensureColumn('lab_order_items', 'status_at', 'DATETIME DEFAULT NULL', 'status_notes');
        self::ensureColumn('lab_order_items', 'status_by', 'BIGINT UNSIGNED DEFAULT NULL', 'status_at');
        self::ensureColumn('lab_order_items', 'recollection_requested_at', 'DATETIME DEFAULT NULL', 'status_by');
        self::ensureColumn('lab_order_items', 'recollection_count', 'INT UNSIGNED NOT NULL DEFAULT 0', 'recollection_requested_at');
        // The "Pending tests" / "Exceptions" lists filter on status.
        self::ensureIndex('lab_order_items', 'idx_loi_status', '`status`');
    }

    /**
     * Catalogue authors: who registered a test shows in the lab items table
     * ("Username" column). Existing rows keep NULL and print a dash.
     */
    private static function ensureLabTestColumns(): void
    {
        self::ensureColumn('lab_tests', 'created_by', 'BIGINT UNSIGNED DEFAULT NULL', 'is_active');
    }

    /** QR / slip identifiers for lab requests (order + each assigned test). */
    private static function ensureLabScanColumns(): void
    {
        self::ensureColumn('lab_orders', 'qr_token', 'VARCHAR(80) DEFAULT NULL', 'order_no');
        self::ensureColumn('lab_order_items', 'slip_no', 'VARCHAR(40) DEFAULT NULL', 'lab_test_id');
        self::ensureIndex('lab_order_items', 'idx_loi_slip', '`slip_no`');
    }

    /** Idempotent ADD COLUMN: safe on every request and on existing data. */
    private static function ensureColumn(string $table, string $column, string $definition, ?string $after = null): void
    {
        try {
            if (DB::fetch("SHOW COLUMNS FROM `{$table}` LIKE '{$column}'")) {
                return;
            }
            $sql = "ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}";
            if ($after !== null) {
                $sql .= " AFTER `{$after}`";
            }
            DB::execute($sql);
        } catch (Throwable $e) {
            Logger::error('Column add failed', ['table' => $table, 'column' => $column, 'error' => $e->getMessage()]);
        }
    }

    /** Idempotent ADD INDEX: keeps the workflow filters fast on big labs. */
    private static function ensureIndex(string $table, string $index, string $columns): void
    {
        try {
            $exists = DB::fetch(
                'SELECT INDEX_NAME FROM information_schema.STATISTICS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
                [$table, $index]
            );
            if ($exists) {
                return;
            }
            DB::execute("ALTER TABLE `{$table}` ADD INDEX `{$index}` ({$columns})");
        } catch (Throwable $e) {
            Logger::error('Index add failed', ['table' => $table, 'index' => $index, 'error' => $e->getMessage()]);
        }
    }

    private static function ensurePatientDocumentColumns(): void
    {
        foreach ([
            'document_type' => "ENUM('passport','national_id') DEFAULT NULL",
            'document_no' => 'VARCHAR(40) DEFAULT NULL',
        ] as $col => $def) {
            if (DB::fetch("SHOW COLUMNS FROM patients LIKE '{$col}'")) {
                continue;
            }
            try {
                DB::execute("ALTER TABLE patients ADD COLUMN `{$col}` {$def} AFTER `emergency_contact_phone`");
            } catch (Throwable $e) {
                Logger::error('Patient column add failed', ['column' => $col, 'error' => $e->getMessage()]);
            }
        }
    }

    private static function createDoctors(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS doctors (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED DEFAULT NULL,
            user_id BIGINT UNSIGNED DEFAULT NULL,
            employee_id BIGINT UNSIGNED DEFAULT NULL,
            department_id BIGINT UNSIGNED DEFAULT NULL,
            doctor_no VARCHAR(40) NOT NULL,
            full_name VARCHAR(160) NOT NULL,
            specialization VARCHAR(120) DEFAULT NULL,
            license_no VARCHAR(80) DEFAULT NULL,
            phone VARCHAR(40) DEFAULT NULL,
            email VARCHAR(160) DEFAULT NULL,
            consultation_fee DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            status ENUM('active','inactive') NOT NULL DEFAULT 'active',
            notes VARCHAR(255) DEFAULT NULL,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            archived_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_doctors_company_no (company_id, doctor_no),
            KEY idx_doctors_department (department_id),
            KEY idx_doctors_user (user_id),
            KEY idx_doctors_name (full_name),
            CONSTRAINT fk_doctors_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_doctors_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_doctors_user FOREIGN KEY (user_id) REFERENCES users (id),
            CONSTRAINT fk_doctors_employee FOREIGN KEY (employee_id) REFERENCES employees (id),
            CONSTRAINT fk_doctors_department FOREIGN KEY (department_id) REFERENCES departments (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    private static function createAppointments(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS appointments (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            doctor_id BIGINT UNSIGNED DEFAULT NULL,
            department_id BIGINT UNSIGNED DEFAULT NULL,
            appointment_no VARCHAR(40) NOT NULL,
            appointment_date DATE NOT NULL,
            appointment_time TIME DEFAULT NULL,
            reason VARCHAR(255) DEFAULT NULL,
            notes TEXT,
            status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
            checked_in_at DATETIME DEFAULT NULL,
            completed_at DATETIME DEFAULT NULL,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_appt_company_no (company_id, appointment_no),
            KEY idx_appt_date (company_id, appointment_date),
            KEY idx_appt_patient (patient_id),
            KEY idx_appt_doctor (doctor_id),
            KEY idx_appt_status (status),
            CONSTRAINT fk_appt_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_appt_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id) REFERENCES patients (id),
            CONSTRAINT fk_appt_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id),
            CONSTRAINT fk_appt_department FOREIGN KEY (department_id) REFERENCES departments (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    private static function createVisits(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS visits (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            doctor_id BIGINT UNSIGNED DEFAULT NULL,
            appointment_id BIGINT UNSIGNED DEFAULT NULL,
            department_id BIGINT UNSIGNED DEFAULT NULL,
            visit_no VARCHAR(40) NOT NULL,
            visit_date DATE NOT NULL,
            visit_type ENUM('opd','emergency','follow_up','inpatient') NOT NULL DEFAULT 'opd',
            chief_complaint TEXT,
            symptoms TEXT,
            clinical_notes TEXT,
            diagnosis TEXT,
            treatment_plan TEXT,
            follow_up_date DATE DEFAULT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'in_consultation',
            consultation_fee DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_visits_company_no (company_id, visit_no),
            KEY idx_visits_patient (patient_id),
            KEY idx_visits_doctor (doctor_id),
            KEY idx_visits_date (company_id, visit_date),
            CONSTRAINT fk_visits_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_visits_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_visits_patient FOREIGN KEY (patient_id) REFERENCES patients (id),
            CONSTRAINT fk_visits_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id),
            CONSTRAINT fk_visits_appointment FOREIGN KEY (appointment_id) REFERENCES appointments (id),
            CONSTRAINT fk_visits_department FOREIGN KEY (department_id) REFERENCES departments (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS visit_vitals (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            visit_id BIGINT UNSIGNED NOT NULL,
            temperature DECIMAL(5,2) DEFAULT NULL,
            blood_pressure VARCHAR(20) DEFAULT NULL,
            pulse INT DEFAULT NULL,
            respiratory_rate INT DEFAULT NULL,
            oxygen_saturation DECIMAL(5,2) DEFAULT NULL,
            weight DECIMAL(7,2) DEFAULT NULL,
            height DECIMAL(7,2) DEFAULT NULL,
            notes VARCHAR(255) DEFAULT NULL,
            recorded_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_vitals_visit (visit_id),
            CONSTRAINT fk_vitals_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_vitals_visit FOREIGN KEY (visit_id) REFERENCES visits (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS diagnoses (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            visit_id BIGINT UNSIGNED DEFAULT NULL,
            doctor_id BIGINT UNSIGNED DEFAULT NULL,
            icd_code VARCHAR(20) DEFAULT NULL,
            description VARCHAR(255) NOT NULL,
            diagnosis_type ENUM('primary','secondary','differential') NOT NULL DEFAULT 'primary',
            notes VARCHAR(255) DEFAULT NULL,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_diag_patient (patient_id),
            KEY idx_diag_visit (visit_id),
            CONSTRAINT fk_diag_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_diag_patient FOREIGN KEY (patient_id) REFERENCES patients (id),
            CONSTRAINT fk_diag_visit FOREIGN KEY (visit_id) REFERENCES visits (id) ON DELETE CASCADE,
            CONSTRAINT fk_diag_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    /**
     * Reusable clinical catalogues and their per-visit selections.
     *
     * `clinical_findings` is the catalogue: one row per company + category.
     * `name_key` is the normalised (trimmed, lower-cased, single-spaced) name and
     * carries the unique key, so "Chest clear", "chest  clear" and "CHEST CLEAR"
     * cannot become three options — even when two stations save at once.
     *
     * `visit_clinical_findings` is the many-to-many link: the selection belongs
     * to the visit (and therefore to the patient), never to the catalogue row.
     * Deleting a visit drops its links; the catalogue row survives so the same
     * finding can be picked on the next consultation.
     *
     * `category` keeps the door open for the same control on other clinical
     * fields (e.g. past medical history) without inventing another table.
     */
    private static function createClinicalFindings(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS clinical_findings (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            category VARCHAR(40) NOT NULL DEFAULT 'examination',
            name VARCHAR(160) NOT NULL,
            name_key VARCHAR(160) NOT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_clinical_findings_name (company_id, category, name_key),
            KEY idx_clinical_findings_category (company_id, category, is_active),
            CONSTRAINT fk_clinical_findings_company FOREIGN KEY (company_id) REFERENCES companies (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS visit_clinical_findings (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            visit_id BIGINT UNSIGNED NOT NULL,
            finding_id BIGINT UNSIGNED NOT NULL,
            recorded_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_visit_clinical_finding (visit_id, finding_id),
            KEY idx_vcf_finding (finding_id),
            KEY idx_vcf_company (company_id),
            CONSTRAINT fk_vcf_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_vcf_visit FOREIGN KEY (visit_id) REFERENCES visits (id) ON DELETE CASCADE,
            CONSTRAINT fk_vcf_finding FOREIGN KEY (finding_id) REFERENCES clinical_findings (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    private static function createPrescriptions(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS prescriptions (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            doctor_id BIGINT UNSIGNED DEFAULT NULL,
            visit_id BIGINT UNSIGNED DEFAULT NULL,
            prescription_no VARCHAR(40) NOT NULL,
            prescription_date DATE NOT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'pending',
            notes TEXT,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_rx_company_no (company_id, prescription_no),
            KEY idx_rx_patient (patient_id),
            KEY idx_rx_doctor (doctor_id),
            KEY idx_rx_status (status),
            CONSTRAINT fk_rx_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_rx_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_rx_patient FOREIGN KEY (patient_id) REFERENCES patients (id),
            CONSTRAINT fk_rx_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id),
            CONSTRAINT fk_rx_visit FOREIGN KEY (visit_id) REFERENCES visits (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS prescription_items (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            prescription_id BIGINT UNSIGNED NOT NULL,
            product_id BIGINT UNSIGNED NOT NULL,
            unit_id BIGINT UNSIGNED DEFAULT NULL,
            quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            dispensed_quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            dose VARCHAR(80) DEFAULT NULL,
            frequency VARCHAR(80) DEFAULT NULL,
            duration VARCHAR(80) DEFAULT NULL,
            route VARCHAR(40) DEFAULT NULL,
            instructions VARCHAR(255) DEFAULT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'pending',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_rxi_rx (prescription_id),
            KEY idx_rxi_product (product_id),
            CONSTRAINT fk_rxi_rx FOREIGN KEY (prescription_id) REFERENCES prescriptions (id) ON DELETE CASCADE,
            CONSTRAINT fk_rxi_product FOREIGN KEY (product_id) REFERENCES products (id),
            CONSTRAINT fk_rxi_unit FOREIGN KEY (unit_id) REFERENCES units (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    private static function createDispensing(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS pharmacy_dispensings (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED NOT NULL,
            location_id BIGINT UNSIGNED DEFAULT NULL,
            prescription_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            dispensing_no VARCHAR(40) NOT NULL,
            dispensing_date DATE NOT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'dispensed',
            total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            sales_invoice_id BIGINT UNSIGNED DEFAULT NULL,
            payment_id BIGINT UNSIGNED DEFAULT NULL,
            notes VARCHAR(255) DEFAULT NULL,
            dispensed_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_disp_company_no (company_id, dispensing_no),
            KEY idx_disp_prescription (prescription_id),
            KEY idx_disp_patient (patient_id),
            CONSTRAINT fk_disp_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_disp_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_disp_location FOREIGN KEY (location_id) REFERENCES locations (id),
            CONSTRAINT fk_disp_prescription FOREIGN KEY (prescription_id) REFERENCES prescriptions (id),
            CONSTRAINT fk_disp_patient FOREIGN KEY (patient_id) REFERENCES patients (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS pharmacy_dispensing_items (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            dispensing_id BIGINT UNSIGNED NOT NULL,
            prescription_item_id BIGINT UNSIGNED DEFAULT NULL,
            product_id BIGINT UNSIGNED NOT NULL,
            batch_id BIGINT UNSIGNED DEFAULT NULL,
            quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_dispi_disp (dispensing_id),
            KEY idx_dispi_product (product_id),
            CONSTRAINT fk_dispi_disp FOREIGN KEY (dispensing_id) REFERENCES pharmacy_dispensings (id) ON DELETE CASCADE,
            CONSTRAINT fk_dispi_item FOREIGN KEY (prescription_item_id) REFERENCES prescription_items (id),
            CONSTRAINT fk_dispi_product FOREIGN KEY (product_id) REFERENCES products (id),
            CONSTRAINT fk_dispi_batch FOREIGN KEY (batch_id) REFERENCES batches (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    private static function createLaboratory(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS lab_test_categories (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            name VARCHAR(120) NOT NULL,
            code VARCHAR(30) NOT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_ltc_company_code (company_id, code),
            CONSTRAINT fk_ltc_company FOREIGN KEY (company_id) REFERENCES companies (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS lab_tests (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            category_id BIGINT UNSIGNED DEFAULT NULL,
            product_id BIGINT UNSIGNED DEFAULT NULL,
            code VARCHAR(40) NOT NULL,
            name VARCHAR(160) NOT NULL,
            specimen VARCHAR(80) DEFAULT NULL,
            unit VARCHAR(40) DEFAULT NULL,
            reference_range VARCHAR(120) DEFAULT NULL,
            price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_labtest_company_code (company_id, code),
            KEY idx_labtest_category (category_id),
            CONSTRAINT fk_labtest_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_labtest_category FOREIGN KEY (category_id) REFERENCES lab_test_categories (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS lab_orders (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            branch_id BIGINT UNSIGNED NOT NULL,
            patient_id BIGINT UNSIGNED NOT NULL,
            doctor_id BIGINT UNSIGNED DEFAULT NULL,
            visit_id BIGINT UNSIGNED DEFAULT NULL,
            order_no VARCHAR(40) NOT NULL,
            order_date DATE NOT NULL,
            priority ENUM('routine','urgent') NOT NULL DEFAULT 'routine',
            status VARCHAR(30) NOT NULL DEFAULT 'ordered',
            notes TEXT,
            total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_laborder_company_no (company_id, order_no),
            KEY idx_laborder_patient (patient_id),
            KEY idx_laborder_doctor (doctor_id),
            KEY idx_laborder_status (status),
            CONSTRAINT fk_laborder_company FOREIGN KEY (company_id) REFERENCES companies (id),
            CONSTRAINT fk_laborder_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
            CONSTRAINT fk_laborder_patient FOREIGN KEY (patient_id) REFERENCES patients (id),
            CONSTRAINT fk_laborder_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id),
            CONSTRAINT fk_laborder_visit FOREIGN KEY (visit_id) REFERENCES visits (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        DB::execute("CREATE TABLE IF NOT EXISTS lab_order_items (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            lab_order_id BIGINT UNSIGNED NOT NULL,
            lab_test_id BIGINT UNSIGNED NOT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'ordered',
            price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
            result_value VARCHAR(160) DEFAULT NULL,
            result_unit VARCHAR(40) DEFAULT NULL,
            reference_range VARCHAR(120) DEFAULT NULL,
            result_notes VARCHAR(255) DEFAULT NULL,
            collected_at DATETIME DEFAULT NULL,
            result_at DATETIME DEFAULT NULL,
            technician_id BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_loi_order (lab_order_id),
            KEY idx_loi_test (lab_test_id),
            CONSTRAINT fk_loi_order FOREIGN KEY (lab_order_id) REFERENCES lab_orders (id) ON DELETE CASCADE,
            CONSTRAINT fk_loi_test FOREIGN KEY (lab_test_id) REFERENCES lab_tests (id),
            CONSTRAINT fk_loi_tech FOREIGN KEY (technician_id) REFERENCES users (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    /**
     * Reusable laboratory picklists: specimen types and result units.
     *
     * `lab_tests.specimen` / `lab_tests.unit` remain the text stored on every
     * test (historical rows keep their exact spelling). This table only feeds
     * the two dropdowns in the test form, so adding an option never touches a
     * test. `name_key` + the unique key make concurrent additions collapse to
     * one row; `option_kind` keeps both lists in one small table.
     */
    private static function createLabCatalog(): void
    {
        DB::execute("CREATE TABLE IF NOT EXISTS lab_catalog_options (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            company_id BIGINT UNSIGNED NOT NULL,
            option_kind VARCHAR(20) NOT NULL,
            name VARCHAR(80) NOT NULL,
            name_key VARCHAR(80) NOT NULL,
            sort_order INT NOT NULL DEFAULT 1000,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_by BIGINT UNSIGNED DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_lab_catalog_option (company_id, option_kind, name_key),
            KEY idx_lab_catalog_kind (company_id, option_kind, is_active, sort_order),
            CONSTRAINT fk_lab_catalog_company FOREIGN KEY (company_id) REFERENCES companies (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    /**
     * Clinical (HMS) roles that sit next to the ERP roles. They are created once
     * per company the first time the role list is read, so the Users form can
     * grant a Doctor / Nurse / Reception / Lab / Pharmacy login. An existing
     * role is never touched — its permissions stay exactly as an administrator
     * left them.
     */
    public static function ensureClinicRoles(?int $companyId = null): void
    {
        $companyId = $companyId ?: Context::companyId();
        if (!$companyId) {
            return;
        }
        $defs = [
            'doctor' => ['Doctor', 'Sees patients, runs consultations and requests laboratory tests', [
                'dashboard.view', 'dashboard.action.patient', 'dashboard.action.appointment',
                'dashboard.card.clinic_patients', 'dashboard.card.clinic_appointments', 'dashboard.card.clinic_waiting',
                'dashboard.card.clinic_visits', 'dashboard.card.clinic_lab', 'dashboard.card.clinic_rx',
                'dashboard.card.doctors_total', 'dashboard.card.doctors_active', 'dashboard.card.lab_today',
                'patients.view', 'patients.create', 'patients.update', 'appointments.view', 'appointments.manage',
                'doctors.view', 'visits.view', 'visits.consult', 'prescriptions.view', 'prescriptions.create',
                'laborders.view', 'laborders.create', 'pharmacy.view', 'reports.view', 'search.use', 'notifications.view',
            ]],
            'nurse' => ['Nurse', 'Registers patients, manages appointments and supports consultations', [
                'dashboard.view', 'dashboard.action.patient',
                'dashboard.card.clinic_patients', 'dashboard.card.clinic_appointments', 'dashboard.card.clinic_waiting',
                'dashboard.card.clinic_visits', 'dashboard.card.clinic_lab',
                'patients.view', 'patients.create', 'patients.update', 'appointments.view', 'appointments.manage',
                'doctors.view', 'visits.view', 'prescriptions.view', 'laborders.view', 'laborders.create',
                'search.use', 'notifications.view',
            ]],
            'receptionist' => ['Receptionist', 'Front desk: patients, appointments, visits and billing', [
                'dashboard.view', 'dashboard.action.patient', 'dashboard.action.appointment', 'dashboard.action.invoice',
                'dashboard.card.clinic_patients', 'dashboard.card.clinic_appointments', 'dashboard.card.clinic_waiting',
                'dashboard.card.revenue_today', 'dashboard.card.payments_today', 'dashboard.card.invoices_count',
                'patients.view', 'patients.create', 'patients.update', 'appointments.view', 'appointments.manage',
                'doctors.view', 'visits.view', 'sales.view', 'sales.invoices.create', 'sales.invoice',
                'search.use', 'notifications.view',
            ]],
            'lab_technician' => ['Lab Technician', 'Receives samples, records and releases laboratory results', [
                'dashboard.view', 'dashboard.card.clinic_lab', 'dashboard.card.lab_today', 'dashboard.card.clinic_patients',
                'patients.view', 'laborders.view', 'laborders.process', 'labtests.view', 'search.use', 'notifications.view',
            ]],
            'pharmacist' => ['Pharmacist', 'Dispenses prescriptions and keeps the pharmacy queue moving', [
                'dashboard.view', 'dashboard.action.pharmacy', 'dashboard.card.clinic_rx', 'dashboard.card.clinic_patients',
                'patients.view', 'pharmacy.view', 'pharmacy.dispense', 'prescriptions.view', 'products.view',
                'sales.view', 'search.use', 'notifications.view',
            ]],
        ];
        foreach ($defs as $code => [$name, $description, $perms]) {
            $existing = DB::fetch('SELECT id FROM roles WHERE company_id = ? AND code = ?', [$companyId, $code]);
            if ($existing) {
                continue;
            }
            $roleId = DB::insert('roles', [
                'company_id' => $companyId,
                'code' => $code,
                'name' => $name,
                'description' => $description,
                'is_system' => 0,
            ]);
            $in = implode(',', array_fill(0, count($perms), '?'));
            $permIds = array_column(DB::fetchAll("SELECT id FROM permissions WHERE code IN ({$in})", $perms), 'id');
            foreach ($permIds as $pid) {
                DB::insert('role_permissions', ['role_id' => (int) $roleId, 'permission_id' => (int) $pid]);
            }
        }
    }

    private static function ensurePermissions(): void
    {
        $defs = [
            'patients.view' => ['View patients', 'patients'],
            'patients.create' => ['Register patients', 'patients'],
            'patients.update' => ['Update patients', 'patients'],
            'patients.delete' => ['Archive patients', 'patients'],
            'doctors.view' => ['View doctors', 'doctors'],
            'doctors.manage' => ['Manage doctors', 'doctors'],
            'appointments.view' => ['View appointments', 'appointments'],
            'appointments.manage' => ['Manage appointments', 'appointments'],
            'visits.view' => ['View visits & consultations', 'visits'],
            'visits.consult' => ['Open consultations', 'visits'],
            'visits.discount' => ['Discount consultation fees', 'visits'],
            'prescriptions.view' => ['View prescriptions', 'prescriptions'],
            'prescriptions.create' => ['Write prescriptions', 'prescriptions'],
            'pharmacy.view' => ['View pharmacy queue', 'pharmacy'],
            'pharmacy.dispense' => ['Dispense medicines', 'pharmacy'],
            'labtests.view' => ['View lab tests', 'laboratory'],
            'labtests.manage' => ['Manage lab test catalog', 'laboratory'],
            'laborders.view' => ['View lab orders', 'laboratory'],
            'laborders.create' => ['Create lab orders', 'laboratory'],
            'laborders.process' => ['Process lab samples & results', 'laboratory'],
            'laborders.discount' => ['Apply discounts on lab orders', 'laboratory'],
            // Reopening a released result or a cancelled test is an exception that
            // has to be granted explicitly — never a side effect of `process`.
            'laborders.override' => ['Override finished lab tests', 'laboratory'],
        ];
        $existing = DB::fetchAll('SELECT id, code FROM permissions');
        $have = [];
        foreach ($existing as $p) {
            $have[$p['code']] = (int) $p['id'];
        }
        $newIds = [];
        foreach ($defs as $code => $meta) {
            if (isset($have[$code])) {
                continue;
            }
            $newIds[] = (int) DB::insert('permissions', [
                'code' => $code,
                'name' => $meta[0],
                'module' => $meta[1],
            ]);
        }
        if (!$newIds) {
            return;
        }
        $admins = DB::fetchAll("SELECT id FROM roles WHERE code IN ('admin','super_admin','administrator') AND is_system = 1");
        foreach ($admins as $role) {
            foreach ($newIds as $pid) {
                $exists = DB::fetch(
                    'SELECT role_id FROM role_permissions WHERE role_id = ? AND permission_id = ?',
                    [(int) $role['id'], $pid]
                );
                if (!$exists) {
                    DB::insert('role_permissions', ['role_id' => (int) $role['id'], 'permission_id' => $pid]);
                }
            }
        }
    }
}
