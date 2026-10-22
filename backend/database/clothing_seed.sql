-- ============================================================
-- Look90 — Clothing Store master data seed
-- Run AFTER clothing_migration.sql
--   mysql -u root look90 < backend/database/clothing_seed.sql
-- Idempotent: safe to re-run (INSERT ... ON DUPLICATE KEY UPDATE).
-- ============================================================

SET NAMES utf8mb4;

SET @cid = (SELECT MIN(id) FROM companies);

-- ------------------------------------------------------------
-- SIZES — alpha, numeric (trousers/shoes), kids, free
-- ------------------------------------------------------------

INSERT INTO sizes (company_id, name, code, sort_order, is_active) VALUES
  (@cid, 'XXS',  'XXS',   10, 1),
  (@cid, 'XS',   'XS',    20, 1),
  (@cid, 'S',    'S',     30, 1),
  (@cid, 'M',    'M',     40, 1),
  (@cid, 'L',    'L',     50, 1),
  (@cid, 'XL',   'XL',    60, 1),
  (@cid, 'XXL',  '2XL',   70, 1),
  (@cid, '3XL',  '3XL',   80, 1),
  (@cid, '4XL',  '4XL',   90, 1),
  (@cid, '28',   '28',   100, 1),
  (@cid, '30',   '30',   110, 1),
  (@cid, '32',   '32',   120, 1),
  (@cid, '34',   '34',   130, 1),
  (@cid, '36',   '36',   140, 1),
  (@cid, '38',   '38',   150, 1),
  (@cid, '40',   '40',   160, 1),
  (@cid, '42',   '42',   170, 1),
  (@cid, '44',   '44',   180, 1),
  (@cid, '46',   '46',   190, 1),
  (@cid, '1-2Y', '1-2Y', 200, 1),
  (@cid, '3-4Y', '3-4Y', 210, 1),
  (@cid, '5-6Y', '5-6Y', 220, 1),
  (@cid, '7-8Y', '7-8Y', 230, 1),
  (@cid, '9-10Y','9-10Y',240, 1),
  (@cid, 'Free', 'FREE', 250, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order);

-- ------------------------------------------------------------
-- COLOURS — with swatch hex so the POS grid can render chips
-- ------------------------------------------------------------

INSERT INTO colors (company_id, name, code, hex_code, sort_order, is_active) VALUES
  (@cid, 'Black',   'BLK', '#111111',  10, 1),
  (@cid, 'White',   'WHT', '#FFFFFF',  20, 1),
  (@cid, 'Grey',    'GRY', '#9CA3AF',  30, 1),
  (@cid, 'Navy',    'NVY', '#1E3A8A',  40, 1),
  (@cid, 'Blue',    'BLU', '#2563EB',  50, 1),
  (@cid, 'Sky',     'SKY', '#38BDF8',  60, 1),
  (@cid, 'Red',     'RED', '#DC2626',  70, 1),
  (@cid, 'Maroon',  'MAR', '#7F1D1D',  80, 1),
  (@cid, 'Pink',    'PNK', '#EC4899',  90, 1),
  (@cid, 'Purple',  'PUR', '#7C3AED', 100, 1),
  (@cid, 'Green',   'GRN', '#16A34A', 110, 1),
  (@cid, 'Olive',   'OLV', '#65735B', 120, 1),
  (@cid, 'Yellow',  'YEL', '#FACC15', 130, 1),
  (@cid, 'Orange',  'ORG', '#F97316', 140, 1),
  (@cid, 'Brown',   'BRN', '#78350F', 150, 1),
  (@cid, 'Beige',   'BGE', '#E7D3B3', 160, 1),
  (@cid, 'Cream',   'CRM', '#FDF6E3', 170, 1),
  (@cid, 'Gold',    'GLD', '#D4AF37', 180, 1),
  (@cid, 'Silver',  'SLV', '#C0C0C0', 190, 1),
  (@cid, 'Denim',   'DNM', '#3B5B8C', 200, 1),
  (@cid, 'Multi',   'MLT', '#F472B6', 210, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name), hex_code = VALUES(hex_code), sort_order = VALUES(sort_order);

-- ------------------------------------------------------------
-- CLOTHING CATEGORIES — level 1
-- ------------------------------------------------------------

INSERT INTO categories (company_id, parent_id, name, code, is_active) VALUES
  (@cid, NULL, 'Men',         'MEN',    1),
  (@cid, NULL, 'Women',       'WOMEN',  1),
  (@cid, NULL, 'Children',    'KIDS',   1),
  (@cid, NULL, 'Shoes',       'SHOES',  1),
  (@cid, NULL, 'Bags',        'BAGS',   1),
  (@cid, NULL, 'Accessories', 'ACC',    1),
  (@cid, NULL, 'Underwear',   'UNDER',  1),
  (@cid, NULL, 'Sportswear',  'SPORT',  1),
  (@cid, NULL, 'Traditional', 'TRAD',   1),
  (@cid, NULL, 'Fabric',      'FABRIC', 1)
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = VALUES(is_active);

-- ------------------------------------------------------------
-- CLOTHING CATEGORIES — level 2 (children of the rows above)
-- ------------------------------------------------------------

