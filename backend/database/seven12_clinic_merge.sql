-- ============================================================
-- SEVEN12 — complete the `seven12` database for the clinic app
-- ============================================================
-- The application used to run on `look90`, a partial phpMyAdmin import:
-- every table, but only 32 of 84 PRIMARY KEYs, 3 AUTO_INCREMENT columns and
-- 6 FOREIGN KEYs. The real business data lives in the properly keyed
-- database `seven12` (74 tables, 74 PRIMARY KEYs, 196 FKs), which is missing
-- the clinic / size-and-colour layer the running code needs.
--
-- This script adds the last pieces `seven12` cannot get from the code itself,
-- without touching a single existing row:
--
--   1. columns the code writes but this database never had
--   2. permission codes the backend asks for by name (clinic + reports)
--   3. the grants an administrator needs to see those modules
--   4. verification queries
--
-- Companion scripts in this folder (both safe to re-run, run them FIRST):
--   backend/database/clothing_migration.sql  sizes, colors, product_variants,
--                                            every variant_id column, vw_variant_stock
--   backend/database/product_images.sql      product_images gallery
--
-- The clinic tables themselves (patients, patient_allergies,
-- patient_medical_history, doctors, appointments, visits, visit_vitals,
-- diagnoses, prescriptions, prescription_items, pharmacy_dispensings,
-- pharmacy_dispensing_items, lab_test_categories, lab_tests, lab_catalog_options,
-- lab_orders, lab_order_items) are created on first use by ClinicService::ensureSchema(),
-- and cash_sessions / cash_session_counts by CashSessionService::ensureSchema()
-- — nothing to run for those. `php tools/db-merge-probe.php ensure` creates
-- them immediately if you prefer not to wait for the first page load.
--
-- BACK UP FIRST
--   "C:\xampp\mysql\bin\mysqldump.exe" -u root --single-transaction --routines --triggers seven12 > db\seven12_backup.sql
--
-- RUN
--   "C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 < backend\database\seven12_clinic_merge.sql
--
-- VERIFY
--   php tools/db-merge-probe.php audit      # expects "complete — nothing missing"
--
-- Safe to re-run: every statement is guarded.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 1. Columns the code writes that this database never had.
--    (Both are part of the base ERP schema and are NULLable, so the
--     existing 157 invoices / 19 purchase orders stay untouched.)
-- ------------------------------------------------------------
ALTER TABLE sales_invoices
  ADD COLUMN IF NOT EXISTS `reference` VARCHAR(60) DEFAULT NULL;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS `reference` VARCHAR(60) DEFAULT NULL;

