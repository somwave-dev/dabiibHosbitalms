<?php

class BrandingService
{
    public static function publicBrand(): array
    {
        $company = DB::fetch('SELECT * FROM companies WHERE is_active = 1 ORDER BY id ASC LIMIT 1') ?: [];
        return self::format($company, self::map((int) ($company['id'] ?? 0)));
    }

    public static function forCompany(int $companyId, bool $admin = false): array
    {
        $company = DB::fetch('SELECT * FROM companies WHERE id = ?', [$companyId]) ?: [];
        return self::format($company, self::map($companyId), $admin);
    }

    public static function logoKinds(): array
    {
        return [
            'main' => ['key' => 'logo_path', 'company' => true],
            'icon' => ['key' => 'icon_logo_path', 'company' => false],
            'favicon' => ['key' => 'favicon_path', 'company' => false],
            'invoice' => ['key' => 'invoice_logo_path', 'company' => false],
        ];
    }

    public static function logoFile(int $companyId, string $kind = 'main'): ?array
    {
        $kinds = self::logoKinds();
        if (!isset($kinds[$kind])) {
            $kind = 'main';
        }
        $map = self::map($companyId);
        $rel = (string) ($map[$kinds[$kind]['key']] ?? '');
        if ($rel === '' && $kind === 'main') {
            $company = DB::fetch('SELECT logo_path FROM companies WHERE id = ?', [$companyId]) ?: [];
            $rel = (string) ($company['logo_path'] ?? '');
        }
        if ($rel === '' && $kind !== 'main') {
            return self::logoFile($companyId, 'main');
        }
        if ($rel === '') {
            return null;
        }
        $path = dirname(__DIR__) . '/storage/uploads/branding/' . basename($rel);
        if (!is_file($path)) {
            return null;
        }
        return [
            'path' => $path,
            'mime' => mime_content_type($path) ?: 'image/png',
            'name' => basename($path),
        ];
    }

    public static function logoDataUri(int $companyId): string
    {
        $file = self::logoFile($companyId);
        if (!$file) {
            return '';
        }
        return 'data:' . $file['mime'] . ';base64,' . base64_encode((string) file_get_contents($file['path']));
    }

    public static function save(int $companyId, array $body): array
    {
        $keys = ['system_name', 'system_short_name', 'login_subtitle', 'footer_text', 'invoice_footer', 'phone_2', 'smtp_host', 'smtp_port', 'smtp_user', 'smtp_from_email', 'smtp_from_name'];
        $systemName = trim((string) ($body['system_name'] ?? ''));
        $fromName = trim((string) ($body['smtp_from_name'] ?? ''));
        if ($fromName === '' || self::isLegacyName($fromName)) {
            $body['smtp_from_name'] = $systemName;
        }
        foreach ($keys as $key) {
            if (!array_key_exists($key, $body)) {
                continue;
            }
            self::upsert($companyId, $key, (string) $body[$key]);
        }
        $company = [];
        foreach (['name', 'legal_name', 'email', 'phone', 'address', 'city', 'country'] as $col) {
            if (array_key_exists($col, $body)) {
                $company[$col] = $body[$col] === '' ? null : $body[$col];
            }
        }
        if (isset($body['system_name']) && !isset($company['name'])) {
            $company['name'] = $body['system_name'];
        }
        if (!empty($body['smtp_pass'])) {
            self::upsert($companyId, 'smtp_pass', preg_replace('/\s+/', '', (string) $body['smtp_pass']));
        }
        if ($company) {
            DB::update('companies', $company, 'id = ?', [$companyId]);
        }
        AuditService::log('UPDATE', 'settings', $companyId, null, array_diff_key($body, ['smtp_pass' => 1]));
        return self::forCompany($companyId, true);
    }

