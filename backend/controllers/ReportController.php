<?php

class ReportController
{
    public function catalog(Request $req): void
    {
        $groups = PrivilegeService::allowedReportCatalog((new ReportService())->catalog());
        Response::success(['groups' => $groups]);
    }

    public function salesUsers(Request $req): void
    {
        Response::success(['rows' => (new ReportService())->salesStaffLookup()]);
    }

    public function salesInvoicesLookup(Request $req): void
    {
        $q = $req->query['search'] ?? $req->query['q'] ?? null;
        $includeId = (int) ($req->query['include_id'] ?? $req->query['invoice_id'] ?? 0);
        $from = $req->query['from'] ?? null;
        $to = $req->query['to'] ?? null;
        Response::success(['rows' => (new ReportService())->salesInvoicesLookup($q, 60, $includeId, $from, $to)]);
    }

    public function show(Request $req, array $params): void
    {
        $svc = new ReportService();
        $type = (string) ($params['type'] ?? '');
        if (!PrivilegeService::canAccessReport($type)) {
            throw new AppException('Forbidden', 403);
        }
        if ($req->input('export') === 'csv') {
            $svc->exportCsv($type, $req->query);
        }
        Response::success($svc->run($type, $req->query));
    }
}
