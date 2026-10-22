-- ERP Inventory Management System — Complete Schema
-- Compatible with MySQL 8+ and MariaDB 10.4+
-- Charset: utf8mb4 / utf8mb4_unicode_ci

CREATE DATABASE IF NOT EXISTS erp_inventory
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE erp_inventory;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================
-- CORE / ORGANIZATION
-- ============================================================

CREATE TABLE currencies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(8) NOT NULL,
  name VARCHAR(80) NOT NULL,
  symbol VARCHAR(8) NOT NULL DEFAULT '',
  decimal_places TINYINT UNSIGNED NOT NULL DEFAULT 2,
  is_base TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_currencies_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE companies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(160) NOT NULL,
  legal_name VARCHAR(200) DEFAULT NULL,
  tax_number VARCHAR(60) DEFAULT NULL,
  email VARCHAR(160) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  address TEXT,
  city VARCHAR(80) DEFAULT NULL,
  country VARCHAR(80) DEFAULT NULL,
  currency_id BIGINT UNSIGNED NOT NULL,
  logo_path VARCHAR(255) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_companies_code (code),
  KEY idx_companies_currency (currency_id),
  CONSTRAINT fk_companies_currency FOREIGN KEY (currency_id) REFERENCES currencies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE branches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  address TEXT,
  city VARCHAR(80) DEFAULT NULL,
  is_head_office TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_branches_company_code (company_id, code),
  KEY idx_branches_company (company_id),
  CONSTRAINT fk_branches_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE locations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(160) NOT NULL,
  location_type ENUM('store','warehouse','bin','pos') NOT NULL DEFAULT 'store',
  address TEXT,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_locations_branch_code (branch_id, code),
  KEY idx_locations_company (company_id),
  KEY idx_locations_branch (branch_id),
  CONSTRAINT fk_locations_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_locations_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED DEFAULT NULL,
  setting_key VARCHAR(80) NOT NULL,
  setting_value TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_settings_company_key (company_id, setting_key),
  CONSTRAINT fk_settings_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE document_sequences (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  doc_type VARCHAR(40) NOT NULL,
  prefix VARCHAR(20) NOT NULL,
  next_number INT UNSIGNED NOT NULL DEFAULT 1,
  padding TINYINT UNSIGNED NOT NULL DEFAULT 5,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_doc_seq (company_id, doc_type),
  CONSTRAINT fk_doc_seq_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- AUTH / RBAC
-- ============================================================

CREATE TABLE permissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(80) NOT NULL,
  name VARCHAR(160) NOT NULL,
  module VARCHAR(40) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_permissions_code (code),
  KEY idx_permissions_module (module)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED DEFAULT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) DEFAULT NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_company_code (company_id, code),
  CONSTRAINT fk_roles_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  KEY idx_rp_permission (permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED DEFAULT NULL,
  username VARCHAR(60) NOT NULL,
  email VARCHAR(160) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('active','inactive','locked') NOT NULL DEFAULT 'active',
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME DEFAULT NULL,
  last_login_at DATETIME DEFAULT NULL,
  last_login_ip VARCHAR(45) DEFAULT NULL,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  default_branch_id BIGINT UNSIGNED DEFAULT NULL,
  default_location_id BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_company (company_id),
  KEY idx_users_status (status),
  CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_users_branch FOREIGN KEY (default_branch_id) REFERENCES branches (id),
  CONSTRAINT fk_users_location FOREIGN KEY (default_location_id) REFERENCES locations (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, role_id),
  KEY idx_ur_role (role_id),
  CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_branches (
  user_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, branch_id),
  KEY idx_ub_branch (branch_id),
  CONSTRAINT fk_ub_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_ub_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_locations (
  user_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, location_id),
  KEY idx_ul_location (location_id),
  CONSTRAINT fk_ul_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_ul_location FOREIGN KEY (location_id) REFERENCES locations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_login_attempts_user_time (username, attempted_at),
  KEY idx_login_attempts_ip_time (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- HR
-- ============================================================

CREATE TABLE departments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(30) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_departments_company_code (company_id, code),
  CONSTRAINT fk_departments_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE positions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  department_id BIGINT UNSIGNED DEFAULT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(30) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_positions_company_code (company_id, code),
  KEY idx_positions_dept (department_id),
  CONSTRAINT fk_positions_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_positions_dept FOREIGN KEY (department_id) REFERENCES departments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employees (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED DEFAULT NULL,
  department_id BIGINT UNSIGNED DEFAULT NULL,
  position_id BIGINT UNSIGNED DEFAULT NULL,
  employee_no VARCHAR(40) NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(160) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  hire_date DATE DEFAULT NULL,
  status ENUM('active','inactive','terminated') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_employees_company_no (company_id, employee_no),
  KEY idx_employees_branch (branch_id),
  CONSTRAINT fk_employees_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_employees_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_employees_dept FOREIGN KEY (department_id) REFERENCES departments (id),
  CONSTRAINT fk_employees_position FOREIGN KEY (position_id) REFERENCES positions (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users
  ADD CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees (id);

-- ============================================================
-- PRODUCTS
-- ============================================================

CREATE TABLE categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED DEFAULT NULL,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(40) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_company_code (company_id, code),
  KEY idx_categories_parent (parent_id),
  CONSTRAINT fk_categories_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE brands (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(40) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_brands_company_code (company_id, code),
  CONSTRAINT fk_brands_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(20) NOT NULL,
  is_base TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_units_company_code (company_id, code),
  CONSTRAINT fk_units_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE unit_conversions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  from_unit_id BIGINT UNSIGNED NOT NULL,
  to_unit_id BIGINT UNSIGNED NOT NULL,
  factor DECIMAL(18,6) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_unit_conv (from_unit_id, to_unit_id),
  KEY idx_unit_conv_company (company_id),
  CONSTRAINT fk_unit_conv_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_unit_conv_from FOREIGN KEY (from_unit_id) REFERENCES units (id),
  CONSTRAINT fk_unit_conv_to FOREIGN KEY (to_unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE taxes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(20) NOT NULL,
  rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  is_inclusive TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_taxes_company_code (company_id, code),
  CONSTRAINT fk_taxes_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_methods (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(20) NOT NULL,
  method_type ENUM('cash','bank','card','mobile','credit','other') NOT NULL DEFAULT 'cash',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pm_company_code (company_id, code),
  CONSTRAINT fk_pm_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_terms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(20) NOT NULL,
  days INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pt_company_code (company_id, code),
  CONSTRAINT fk_pt_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  sku VARCHAR(60) NOT NULL,
  barcode VARCHAR(80) DEFAULT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  product_type ENUM('stock','service','bundle') NOT NULL DEFAULT 'stock',
  category_id BIGINT UNSIGNED DEFAULT NULL,
  brand_id BIGINT UNSIGNED DEFAULT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  tax_id BIGINT UNSIGNED DEFAULT NULL,
  cost_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  sale_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  wholesale_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  min_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  max_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  reorder_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  track_batch TINYINT(1) NOT NULL DEFAULT 0,
  track_serial TINYINT(1) NOT NULL DEFAULT 0,
  image_path VARCHAR(255) DEFAULT NULL,
  status ENUM('active','inactive','archived') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_company_sku (company_id, sku),
  UNIQUE KEY uq_products_company_barcode (company_id, barcode),
  KEY idx_products_category (category_id),
  KEY idx_products_brand (brand_id),
  KEY idx_products_name (name),
  KEY idx_products_status (status),
  CONSTRAINT fk_products_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id),
  CONSTRAINT fk_products_brand FOREIGN KEY (brand_id) REFERENCES brands (id),
  CONSTRAINT fk_products_unit FOREIGN KEY (unit_id) REFERENCES units (id),
  CONSTRAINT fk_products_tax FOREIGN KEY (tax_id) REFERENCES taxes (id),
  CONSTRAINT fk_products_created_by FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  factor DECIMAL(18,6) NOT NULL DEFAULT 1.000000,
  is_purchase TINYINT(1) NOT NULL DEFAULT 0,
  is_sale TINYINT(1) NOT NULL DEFAULT 0,
  barcode VARCHAR(80) DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_product_units (product_id, unit_id),
  CONSTRAINT fk_pu_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_pu_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_suppliers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  supplier_sku VARCHAR(80) DEFAULT NULL,
  lead_time_days INT UNSIGNED DEFAULT NULL,
  last_cost DECIMAL(18,4) DEFAULT NULL,
  is_preferred TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_product_suppliers (product_id, supplier_id),
  KEY idx_ps_supplier (supplier_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_bundle_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  bundle_product_id BIGINT UNSIGNED NOT NULL,
  item_product_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL DEFAULT 1.0000,
  PRIMARY KEY (id),
  KEY idx_bundle (bundle_product_id),
  CONSTRAINT fk_bundle_parent FOREIGN KEY (bundle_product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_bundle_item FOREIGN KEY (item_product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE batches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  batch_no VARCHAR(80) NOT NULL,
  expiry_date DATE DEFAULT NULL,
  manufactured_date DATE DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_batches (product_id, batch_no),
  KEY idx_batches_expiry (expiry_date),
  CONSTRAINT fk_batches_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_batches_product FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE serial_numbers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED DEFAULT NULL,
  serial_no VARCHAR(120) NOT NULL,
  status ENUM('in_stock','reserved','sold','returned','scrapped') NOT NULL DEFAULT 'in_stock',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_serials_company_no (company_id, serial_no),
  KEY idx_serials_product (product_id),
  CONSTRAINT fk_serials_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_serials_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_serials_location FOREIGN KEY (location_id) REFERENCES locations (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- CUSTOMERS / SUPPLIERS
-- ============================================================

CREATE TABLE customers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  address TEXT,
  city VARCHAR(80) DEFAULT NULL,
  credit_limit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  payment_term_id BIGINT UNSIGNED DEFAULT NULL,
  opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  current_balance DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customers_company_code (company_id, code),
  KEY idx_customers_name (name),
  CONSTRAINT fk_customers_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_customers_term FOREIGN KEY (payment_term_id) REFERENCES payment_terms (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE suppliers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  address TEXT,
  city VARCHAR(80) DEFAULT NULL,
  credit_limit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  payment_term_id BIGINT UNSIGNED DEFAULT NULL,
  opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  current_balance DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_suppliers_company_code (company_id, code),
  KEY idx_suppliers_name (name),
  CONSTRAINT fk_suppliers_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_suppliers_term FOREIGN KEY (payment_term_id) REFERENCES payment_terms (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE product_suppliers
  ADD CONSTRAINT fk_ps_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_ps_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id);

-- ============================================================
-- INVENTORY ENGINE
-- ============================================================

CREATE TABLE stock_balances (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED DEFAULT NULL,
  quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  reserved_quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  available_quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_stock_balance (location_id, product_id, batch_id),
  KEY idx_stock_company (company_id),
  KEY idx_stock_branch (branch_id),
  KEY idx_stock_product (product_id),
  KEY idx_stock_available (available_quantity),
  CONSTRAINT fk_sb_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_sb_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_sb_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_sb_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sb_batch FOREIGN KEY (batch_id) REFERENCES batches (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE inventory_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED DEFAULT NULL,
  txn_type VARCHAR(40) NOT NULL,
  qty_in DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_out DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_before DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_after DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  reference_type VARCHAR(40) DEFAULT NULL,
  reference_id BIGINT UNSIGNED DEFAULT NULL,
  reference_no VARCHAR(60) DEFAULT NULL,
  notes VARCHAR(255) DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_it_company_date (company_id, created_at),
  KEY idx_it_product (product_id, created_at),
  KEY idx_it_location (location_id),
  KEY idx_it_ref (reference_type, reference_id),
  KEY idx_it_type (txn_type),
  CONSTRAINT fk_it_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_it_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_it_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_it_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_it_batch FOREIGN KEY (batch_id) REFERENCES batches (id),
  CONSTRAINT fk_it_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED DEFAULT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  reference_type VARCHAR(40) NOT NULL,
  reference_id BIGINT UNSIGNED NOT NULL,
  status ENUM('active','released','consumed') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_res_ref (reference_type, reference_id),
  KEY idx_res_status (status),
  CONSTRAINT fk_res_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_res_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_res_product FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- PURCHASING
-- ============================================================

CREATE TABLE purchase_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  request_no VARCHAR(40) NOT NULL,
  requested_by BIGINT UNSIGNED DEFAULT NULL,
  request_date DATE NOT NULL,
  needed_date DATE DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pr_company_no (company_id, request_no),
  KEY idx_pr_branch (branch_id),
  KEY idx_pr_status (status),
  CONSTRAINT fk_pr_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_pr_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_pr_user FOREIGN KEY (requested_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_request_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_request_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  notes VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_pri_pr (purchase_request_id),
  CONSTRAINT fk_pri_pr FOREIGN KEY (purchase_request_id) REFERENCES purchase_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_pri_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_pri_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_request_id BIGINT UNSIGNED DEFAULT NULL,
  po_no VARCHAR(40) NOT NULL,
  po_date DATE NOT NULL,
  expected_date DATE DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  approved_by BIGINT UNSIGNED DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_po_company_no (company_id, po_no),
  KEY idx_po_supplier (supplier_id),
  KEY idx_po_status (status),
  CONSTRAINT fk_po_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_po_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_po_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
  CONSTRAINT fk_po_pr FOREIGN KEY (purchase_request_id) REFERENCES purchase_requests (id),
  CONSTRAINT fk_po_created FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  qty_received DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_poi_po (purchase_order_id),
  CONSTRAINT fk_poi_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_poi_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE goods_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  grn_no VARCHAR(40) NOT NULL,
  grn_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_grn_company_no (company_id, grn_no),
  KEY idx_grn_po (purchase_order_id),
  KEY idx_grn_status (status),
  CONSTRAINT fk_grn_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_grn_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_grn_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_grn_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id),
  CONSTRAINT fk_grn_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
  CONSTRAINT fk_grn_created FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE goods_receipt_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  goods_receipt_id BIGINT UNSIGNED NOT NULL,
  purchase_order_item_id BIGINT UNSIGNED DEFAULT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  batch_no VARCHAR(80) DEFAULT NULL,
  expiry_date DATE DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_gri_grn (goods_receipt_id),
  CONSTRAINT fk_gri_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id) ON DELETE CASCADE,
  CONSTRAINT fk_gri_poi FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items (id),
  CONSTRAINT fk_gri_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_gri_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_order_id BIGINT UNSIGNED DEFAULT NULL,
  goods_receipt_id BIGINT UNSIGNED DEFAULT NULL,
  invoice_no VARCHAR(40) NOT NULL,
  supplier_invoice_no VARCHAR(80) DEFAULT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  paid_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pi_company_no (company_id, invoice_no),
  KEY idx_pi_supplier (supplier_id),
  KEY idx_pi_status (status),
  CONSTRAINT fk_pi_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_pi_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_pi_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
  CONSTRAINT fk_pi_po FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id),
  CONSTRAINT fk_pi_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts (id),
  CONSTRAINT fk_pi_created FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_invoice_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_invoice_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_pii_pi (purchase_invoice_id),
  CONSTRAINT fk_pii_pi FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_pii_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_pii_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_invoice_id BIGINT UNSIGNED DEFAULT NULL,
  return_no VARCHAR(40) NOT NULL,
  return_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pret_company_no (company_id, return_no),
  CONSTRAINT fk_pret_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_pret_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_pret_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_pret_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
  CONSTRAINT fk_pret_pi FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_return_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_return_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_preti_ret (purchase_return_id),
  CONSTRAINT fk_preti_ret FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns (id) ON DELETE CASCADE,
  CONSTRAINT fk_preti_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_preti_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SALES
-- ============================================================

CREATE TABLE quotations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  quotation_no VARCHAR(40) NOT NULL,
  quotation_date DATE NOT NULL,
  valid_until DATE DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_quot_company_no (company_id, quotation_no),
  KEY idx_quot_customer (customer_id),
  CONSTRAINT fk_quot_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_quot_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_quot_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE quotation_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quotation_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_qi_q (quotation_id),
  CONSTRAINT fk_qi_q FOREIGN KEY (quotation_id) REFERENCES quotations (id) ON DELETE CASCADE,
  CONSTRAINT fk_qi_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_qi_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  quotation_id BIGINT UNSIGNED DEFAULT NULL,
  so_no VARCHAR(40) NOT NULL,
  so_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  reserved TINYINT(1) NOT NULL DEFAULT 0,
  subtotal DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_so_company_no (company_id, so_no),
  KEY idx_so_customer (customer_id),
  KEY idx_so_status (status),
  CONSTRAINT fk_so_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_so_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_so_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_so_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_so_quot FOREIGN KEY (quotation_id) REFERENCES quotations (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sales_order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  qty_delivered DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_soi_so (sales_order_id),
  CONSTRAINT fk_soi_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_soi_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_soi_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE deliveries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  sales_order_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  delivery_no VARCHAR(40) NOT NULL,
  delivery_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dn_company_no (company_id, delivery_no),
  KEY idx_dn_so (sales_order_id),
  CONSTRAINT fk_dn_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_dn_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_dn_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_dn_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders (id),
  CONSTRAINT fk_dn_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE delivery_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  delivery_id BIGINT UNSIGNED NOT NULL,
  sales_order_item_id BIGINT UNSIGNED DEFAULT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_di_dn (delivery_id),
  CONSTRAINT fk_di_dn FOREIGN KEY (delivery_id) REFERENCES deliveries (id) ON DELETE CASCADE,
  CONSTRAINT fk_di_soi FOREIGN KEY (sales_order_item_id) REFERENCES sales_order_items (id),
  CONSTRAINT fk_di_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_di_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED DEFAULT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  sales_order_id BIGINT UNSIGNED DEFAULT NULL,
  delivery_id BIGINT UNSIGNED DEFAULT NULL,
  invoice_no VARCHAR(40) NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE DEFAULT NULL,
  invoice_type ENUM('standard','pos') NOT NULL DEFAULT 'standard',
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  paid_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  cogs_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_si_company_no (company_id, invoice_no),
  KEY idx_si_customer (customer_id),
  KEY idx_si_status (status),
  KEY idx_si_date (invoice_date),
  CONSTRAINT fk_si_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_si_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_si_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_si_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_si_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders (id),
  CONSTRAINT fk_si_dn FOREIGN KEY (delivery_id) REFERENCES deliveries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_invoice_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sales_invoice_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  tax_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_sii_si (sales_invoice_id),
  CONSTRAINT fk_sii_si FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_sii_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sii_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  sales_invoice_id BIGINT UNSIGNED DEFAULT NULL,
  return_no VARCHAR(40) NOT NULL,
  return_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  total_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  cash_refund_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  refund_method VARCHAR(20) DEFAULT NULL,
  money_account_id BIGINT UNSIGNED DEFAULT NULL,
  cogs_reversal_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sret_company_no (company_id, return_no),
  CONSTRAINT fk_sret_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_sret_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_sret_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_sret_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_sret_si FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_return_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sales_return_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_sreti_ret (sales_return_id),
  CONSTRAINT fk_sreti_ret FOREIGN KEY (sales_return_id) REFERENCES sales_returns (id) ON DELETE CASCADE,
  CONSTRAINT fk_sreti_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sreti_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- TRANSFERS / ADJUSTMENTS / COUNTS
-- ============================================================

CREATE TABLE stock_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  transfer_no VARCHAR(40) NOT NULL,
  from_branch_id BIGINT UNSIGNED NOT NULL,
  from_location_id BIGINT UNSIGNED NOT NULL,
  to_branch_id BIGINT UNSIGNED NOT NULL,
  to_location_id BIGINT UNSIGNED NOT NULL,
  transfer_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  approved_by BIGINT UNSIGNED DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  shipped_by BIGINT UNSIGNED DEFAULT NULL,
  shipped_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_st_company_no (company_id, transfer_no),
  KEY idx_st_status (status),
  CONSTRAINT fk_st_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_st_from_branch FOREIGN KEY (from_branch_id) REFERENCES branches (id),
  CONSTRAINT fk_st_from_loc FOREIGN KEY (from_location_id) REFERENCES locations (id),
  CONSTRAINT fk_st_to_branch FOREIGN KEY (to_branch_id) REFERENCES branches (id),
  CONSTRAINT fk_st_to_loc FOREIGN KEY (to_location_id) REFERENCES locations (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_transfer_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  stock_transfer_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(18,4) NOT NULL,
  qty_shipped DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_received DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_sti_st (stock_transfer_id),
  CONSTRAINT fk_sti_st FOREIGN KEY (stock_transfer_id) REFERENCES stock_transfers (id) ON DELETE CASCADE,
  CONSTRAINT fk_sti_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sti_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_adjustments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  adjustment_no VARCHAR(40) NOT NULL,
  adjustment_date DATE NOT NULL,
  adjustment_type ENUM('increase','decrease','count_variance') NOT NULL,
  reason VARCHAR(255) DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  approved_by BIGINT UNSIGNED DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sa_company_no (company_id, adjustment_no),
  KEY idx_sa_status (status),
  CONSTRAINT fk_sa_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_sa_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_sa_location FOREIGN KEY (location_id) REFERENCES locations (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_adjustment_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  stock_adjustment_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  qty_system DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_actual DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_diff DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_sai_sa (stock_adjustment_id),
  CONSTRAINT fk_sai_sa FOREIGN KEY (stock_adjustment_id) REFERENCES stock_adjustments (id) ON DELETE CASCADE,
  CONSTRAINT fk_sai_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sai_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_counts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  count_no VARCHAR(40) NOT NULL,
  count_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  notes TEXT,
  approved_by BIGINT UNSIGNED DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  stock_adjustment_id BIGINT UNSIGNED DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sc_company_no (company_id, count_no),
  KEY idx_sc_status (status),
  CONSTRAINT fk_sc_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_sc_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_sc_location FOREIGN KEY (location_id) REFERENCES locations (id),
  CONSTRAINT fk_sc_adj FOREIGN KEY (stock_adjustment_id) REFERENCES stock_adjustments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_count_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  stock_count_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  qty_system DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  qty_counted DECIMAL(18,4) DEFAULT NULL,
  qty_diff DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_sci_sc (stock_count_id),
  CONSTRAINT fk_sci_sc FOREIGN KEY (stock_count_id) REFERENCES stock_counts (id) ON DELETE CASCADE,
  CONSTRAINT fk_sci_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT fk_sci_unit FOREIGN KEY (unit_id) REFERENCES units (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- ACCOUNTING
-- ============================================================

CREATE TABLE accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED DEFAULT NULL,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(160) NOT NULL,
  account_type ENUM('asset','liability','equity','revenue','expense') NOT NULL,
  account_subtype VARCHAR(40) DEFAULT NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_company_code (company_id, code),
  KEY idx_accounts_type (account_type),
  CONSTRAINT fk_accounts_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_accounts_parent FOREIGN KEY (parent_id) REFERENCES accounts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE journal_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED DEFAULT NULL,
  entry_no VARCHAR(40) NOT NULL,
  entry_date DATE NOT NULL,
  reference_type VARCHAR(40) DEFAULT NULL,
  reference_id BIGINT UNSIGNED DEFAULT NULL,
  reference_no VARCHAR(60) DEFAULT NULL,
  memo VARCHAR(255) DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  total_debit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  total_credit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  reversed_by_id BIGINT UNSIGNED DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_je_company_no (company_id, entry_no),
  KEY idx_je_date (entry_date),
  KEY idx_je_ref (reference_type, reference_id),
  CONSTRAINT fk_je_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_je_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE journal_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  journal_entry_id BIGINT UNSIGNED NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  description VARCHAR(255) DEFAULT NULL,
  debit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  credit DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (id),
  KEY idx_jl_je (journal_entry_id),
  KEY idx_jl_account (account_id),
  CONSTRAINT fk_jl_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE CASCADE,
  CONSTRAINT fk_jl_account FOREIGN KEY (account_id) REFERENCES accounts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  payment_no VARCHAR(40) NOT NULL,
  payment_date DATE NOT NULL,
  party_type ENUM('customer','supplier') NOT NULL,
  customer_id BIGINT UNSIGNED DEFAULT NULL,
  supplier_id BIGINT UNSIGNED DEFAULT NULL,
  payment_method_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(18,4) NOT NULL,
  allocated_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  direction ENUM('in','out') NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
  notes TEXT,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pay_company_no (company_id, payment_no),
  KEY idx_pay_customer (customer_id),
  KEY idx_pay_supplier (supplier_id),
  CONSTRAINT fk_pay_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_pay_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_pay_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_pay_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
  CONSTRAINT fk_pay_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id),
  CONSTRAINT fk_pay_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id BIGINT UNSIGNED NOT NULL,
  invoice_type ENUM('sales','purchase') NOT NULL,
  sales_invoice_id BIGINT UNSIGNED DEFAULT NULL,
  purchase_invoice_id BIGINT UNSIGNED DEFAULT NULL,
  amount DECIMAL(18,4) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pa_payment (payment_id),
  CONSTRAINT fk_pa_payment FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_si FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices (id),
  CONSTRAINT fk_pa_pi FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  expense_no VARCHAR(40) NOT NULL,
  expense_date DATE NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  payment_method_id BIGINT UNSIGNED DEFAULT NULL,
  amount DECIMAL(18,4) NOT NULL,
  description VARCHAR(255) DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  journal_entry_id BIGINT UNSIGNED DEFAULT NULL,
  approved_by BIGINT UNSIGNED DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  posted_by BIGINT UNSIGNED DEFAULT NULL,
  posted_at DATETIME DEFAULT NULL,
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exp_company_no (company_id, expense_no),
  CONSTRAINT fk_exp_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_exp_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  CONSTRAINT fk_exp_account FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT fk_exp_pm FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id),
  CONSTRAINT fk_exp_je FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- NOTIFICATIONS / AUDIT
-- ============================================================

CREATE TABLE notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  n_type VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT,
  reference_type VARCHAR(40) DEFAULT NULL,
  reference_id BIGINT UNSIGNED DEFAULT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_user_read (user_id, is_read),
  KEY idx_notif_company (company_id, created_at),
  CONSTRAINT fk_notif_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED DEFAULT NULL,
  branch_id BIGINT UNSIGNED DEFAULT NULL,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  action VARCHAR(40) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED DEFAULT NULL,
  old_values JSON DEFAULT NULL,
  new_values JSON DEFAULT NULL,
  ip_address VARCHAR(45) DEFAULT NULL,
  user_agent VARCHAR(255) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_company_time (company_id, created_at),
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_user (user_id),
  KEY idx_audit_action (action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SEED: CURRENCIES
-- ============================================================

INSERT INTO currencies (code, name, symbol, decimal_places, is_base, is_active) VALUES
  ('USD', 'US Dollar', '$', 2, 1, 1),
  ('EUR', 'Euro', '€', 2, 0, 1),
  ('GBP', 'British Pound', '£', 2, 0, 1),
  ('KES', 'Kenyan Shilling', 'KSh', 2, 0, 1),
  ('SOS', 'Somali Shilling', 'S', 2, 0, 1),
  ('AED', 'UAE Dirham', 'د.إ', 2, 0, 1);

-- ============================================================
-- SEED: PERMISSIONS
-- ============================================================

INSERT INTO permissions (code, name, module) VALUES
  ('dashboard.view', 'View dashboard', 'dashboard'),
  ('companies.manage', 'Manage companies', 'settings'),
  ('branches.view', 'View branches', 'settings'),
  ('branches.manage', 'Manage branches', 'settings'),
  ('locations.view', 'View locations', 'settings'),
  ('locations.manage', 'Manage locations', 'settings'),
  ('products.view', 'View products', 'products'),
  ('products.create', 'Create products', 'products'),
  ('products.update', 'Update products', 'products'),
  ('products.delete', 'Archive products', 'products'),
  ('categories.manage', 'Manage categories', 'products'),
  ('brands.manage', 'Manage brands', 'products'),
  ('units.manage', 'Manage units', 'products'),
  ('inventory.view', 'View inventory', 'inventory'),
  ('inventory.adjust', 'Adjust stock', 'inventory'),
  ('inventory.transfer', 'Transfer stock', 'inventory'),
  ('inventory.count', 'Stock count', 'inventory'),
  ('inventory.approve', 'Approve inventory documents', 'inventory'),
  ('purchases.view', 'View purchases', 'purchases'),
  ('purchases.create', 'Create purchases', 'purchases'),
  ('purchases.approve', 'Approve purchases', 'purchases'),
  ('purchases.receive', 'Receive goods', 'purchases'),
  ('purchases.invoice', 'Purchase invoices', 'purchases'),
  ('purchases.return', 'Purchase returns', 'purchases'),
  ('sales.view', 'View sales', 'sales'),
  ('sales.create', 'Create sales', 'sales'),
  ('sales.approve', 'Approve sales', 'sales'),
  ('sales.deliver', 'Deliver sales', 'sales'),
  ('sales.invoice', 'Sales invoices', 'sales'),
  ('sales.return', 'Sales returns', 'sales'),
  ('pos.use', 'Use POS', 'sales'),
  ('customers.view', 'View customers', 'customers'),
  ('customers.manage', 'Manage customers', 'customers'),
  ('suppliers.view', 'View suppliers', 'suppliers'),
  ('suppliers.manage', 'Manage suppliers', 'suppliers'),
  ('accounting.view', 'View accounting', 'accounting'),
  ('accounting.post', 'Post journals', 'accounting'),
  ('accounting.manage', 'Manage chart of accounts', 'accounting'),
  ('payments.manage', 'Manage payments', 'accounting'),
  ('expenses.manage', 'Manage expenses', 'accounting'),
  ('other_receipts.manage', 'Manage other receipts', 'accounting'),
  ('employees.view', 'View employees', 'employees'),
  ('employees.manage', 'Manage employees', 'employees'),
  ('users.manage', 'Manage users', 'settings'),
  ('roles.manage', 'Manage roles', 'settings'),
  ('reports.view', 'View reports', 'reports'),
  ('settings.manage', 'Manage settings', 'settings'),
  ('audit.view', 'View audit logs', 'settings'),
  ('notifications.view', 'View notifications', 'dashboard'),
  ('search.use', 'Global search', 'dashboard');

SET FOREIGN_KEY_CHECKS = 1;
