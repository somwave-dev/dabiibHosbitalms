-- Party / document links for other receipts (supplier refunds, etc.). Safe to re-run.
ALTER TABLE other_receipts
  ADD COLUMN IF NOT EXISTS supplier_id BIGINT UNSIGNED DEFAULT NULL AFTER customer_id,
  ADD COLUMN IF NOT EXISTS party_type VARCHAR(20) DEFAULT NULL AFTER supplier_id,
  ADD COLUMN IF NOT EXISTS link_type VARCHAR(40) DEFAULT NULL AFTER party_type,
  ADD COLUMN IF NOT EXISTS link_id BIGINT UNSIGNED DEFAULT NULL AFTER link_type;
