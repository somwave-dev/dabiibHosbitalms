<?php

declare(strict_types=1);

/** Smoke tests for Other Receipts mappings. Usage: php backend/tools/test_other_receipt.php */
$backend = dirname(__DIR__);
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$db = require $backend . '/config/database.php';
DB::boot($db);
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

$company = DB::fetch('SELECT id FROM companies ORDER BY id LIMIT 1');
if (!$company) {
    fwrite(STDERR, "No company\n");
    exit(1);
}
$cid = (int) $company['id'];
$branch = DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$cid]);
$wallet = DB::fetch('SELECT id FROM money_accounts WHERE company_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [$cid]);
$user = DB::fetch('SELECT id FROM users WHERE company_id = ? ORDER BY id LIMIT 1', [$cid]);
$equity = DB::fetch(
    'SELECT id FROM accounts WHERE company_id = ? AND account_type = "equity" AND is_active = 1 LIMIT 1',
    [$cid]
);
if (!$branch || !$wallet || !$user || !$equity) {
    fwrite(STDERR, "Missing branch/wallet/user/equity\n");
    exit(1);
}

$_SESSION['user'] = ['id' => (int) $user['id'], 'company_id' => $cid];
$_SESSION['context'] = ['company_id' => $cid, 'branch_id' => (int) $branch['id']];
$_SESSION['permissions'] = ['*'];
$_SESSION['branch_ids'] = [(int) $branch['id']];

OtherReceiptService::ensureSchema();
$svc = new OtherReceiptService();

$fail = static function (string $msg): void {
    fwrite(STDERR, "FAIL: {$msg}\n");
    exit(1);
};

$assertThrows = static function (callable $fn, string $needle) use ($fail): void {
    try {
        $fn();
        $fail('Expected exception containing: ' . $needle);
    } catch (AppException $e) {
        if (!str_contains($e->getMessage(), $needle) && $needle !== '*') {
            $fail('Wrong message: ' . $e->getMessage());
        }
    }
};

// Loan + stale equity id from UI must still credit Loans Payable, not equity
$loanAcct = (new OtherReceiptService())->meta('loan_received');
$loanDefaultId = (int) ($loanAcct['default_credit_account_id'] ?? 0);
$draftLoan = $svc->create([
    'branch_id' => (int) $branch['id'],
    'receipt_type' => 'loan_received',
    'lender_party_type' => 'individual',
    'money_account_id' => (int) $wallet['id'],
    'credit_account_id' => (int) $equity['id'],
    'amount' => 5,
    'receipt_date' => date('Y-m-d'),
    'party_name' => 'Stale UI test lender',
]);
if ($loanDefaultId > 0 && (int) $draftLoan['credit_account_id'] === (int) $equity['id']) {
    $fail('Loan receipt must not credit equity when UI sends wrong account');
}
if ($loanDefaultId > 0 && (int) $draftLoan['credit_account_id'] !== $loanDefaultId) {
    $fail('Loan receipt must credit default loan payable account');
}
$svc->deleteDraft((int) $draftLoan['id']);

// Individual loan — must not credit AP or equity
$loanInd = $svc->create([
    'branch_id' => (int) $branch['id'],
    'receipt_type' => 'loan_received',
    'lender_party_type' => 'individual',
    'money_account_id' => (int) $wallet['id'],
    'amount' => 100,
    'receipt_date' => date('Y-m-d'),
    'party_name' => 'Test Individual Lender',
    'description' => 'Personal loan test',
]);
$loan2100 = DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND (account_subtype = "loan" OR code = "2100") AND is_active = 1 LIMIT 1', [$cid]);
if ($loan2100 && (int) $loanInd['credit_account_id'] !== (int) $loan2100['id']) {
    $fail('Individual loan must credit Loans Payable');
}
$postedLoan = $svc->post((int) $loanInd['id']);
$linesLoan = DB::fetchAll(
    'SELECT jl.debit, jl.credit, a.code, a.account_subtype FROM journal_lines jl JOIN accounts a ON a.id = jl.account_id WHERE journal_entry_id = ?',
    [(int) $postedLoan['journal_entry_id']]
);
$crLoan = 0.0;
foreach ($linesLoan as $ln) {
    if ((float) $ln['credit'] > 0 && ((string) ($ln['account_subtype'] ?? '') === 'loan' || (string) $ln['code'] === '2100')) {
        $crLoan += (float) $ln['credit'];
    }
}
if (abs($crLoan - 100) > 0.01) {
    $fail('Loan JE must credit loan liability 100');
}
$ap = (new AccountingService())->accountBySubtype($cid, 'ap');
foreach ($linesLoan as $ln) {
    if ((int) ($ln['account_id'] ?? 0) === (int) $ap['id'] && (float) $ln['credit'] > 0) {
        $fail('Loan must not credit AP');
    }
}

// Owner loan — prefer 2110 when present
$ownerMeta = $svc->meta('loan_received', null, 'owner');
$ownerDraft = $svc->create([
    'branch_id' => (int) $branch['id'],
    'receipt_type' => 'loan_received',
    'lender_party_type' => 'owner',
    'money_account_id' => (int) $wallet['id'],
    'amount' => 50,
    'receipt_date' => date('Y-m-d'),
    'party_name' => 'Shareholder One',
]);
$ownerCr = (int) $ownerDraft['credit_account_id'];
$acc2110 = DB::fetch('SELECT id FROM accounts WHERE company_id = ? AND code = "2110" AND is_active = 1 LIMIT 1', [$cid]);
if ($acc2110 && $ownerCr !== (int) $acc2110['id']) {
    $fail('Owner loan should credit Due to Owner (2110) when account exists');
}

// Loan repayment draft expense
$repay = $svc->createLoanRepayment((int) $loanInd['id'], [
    'branch_id' => (int) $branch['id'],
    'amount' => 40,
    'money_account_id' => (int) $wallet['id'],
    'expense_date' => date('Y-m-d'),
]);
if ((int) ($repay['expense']['account_id'] ?? 0) !== (int) $loanInd['credit_account_id']) {
    $fail('Repayment expense must debit same liability as loan');
}
if (($repay['expense']['reference_type'] ?? '') !== 'other_receipt' || (int) ($repay['expense']['reference_id'] ?? 0) !== (int) $loanInd['id']) {
    $fail('Repayment must link to loan receipt');
}

$svc->void((int) $loanInd['id']);
$svc->deleteDraft((int) $ownerDraft['id']);

// Owner capital + default credit
$draft = $svc->create([
    'branch_id' => (int) $branch['id'],
    'receipt_type' => 'owner_capital',
    'money_account_id' => (int) $wallet['id'],
    'amount' => 2.00,
    'receipt_date' => date('Y-m-d'),
    'description' => 'Test owner capital',
]);
$posted = $svc->post((int) $draft['id']);
$lines = DB::fetchAll('SELECT jl.*, a.code FROM journal_lines jl JOIN accounts a ON a.id = jl.account_id WHERE journal_entry_id = ?', [(int) $posted['journal_entry_id']]);
$debit = array_sum(array_column($lines, 'debit'));
$credit = array_sum(array_column($lines, 'credit'));
if (abs($debit - $credit) > 0.01 || abs($debit - 2.0) > 0.01) {
    $fail('Unbalanced or wrong owner capital JE');
}
$svc->void((int) $draft['id']);

// Other income smoke
$draft2 = $svc->create([
    'branch_id' => (int) $branch['id'],
    'receipt_type' => 'other_income',
    'money_account_id' => (int) $wallet['id'],
    'amount' => 1.00,
    'receipt_date' => date('Y-m-d'),
]);
$svc->post((int) $draft2['id']);
$svc->void((int) $draft2['id']);

// Supplier refund requires supplier
$assertThrows(function () use ($svc, $branch, $wallet) {
    $svc->create([
        'branch_id' => (int) $branch['id'],
        'receipt_type' => 'supplier_refund',
        'money_account_id' => (int) $wallet['id'],
        'amount' => 1,
        'receipt_date' => date('Y-m-d'),
    ]);
}, 'Supplier is required');

$supplier = DB::fetch('SELECT id FROM suppliers WHERE company_id = ? LIMIT 1', [$cid]);
if ($supplier) {
    $ap = (new AccountingService())->accountBySubtype($cid, 'ap');
    $draft3 = $svc->create([
        'branch_id' => (int) $branch['id'],
        'receipt_type' => 'supplier_refund',
        'money_account_id' => (int) $wallet['id'],
        'supplier_id' => (int) $supplier['id'],
        'amount' => 3.00,
        'receipt_date' => date('Y-m-d'),
        'description' => 'Supplier refund test',
    ]);
    if ((int) $draft3['credit_account_id'] !== (int) $ap['id']) {
        $fail('Supplier refund must credit AP');
    }
    $posted3 = $svc->post((int) $draft3['id']);
    $svc->void((int) $posted3['id']);
}

echo "OK all other receipt mapping tests passed\n";
