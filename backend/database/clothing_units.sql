-- ============================================================
-- Look90 — units for a clothing shop
--
-- The pharmacy unit list (Tablet, Capsule, Syrup, Injection, Ampoule …) means
-- nothing for garments. No product references any of them, so they are simply
-- deactivated: GET /units?lookup=1 already filters on is_active = 1, which
-- removes them from every dropdown while leaving any historical document line
-- untouched. Reversible — flip is_active back to 1 to bring one back.
--
-- Then the bulk units a garment shop actually uses are added.
--
-- Run:  mysql -u root look90 < backend/database/clothing_units.sql
-- Safe to re-run (units has a unique key on company_id + code).
-- ============================================================

SET NAMES utf8mb4;

-- 1. Switch off the pharmacy-only units.
UPDATE units
SET is_active = 0
WHERE code IN (
  'tab', 'cap', 'pill', 'syrup', 'btl', 'inj', 'amp', 'vial', 'sach', 'strip',
  'blister', 'tube', 'cream', 'oint', 'gel', 'lotion', 'drops', 'edrops',
  'ndrops', 'spray', 'inh', 'supp', 'patch', 'pwd', 'gran', 'sol', 'susp', 'iv'
);

-- 2. Keep the garment units on and make the piece the base unit.
UPDATE units
SET is_active = 1
WHERE code IN ('pcs', 'pair', 'set', 'pack', 'box', 'ctn', 'case', 'dz', 'bag', 'mtr', 'yd', 'roll');

UPDATE units SET is_base = 1 WHERE code = 'pcs';

-- 3. Bulk units a clothing shop sells in.
INSERT IGNORE INTO units (company_id, name, code, is_base, is_active)
SELECT c.id, 'Bundle', 'bdl', 0, 1 FROM companies c;

INSERT IGNORE INTO units (company_id, name, code, is_base, is_active)
SELECT c.id, 'Bale', 'bale', 0, 1 FROM companies c;

INSERT IGNORE INTO units (company_id, name, code, is_base, is_active)
SELECT c.id, 'Lot', 'lot', 0, 1 FROM companies c;

INSERT IGNORE INTO units (company_id, name, code, is_base, is_active)
SELECT c.id, 'Kit', 'kit', 0, 1 FROM companies c;

INSERT IGNORE INTO units (company_id, name, code, is_base, is_active)
SELECT c.id, 'Gross', 'grs', 0, 1 FROM companies c;

-- 4. Report what the dropdown now shows.
SELECT id, name, code, is_base, is_active
FROM units
WHERE is_active = 1
ORDER BY name;

SELECT COUNT(*) AS still_active_pharmacy_units
FROM units
WHERE is_active = 1
  AND code IN ('tab','cap','pill','syrup','inj','amp','vial','supp','iv','edrops','ndrops');
