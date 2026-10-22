<?php

class Csrf
{
    public static function token(): string
    {
        if (empty($_SESSION['_csrf'])) {
            $_SESSION['_csrf'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['_csrf'];
    }

    public static function verify(Request $request): void
    {
        if (in_array($request->method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return;
        }
        $token = $request->header('X-CSRF-Token') ?? $request->input('_csrf');
        if (!$token || empty($_SESSION['_csrf']) || !hash_equals($_SESSION['_csrf'], (string) $token)) {
            throw new AppException('Invalid CSRF token', 419);
        }
    }
}
