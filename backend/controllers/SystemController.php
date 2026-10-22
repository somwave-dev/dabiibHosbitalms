<?php

class SystemController
{
    public function notifications(Request $req): void
    {
        try {
            NotificationService::scanOperationalAlerts();
        } catch (Throwable $e) {
            Logger::error('Notification scan failed', ['error' => $e->getMessage()]);
        }
        $unreadOnly = $req->input('unread') === '1';
        $limit = max(1, min(200, (int) $req->input('limit', $unreadOnly ? 8 : 100)));
        Response::success([
            'unread' => NotificationService::unreadCount(),
            'items' => NotificationService::list($unreadOnly, $limit),
            'summary' => NotificationService::summary(),
        ]);
    }

    public function markNotification(Request $req, array $params): void
    {
        NotificationService::markRead((int) $params['id']);
        Response::success(null, 'Read');
    }

    public function markAllNotifications(Request $req): void
    {
        NotificationService::markRead(null);
        Response::success(null, 'All read');
    }

    public function auditLogs(Request $req): void
    {
        Response::success(AuditService::list($req->query, max(1, (int) $req->input('page', 1)), min(100, (int) $req->input('per_page', 25))));
    }

    public function auditLogShow(Request $req, array $params): void
    {
        Response::success(AuditService::find((int) $params['id']));
    }

    public function branding(Request $req): void
    {
        Response::success(BrandingService::publicBrand());
    }

    public function brandingImage(Request $req, array $params): void
    {
        BrandingService::serve((string) ($params['file'] ?? ''));
    }

    public function saveBranding(Request $req): void
    {
        AuthorizationService::requirePermission('settings.manage');
        Response::success(BrandingService::save(Context::companyId(), $req->body), 'Saved');
    }

    public function uploadLogo(Request $req): void
    {
        AuthorizationService::requirePermission('settings.manage');
        if (empty($req->files['logo'])) {
            throw new AppException('No logo uploaded', 422);
        }
        $kind = strtolower(trim((string) $req->input('kind', 'main'))) ?: 'main';
        Response::success(BrandingService::uploadLogo(Context::companyId(), $req->files['logo'], $kind), 'Logo updated');
    }

    public function removeLogo(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('settings.manage');
        $kind = strtolower(trim((string) ($params['kind'] ?? $req->input('kind', 'main')))) ?: 'main';
        Response::success(BrandingService::removeLogo(Context::companyId(), $kind), 'Logo removed');
    }

    public function settings(Request $req): void
    {
        $rows = DB::fetchAll('SELECT * FROM settings WHERE company_id = ? OR company_id IS NULL', [Context::companyId()]);
        Response::success([
            'rows' => $rows,
            'branding' => BrandingService::forCompany(Context::companyId(), true),
        ]);
    }

    public function saveSettings(Request $req): void
    {
        AuthorizationService::requirePermission('settings.manage');
        $items = $req->body['items'] ?? $req->body;
        foreach ($items as $key => $value) {
            if (is_array($value) && isset($value['key'])) {
                $key = $value['key'];
                $value = $value['value'] ?? '';
            }
            $existing = DB::fetch('SELECT id FROM settings WHERE company_id = ? AND setting_key = ?', [Context::companyId(), $key]);
            if ($existing) {
                DB::update('settings', ['setting_value' => is_scalar($value) ? (string) $value : json_encode($value)], 'id = ?', [$existing['id']]);
            } else {
                DB::insert('settings', [
                    'company_id' => Context::companyId(),
                    'setting_key' => $key,
                    'setting_value' => is_scalar($value) ? (string) $value : json_encode($value),
                ]);
            }
        }
        AuditService::log('UPDATE', 'settings', Context::companyId());
        $this->settings($req);
    }

