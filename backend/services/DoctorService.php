<?php

/**
 * Doctors — clinical profiles layered over existing users / employees.
 */
class DoctorService
{
    /**
     * The doctor profile behind a login (used to scope "my patients" views).
     * Returns null for users who are not doctors — admin, reception, laboratory.
     */
    public static function idForUser(?int $userId): ?int
    {
        if (!$userId || $userId <= 0) {
            return null;
        }
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT id FROM doctors
             WHERE user_id = ? AND company_id = ?
             ORDER BY (archived_at IS NULL) DESC, (status = \'active\') DESC, id ASC LIMIT 1',
            [$userId, Context::companyId()]
        );
        return $row ? (int) $row['id'] : null;
    }

    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['d.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], ['active', 'inactive'], true)) {
            $where[] = 'd.status = ?';
            $params[] = $q['status'];
        }
        if (empty($q['include_archived'])) {
            $where[] = 'd.archived_at IS NULL';
        }
        if (!empty($q['department_id'])) {
            $params[] = (int) $q['department_id'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(d.full_name LIKE ? OR d.doctor_no LIKE ? OR d.specialization LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch('SELECT COUNT(*) c FROM doctors d WHERE ' . $sqlWhere, $params)['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT d.*, dep.name AS department_name, u.username
             FROM doctors d
             LEFT JOIN departments dep ON dep.id = d.department_id
             LEFT JOIN users u ON u.id = d.user_id
             WHERE ' . $sqlWhere . '
             ORDER BY d.full_name ASC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT d.*, dep.name AS department_name, u.username, e.employee_no
             FROM doctors d
             LEFT JOIN departments dep ON dep.id = d.department_id
             LEFT JOIN users u ON u.id = d.user_id
             LEFT JOIN employees e ON e.id = d.employee_id
             WHERE d.id = ? AND d.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Doctor not found', 404);
        }
        return $row;
    }

    public function create(array $data): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $name = trim((string) ($data['full_name'] ?? ''));
        if ($name === '') {
            throw new AppException('Enter the doctor name', 422);
        }
        $no = trim((string) ($data['doctor_no'] ?? ''));
        if ($no === '') {
            $no = DocumentNumber::next($cid, 'DOC', 'DOC-');
        }
        $this->assertUniqueNo($cid, $no);
        $spec = self::specializationPayload($data);
        $id = DB::insert('doctors', [
            'company_id' => $cid,
            'branch_id' => !empty($data['branch_id']) ? (int) $data['branch_id'] : Context::branchId(),
            'user_id' => !empty($data['user_id']) ? (int) $data['user_id'] : null,
            'employee_id' => !empty($data['employee_id']) ? (int) $data['employee_id'] : null,
            'department_id' => !empty($data['department_id']) ? (int) $data['department_id'] : null,
            'doctor_no' => $no,
            'full_name' => $name,
            'specialization' => $spec['specialization'],
            'specialization_id' => $spec['specialization_id'],
            'license_no' => trim((string) ($data['license_no'] ?? '')) ?: null,
            'phone' => trim((string) ($data['phone'] ?? '')) ?: null,
            'email' => trim((string) ($data['email'] ?? '')) ?: null,
            'consultation_fee' => Money::round($data['consultation_fee'] ?? 0),
            'salary' => Money::round($data['salary'] ?? 0),
            'auto_charge_consultation' => array_key_exists('auto_charge_consultation', $data)
                ? (!empty($data['auto_charge_consultation']) ? 1 : 0)
                : 0,
            'status' => ($data['status'] ?? 'active') === 'inactive' ? 'inactive' : 'active',
            'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
            'created_by' => Context::userId(),
        ]);
        AuditService::log('CREATE', 'doctor', $id, null, ['doctor_no' => $no, 'full_name' => $name]);
        return $this->get($id);
    }

    public function update(int $id, array $data): array
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        $cid = Context::companyId();
        if (array_key_exists('doctor_no', $data)) {
            $no = trim((string) $data['doctor_no']);
            if ($no === '') {
                throw new AppException('Doctor number cannot be empty', 422);
            }
            $this->assertUniqueNo($cid, $no, $id);
        }
        $row = [];
        $cols = ['full_name', 'specialization', 'license_no', 'phone', 'email', 'notes'];
        foreach ($cols as $col) {
            if (array_key_exists($col, $data)) {
                $row[$col] = trim((string) $data[$col]) ?: null;
            }
        }
        foreach (['branch_id', 'user_id', 'employee_id', 'department_id'] as $col) {
            if (array_key_exists($col, $data)) {
                $row[$col] = !empty($data[$col]) ? (int) $data[$col] : null;
            }
        }
        if (array_key_exists('consultation_fee', $data)) {
            $row['consultation_fee'] = Money::round($data['consultation_fee']);
        }
        if (array_key_exists('salary', $data)) {
            $row['salary'] = Money::round($data['salary']);
        }
        if (array_key_exists('auto_charge_consultation', $data)) {
            $row['auto_charge_consultation'] = !empty($data['auto_charge_consultation']) ? 1 : 0;
        }
        if (array_key_exists('specialization', $data) || array_key_exists('specialization_id', $data)) {
            $spec = self::specializationPayload($data, $existing);
            $row['specialization'] = $spec['specialization'];
            $row['specialization_id'] = $spec['specialization_id'];
        }
        if (array_key_exists('status', $data)) {
            $row['status'] = $data['status'] === 'inactive' ? 'inactive' : 'active';
        }
        if ($row) {
            DB::update('doctors', $row, 'id = ? AND company_id = ?', [$id, $cid]);
        }
        AuditService::log('UPDATE', 'doctor', $id, $existing, $data);
        return $this->get($id);
    }

