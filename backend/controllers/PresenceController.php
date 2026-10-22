<?php

/**
 * Presence feed for the Users screen.
 *
 * GET /api/v1/users/presence[?ids=1,2,3]
 *
 * Read-only and admin-scoped: it sits behind the same `users.manage` permission
 * as GET /api/v1/users, so only an operator who may already list users can read
 * presence, and never outside their own company. Identity is always the
 * authenticated session — the frontend can neither read nor write anyone else's
 * presence, and `PresenceService::touch()` is the only writer, in the session of
 * the caller.
 *
 * `ids` keeps the payload to the rows actually on screen (the Users table asks
 * for its current page only), and the response carries the server clock so the
 * client can render "12 seconds ago" without trusting the workstation clock.
 */
class PresenceController
{
    public function index(Request $req): void
    {
        $ids = array_filter(
            array_map('intval', explode(',', (string) $req->input('ids', ''))),
            static fn ($id) => $id > 0
        );

        Response::success(PresenceService::snapshot(Context::companyId(), $ids));
    }
}
