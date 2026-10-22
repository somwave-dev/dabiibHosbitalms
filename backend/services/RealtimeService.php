<?php

/**
 * The read side of the global sync bus.
 *
 * Nothing is published explicitly: every mutation already calls
 * `AuditService::log()`, and `audit_logs.id` is an AUTO_INCREMENT primary key, so
 * the audit trail *is* the event stream. A client keeps `cursor` = the last id it
 * saw, sends it back as `?since=`, and receives only the delta. That gives
 * exactly-once, ordered, gap-free delivery without a message broker, an extra
 * table, or writes on the hot path.
 *
 * This service turns those rows into addressable events:
 *
 *   audit row                                 event
 *   CREATE  appointment  patient_id=12   →     appointment.created  scope{patient_id:12}
 *   UPDATE  prescriptions patient_id=12  →     prescription.updated scope{patient_id:12,visit_id:4}
 *   POST    sales_invoice                →     sales_invoice.posted scope{customer_id:9,branch_id:1}
 *
 * Two shapes are produced for the same change: a coarse `topic`
 * (catalog · sales · purchasing · inventory · accounting · clinic · admin ·
 * alerts · other) so list pages can reload cheaply, and a fine `event` +
 * `scope` so one component on a page can reload without the page re-rendering.
 *
 * Scope keys are *enriched* from the row that changed (whitelisted foreign keys,
 * then the same treatment for its parents, two hops deep). That is what lets a
 * patient page listen for `{ patient_id: 12 }` and ignore pharmacy noise.
 *
 * See docs/REALTIME-SYNC.md for the wire contract and the full catalogue.
 */
class RealtimeService
{
    /**
     * audit entity_type → coarse client topic. Matched by ordered prefix so new
     * entity types are classified automatically. Order resolves collisions:
     * `purchase_invoice` must hit purchasing before sales claims `*invoice`, and
     * `purchase_order` before sales claims `order*`.
     */
    private const TOPIC_PREFIXES = [
        // Clinic / pharmacy layer
        ['patient', 'clinic'], ['doctor', 'clinic'], ['appointment', 'clinic'],
        ['visit', 'clinic'], ['prescription', 'clinic'], ['diagnosis', 'clinic'],
        ['lab_', 'clinic'], ['dispens', 'clinic'], ['clinic', 'clinic'],
        // Purchasing
        ['purchase_', 'purchasing'], ['purchase', 'purchasing'],
        ['supplier', 'purchasing'], ['goods_receipt', 'purchasing'],
        ['delivery', 'purchasing'], ['grn', 'purchasing'],
        // Inventory
        ['stock_', 'inventory'], ['stock', 'inventory'], ['inventory', 'inventory'],
        ['adjustment', 'inventory'], ['transfer', 'inventory'],
        ['batch', 'inventory'], ['serial', 'inventory'],
        ['location', 'inventory'], ['warehouse', 'inventory'],
        // Accounting
        ['journal', 'accounting'], ['expense', 'accounting'],
        ['account', 'accounting'], ['cash_session', 'accounting'],
        ['money_', 'accounting'], ['cash', 'accounting'], ['payable', 'accounting'],
        // Catalog
        ['product', 'catalog'], ['variant', 'catalog'], ['category', 'catalog'],
        ['brand', 'catalog'], ['size', 'catalog'], ['color', 'catalog'],
        ['unit', 'catalog'], ['bundle', 'catalog'], ['image', 'catalog'],
        ['sku', 'catalog'], ['tax', 'catalog'],
        // Sales
        ['sales_', 'sales'], ['sale', 'sales'], ['invoice', 'sales'],
        ['quotation', 'sales'], ['order', 'sales'], ['return', 'sales'],
        ['customer', 'sales'], ['payment', 'sales'], ['receipt', 'sales'],
        ['pos', 'sales'], ['allocate', 'sales'],
        // Alerts
        ['notification', 'alerts'], ['alert', 'alerts'],
        // People / admin
        ['user', 'admin'], ['employee', 'admin'], ['department', 'admin'],
        ['position', 'admin'], ['company', 'admin'], ['branch', 'admin'],
        ['role', 'admin'], ['privilege', 'admin'], ['setting', 'admin'],
        ['import', 'admin'], ['password_reset', 'admin'], ['login', 'admin'],
    ];

