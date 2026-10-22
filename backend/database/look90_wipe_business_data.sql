-- ============================================================
-- Look90 — wipe all business data, keep the system usable
--
-- Empties every catalogue / stock / buying / selling / accounting
-- transaction row and rebrands the company to "Look 90".
--
-- KEPT on purpose (the app cannot run without them):
--   companies, branches, locations, users, roles, permissions,
--   role_permissions, user_roles, user_branches, user_locations,
--   user_permissions, password_resets, login_attempts,
--   settings, currencies, taxes, payment_methods, payment_terms,
--   document_sequences, accounts (chart of accounts), money_accounts,
--   units, unit_conversions, categories, brands, sizes, colors,
--   departments, positions, employees
--
-- KEPT: customer #1 (WALK — the POS default customer, see
--       settings.pos_default_customer). Every other customer is removed.
--
-- BACK UP FIRST:  mysqldump -u root look90 > look90_backup.sql
-- Run:            mysql -u root look90 < backend/database/look90_wipe_business_data.sql
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 1. Ledger / audit / cash
-- ------------------------------------------------------------
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE notifications;
TRUNCATE TABLE journal_lines;
TRUNCATE TABLE journal_entries;
TRUNCATE TABLE payments;
TRUNCATE TABLE payment_allocations;
TRUNCATE TABLE expenses;
TRUNCATE TABLE money_account_txns;
TRUNCATE TABLE money_account_transfers;
TRUNCATE TABLE cash_sessions;
TRUNCATE TABLE cash_session_counts;

-- ------------------------------------------------------------
-- 2. Inventory engine
-- ------------------------------------------------------------
TRUNCATE TABLE inventory_transactions;
TRUNCATE TABLE stock_balances;
TRUNCATE TABLE stock_reservations;
TRUNCATE TABLE stock_transfers;
TRUNCATE TABLE stock_transfer_items;
TRUNCATE TABLE stock_adjustments;
TRUNCATE TABLE stock_adjustment_items;
TRUNCATE TABLE stock_counts;
TRUNCATE TABLE stock_count_items;
TRUNCATE TABLE batches;
TRUNCATE TABLE serial_numbers;

-- ------------------------------------------------------------
-- 3. Purchasing
-- ------------------------------------------------------------
TRUNCATE TABLE purchase_requests;
TRUNCATE TABLE purchase_request_items;
TRUNCATE TABLE purchase_orders;
TRUNCATE TABLE purchase_order_items;
TRUNCATE TABLE goods_receipts;
TRUNCATE TABLE goods_receipt_items;
TRUNCATE TABLE purchase_invoices;
TRUNCATE TABLE purchase_invoice_items;
TRUNCATE TABLE purchase_returns;
TRUNCATE TABLE purchase_return_items;
TRUNCATE TABLE suppliers;

-- ------------------------------------------------------------
-- 4. Selling
-- ------------------------------------------------------------
TRUNCATE TABLE quotations;
TRUNCATE TABLE quotation_items;
TRUNCATE TABLE sales_orders;
TRUNCATE TABLE sales_order_items;
TRUNCATE TABLE deliveries;
TRUNCATE TABLE delivery_items;
TRUNCATE TABLE sales_invoices;
TRUNCATE TABLE sales_invoice_items;
TRUNCATE TABLE sales_returns;
TRUNCATE TABLE sales_return_items;
DELETE FROM customers WHERE id <> 1;

-- ------------------------------------------------------------
-- 5. Catalogue (variants before products)
-- ------------------------------------------------------------
TRUNCATE TABLE product_variants;
TRUNCATE TABLE product_units;
TRUNCATE TABLE product_suppliers;
TRUNCATE TABLE product_bundle_items;
TRUNCATE TABLE products;

-- Numbers restart from 1
UPDATE document_sequences SET next_number = 1
WHERE doc_type IN ('SKU', 'PO', 'GRN', 'PI', 'PRT', 'PR', 'SO', 'DN', 'SI', 'SRT', 'QT', 'ADJ', 'CNT', 'TRF');

-- ------------------------------------------------------------
-- 6. Rebrand to Look 90
-- ------------------------------------------------------------
UPDATE companies
SET name = 'Look 90',
    legal_name = 'Look 90 Clothing Store',
    email = 'info@look90.local'
WHERE id = (SELECT MIN(id) FROM (SELECT id FROM companies) x);

UPDATE settings SET setting_value = 'Look 90' WHERE setting_key IN ('system_name', 'system_short_name');
UPDATE settings SET setting_value = 'Look 90 Clothing Store' WHERE setting_key = 'smtp_from_name';
UPDATE settings SET setting_value = 'Sign in to Look 90' WHERE setting_key = 'login_subtitle';
UPDATE settings SET setting_value = 'Thank you for shopping with Look 90.' WHERE setting_key = 'invoice_footer';

SET FOREIGN_KEY_CHECKS = 1;
