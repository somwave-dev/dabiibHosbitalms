<?php

/** Signed token for public read-only document views (QR on invoices). */
class DocViewToken
{
    private static function secret(): string
    {
        $cfg = require dirname(__DIR__) . '/config/app.php';

        return (string) ($cfg['key'] ?? 'seven12-erp-local');
    }

    public static function salesInvoice(int $id, string $invoiceNo): string
    {
        $payload = 'si:' . $id . ':' . trim($invoiceNo);

        return substr(hash_hmac('sha256', $payload, self::secret()), 0, 16);
    }

    public static function verifySalesInvoice(int $id, string $invoiceNo, string $token): bool
    {
        $token = trim($token);
        if ($token === '') {
            return false;
        }

        return hash_equals(self::salesInvoice($id, $invoiceNo), $token);
    }
}
