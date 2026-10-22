<?php

class AuditService
{
    public static function log(
        string $action,
        string $entityType,
        $entityId = null,
        $old = null,
        $new = null
    ): void {
        try {
            DB::insert('audit_logs', [
                'company_id' => $_SESSION['context']['company_id'] ?? ($_SESSION['user']['company_id'] ?? null),
                'branch_id' => $_SESSION['context']['branch_id'] ?? null,
                'user_id' => Context::userId(),
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'old_values' => $old === null ? null : json_encode($old, JSON_UNESCAPED_UNICODE),
                'new_values' => $new === null ? null : json_encode($new, JSON_UNESCAPED_UNICODE),
                'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
                'user_agent' => substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 250),
            ]);
        } catch (Throwable $e) {
            Logger::error('Audit log failed', ['error' => $e->getMessage()]);
        }
    }

    public static function list(array $filters, int $page, int $perPage): array
    {
        $where = ['a.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($filters['action'])) {
            $where[] = 'a.action = ?';
            $params[] = $filters['action'];
        }
        if (!empty($filters['entity_type'])) {
            $where[] = 'a.entity_type = ?';
            $params[] = $filters['entity_type'];
        }
        if (!empty($filters['user_id'])) {
            $where[] = 'a.user_id = ?';
            $params[] = (int) $filters['user_id'];
        }
        if (!empty($filters['search']) || !empty($filters['q'])) {
            $q = $filters['search'] ?? $filters['q'];
            $where[] = '(a.entity_type LIKE ? OR a.action LIKE ? OR a.entity_id LIKE ? OR u.full_name LIKE ? OR u.username LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $total = (int) DB::fetch(
            'SELECT COUNT(*) AS c FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ' . $sqlWhere,
            $params
        )['c'];
        $offset = ($page - 1) * $perPage;
        $rows = DB::fetchAll(
            'SELECT a.*, u.full_name, u.username
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE ' . $sqlWhere . '
             ORDER BY a.id DESC LIMIT ' . (int) $perPage . ' OFFSET ' . (int) $offset,
            $params
        );
        return [
            'rows' => array_map([self::class, 'decorate'], $rows),
            'total' => $total,
            'page' => $page,
            'per_page' => $perPage,
        ];
    }

    public static function forUser(int $userId, int $limit = 50): array
    {
        $cid = Context::companyId();
        $limit = max(1, min(100, $limit));
        $rows = DB::fetchAll(
            'SELECT a.*, u.full_name, u.username
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.company_id = ?
               AND (a.user_id = ? OR (a.entity_type IN (\'user\', \'users\') AND a.entity_id = ?))
             ORDER BY a.id DESC
             LIMIT ' . $limit,
            [$cid, $userId, $userId]
        );
        $counts = DB::fetch(
            'SELECT
                COALESCE(SUM(CASE WHEN a.user_id = ? THEN 1 ELSE 0 END), 0) AS actions_done,
                COALESCE(SUM(CASE WHEN a.entity_type IN (\'user\', \'users\') AND a.entity_id = ? THEN 1 ELSE 0 END), 0) AS actions_on_me,
                COALESCE(SUM(CASE WHEN a.user_id = ? AND a.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END), 0) AS week_actions
             FROM audit_logs a
             WHERE a.company_id = ?
               AND (a.user_id = ? OR (a.entity_type IN (\'user\', \'users\') AND a.entity_id = ?))',
            [$userId, $userId, $userId, $cid, $userId, $userId]
        ) ?: [];
        $last = $rows[0] ?? null;
        return [
            'rows' => array_map([self::class, 'decorate'], $rows),
            'summary' => [
                'actions_done' => (int) ($counts['actions_done'] ?? 0),
                'actions_on_me' => (int) ($counts['actions_on_me'] ?? 0),
                'week_actions' => (int) ($counts['week_actions'] ?? 0),
                'last_action_at' => $last['created_at'] ?? null,
            ],
        ];
    }

    public static function find(int $id): array
    {
        $row = DB::fetch(
            'SELECT a.*, u.full_name, u.username
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.id = ? AND a.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Audit record not found', 404);
        }
        return self::decorate($row);
    }

    public static function decorate(array $row): array
    {
        $old = self::decode($row['old_values'] ?? null);
        $new = self::decode($row['new_values'] ?? null);
        $source = $new ?: $old ?: [];
        $row['old_data'] = $old;
        $row['new_data'] = $new;
        $row['entity_label'] = self::entityLabel((string) $row['entity_type']);
        $row['reference'] = self::extractReference($source, $row);
        $row['description'] = self::describe($row, $source);
        $row['changed_fields'] = self::changedFields($old, $new);
        $row['user_name'] = $row['full_name'] ?: ($row['username'] ?: 'System');
        return $row;
    }

    private static function decode($raw): ?array
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_array($raw)) {
            return $raw;
        }
        $data = json_decode((string) $raw, true);
        return is_array($data) ? $data : null;
    }

    private static function entityLabel(string $type): string
    {
        $map = [
            'quotation' => 'Quotation',
            'quotations' => 'Quotation',
            'purchase_invoice' => 'Purchase Invoice',
            'sales_order' => 'Sales Order',
            'purchase_order' => 'Purchase Order',
            'journal_entry' => 'Journal Entry',
            'product' => 'Product',
            'products' => 'Product',
            'customer' => 'Patient account',
            'customers' => 'Patient account',
            'supplier' => 'Supplier',
            'suppliers' => 'Supplier',
            'employee' => 'Employee',
            'employees' => 'Employee',
            'transfer' => 'Transfer',
            'adjustment' => 'Adjustment',
            'stock_count' => 'Stock Count',
            'payment' => 'Payment',
            'expense' => 'Expense',
            'import' => 'Import',
            'user' => 'User',
            'users' => 'User',
            'category' => 'Category',
            'categories' => 'Category',
            'setting' => 'Setting',
            'settings' => 'Setting',
        ];
        $key = strtolower($type);
        if (isset($map[$key])) {
            return $map[$key];
        }
        return ucwords(str_replace(['_', '-'], ' ', $type));
    }

    private static function extractReference(array $source, array $row): string
    {
        foreach (['quotation_no', 'invoice_no', 'payment_no', 'transfer_no', 'adjustment_no', 'count_no', 'entry_no', 'po_no', 'so_no', 'journal_no', 'sku', 'code', 'employee_no'] as $key) {
            if (!empty($source[$key])) {
                return (string) $source[$key];
            }
        }
        if (!empty($source['name']) && in_array($row['entity_type'], ['product', 'products', 'customer', 'customers', 'supplier', 'suppliers', 'categories', 'category'], true)) {
            return (string) $source['name'];
        }
        return $row['entity_id'] ? '#' . $row['entity_id'] : '';
    }

    private static function describe(array $row, array $source): string
    {
        $action = strtoupper((string) $row['action']);
        $label = $row['entity_label'];
        $ref = $row['reference'] ?? '';
        $name = (string) ($source['name'] ?? $source['customer_name'] ?? $source['supplier_name'] ?? '');
        $parts = [ucfirst(strtolower($action)), $label];
        if ($ref !== '' && $ref !== $name && !str_starts_with($ref, '#')) {
            $parts[] = $ref;
        }
        if ($name !== '' && $name !== $ref) {
            $parts[] = 'for ' . $name;
        } elseif ($row['entity_id'] && ($ref === '' || str_starts_with($ref, '#'))) {
            $parts[] = '#' . $row['entity_id'];
        }
        return trim(preg_replace('/\s+/', ' ', implode(' ', $parts)));
    }

    private static function changedFields(?array $old, ?array $new): array
    {
        if (!$old && !$new) {
            return [];
        }
        $keys = array_unique(array_merge(array_keys($old ?? []), array_keys($new ?? [])));
        $skip = ['updated_at', 'created_at', 'password', 'password_hash', 'remember_token'];
        $out = [];
        foreach ($keys as $key) {
            if (in_array($key, $skip, true)) {
                continue;
            }
            $before = $old[$key] ?? null;
            $after = $new[$key] ?? null;
            if ($before === $after || (is_scalar($before) && is_scalar($after) && (string) $before === (string) $after)) {
                continue;
            }
            $out[] = [
                'field' => $key,
                'old' => is_scalar($before) || $before === null ? $before : json_encode($before),
                'new' => is_scalar($after) || $after === null ? $after : json_encode($after),
            ];
        }
        return $out;
    }
}