    public static function uploadLogo(int $companyId, array $file, string $kind = 'main'): array
    {
        $kinds = self::logoKinds();
        if (!isset($kinds[$kind])) {
            throw new AppException('Unknown logo type', 422);
        }
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new AppException('Logo upload failed', 422);
        }
        $ext = strtolower(pathinfo($file['name'] ?? '', PATHINFO_EXTENSION));
        $allowed = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];
        if ($kind === 'favicon') {
            $allowed[] = 'ico';
        }
        if (!in_array($ext, $allowed, true)) {
            throw new AppException('Use a PNG, JPG, WEBP, GIF or SVG image', 422);
        }
        $app = require dirname(__DIR__) . '/config/app.php';
        $incomingMax = max(8 * 1024 * 1024, ((int) ($app['upload_max_kb'] ?? 2048)) * 1024);
        if (($file['size'] ?? 0) > $incomingMax) {
            throw new AppException('Image must be under ' . (int) round($incomingMax / (1024 * 1024)) . ' MB', 422);
        }
        $dir = dirname(__DIR__) . '/storage/uploads/branding';
        $tmp = (string) ($file['tmp_name'] ?? '');
        if ($tmp === '' || !is_uploaded_file($tmp)) {
            throw new AppException('Logo upload failed', 422);
        }
        $base = 'logo-' . $kind . '-' . $companyId . '-' . time();
        $stored = ImageOptimizer::storeUpload($tmp, $dir, $base, ImageOptimizer::brandingPreset($kind));
        $name = $stored['filename'];
        $rel = 'branding/' . $name;
        $key = $kinds[$kind]['key'];
        $old = (string) (self::map($companyId)[$key] ?? '');
        self::upsert($companyId, $key, $rel);
        if ($kind === 'main') {
            DB::update('companies', ['logo_path' => $rel], 'id = ?', [$companyId]);
        }
        self::deleteUnusedFile($companyId, $old);
        AuditService::log('UPDATE', 'settings', $companyId, null, ['logo_kind' => $kind, 'logo_path' => $rel]);
        return self::forCompany($companyId, true);
    }

    public static function removeLogo(int $companyId, string $kind): array
    {
        $kinds = self::logoKinds();
        if (!isset($kinds[$kind])) {
            throw new AppException('Unknown logo type', 422);
        }
        $key = $kinds[$kind]['key'];
        $old = (string) (self::map($companyId)[$key] ?? '');
        self::upsert($companyId, $key, '');
        if ($kind === 'main') {
            DB::update('companies', ['logo_path' => null], 'id = ?', [$companyId]);
        }
        self::deleteUnusedFile($companyId, $old);
        AuditService::log('UPDATE', 'settings', $companyId, null, ['logo_kind' => $kind, 'removed' => true]);
        return self::forCompany($companyId, true);
    }

    public static function serve(string $file): void
    {
        $file = basename($file);
        $path = dirname(__DIR__) . '/storage/uploads/branding/' . $file;
        if (!is_file($path)) {
            http_response_code(404);
            exit;
        }
        $mime = mime_content_type($path) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: public, max-age=604800, immutable');
        header('Content-Length: ' . (string) filesize($path));
        readfile($path);
        exit;
    }

    private static function map(int $companyId): array
    {
        if ($companyId <= 0) {
            return [];
        }
        $out = [];
        foreach (DB::fetchAll('SELECT setting_key, setting_value FROM settings WHERE company_id = ? OR company_id IS NULL', [$companyId]) as $row) {
            $out[$row['setting_key']] = $row['setting_value'];
        }
        return $out;
    }

    public static function isLegacyName(string $value): bool
    {
        $v = trim($value);
        if ($v === '') {
            return false;
        }
        if (preg_match('/horizon\s*erp/i', $v)) {
            return true;
        }
        return (bool) preg_match('/^horizon(\s+trading(\s+co\.?(mpany)?)?)?(\s+ltd)?$/i', $v);
    }

    private static function pickName(array $candidates): string
    {
        foreach ($candidates as $c) {
            $s = trim((string) $c);
            if ($s !== '' && !self::isLegacyName($s)) {
                return $s;
            }
        }
        return 'Company';
    }

    private static function format(array $company, array $map, bool $admin = false): array
    {
        $name = self::pickName([
            $map['system_name'] ?? '',
            $company['name'] ?? '',
            $company['legal_name'] ?? '',
            $map['system_short_name'] ?? '',
        ]);
        $short = self::pickName([
            $map['system_short_name'] ?? '',
            $name,
        ]);
        $footer = trim((string) ($map['footer_text'] ?? ''));
        if ($footer === '' || self::isLegacyName($footer)) {
            $footer = '© ' . date('Y') . ' ' . $name;
        }
        $logo = (string) ($map['logo_path'] ?? ($company['logo_path'] ?? ''));
        $out = [
            'company_id' => (int) ($company['id'] ?? 0),
            'system_name' => $name,
            'system_short_name' => $short,
            'login_subtitle' => trim((string) ($map['login_subtitle'] ?? 'Sign in to access the inventory workspace')),
            'footer_text' => $footer,
            'invoice_footer' => (string) ($map['invoice_footer'] ?? ''),
            'logo_path' => $logo,
            'logo_url' => self::publicUrl($logo),
            'icon_logo_path' => (string) ($map['icon_logo_path'] ?? ''),
            'icon_logo_url' => self::publicUrl($map['icon_logo_path'] ?? ''),
            'favicon_path' => (string) ($map['favicon_path'] ?? ''),
            'favicon_url' => self::publicUrl($map['favicon_path'] ?? ''),
            'invoice_logo_path' => (string) ($map['invoice_logo_path'] ?? ''),
            'invoice_logo_url' => self::publicUrl($map['invoice_logo_path'] ?? ''),
            'legal_name' => (string) ($company['legal_name'] ?? ''),
            'tax_number' => (string) ($company['tax_number'] ?? ''),
            'email' => (string) ($company['email'] ?? ''),
            'phone' => (string) ($company['phone'] ?? ''),
            'phone_2' => (string) ($map['phone_2'] ?? ''),
            'address' => (string) ($company['address'] ?? ''),
            'city' => (string) ($company['city'] ?? ''),
            'country' => (string) ($company['country'] ?? ''),
        ];
        if ($admin) {
            $out['smtp_host'] = (string) ($map['smtp_host'] ?? (getenv('SMTP_HOST') ?: 'smtp.gmail.com'));
            $out['smtp_port'] = (string) ($map['smtp_port'] ?? (getenv('SMTP_PORT') ?: '587'));
            $out['smtp_user'] = (string) ($map['smtp_user'] ?? (getenv('SMTP_USER') ?: ''));
            $out['smtp_from_email'] = (string) ($map['smtp_from_email'] ?? $out['smtp_user']);
            $fromName = trim((string) ($map['smtp_from_name'] ?? ''));
            $out['smtp_from_name'] = ($fromName === '' || self::isLegacyName($fromName)) ? $name : $fromName;
            $out['smtp_pass_set'] = (($map['smtp_pass'] ?? getenv('SMTP_PASS')) ? 1 : 0);
        }
        return $out;
    }

    private static function publicUrl($rel): string
    {
        $rel = trim((string) $rel);
        return $rel !== '' ? ('/uploads/branding/' . basename($rel)) : '';
    }

    private static function deleteUnusedFile(int $companyId, string $rel): void
    {
        $rel = trim($rel);
        if ($rel === '') {
            return;
        }
        $base = basename($rel);
        $map = self::map($companyId);
        $company = DB::fetch('SELECT logo_path FROM companies WHERE id = ?', [$companyId]) ?: [];
        $inUse = [basename((string) ($company['logo_path'] ?? ''))];
        foreach (self::logoKinds() as $meta) {
            $inUse[] = basename((string) ($map[$meta['key']] ?? ''));
        }
        if (in_array($base, $inUse, true)) {
            return;
        }
        $path = dirname(__DIR__) . '/storage/uploads/branding/' . $base;
        if (is_file($path)) {
            @unlink($path);
        }
    }

    private static function upsert(int $companyId, string $key, string $value): void
    {
        $existing = DB::fetch('SELECT id FROM settings WHERE company_id = ? AND setting_key = ?', [$companyId, $key]);
        if ($existing) {
            DB::update('settings', ['setting_value' => $value], 'id = ?', [$existing['id']]);
            return;
        }
        DB::insert('settings', [
            'company_id' => $companyId,
            'setting_key' => $key,
            'setting_value' => $value,
        ]);
    }
}
