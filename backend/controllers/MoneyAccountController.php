<?php

class MoneyAccountController
{
    private function svc(): MoneyAccountService
    {
        return new MoneyAccountService();
    }

    public function index(Request $req): void
    {
        Response::success($this->svc()->list($req->query));
    }

    public function show(Request $req, array $params): void
    {
        Response::success($this->svc()->get((int) $params['id']));
    }

    private function requireMoneyWrite(): void
    {
        if (AuthorizationService::can('accounting.manage') || AuthorizationService::can('money.create')) {
            return;
        }
        throw new AppException('Forbidden', 403);
    }

    private function requireMoneyMutate(): void
    {
        if (AuthorizationService::can('accounting.manage') || AuthorizationService::can('money.update')) {
            return;
        }
        throw new AppException('Forbidden', 403);
    }

    public function store(Request $req): void
    {
        $this->requireMoneyWrite();
        Response::success($this->svc()->create($req->body), 'Account created', 201);
    }

    public function update(Request $req, array $params): void
    {
        $this->requireMoneyMutate();
        Response::success($this->svc()->update((int) $params['id'], $req->body), 'Account updated');
    }

    public function destroy(Request $req, array $params): void
    {
        $this->requireMoneyMutate();
        Response::success($this->svc()->deactivate((int) $params['id']), 'Account deactivated');
    }

    public function statement(Request $req, array $params): void
    {
        Response::success($this->svc()->statement((int) $params['id'], $req->query));
    }

    public function transfers(Request $req): void
    {
        Response::success($this->svc()->listTransfers($req->query));
    }

    public function storeTransfer(Request $req): void
    {
        $this->requireMoneyWrite();
        Response::success($this->svc()->transfer($req->body), 'Transfer posted', 201);
    }

    public function voidTransfer(Request $req, array $params): void
    {
        $this->requireMoneyMutate();
        Response::success($this->svc()->voidTransfer((int) $params['id']), 'Transfer voided');
    }
}