    /** Canonical topic vocabulary + the permission that unlocks it. */
    private const TOPIC_PERMISSIONS = [
        'catalog' => ['products.view'],
        'sales' => ['sales.view', 'pos.use', 'customers.view'],
        'purchasing' => ['purchases.view', 'suppliers.view'],
        'inventory' => ['inventory.view', 'products.view'],
        'accounting' => ['accounting.view', 'money.view', 'reports.view', 'payments.manage'],
        'clinic' => ['patients.view', 'visits.view', 'appointments.view', 'prescriptions.view', 'laborders.view', 'pharmacy.view'],
        'admin' => ['users.manage', 'settings.manage', 'employees.view', 'audit.view'],
        'alerts' => ['notifications.view'],
        'other' => ['audit.view'],
    ];

    /**
     * audit action → past-tense verb. Anything unlisted falls back to its own
     * lowercase spelling, so a new action name never breaks the feed.
     */
    private const ACTION_VERBS = [
        'CREATE' => 'created',
        'UPDATE' => 'updated',
        'DELETE' => 'deleted',
        'POST' => 'posted',
        'VOID' => 'voided',
        'APPROVE' => 'approved',
        'APPROVE_COMPLETE' => 'completed',
        'CLOSE' => 'closed',
        'RESTORE' => 'restored',
        'ADJUSTMENT' => 'adjusted',
        'ALLOCATE' => 'allocated',
        'DISPENSE' => 'dispensed',
        'PAYMENT' => 'paid',
        'RESULT' => 'result_recorded',
        'TRANSFER' => 'transferred',
        'COST_UPDATE' => 'cost_updated',
        'RETURN_STOCK' => 'stock_returned',
        'REVERSE_DRAFT' => 'reverted',
        'LOGIN' => 'login',
        'LOGOUT' => 'logout',
    ];

    /** Cosmetic family aliases (plural / table-flavoured entity types). */
    private const FAMILY_ALIASES = [
        'pharmacy_dispensing' => 'dispensing',
        'pharmacy_dispense' => 'dispensing',
        'visit_vitals' => 'visit_vital',
        'stock_movement' => 'inventory_movement',
        'sales_invoice_item' => 'sales_invoice_item',
    ];

    /**
     * family => [table, self scope key, parent hops [[fk column, parent family]]]
     *
     * Only used for *enrichment* (scope keys), so a missing table, column or row
     * simply yields a thinner scope — never an error.
     */
    private const FAMILIES = [
        'patient' => ['patients', 'patient_id', []],
        'patient_allergy' => ['patient_allergies', 'allergy_id', [['patient_id', 'patient']]],
        'patient_history' => ['patient_medical_history', 'history_id', [['patient_id', 'patient']]],
        'doctor' => ['doctors', 'doctor_id', []],
        'appointment' => ['appointments', 'appointment_id', [['patient_id', 'patient']]],
        'visit' => ['visits', 'visit_id', [['appointment_id', 'appointment']]],
        'visit_vital' => ['visit_vitals', 'vital_id', [['visit_id', 'visit']]],
        'diagnosis' => ['diagnoses', 'diagnosis_id', [['visit_id', 'visit']]],
        'prescription' => ['prescriptions', 'prescription_id', [['visit_id', 'visit']]],
        'prescription_item' => ['prescription_items', 'prescription_item_id', [['prescription_id', 'prescription']]],
        'dispensing' => ['pharmacy_dispensings', 'dispensing_id', [['prescription_id', 'prescription']]],
        'lab_test' => ['lab_tests', 'lab_test_id', []],
        'lab_order' => ['lab_orders', 'lab_order_id', [['visit_id', 'visit']]],
        'lab_order_item' => ['lab_order_items', 'lab_order_item_id', [['lab_order_id', 'lab_order']]],
        'product' => ['products', 'product_id', []],
        'product_image' => ['product_images', 'product_image_id', [['product_id', 'product']]],
        'customer' => ['customers', 'customer_id', []],
        'supplier' => ['suppliers', 'supplier_id', []],
        'employee' => ['employees', 'employee_id', []],
        'user' => ['users', 'user_id', []],
        'sales_order' => ['sales_orders', 'sales_order_id', [['customer_id', 'customer']]],
        'sales_invoice' => ['sales_invoices', 'invoice_id', [['customer_id', 'customer'], ['sales_order_id', 'sales_order']]],
        'sales_return' => ['sales_returns', 'sales_return_id', [['customer_id', 'customer']]],
        'delivery' => ['deliveries', 'delivery_id', [['customer_id', 'customer']]],
        'purchase_request' => ['purchase_requests', 'purchase_request_id', []],
        'purchase_order' => ['purchase_orders', 'purchase_order_id', [['supplier_id', 'supplier']]],
        'goods_receipt' => ['goods_receipts', 'goods_receipt_id', [['purchase_order_id', 'purchase_order']]],
        'purchase_invoice' => ['purchase_invoices', 'purchase_invoice_id', [['supplier_id', 'supplier']]],
        'purchase_return' => ['purchase_returns', 'purchase_return_id', [['supplier_id', 'supplier']]],
        'stock_adjustment' => ['stock_adjustments', 'adjustment_id', []],
        'stock_count' => ['stock_counts', 'stock_count_id', []],
        'stock_transfer' => ['stock_transfers', 'transfer_id', []],
        'batch' => ['batches', 'batch_id', [['product_id', 'product']]],
        'inventory_transaction' => ['inventory_transactions', 'inventory_transaction_id', [['product_id', 'product']]],
        'money_account' => ['money_accounts', 'money_account_id', []],
        'money_transaction' => ['money_account_txns', 'money_transaction_id', [['money_account_id', 'money_account']]],
        'money_transfer' => ['money_account_transfers', 'transfer_id', []],
        'cash_session' => ['cash_sessions', 'cash_session_id', []],
        'payment' => ['payments', 'payment_id', []],
        'journal_entry' => ['journal_entries', 'journal_entry_id', []],
        'expense' => ['expenses', 'expense_id', []],
        'notification' => ['notifications', 'notification_id', [['user_id', 'user']]],
    ];

