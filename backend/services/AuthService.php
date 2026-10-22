<?php

class AuthService
{
    private static function ensureLoginAttemptsTable(): void
    {
        static $ready = false;
        if ($ready) {
            return;
        }
        try {
            DB::pdo()->query('SELECT 1 FROM login_attempts LIMIT 1');
            $ready = true;
            return;
        } catch (Throwable $e) {
            // Table missing on some installs — create from schema.
        }
        DB::pdo()->exec(
            'CREATE TABLE IF NOT EXISTS login_attempts (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                username VARCHAR(80) NOT NULL,
                ip_address VARCHAR(45) NOT NULL,
                success TINYINT(1) NOT NULL DEFAULT 0,
                attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_login_attempts_user_time (username, attempted_at),
                KEY idx_login_attempts_ip_time (ip_address, attempted_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
        $ready = true;
    }

    public static function login(string $username, string $password, Request $request, array $app): array
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            AuthMiddleware::startSession($app);
        }
        self::ensureLoginAttemptsTable();
        $ip = $request->ip();
        $rateLimit = !empty($app['login_rate_limit']);
        $window = (int) $app['login_window_minutes'];
        $max = (int) $app['login_max_attempts'];
        if ($rateLimit && $max > 0 && $window > 0) {
            $recent = DB::fetch(
                'SELECT COUNT(*) AS c FROM login_attempts
                 WHERE (username = ? OR ip_address = ?) AND success = 0
                   AND attempted_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)',
                [$username, $ip, $window]
            );
            if ((int) $recent['c'] >= $max) {
                DB::insert('login_attempts', [
                    'username' => $username,
                    'ip_address' => $ip,
                    'success' => 0,
                ]);
                throw new AppException('Too many login attempts. Try again later.', 429);
            }
        }

        $user = DB::fetch(
            'SELECT * FROM users WHERE (username = ? OR email = ?) AND archived_at IS NULL',
            [$username, $username]
        );
        $valid = $user && password_verify($password, $user['password_hash']);

        DB::insert('login_attempts', [
            'username' => $username,
            'ip_address' => $ip,
            'success' => $valid ? 1 : 0,
        ]);

        if (!$user || !$valid) {
            if ($user && $rateLimit && $max > 0) {
                $fails = (int) $user['failed_attempts'] + 1;
                $lockUntil = null;
                $status = $user['status'];
                if ($fails >= $max) {
                    $lockUntil = date('Y-m-d H:i:s', time() + ((int) $app['lock_minutes'] * 60));
                    $status = 'locked';
                }
                DB::update('users', [
                    'failed_attempts' => $fails,
                    'locked_until' => $lockUntil,
                    'status' => $status,
                ], 'id = ?', [(int) $user['id']]);
            }
            throw new AppException('Invalid username or password', 401);
        }

        if ($user['status'] === 'inactive') {
            throw new AppException('Account is inactive', 403);
        }
        if ($rateLimit && ($user['status'] === 'locked' || ($user['locked_until'] && strtotime($user['locked_until']) > time()))) {
            if ($user['locked_until'] && strtotime($user['locked_until']) <= time()) {
                DB::update('users', ['status' => 'active', 'failed_attempts' => 0, 'locked_until' => null], 'id = ?', [(int) $user['id']]);
            } else {
                throw new AppException('Account is locked. Try again later.', 423);
            }
        }

        DB::update('users', [
            'failed_attempts' => 0,
            'locked_until' => null,
            'status' => 'active',
            'last_login_at' => date('Y-m-d H:i:s'),
            'last_login_ip' => $ip,
        ], 'id = ?', [(int) $user['id']]);

