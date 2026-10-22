-- Optional: speeds RealtimeService head / delta queries (company-scoped cursor).
-- Safe to run once on production if EXPLAIN on audit delta shows full scans.
ALTER TABLE audit_logs
  ADD KEY idx_audit_company_id (company_id, id);
