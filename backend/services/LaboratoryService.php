<?php

/**
 * Laboratory: test catalog, lab orders raised by doctors, sample collection,
 * processing, results and the exception workflow real laboratories live with —
 * a patient who left or refused, a sample that was never collected, lost or
 * rejected, and the recollection that follows.
 *
 * Two rules shape this service:
 *
 *   1. Nothing is ever deleted to undo a test. A cancelled, lost, rejected or
 *      refused test keeps its row, its reason and its history; the status is the
 *      outcome and `audit_logs` is the audit trail (no second history table).
 *   2. A test status and an order status are different things. A test is moved
 *      by the bench; the order status is always *derived* from its tests, so one
 *      failed test can never mark a whole order cancelled.
 *
 * Laboratory charges are deliberately left alone here: a lost or refused test
 * does not refund, reverse or rewrite any money document. Payment is tracked by
 * the accounting side and reviewed separately.
 */
class LaboratoryService
{
    /**
     * Derived order states. `ordered`/`sample_collected`/`processing` are the
     * original vocabulary (they keep the existing filters and dashboards
     * working); read them as Pending → In progress. `partially_completed` is new
     * and is what a mixed order gets.
     */
    public const ORDER_STATUSES = ['ordered', 'sample_collected', 'processing', 'partially_completed', 'completed', 'cancelled'];

    /**
     * Test (item) statuses. The first five are the original sample pipeline; the
     * rest are the exceptions. Statuses are appended, never renamed, so existing
     * rows, filters and reports keep working.
     */
    public const ITEM_STATUSES = [
        'ordered', 'sample_collected', 'processing', 'completed', 'cancelled',
        'sample_not_collected', 'sample_rejected', 'sample_lost', 'recollection_required',
        'patient_refused', 'patient_left', 'patient_did_not_return',
    ];

    /**
     * Statuses that may receive a result: a test is completed by its result, so
     * a released result can only come from a test that owns a valid sample.
     */
    public const RESULT_STATUSES = ['ordered', 'sample_collected', 'processing'];

    /**
     * Statuses the laboratory must justify. Enforced here *and* mirrored by the
     * status modal, so the rule cannot be bypassed from the browser.
     */
    public const REASON_REQUIRED = [
        'sample_not_collected', 'sample_rejected', 'sample_lost', 'recollection_required',
        'patient_refused', 'patient_left', 'patient_did_not_return', 'cancelled',
    ];

    /** Closed without a result: no further bench work, no result entry. */
    public const CLOSED_STATUSES = ['cancelled', 'patient_refused', 'patient_left', 'patient_did_not_return'];

    /** A lost / rejected / uncollectable sample can ask for a new one. */
    public const RECOLLECTABLE_STATUSES = ['sample_lost', 'sample_rejected', 'sample_not_collected'];

    /** Moving a finished test is an override and needs `laborders.override`. */
    public const SENSITIVE_STATUSES = ['completed', 'cancelled'];

    /** Human labels shared by the API, the badges and the history. */
    public const STATUS_LABELS = [
        'ordered' => 'Pending',
        'sample_collected' => 'Sample collected',
        'processing' => 'Processing',
        'completed' => 'Completed',
        'cancelled' => 'Cancelled',
        'sample_not_collected' => 'Sample not collected',
        'sample_rejected' => 'Sample rejected',
        'sample_lost' => 'Sample lost',
        'recollection_required' => 'Recollection required',
        'patient_refused' => 'Patient refused',
        'patient_left' => 'Patient left',
        'patient_did_not_return' => 'Patient did not return',
    ];

    /**
     * The safe transitions of the bench workflow.
     *
     *   ordered → sample_collected → processing → completed   (via Enter result)
     *
     * Every exception branch stays inside the workflow: a rejected, lost or
     * uncollectable sample continues through `recollection_required` back into
     * `sample_collected`, on the same test row — never as a second order. The
     * three "patient went away" states and `cancelled` are terminal, and the two
     * finished states can only be left by an override holder, which is what stops
     * a released result from being cancelled by accident.
     */
    private const TRANSITIONS = [
        'ordered' => ['sample_collected', 'processing', 'sample_not_collected', 'patient_left', 'patient_refused', 'patient_did_not_return', 'cancelled'],
        'sample_collected' => ['processing', 'sample_rejected', 'sample_lost', 'patient_left', 'patient_did_not_return', 'cancelled'],
        'processing' => ['sample_rejected', 'sample_lost', 'recollection_required', 'patient_did_not_return', 'cancelled'],
        'recollection_required' => ['sample_collected', 'processing', 'sample_not_collected', 'patient_left', 'patient_refused', 'patient_did_not_return', 'cancelled'],
        'sample_not_collected' => ['sample_collected', 'processing', 'recollection_required', 'patient_left', 'patient_refused', 'patient_did_not_return', 'cancelled'],
        'sample_rejected' => ['recollection_required', 'cancelled'],
        'sample_lost' => ['recollection_required', 'cancelled'],
        'patient_left' => [],
        'patient_refused' => [],
        'patient_did_not_return' => [],
        'completed' => ['processing'],   // override only: withdraw a released result
        'cancelled' => ['ordered'],      // override only: reopen a cancelled test
    ];

    /** Statuses whose work has left the bench (used by order derivation). */
    private const POSTPONED_STATUSES = ['sample_not_collected', 'sample_rejected', 'sample_lost', 'recollection_required'];

    public static function statusLabel(string $status): string
    {
        return self::STATUS_LABELS[$status] ?? ucwords(str_replace('_', ' ', $status));
    }

    // ---- result assessment -----------------------------------------

    /**
     * Bounds of a reference range: `70 – 110`, `< 5`, `> 40`.
     *
     * Returns null for a narrative reference (`Negative`, `See report`): a panel
     * result or a free-text report cannot be compared to a number.
     */
    public static function referenceBounds(?string $reference): ?array
    {
        $ref = str_replace(',', '', trim((string) $reference));
        if ($ref === '') {
            return null;
        }
        if (preg_match('/(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)/u', $ref, $m)) {
            return ['min' => (float) $m[1], 'max' => (float) $m[2]];
        }
        if (preg_match('/^\s*<\s*(\d+(?:\.\d+)?)/u', $ref, $m)) {
            return ['max' => (float) $m[1]];
        }
        if (preg_match('/^\s*>\s*(\d+(?:\.\d+)?)/u', $ref, $m)) {
            return ['min' => (float) $m[1]];
        }
        return null;
    }

    /**
     * Clinical flag of a released result: `low` / `high` for a number outside its
     * numeric reference, `abnormal` for a qualitative answer that contradicts a
     * negative/normal reference, '' when the result reads as expected.
     *
     * A result outside its reference range is a finding, not a data error: it is
     * saved and flagged, never refused. The classification lives here so the order
     * page, the report and every other reader agree on it.
     */
    public static function resultFlag(array $item): string
    {
        $raw = trim((string) ($item['result_value'] ?? ''));
        if ($raw === '') {
            return '';
        }
        $reference = (string) ($item['reference_range'] ?? '');
        $numeric = preg_replace('/[^0-9.\-]/', '', str_replace(',', '', $raw));
        $bounds = self::referenceBounds($reference);
        if ($bounds !== null && $numeric !== '' && is_numeric($numeric)) {
            $value = (float) $numeric;
            if (isset($bounds['min']) && $value < $bounds['min']) {
                return 'low';
            }
            if (isset($bounds['max']) && $value > $bounds['max']) {
                return 'high';
            }
            return '';
        }
        return self::qualitativeFlag($raw, $reference);
    }

