-- ============================================================
-- Look90 — Clothing Store migration
-- Pharmacy → Clothing: Size / Colour / Variant model
-- Target DB: look90   (MariaDB 10.4+ / MySQL 8+)
--
-- Run once, after the base ERP schema exists:
--   mysql -u root look90 < backend/database/clothing_migration.sql
--
-- Design notes (see docs/CLOTHING-MIGRATION.md):
--   * `products` stays the generic master table (no clothing_products).
--   * Size + colour live on `product_variants`, never on `products`.
--   * Stock, purchases and sales keep keying on product_id; `variant_id`
--     is an OPTIONAL refinement (NULL = not variant tracked), so every
--     legacy row keeps working untouched.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 1. MASTER DATA: SIZES / COLOURS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS sizes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(60) NOT NULL,
  code VARCHAR(24) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sizes_company_code (company_id, code),
  KEY idx_sizes_order (company_id, sort_order),
  CONSTRAINT fk_sizes_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS colors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(60) NOT NULL,
  code VARCHAR(24) NOT NULL,
  hex_code VARCHAR(9) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_colors_company_code (company_id, code),
  KEY idx_colors_order (company_id, sort_order),
  CONSTRAINT fk_colors_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 2. PRODUCTS: clothing attributes + variant mode
--    variant_mode drives the UI matrix:
--      none | size | color | size_color
-- ------------------------------------------------------------

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS variant_mode ENUM('none','size','color','size_color') NOT NULL DEFAULT 'none' AFTER product_type,
  ADD COLUMN IF NOT EXISTS gender ENUM('unisex','men','women','boys','girls','kids','baby') NOT NULL DEFAULT 'unisex' AFTER variant_mode,
  ADD COLUMN IF NOT EXISTS season VARCHAR(40) DEFAULT NULL AFTER gender,
  ADD COLUMN IF NOT EXISTS material VARCHAR(80) DEFAULT NULL AFTER season;

CREATE INDEX IF NOT EXISTS idx_products_variant_mode ON products (variant_mode);
CREATE INDEX IF NOT EXISTS idx_products_gender ON products (gender);

-- ------------------------------------------------------------
-- 3. PRODUCT VARIANTS (the Size × Colour matrix)
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_variants (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  size_id BIGINT UNSIGNED DEFAULT NULL,
  color_id BIGINT UNSIGNED DEFAULT NULL,
  sku VARCHAR(80) NOT NULL,
  barcode VARCHAR(80) DEFAULT NULL,
  cost_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  sale_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  position INT NOT NULL DEFAULT 0,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_variants_axes (product_id, size_id, color_id),
  UNIQUE KEY uq_variants_company_sku (company_id, sku),
  KEY idx_variants_product (product_id),
  KEY idx_variants_barcode (company_id, barcode),
  KEY idx_variants_size (size_id),
  KEY idx_variants_color (color_id),
  CONSTRAINT fk_variants_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_variants_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_variants_size FOREIGN KEY (size_id) REFERENCES sizes (id),
  CONSTRAINT fk_variants_color FOREIGN KEY (color_id) REFERENCES colors (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 4. STOCK ENGINE: variant-aware balances, ledger and reservations
-- ------------------------------------------------------------

ALTER TABLE stock_balances
  ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;

ALTER TABLE stock_balances
  DROP INDEX uq_stock_balance,
  ADD UNIQUE KEY uq_stock_balance (location_id, product_id, variant_id, batch_id),
  ADD KEY idx_stock_variant (variant_id),
  ADD CONSTRAINT fk_sb_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id);

ALTER TABLE inventory_transactions
  ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id,
  ADD KEY idx_it_variant (variant_id),
  ADD CONSTRAINT fk_it_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id);

ALTER TABLE stock_reservations
  ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id,
  ADD KEY idx_res_variant (variant_id),
  ADD CONSTRAINT fk_res_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id);

-- ------------------------------------------------------------
-- 5. DOCUMENT LINES: carry the variant so POS / purchase /
--    transfer / adjustment always know which Size × Colour moved
-- ------------------------------------------------------------

ALTER TABLE quotation_items        ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_qi_variant (variant_id);
ALTER TABLE sales_order_items      ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_soi_variant (variant_id);
ALTER TABLE delivery_items         ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_di_variant (variant_id);
ALTER TABLE sales_invoice_items    ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_sii_variant (variant_id);
ALTER TABLE sales_return_items     ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;
ALTER TABLE purchase_request_items ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;
ALTER TABLE purchase_order_items   ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_poi_variant (variant_id);
ALTER TABLE goods_receipt_items    ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_gri_variant (variant_id);
ALTER TABLE purchase_invoice_items ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id, ADD KEY idx_pii_variant (variant_id);
ALTER TABLE purchase_return_items  ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;
ALTER TABLE stock_transfer_items   ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;
ALTER TABLE stock_adjustment_items ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;
ALTER TABLE stock_count_items      ADD COLUMN IF NOT EXISTS variant_id BIGINT UNSIGNED DEFAULT NULL AFTER product_id;

-- ------------------------------------------------------------
-- 6. Convenience view: variant stock rollup (Product × Size × Colour)
--    Reports and the POS picker read this instead of hand-writing joins.
-- ------------------------------------------------------------

CREATE OR REPLACE VIEW vw_variant_stock AS
SELECT
  pv.id               AS variant_id,
  pv.company_id,
  pv.product_id,
  p.name              AS product_name,
  p.sku               AS product_sku,
  pv.sku              AS variant_sku,
  pv.barcode,
  COALESCE(s.name, '—')  AS size_name,
  COALESCE(s.code, '')   AS size_code,
  COALESCE(c.name, '—')  AS color_name,
  COALESCE(c.code, '')   AS color_code,
  c.hex_code,
  COALESCE(pv.cost_price, 0) AS cost_price,
  COALESCE(pv.sale_price, 0) AS sale_price,
  COALESCE(SUM(sb.available_quantity), 0) AS stock_qty,
  COALESCE(SUM(sb.quantity * sb.avg_cost), 0) AS stock_value
FROM product_variants pv
JOIN products p ON p.id = pv.product_id
LEFT JOIN sizes  s ON s.id = pv.size_id
LEFT JOIN colors c ON c.id = pv.color_id
LEFT JOIN stock_balances sb ON sb.variant_id = pv.id
WHERE pv.is_active = 1
GROUP BY pv.id, pv.company_id, pv.product_id, p.name, p.sku, pv.sku, pv.barcode,
         s.name, s.code, c.name, c.code, c.hex_code, pv.cost_price, pv.sale_price;

SET FOREIGN_KEY_CHECKS = 1;
