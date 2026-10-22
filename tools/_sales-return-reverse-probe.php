<?php
declare(strict_types=1);
/**
 * Reproduce the sales-return lifecycle (post → reverse to draft) on the local DB.
 * CLI: php tools/_sales-return-reverse-probe.php
 *
 * Buffered so the real list endpoint (which sends headers and exits) can be
 * exercised from the CLI without "headers already sent" noise.
 */
ob_start();
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
DB::boot(require $backend . '/config/database.php');

$cid = 1;
$_SESSION = [
    'context' => ['company_id' => $cid, 'branch_id' => 1, 'location_id' => 1],
    'user' => ['id' => 1, 'company_id' => $cid],
    'permissions' => ['*'],
    'branch_ids' => [1],
    'location_ids' => [1],
];
SalesService::touchReturnSchema();
// These guards run DDL, and MySQL/MariaDB implicitly commit on DDL. Warm them
// up before the fixture transaction so DB::rollBack() really undoes the run.
OtherReceiptService::ensureSchema();
$hasJe = DB::fetch("SHOW COLUMNS FROM sales_returns LIKE 'journal_entry_id'");
if (!$hasJe) {
    DB::execute('ALTER TABLE sales_returns ADD COLUMN journal_entry_id BIGINT UNSIGNED NULL');
    echo "added sales_returns.journal_entry_id\n";
}

function snap(string $label, int $invoiceId, int $returnId = 0): void
{
    $inv = DB::fetch('SELECT id, invoice_no, total_amount, paid_amount, status, journal_entry_id FROM sales_invoices WHERE id = ?', [$invoiceId]);
    echo "\n== {$label} ==\n";
    echo 'invoice: ' . json_encode($inv) . "\n";
    if ($returnId > 0) {
        $ret = DB::fetch('SELECT id, return_no, total_amount, cash_refund_amount, paid_reduction_amount, cogs_reversal_amount, refund_method, money_account_id, status, journal_entry_id FROM sales_returns WHERE id = ?', [$returnId]);
        echo 'return : ' . json_encode($ret) . "\n";
        $items = DB::fetchAll('SELECT product_id, unit_id, quantity, unit_price, line_total FROM sales_return_items WHERE sales_return_id = ?', [$returnId]);
        echo 'return items: ' . json_encode($items) . "\n";
    }
    $svc = new SalesService();
    $doc = $svc->getInvoice($invoiceId);
    echo 'returnable: ' . json_encode(array_map(static function ($i) {
        return [$i['product_id'], $i['quantity'], $i['returned_qty'] ?? null, $i['returnable_qty'] ?? null];
    }, $doc['items']));
    echo "\nstatus/paid: " . $doc['status'] . ' / paid_net=' . $doc['paid_amount'] . ' paid_gross=' . ($doc['paid_gross'] ?? '-')
        . ' refunded=' . ($doc['refunded_total'] ?? '-') . ' net=' . ($doc['net_total'] ?? '')
        . ' returned=' . ($doc['returned_total'] ?? '') . ' due=' . ($doc['balance_due'] ?? '-') . "\n";
    // What the invoice list row shows (same join/fields as SalesController::list).
    $listRow = DB::fetch(
        'SELECT t.paid_amount, t.total_amount,
                COALESCE(sret.returned_total, 0) AS returned_total,
                COALESCE(sret.refunded_total, 0) AS refunded_total
         FROM sales_invoices t
         LEFT JOIN (
            SELECT sales_invoice_id,
                   COALESCE(SUM(total_amount), 0) AS returned_total,
                   COALESCE(SUM(cash_refund_amount), 0) AS refunded_total
            FROM sales_returns WHERE status = "posted"
            GROUP BY sales_invoice_id
         ) sret ON sret.sales_invoice_id = t.id
         WHERE t.id = ?',
        [$invoiceId]
    ) ?: [];
    $listPaidGross = (float) ($listRow['paid_amount'] ?? 0) + (float) ($listRow['refunded_total'] ?? 0);
    $listDue = max(0, (float) ($listRow['total_amount'] ?? 0) - (float) ($listRow['paid_amount'] ?? 0) - (float) ($listRow['returned_total'] ?? 0));
    echo 'list row  : amount_paid=' . Money::round($listPaidGross) . ' due=' . Money::round($listDue)
        . ' returned=' . Money::round((float) ($listRow['returned_total'] ?? 0)) . "\n";
    $money = DB::fetchAll(
        'SELECT id, money_account_id, txn_type, amount, reference_type, reference_id FROM money_account_txns
         WHERE reference_id IN (?,?) AND reference_type LIKE "sales_%" ORDER BY id',
        [$invoiceId, $returnId]
    );
    echo 'money txns: ' . json_encode($money) . "\n";
    $custId = (int) (DB::fetch('SELECT customer_id FROM sales_invoices WHERE id = ?', [$invoiceId])['customer_id'] ?? 0);
    echo 'customer balance: ' . json_encode(DB::fetch('SELECT current_balance FROM customers WHERE id = ?', [$custId])) . "\n";
    echo 'wallet 5 net: ' . json_encode(DB::fetch('SELECT COALESCE(SUM(CASE WHEN txn_type IN ("in","transfer_in") THEN amount ELSE -amount END),0) net FROM money_account_txns WHERE money_account_id = 5')) . "\n";
    $mas = new MoneyAccountService();
    echo 'wallet 5 balance(): ' . $mas->balance(5) . "\n";
}