    /** A qualitative answer is abnormal when the reference expects a negative one. */
    private static function qualitativeFlag(string $value, string $reference): string
    {
        $ref = strtolower($reference);
        $val = strtolower($value);
        if ($ref === '' || $val === '') {
            return '';
        }
        // Only a reference that states the expected answer can contradict it;
        // `See report` / `No growth` panels stay unflagged.
        $expectsNormal = (bool) preg_match('/negative|non-?reactive|no growth|not detected|absent|normal/', $ref);
        if (!$expectsNormal) {
            return '';
        }
        $saysAbnormal = (bool) preg_match('/positive|reactive|detected|growth|present|abnormal|isolated|seen/', $val);
        $saysNormal = (bool) preg_match('/non-?reactive|negative|no growth|not detected|absent|normal/', $val);
        return $saysAbnormal && !$saysNormal ? 'abnormal' : '';
    }

    // ---- catalog ---------------------------------------------------

    public function tests(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['t.company_id = ?'];
        $params = [Context::companyId()];
        if (isset($q['active']) && $q['active'] !== '') {
            $where[] = 't.is_active = ?';
            $params[] = (int) $q['active'];
        }
        if (!empty($q['category_id'])) {
            $where[] = 't.category_id = ?';
            $params[] = (int) $q['category_id'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(t.name LIKE ? OR t.code LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 50)));
        $total = (int) (DB::fetch('SELECT COUNT(*) c FROM lab_tests t WHERE ' . $sqlWhere, $params)['c'] ?? 0);
        $rows = DB::fetchAll(
            'SELECT t.*, c.name AS category_name, u.full_name AS created_by_name
             FROM lab_tests t
             LEFT JOIN lab_test_categories c ON c.id = t.category_id
             LEFT JOIN users u ON u.id = t.created_by
             WHERE ' . $sqlWhere . '
             ORDER BY t.name ASC LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per),
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function categories(): array
    {
        ClinicService::ensureSchema();
        return DB::fetchAll(
            'SELECT * FROM lab_test_categories WHERE company_id = ? ORDER BY name ASC',
            [Context::companyId()]
        );
    }

    /**
     * Quick-add a test category from the "New test" / "Edit test" modal so the
     * user never has to leave the form (the catalogue groups by category).
     * Blank codes are auto-assigned and never collide.
     */
    public function saveCategory(array $data): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $name = $this->labText($data['name'] ?? '', 120);
        if ($name === '') {
            throw new AppException('Enter the category name', 422, ['name' => 'Enter the category name']);
        }
        if (DB::fetch('SELECT id FROM lab_test_categories WHERE company_id = ? AND name = ?', [$cid, $name])) {
            throw new AppException('This category already exists', 422, ['name' => 'This category already exists']);
        }
        $rawCode = trim((string) ($data['code'] ?? ''));
        if ($rawCode !== '' && mb_strlen($rawCode) > 30) {
            throw new AppException('Category code is too long (max 30 characters)', 422, ['code' => 'Max 30 characters']);
        }
        $code = $this->normaliseLabCode($rawCode, 30);
        if ($code === '') {
            $code = $this->uniqueLabCode('lab_test_categories', $this->labCodeBase($name, 30), $cid, 30);
        } elseif (DB::fetch('SELECT id FROM lab_test_categories WHERE company_id = ? AND code = ?', [$cid, $code])) {
            throw new AppException('A category with this code already exists', 422, ['code' => 'A category with this code already exists']);
        }
        $id = DB::insert('lab_test_categories', [
            'company_id' => $cid,
            'name' => $name,
            'code' => $code,
            'is_active' => 1,
        ]);
        AuditService::log('CREATE', 'lab_test_category', $id, null, ['code' => $code, 'name' => $name]);
        return DB::fetch('SELECT * FROM lab_test_categories WHERE id = ?', [$id]);
    }

    /**
     * Create or update one catalogue test.
     *
     * Everything the "New test" modal sends is validated here — the browser is a
     * convenience, never the rule:
     *   • the name is required and unique per company (an accidental double
     *     submit or a replayed request cannot create the same test twice);
     *   • the code is normalised; blank means "auto" and is made collision free;
     *   • a chosen category must belong to this company;
     *   • price is money and never negative, free text fits its columns;
     *   • `is_active` may arrive as a checkbox ("1"/"0") or a select value.
     *
     * The row is read back with its category and author joined in, so the
     * catalogue can paint the new test without a second request.
     */
    public function saveTest(?int $id, array $data): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $existing = null;
        if ($id) {
            $existing = DB::fetch('SELECT * FROM lab_tests WHERE id = ? AND company_id = ?', [$id, $cid]);
            if (!$existing) {
                throw new AppException('Test not found', 404);
            }
        }

        $errors = [];
        $name = $this->labText($data['name'] ?? '', 160);
        if ($name === '') {
            $errors['name'] = 'Enter the test name';
        } elseif (DB::fetch(
            'SELECT code FROM lab_tests WHERE company_id = ? AND name = ? AND id <> ?',
            [$cid, $name, $id ?: 0]
        )) {
            $errors['name'] = 'A test with this name already exists — edit that one instead.';
        }

        $categoryId = (int) ($data['category_id'] ?? 0) ?: null;
        if ($categoryId !== null && !DB::fetch(
            'SELECT id FROM lab_test_categories WHERE id = ? AND company_id = ?',
            [$categoryId, $cid]
        )) {
            $errors['category_id'] = 'Select a category from this clinic\'s list';
        }

        $rawCode = trim((string) ($data['code'] ?? ''));
        $code = '';
        if ($rawCode !== '') {
            if (mb_strlen($rawCode) > 40) {
                $errors['code'] = 'Code is too long (max 40 characters)';
            }
            $code = $this->normaliseLabCode($rawCode, 40);
            if ($code === '') {
                $errors['code'] = 'Use letters, numbers and dashes only';
            } elseif (DB::fetch(
                'SELECT id FROM lab_tests WHERE company_id = ? AND code = ? AND id <> ?',
                [$cid, $code, $id ?: 0]
            )) {
                $errors['code'] = 'This code is already used by another test';
            }
        }

        $priceRaw = $data['price'] ?? '';
        if (is_string($priceRaw)) {
            $priceRaw = trim(str_replace(',', '', $priceRaw));
        }
        if ($priceRaw !== '' && $priceRaw !== null && !is_numeric($priceRaw)) {
            $errors['price'] = 'Enter the price as a number';
        } elseif ((float) $priceRaw < 0) {
            $errors['price'] = 'Price cannot be negative';
        }

        if ($errors) {
            throw new AppException((string) reset($errors), 422, $errors);
        }

        if ($code === '') {
            // Editing without touching the code keeps the code the test already
            // has; a brand new test gets the name slug plus a free suffix.
            $code = $existing
                ? (string) $existing['code']
                : $this->uniqueLabCode('lab_tests', $this->labCodeBase($name), $cid, 40);
        }

        // Checkbox, switch or select — "0"/"false"/"no"/"off" mean unavailable,
        // an absent field keeps the current state (new tests start available).
        $active = $existing ? (int) $existing['is_active'] : 1;
        foreach (['is_active', 'available', 'active'] as $flagKey) {
            if (array_key_exists($flagKey, $data)) {
                $active = $this->labFlag($data[$flagKey]) ? 1 : 0;
                break;
            }
        }

        $row = [
            'company_id' => $cid,
            'category_id' => $categoryId,
            'code' => $code,
            'name' => $name,
            'specimen' => $this->labText($data['specimen'] ?? '', 80) ?: null,
            'unit' => $this->labText($data['unit'] ?? '', 40) ?: null,
            'reference_range' => $this->labText($data['reference_range'] ?? '', 120) ?: null,
            'price' => Money::round((float) (($priceRaw === '' || $priceRaw === null) ? 0 : $priceRaw)),
            'is_active' => $active,
        ];

