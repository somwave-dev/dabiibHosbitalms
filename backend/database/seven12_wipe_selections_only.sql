-- ============================================================
-- seven12 — wipe ALL business data + products + accounts
--
-- KEEPS (selections / system shell):
--   companies, branches, locations, settings, currencies,
--   categories, brands, sizes, colors, units, unit_conversions,
--   taxes, payment_methods, payment_terms, document_sequences,
--   permissions, roles, role_permissions,
--   lab_test_categories, lab_tests, specializations (if present)
--
-- REMOVES:
--   All transactions, stock, clinic ops, customers, suppliers,
--   employees, products, variants, images, chart of accounts,
--   money accounts, journals, payments, etc.
--
-- After this SQL, run:
--   php tools/wipe-seven12-selections-only.php --apply
-- to keep ONE admin user (password 123456) and dedupe lookups.
--
-- BACK UP FIRST:
--   mysqldump -u root seven12 > seven12_backup.sql
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

-- Clinic / pharmacy (children first)
TRUNCATE TABLE pharmacy_dispensing_items;
TRUNCATE TABLE pharmacy_dispensings;
TRUNCATE TABLE prescription_items;
TRUNCATE TABLE prescriptions;
TRUNCATE TABLE lab_order_items;
TRUNCATE TABLE lab_orders;
TRUNCATE TABLE diagnoses;
TRUNCATE TABLE visit_vitals;
TRUNCATE TABLE visits;
TRUNCATE TABLE appointments;
TRUNCATE TABLE doctors;
TRUNCATE TABLE patient_medical_history;
TRUNCATE TABLE patient_allergies;
TRUNCATE TABLE patients;

-- Ledger / cash / audit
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

-- Inventory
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

-- Purchasing / selling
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

DELETE FROM customers;
DELETE FROM suppliers;
DELETE FROM employees;

-- Catalogue (all products — fresh start)
TRUNCATE TABLE product_images;
TRUNCATE TABLE product_variants;
TRUNCATE TABLE product_units;
TRUNCATE TABLE product_suppliers;
TRUNCATE TABLE product_bundle_items;
TRUNCATE TABLE products;

-- Accounting (empty chart — re-create in app or import)
DELETE FROM money_accounts;
DELETE FROM accounts;

-- Auth extras
TRUNCATE TABLE login_attempts;

-- Document numbers restart
UPDATE document_sequences SET next_number = 1;

SET FOREIGN_KEY_CHECKS = 1;