    public function delete(int $id): void
    {
        ClinicService::ensureSchema();
        $existing = $this->findRaw($id);
        DB::update('doctors', ['archived_at' => date('Y-m-d H:i:s')], 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        AuditService::log('DELETE', 'doctor', $id, $existing, null);
    }

    /**
     * Doctor dashboard: today's workload plus pending clinical work.
     */
    public function dashboard(int $id): array
    {
        ClinicService::ensureSchema();
        $doctor = $this->get($id);
        $cid = Context::companyId();
        $today = date('Y-m-d');
        $count = static function (string $table, array $where, array $params) use ($cid) {
            $params = array_merge([$cid], $params);
            $sql = 'SELECT COUNT(*) c FROM ' . $table . ' WHERE company_id = ? AND ' . implode(' AND ', $where);
            return (int) (DB::fetch($sql, $params)['c'] ?? 0);
        };
        $todayAppointments = DB::fetchAll(
            'SELECT a.*, p.full_name AS patient_name, p.mrn
             FROM appointments a
             JOIN patients p ON p.id = a.patient_id
             WHERE a.company_id = ? AND a.doctor_id = ? AND a.appointment_date = ?
             ORDER BY a.appointment_time ASC, a.id ASC',
            [$cid, $id, $today]
        );
        $pendingRx = $count('prescriptions', ['doctor_id = ?', 'status IN ("pending","partially_dispensed")'], [$id]);
        $pendingLabs = $count('lab_orders', ['doctor_id = ?', "status NOT IN ('completed','cancelled')"], [$id]);
        return [
            'doctor' => $doctor,
            'today_appointments' => $todayAppointments,
            'today_count' => count($todayAppointments),
            'waiting' => $count('appointments', ['doctor_id = ?', "status IN ('checked_in','waiting')"], [$id]),
            'in_consultation' => $count('visits', ['doctor_id = ?', "status = 'in_consultation'"], [$id]),
            'completed_visits' => $count('visits', ['doctor_id = ?', 'visit_date = ?', "status = 'completed'"], [$id, $today]),
            'pending_prescriptions' => $pendingRx,
            'pending_lab_orders' => $pendingLabs,
        ];
    }

    private function findRaw(int $id): array
    {
        $row = DB::fetch('SELECT * FROM doctors WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$row) {
            throw new AppException('Doctor not found', 404);
        }
        return $row;
    }

    /**
     * The specialization list owns the wording (so reports, lists and the staff
     * form all agree), while `doctors.specialization` keeps the text itself
     * because printed documents and older screens still read that column.
     */
    private static function specializationPayload(array $data, ?array $existing = null): array
    {
        SpecializationService::ensureSchema();
        $id = null;
        if (array_key_exists('specialization_id', $data)) {
            $id = (int) $data['specialization_id'] ?: null;
        } elseif ($existing !== null && !empty($existing['specialization_id'])) {
            $id = (int) $existing['specialization_id'];
        }
        $name = $id ? SpecializationService::nameFor($id) : null;
        if ($name === null) {
            $text = array_key_exists('specialization', $data)
                ? trim((string) ($data['specialization'] ?? ''))
                : trim((string) ($existing['specialization'] ?? ''));
            $name = $text !== '' ? $text : null;
        }
        return ['specialization_id' => $id, 'specialization' => $name];
    }

    private function assertUniqueNo(int $cid, string $no, ?int $ignoreId = null): void
    {
        $sql = 'SELECT id FROM doctors WHERE company_id = ? AND doctor_no = ?';
        $params = [$cid, $no];
        if ($ignoreId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreId;
        }
        if (DB::fetch($sql, $params)) {
            throw new AppException('This doctor number is already used', 422);
        }
    }
}