        // Ensure the clinic/pharmacy healthcare layer exists before the
        // permission snapshot is built, so RBAC includes clinic grants.
        try {
            ClinicService::ensureSchema();
        } catch (Throwable $e) {
            Logger::error('Clinic schema init failed', ['error' => $e->getMessage()]);
        }
        $authz = AuthorizationService::loadForUser((int) $user['id']);
        $_SESSION['user'] = self::publicUser((int) $user['id']);
        $_SESSION['roles'] = $authz['roles'];
        $_SESSION['permissions'] = $authz['permissions'];
        $_SESSION['branch_ids'] = $authz['branch_ids'];
        $_SESSION['location_ids'] = $authz['location_ids'];
        $_SESSION['context'] = [
            'company_id' => (int) $user['company_id'],
            'branch_id' => $user['default_branch_id'] ? (int) $user['default_branch_id'] : ($authz['branch_ids'][0] ?? null),
            'location_id' => $user['default_location_id'] ? (int) $user['default_location_id'] : ($authz['location_ids'][0] ?? null),
        ];
        session_regenerate_id(true);
        Csrf::token();
        // Stamp presence after the id regeneration so the new session file is the
        // one that carries it (and a fresh sign-in shows as online immediately).
        PresenceService::touch((int) $user['id'], true);
        AuditService::log('LOGIN', 'user', (int) $user['id']);