$failures = 0;
function check(string $label, bool $ok, string $detail = ''): void
{
    global $failures;
    if (!$ok) {
        $failures++;
    }
    echo ($ok ? 'PASS ' : 'FAIL ') . $label . ($detail !== '' ? ' â€” ' . $detail : '') . "\n";
}

/** Round to the DB's 4dp money scale, as a float so strict compares work. */
function mqNum($value): float
{
    return round((float) $value, 4);
}

function invoiceRow(int $id): array
{
    return DB::fetch('SELECT * FROM sales_invoices WHERE id = ?', [$id]) ?: [];
}

function returnRow(int $id): array
{
    return DB::fetch('SELECT * FROM sales_returns WHERE id = ?', [$id]) ?: [];
}

function cashOutNet(int $returnId): float
{
    $row = DB::fetch(
        'SELECT COALESCE(SUM(CASE WHEN txn_type = "out" THEN amount ELSE -amount END), 0) s
         FROM money_account_txns
         WHERE reference_id = ? AND reference_type IN ("sales_return","sales_return_void")',
        [$returnId]
    );
    return mqNum($row['s'] ?? 0);
}

function walletNet(int $accountId): float
{
    $row = DB::fetch(
        'SELECT COALESCE(SUM(CASE WHEN txn_type IN ("in","transfer_in") THEN amount ELSE -amount END),0) net
         FROM money_account_txns WHERE money_account_id = ?',
        [$accountId]
    );
    return mqNum((float) ($row['net'] ?? 0));
}


$svc = new SalesService();
$productId = 1;
$unitId = (int) (DB::fetch('SELECT unit_id FROM products WHERE id = ?', [$productId])['unit_id'] ?? 0);
$stockBefore = (float) (DB::fetch('SELECT quantity FROM stock_balances WHERE product_id = ? AND location_id = 1 AND batch_id IS NULL', [$productId])['quantity'] ?? 0);