    public function users(Request $req): void
    {
        UniqueCheck::ensureUserPhone();
        $cid = Context::companyId();
        $rows = DB::fetchAll(
            'SELECT u.id, u.username, u.email, u.phone, u.full_name, u.status, u.last_login_at, u.default_branch_id, u.employee_id,
                    e.employee_no, e.first_name, e.last_name, e.email AS emp_email, e.phone AS emp_phone
             FROM users u
             LEFT JOIN employees e ON e.id = u.employee_id
             WHERE u.company_id = ? AND u.archived_at IS NULL ORDER BY u.id',
            [$cid]
        );
        foreach ($rows as &$u) {
            $u['employee_name'] = trim(($u['first_name'] ?? '') . ' ' . ($u['last_name'] ?? ''));
            $u['full_name'] = $u['employee_name'] !== '' ? $u['employee_name'] : ($u['full_name'] ?? $u['username']);
            $u['email'] = $u['emp_email'] ?: ($u['email'] ?? null);
            $u['phone'] = $u['emp_phone'] ?: ($u['phone'] ?? null);
            $u['roles'] = DB::fetchAll(
                'SELECT r.id, r.code, r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?',
                [$u['id']]
            );
        }
        $available = DB::fetchAll(
            'SELECT e.id, e.employee_no, e.first_name, e.last_name, e.email, e.phone, e.status
             FROM employees e
             LEFT JOIN users u ON u.employee_id = e.id AND u.archived_at IS NULL
             WHERE e.company_id = ? AND e.archived_at IS NULL AND e.status = ? AND u.id IS NULL
             ORDER BY e.first_name, e.last_name',
            [$cid, 'active']
        );
        Response::success(['rows' => $rows, 'total' => count($rows), 'available_employees' => $available]);
    }

    public function storeUser(Request $req): void
    {
        AuthorizationService::requirePermission('users.manage');
        UniqueCheck::ensureUserPhone();
        $employeeId = (int) $req->input('employee_id', 0);
        $emp = $this->requireEmployee($employeeId);
        $username = strtolower(trim((string) $req->input('username', '')));
        if ($username === '') {
            throw new AppException('Enter a username', 422);
        }
        UniqueCheck::username($username);
        $fullName = trim(($emp['first_name'] ?? '') . ' ' . ($emp['last_name'] ?? ''));
        if ($fullName === '') {
            $fullName = $username;
        }
        $email = strtolower(trim((string) ($emp['email'] ?? '')));
        $phone = trim((string) ($emp['phone'] ?? ''));
        UniqueCheck::email($email, ['employees' => (int) $emp['id'], 'users' => 0]);
        UniqueCheck::phone($phone, ['employees' => (int) $emp['id'], 'users' => 0]);
        $password = (string) $req->input('password', '');
        if ($password === '') {
            $password = '123456';
        } elseif (strlen($password) < 6) {
            throw new AppException('Password must be at least 6 characters', 422);
        }
        $id = DB::insert('users', [
            'company_id' => Context::companyId(),
            'employee_id' => (int) $emp['id'],
            'username' => $username,
            'email' => $email !== '' ? $email : null,
            'phone' => $phone !== '' ? $phone : null,
            'full_name' => $fullName,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'status' => $req->input('status') ?: 'active',
            'must_change_password' => 0,
            'default_branch_id' => $emp['branch_id'] ?: (Context::branchId() ?: null),
            'default_location_id' => $req->input('default_location_id') ?: (Context::locationId() ?: null),
        ]);
        $this->syncUserAccess($id, $req->body);
        AuditService::log('CREATE', 'user', $id, null, ['username' => $username, 'employee_id' => (int) $emp['id']]);
        Response::success(['id' => $id, 'username' => $username, 'default_password' => '123456'], 'Created', 201);
    }

