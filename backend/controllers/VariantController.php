<?php

/**
 * Look90 — clothing variant endpoints.
 *
 *   GET /api/v1/variants            → Product × Size × Colour stock board
 *   GET /api/v1/variants/scan?code= → POS scanner (variant first, then product)
 *   GET /api/v1/variants/product/{id}
 */
class VariantController
{
    private VariantService $svc;

    public function __construct()
    {
        $this->svc = new VariantService();
    }

    public function index(Request $req): void
    {
        Response::success($this->svc->stockBoard($req->query));
    }

    public function scan(Request $req): void
    {
        $code = trim((string) $req->input('code', $req->input('q', '')));
        $match = $this->svc->scan($code);
        if (!$match) {
            throw new AppException('No product matches "' . $code . '"', 404);
        }
        $match['variants'] = ($match['variant_mode'] ?? 'none') !== 'none'
            ? $this->svc->listForProduct((int) $match['id'])
            : [];
        Response::success($match);
    }

    public function forProduct(Request $req, array $params): void
    {
        Response::success($this->svc->listForProduct((int) $params['id']));
    }

    /** Aggregate counters used by the dashboard tiles. */
    public function counters(Request $req): void
    {
        Response::success(VariantService::counters(Context::companyId()));
    }
}
