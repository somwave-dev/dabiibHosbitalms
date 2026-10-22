<?php
declare(strict_types=1);

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
DB::boot(require $backend . '/config/database.php');
SalesService::touchReturnSchema();

foreach (['INV-00021', 'INV-00022', 'INV-00024', 'SRT-00001', 'SRT-00003', 'SRT-00004'] as $ref) {
    $si = DB::fetch(
        'SELECT si.id, si.company_id, si.invoice_no, si.total_amount, si.cogs_amount FROM sales_invoices si WHERE si.invoice_no = ?',
        [$ref]
    );
    $sr = DB::fetch(
        'SELECT sr.id, sr.company_id, sr.return_no, sr.total_amount, sr.cogs_reversal_amount, je.entry_no, je.total_debit
         FROM sales_returns sr
         LEFT JOIN journal_entries je ON je.id = sr.journal_entry_id
         WHERE sr.return_no = ?',
        [$ref]
    );
    if (!$si && !$sr) {
        echo $ref . ": not found\n";
        continue;
    }
    if ($si) {
        $cid = (int) $si['company_id'];
        $m = ReportAccounting::invoicePostedNetMetrics($cid, (int) $si['id']);
        echo $ref . ' inv gross=' . $si['total_amount'] . ' cogs=' . $si['cogs_amount']
            . ' -> net_sales=' . $m['net_sales'] . ' net_cogs=' . $m['net_cogs']
            . ' gp=' . $m['gross_profit'] . ' returned=' . $m['returned_amount'] . "\n";
    } else {
        echo $ref . ' ret doc=' . $sr['total_amount'] . ' cogs_rev=' . $sr['cogs_reversal_amount']
            . ' JE ' . ($sr['entry_no'] ?? '') . ' total_debit=' . $sr['total_debit'] . "\n";
    }
}
