<?php

class CashSessionController
{
    private CashSessionService $svc;

    public function __construct()
    {
        $this->svc = new CashSessionService();
    }

    public function index(Request $req): void
    {
        AuthorizationService::requirePermission('money.view');
        Response::success(['rows' => $this->svc->list([
            'status' => $req->input('status'),
            'from' => $req->input('from'),
            'to' => $req->input('to'),
            'branch_id' => $req->input('branch_id'),
            'cashier_id' => $req->input('cashier_id'),
        ])]);
    }

    public function current(Request $req): void
    {
        AuthorizationService::requirePermission('money.view');
        $row = $this->svc->current();
        Response::success(['session' => $row]);
    }

    public function suggest(Request $req): void
    {
        AuthorizationService::requirePermission('money.view');
        Response::success($this->svc->suggestOpening([
            'branch_id' => $req->input('branch_id'),
            'money_account_id' => $req->input('money_account_id'),
        ]));
    }

    public function show(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('money.view');
        Response::success($this->svc->get((int) $params['id']));
    }

    public function open(Request $req): void
    {
        Response::success($this->svc->open($req->body), 'Cash session opened');
    }

    public function preview(Request $req, array $params): void
    {
        AuthorizationService::requirePermission('money.view');
        Response::success($this->svc->preview((int) $params['id']));
    }

    public function close(Request $req, array $params): void
    {
        Response::success($this->svc->close((int) $params['id'], $req->body), 'Cash session closed');
    }
}
