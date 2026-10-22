-- ============================================================
-- SEVEN12 — brand the `seven12` database
-- ============================================================
-- The live application shows "seven12  Pharmacy & Clinic" and its four logo
-- files, but those values only ever lived in the `look90` copy of the
-- database. This script copies them into `seven12` so the switch to the real
-- data does not change a single pixel of the interface.
--
--   companies          : name / legal_name / email / phone / address / logo
--   settings           : system_name, system_short_name, login_subtitle,
--                        smtp_from_name, invoice_footer, footer_text,
--                        logo_path, icon_logo_path, favicon_path,
--                        invoice_logo_path
--
-- Every value below is copied verbatim from the running database (the two
-- spaces in "seven12  Pharmacy & Clinic" included) — change them in
-- Settings → Branding afterwards if you want different wording.
--
-- The four logo files referenced here are the ones that exist in
-- backend/storage/uploads/branding (SEVEN12's previous favicon/icon names
-- were missing from disk, so this also repairs those two).
--
-- RUN
--   "C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 < backend\database\seven12_rebrand.sql
-- VERIFY
--   php tools/db-merge-probe.php http      (the /branding line must show the name)
--
-- Safe to re-run.
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 1. Company record — the row id stays, so every foreign key and
--    every existing document keeps pointing at the same company.
-- ------------------------------------------------------------
UPDATE companies
   SET name       = 'seven12  Pharmacy & Clinic',
       legal_name = 'Seven12  Pharmacy & Clinic',
       email      = 'info@seven12pharmacyandclinic.local',
       phone      = '+252-615-060068',
       address    = 'waabari, Road Liberia, Mogadishu',
       city       = 'Mogadishu',
       country    = 'Somaliland',
       logo_path  = 'branding/logo-main-1-1789387789.png'
 WHERE id = (SELECT MIN(id) FROM (SELECT id FROM companies) x);

-- ------------------------------------------------------------
-- 2. Branding settings — create the row when missing, then pin the
--    value so a re-run can never leave half a brand behind.
-- ------------------------------------------------------------
INSERT INTO settings (company_id, setting_key, setting_value)
SELECT c.id, s.k, s.v
  FROM (SELECT MIN(id) AS id FROM companies) c
  JOIN (
        SELECT 'system_name'           AS k, 'seven12  Pharmacy & Clinic' AS v
  UNION SELECT 'system_short_name',      'seven12'
  UNION SELECT 'login_subtitle',         'Sign in to Seven12  Pharmacy & Clinic'
  UNION SELECT 'smtp_from_name',         'seven12  Pharmacy & Clinic'
  UNION SELECT 'invoice_footer',         'Thank you for Bussines with Seven12  Pharmacy & Clinic.'
  UNION SELECT 'footer_text',            CONCAT(UNHEX('C2A9'), ' 2026 Seven12 Pharmacy & Clinic.')
  UNION SELECT 'logo_path',              'branding/logo-main-1-1789387789.png'
  UNION SELECT 'icon_logo_path',         'branding/logo-icon-1-1789999946.png'
  UNION SELECT 'favicon_path',           'branding/logo-favicon-1-1789999948.png'
  UNION SELECT 'invoice_logo_path',      'branding/logo-invoice-1-1789387809.png'
  ) s
 WHERE NOT EXISTS (
   SELECT 1 FROM settings x WHERE x.company_id = c.id AND x.setting_key = s.k
 );

UPDATE settings SET setting_value = 'seven12  Pharmacy & Clinic'
 WHERE setting_key IN ('system_name', 'smtp_from_name');
UPDATE settings SET setting_value = 'seven12'
 WHERE setting_key = 'system_short_name';
UPDATE settings SET setting_value = 'Sign in to Seven12  Pharmacy & Clinic'
 WHERE setting_key = 'login_subtitle';
UPDATE settings SET setting_value = 'Thank you for Bussines with Seven12  Pharmacy & Clinic.'
 WHERE setting_key = 'invoice_footer';
UPDATE settings SET setting_value = CONCAT(UNHEX('C2A9'), ' 2026 Seven12 Pharmacy & Clinic.')
 WHERE setting_key = 'footer_text';
UPDATE settings SET setting_value = 'branding/logo-main-1-1789387789.png'
 WHERE setting_key = 'logo_path';
UPDATE settings SET setting_value = 'branding/logo-icon-1-1789999946.png'
 WHERE setting_key = 'icon_logo_path';
UPDATE settings SET setting_value = 'branding/logo-favicon-1-1789999948.png'
 WHERE setting_key = 'favicon_path';
UPDATE settings SET setting_value = 'branding/logo-invoice-1-1789387809.png'
 WHERE setting_key = 'invoice_logo_path';

-- ------------------------------------------------------------
-- 3. Verification
-- ------------------------------------------------------------
SELECT id, code, name, legal_name, email, phone, city, country
  FROM companies ORDER BY id;

SELECT setting_key, setting_value
  FROM settings
 WHERE setting_key IN ('system_name', 'system_short_name', 'login_subtitle', 'smtp_from_name',
                       'invoice_footer', 'footer_text', 'logo_path', 'icon_logo_path',
                       'favicon_path', 'invoice_logo_path')
 ORDER BY setting_key;
