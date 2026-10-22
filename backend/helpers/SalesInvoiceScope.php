<?php

/**
 * Which sales invoices count toward revenue, COGS, and profitability.
 *
 * Valid (posted business transactions):
 *   posted  — on account / unpaid (open receivable)
 *   partial — part paid, part receivable
 *   paid    — fully paid
 *
 * Excluded: draft, void, cancelled, or any other status.
 */
class SalesInvoiceScope
{
    public const VALID_FOR_METRICS = ['posted', 'paid', 'partial'];

    public static function isValidForMetrics(?string $status): bool
    {
        return in_array((string) $status, self::VALID_FOR_METRICS, true);
    }

    public static function statusInSql(string $alias = 'si'): string
    {
        return $alias . '.status IN ("posted","paid","partial")';
    }

    public static function andStatusInSql(string $alias = 'si'): string
    {
        return ' AND ' . self::statusInSql($alias);
    }

    /** Same filter when the query has no table alias (e.g. FROM sales_invoices only). */
    public static function bareStatusInSql(string $column = 'status'): string
    {
        return $column . ' IN ("posted","paid","partial")';
    }
}