    /**
     * Columns copied into `scope` when present on the changed row (or on a parent
     * two hops away). Deliberately a whitelist: `scope` is a routing hint the UI
     * trusts, so it must never echo arbitrary row content.
     */
    private const SCOPE_KEYS = [
        'branch_id', 'location_id', 'department_id',
        'patient_id', 'doctor_id', 'visit_id', 'appointment_id', 'diagnosis_id',
        'prescription_id', 'prescription_item_id', 'dispensing_id', 'vital_id',
        'lab_order_id', 'lab_order_item_id', 'lab_test_id',
        'product_id', 'variant_id', 'batch_id', 'customer_id', 'supplier_id',
        'sales_order_id', 'invoice_id', 'sales_return_id', 'delivery_id',
        'purchase_request_id', 'purchase_order_id', 'goods_receipt_id',
        'purchase_invoice_id', 'purchase_return_id',
        'adjustment_id', 'stock_count_id', 'transfer_id', 'inventory_transaction_id',
        'money_account_id', 'money_transaction_id', 'cash_session_id',
        'payment_id', 'journal_entry_id', 'expense_id',
        'employee_id', 'user_id', 'technician_id', 'notification_id',
    ];

    /** Deepest parent hop resolved for a scope (keeps a burst of writes cheap). */
    private const SCOPE_DEPTH = 2;

    private const DEFAULT_SETTINGS = [
        'enabled' => true,
        'sse' => true,
        'tick_ms' => 2500,
        'lifetime' => 25,
        'heartbeat' => 15,
        'poll_ms' => 12000,
        'batch' => 200,
        'enrich' => true,
        'filter_topics' => true,
    ];

    private static ?array $settings = null;

    /** The `realtime` block of backend/config/settings.php (cached per request). */
    public static function settings(): array
    {
        if (self::$settings === null) {
            $file = dirname(__DIR__) . '/config/settings.php';
            $all = is_file($file) ? require $file : [];
            $block = (is_array($all) && isset($all['realtime']) && is_array($all['realtime'])) ? $all['realtime'] : [];
            self::$settings = array_merge(self::DEFAULT_SETTINGS, $block);
        }
        return self::$settings;
    }

    public static function enabled(): bool
    {
        return !empty(self::settings()['enabled']);
    }

    /** What the browser needs to pick and tune a transport. */
    public static function bootstrap(): array
    {
        $s = self::settings();
        return [
            'enabled' => (bool) $s['enabled'],
            'sse' => (bool) $s['enabled'] && (bool) $s['sse'],
            'poll_ms' => max(1000, (int) $s['poll_ms']),
            'tick_ms' => max(250, (int) $s['tick_ms']),
            'lifetime' => max(5, (int) $s['lifetime']),
            'heartbeat' => max(2, (int) $s['heartbeat']),
            'batch' => max(1, (int) $s['batch']),
        ];
    }

    /* ------------------------------------------------------------------ *
     * Event catalogue
     * ------------------------------------------------------------------ */

    /** Coarse topic for an audit entity_type. */
    public static function topic(string $entityType): string
    {
        $key = strtolower(trim($entityType));
        if ($key === '') {
            return 'other';
        }
        foreach (self::TOPIC_PREFIXES as $rule) {
            if (str_starts_with($key, $rule[0])) {
                return $rule[1];
            }
        }
        return 'other';
    }

