<?php

class AuthorizationService
{
    /** Role codes that may wipe the database without an explicit permission grant. */
    private const DATABASE_WIPE_ROLES = ['super_admin', 'developer', 'administrator', 'admin'];

    public static function canDatabaseWipe(?int $userId = null): bool
    {
        $uid = $userId ?? Context::userId();
        if ($uid <= 0) {
            return false;
        }
        if (self::userHasDatabaseWipeRole($uid)) {
            return true;
        }
        foreach (self::rawPermissionCodesForUser($uid) as $code) {
            if ($code === '*' || $code === 'settings.database.delete') {
                return true;
            }
        }
        return false;
    }

    /** See Settings → Database (overview); wipe still requires canDatabaseWipe(). */
    public static function canDatabaseTab(?int $userId = null): bool
    {
        if (self::canDatabaseWipe($userId)) {
            return true;
        }
        $uid = $userId ?? Context::userId();
        if ($uid <= 0) {
            return false;
        }
        foreach (self::rawPermissionCodesForUser($uid) as $code) {
            if ($code === '*' || $code === 'settings.tab.database') {
                return true;
            }
        }
        return false;
    }

    private static function userHasDatabaseWipeRole(int $userId): bool
    {
        $roles = DB::fetchAll(
            'SELECT r.code FROM roles r INNER JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?',
            [$userId]
        );
        foreach ($roles as $r) {
            $code = strtolower((string) ($r['code'] ?? ''));
            if (in_array($code, self::DATABASE_WIPE_ROLES, true)) {
                return true;
            }
        }
        return false;
    }

    /** Permission codes before session expand() — for evaluating another user or granular flags. */
    private static function rawPermissionCodesForUser(int $userId): array
    {
        $custom = PrivilegeService::codesForUser($userId);
        if ($custom !== null) {
            return PrivilegeService::withDefaultTabs($custom);
        }
        $roles = DB::fetchAll(
            'SELECT r.code FROM roles r INNER JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?',
            [$userId]
        );
        foreach ($roles as $r) {
            $code = strtolower((string) ($r['code'] ?? ''));
            if (in_array($code, self::DATABASE_WIPE_ROLES, true)) {
                return ['*'];
            }
        }
        $permissions = DB::fetchAll(
            'SELECT DISTINCT p.code FROM permissions p
             INNER JOIN role_permissions rp ON rp.permission_id = p.id
             INNER JOIN user_roles ur ON ur.role_id = rp.role_id
             WHERE ur.user_id = ?',
            [$userId]
        );
        return array_column($permissions, 'code');
    }

    public static function loadForUser(int $userId): array
    {
        PrivilegeService::ensureSchema();
        $roles = DB::fetchAll(
            'SELECT r.id, r.code, r.name FROM roles r
             INNER JOIN user_roles ur ON ur.role_id = r.id
             WHERE ur.user_id = ?',
            [$userId]
        );
        $roleCodes = [];
        foreach ($roles as $r) {
            $roleCodes[] = strtolower((string) ($r['code'] ?? ''));
        }
        if (array_intersect($roleCodes, ['admin', 'super_admin', 'administrator', 'developer'])) {
            return [
                'roles' => $roles,
                'permissions' => ['*'],
                'branch_ids' => array_map('intval', array_column(
                    DB::fetchAll('SELECT branch_id FROM user_branches WHERE user_id = ?', [$userId]),
                    'branch_id'
                )),
                'location_ids' => array_map('intval', array_column(
                    DB::fetchAll('SELECT location_id FROM user_locations WHERE user_id = ?', [$userId]),
                    'location_id'
                )),
            ];
        }
        $custom = PrivilegeService::codesForUser($userId);
        if ($custom !== null) {
            $codes = PrivilegeService::withDefaultTabs($custom);
        } else {
            $permissions = DB::fetchAll(
                'SELECT DISTINCT p.code FROM permissions p
                 INNER JOIN role_permissions rp ON rp.permission_id = p.id
                 INNER JOIN user_roles ur ON ur.role_id = rp.role_id
                 WHERE ur.user_id = ?',
                [$userId]
            );
            $codes = array_column($permissions, 'code');
            $codes = self::expand($codes);
        }
        $branchIds = array_map('intval', array_column(
            DB::fetchAll('SELECT branch_id FROM user_branches WHERE user_id = ?', [$userId]),
            'branch_id'
        ));
        $locationIds = array_map('intval', array_column(
            DB::fetchAll('SELECT location_id FROM user_locations WHERE user_id = ?', [$userId]),
            'location_id'
        ));
        return [
            'roles' => $roles,
            'permissions' => $codes,
            'branch_ids' => $branchIds,
            'location_ids' => $locationIds,
        ];
    }