DB::begin();
try {
    // Own throwaway customer: the probe must never touch a real customer's balance.
    DB::execute(
        'INSERT INTO customers (company_id, code, name, status) VALUES (?, ?, ?, "active")',
        [$cid, 'PROBE-' . date('His'), 'Reverse probe customer']
    );
    $customerId = (int) DB::pdo()->lastInsertId();
    $walletStart = walletNet(5);

    $inv = $svc->createInvoice([
        'customer_id' => $customerId,
        'branch_id' => 1,
        'location_id' => 1,
        'date' => date('Y-m-d'),
        'items' => [[
            'product_id' => $productId,
            'unit_id' => $unitId,
            'quantity' => 5,
            'unit_price' => 1.25,
            'tax_rate' => 0,
            'discount_amount' => 0,
        ]],
    ]);
    $invId = (int) $inv['id'];
    $svc->postInvoice($invId, true, false, 5);
    snap('after invoice cash post', $invId);
    $total = (float) invoiceRow($invId)['total_amount'];
    $custStart = (float) (DB::fetch('SELECT current_balance FROM customers WHERE id = ?', [$customerId])['current_balance'] ?? 0);
    $walletAfterInvoice = walletNet(5);
    check('invoice posted as paid', (float) invoiceRow($invId)['paid_amount'] === $total);
    check('wallet took the sale cash', $walletAfterInvoice === mqNum($walletStart + $total));
    if ($total <= 0) {
        throw new RuntimeException('probe invoice posted with a zero total');
    }

    $ret = $svc->createReturn([
        'customer_id' => $customerId,
        'branch_id' => 1,
        'location_id' => 1,
        'sales_invoice_id' => $invId,
        'date' => date('Y-m-d'),
        'items' => [[
            'product_id' => $productId,
            'unit_id' => $unitId,
            'quantity' => 5,
            'unit_price' => 1.25,
        ]],
    ]);
    $retId = (int) $ret['id'];
    snap('after return draft', $invId, $retId);
    check('draft return leaves invoice paid intact', (float) invoiceRow($invId)['paid_amount'] === $total);

    $preview = $svc->previewReturnPost($retId);
    check(
        'draft return refundable in cash',
        mqNum((float) $preview['settlement']['refundable_cash']) === $total,
        json_encode($preview['settlement'])
    );

    $svc->postReturn($retId, ['refund_method' => 'wallet', 'money_account_id' => 5]);
    snap('after return post', $invId, $retId);
    $row = returnRow($retId);
    check('paid return refunds cash from wallet', mqNum((float) $row['cash_refund_amount']) === $total);
    check('paid return records the paid reduction', mqNum((float) $row['paid_reduction_amount']) === $total);
    check('wallet paid the refund once', walletNet(5) === mqNum($walletAfterInvoice - $total));
    $doc = $svc->getInvoice($invId);
    check('nothing left to return', mqNum((float) $doc['items'][0]['returnable_qty']) === 0.0);
    check(
        'invoice still shows the cash received',
        mqNum((float) $doc['paid_gross']) === $total,
        json_encode(['paid_net' => $doc['paid_amount'], 'refunded' => $doc['refunded_total']])
    );
    check('invoice balance due is zero', mqNum((float) $doc['balance_due']) === 0.0);
    check(
        'customer keeps a zero balance',
        (float) (DB::fetch('SELECT current_balance FROM customers WHERE id = ?', [$customerId])['current_balance'] ?? 0) === $custStart
    );

    $svc->reverseReturnToDraft($retId);
    snap('after return reverse to draft', $invId, $retId);
    $doc = $svc->getInvoice($invId);
    check('reverse restores paid_amount', mqNum((float) $doc['paid_amount']) === $total);
    check('reverse frees the returned qty', mqNum((float) $doc['items'][0]['returnable_qty']) === 5.0);
    check('reverse puts the refund cash back', walletNet(5) === $walletAfterInvoice);
    check('reverse clears the stored reduction', mqNum((float) returnRow($retId)['paid_reduction_amount']) === 0.0);
    $preview = $svc->previewReturnPost($retId);
    check(
        'reversed draft is refundable again',
        mqNum((float) $preview['settlement']['refundable_cash']) === $total,
        json_encode($preview['settlement'])
    );

    $stockAfter = (float) (DB::fetch('SELECT quantity FROM stock_balances WHERE product_id = ? AND location_id = 1 AND batch_id IS NULL', [$productId])['quantity'] ?? 0);
    echo "\nstock before={$stockBefore} after={$stockAfter}\n";
    check('reverse takes the restocked units back out', $stockAfter === mqNum($stockBefore - 5));

    // Re-post the reversed draft: the customer must get the same refund again.
    $svc->postReturn($retId, ['refund_method' => 'wallet', 'money_account_id' => 5]);
    snap('after RE-post (wallet)', $invId, $retId);
    check('re-post refunds exactly once', walletNet(5) === mqNum($walletAfterInvoice - $total));
    check('re-post leaves nothing to return', mqNum((float) $svc->getInvoice($invId)['items'][0]['returnable_qty']) === 0.0);

    // Reverse again and re-post as a pure AR credit: no cash may leave the wallet.
    $svc->reverseReturnToDraft($retId);
    $svc->postReturn($retId, ['refund_method' => 'credit']);
    snap('after re-post (credit)', $invId, $retId);
    $row = returnRow($retId);
    check('credit return pays no cash', mqNum((float) $row['cash_refund_amount']) === 0.0);
    check('credit return keeps wallet untouched', walletNet(5) === $walletAfterInvoice);
    check('credit return keeps no net cash-out', cashOutNet($retId) === 0.0, (string) cashOutNet($retId));
    $doc = $svc->getInvoice($invId);
    check('credit return keeps the invoice paid', mqNum((float) $doc['paid_amount']) === $total, 'paid=' . $doc['paid_amount']);
    check('credit return shows the cash received', mqNum((float) $doc['paid_gross']) === $total);
    check('credit return zeroes the balance due', mqNum((float) $doc['balance_due']) === 0.0);
    check(
        'credit return credits the customer',
        (float) (DB::fetch('SELECT current_balance FROM customers WHERE id = ?', [$customerId])['current_balance'] ?? 0) === mqNum($custStart - $total)
    );
    check('credit return consumed the qty', mqNum((float) $doc['items'][0]['returnable_qty']) === 0.0);

    // Legacy rows (posted before this fix) may carry a "credit" method while
    // their paid_amount was zeroed by the old cash-refund fallback.
    $svc->reverseReturnToDraft($retId);
    $svc->postReturn($retId, ['refund_method' => 'wallet', 'money_account_id' => 5]);
    DB::update('sales_invoices', ['paid_amount' => 0, 'status' => 'posted'], 'id = ?', [$invId]);
    DB::update('sales_returns', [
        'refund_method' => 'credit',
        'cash_refund_amount' => 0,
        'paid_reduction_amount' => 0,
    ], 'id = ?', [$retId]);
    $svc->reverseReturnToDraft($retId);
    $doc = $svc->getInvoice($invId);
    check(
        'legacy zeroed invoice is repaired on reverse',
        mqNum((float) $doc['paid_amount']) === $total,
        'paid=' . $doc['paid_amount']
    );
    check('legacy reverse frees the returned qty', mqNum((float) $doc['items'][0]['returnable_qty']) === 5.0);

    // Post it once more so the list endpoint is exercised with a live return.
    $svc->postReturn($retId, ['refund_method' => 'wallet', 'money_account_id' => 5]);

    // ---- The real invoice list endpoint (SalesController::list) ----
    // It streams JSON and exits, so the assertions run from a shutdown handler
    // (which also rolls the fixture back and sets the process exit code).
    $_SERVER['REQUEST_METHOD'] = 'GET';
    $_SERVER['REQUEST_URI'] = '/api/v1/sales/invoices';
    $_GET = ['customer_id' => (string) $customerId, 'per_page' => '10', 'page' => '1'];
    $listArmed = true;
    register_shutdown_function(static function () use (&$failures, &$listArmed, $invId, $total): void {
        if (!$listArmed) {
            return;
        }
        // The controller's JSON is the last thing written to the buffer.
        $raw = (string) ob_get_contents();
        $start = strrpos($raw, '{"success":true');
        $payload = $start === false ? null : json_decode(substr($raw, $start), true);
        $rows = is_array($payload) ? ($payload['data']['rows'] ?? []) : [];
        $row = [];
        foreach (is_array($rows) ? $rows : [] as $candidate) {
            if ((int) ($candidate['id'] ?? 0) === $invId) {
                $row = $candidate;
            }
        }
        echo "\n== invoice list API row ==\n" . json_encode($row) . "\n";
        check('list API returns the invoice', !empty($row));
        check(
            'list API pagination total stays a row count',
            is_int($payload['data']['total'] ?? null) && ($payload['data']['total'] ?? 0) >= count(is_array($rows) ? $rows : []),
            json_encode($payload['data']['total'] ?? null)
        );
        check(
            'list API shows the cash received (paid_gross)',
            mqNum((float) ($row['paid_gross'] ?? -1)) === $total,
            (string) ($row['paid_gross'] ?? '-')
        );
        check(
            'list API keeps paid_amount net of the refund',
            mqNum((float) ($row['paid_amount'] ?? -1)) === 0.0,
            (string) ($row['paid_amount'] ?? '-')
        );
        check('list API shows the returned total', mqNum((float) ($row['returned_total'] ?? -1)) === $total);
        check('list API shows the refunded total', mqNum((float) ($row['refunded_total'] ?? -1)) === $total);
        check('list API keeps no balance due', mqNum((float) ($row['balance_due'] ?? -1)) === 0.0);
        check('list API keeps the post-return status', (string) ($row['status'] ?? '') === 'posted', (string) ($row['status'] ?? '-'));
        $summary = is_array($payload) ? ($payload['data']['list_summary'] ?? []) : [];
        check(
            'list summary gross includes the refunded cash',
            mqNum((float) ($summary['paid_gross'] ?? -1)) >= $total,
            (string) ($summary['paid_gross'] ?? '-')
        );
        DB::rollBack();
        echo "\n(rolled back)\n" . ($failures === 0 ? "ALL CHECKS PASSED\n" : "{$failures} CHECK(S) FAILED\n");
        exit($failures === 0 ? 0 : 1);
    });
    ob_start();
    (new SalesController())->list(new Request(), ['kind' => 'invoices']);
    // Not reached: the controller streams the response and exits.
} catch (Throwable $e) {
    echo "\nERROR: " . $e->getMessage() . "\n" . $e->getTraceAsString() . "\n";
    $failures++;
} finally {
    DB::rollBack();
    echo "\n(rolled back)\n" . ($failures === 0 ? "ALL CHECKS PASSED\n" : "{$failures} CHECK(S) FAILED\n");
}

exit($failures === 0 ? 0 : 1);
