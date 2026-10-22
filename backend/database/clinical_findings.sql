-- Clinical catalogues + per-visit selections (consultation form).
-- Runtime parity: ClinicService::ensureSchema() creates the same two tables, so
-- this file is for existing installs / DBAs that prefer an explicit migration.
CREATE TABLE IF NOT EXISTS clinical_findings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'examination',
  name VARCHAR(160) NOT NULL,
  name_key VARCHAR(160) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clinical_findings_name (company_id, category, name_key),
  KEY idx_clinical_findings_category (company_id, category, is_active),
  CONSTRAINT fk_clinical_findings_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS visit_clinical_findings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  visit_id BIGINT UNSIGNED NOT NULL,
  finding_id BIGINT UNSIGNED NOT NULL,
  recorded_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_visit_clinical_finding (visit_id, finding_id),
  KEY idx_vcf_finding (finding_id),
  KEY idx_vcf_company (company_id),
  CONSTRAINT fk_vcf_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_vcf_visit FOREIGN KEY (visit_id) REFERENCES visits (id) ON DELETE CASCADE,
  CONSTRAINT fk_vcf_finding FOREIGN KEY (finding_id) REFERENCES clinical_findings (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The retired `visits.symptoms` column is intentionally NOT dropped: historical
-- consultations keep their text. VisitService merges it into `chief_complaint`
-- on read and clears it only when the doctor saves the merged complaint.
