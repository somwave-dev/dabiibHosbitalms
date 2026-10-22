-- Reusable picklists for the laboratory test form: specimen types and units.
--
-- Runtime parity: ClinicService::ensureSchema() creates the same table on the
-- first clinic request, so this file is for existing installs / DBAs that
-- prefer an explicit migration.
--
-- `lab_tests.specimen` and `lab_tests.unit` are NOT changed or replaced. They
-- keep the exact text saved on every historical test; this table only feeds the
-- dropdowns and is seeded from those columns plus the common starter values.
CREATE TABLE IF NOT EXISTS lab_catalog_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  option_kind VARCHAR(20) NOT NULL,
  name VARCHAR(80) NOT NULL,
  name_key VARCHAR(80) NOT NULL,
  sort_order INT NOT NULL DEFAULT 1000,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lab_catalog_option (company_id, option_kind, name_key),
  KEY idx_lab_catalog_kind (company_id, option_kind, is_active, sort_order),
  CONSTRAINT fk_lab_catalog_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
