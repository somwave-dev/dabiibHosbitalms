-- ============================================================
-- Look90 — clothing permissions
-- Adds the Size/Colour inventory tab and the Products report group,
-- and carries over every grant that used to point at the pharmacy
-- "Expiring" tab / "Medicines" report group.
--   mysql -u root look90 < backend/database/clothing_permissions.sql
-- ============================================================

SET NAMES utf8mb4;

INSERT INTO permissions (code, name, module) VALUES
  ('inventory.tab.variants', 'Inventory tab: Size / colour', 'inventory'),
  ('reports.tab.products',   'Reports tab: Products', 'reports'),
  ('reports.item.product_list',      'Report: Product list', 'reports'),
  ('reports.item.variant_stock',     'Report: Variant stock', 'reports'),
  ('reports.item.product_by_category','Report: Product by category', 'reports'),
  ('reports.item.product_by_brand',  'Report: Product by brand', 'reports'),
  ('reports.item.product_by_size',   'Report: Product by size', 'reports'),
  ('reports.item.product_by_color',  'Report: Product by colour', 'reports'),
  ('reports.item.sales_by_size',     'Report: Sales by size', 'reports'),
  ('reports.item.sales_by_color',    'Report: Sales by colour', 'reports'),
  ('reports.item.sales_by_brand',    'Report: Sales by brand', 'reports'),
  ('reports.item.profit_by_size',    'Report: Profit by size', 'reports'),
  ('reports.item.profit_by_color',   'Report: Profit by colour', 'reports'),
  ('reports.item.profit_by_brand',   'Report: Profit by brand', 'reports'),
  ('reports.item.profit_by_category','Report: Profit by category', 'reports')
ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module);

-- 1) Every role that could open the pharmacy "Expiring" tab keeps an
--    equivalent right to open the clothing "Size / colour" tab.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT rp.role_id, v.id
FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id AND p.code = 'inventory.tab.expiring'
JOIN permissions v ON v.code = 'inventory.tab.variants';

-- 2) Same carry-over for the Medicines report group → Products.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT rp.role_id, v.id
FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id AND p.code = 'reports.tab.medicines'
JOIN permissions v ON v.code = 'reports.tab.products';

-- 3) Report items inherit from their old pharmacy equivalents.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT rp.role_id, v.id
FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id AND p.code = 'reports.item.medicine_list'
JOIN permissions v ON v.code IN ('reports.item.product_list', 'reports.item.variant_stock');

-- 4) Sizes / Colours write grants follow the product write grants.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT rp.role_id, v.id
FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id AND p.code = 'products.update'
JOIN permissions v ON v.code = 'inventory.tab.variants';