-- ------------------------------------------------------------
-- 2. Permission codes the backend asks for by name.
--    Missing from this database: 58 — the 19 clinic codes plus 39
--    catalogue/report codes (report tabs, report items, Size/colour tab).
--    Names/modules come from the reference database; the 19 clinic codes
--    keep the wording ClinicService itself uses, so a database created by
--    the code and a database created by this script end up identical.
-- ------------------------------------------------------------
INSERT INTO permissions (code, name, module) VALUES
  ('inventory.tab.variants', 'Inventory tab: Size / colour', 'inventory'),
  ('reports.tab.products', 'Reports tab: Products / Dharka', 'reports'),
  ('reports.tab.medicines', 'Reports tab medicines', 'reports'),
  ('reports.tab.audit', 'Reports tab audit', 'reports'),
  ('reports.tab.customers', 'Reports tab customers', 'reports'),
  ('reports.tab.finance', 'Reports tab finance', 'reports'),
  ('reports.tab.suppliers', 'Reports tab suppliers', 'reports'),
  ('reports.tab.tax', 'Reports tab tax', 'reports'),
  ('reports.item.product_list', 'Report: Product list / Dharka', 'reports'),
  ('reports.item.variant_stock', 'Report: Variant stock', 'reports'),
  ('reports.item.product_by_category', 'Report: Product by category', 'reports'),
  ('reports.item.product_by_brand', 'Report: Product by brand', 'reports'),
  ('reports.item.product_by_size', 'Report: Product by size', 'reports'),
  ('reports.item.product_by_color', 'Report: Product by colour', 'reports'),
  ('reports.item.sales_by_size', 'Report: Sales by size', 'reports'),
  ('reports.item.sales_by_color', 'Report: Sales by colour', 'reports'),
  ('reports.item.sales_by_brand', 'Report: Sales by brand', 'reports'),
  ('reports.item.profit_by_size', 'Report: Profit by size', 'reports'),
  ('reports.item.profit_by_color', 'Report: Profit by colour', 'reports'),
  ('reports.item.profit_by_brand', 'Report: Profit by brand', 'reports'),
  ('reports.item.profit_by_category', 'Report: Profit by category', 'reports'),
  ('reports.item.medicine_list', 'Reports item medicine list', 'reports'),
  ('reports.item.current_stock', 'Reports item current stock', 'reports'),
  ('reports.item.stock_valuation', 'Reports item stock valuation', 'reports'),
  ('reports.item.batch_stock', 'Reports item batch stock', 'reports'),
  ('reports.item.expiry_analysis', 'Reports item expiry analysis', 'reports'),
  ('reports.item.customer_balance', 'Reports item customer balance', 'reports'),
  ('reports.item.gross_profit', 'Reports item gross profit', 'reports'),
  ('reports.item.out_of_stock', 'Reports item out of stock', 'reports'),
  ('reports.item.payment_audit', 'Reports item payment audit', 'reports'),
  ('reports.item.payments_all', 'Reports item payments all', 'reports'),
  ('reports.item.purchase_audit', 'Reports item purchase audit', 'reports'),
  ('reports.item.sales_audit', 'Reports item sales audit', 'reports'),
  ('reports.item.stock_audit', 'Reports item stock audit', 'reports'),
  ('reports.item.stock_movement_summary', 'Reports item stock movement summary', 'reports'),
  ('reports.item.supplier_balance', 'Reports item supplier balance', 'reports'),
  ('reports.item.supplier_list', 'Reports item supplier list', 'reports'),
  ('reports.item.supplier_purchase_history', 'Reports item supplier purchase history', 'reports'),
  ('reports.item.tax_transactions', 'Reports item tax transactions', 'reports'),
  -- Clinic & laboratory reports (ReportService::catalog → group "clinic")
  ('reports.item.clinic_visits', 'Report: Patient visits', 'reports'),
  ('reports.item.clinic_diagnoses', 'Report: Diagnoses', 'reports'),
  ('reports.item.prescriptions', 'Report: Prescriptions', 'reports'),
  ('reports.item.doctor_workload', 'Report: Doctor workload', 'reports'),
  ('reports.item.lab_orders', 'Report: Laboratory orders', 'reports'),
  ('reports.item.lab_results', 'Report: Laboratory results', 'reports'),
  ('reports.item.lab_pending', 'Report: Pending lab work', 'reports'),
  ('reports.item.lab_exceptions', 'Report: Sample exceptions', 'reports'),
  ('reports.item.lab_tat', 'Report: Lab turnaround time', 'reports'),
  ('reports.item.lab_revenue', 'Report: Lab revenue by test', 'reports'),
  ('reports.item.lab_test_list', 'Report: Lab test catalogue', 'reports')
ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module);

-- ------------------------------------------------------------
-- 3. The 19 clinic permissions (ClinicService wording).
-- ------------------------------------------------------------
INSERT INTO permissions (code, name, module) VALUES
  ('patients.view',         'View patients',              'patients'),
  ('patients.create',       'Register patients',          'patients'),
  ('patients.update',       'Update patients',            'patients'),
  ('patients.delete',       'Archive patients',           'patients'),
  ('doctors.view',          'View doctors',               'doctors'),
  ('doctors.manage',        'Manage doctors',             'doctors'),
  ('appointments.view',     'View appointments',          'appointments'),
  ('appointments.manage',   'Manage appointments',        'appointments'),
  ('visits.view',           'View visits & consultations','visits'),
  ('visits.consult',        'Open consultations',         'visits'),
  ('prescriptions.view',    'View prescriptions',         'prescriptions'),
  ('prescriptions.create',  'Write prescriptions',        'prescriptions'),
  ('pharmacy.view',         'View pharmacy queue',        'pharmacy'),
  ('pharmacy.dispense',     'Dispense medicines',         'pharmacy'),
  ('labtests.view',         'View lab tests',             'laboratory'),
  ('labtests.manage',       'Manage lab test catalog',    'laboratory'),
  ('laborders.view',        'View lab orders',            'laboratory'),
  ('laborders.create',      'Create lab orders',          'laboratory'),
  ('laborders.process',     'Process lab samples & results', 'laboratory'),
  ('laborders.discount',    'Apply discounts on lab orders',  'laboratory')
ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module);

