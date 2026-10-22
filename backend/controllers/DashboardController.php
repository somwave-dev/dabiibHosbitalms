<?php

class DashboardController
{
    public function index(Request $req): void
    {
        $svc = new DashboardService();
        $filters = [
            'from' => $req->input('from'),
            'to' => $req->input('to'),
            'branch_id' => $req->input('branch_id'),
        ];
        $summary = $svc->summary($filters);
        $charts = $svc->charts($filters);
        try {
            NotificationService::scanOperationalAlerts();
        } catch (Throwable $e) {
            Logger::error('Notification scan failed', ['error' => $e->getMessage()]);
        }
        Response::success(array_merge($summary, ['charts' => $charts]));
    }
}
