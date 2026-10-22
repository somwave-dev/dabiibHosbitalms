<?php

class AuthMiddleware
{
    public static function startSession(array $app): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
        session_name($app['session_name'] ?? 'ERPSESSID');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    public static function requireAuth(): array
    {
        if (empty($_SESSION['user']['id'])) {
            throw new AppException('Unauthorized', 401);
        }
        $user = DB::fetch('SELECT * FROM users WHERE id = ?', [(int) $_SESSION['user']['id']]);
        if (!$user || $user['status'] !== 'active') {
            $_SESSION = [];
            throw new AppException('Unauthorized', 401);
        }
        // Presence heartbeat. Any authenticated request proves the session is
        // alive, so it doubles as the "last activity" tick that the Users screen
        // reads — the 15s shared Realtime poll keeps an open tab online with no
        // dedicated endpoint, no extra timer and no database write. The user id
        // comes from the session, never from the request, so nobody can touch
        // another user's presence.
        try {
            PresenceService::touch((int) $user['id']);
        } catch (Throwable $e) {
            // Presence is cosmetic: it must never break authentication.
        }
        return $user;
    }
}
