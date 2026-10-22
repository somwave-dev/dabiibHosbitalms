-- ============================================================
-- SEVEN12 — Clinic & laboratory report permissions
--
-- The Reports menu group "Clinic & Laboratory" (ReportService::catalog) adds
-- eleven report sheets for the health side of the book: visits, diagnoses,
-- prescriptions, doctor workload, laboratory orders, released results, pending
-- work, sample exceptions, turnaround time, revenue per test and the test
-- catalogue.
--
-- Run this ONCE on an existing database so those sheets can be granted
-- individually from Users → Roles. It is idempotent: running it again changes
-- nothing. A role that only holds `reports.view` already sees the new group —
-- this script exists for administrators who grant report items one by one.
--
--   mysql -u <user> -p <database> < backend/database/clinic_reports_permissions.sql
--   (or: php tools/clinic-reports-check.php --seed — proves the sheets build)
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO permissions (code, name, module) VALUES
  ('reports.item.clinic_visits',    'Report: Patient visits',        'reports'),
  ('reports.item.clinic_diagnoses', 'Report: Diagnoses',             'reports'),
  ('reports.item.prescriptions',    'Report: Prescriptions',         'reports'),
  ('reports.item.doctor_workload',  'Report: Doctor workload',       'reports'),
  ('reports.item.lab_orders',       'Report: Laboratory orders',     'reports'),
  ('reports.item.lab_results',      'Report: Laboratory results',    'reports'),
  ('reports.item.lab_pending',      'Report: Pending lab work',      'reports'),
  ('reports.item.lab_exceptions',   'Report: Sample exceptions',     'reports'),
  ('reports.item.lab_tat',          'Report: Lab turnaround time',   'reports'),
  ('reports.item.lab_revenue',      'Report: Lab revenue by test',   'reports'),
  ('reports.item.lab_test_list',    'Report: Lab test catalogue',    'reports')
ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module);

-- The administrator roles keep every sheet.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  JOIN permissions p
    ON p.code IN (
      'reports.item.clinic_visits', 'reports.item.clinic_diagnoses', 'reports.item.prescriptions',
      'reports.item.doctor_workload', 'reports.item.lab_orders', 'reports.item.lab_results',
      'reports.item.lab_pending', 'reports.item.lab_exceptions', 'reports.item.lab_tat',
      'reports.item.lab_revenue', 'reports.item.lab_test_list'
    )
 WHERE r.code IN ('admin', 'super_admin', 'administrator');

-- What the database now offers.
SELECT code, name
  FROM permissions
 WHERE code LIKE 'reports.item.clinic%' OR code LIKE 'reports.item.lab%'
    OR code = 'reports.item.prescriptions' OR code = 'reports.item.doctor_workload'
 ORDER BY code;