    public function updateUser(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('users.manage');
        UniqueCheck::ensureUserPhone();
        $id = (int) $params['id'];
        $existing = DB::fetch(
            'SELECT * FROM users WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$id, Context::companyId()]
        );
        if (!$existing) {
            throw new AppException('User not found', 404);
        }
        if ($req->input('employee_id')) {
            $this->requireEmployee((int) $req->input('employee_id'), $id);
        }
        $data = [];
        $username = $req->input('username');
        if ($username !== null) {
            $username = strtolower(trim((string) $username));
            if ($username === '') {
                throw new AppException('Enter a username', 422);
            }
            UniqueCheck::username($username, $id);
            $data['username'] = $username;
        }
        if (array_key_exists('employee_id', $req->body)) {
            $data['employee_id'] = $req->input('employee_id') ?: null;
        }
        if ($req->input('status')) {
            $data['status'] = $req->input('status');
        }
        if ($req->input('default_branch_id')) {
            $data['default_branch_id'] = $req->input('default_branch_id') ?: null;
        }
        if ($req->input('default_location_id')) {
            $data['default_location_id'] = $req->input('default_location_id') ?: null;
        }
        if ($req->input('password')) {
            $password = (string) $req->input('password');
            if (strlen($password) < 6) {
                throw new AppException('Password must be at least 6 characters', 422);
            }
            $data['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        }
        if ($data) {
            DB::update('users', $data, 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        }
        $this->syncUserAccess($id, $req->body);
        AuditService::log('UPDATE', 'user', $id);
        Response::success(['id' => $id], 'Updated');
    }

    public function privilegeOverview(Request $req): void
    {
        AuthorizationService::requirePermission('roles.manage');
        Response::success(PrivilegeService::overview());
    }

    public function userPrivileges(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('roles.manage');
        Response::success(PrivilegeService::forUser((int) $params['id']));
    }

    public function saveUserPrivileges(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('roles.manage');
        $codes = $req->input('permissions', []);
        if (!is_array($codes)) {
            $codes = [];
        }
        $data = PrivilegeService::save((int) $params['id'], $codes);
        if ((int) $params['id'] === Context::userId()) {
            $authz = AuthorizationService::loadForUser(Context::userId());
            $_SESSION['permissions'] = $authz['permissions'];
        }
        Response::success($data, 'Privileges saved');
    }

    public function sendUserReset(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('users.manage');
        AuthService::sendResetForUser((int) $params['id']);
        Response::success(null, 'Reset code sent to the user email.');
    }

    public function toggleUserStatus(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('users.manage');
        $id = (int) $params['id'];
        if ($id === Context::userId()) {
            throw new AppException('You cannot change your own account status', 422);
        }
        $password = (string) $req->input('password', '');
        $me = DB::fetch('SELECT password_hash FROM users WHERE id = ?', [Context::userId()]);
        if (!$me || !password_verify($password, $me['password_hash'])) {
            throw new AppException('Your password is incorrect', 422);
        }
        $user = DB::fetch(
            'SELECT * FROM users WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$id, Context::companyId()]
        );
        if (!$user) {
            throw new AppException('User not found', 404);
        }
        $next = ($user['status'] ?? '') === 'active' ? 'inactive' : 'active';
        $data = ['status' => $next];
        if ($next === 'active') {
            $data['failed_attempts'] = 0;
            $data['locked_until'] = null;
        }
        DB::update('users', $data, 'id = ? AND company_id = ?', [$id, Context::companyId()]);
        $reason = trim((string) $req->input('description', ''));
        AuditService::log('UPDATE', 'user', $id, ['status' => $user['status']], [
            'status' => $next,
            'reason' => $reason !== '' ? $reason : null,
        ]);
        Response::success(['id' => $id, 'status' => $next], $next === 'active' ? 'User activated' : 'User deactivated');
    }

    public function roles(Request $req): void
    {
        // Clinical roles are part of the clinic install; make sure the Users form
        // can offer them next to the ERP roles before the list is read.
        ClinicService::ensureClinicRoles(Context::companyId());
        $roles = DB::fetchAll(
            'SELECT * FROM roles WHERE company_id = ? OR company_id IS NULL ORDER BY id',
            [Context::companyId()]
        );
        foreach ($roles as &$r) {
            $r['permissions'] = array_column(DB::fetchAll(
                'SELECT p.code FROM permissions p JOIN role_permissions rp ON rp.permission_id = p.id WHERE rp.role_id = ?',
                [$r['id']]
            ), 'code');
        }
        $permissions = DB::fetchAll('SELECT * FROM permissions ORDER BY module, code');
        Response::success(['roles' => $roles, 'permissions' => $permissions]);
    }

    public function saveRole(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('roles.manage');
        $id = isset($params['id']) ? (int) $params['id'] : 0;
        if ($id) {
            $role = DB::fetch('SELECT * FROM roles WHERE id = ?', [$id]);
            if ($role && $role['is_system'] && $req->input('name')) {
                // system roles can still have permission updates
            }
        } else {
            $name = trim((string) $req->input('name'));
            $code = strtoupper(trim((string) $req->input('code')));
            if ($code === '') {
                $code = strtoupper(trim(preg_replace('/[^A-Za-z0-9]+/', '-', $name), '-'));
            }
            if ($code === '') {
                $code = 'ROLE-' . strtoupper(bin2hex(random_bytes(3)));
            }
            $id = DB::insert('roles', [
                'company_id' => Context::companyId(),
                'code' => $code,
                'name' => $name,
                'description' => $req->input('description'),
                'is_system' => 0,
            ]);
        }
        if (isset($req->body['permission_ids']) || isset($req->body['permissions'])) {
            $codes = $req->body['permissions'] ?? [];
            $ids = $req->body['permission_ids'] ?? [];
            if ($codes) {
                $rows = DB::fetchAll('SELECT id FROM permissions WHERE code IN (' . implode(',', array_fill(0, count($codes), '?')) . ')', $codes);
                $ids = array_column($rows, 'id');
            }
            DB::execute('DELETE FROM role_permissions WHERE role_id = ?', [$id]);
            foreach ($ids as $pid) {
                DB::insert('role_permissions', ['role_id' => $id, 'permission_id' => (int) $pid]);
            }
        }
        AuditService::log('UPDATE', 'role', $id);
        Response::success(['id' => $id], 'Saved');
    }

    public function image(Request $req, array $params): void
    {
        $file = basename($params['file']);
        $path = dirname(__DIR__) . '/storage/uploads/products/' . $file;
        if (!is_file($path)) {
            http_response_code(404);
            exit;
        }
        $mime = mime_content_type($path) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        readfile($path);
        exit;
    }

    public function avatar(Request $req, array $params): void
    {
        $file = basename((string) ($params['file'] ?? ''));
        $dir = dirname(__DIR__) . '/storage/uploads/avatars';
        $path = $dir . DIRECTORY_SEPARATOR . $file;
        if ($file === '' || !is_file($path)) {
            // Fallback: newest matching uN-* if exact name was deleted
            if (preg_match('/^(u\d+)-/', $file, $m)) {
                $best = null;
                $bestM = 0;
                foreach (scandir($dir) ?: [] as $name) {
                    if (!str_starts_with($name, $m[1] . '-')) {
                        continue;
                    }
                    $p = $dir . DIRECTORY_SEPARATOR . $name;
                    if (!is_file($p)) {
                        continue;
                    }
                    $t = (int) filemtime($p);
                    if ($t >= $bestM) {
                        $bestM = $t;
                        $best = $p;
                    }
                }
                if ($best) {
                    $path = $best;
                }
            }
        }
        if (!is_file($path)) {
            http_response_code(404);
            exit;
        }
        $mime = mime_content_type($path) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: public, max-age=86400');
        header('Last-Modified: ' . gmdate('D, d M Y H:i:s', filemtime($path)) . ' GMT');
        readfile($path);
        exit;
    }

    private function requireEmployee(int $employeeId, ?int $ignoreUserId = null): array
    {
        if ($employeeId <= 0) {
            throw new AppException('Select an employee. Create the staff record first.', 422);
        }
        $emp = DB::fetch(
            'SELECT * FROM employees WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$employeeId, Context::companyId()]
        );
        if (!$emp) {
            throw new AppException('Employee not found', 422);
        }
        $sql = 'SELECT id FROM users WHERE employee_id = ? AND archived_at IS NULL';
        $params = [$employeeId];
        if ($ignoreUserId) {
            $sql .= ' AND id <> ?';
            $params[] = $ignoreUserId;
        }
        $linked = DB::fetch($sql, $params);
        if ($linked) {
            throw new AppException('This employee already has a user account', 422);
        }
        return $emp;
    }

    private function syncUserAccess(int $userId, array $body): void
    {
        if (isset($body['role_ids'])) {
            DB::execute('DELETE FROM user_roles WHERE user_id = ?', [$userId]);
            foreach ($body['role_ids'] as $rid) {
                DB::insert('user_roles', ['user_id' => $userId, 'role_id' => (int) $rid]);
            }
        }
        if (isset($body['branch_ids'])) {
            DB::execute('DELETE FROM user_branches WHERE user_id = ?', [$userId]);
            foreach ($body['branch_ids'] as $bid) {
                DB::insert('user_branches', ['user_id' => $userId, 'branch_id' => (int) $bid]);
            }
        }
        if (isset($body['location_ids'])) {
            DB::execute('DELETE FROM user_locations WHERE user_id = ?', [$userId]);
            foreach ($body['location_ids'] as $lid) {
                DB::insert('user_locations', ['user_id' => $userId, 'location_id' => (int) $lid]);
            }
        }
    }

    public function databaseOverview(Request $req): void
    {
        Response::success(DatabaseMaintenanceService::overview());
    }

    public function databaseTruncate(Request $req): void
    {
        $body = $req->body ?? [];
        $scope = trim((string) ($body['scope'] ?? ''));
        $target = trim((string) ($body['target'] ?? ''));
        $confirm = trim((string) ($body['confirm'] ?? ''));
        if (!in_array($scope, ['group', 'table'], true)) {
            throw new AppException('Invalid scope', 422);
        }
        if ($target === '') {
            throw new AppException('Select a target', 422);
        }
        $result = DatabaseMaintenanceService::truncate($scope, $target, $confirm);
        $msg = $result['message'] ?? ('Cleared ' . (int) ($result['count'] ?? 0) . ' table(s)');
        Response::success($result, $msg);
    }
}