    /**
     * Singular, stable family key for an entity type. `AuditService::log()` is
     * called with both spellings in the wild (`patient` and `customers`,
     * `sales_invoice` and `sales_invoices`), so the plural form folds onto the
     * singular one and both produce the same event name.
     */
    public static function family(string $entityType): string
    {
        $key = strtolower(trim($entityType));
        if ($key === '') {
            return 'other';
        }
        if (isset(self::FAMILY_ALIASES[$key])) {
            return self::FAMILY_ALIASES[$key];
        }
        if (isset(self::FAMILIES[$key])) {
            return $key;
        }
        if (str_ends_with($key, 'ies')) {
            $singular = substr($key, 0, -3) . 'y';
            if (isset(self::FAMILIES[$singular])) {
                return $singular;
            }
        }
        if (str_ends_with($key, 's')) {
            $singular = substr($key, 0, -1);
            if (isset(self::FAMILIES[$singular])) {
                return $singular;
            }
        }
        return $key;
    }

    /** Audit action → past-tense verb used in the event name. */
    public static function verb(string $action): string
    {
        $key = strtoupper(trim($action));
        if ($key === '') {
            return 'changed';
        }
        return self::ACTION_VERBS[$key] ?? strtolower($key);
    }

    /** Standard event name: `appointment.created`, `sales_invoice.posted`, … */
    public static function eventName(string $entityType, string $action): string
    {
        return self::family($entityType) . '.' . self::verb($action);
    }

    /** Scope key for a family's own id (`patient` → `patient_id`). */
    public static function selfKey(string $family): ?string
    {
        return self::FAMILIES[$family][1] ?? null;
    }

    /**
     * Topics this session may see. `filter_topics` off → null (= everything).
     * Admins hold `*`, so they are never filtered.
     */
    public static function allowedTopics(): ?array
    {
        if (empty(self::settings()['filter_topics'])) {
            return null;
        }
        $allowed = [];
        foreach (self::TOPIC_PERMISSIONS as $topic => $permissions) {
            foreach ($permissions as $permission) {
                if (AuthorizationService::can($permission)) {
                    $allowed[] = $topic;
                    break;
                }
            }
        }
        return $allowed;
    }

    public static function topicAllowed(?array $allowed, string $topic): bool
    {
        return $allowed === null || in_array($topic, $allowed, true);
    }

