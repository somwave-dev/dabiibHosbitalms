<?php

/**
 * One endpoint for every statement in the system.
 *
 * GET /api/v1/statements          → the statements this user may open
 * GET /api/v1/statements/{kind}   → the canonical statement envelope for that ledger
 *
 * The gate is per kind (StatementService::canAccess), not one blanket permission:
 * a cashier holding money.view can open a wallet statement without reports.view,
 * and a receivables clerk can open a customer statement without accounting.view.
 */
class StatementController
{
    private function svc(): StatementService
    {
        return new StatementService();
    }

    /** Kinds the caller may open, so the UI never offers a statement that would 403. */
    public function index(Request $req): void
    {
        $out = [];
        foreach (StatementService::KINDS as $kind) {
            if (!StatementService::canAccess($kind)) {
                continue;
            }
            $out[] = [
                'kind' => $kind,
                'label' => ucfirst($kind) . ' statement',
                'url' => '/api/v1/statements/' . $kind,
            ];
        }
        Response::success(['rows' => $out, 'total' => count($out)]);
    }

    public function show(Request $req, array $params): void
    {
        // Unknown kind → 404, known kind without permission → 403 (both from the service).
        $kind = StatementService::normalizeKind((string) ($params['kind'] ?? ''));
        if (!StatementService::canAccess($kind)) {
            throw new AppException('You do not have permission to view this statement', 403);
        }
        Response::success($this->svc()->build($kind, $req->query));
    }
}