    public static function can(string $permission): bool
    {
        $perms = Context::permissions();
        if (in_array($permission, $perms, true) || in_array('*', $perms, true)) {
            return true;
        }
        $groups = [
            'customers.manage' => ['customers.create', 'customers.update', 'customers.delete'],
            'suppliers.manage' => ['suppliers.create', 'suppliers.update', 'suppliers.delete'],
            'employees.manage' => ['employees.create', 'employees.update', 'employees.delete'],
            'accounting.manage' => ['money.create', 'money.update', 'money.delete'],
        ];
        foreach ($groups as $legacy => $parts) {
            if ($permission === $legacy) {
                foreach ($parts as $p) {
                    if (in_array($p, $perms, true)) {
                        return true;
                    }
                }
            }
            if (in_array($permission, $parts, true) && in_array($legacy, $perms, true)) {
                return true;
            }
        }
        if ($permission === 'money.view' && (
            in_array('accounting.view', $perms, true)
            || in_array('cash_closing.view', $perms, true)
        )) {
            return true;
        }
        if ($permission === 'reconciliation.view' && in_array('accounting.view', $perms, true)) {
            return true;
        }
        if ($permission === 'reconciliation.repair' && (
            in_array('accounting.post', $perms, true)
            || in_array('reconciliation.repair', $perms, true)
        )) {
            return true;
        }
        if ($permission === 'cash_closing.view' && in_array('money.view', $perms, true)) {
            return true;
        }
        if ($permission === 'statements.view' && (
            in_array('reports.view', $perms, true)
            || in_array('accounting.view', $perms, true)
            || in_array('money.view', $perms, true)
            || in_array('customers.view', $perms, true)
            || in_array('suppliers.view', $perms, true)
        )) {
            return true;
        }
        if ($permission === 'daily_report.view' && (
            in_array('reports.view', $perms, true)
            || in_array('pos.use', $perms, true)
        )) {
            return true;
        }
        if ($permission === 'settings.tab.database' && self::canDatabaseTab()) {
            return true;
        }
        if ($permission === 'settings.database.delete' && self::canDatabaseWipe()) {
            return true;
        }
        if (in_array($permission, ['money.create', 'money.update', 'money.delete'], true)
            && in_array('accounting.manage', $perms, true)) {
            return true;
        }
        if (in_array($permission, ['sales.invoice', 'sales.create', 'sales.view'], true)
            && in_array('pharmacy.dispense', $perms, true)) {
            return true;
        }
        // Clinical actions inherently reference doctors and patients.
        foreach ([
            'appointments.manage' => ['doctors.view', 'patients.view'],
            'visits.consult' => ['doctors.view', 'patients.view'],
            'prescriptions.create' => ['patients.view', 'doctors.view', 'products.view'],
            'laborders.create' => ['patients.view', 'doctors.view'],
            'laborders.process' => ['patients.view'],
        ] as $grant => $implied) {
            if (in_array($permission, $implied, true) && in_array($grant, $perms, true)) {
                return true;
            }
        }
        return false;
    }

