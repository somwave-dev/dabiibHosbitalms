<?php

class SearchController
{
    public function index(Request $req): void
    {
        $q = trim((string) $req->input('q', ''));
        if (strlen($q) < 2) {
            Response::success([]);
        }
        $cid = Context::companyId();
        $like = '%' . $q . '%';
        $si = Context::scope('branch_id', 'location_id');
        $siAnd = $si['sql'] === '1=1' ? '' : ' AND ' . $si['sql'];
        $po = Context::scope('branch_id', 'location_id');
        $poAnd = $po['sql'] === '1=1' ? '' : ' AND ' . $po['sql'];
        $out = [
            'products' => DB::fetchAll('SELECT id, sku, name FROM products WHERE company_id = ? AND status = "active" AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ?) LIMIT 8', [$cid, $like, $like, $like]),
            'customers' => DB::fetchAll('SELECT id, code, name FROM customers WHERE company_id = ? AND (name LIKE ? OR code LIKE ? OR phone LIKE ?) LIMIT 8', [$cid, $like, $like, $like]),
            'suppliers' => DB::fetchAll('SELECT id, code, name FROM suppliers WHERE company_id = ? AND (name LIKE ? OR code LIKE ?) LIMIT 8', [$cid, $like, $like]),
            'invoices' => DB::fetchAll('SELECT id, invoice_no, total_amount, status FROM sales_invoices WHERE company_id = ? AND invoice_no LIKE ?' . $siAnd . ' LIMIT 8', array_merge([$cid, $like], $si['params'])),
            'purchase_orders' => DB::fetchAll('SELECT id, po_no, total_amount, status FROM purchase_orders WHERE company_id = ? AND po_no LIKE ?' . $poAnd . ' LIMIT 8', array_merge([$cid, $like], $po['params'])),
        ];
        Response::success($out);
    }
}
