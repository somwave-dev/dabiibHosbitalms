-- Loan received: terms + expense link for repayments. Safe to re-run on MySQL 8+ / MariaDB 10.6+.
ALTER TABLE other_receipts
  ADD COLUMN IF NOT EXISTS due_date DATE DEFAULT NULL AFTER doc_reference,
  ADD COLUMN IF NOT EXISTS repayment_terms VARCHAR(255) DEFAULT NULL AFTER due_date;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS reference_type VARCHAR(40) DEFAULT NULL AFTER description,
  ADD COLUMN IF NOT EXISTS reference_id BIGINT UNSIGNED DEFAULT NULL AFTER reference_type;