        return self::sessionPayload();
    }

    public static function logout(): void
    {
        if (!empty($_SESSION['user']['id'])) {
            AuditService::log('LOGOUT', 'user', (int) $_SESSION['user']['id']);
        }
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }
    }

    public static function changePassword(int $userId, string $current, string $new): void
    {
        $user = DB::fetch('SELECT * FROM users WHERE id = ?', [$userId]);
        if (!$user || !password_verify($current, $user['password_hash'])) {
            throw new AppException('Current password is incorrect', 422);
        }
        if (strlen($new) < 6) {
            throw new AppException('New password must be at least 6 characters', 422);
        }
        DB::update('users', [
            'password_hash' => password_hash($new, PASSWORD_DEFAULT),
            'must_change_password' => 0,
        ], 'id = ?', [$userId]);
        AuditService::log('UPDATE', 'user', $userId, null, ['password' => 'changed']);
    }

    public static function requestResetCode(string $email): void
    {
        self::sendCodeToUser(self::userByEmail($email));
    }

    public static function sendResetForUser(int $userId): void
    {
        $user = DB::fetch(
            'SELECT * FROM users WHERE id = ? AND company_id = ? AND archived_at IS NULL',
            [$userId, Context::companyId()]
        );
        if (!$user) {
            throw new AppException('User not found', 404);
        }
        $email = strtolower(trim((string) ($user['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) && !empty($user['employee_id'])) {
            $emp = DB::fetch('SELECT email FROM employees WHERE id = ? AND company_id = ?', [(int) $user['employee_id'], Context::companyId()]);
            $email = strtolower(trim((string) ($emp['email'] ?? '')));
            if ($email !== '') {
                $user['email'] = $email;
            }
        }
        if (!filter_var((string) $user['email'], FILTER_VALIDATE_EMAIL)) {
            throw new AppException('Add an email on the employee record first.', 422);
        }
        if (($user['status'] ?? '') === 'inactive') {
            throw new AppException('Account is inactive', 403);
        }
        self::sendCodeToUser($user);
    }

    public static function verifyResetCode(string $email, string $code): void
    {
        self::validReset($email, $code);
    }

    public static function resetPassword(string $email, string $code, string $new, string $confirm): void
    {
        if (strlen($new) < 6) {
            throw new AppException('New password must be at least 6 characters', 422);
        }
        if ($new !== $confirm) {
            throw new AppException('New password and confirmation do not match', 422);
        }
        $reset = self::validReset($email, $code);
        $user = DB::fetch('SELECT * FROM users WHERE id = ? AND archived_at IS NULL', [(int) $reset['user_id']]);
        if (!$user) {
            throw new AppException('User not found', 404);
        }
        DB::update('users', [
            'password_hash' => password_hash($new, PASSWORD_DEFAULT),
            'must_change_password' => 0,
            'failed_attempts' => 0,
            'locked_until' => null,
            'status' => $user['status'] === 'locked' ? 'active' : $user['status'],
        ], 'id = ?', [(int) $user['id']]);
        DB::execute('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [(int) $reset['id']]);
        AuditService::log('UPDATE', 'user', (int) $user['id'], null, ['password' => 'reset']);
    }

    private static function userByEmail(string $email): array
    {
        $email = strtolower(trim($email));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new AppException('Enter a valid email address', 422);
        }
        $user = DB::fetch(
            'SELECT * FROM users WHERE LOWER(email) = ? AND archived_at IS NULL',
            [$email]
        );
        if (!$user) {
            throw new AppException('This email is not registered. Ask an administrator to add it on Settings > Users.', 422);
        }
        if (($user['status'] ?? '') === 'inactive') {
            throw new AppException('Account is inactive', 403);
        }
        return $user;
    }

    private static function sendCodeToUser(array $user): void
    {
        MailService::ensureResetTable();
        $recent = DB::fetch(
            'SELECT id FROM password_resets
             WHERE user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 60 SECOND)
             ORDER BY id DESC LIMIT 1',
            [(int) $user['id']]
        );
        if ($recent) {
            throw new AppException('Please wait a minute before requesting another code', 429);
        }
        $code = (string) random_int(100000, 999999);
        DB::execute(
            'INSERT INTO password_resets (user_id, email, code_hash, expires_at)
             VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))',
            [(int) $user['id'], strtolower(trim((string) $user['email'])), password_hash($code, PASSWORD_DEFAULT)]
        );
        $tpl = MailService::resetTemplate($user, $code);
        MailService::send(
            (string) $user['email'],
            $tpl['subject'],
            $tpl['html'],
            '',
            $tpl['embeds'] ?? [],
            (int) ($tpl['company_id'] ?? $user['company_id'] ?? 0)
        );
        AuditService::log('CREATE', 'password_reset', (int) $user['id'], null, ['email' => $user['email']]);
    }

    private static function validReset(string $email, string $code): array
    {
        MailService::ensureResetTable();
        $email = strtolower(trim($email));
        $code = preg_replace('/\D+/', '', $code);
        if (!preg_match('/^\d{6}$/', $code)) {
            throw new AppException('Enter the 6-digit code from your email', 422);
        }
        $reset = DB::fetch(
            'SELECT pr.* FROM password_resets pr
             LEFT JOIN users u ON u.id = pr.user_id
             WHERE pr.used_at IS NULL AND pr.expires_at > NOW()
               AND (LOWER(pr.email) = ? OR LOWER(u.email) = ?)
             ORDER BY pr.id DESC LIMIT 1',
            [$email, $email]
        );
        if (!$reset) {
            throw new AppException('Invalid or expired code. Request a new one.', 422);
        }
        if ((int) $reset['attempts'] >= 5) {
            throw new AppException('Too many attempts. Request a new code.', 429);
        }
        if (!password_verify($code, $reset['code_hash'])) {
            DB::update('password_resets', ['attempts' => (int) $reset['attempts'] + 1], 'id = ?', [(int) $reset['id']]);
            throw new AppException('The code is incorrect', 422);
        }
        return $reset;
    }

    public static function ensureProfileColumns(): void
    {
        UniqueCheck::ensureUserPhone();
        $cols = [
            'address' => 'ALTER TABLE users ADD COLUMN address VARCHAR(255) NULL AFTER phone',
            'avatar_path' => 'ALTER TABLE users ADD COLUMN avatar_path VARCHAR(255) NULL AFTER address',
        ];
        foreach ($cols as $name => $sql) {
            if (!DB::fetch("SHOW COLUMNS FROM users LIKE '" . $name . "'")) {
                DB::execute($sql);
            }
        }
    }

    public static function publicUser(int $userId): array
    {
        self::ensureProfileColumns();
        $u = DB::fetch(
            'SELECT id, company_id, employee_id, username, email, phone, address, avatar_path, full_name, status,
                    last_login_at, last_login_ip, must_change_password, default_branch_id, default_location_id
             FROM users WHERE id = ?',
            [$userId]
        );
        if (!$u) {
            throw new AppException('User not found', 404);
        }
        if (!empty($u['employee_id'])) {
            $emp = DB::fetch(
                'SELECT first_name, last_name, email, phone FROM employees WHERE id = ?',
                [(int) $u['employee_id']]
            );
            if ($emp) {
                if (trim((string) ($u['email'] ?? '')) === '') {
                    $u['email'] = $emp['email'] ?? '';
                }
                if (trim((string) ($u['phone'] ?? '')) === '') {
                    $u['phone'] = $emp['phone'] ?? '';
                }
                $name = trim(($emp['first_name'] ?? '') . ' ' . ($emp['last_name'] ?? ''));
                if ($name !== '') {
                    $u['full_name'] = $name;
                }
            }
        }
        $u['id'] = (int) $u['id'];
        $u['company_id'] = (int) $u['company_id'];
        $u['employee_id'] = $u['employee_id'] ? (int) $u['employee_id'] : null;
        $u['must_change_password'] = (int) ($u['must_change_password'] ?? 0);
        $avatar = self::resolveAvatar((int) $u['id'], $u['avatar_path'] ?? null);
        $u['avatar_path'] = $avatar['path'];
        $u['avatar_url'] = $avatar['url'];
        return $u;
    }

    /** Resolve avatar file on disk; self-heal DB if path points at a missing file. */
    private static function resolveAvatar(int $userId, ?string $storedPath): array
    {
        $dir = dirname(__DIR__) . '/storage/uploads/avatars';
        $base = $storedPath ? basename((string) $storedPath) : '';
        $full = $base !== '' ? $dir . DIRECTORY_SEPARATOR . $base : '';
        if ($base !== '' && is_file($full)) {
            return [
                'path' => 'avatars/' . $base,
                'url' => '/uploads/avatars/' . $base . '?v=' . filemtime($full),
            ];
        }
        // Stored path missing — pick newest u{id}-* file and repair DB
        $found = self::latestAvatarFile($userId);
        if ($found) {
            $rel = 'avatars/' . $found['name'];
            try {
                DB::update('users', ['avatar_path' => $rel], 'id = ?', [$userId]);
            } catch (Throwable $e) {
                // still return URL even if repair write fails
            }
            return [
                'path' => $rel,
                'url' => '/uploads/avatars/' . $found['name'] . '?v=' . $found['mtime'],
            ];
        }
        if ($base !== '') {
            try {
                DB::update('users', ['avatar_path' => null], 'id = ?', [$userId]);
            } catch (Throwable $e) {
            }
        }
        return ['path' => null, 'url' => null];
    }

    private static function latestAvatarFile(int $userId): ?array
    {
        $dir = dirname(__DIR__) . '/storage/uploads/avatars';
        if (!is_dir($dir)) {
            return null;
        }
        $prefix = 'u' . $userId . '-';
        $best = null;
        foreach (scandir($dir) ?: [] as $name) {
            if ($name === '.' || $name === '..' || str_starts_with($name, '.')) {
                continue;
            }
            if (!str_starts_with($name, $prefix)) {
                continue;
            }
            $path = $dir . DIRECTORY_SEPARATOR . $name;
            if (!is_file($path)) {
                continue;
            }
            $mtime = (int) filemtime($path);
            if ($best === null || $mtime >= $best['mtime']) {
                $best = ['name' => $name, 'mtime' => $mtime];
            }
        }
        return $best;
    }

    public static function updateProfile(int $userId, array $data): array
    {
        self::ensureProfileColumns();
        $user = DB::fetch('SELECT * FROM users WHERE id = ?', [$userId]);
        if (!$user) {
            throw new AppException('User not found', 404);
        }
        $fullName = trim((string) ($data['full_name'] ?? $user['full_name']));
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $phone = trim((string) ($data['phone'] ?? ''));
        $address = trim((string) ($data['address'] ?? ''));
        if ($fullName === '') {
            throw new AppException('Name is required', 422);
        }
        UniqueCheck::contact($email !== '' ? $email : null, $phone !== '' ? $phone : null, [
            'users' => $userId,
            'employees' => (int) ($user['employee_id'] ?? 0),
        ]);
        $old = [
            'full_name' => $user['full_name'],
            'email' => $user['email'],
            'phone' => $user['phone'] ?? '',
            'address' => $user['address'] ?? '',
        ];
        $new = [
            'full_name' => $fullName,
            'email' => $email !== '' ? $email : null,
            'phone' => $phone !== '' ? $phone : null,
            'address' => $address !== '' ? $address : null,
        ];
        DB::update('users', $new, 'id = ?', [$userId]);
        if (!empty($user['employee_id'])) {
            $empPatch = [];
            if ($email !== '') {
                $empPatch['email'] = $email;
            }
            if ($phone !== '') {
                $empPatch['phone'] = $phone;
            }
            if ($empPatch) {
                DB::update('employees', $empPatch, 'id = ?', [(int) $user['employee_id']]);
            }
        }
        AuditService::log('UPDATE', 'user', $userId, $old, $new);
        $_SESSION['user'] = self::publicUser($userId);
        return self::sessionPayload();
    }

    public static function uploadAvatar(int $userId, array $file): array
    {
        self::ensureProfileColumns();
        $app = require dirname(__DIR__) . '/config/app.php';
        $err = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($err !== UPLOAD_ERR_OK) {
            $map = [
                UPLOAD_ERR_INI_SIZE => 'Image is too large for the server',
                UPLOAD_ERR_FORM_SIZE => 'Image is too large',
                UPLOAD_ERR_PARTIAL => 'Upload was interrupted — try again',
                UPLOAD_ERR_NO_FILE => 'Choose a photo to upload',
                UPLOAD_ERR_NO_TMP_DIR => 'Server temp folder is missing',
                UPLOAD_ERR_CANT_WRITE => 'Server could not write the file',
                UPLOAD_ERR_EXTENSION => 'Upload blocked by server extension',
            ];
            throw new AppException($map[$err] ?? 'Photo upload failed', 422);
        }
        $tmp = (string) ($file['tmp_name'] ?? '');
        if ($tmp === '' || !is_uploaded_file($tmp)) {
            throw new AppException('Choose a photo to upload', 422);
        }
        $maxKb = (int) ($app['upload_max_kb'] ?? 5120);
        $max = max($maxKb, 5120) * 1024;
        if (($file['size'] ?? 0) > $max) {
            throw new AppException('Image must be under ' . (int) round($max / 1024) . ' KB', 422);
        }
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($tmp) ?: '';
        $allowed = $app['allowed_image_mimes'] ?? ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!in_array($mime, $allowed, true)) {
            throw new AppException('Use JPG, PNG, WEBP or GIF only', 422);
        }
        $dir = dirname(__DIR__) . '/storage/uploads/avatars';
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new AppException('Could not create photo folder', 500);
        }
        if (!is_writable($dir)) {
            throw new AppException('Photo folder is not writable', 500);
        }
        $ht = $dir . '/.htaccess';
        if (!is_file($ht)) {
            @file_put_contents($ht, "<IfModule mod_authz_core.c>\n  <FilesMatch \"\\.(php|phtml|phar)$\">\n    Require all denied\n  </FilesMatch>\n</IfModule>\n");
        }
        $base = 'u' . $userId . '-' . bin2hex(random_bytes(6));
        $stored = ImageOptimizer::storeUpload($tmp, $dir, $base, ImageOptimizer::avatarPreset());
        $name = $stored['filename'];
        $dest = $dir . DIRECTORY_SEPARATOR . $name;
        @chmod($dest, 0644);
        if (!is_file($dest) || filesize($dest) < 1) {
            @unlink($dest);
            throw new AppException('Could not store image', 500);
        }
        $old = DB::fetch('SELECT avatar_path FROM users WHERE id = ?', [$userId]);
        $rel = 'avatars/' . $name;
        DB::update('users', ['avatar_path' => $rel], 'id = ?', [$userId]);
        // Only delete previous file after DB points at the new one
        if (!empty($old['avatar_path'])) {
            $prevName = basename((string) $old['avatar_path']);
            if ($prevName !== '' && $prevName !== $name) {
                $prev = $dir . DIRECTORY_SEPARATOR . $prevName;
                if (is_file($prev)) {
                    @unlink($prev);
                }
            }
        }
        AuditService::log('UPDATE', 'user', $userId, ['avatar_path' => $old['avatar_path'] ?? null], ['avatar_path' => $rel]);
        $_SESSION['user'] = self::publicUser($userId);
        return self::sessionPayload();
    }

    public static function activity(int $userId): array
    {
        $payload = self::sessionPayload();
        $audit = AuditService::forUser($userId, 50);
        $payload['activity'] = $audit['rows'];
        $payload['summary'] = array_merge($audit['summary'], [
            'last_login_at' => $payload['user']['last_login_at'] ?? null,
            'last_login_ip' => $payload['user']['last_login_ip'] ?? null,
        ]);
        return $payload;
    }

    public static function sessionPayload(): array
    {
        $uid = (int) ($_SESSION['user']['id'] ?? 0);
        $user = self::publicUser($uid);
        $_SESSION['user'] = $user;
        // Refresh the permission snapshot on every payload so newly added
        // modules (e.g. the clinic layer) appear without forcing a re-login.
        try {
            ClinicService::ensureSchema();
            $authz = AuthorizationService::loadForUser((int) $user['id']);
            $_SESSION['roles'] = $authz['roles'];
            $_SESSION['permissions'] = $authz['permissions'];
        } catch (Throwable $e) {
            Logger::error('Session privilege refresh failed', ['error' => $e->getMessage()]);
        }
        $company = DB::fetch('SELECT id, code, name FROM companies WHERE id = ?', [(int) $user['company_id']]);
        $uid = (int) $user['id'];
        $cid = (int) $user['company_id'];
        $assignedBranches = array_map('intval', array_column(
            DB::fetchAll('SELECT branch_id FROM user_branches WHERE user_id = ?', [$uid]),
            'branch_id'
        ));
        if ($assignedBranches) {
            $in = implode(',', array_fill(0, count($assignedBranches), '?'));
            $branches = DB::fetchAll(
                'SELECT id, code, name, company_id, is_head_office FROM branches WHERE id IN (' . $in . ') AND is_active = 1',
                $assignedBranches
            );
            $_SESSION['branch_ids'] = $assignedBranches;
        } else {
            $branches = DB::fetchAll(
                'SELECT id, code, name, company_id, is_head_office FROM branches WHERE company_id = ? AND is_active = 1',
                [$cid]
            );
            $_SESSION['branch_ids'] = array_map('intval', array_column($branches, 'id'));
        }
        $assignedLocations = array_map('intval', array_column(
            DB::fetchAll('SELECT location_id FROM user_locations WHERE user_id = ?', [$uid]),
            'location_id'
        ));
        if ($assignedLocations) {
            $in = implode(',', array_fill(0, count($assignedLocations), '?'));
            $locations = DB::fetchAll(
                'SELECT id, code, name, branch_id, location_type, is_default FROM locations WHERE id IN (' . $in . ') AND is_active = 1',
                $assignedLocations
            );
            $_SESSION['location_ids'] = $assignedLocations;
        } else {
            $locations = DB::fetchAll(
                'SELECT id, code, name, branch_id, location_type, is_default FROM locations WHERE company_id = ? AND is_active = 1',
                [$cid]
            );
            $_SESSION['location_ids'] = array_map('intval', array_column($locations, 'id'));
        }
        return [
            'user' => $user,
            'roles' => $_SESSION['roles'] ?? [],
            'permissions' => $_SESSION['permissions'] ?? [],
            'company' => $company,
            'branding' => BrandingService::forCompany((int) $user['company_id']),
            'branches' => $branches,
            'locations' => $locations,
            'context' => $_SESSION['context'] ?? [],
            'csrf' => Csrf::token(),
            'flags' => [
                'database_wipe' => AuthorizationService::canDatabaseWipe($uid),
            ],
        ];
    }
}