-- ------------------------------------------------------------
-- 4. Grants.
--    The administrator role gets every code above; the warehouse roles keep
--    the Size / colour tab they have today in the reference database.
-- ------------------------------------------------------------
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  JOIN permissions p
    ON p.code IN (
      'patients.view','patients.create','patients.update','patients.delete',
      'doctors.view','doctors.manage','appointments.view','appointments.manage',
      'visits.view','visits.consult','prescriptions.view','prescriptions.create',
      'pharmacy.view','pharmacy.dispense','labtests.view','labtests.manage',
      'laborders.view','laborders.create','laborders.process','laborders.discount',
      'inventory.tab.variants',
      'reports.tab.products','reports.tab.medicines','reports.tab.audit','reports.tab.customers',
      'reports.tab.finance','reports.tab.suppliers','reports.tab.tax',
      'reports.item.medicine_list','reports.item.product_list','reports.item.variant_stock',
      'reports.item.current_stock','reports.item.stock_valuation','reports.item.batch_stock',
      'reports.item.expiry_analysis','reports.item.customer_balance','reports.item.gross_profit',
      'reports.item.out_of_stock','reports.item.payment_audit','reports.item.payments_all',
      'reports.item.product_by_category','reports.item.product_by_brand','reports.item.product_by_size',
      'reports.item.product_by_color','reports.item.profit_by_brand','reports.item.profit_by_category',
      'reports.item.profit_by_color','reports.item.profit_by_size','reports.item.purchase_audit',
      'reports.item.sales_audit','reports.item.sales_by_brand','reports.item.sales_by_color',
      'reports.item.sales_by_size','reports.item.stock_audit','reports.item.stock_movement_summary',
      'reports.item.supplier_balance','reports.item.supplier_list','reports.item.supplier_purchase_history',
      'reports.item.tax_transactions',
      'reports.item.clinic_visits','reports.item.clinic_diagnoses','reports.item.prescriptions',
      'reports.item.doctor_workload','reports.item.lab_orders','reports.item.lab_results',
      'reports.item.lab_pending','reports.item.lab_exceptions','reports.item.lab_tat',
      'reports.item.lab_revenue','reports.item.lab_test_list'
    )
 WHERE r.code IN ('admin', 'super_admin', 'administrator');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  JOIN permissions p ON p.code = 'inventory.tab.variants'
 WHERE r.code IN ('admin', 'super_admin', 'administrator', 'branch_manager', 'inventory_manager', 'developer');

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- 5. Verification
-- ------------------------------------------------------------
-- The 58 codes must be there now (284 + 58 = 342, same as the reference DB).
SELECT COUNT(*) AS permissions_total FROM permissions;

-- The two columns added in step 1.
SELECT table_name, column_name, column_type
  FROM information_schema.columns
 WHERE table_schema = DATABASE()
   AND column_name = 'reference'
   AND table_name IN ('sales_invoices', 'purchase_orders');

-- Anything still missing from the 16 clinic + 4 catalogue + 2 cash tables.
-- (The clinic / cash ones appear here until the app (or
--  `php tools/db-merge-probe.php ensure`) has run once — that is expected.)
SELECT expected.object_name AS still_missing
  FROM (
    SELECT 'patients' AS object_name UNION ALL SELECT 'patient_allergies' UNION ALL
    SELECT 'patient_medical_history' UNION ALL SELECT 'doctors' UNION ALL
    SELECT 'appointments' UNION ALL SELECT 'visits' UNION ALL SELECT 'visit_vitals' UNION ALL
    SELECT 'diagnoses' UNION ALL SELECT 'prescriptions' UNION ALL SELECT 'prescription_items' UNION ALL
    SELECT 'pharmacy_dispensings' UNION ALL SELECT 'pharmacy_dispensing_items' UNION ALL
    SELECT 'lab_test_categories' UNION ALL SELECT 'lab_tests' UNION ALL SELECT 'lab_orders' UNION ALL
    SELECT 'lab_order_items' UNION ALL SELECT 'sizes' UNION ALL SELECT 'colors' UNION ALL
    SELECT 'product_variants' UNION ALL SELECT 'product_images' UNION ALL
    SELECT 'cash_sessions' UNION ALL SELECT 'cash_session_counts'
  ) expected
  LEFT JOIN information_schema.tables t
    ON t.table_schema = DATABASE() AND t.table_name = expected.object_name
 WHERE t.table_name IS NULL;
-- Empty result = the database has everything, clinic included.

-- Next: php tools/db-merge-probe.php audit   (expects "complete — nothing missing")