        try {
            $savedId = DB::transaction(function () use ($id, $existing, $row, $code, $name) {
                if ($id) {
                    DB::update('lab_tests', $row, 'id = ? AND company_id = ?', [$id, $row['company_id']]);
                    AuditService::log('UPDATE', 'lab_test', $id, [
                        'code' => $existing['code'] ?? null,
                        'name' => $existing['name'] ?? null,
                        'price' => $existing['price'] ?? null,
                        'is_active' => $existing['is_active'] ?? null,
                    ], [
                        'code' => $code,
                        'name' => $name,
                        'price' => $row['price'],
                        'is_active' => $row['is_active'],
                    ]);
                    return $id;
                }
                $row['created_by'] = Context::userId();
                $newId = DB::insert('lab_tests', $row);
                AuditService::log('CREATE', 'lab_test', $newId, null, [
                    'code' => $code,
                    'name' => $name,
                    'price' => $row['price'],
                    'is_active' => $row['is_active'],
                ]);
                return $newId;
            });
        } catch (PDOException $e) {
            // unique(company_id, code) is the last line of defence: two tabs (or a
            // retried request) still cannot create the same code twice.
            if ((string) $e->getCode() === '23000') {
                throw new AppException('This test code is already in use', 422, ['code' => 'This test code is already in use']);
            }
            throw $e;
        }

