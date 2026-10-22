-- ============================================================
-- Look90 — product image gallery
-- One product can hold many images (front / back / colours / fabric …).
-- products.image_path stays as the mirrored "primary" image so invoices,
-- the POS and older screens keep working unchanged.
--
-- Run:  mysql -u root look90 < backend/database/product_images.sql
-- ============================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS product_images (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED DEFAULT NULL,
  file_path VARCHAR(255) NOT NULL,
  alt_text VARCHAR(160) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_product_images_path (file_path),
  KEY idx_product_images_product (product_id, sort_order),
  KEY idx_product_images_variant (variant_id),
  CONSTRAINT fk_product_images_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_product_images_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Adopt any pre-existing single image as the first gallery image.
INSERT IGNORE INTO product_images (company_id, product_id, file_path, alt_text, sort_order, is_primary)
SELECT p.company_id, p.id, p.image_path, p.name, 0, 1
FROM products p
WHERE p.image_path IS NOT NULL AND p.image_path <> '';
