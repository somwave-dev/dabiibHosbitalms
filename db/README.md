# Database backups

Put `mysqldump` dumps here (see docs/CLOTHING-MIGRATION.md section 4):

    mysqldump -u root look90 > db\look90_backup.sql

The pharmacy-era dumps that used to live here were removed:

* erp_inventory (2).sql - a phpMyAdmin copy of the schema; the canonical one is
  backend/database/erp_inventory_complete.sql
* look90_backup_before_wipe.sql - the pre-wipe dump (pharmacy products, sales,
  returns). The untouched abuhurayrapharmacy database is still in MySQL if that
  data is ever needed.
