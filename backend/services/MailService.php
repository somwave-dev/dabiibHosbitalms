<?php

class MailService
{
    public static function ensureResetTable(): void
    {
        DB::execute(
            'CREATE TABLE IF NOT EXISTS password_resets (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                user_id BIGINT UNSIGNED NOT NULL,
                email VARCHAR(160) NOT NULL,
                code_hash VARCHAR(255) NOT NULL,
                expires_at DATETIME NOT NULL,
                used_at DATETIME DEFAULT NULL,
                attempts INT UNSIGNED NOT NULL DEFAULT 0,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_pr_email (email),
                KEY idx_pr_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    }

    public static function config(?int $companyId = null): array
    {
        $cid = $companyId ?: self::defaultCompanyId();
        $map = [];
        if ($cid) {
            foreach (DB::fetchAll('SELECT setting_key, setting_value FROM settings WHERE company_id = ?', [$cid]) as $row) {
                $map[$row['setting_key']] = $row['setting_value'];
            }
        }
        $brand = BrandingService::forCompany($cid);
        $user = trim((string) ($map['smtp_user'] ?? (getenv('SMTP_USER') ?: '')));
        $pass = preg_replace('/\s+/', '', (string) ($map['smtp_pass'] ?? (getenv('SMTP_PASS') ?: '')));
        $fromName = trim((string) ($map['smtp_from_name'] ?? ''));
        if ($fromName === '' || BrandingService::isLegacyName($fromName)) {
            $fromName = $brand['system_name'] ?: $brand['legal_name'] ?: $brand['system_short_name'];
        }
        $fromEmail = trim((string) ($map['smtp_from_email'] ?? ''));
        if ($fromEmail === '') {
            $fromEmail = $user ?: (string) ($brand['email'] ?? '');
        }
        return [
            'host' => $map['smtp_host'] ?? (getenv('SMTP_HOST') ?: 'smtp.gmail.com'),
            'port' => (int) ($map['smtp_port'] ?? (getenv('SMTP_PORT') ?: 587)),
            'user' => $user,
            'pass' => $pass,
            'from_email' => $fromEmail,
            'from_name' => $fromName,
            'company_id' => $cid,
        ];
    }

    public static function defaultCompanyId(): int
    {
        try {
            return Context::companyId();
        } catch (Throwable $e) {
            $row = DB::fetch('SELECT id FROM companies WHERE is_active = 1 ORDER BY id ASC LIMIT 1');
            return (int) ($row['id'] ?? 0);
        }
    }

    public static function send(string $to, string $subject, string $html, string $text = '', array $embeds = [], ?int $companyId = null): void
    {
        $cfg = self::config($companyId);
        if ($cfg['user'] === '' || $cfg['pass'] === '') {
            throw new AppException('SMTP is not configured. Add the Gmail app password in Settings → System.', 500);
        }
        $text = $text !== '' ? $text : trim(strip_tags(str_replace(['<br>', '<br/>', '<br />'], "\n", $html)));
        $alt = 'a' . bin2hex(random_bytes(8));
        $related = 'r' . bin2hex(random_bytes(8));
        $altBody = "--{$alt}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n{$text}\r\n"
            . "--{$alt}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n{$html}\r\n"
            . "--{$alt}--";
        if ($embeds) {
            $parts = "--{$related}\r\nContent-Type: multipart/alternative; boundary=\"{$alt}\"\r\n\r\n{$altBody}\r\n";
            foreach ($embeds as $embed) {
                $raw = @file_get_contents((string) ($embed['path'] ?? ''));
                if ($raw === false || $raw === '') {
                    continue;
                }
                $cid = (string) $embed['cid'];
                $mime = (string) ($embed['mime'] ?? 'application/octet-stream');
                $name = (string) ($embed['name'] ?? 'logo');
                $parts .= "--{$related}\r\nContent-Type: {$mime}; name=\"{$name}\"\r\n"
                    . "Content-Transfer-Encoding: base64\r\n"
                    . "Content-ID: <{$cid}>\r\n"
                    . "Content-Disposition: inline; filename=\"{$name}\"\r\n\r\n"
                    . chunk_split(base64_encode($raw)) . "\r\n";
            }
            $parts .= "--{$related}--\r\n";
            $contentType = 'multipart/related; type="multipart/alternative"; boundary="' . $related . '"';
            $body = $parts;
        } else {
            $contentType = 'multipart/alternative; boundary="' . $alt . '"';
            $body = $altBody . "\r\n";
        }
        $headers = [
            'Date: ' . date('r'),
            'From: ' . self::addr($cfg['from_name'], $cfg['from_email']),
            'To: ' . $to,
            'Subject: ' . self::encodeHeader($subject),
            'MIME-Version: 1.0',
            'Content-Type: ' . $contentType,
        ];
        self::smtp($cfg, $to, implode("\r\n", $headers) . "\r\n\r\n" . $body);
    }

    public static function resetTemplate(array $user, string $code): array
    {
        $cid = (int) ($user['company_id'] ?? self::defaultCompanyId());
        $brand = BrandingService::forCompany($cid);
        $name = $brand['system_name'] ?: $brand['legal_name'] ?: $brand['system_short_name'] ?: 'Company';
        $logo = BrandingService::logoFile($cid);
        $embeds = [];
        if ($logo) {
            $embeds[] = ['cid' => 'brand-logo', 'path' => $logo['path'], 'mime' => $logo['mime'], 'name' => $logo['name']];
            $logoHtml = '<img src="cid:brand-logo" alt="' . htmlspecialchars($name) . '" style="max-height:56px;max-width:180px;">';
        } else {
            $logoHtml = '<div style="font-size:22px;font-weight:700;color:#1d4ed8;">' . htmlspecialchars($name) . '</div>';
        }
        $details = array_filter([
            $brand['legal_name'] ?: $name,
            $brand['address'],
            trim((string) ($brand['city'] ?? '')),
            $brand['phone'] ? 'Tel: ' . $brand['phone'] : '',
            $brand['email'] ? 'Email: ' . $brand['email'] : '',
        ]);
        $html = '<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a;">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:28px 12px;">'
            . '<tr><td align="center"><table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">'
            . '<tr><td style="padding:28px 32px 16px;text-align:center;border-bottom:1px solid #e2e8f0;">' . $logoHtml
            . '<div style="margin-top:10px;font-size:12px;letter-spacing:.08em;color:#64748b;text-transform:uppercase;">' . htmlspecialchars($brand['system_short_name'] ?: $name) . '</div></td></tr>'
            . '<tr><td style="padding:28px 32px;">'
            . '<h1 style="margin:0 0 8px;font-size:22px;">Password reset code</h1>'
            . '<p style="margin:0 0 18px;color:#64748b;">Hello ' . htmlspecialchars($user['full_name'] ?: $user['username']) . ', use this code to set a new password. It expires in 15 minutes.</p>'
            . '<div style="background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;text-align:center;padding:18px;font-size:32px;letter-spacing:10px;font-weight:700;color:#1d4ed8;">' . htmlspecialchars($code) . '</div>'
            . '<p style="margin:18px 0 0;font-size:13px;color:#64748b;">If you did not request this, ignore this email. Your password will stay the same.</p>'
            . '</td></tr>'
            . '<tr><td style="padding:18px 32px 28px;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.6;">'
            . implode('<br>', array_map('htmlspecialchars', $details))
            . ($brand['footer_text'] ? '<div style="margin-top:10px;">' . htmlspecialchars($brand['footer_text']) . '</div>' : '')
            . '</td></tr></table></td></tr></table></body></html>';
        return [
            'subject' => $name . ' password reset code',
            'html' => $html,
            'embeds' => $embeds,
            'company_id' => $cid,
        ];
    }

    private static function smtp(array $cfg, string $to, string $payload): void
    {
        $errno = 0;
        $errstr = '';
        $ctx = stream_context_create([
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true,
            ],
        ]);
        $fp = @stream_socket_client(
            'tcp://' . $cfg['host'] . ':' . $cfg['port'],
            $errno,
            $errstr,
            20,
            STREAM_CLIENT_CONNECT,
            $ctx
        );
        if (!$fp) {
            throw new AppException('Could not connect to mail server: ' . $errstr, 500);
        }
        stream_set_timeout($fp, 20);
        self::expect($fp, [220]);
        self::cmd($fp, 'EHLO localhost', [250]);
        self::cmd($fp, 'STARTTLS', [220]);
        $crypto = defined('STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT')
            ? (STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT') ? STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT : 0))
            : STREAM_CRYPTO_METHOD_TLS_CLIENT;
        if (!stream_socket_enable_crypto($fp, true, $crypto)) {
            fclose($fp);
            throw new AppException('Could not start TLS with the mail server', 500);
        }
        self::cmd($fp, 'EHLO localhost', [250]);
        self::cmd($fp, 'AUTH LOGIN', [334]);
        self::cmd($fp, base64_encode($cfg['user']), [334]);
        self::cmd($fp, base64_encode($cfg['pass']), [235]);
        self::cmd($fp, 'MAIL FROM:<' . $cfg['from_email'] . '>', [250]);
        self::cmd($fp, 'RCPT TO:<' . $to . '>', [250, 251]);
        self::cmd($fp, 'DATA', [354]);
        fwrite($fp, $payload . "\r\n.\r\n");
        self::expect($fp, [250]);
        fwrite($fp, "QUIT\r\n");
        fclose($fp);
    }

    private static function cmd($fp, string $line, array $ok): void
    {
        fwrite($fp, $line . "\r\n");
        self::expect($fp, $ok);
    }

    private static function expect($fp, array $ok): void
    {
        $data = '';
        while (!feof($fp)) {
            $line = fgets($fp, 2048);
            if ($line === false) {
                break;
            }
            $data .= $line;
            if (isset($line[3]) && $line[3] === ' ') {
                break;
            }
        }
        $code = (int) substr($data, 0, 3);
        if (!in_array($code, $ok, true)) {
            throw new AppException('Mail server rejected the message (' . $code . ')', 500);
        }
    }

    private static function addr(string $name, string $email): string
    {
        $name = trim($name);
        return $name !== '' ? self::encodeHeader($name) . ' <' . $email . '>' : $email;
    }

    private static function encodeHeader(string $value): string
    {
        if (preg_match('/[^\x20-\x7E]/', $value)) {
            return '=?UTF-8?B?' . base64_encode($value) . '?=';
        }
        return $value;
    }
}
