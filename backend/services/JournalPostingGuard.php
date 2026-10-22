<?php

/**
 * One operational source document → at most one posted GL journal.
 * Enforced in application code (SELECT … FOR UPDATE) and optionally via
 * uq_je_source_posted on journal_entries.
 */
class JournalPostingGuard
{
    /** reference_type values that may never have two posted journals for the same reference_id. */
    public const IDEMPOTENT_SOURCE_TYPES = [
        'payment',
        'sales_invoice',
        'purchase_invoice',
        'expense',
        'stock_adjustment',
        'sales_return',
        'purchase_return',
        'money_opening',
        'money_transfer',
        'import',
        'product',
    ];

    /** Map reference_type → document table with journal_entry_id column (canonical link). */
    private const DOC_TABLE = [
        'payment' => 'payments',
        'sales_invoice' => 'sales_invoices',
        'purchase_invoice' => 'purchase_invoices',
        'expense' => 'expenses',
        'stock_adjustment' => 'stock_adjustments',
        'sales_return' => 'sales_returns',
        'purchase_return' => 'purchase_returns',
        // money_opening: journal link lives on money_account_txns, not money_accounts.
        'money_transfer' => 'money_account_transfers',
    ];

    public static function isIdempotentSource(?string $referenceType): bool
    {
        return $referenceType !== null
            && $referenceType !== ''
            && in_array($referenceType, self::IDEMPOTENT_SOURCE_TYPES, true);
    }

    public static function ensureSchema(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        $col = DB::fetch("SHOW COLUMNS FROM journal_entries LIKE 'source_posted_uid'");
        if (!$col) {
            try {
                DB::execute(
                    'ALTER TABLE journal_entries
                     ADD COLUMN source_posted_uid VARCHAR(120) GENERATED ALWAYS AS (
                       CASE
                         WHEN status = "posted"
                          AND reference_type IS NOT NULL AND reference_type <> ""
                          AND reference_id IS NOT NULL AND reference_id > 0
                         THEN CONCAT(company_id, ":", reference_type, ":", reference_id)
                         ELSE NULL
                       END
                     ) STORED'
                );
            } catch (Throwable $e) {
                if (!str_contains($e->getMessage(), 'Duplicate column')) {
                    throw $e;
                }
            }
        }
        $idx = DB::fetch(
            "SHOW INDEX FROM journal_entries WHERE Key_name = 'uq_je_source_posted'"
        );
        if (!$idx) {
            try {
                DB::execute(
                    'ALTER TABLE journal_entries ADD UNIQUE KEY uq_je_source_posted (source_posted_uid)'
                );
            } catch (Throwable $e) {
                // Existing duplicate posted rows block the index until repair runs.
                if (!str_contains($e->getMessage(), 'Duplicate entry')) {
                    throw $e;
                }
            }
        }
    }

    /**
     * @return array{id:int,entry_no?:string}|null
     */
    public static function findPostedSourceJournal(int $companyId, string $referenceType, int $referenceId, bool $forUpdate = false): ?array
    {
        if ($companyId <= 0 || $referenceId <= 0 || !self::isIdempotentSource($referenceType)) {
            return null;
        }
        $canonical = self::canonicalPostedJournalId($companyId, $referenceType, $referenceId);
        if ($canonical !== null && !$forUpdate) {
            return DB::fetch(
                'SELECT id, entry_no, status, reversed_by_id FROM journal_entries WHERE id = ?',
                [$canonical]
            );
        }
        $lock = $forUpdate ? ' FOR UPDATE' : '';
        $row = DB::fetch(
            'SELECT id, entry_no, status, reversed_by_id
             FROM journal_entries
             WHERE company_id = ? AND reference_type = ? AND reference_id = ? AND status = "posted"
             ORDER BY id ASC LIMIT 1' . $lock,
            [$companyId, $referenceType, $referenceId]
        );
        if ($row && $canonical !== null && (int) $row['id'] !== $canonical && $forUpdate) {
            return DB::fetch(
                'SELECT id, entry_no, status, reversed_by_id FROM journal_entries WHERE id = ? FOR UPDATE',
                [$canonical]
            );
        }
        return $row;
    }

    /**
     * Prefer the journal linked on the source document, else the oldest posted row.
     */
    public static function canonicalPostedJournalId(int $companyId, string $referenceType, int $referenceId): ?int
    {
        $table = self::DOC_TABLE[$referenceType] ?? null;
        if ($table) {
            $jeCol = DB::fetch("SHOW COLUMNS FROM `" . $table . "` LIKE 'journal_entry_id'");
            if (!$jeCol) {
                $table = null;
            }
        }
        if ($table) {
            $doc = DB::fetch(
                'SELECT journal_entry_id FROM `' . $table . '` WHERE id = ? AND company_id = ?',
                [$referenceId, $companyId]
            );
            $linked = (int) ($doc['journal_entry_id'] ?? 0);
            if ($linked > 0) {
                $je = DB::fetch(
                    'SELECT id FROM journal_entries WHERE id = ? AND company_id = ? AND status = "posted"',
                    [$linked, $companyId]
                );
                if ($je) {
                    return (int) $je['id'];
                }
            }
        }
        $row = DB::fetch(
            'SELECT MIN(id) AS id FROM journal_entries
             WHERE company_id = ? AND reference_type = ? AND reference_id = ? AND status = "posted"',
            [$companyId, $referenceType, $referenceId]
        );
        $id = (int) ($row['id'] ?? 0);
        return $id > 0 ? $id : null;
    }

    /**
     * Posted journals that share the same source (duplicate postings).
     *
     * @return list<array<string,mixed>>
     */
    public static function findDuplicatePostedGroups(?int $companyId = null): array
    {
        $params = [];
        $and = '';
        if ($companyId !== null && $companyId > 0) {
            $and = ' AND company_id = ?';
            $params[] = $companyId;
        }
        $types = self::IDEMPOTENT_SOURCE_TYPES;
        $in = implode(',', array_fill(0, count($types), '?'));
        $params = array_merge($params, $types);
        return DB::fetchAll(
            'SELECT company_id, reference_type, reference_id,
                    COUNT(*) AS posted_count,
                    GROUP_CONCAT(id ORDER BY id) AS journal_ids,
                    MIN(reference_no) AS reference_no
             FROM journal_entries
             WHERE status = "posted" AND reference_id IS NOT NULL AND reference_id > 0
               AND reference_type IN (' . $in . ')' . $and . '
             GROUP BY company_id, reference_type, reference_id
             HAVING COUNT(*) > 1
             ORDER BY posted_count DESC, reference_type, reference_id',
            $params
        );
    }

    public static function translateDuplicateIndex(Throwable $e): ?AppException
    {
        $msg = $e->getMessage();
        if (stripos($msg, 'uq_je_source_posted') !== false || stripos($msg, 'source_posted_uid') !== false) {
            return new AppException(
                'This transaction is already posted to the general ledger. Refresh the document and try again.',
                409
            );
        }
        return null;
    }
}