        $saved = DB::fetch(
            'SELECT t.*, c.name AS category_name, u.full_name AS created_by_name
             FROM lab_tests t
             LEFT JOIN lab_test_categories c ON c.id = t.category_id
             LEFT JOIN users u ON u.id = t.created_by
             WHERE t.id = ?',
            [$savedId]
        );
        return $saved ?: [];
    }

    /** Trimmed, single-spaced, length-capped free text ('' when empty). */
    private function labText($value, int $max): string
    {
        $text = trim((string) $value);
        $text = preg_replace('/\s+/u', ' ', $text) ?? $text;
        return $max > 0 ? trim(mb_substr($text, 0, $max)) : $text;
    }

    /** Catalogue code: A–Z, 0–9 and dashes, upper case, capped. */
    private function normaliseLabCode(string $raw, int $max = 40): string
    {
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', trim($raw)) ?? '');
        return trim(mb_substr($code, 0, $max), '-');
    }

    /** The starting code for an auto-generated one ("Lipid Profile" → LIPID-PROFILE). */
    private function labCodeBase(string $name, int $max = 40): string
    {
        $base = $this->normaliseLabCode($name, $max);
        return $base !== '' ? $base : 'LAB';
    }

    /** Append -2, -3 … until unique(company_id, code) is satisfied. */
    private function uniqueLabCode(string $table, string $base, int $companyId, int $max = 40, int $ignoreId = 0): string
    {
        $base = trim(mb_substr($base, 0, $max), '-');
        if ($base === '') {
            $base = 'LAB';
        }
        $code = $base;
        $n = 1;
        while (DB::fetch(
            'SELECT id FROM `' . $table . '` WHERE company_id = ? AND code = ? AND id <> ?',
            [$companyId, $code, $ignoreId]
        )) {
            $n++;
            $suffix = '-' . $n;
            $code = trim(mb_substr($base, 0, max(1, $max - strlen($suffix))), '-') . $suffix;
        }
        return $code;
    }

    /** Checkbox/select/switch → bool. "0", "false", "no", "off" mean off. */
    private function labFlag($value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        $v = strtolower(trim((string) $value));
        return !in_array($v, ['0', 'false', 'no', 'off', 'inactive'], true);
    }

    // ---- orders ----------------------------------------------------

    private function scanDateYmd(?string $orderDate = null): string
    {
        $d = $orderDate ?: date('Y-m-d');
        return str_replace('-', '', substr((string) $d, 0, 10));
    }

    private function buildOrderQrToken(int $orderId, string $orderNo, ?string $orderDate = null): string
    {
        $ymd = $this->scanDateYmd($orderDate);
        $no = preg_replace('/[^A-Z0-9-]/i', '', strtoupper($orderNo)) ?: ('ORD' . $orderId);

        return 'LAB-' . $ymd . '-REQ-' . str_pad((string) $orderId, 5, '0', STR_PAD_LEFT) . '-' . $no;
    }

    private function buildItemSlipNo(int $itemId, ?string $orderDate = null): string
    {
        return 'LAB-' . $this->scanDateYmd($orderDate) . '-' . str_pad((string) $itemId, 5, '0', STR_PAD_LEFT);
    }

    /** Backfill missing scan codes on legacy orders. */
    private function ensureOrderScanCodes(int $orderId): void
    {
        $order = DB::fetch('SELECT id, order_no, order_date, qr_token FROM lab_orders WHERE id = ?', [$orderId]);
        if (!$order) {
            return;
        }
        if (empty($order['qr_token'])) {
            DB::update('lab_orders', [
                'qr_token' => $this->buildOrderQrToken((int) $order['id'], (string) $order['order_no'], $order['order_date']),
            ], 'id = ?', [$orderId]);
        }
        $items = DB::fetchAll('SELECT id, slip_no FROM lab_order_items WHERE lab_order_id = ?', [$orderId]);
        foreach ($items as $item) {
            if (!empty($item['slip_no'])) {
                continue;
            }
            DB::update('lab_order_items', [
                'slip_no' => $this->buildItemSlipNo((int) $item['id'], $order['order_date']),
            ], 'id = ?', [(int) $item['id']]);
        }
    }

    /**
     * Resolve a printed QR to the order it belongs to.
     *
     * The QR payload is a URL carrying only the opaque scan token (or, for a
     * tube label, the slip number) — never a patient name, MRN or result. The
     * server answers only for the current company and the caller still needs
     * `laborders.view` to open the order, so a scanned code can never resolve to
     * another patient's order even if someone copies a token.
     *
     * @return array{id:int,order_no:string,status:string,qr_token:string,item_id:?int,slip_no:?string}
     */
    public function resolveScan(string $token): array
    {
        ClinicService::ensureSchema();
        $token = trim($token);
        if ($token === '' || strlen($token) > 80) {
            throw new AppException('Invalid laboratory QR code', 404);
        }
        $cid = Context::companyId();
        $order = DB::fetch(
            'SELECT id, order_no, status, qr_token FROM lab_orders WHERE company_id = ? AND qr_token = ?',
            [$cid, $token]
        );
        if ($order) {
            return [
                'id' => (int) $order['id'],
                'order_no' => (string) $order['order_no'],
                'status' => (string) $order['status'],
                'qr_token' => (string) $order['qr_token'],
                'item_id' => null,
                'slip_no' => null,
            ];
        }
        // A tube / specimen label scans to its slip number: return the order and
        // the exact test so the order page can highlight that row.
        $item = DB::fetch(
            'SELECT li.id AS item_id, li.slip_no, o.id, o.order_no, o.status, o.qr_token
             FROM lab_order_items li
             JOIN lab_orders o ON o.id = li.lab_order_id
             WHERE o.company_id = ? AND li.slip_no = ?',
            [$cid, $token]
        );
        if (!$item) {
            throw new AppException('This QR code does not match a laboratory order', 404);
        }
        return [
            'id' => (int) $item['id'],
            'order_no' => (string) $item['order_no'],
            'status' => (string) $item['status'],
            'qr_token' => (string) $item['qr_token'],
            'item_id' => (int) $item['item_id'],
            'slip_no' => (string) $item['slip_no'],
        ];
    }

    public function ordersSummary(): array
    {
        ClinicService::ensureSchema();
        $cid = Context::companyId();
        $total = (int) (DB::fetch('SELECT COUNT(*) c FROM lab_orders WHERE company_id = ?', [$cid])['c'] ?? 0);
        $billed = (float) (DB::fetch('SELECT COALESCE(SUM(total_amount),0) t FROM lab_orders WHERE company_id = ?', [$cid])['t'] ?? 0);
        $pending = (int) (DB::fetch(
            "SELECT COUNT(*) c FROM lab_orders WHERE company_id = ? AND status = 'ordered'",
            [$cid]
        )['c'] ?? 0);
        $inProgress = (int) (DB::fetch(
            "SELECT COUNT(*) c FROM lab_orders WHERE company_id = ? AND status IN ('sample_collected','processing','partially_completed')",
            [$cid]
        )['c'] ?? 0);
        $completed = (int) (DB::fetch(
            "SELECT COUNT(*) c FROM lab_orders WHERE company_id = ? AND status = 'completed'",
            [$cid]
        )['c'] ?? 0);

        return [
            'total' => $total,
            'billed' => Money::round($billed),
            'pending' => $pending,
            'in_progress' => $inProgress,
            'completed' => $completed,
        ];
    }

    /**
     * Front-desk "Start": mark every pending test as sample collected (order moves to in progress).
     */
    public function startOrder(int $orderId): array
    {
        ClinicService::ensureSchema();
        $order = DB::fetch('SELECT id, status FROM lab_orders WHERE id = ? AND company_id = ?', [$orderId, Context::companyId()]);
        if (!$order) {
            throw new AppException('Lab order not found', 404);
        }
        if (in_array((string) $order['status'], ['completed', 'cancelled'], true)) {
            throw new AppException('This lab order is already closed', 422);
        }
        $items = DB::fetchAll(
            'SELECT id, status FROM lab_order_items WHERE lab_order_id = ? AND status IN ("ordered","recollection_required","sample_not_collected")',
            [$orderId]
        );
        if (!$items) {
            throw new AppException('No tests are waiting for sample collection on this order', 422);
        }
        foreach ($items as $item) {
            $this->setItemStatus($orderId, (int) $item['id'], 'sample_collected', [
                'notes' => 'Bulk start — sample collection',
            ]);
        }

        return $this->getOrder($orderId);
    }

    public function orders(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['o.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['status']) && in_array($q['status'], self::ORDER_STATUSES, true)) {
            $where[] = 'o.status = ?';
            $params[] = $q['status'];
        }
        if (!empty($q['in_progress'])) {
            $where[] = "o.status IN ('sample_collected','processing','partially_completed')";
        }
        // "Exceptions": the orders that need a human decision — a lost, rejected,
        // uncollected or still-missing sample, or a patient who went away. This is
        // a test-level filter on purpose: it must not depend on the order status.
        if (!empty($q['exceptions'])) {
            $where[] = "EXISTS (SELECT 1 FROM lab_order_items li WHERE li.lab_order_id = o.id
                        AND li.status IN ('sample_not_collected','sample_rejected','sample_lost','recollection_required','patient_refused','patient_left','patient_did_not_return'))";
        }
        // Results tab: orders that own at least one released result (a partially
        // resulted order belongs here too — its real status is shown as-is).
        if (!empty($q['has_results'])) {
            $where[] = "EXISTS (SELECT 1 FROM lab_order_items li WHERE li.lab_order_id = o.id AND li.status = 'completed')";
        }
        if (!empty($q['patient_id'])) {
            $where[] = 'o.patient_id = ?';
            $params[] = (int) $q['patient_id'];
        }
        if (!empty($q['doctor_id'])) {
            $where[] = 'o.doctor_id = ?';
            $params[] = (int) $q['doctor_id'];
        }
        if (($q['range'] ?? '') === 'pending') {
            $where[] = "o.status NOT IN ('completed','cancelled')";
        }
        if (!empty($q['date'])) {
            $where[] = 'o.order_date = ?';
            $params[] = $q['date'];
        } elseif (($q['range'] ?? '') === 'today') {
            $where[] = 'o.order_date = ?';
            $params[] = date('Y-m-d');
        }
        if (!empty($q['from']) && !empty($q['to'])) {
            $where[] = 'o.order_date BETWEEN ? AND ?';
            $params[] = $q['from'];
            $params[] = $q['to'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(o.order_no LIKE ? OR p.full_name LIKE ? OR p.mrn LIKE ? OR p.phone LIKE ?
                         OR COALESCE(d.full_name, vd.full_name) LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $joins = ' FROM lab_orders o
             JOIN patients p ON p.id = o.patient_id
             LEFT JOIN visits v ON v.id = o.visit_id
             LEFT JOIN doctors d ON d.id = o.doctor_id
             LEFT JOIN doctors vd ON vd.id = v.doctor_id';
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c' . $joins . ' WHERE ' . $sqlWhere,
            $params
        )['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT o.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    COALESCE(d.full_name, vd.full_name) AS doctor_name,
                    COALESCE(o.doctor_id, v.doctor_id) AS effective_doctor_id,
                    CASE WHEN d.id IS NOT NULL THEN "order"
                         WHEN vd.id IS NOT NULL THEN "visit"
                         ELSE "" END AS doctor_source,
                    v.visit_no,
                    cu.full_name AS requested_by_name,
                    (SELECT COUNT(*) FROM lab_order_items li WHERE li.lab_order_id = o.id) AS test_count,
                    (SELECT COUNT(*) FROM lab_order_items li WHERE li.lab_order_id = o.id AND li.status = "completed") AS completed_count,
                    (SELECT MAX(li.result_at) FROM lab_order_items li WHERE li.lab_order_id = o.id) AS last_result_at,
                    (SELECT COUNT(*) FROM lab_order_items li WHERE li.lab_order_id = o.id
                       AND li.status IN ("sample_not_collected","sample_rejected","sample_lost","recollection_required","patient_refused","patient_left","patient_did_not_return")) AS exception_count'
            . $joins . '
             LEFT JOIN users cu ON cu.id = o.created_by
             WHERE ' . $sqlWhere . '
             ORDER BY o.order_date DESC, o.id DESC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function getOrder(int $id): array
    {
        ClinicService::ensureSchema();
        $exists = DB::fetch('SELECT id FROM lab_orders WHERE id = ? AND company_id = ?', [$id, Context::companyId()]);
        if (!$exists) {
            throw new AppException('Lab order not found', 404);
        }
        $this->ensureOrderScanCodes($id);
        $row = DB::fetch(
            'SELECT o.*, p.full_name AS patient_name, p.mrn, p.phone AS patient_phone,
                    p.date_of_birth, p.gender, p.address AS patient_address,
                    p.city AS patient_city, p.blood_group,
                    COALESCE(d.full_name, vd.full_name) AS doctor_name,
                    COALESCE(o.doctor_id, v.doctor_id) AS effective_doctor_id,
                    CASE WHEN d.id IS NOT NULL THEN "order"
                         WHEN vd.id IS NOT NULL THEN "visit"
                         ELSE "" END AS doctor_source,
                    v.visit_no, v.visit_date,
                    cu.full_name AS created_by_name,
                    su.full_name AS status_by_name
             FROM lab_orders o
             JOIN patients p ON p.id = o.patient_id
             LEFT JOIN doctors d ON d.id = o.doctor_id
             LEFT JOIN visits v ON v.id = o.visit_id
             LEFT JOIN doctors vd ON vd.id = v.doctor_id
             LEFT JOIN users cu ON cu.id = o.created_by
             LEFT JOIN users su ON su.id = o.status_by
             WHERE o.id = ? AND o.company_id = ?',
            [$id, Context::companyId()]
        );
        $row['age'] = PatientService::age($row['date_of_birth'] ?? null);
        $row['status_label'] = self::statusLabel((string) $row['status']);
        $row['items'] = DB::fetchAll(
            'SELECT li.*, lt.name AS test_name, lt.code AS test_code, lt.specimen,
                    t.full_name AS technician_name, sb.full_name AS status_by_name
             FROM lab_order_items li
             JOIN lab_tests lt ON lt.id = li.lab_test_id
             LEFT JOIN users t ON t.id = li.technician_id
             LEFT JOIN users sb ON sb.id = li.status_by
             WHERE li.lab_order_id = ? ORDER BY li.id ASC',
            [$id]
        );
        // Per-test capability + picklist, so the buttons and the status modal are
        // driven by the same rules the backend enforces (never the other way).
        $amendments = $this->resultAmendmentCounts($id);
        foreach ($row['items'] as $i => $item) {
            $status = (string) $item['status'];
            $row['items'][$i]['status_label'] = self::statusLabel($status);
            $row['items'][$i]['can_enter_result'] = in_array($status, self::RESULT_STATUSES, true);
            $row['items'][$i]['can_request_recollection'] = in_array($status, self::RECOLLECTABLE_STATUSES, true);
            // A released (completed) result is only editable through the audited
            // Amend action, and only for users allowed to override finished work.
            $row['items'][$i]['can_amend_result'] = $status === 'completed'
                && AuthorizationService::can('laborders.override');
            $row['items'][$i]['result_amendments'] = $amendments[(int) $item['id']]['count'] ?? 0;
            $row['items'][$i]['result_amended_at'] = $amendments[(int) $item['id']]['last_at'] ?? null;
            // The clinical assessment travels with the result, so the page, the
            // printed report and any other reader show the same flag.
            $row['items'][$i]['result_flag'] = self::resultFlag($item);
            $row['items'][$i]['allowed_transitions'] = $this->allowedTransitions($status);
        }
        // The header shows the real last activity, which can be a test-level
        // collection/result even when the derived order status did not move.
        $lastAt = (string) ($row['updated_at'] ?: $row['created_at'] ?: '');
        $lastBy = (string) ($row['status_by_name'] ?? '');
        foreach ($row['items'] as $item) {
            $at = (string) ($item['status_at'] ?: $item['result_at'] ?: '');
            if ($at !== '' && strcmp($at, $lastAt) >= 0) {
                $lastAt = $at;
                $lastBy = (string) ($item['status_by_name'] ?: $lastBy);
            }
        }
        $row['last_activity_at'] = $lastAt;
        $row['last_activity_by'] = $lastBy;
        $row['counts'] = $this->statusCounts($row['items']);
        // The full audit trail of this order (status, reason, notes, user, time).
        $row['history'] = $this->statusHistory((int) $id);
        return $row;
    }

    /**
     * What a test may become right now, ready for the "Update status" picklist.
     * Override-only targets (reopening a withdrawn result or a cancelled test)
     * are hidden from users without `laborders.override`, so the UI never offers
     * an action the backend would refuse.
     */
    public function allowedTransitions(string $from, ?bool $withOverride = null): array
    {
        $targets = self::TRANSITIONS[$from] ?? [];
        if (!$targets) {
            return [];
        }
        $withOverride = $withOverride ?? AuthorizationService::can('laborders.override');
        if (in_array($from, self::SENSITIVE_STATUSES, true) && !$withOverride) {
            return [];
        }
        $out = [];
        foreach ($targets as $status) {
            $out[] = [
                'status' => $status,
                'label' => self::statusLabel($status),
                'reason_required' => in_array($status, self::REASON_REQUIRED, true),
                'override' => in_array($status, self::SENSITIVE_STATUSES, true) || in_array($from, self::SENSITIVE_STATUSES, true),
            ];
        }
        return $out;
    }

    public function createOrder(array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($data) {
            $cid = Context::companyId();
            $patientId = (int) ($data['patient_id'] ?? 0);
            if ($patientId <= 0 || !DB::fetch('SELECT id FROM patients WHERE id = ? AND company_id = ?', [$patientId, $cid])) {
                throw new AppException('Select a patient', 422);
            }
            $tests = $data['items'] ?? ($data['test_ids'] ?? []);
            if (!is_array($tests) || !$tests) {
                throw new AppException('Select at least one test', 422);
            }
            $doctorId = (int) ($data['doctor_id'] ?? 0) ?: null;
            $visitId = (int) ($data['visit_id'] ?? 0) ?: null;
            if ($visitId) {
                $visit = DB::fetch('SELECT id, patient_id, doctor_id FROM visits WHERE id = ? AND company_id = ?', [$visitId, $cid]);
                if (!$visit) {
                    throw new AppException('Visit not found', 422);
                }
                // A visit belongs to exactly one patient: never let a stale form
                // link this order (and its doctor) to another patient's encounter.
                if ((int) $visit['patient_id'] !== $patientId) {
                    throw new AppException('The selected visit does not belong to this patient', 422);
                }
                if (!$doctorId) {
                    $doctorId = $visit['doctor_id'] ? (int) $visit['doctor_id'] : null;
                }
            }
            if ($doctorId && !DB::fetch('SELECT id FROM doctors WHERE id = ? AND company_id = ?', [$doctorId, $cid])) {
                throw new AppException('Select a valid doctor', 422);
            }
            $branchId = (int) ($data['branch_id'] ?? Context::branchId());
            if ($branchId <= 0) {
                throw new AppException('Select a branch', 422);
            }
            AuthorizationService::assertBranch($branchId);
            // Whole-order discount: it is money, so it needs its own permission,
            // and it can never exceed what the selected tests actually cost.
            $discount = Money::round($data['discount_amount'] ?? ($data['discount'] ?? 0));
            if ((float) $discount < 0) {
                throw new AppException('Discount cannot be negative', 422);
            }
            if ((float) $discount > 0) {
                AuthorizationService::requirePermission('laborders.discount');
            }
            $no = DocumentNumber::next($cid, 'LAB', 'LAB-');
            $orderDate = !empty($data['order_date']) ? $data['order_date'] : date('Y-m-d');
            $id = DB::insert('lab_orders', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'visit_id' => $visitId,
                'order_no' => $no,
                'order_date' => $orderDate,
                'priority' => ($data['priority'] ?? 'routine') === 'urgent' ? 'urgent' : 'routine',
                'status' => 'ordered',
                'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
                'total_amount' => 0,
                'discount_amount' => 0,
                'created_by' => Context::userId(),
            ]);
            $subtotal = 0.0;
            $line = 0;
            foreach ($tests as $t) {
                $line++;
                $testId = is_array($t) ? (int) ($t['lab_test_id'] ?? $t['id'] ?? 0) : (int) $t;
                if ($testId <= 0) {
                    throw new AppException('Invalid test on line ' . $line, 422);
                }
                $test = DB::fetch('SELECT * FROM lab_tests WHERE id = ? AND company_id = ?', [$testId, $cid]);
                if (!$test) {
                    throw new AppException('Test not found on line ' . $line, 422);
                }
                $price = (float) $test['price'];
                $subtotal += $price;
                $itemId = DB::insert('lab_order_items', [
                    'lab_order_id' => $id,
                    'lab_test_id' => $testId,
                    'status' => 'ordered',
                    'price' => Money::round($price),
                    'reference_range' => $test['reference_range'],
                    'result_unit' => $test['unit'],
                ]);
                DB::update('lab_order_items', [
                    'slip_no' => $this->buildItemSlipNo((int) $itemId, $orderDate),
                ], 'id = ?', [(int) $itemId]);
            }
            DB::update('lab_orders', [
                'qr_token' => $this->buildOrderQrToken((int) $id, $no, $orderDate),
            ], 'id = ?', [$id]);
            if ((float) $discount > (float) $subtotal) {
                throw new AppException('Discount cannot be higher than the order subtotal', 422);
            }
            $net = Money::round((float) $subtotal - (float) $discount);
            DB::update('lab_orders', [
                'total_amount' => $net,
                'discount_amount' => Money::round($discount),
            ], 'id = ?', [$id]);
            AuditService::log('CREATE', 'lab_order', $id, null, [
                'order_no' => $no,
                'patient_id' => $patientId,
                'subtotal' => Money::round($subtotal),
                'discount' => Money::round($discount),
                'total' => $net,
            ]);
            return $this->getOrder($id);
        });
    }

    /**
     * Move one test through the workflow: sample collected, processing, sample
     * lost/rejected, patient left/refused, cancelled, recollection required…
     *
     * Validated server-side, in this order: real test of this order → known
     * status → not a no-op → allowed transition → override grant (finished test)
     * → reason when the status demands one. A completed test is never reachable
     * from here: it is completed by entering a result.
     */
    public function setItemStatus(int $orderId, int $itemId, string $status, array $data = []): array
    {
        ClinicService::ensureSchema();
        $status = strtolower(trim($status));
        if (!in_array($status, self::ITEM_STATUSES, true)) {
            throw new AppException('Invalid lab status', 422);
        }
        if ($status === 'completed') {
            throw new AppException('A test is completed by entering its result — use Enter result', 422);
        }
        $item = $this->findItem($orderId, $itemId);
        $from = (string) $item['status'];
        if ($from === $status) {
            throw new AppException('This test is already "' . self::statusLabel($status) . '"', 422);
        }
        $allowed = array_column($this->allowedTransitions($from, true), 'status');
        if (!in_array($status, $allowed, true)) {
            throw new AppException(
                'A test that is "' . self::statusLabel($from) . '" cannot be moved to "' . self::statusLabel($status) . '"',
                422
            );
        }
        // Reopening a finished test rewrites a released result: override only.
        if (in_array($from, self::SENSITIVE_STATUSES, true)) {
            AuthorizationService::requirePermission('laborders.override');
        }
        $reason = trim((string) ($data['reason'] ?? ''));
        $notes = trim((string) ($data['notes'] ?? ''));
        if (in_array($status, self::REASON_REQUIRED, true) && $reason === '') {
            throw new AppException('A reason is required to mark a test as "' . self::statusLabel($status) . '"', 422);
        }
        $row = [
            'status' => $status,
            'status_reason' => $reason !== '' ? $reason : null,
            'status_notes' => $notes !== '' ? $notes : null,
            'status_at' => date('Y-m-d H:i:s'),
            'status_by' => Context::userId(),
        ];
        if ($status === 'sample_collected') {
            $row['collected_at'] = date('Y-m-d H:i:s');
        }
        DB::update('lab_order_items', $row, 'id = ?', [$itemId]);
        $this->logStatus('STATUS', $orderId, $itemId, $from, $status, $reason, $notes);
        $this->refreshOrderStatus($orderId);
        return $this->getOrder($orderId);
    }

    /**
     * Amend a released result.
     *
     * A completed test cannot re-enter the normal result flow (saveResult only
     * accepts a test that owns a valid sample). Correcting it is therefore an
     * explicit, permissioned amendment: the old value stays in the audit trail
     * forever and the report shows the amendment count and time.
     */
    public function amendResult(int $orderId, int $itemId, array $data): array
    {
        ClinicService::ensureSchema();
        $item = $this->findItem($orderId, $itemId);
        if ((string) $item['status'] !== 'completed') {
            throw new AppException('Only a completed result can be amended — use Enter result first', 422);
        }
        AuthorizationService::requirePermission('laborders.override');
        $value = trim((string) ($data['result_value'] ?? ''));
        if ($value === '') {
            throw new AppException('Enter the corrected result value', 422);
        }
        $unit = trim((string) ($data['result_unit'] ?? ($item['result_unit'] ?? ''))) ?: null;
        $range = trim((string) ($data['reference_range'] ?? ($item['reference_range'] ?? ''))) ?: null;
        $notes = trim((string) ($data['result_notes'] ?? ($item['result_notes'] ?? ''))) ?: null;
        $reason = trim((string) ($data['reason'] ?? ''));
        $old = [
            'status' => 'completed',
            'label' => self::statusLabel('completed'),
            'value' => $item['result_value'],
            'unit' => $item['result_unit'],
            'reference_range' => $item['reference_range'],
            'notes' => $item['result_notes'],
        ];
        if ($value === (string) $item['result_value']
            && $unit === ($item['result_unit'] ?? null)
            && $range === ($item['reference_range'] ?? null)
            && $notes === ($item['result_notes'] ?? null)) {
            throw new AppException('The amended result is identical to the stored one', 422);
        }
        $now = date('Y-m-d H:i:s');
        DB::update('lab_order_items', [
            'result_value' => $value,
            'result_unit' => $unit,
            'reference_range' => $range,
            'result_notes' => $notes,
            'status_at' => $now,
            'status_by' => Context::userId(),
            'result_at' => $now,
            'technician_id' => Context::userId(),
        ], 'id = ?', [$itemId]);
        AuditService::log('AMEND', 'lab_order_item', $itemId, $old, [
            'status' => 'completed',
            'label' => self::statusLabel('completed'),
            'order_id' => $orderId,
            'item_id' => $itemId,
            'value' => $value,
            'unit' => $unit,
            'reference_range' => $range,
            'notes' => $notes,
            'reason' => $reason !== '' ? $reason : null,
        ]);
        return $this->getOrder($orderId);
    }

    /**
     * How many times each test's result was amended, and when the last
     * amendment happened — shown beside the result and in its history.
     *
     * @return array<int,array{count:int,last_at:?string}>
     */
    private function resultAmendmentCounts(int $orderId): array
    {
        $rows = DB::fetchAll(
            "SELECT entity_id, COUNT(*) AS c, MAX(created_at) AS last_at
             FROM audit_logs
             WHERE company_id = ? AND action = 'AMEND' AND entity_type = 'lab_order_item'
               AND entity_id IN (SELECT id FROM lab_order_items WHERE lab_order_id = ?)
             GROUP BY entity_id",
            [Context::companyId(), $orderId]
        );
        $out = [];
        foreach ($rows as $r) {
            $out[(int) $r['entity_id']] = [
                'count' => (int) ($r['c'] ?? 0),
                'last_at' => $r['last_at'] ?? null,
            ];
        }
        return $out;
    }

    /** One laboratory test of an order, with its order context. */
    private function findItem(int $orderId, int $itemId): array
    {
        $item = DB::fetch(
            'SELECT li.*, lt.name AS test_name, o.company_id, o.patient_id, o.doctor_id
             FROM lab_order_items li
             JOIN lab_orders o ON o.id = li.lab_order_id
             LEFT JOIN lab_tests lt ON lt.id = li.lab_test_id
             WHERE li.id = ? AND li.lab_order_id = ? AND o.company_id = ?',
            [$itemId, $orderId, Context::companyId()]
        );
        if (!$item) {
            throw new AppException('Lab order item not found', 404);
        }
        return $item;
    }

    /**
     * Ask for a new sample for a lost, rejected or uncollectable sample.
     *
     * The original test row is reused — the order/test relationship never
     * changes and no duplicate order is invented. The failed attempt stays in the
     * history, and the recollection counter makes a repeat visible.
     */
    public function requestRecollection(int $orderId, int $itemId, array $data = []): array
    {
        ClinicService::ensureSchema();
        $item = $this->findItem($orderId, $itemId);
        $from = (string) $item['status'];
        if (!in_array($from, self::RECOLLECTABLE_STATUSES, true)) {
            throw new AppException('A recollection can only be requested after a lost, rejected or uncollected sample', 422);
        }
        // The reason of the failed sample carries over unless a new one is given.
        $reason = trim((string) ($data['reason'] ?? '')) ?: trim((string) ($item['status_reason'] ?? ''));
        if ($reason === '') {
            throw new AppException('A reason is required to request a recollection', 422);
        }
        $notes = trim((string) ($data['notes'] ?? '')) ?: trim((string) ($item['status_notes'] ?? ''));
        $now = date('Y-m-d H:i:s');
        DB::update('lab_order_items', [
            'status' => 'recollection_required',
            'status_reason' => $reason,
            'status_notes' => $notes !== '' ? $notes : null,
            'status_at' => $now,
            'status_by' => Context::userId(),
            'recollection_requested_at' => $now,
            'recollection_count' => (int) ($item['recollection_count'] ?? 0) + 1,
        ], 'id = ?', [$itemId]);
        $this->logStatus('RECOLLECT', $orderId, $itemId, $from, 'recollection_required', $reason, $notes);
        $this->refreshOrderStatus($orderId);
        return $this->getOrder($orderId);
    }

    /** One audit row per transition — the audit trail *is* the status history. */
    private function logStatus(string $action, int $orderId, int $itemId, ?string $from, string $to, string $reason = '', string $notes = ''): void
    {
        $payload = [
            'status' => $to,
            'label' => self::statusLabel($to),
            'order_id' => $orderId,
            'item_id' => $itemId,
        ];
        if ($reason !== '') {
            $payload['reason'] = $reason;
        }
        if ($notes !== '') {
            $payload['notes'] = $notes;
        }
        $old = $from !== null ? ['status' => $from, 'label' => self::statusLabel($from)] : null;
        AuditService::log($action, 'lab_order_item', $itemId, $old, $payload);
    }

    /**
     * Enter a result for a lab order item and mark it completed.
     *
     * Only a test with a valid sample can be resulted: cancelled, refused, lost,
     * rejected, did-not-return and recollection-required tests are refused here,
     * so a result can never be attached to a sample that does not exist.
     */
    public function saveResult(int $orderId, int $itemId, array $data): array
    {
        ClinicService::ensureSchema();
        $item = $this->findItem($orderId, $itemId);
        if (!in_array((string) $item['status'], self::RESULT_STATUSES, true)) {
            $message = 'A test that is "' . self::statusLabel((string) $item['status']) . '" cannot receive a result';
            if (in_array((string) $item['status'], self::RECOLLECTABLE_STATUSES, true)) {
                $message .= ' — collect a new sample first';
            }
            throw new AppException($message, 422);
        }
        $value = trim((string) ($data['result_value'] ?? ''));
        if ($value === '') {
            throw new AppException('Enter the result value', 422);
        }
        $from = (string) $item['status'];
        $now = date('Y-m-d H:i:s');
        DB::update('lab_order_items', [
            'result_value' => $value,
            'result_unit' => trim((string) ($data['result_unit'] ?? ($item['result_unit'] ?? ''))) ?: null,
            'reference_range' => trim((string) ($data['reference_range'] ?? ($item['reference_range'] ?? ''))) ?: null,
            'result_notes' => trim((string) ($data['result_notes'] ?? '')) ?: null,
            'status' => 'completed',
            // The current state has no exception reason any more; the reason the
            // sample was once rejected or lost stays in the audit trail forever.
            'status_reason' => null,
            'status_notes' => null,
            'status_at' => $now,
            'status_by' => Context::userId(),
            'result_at' => $now,
            'technician_id' => Context::userId(),
            'collected_at' => $item['collected_at'] ?: $now,
        ], 'id = ?', [$itemId]);
        // One audit row carries both the status transition and the released value.
        AuditService::log('RESULT', 'lab_order_item', $itemId,
            ['status' => $from, 'label' => self::statusLabel($from)],
            [
                'status' => 'completed',
                'label' => self::statusLabel('completed'),
                'order_id' => $orderId,
                'item_id' => $itemId,
                'value' => $value,
            ]
        );
        $this->refreshOrderStatus($orderId);
        return $this->getOrder($orderId);
    }

    /**
     * The order status is always derived from its tests — never set by hand.
     *
     * Reads as: every test completed → Completed; every test closed without a
     * result (cancelled / patient left / refused / did not return) → Cancelled;
     * some completed but not all → Partially completed; otherwise still on the
     * bench → Processing / Sample collected / Pending. A single lost sample can
     * therefore never cancel a whole order.
     */
    public function deriveOrderStatus(array $itemStatuses): string
    {
        $total = count($itemStatuses);
        if (!$total) {
            return 'ordered';
        }
        $completed = 0;
        $closed = 0;
        $processing = 0;
        $collected = 0;
        foreach ($itemStatuses as $status) {
            $status = (string) $status;
            if ($status === 'completed') {
                $completed++;
            } elseif (in_array($status, self::CLOSED_STATUSES, true)) {
                $closed++;
            } elseif (in_array($status, self::POSTPONED_STATUSES, true) || $status === 'processing') {
                $processing++;
            } elseif ($status === 'sample_collected') {
                $collected++;
            }
        }
        if ($completed === $total) {
            return 'completed';
        }
        if ($closed === $total) {
            return 'cancelled';
        }
        if ($completed > 0) {
            return 'partially_completed';
        }
        if ($processing > 0) {
            return 'processing';
        }
        if ($collected > 0) {
            return 'sample_collected';
        }
        return 'ordered';
    }

    /** Recompute and persist the derived order status (audited when it moves). */
    public function refreshOrderStatus(int $orderId): string
    {
        $items = DB::fetchAll('SELECT status FROM lab_order_items WHERE lab_order_id = ?', [$orderId]);
        $status = $this->deriveOrderStatus(array_column($items, 'status'));
        $current = DB::fetch('SELECT status FROM lab_orders WHERE id = ?', [$orderId]);
        if (!$current || (string) $current['status'] === $status) {
            return $status;
        }
        DB::update('lab_orders', [
            'status' => $status,
            'status_at' => date('Y-m-d H:i:s'),
            'status_by' => Context::userId(),
        ], 'id = ?', [$orderId]);
        AuditService::log('UPDATE', 'lab_order', $orderId,
            ['status' => $current['status'], 'label' => self::statusLabel((string) $current['status'])],
            ['status' => $status, 'label' => self::statusLabel($status), 'derived' => true]
        );
        return $status;
    }

    /**
     * Cancel a whole order.
     *
     * Every test keeps its own row, status, reason and history — nothing is
     * deleted, and tests that already have a released result keep it. The order
     * status is then derived again, so an order whose tests were all cancelled
     * reads "Cancelled" while a mixed one stays "Partially completed".
     */
    public function cancelOrder(int $orderId, array $data = []): array
    {
        ClinicService::ensureSchema();
        $order = DB::fetch('SELECT * FROM lab_orders WHERE id = ? AND company_id = ?', [$orderId, Context::companyId()]);
        if (!$order) {
            throw new AppException('Lab order not found', 404);
        }
        if ((string) $order['status'] === 'cancelled') {
            throw new AppException('This lab order is already cancelled', 422);
        }
        $items = DB::fetchAll('SELECT id, status, status_reason, status_notes FROM lab_order_items WHERE lab_order_id = ?', [$orderId]);
        if ($items && !array_diff(array_column($items, 'status'), ['completed'])) {
            throw new AppException('Every test on this order has a released result — cancel the individual tests instead', 422);
        }
        $reason = trim((string) ($data['reason'] ?? ''));
        $notes = trim((string) ($data['notes'] ?? ''));
        // Cancelling is a clinical decision: it is never silent, and the reason
        // is kept on the order and on every test it closes.
        if ($reason === '') {
            throw new AppException('A reason is required to cancel a lab order', 422);
        }
        $now = date('Y-m-d H:i:s');
        foreach ($items as $item) {
            $from = (string) $item['status'];
            if ($from === 'completed' || in_array($from, self::CLOSED_STATUSES, true)) {
                continue;
            }
            $itemReason = $reason !== '' ? $reason : (trim((string) $item['status_reason']) ?: 'Lab order cancelled');
            DB::update('lab_order_items', [
                'status' => 'cancelled',
                'status_reason' => $itemReason,
                'status_notes' => $notes !== '' ? $notes : ($item['status_notes'] ?: null),
                'status_at' => $now,
                'status_by' => Context::userId(),
            ], 'id = ?', [(int) $item['id']]);
            $this->logStatus('STATUS', $orderId, (int) $item['id'], $from, 'cancelled', $itemReason, $notes);
        }
        DB::update('lab_orders', [
            'status_reason' => $reason !== '' ? $reason : null,
            'status_notes' => $notes !== '' ? $notes : null,
            'status_at' => $now,
            'status_by' => Context::userId(),
        ], 'id = ?', [$orderId]);
        $status = $this->refreshOrderStatus($orderId);
        AuditService::log('CANCEL', 'lab_order', $orderId,
            ['status' => $order['status'], 'label' => self::statusLabel((string) $order['status'])],
            ['status' => $status, 'label' => self::statusLabel($status), 'reason' => $reason, 'notes' => $notes]
        );
        return $this->getOrder($orderId);
    }

    /** Summary counts the detail page shows next to the order badge. */
    private function statusCounts(array $items): array
    {
        $counts = ['tests' => count($items), 'pending' => 0, 'in_progress' => 0, 'completed' => 0, 'exceptions' => 0, 'closed' => 0];
        foreach ($items as $item) {
            $status = (string) $item['status'];
            if ($status === 'completed') {
                $counts['completed']++;
            } elseif (in_array($status, self::CLOSED_STATUSES, true)) {
                $counts['closed']++;
            } elseif (in_array($status, self::POSTPONED_STATUSES, true)) {
                $counts['exceptions']++;
            } elseif ($status === 'ordered') {
                $counts['pending']++;
            } else {
                $counts['in_progress']++;
            }
        }
        return $counts;
    }

    /**
     * Every recorded transition of this order: test status, reason, notes, who
     * and when — read straight out of the shared audit trail, so there is no
     * second history table to keep in sync (and none to lose).
     */
    public function statusHistory(int $orderId, int $limit = 200): array
    {
        ClinicService::ensureSchema();
        $limit = max(1, min(500, $limit));
        $rows = DB::fetchAll(
            "SELECT a.id, a.action, a.entity_type, a.entity_id, a.user_id, a.old_values,
                    a.new_values, a.created_at, u.full_name AS user_name, u.username,
                    li.lab_test_id, lt.name AS test_name
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             LEFT JOIN lab_order_items li ON a.entity_type = 'lab_order_item' AND li.id = a.entity_id
             LEFT JOIN lab_tests lt ON lt.id = li.lab_test_id
             WHERE a.company_id = ?
               AND ((a.entity_type = 'lab_order_item'
                     AND a.entity_id IN (SELECT id FROM lab_order_items WHERE lab_order_id = ?))
                 OR (a.entity_type IN ('lab_order', 'lab_orders') AND a.entity_id = ?))
             ORDER BY a.id DESC
             LIMIT " . $limit,
            [Context::companyId(), $orderId, $orderId]
        );
        return array_map([$this, 'decorateHistory'], $rows);
    }

    private function decorateHistory(array $row): array
    {
        $old = json_decode((string) $row['old_values'], true) ?: [];
        $new = json_decode((string) $row['new_values'], true) ?: [];
        $from = isset($old['status']) ? (string) $old['status'] : null;
        $to = isset($new['status']) ? (string) $new['status'] : null;
        $entry = [
            'id' => (int) $row['id'],
            'at' => $row['created_at'],
            'action' => (string) $row['action'],
            'entity' => (string) $row['entity_type'],
            'is_test' => $row['entity_type'] === 'lab_order_item',
            'item_id' => $row['entity_type'] === 'lab_order_item' ? (int) $row['entity_id'] : null,
            'test_name' => $row['test_name'] ?: null,
            'from_status' => $from,
            'from_label' => $from !== null ? self::statusLabel($from) : null,
            'to_status' => $to,
            'to_label' => $to !== null ? self::statusLabel($to) : null,
            'reason' => $new['reason'] ?? null,
            'notes' => $new['notes'] ?? null,
            'value' => $new['value'] ?? null,
            'previous_value' => $old['value'] ?? null,
            'derived' => !empty($new['derived']),
            'user_id' => $row['user_id'] ? (int) $row['user_id'] : null,
            'user_name' => $row['user_name'] ?: ($row['username'] ?: null),
        ];
        $entry['label'] = $this->historyLabel($entry);
        return $entry;
    }

    /** Short, human sentence for one history entry (newest first on screen). */
    private function historyLabel(array $entry): string
    {
        $action = (string) $entry['action'];
        if ($action === 'CREATE') {
            return 'Order raised';
        }
        if ($action === 'RESULT') {
            return 'Result recorded — ' . ($entry['to_label'] ?: 'Completed');
        }
        if ($action === 'RECOLLECT') {
            return 'Recollection requested';
        }
        if ($action === 'AMEND') {
            $before = $entry['previous_value'] ?? null;
            $after = $entry['value'] ?? null;
            return 'Result amended' . ($before !== null && $after !== null
                ? ' — ' . $before . ' → ' . $after
                : '');
        }
        if ($action === 'CANCEL') {
            return 'Order cancelled';
        }
        if ($entry['from_label'] && $entry['to_label']) {
            return $entry['from_label'] . ' → ' . $entry['to_label'];
        }
        return $entry['to_label'] ?: ucfirst(strtolower($action));
    }

    /**
     * Lab results for a patient (used by the patient profile and doctor view).
     */
    public function resultsForPatient(int $patientId): array
    {
        ClinicService::ensureSchema();
        $rows = DB::fetchAll(
            'SELECT o.id AS order_id, o.order_no, o.order_date, o.status AS order_status,
                    li.id AS item_id, lt.name AS test_name, li.result_value, li.result_unit,
                    li.reference_range, li.result_notes, li.status, li.result_at
             FROM lab_order_items li
             JOIN lab_orders o ON o.id = li.lab_order_id
             JOIN lab_tests lt ON lt.id = li.lab_test_id
             WHERE o.patient_id = ? AND o.company_id = ?
             ORDER BY o.id DESC, li.id ASC',
            [$patientId, Context::companyId()]
        );
        foreach ($rows as $i => $row) {
            $rows[$i]['result_flag'] = self::resultFlag($row);
        }
        return $rows;
    }
}
