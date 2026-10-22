<?php

class AuthController
{
    public function login(Request $req): void
    {
        $username = trim((string) $req->input('username', ''));
        $password = (string) $req->input('password', '');
        if ($username === '' || $password === '') {
            throw new AppException('Username and password are required', 422);
        }
        $app = require dirname(__DIR__) . '/config/app.php';
        $data = AuthService::login($username, $password, $req, $app);
        Response::success($data, 'Logged in');
    }

    public function logout(Request $req): void
    {
        AuthService::logout();
        Response::success(null, 'Logged out');
    }

    public function me(Request $req): void
    {
        AuthMiddleware::requireAuth();
        Response::success(AuthService::sessionPayload());
    }

    public function changePassword(Request $req): void
    {
        AuthMiddleware::requireAuth();
        AuthService::changePassword(
            Context::userId(),
            (string) $req->input('current_password', ''),
            (string) $req->input('new_password', '')
        );
        Response::success(null, 'Password changed');
    }

    public function forgotPassword(Request $req): void
    {
        AuthService::requestResetCode((string) $req->input('email', ''));
        Response::success(null, 'A reset code was sent to that email.');
    }

    public function verifyReset(Request $req): void
    {
        AuthService::verifyResetCode(
            (string) $req->input('email', ''),
            (string) $req->input('code', '')
        );
        Response::success(null, 'Code verified.');
    }

    public function resetPassword(Request $req): void
    {
        AuthService::resetPassword(
            (string) $req->input('email', ''),
            (string) $req->input('code', ''),
            (string) $req->input('new_password', ''),
            (string) $req->input('confirm_password', '')
        );
        Response::success(null, 'Password updated. You can sign in now.');
    }

    public function context(Request $req): void
    {
        AuthMiddleware::requireAuth();
        Context::setContext(
            $req->input('company_id') ? (int) $req->input('company_id') : null,
            $req->input('branch_id') ? (int) $req->input('branch_id') : null,
            $req->input('location_id') ? (int) $req->input('location_id') : null
        );
        Response::success(AuthService::sessionPayload(), 'Context updated');
    }

    public function updateProfile(Request $req): void
    {
        AuthMiddleware::requireAuth();
        Response::success(AuthService::updateProfile(Context::userId(), $req->all()), 'Profile updated');
    }

    public function uploadAvatar(Request $req): void
    {
        AuthMiddleware::requireAuth();
        $file = $req->files['image'] ?? $req->files['avatar'] ?? [];
        Response::success(AuthService::uploadAvatar(Context::userId(), $file), 'Photo updated');
    }

    public function activity(Request $req): void
    {
        AuthMiddleware::requireAuth();
        Response::success(AuthService::activity(Context::userId()));
    }
}