    private static function expand(array $codes): array
    {
        $set = [];
        foreach ($codes as $c) {
            $set[$c] = true;
        }
        $groups = [
            'customers.manage' => ['customers.create', 'customers.update', 'customers.delete'],
            'suppliers.manage' => ['suppliers.create', 'suppliers.update', 'suppliers.delete'],
            'employees.manage' => ['employees.create', 'employees.update', 'employees.delete'],
            'accounting.manage' => ['money.create', 'money.update', 'money.delete'],
            'accounting.view' => ['money.view'],
        ];
        foreach ($groups as $legacy => $parts) {
            if (!empty($set[$legacy])) {
                foreach ($parts as $p) {
                    $set[$p] = true;
                }
            }
        }
        if (!empty($set['pharmacy.dispense'])) {
            $set['sales.invoice'] = true;
            $set['sales.create'] = true;
            $set['sales.view'] = true;
            $set['pharmacy.view'] = true;
        }
        if (!empty($set['dashboard.view'])) {
            foreach (PrivilegeService::catalog() as $board) {
                if (($board['key'] ?? '') !== 'dashboard') {
                    continue;
                }
                foreach ($board['cards'] ?? [] as $card) {
                    $set[$card['code']] = true;
                }
            }
        }
        $set = PrivilegeService::expandLegacyReportGroups($set);
        $set = PrivilegeService::expandNewCatalogReports($set);
        $set = PrivilegeService::expandLegacyTabActions($set);
        foreach (PrivilegeService::catalog() as $board) {
            $view = $board['crud']['view'] ?? null;
            if (!$view || empty($set[$view])) {
                continue;
            }
            foreach (PrivilegeService::boardTabs($board) as $tab) {
                $set[$tab['code']] = true;
            }
            foreach (PrivilegeService::boardActionCodes($board) as $act) {
                $set[$act['code']] = true;
            }
        }
        return array_keys($set);
    }

    public static function requirePermission(string $permission): void
    {
        if (!self::can($permission)) {
            throw new AppException('Forbidden', 403);
        }
    }

    public static function isAdmin(): bool
    {
        if (self::can('*')) {
            return true;
        }
        foreach ($_SESSION['roles'] ?? [] as $role) {
            $code = strtolower((string) ($role['code'] ?? ''));
            $name = strtolower((string) ($role['name'] ?? ''));
            if (in_array($code, ['admin', 'super_admin', 'administrator'], true)) {
                return true;
            }
            if (str_contains($name, 'admin')) {
                return true;
            }
        }
        return false;
    }

    public static function assertCompany(int $companyId): void
    {
        if ($companyId !== Context::companyId()) {
            throw new AppException('Unauthorized company', 403);
        }
    }

    public static function assertBranch(int $branchId): void
    {
        $ids = Context::branchIds();
        if (self::isAdmin() && !$ids) {
            $row = DB::fetch('SELECT id FROM branches WHERE id = ? AND company_id = ?', [$branchId, Context::companyId()]);
            if (!$row) {
                throw new AppException('Unauthorized branch', 403);
            }
            return;
        }
        if (!in_array($branchId, $ids, true)) {
            throw new AppException('Unauthorized branch', 403);
        }
    }

    public static function assertLocation(int $locationId): void
    {
        $ids = Context::locationIds();
        $loc = DB::fetch('SELECT * FROM locations WHERE id = ? AND company_id = ?', [$locationId, Context::companyId()]);
        if (!$loc) {
            throw new AppException('Unauthorized store', 403);
        }
        if (self::isAdmin() && !$ids) {
            return;
        }
        if ($ids && !in_array($locationId, $ids, true)) {
            throw new AppException('Unauthorized store', 403);
        }
        self::assertBranch((int) $loc['branch_id']);
    }

    public static function branchFilterSql(string $column = 'branch_id'): array
    {
        $ids = Context::branchIds();
        if (self::isAdmin() && !$ids) {
            return ['sql' => '1=1', 'params' => []];
        }
        if (!$ids) {
            return ['sql' => '1=0', 'params' => []];
        }
        $in = implode(',', array_fill(0, count($ids), '?'));
        return ['sql' => $column . ' IN (' . $in . ')', 'params' => $ids];
    }
}