INSERT INTO categories (company_id, parent_id, name, code, is_active)
SELECT @cid, p.id, x.name, x.code, 1
FROM (
            SELECT 'MEN'   AS parent_code, 'T-Shirts'  AS name, 'MEN-TSH' AS code
  UNION ALL SELECT 'MEN',   'Shirts',        'MEN-SHT'
  UNION ALL SELECT 'MEN',   'Trousers',      'MEN-TRS'
  UNION ALL SELECT 'MEN',   'Jeans',         'MEN-JNS'
  UNION ALL SELECT 'MEN',   'Jackets',       'MEN-JKT'
  UNION ALL SELECT 'MEN',   'Suits',         'MEN-SUT'
  UNION ALL SELECT 'MEN',   'Kaftan',        'MEN-KFT'
  UNION ALL SELECT 'MEN',   'Shorts',        'MEN-SHR'
  UNION ALL SELECT 'WOMEN', 'Dresses',       'WMN-DRS'
  UNION ALL SELECT 'WOMEN', 'Abaya',         'WMN-ABY'
  UNION ALL SELECT 'WOMEN', 'Hijab',         'WMN-HJB'
  UNION ALL SELECT 'WOMEN', 'Blouses',       'WMN-BLS'
  UNION ALL SELECT 'WOMEN', 'Skirts',        'WMN-SKT'
  UNION ALL SELECT 'WOMEN', 'Trousers',      'WMN-TRS'
  UNION ALL SELECT 'WOMEN', 'Kaftan',        'WMN-KFT'
  UNION ALL SELECT 'WOMEN', 'Jackets',       'WMN-JKT'
  UNION ALL SELECT 'KIDS',  'Boys Wear',     'KID-BOY'
  UNION ALL SELECT 'KIDS',  'Girls Wear',    'KID-GRL'
  UNION ALL SELECT 'KIDS',  'Baby Wear',     'KID-BBY'
  UNION ALL SELECT 'KIDS',  'School Wear',   'KID-SCH'
  UNION ALL SELECT 'SHOES', 'Men Shoes',     'SHO-MEN'
  UNION ALL SELECT 'SHOES', 'Women Shoes',   'SHO-WMN'
  UNION ALL SELECT 'SHOES', 'Kids Shoes',    'SHO-KID'
  UNION ALL SELECT 'SHOES', 'Sandals',       'SHO-SND'
  UNION ALL SELECT 'SHOES', 'Sneakers',      'SHO-SNK'
  UNION ALL SELECT 'BAGS',  'Handbags',      'BAG-HND'
  UNION ALL SELECT 'BAGS',  'Backpacks',     'BAG-BKP'
  UNION ALL SELECT 'BAGS',  'Travel Bags',   'BAG-TRV'
  UNION ALL SELECT 'ACC',   'Belts',         'ACC-BLT'
  UNION ALL SELECT 'ACC',   'Watches',       'ACC-WCH'
  UNION ALL SELECT 'ACC',   'Jewellery',     'ACC-JWL'
  UNION ALL SELECT 'ACC',   'Scarves',       'ACC-SCF'
  UNION ALL SELECT 'ACC',   'Cap & Hat',     'ACC-CAP'
  UNION ALL SELECT 'ACC',   'Sunglasses',    'ACC-SUN'
  UNION ALL SELECT 'UNDER', 'Men Underwear', 'UND-MEN'
  UNION ALL SELECT 'UNDER', 'Women Underwear','UND-WMN'
  UNION ALL SELECT 'UNDER', 'Socks',         'UND-SOC'
  UNION ALL SELECT 'TRAD',  'Macawiis',      'TRD-MCW'
  UNION ALL SELECT 'TRAD',  'Guntiino',      'TRD-GNT'
  UNION ALL SELECT 'TRAD',  'Shawl',         'TRD-SHW'
) AS x
JOIN categories p ON p.company_id = @cid AND p.code = x.parent_code
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;

-- ------------------------------------------------------------
-- CLOTHING UNITS (Piece already exists in the base schema)
-- ------------------------------------------------------------

INSERT INTO units (company_id, name, code, is_base, is_active) VALUES
  (@cid, 'Piece',  'pcs',  1, 1),
  (@cid, 'Pair',   'pair', 1, 1),
  (@cid, 'Set',    'set',  1, 1),
  (@cid, 'Pack',   'pack', 0, 1),
  (@cid, 'Box',    'box',  0, 1),
  (@cid, 'Carton', 'ctn',  0, 1),
  (@cid, 'Dozen',  'dz',   0, 1),
  (@cid, 'Meter',  'mtr',  1, 1),
  (@cid, 'Yard',   'yd',   0, 1),
  (@cid, 'Roll',   'roll', 0, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;

-- ------------------------------------------------------------
-- BRANDS — existing pharmacy brands are left untouched
-- ------------------------------------------------------------

INSERT INTO brands (company_id, name, code, is_active) VALUES
  (@cid, 'No Brand', 'NOBRAND', 1),
  (@cid, 'Local',    'LOCAL',   1),
  (@cid, 'Imported', 'IMPORT',  1)
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;
