<?php

class DocumentNumber
{
    /**
     * Allocate the next document number for a company.
     * Syncs past any numbers that already exist in the live table so imports
     * / manual rows cannot cause Duplicate entry on unique (company_id, no).
     */
    public static function next(int $companyId, string $type, string $prefix): string
    {
        $row = DB::fetch(
            'SELECT id, next_number, padding, prefix FROM document_sequences WHERE company_id = ? AND doc_type = ? FOR UPDATE',
            [$companyId, $type]
        );

        $padding = 5;
        $usePrefix = $prefix;
        if ($row) {
            $padding = max(1, (int) ($row['padding'] ?? 5));
            $usePrefix = $row['prefix'] ?: $prefix;
            $n = (int) $row['next_number'];
        } else {
            $n = 1;
        }

        $maxExisting = self::maxExistingNumber($companyId, $type, $usePrefix);
        if ($maxExisting >= $n) {
            $n = $maxExisting + 1;
        }

        if ($row) {
            DB::update('document_sequences', ['next_number' => $n + 1], 'id = ?', [(int) $row['id']]);
        } else {
            DB::insert('document_sequences', [
                'company_id' => $companyId,
                'doc_type' => $type,
                'prefix' => $usePrefix,
                'next_number' => $n + 1,
                'padding' => $padding,
            ]);
        }

        // Final safety: skip collisions (EMP-001 vs EMP-00001 style gaps)
        $guard = 0;
        while ($guard < 50) {
            $candidate = $usePrefix . str_pad((string) $n, $padding, '0', STR_PAD_LEFT);
            if (!self::numberExists($companyId, $type, $candidate)) {
                break;
            }
            $n++;
            $guard++;
        }
        if ($guard > 0) {
            $seqId = $row ? (int) $row['id'] : null;
            if ($seqId) {
                DB::update('document_sequences', ['next_number' => $n + 1], 'id = ?', [$seqId]);
            } else {
                DB::update(
                    'document_sequences',
                    ['next_number' => $n + 1],
                    'company_id = ? AND doc_type = ?',
                    [$companyId, $type]
                );
            }
        }

        return $usePrefix . str_pad((string) $n, $padding, '0', STR_PAD_LEFT);
    }

    /** @return array{0:string,1:string}|null [table, column] */
    private static function source(string $type): ?array
    {
        return match (strtoupper($type)) {
            'EMP' => ['employees', 'employee_no'],
            'CUST', 'C' => ['customers', 'code'],
            'SUP', 'S' => ['suppliers', 'code'],
            'SKU' => ['products', 'sku'],
            'PO' => ['purchase_orders', 'po_no'],
            'GRN' => ['goods_receipts', 'grn_no'],
            'PI' => ['purchase_invoices', 'invoice_no'],
            'PRT' => ['purchase_returns', 'return_no'],
            'SO' => ['sales_orders', 'so_no'],
            'SI', 'INV' => ['sales_invoices', 'invoice_no'],
            'SRT' => ['sales_returns', 'return_no'],
            'DN' => ['deliveries', 'delivery_no'],
            'Q', 'QT', 'QUO' => ['quotations', 'quotation_no'],
            'PR' => ['purchase_requests', 'request_no'],
            'PAY' => ['payments', 'payment_no'],
            'JE' => ['journal_entries', 'entry_no'],
            'EXP' => ['expenses', 'expense_no'],
            'ORC' => ['other_receipts', 'receipt_no'],
            'TR' => ['stock_transfers', 'transfer_no'],
            'ADJ' => ['stock_adjustments', 'adjustment_no'],
            'CNT' => ['stock_counts', 'count_no'],
            'MAC' => ['money_accounts', 'code'],
            'CS' => ['cash_sessions', 'session_no'],
            'MRN' => ['patients', 'mrn'],
            'DOC' => ['doctors', 'doctor_no'],
            'APPT' => ['appointments', 'appointment_no'],
            'VIS' => ['visits', 'visit_no'],
            'RX' => ['prescriptions', 'prescription_no'],
            'DISP' => ['pharmacy_dispensings', 'dispensing_no'],
            'LAB' => ['lab_orders', 'order_no'],
            default => null,
        };
    }

    private static function maxExistingNumber(int $companyId, string $type, string $prefix): int
    {
        $src = self::source($type);
        if (!$src) {
            return 0;
        }
        [$table, $col] = $src;
        $start = strlen($prefix) + 1;
        try {
            $row = DB::fetch(
                "SELECT MAX(CAST(SUBSTRING(`{$col}`, {$start}) AS UNSIGNED)) AS mx
                 FROM `{$table}`
                 WHERE company_id = ?
                   AND `{$col}` LIKE ?",
                [$companyId, $prefix . '%']
            );
            return (int) ($row['mx'] ?? 0);
        } catch (Throwable $e) {
            return 0;
        }
    }

    private static function numberExists(int $companyId, string $type, string $fullNo): bool
    {
        $src = self::source($type);
        if (!$src) {
            return false;
        }
        [$table, $col] = $src;
        try {
            $row = DB::fetch(
                "SELECT id FROM `{$table}` WHERE company_id = ? AND `{$col}` = ? LIMIT 1",
                [$companyId, $fullNo]
            );
            return (bool) $row;
        } catch (Throwable $e) {
            return false;
        }
    }
}