    /** Parse a `?topics=a,b` client allowlist; null = no restriction. */
    public static function parseTopics($raw): ?array
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        $list = is_array($raw) ? $raw : explode(',', (string) $raw);
        $out = [];
        foreach ($list as $item) {
            $item = strtolower(trim((string) $item));
            if ($item !== '') {
                $out[] = $item;
            }
        }
        return $out ?: null;
    }

    /* ------------------------------------------------------------------ *
     * Scope enrichment
     * ------------------------------------------------------------------ */

    private static array $rowCache = [];

    /**
     * Routing scope of one changed row: its own id plus whitelisted foreign keys,
     * then the same for its parents (two hops). Example: a `prescription_items`
     * row resolves to `{prescription_item_id, prescription_id, visit_id,
     * patient_id, doctor_id, branch_id}` — enough for a patient page and a visit
     * page to both decide whether they care.
     */
    public static function scope(string $entityType, ?int $entityId, int $companyId): array
    {
        $family = self::family($entityType);
        $meta = self::FAMILIES[$family] ?? null;
        if ($meta === null || !$entityId) {
            return [];
        }
        $scope = [];
        self::collect($meta, $entityId, $companyId, $scope, 0);
        return $scope;
    }

    /** Walk one family + its parents, merging scope keys. */
    private static function collect(array $meta, int $id, int $companyId, array &$scope, int $depth): void
    {
        $row = self::row($meta[0], $id, $companyId);
        if ($row === null) {
            return;
        }
        foreach (self::SCOPE_KEYS as $key) {
            if (!isset($scope[$key]) && isset($row[$key]) && $row[$key] !== null && $row[$key] !== '') {
                $scope[$key] = (int) $row[$key];
            }
        }
        if (!empty($meta[1])) {
            $scope[$meta[1]] = $id;
        }
        if ($depth >= self::SCOPE_DEPTH) {
            return;
        }
        foreach ($meta[2] as $hop) {
            $fk = (int) ($row[$hop[0]] ?? 0);
            if ($fk > 0 && isset(self::FAMILIES[$hop[1]])) {
                self::collect(self::FAMILIES[$hop[1]], $fk, $companyId, $scope, $depth + 1);
            }
        }
    }

    /**
     * One row by id, tenant-checked. A table or column this schema revision does
     * not have simply yields null, so enrichment can never break the feed.
     */
    private static function row(string $table, int $id, int $companyId): ?array
    {
        $cacheKey = $table . ':' . $id;
        if (array_key_exists($cacheKey, self::$rowCache)) {
            return self::$rowCache[$cacheKey];
        }
        if (count(self::$rowCache) > 800) {
            self::$rowCache = [];
        }
        $row = null;
        try {
            $found = DB::fetch('SELECT * FROM `' . $table . '` WHERE id = ? LIMIT 1', [$id]);
            if ($found && (!isset($found['company_id']) || (int) $found['company_id'] === $companyId)) {
                $row = $found;
            }
        } catch (Throwable $e) {
            $row = null;
        }
        self::$rowCache[$cacheKey] = $row;
        return $row;
    }

    /* ------------------------------------------------------------------ *
     * The cursor feed
     * ------------------------------------------------------------------ */

    /** Company + branch visibility applied to the audit trail itself. */
    private static function visibility(int $companyId): array
    {
        $where = ['a.company_id = ?'];
        $params = [$companyId];
        if (!Context::seesAllBranches() && Context::branchId()) {
            // Branch users ignore other branches' noise, but never miss the
            // company-wide rows that carry no branch at all.
            $where[] = '(a.branch_id IS NULL OR a.branch_id = ?)';
            $params[] = Context::branchId();
        }
        return ['sql' => implode(' AND ', $where), 'params' => $params];
    }

    /** Newest audit id this session is allowed to know about. */
    public static function head(int $companyId): int
    {
        $q = self::visibility($companyId);
        $out = DB::fetch('SELECT MAX(a.id) AS max_id FROM audit_logs a WHERE ' . $q['sql'], $q['params']);
        return (int) ($out['max_id'] ?? 0);
    }

    /** Cheap liveness check for SSE idle loops (one indexed row lookup). */
    public static function hasNewSince(int $since, int $companyId): bool
    {
        if ($since < 0) {
            return true;
        }
        $q = self::visibility($companyId);
        $row = DB::fetch(
            'SELECT 1 AS ok FROM audit_logs a WHERE ' . $q['sql'] . ' AND a.id > ? LIMIT 1',
            array_merge($q['params'], [$since])
        );

        return !empty($row);
    }

    /**
     * Everything after `$since`, oldest first.
     *
     * `cursor` only advances over rows that were actually examined, so a clipped
     * batch is read on the next call (`pending` says "ask again now") instead of
     * being skipped. Rows hidden by RBAC or by the client's own topic allowlist
     * are consumed silently — the client asked not to see them.
     */
    public static function changes(int $since, ?array $topicFilter = null): array
    {
        $companyId = Context::companyId();
        $limit = max(1, min(1000, (int) self::settings()['batch']));
        $q = self::visibility($companyId);
        $head = self::head($companyId);

        $rows = DB::fetchAll(
            'SELECT a.id, a.action, a.entity_type, a.entity_id, a.user_id, a.branch_id, a.created_at
             FROM audit_logs a
             WHERE ' . $q['sql'] . ' AND a.id > ?
             ORDER BY a.id ASC
             LIMIT ' . $limit,
            array_merge($q['params'], [$since])
        );

        $allowed = self::allowedTopics();
        $enrich = !empty(self::settings()['enrich']);
        $cursor = $since;
        $topics = [];
        $events = [];

        foreach ($rows as $row) {
            $cursor = (int) $row['id'];
            $entityType = (string) $row['entity_type'];
            $topic = self::topic($entityType);
            if (!self::topicAllowed($allowed, $topic)) {
                continue;
            }
            if ($topicFilter !== null && !in_array($topic, $topicFilter, true)) {
                continue;
            }
            $entityId = $row['entity_id'] === null ? null : (int) $row['entity_id'];
            $scope = $enrich ? self::scope($entityType, $entityId, $companyId) : [];
            if ($scope === [] && $row['branch_id'] !== null) {
                // Rows whose table we cannot enrich still carry their branch.
                $scope = ['branch_id' => (int) $row['branch_id']];
            }
            $topics[$topic] = true;
            $events[] = [
                'id' => (int) $row['id'],
                'event' => self::eventName($entityType, (string) $row['action']),
                'topic' => $topic,
                'family' => self::family($entityType),
                'entity' => $entityType,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'action' => (string) $row['action'],
                'scope' => $scope,
                'user_id' => $row['user_id'] === null ? null : (int) $row['user_id'],
                'at' => (string) $row['created_at'],
            ];
        }

        return [
            'cursor' => $cursor,
            'head' => $head,
            'pending' => $head > $cursor,
            'topics' => array_keys($topics),
            'events' => $events,
        ];
    }
}

