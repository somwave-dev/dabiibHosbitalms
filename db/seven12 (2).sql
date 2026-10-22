-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Oct 04, 2026 at 04:49 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `seven12`
--

-- --------------------------------------------------------

--
-- Table structure for table `accounts`
--

CREATE TABLE `accounts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `parent_id` bigint(20) UNSIGNED DEFAULT NULL,
  `code` varchar(20) NOT NULL,
  `name` varchar(160) NOT NULL,
  `account_type` enum('asset','liability','equity','revenue','expense') NOT NULL,
  `account_subtype` varchar(40) DEFAULT NULL,
  `is_system` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `accounts`
--

INSERT INTO `accounts` (`id`, `company_id`, `parent_id`, `code`, `name`, `account_type`, `account_subtype`, `is_system`, `is_active`, `created_at`, `updated_at`) VALUES
(22, 1, NULL, '1030', 'Mobile Money', 'asset', 'mobile', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(23, 1, 22, '1031', 'EVC Plus', 'asset', 'mobile', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(24, 1, 22, '1032', 'Zaad', 'asset', 'mobile', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(25, 1, 22, '1033', 'Sahal', 'asset', 'mobile', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(26, 1, NULL, '1040', 'Card & Digital', 'asset', 'card', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(27, 1, 26, '1041', 'Card Receivables', 'asset', 'card', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01'),
(28, 1, 26, '1051', 'Digital Wallet', 'asset', 'wallet', 1, 1, '2026-10-04 17:03:01', '2026-10-04 17:03:01');

-- --------------------------------------------------------

--
-- Table structure for table `appointments`
--

CREATE TABLE `appointments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `department_id` bigint(20) UNSIGNED DEFAULT NULL,
  `appointment_no` varchar(40) NOT NULL,
  `appointment_date` date NOT NULL,
  `appointment_time` time DEFAULT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `consultation_fee` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `charge_consultation` tinyint(1) NOT NULL DEFAULT 1,
  `consultation_discount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `status` varchar(30) NOT NULL DEFAULT 'scheduled',
  `checked_in_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED DEFAULT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `action` varchar(40) NOT NULL,
  `entity_type` varchar(60) NOT NULL,
  `entity_id` bigint(20) UNSIGNED DEFAULT NULL,
  `old_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`old_values`)),
  `new_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`new_values`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `audit_logs`
--

INSERT INTO `audit_logs` (`id`, `company_id`, `branch_id`, `user_id`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `ip_address`, `user_agent`, `created_at`) VALUES
(1, 1, 1, 1, 'LOGIN', 'user', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36', '2026-10-03 11:14:19');

-- --------------------------------------------------------

--
-- Table structure for table `batches`
--

CREATE TABLE `batches` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `batch_no` varchar(80) NOT NULL,
  `expiry_date` date DEFAULT NULL,
  `manufactured_date` date DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `branches`
--

CREATE TABLE `branches` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(160) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `is_head_office` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branches`
--

INSERT INTO `branches` (`id`, `company_id`, `code`, `name`, `email`, `phone`, `address`, `city`, `is_head_office`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'HQ', 'Head Office', NULL, NULL, NULL, 'Hargeisa', 0, 1, '2026-09-13 01:43:41', '2026-09-14 18:35:57'),
(2, 1, 'BRB', 'Berbera Branch', NULL, NULL, NULL, 'Berbera', 0, 0, '2026-09-13 01:43:41', '2026-09-14 18:36:08'),
(3, 1, 'BRG', 'Gabiley Branch', NULL, NULL, NULL, 'Gabiley', 0, 0, '2026-09-13 01:43:41', '2026-09-14 18:36:06'),
(4, 1, 'BSX', 'Branch Suqa Xolaha', NULL, NULL, NULL, 'Mogadishu', 0, 0, '2026-09-14 18:27:51', '2026-09-14 18:38:20');

-- --------------------------------------------------------

--
-- Table structure for table `brands`
--

CREATE TABLE `brands` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(160) NOT NULL,
  `code` varchar(40) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cash_sessions`
--

CREATE TABLE `cash_sessions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `money_account_id` bigint(20) UNSIGNED NOT NULL,
  `session_no` varchar(40) NOT NULL,
  `session_date` date NOT NULL,
  `cashier_id` bigint(20) UNSIGNED NOT NULL,
  `opened_at` datetime NOT NULL,
  `opening_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `closed_at` datetime DEFAULT NULL,
  `expected_amount` decimal(18,4) DEFAULT NULL,
  `actual_amount` decimal(18,4) DEFAULT NULL,
  `variance_amount` decimal(18,4) DEFAULT NULL,
  `cash_in_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `cash_out_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `breakdown_json` longtext DEFAULT NULL,
  `variance_reason` varchar(120) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `status` enum('open','closed','void') NOT NULL DEFAULT 'open',
  `closed_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cash_session_counts`
--

CREATE TABLE `cash_session_counts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `cash_session_id` bigint(20) UNSIGNED NOT NULL,
  `denomination` decimal(18,4) NOT NULL,
  `quantity` int(11) NOT NULL DEFAULT 0,
  `line_amount` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `categories`
--

CREATE TABLE `categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `parent_id` bigint(20) UNSIGNED DEFAULT NULL,
  `name` varchar(160) NOT NULL,
  `description` text DEFAULT NULL,
  `code` varchar(40) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `colors`
--

CREATE TABLE `colors` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(60) NOT NULL,
  `code` varchar(24) NOT NULL,
  `hex_code` varchar(9) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `companies`
--

CREATE TABLE `companies` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(160) NOT NULL,
  `legal_name` varchar(200) DEFAULT NULL,
  `tax_number` varchar(60) DEFAULT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `country` varchar(80) DEFAULT NULL,
  `currency_id` bigint(20) UNSIGNED NOT NULL,
  `logo_path` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `companies`
--

INSERT INTO `companies` (`id`, `code`, `name`, `legal_name`, `tax_number`, `email`, `phone`, `address`, `city`, `country`, `currency_id`, `logo_path`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'HORIZON', 'seven12  Pharmacy & Clinic', 'Seven12  Pharmacy & Clinic', 'TAX-100200', 'info@seven12pharmacyandclinic.local', '+252-615-060068', 'waabari, Road Liberia, Mogadishu', 'Mogadishu', 'Somaliland', 1, 'branding/logo-main-1-1789387789.png', 1, '2026-09-13 01:43:41', '2026-09-27 00:53:32');

-- --------------------------------------------------------

--
-- Table structure for table `currencies`
--

CREATE TABLE `currencies` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(8) NOT NULL,
  `name` varchar(80) NOT NULL,
  `symbol` varchar(8) NOT NULL DEFAULT '',
  `decimal_places` tinyint(3) UNSIGNED NOT NULL DEFAULT 2,
  `is_base` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `currencies`
--

INSERT INTO `currencies` (`id`, `code`, `name`, `symbol`, `decimal_places`, `is_base`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'USD', 'US Dollar', '$', 2, 1, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06'),
(2, 'EUR', 'Euro', '€', 2, 0, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06'),
(3, 'GBP', 'British Pound', '£', 2, 0, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06'),
(4, 'KES', 'Kenyan Shilling', 'KSh', 2, 0, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06'),
(5, 'SOS', 'Somali Shilling', 'S', 2, 0, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06'),
(6, 'AED', 'UAE Dirham', 'د.إ', 2, 0, 1, '2026-09-13 01:43:06', '2026-09-13 01:43:06');

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

CREATE TABLE `customers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(160) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `credit_limit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `payment_term_id` bigint(20) UNSIGNED DEFAULT NULL,
  `opening_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `current_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`id`, `company_id`, `code`, `name`, `email`, `phone`, `supplier_id`, `address`, `city`, `credit_limit`, `payment_term_id`, `opening_balance`, `current_balance`, `status`, `created_at`, `updated_at`, `archived_at`) VALUES
(118, 1, 'WALK', 'Walk-in Customer', NULL, NULL, NULL, NULL, NULL, 0.0000, 1, 0.0000, 0.0000, 'active', '2026-10-03 11:11:04', '2026-10-03 11:11:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `deliveries`
--

CREATE TABLE `deliveries` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `sales_order_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `delivery_no` varchar(40) NOT NULL,
  `delivery_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `delivery_items`
--

CREATE TABLE `delivery_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `delivery_id` bigint(20) UNSIGNED NOT NULL,
  `sales_order_item_id` bigint(20) UNSIGNED DEFAULT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `departments`
--

CREATE TABLE `departments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL,
  `code` varchar(30) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `departments`
--

INSERT INTO `departments` (`id`, `company_id`, `name`, `code`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Management', 'MGT', 1, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(2, 1, 'Administration', 'DEPT-00001', 1, '2026-09-14 17:23:27', '2026-09-14 17:23:27'),
(3, 1, 'sales', 'DEPT-00002', 1, '2026-09-14 18:30:21', '2026-09-14 18:30:21'),
(4, 1, 'Cashier', 'DEPT-00003', 1, '2026-09-14 18:44:13', '2026-09-14 18:44:13');

-- --------------------------------------------------------

--
-- Table structure for table `diagnoses`
--

CREATE TABLE `diagnoses` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `visit_id` bigint(20) UNSIGNED DEFAULT NULL,
  `doctor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `icd_code` varchar(20) DEFAULT NULL,
  `description` varchar(255) NOT NULL,
  `diagnosis_type` enum('primary','secondary','differential') NOT NULL DEFAULT 'primary',
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `doctors`
--

CREATE TABLE `doctors` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `employee_id` bigint(20) UNSIGNED DEFAULT NULL,
  `department_id` bigint(20) UNSIGNED DEFAULT NULL,
  `doctor_no` varchar(40) NOT NULL,
  `full_name` varchar(160) NOT NULL,
  `specialization` varchar(120) DEFAULT NULL,
  `specialization_id` bigint(20) UNSIGNED DEFAULT NULL,
  `license_no` varchar(80) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(160) DEFAULT NULL,
  `consultation_fee` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `auto_charge_consultation` tinyint(1) NOT NULL DEFAULT 1,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `document_sequences`
--

CREATE TABLE `document_sequences` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `doc_type` varchar(40) NOT NULL,
  `prefix` varchar(20) NOT NULL,
  `next_number` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `padding` tinyint(3) UNSIGNED NOT NULL DEFAULT 5,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `document_sequences`
--

INSERT INTO `document_sequences` (`id`, `company_id`, `doc_type`, `prefix`, `next_number`, `padding`, `created_at`, `updated_at`) VALUES
(1, 1, 'PR', 'PR-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(2, 1, 'PO', 'PO-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(3, 1, 'GRN', 'GRN-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(4, 1, 'PI', 'PI-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(5, 1, 'QT', 'QT-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(6, 1, 'SO', 'SO-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(7, 1, 'DN', 'DN-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(8, 1, 'SI', 'INV-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(9, 1, 'PAY', 'PAY-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(10, 1, 'JE', 'JE-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(11, 1, 'TR', 'TR-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(12, 1, 'ADJ', 'ADJ-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(13, 1, 'CNT', 'CNT-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(14, 1, 'EXP', 'EXP-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(15, 1, 'PRT', 'PRT-', 1, 5, '2026-09-14 14:29:51', '2026-10-03 11:11:04'),
(16, 1, 'SRT', 'SRT-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(17, 1, 'CUST', 'C-', 1, 5, '2026-09-14 15:36:45', '2026-10-03 11:11:04'),
(18, 1, 'SKU', 'SKU-', 1, 5, '2026-09-14 16:11:34', '2026-10-03 11:11:04'),
(19, 1, 'DEPT', 'DEPT-', 1, 5, '2026-09-14 17:23:27', '2026-09-15 01:46:10'),
(20, 1, 'POSN', 'POS-', 1, 5, '2026-09-14 17:23:49', '2026-09-15 01:46:10'),
(21, 1, 'EMP', 'EMP-', 1, 5, '2026-09-14 17:24:10', '2026-10-03 11:11:04'),
(22, 1, 'MAC', 'MAC-', 1, 5, '2026-09-14 17:59:12', '2026-09-15 01:46:10'),
(23, 1, 'SUP', 'S-', 1, 5, '2026-09-15 03:28:14', '2026-10-03 11:11:04'),
(24, 1, 'MRN', 'MRN-', 1, 5, '2026-09-27 01:01:52', '2026-10-03 11:11:04'),
(25, 1, 'DOC', 'DOC-', 1, 5, '2026-09-27 01:02:41', '2026-10-03 11:11:04'),
(26, 1, 'APPT', 'APPT-', 1, 5, '2026-09-27 01:03:21', '2026-10-03 11:11:04'),
(27, 1, 'VIS', 'VIS-', 1, 5, '2026-09-27 01:16:36', '2026-10-03 11:11:04'),
(28, 1, 'LAB', 'LAB-', 1, 5, '2026-09-27 12:19:22', '2026-10-03 11:11:04'),
(29, 1, 'RX', 'RX-', 1, 5, '2026-09-29 15:36:49', '2026-10-03 11:11:04');

-- --------------------------------------------------------

--
-- Table structure for table `employees`
--

CREATE TABLE `employees` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `department_id` bigint(20) UNSIGNED DEFAULT NULL,
  `position_id` bigint(20) UNSIGNED DEFAULT NULL,
  `specialization_id` bigint(20) UNSIGNED DEFAULT NULL,
  `employee_no` varchar(40) NOT NULL,
  `first_name` varchar(80) NOT NULL,
  `last_name` varchar(80) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `hire_date` date DEFAULT NULL,
  `status` enum('active','inactive','terminated') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `expenses`
--

CREATE TABLE `expenses` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `expense_no` varchar(40) NOT NULL,
  `expense_date` date NOT NULL,
  `account_id` bigint(20) UNSIGNED NOT NULL,
  `payment_method_id` bigint(20) UNSIGNED DEFAULT NULL,
  `money_account_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` decimal(18,4) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_by` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `goods_receipts`
--

CREATE TABLE `goods_receipts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `grn_no` varchar(40) NOT NULL,
  `grn_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `goods_receipt_items`
--

CREATE TABLE `goods_receipt_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `goods_receipt_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_item_id` bigint(20) UNSIGNED DEFAULT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `batch_no` varchar(80) DEFAULT NULL,
  `expiry_date` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `inventory_transactions`
--

CREATE TABLE `inventory_transactions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `batch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `txn_type` varchar(40) NOT NULL,
  `qty_in` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_out` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_before` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_after` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `reference_type` varchar(40) DEFAULT NULL,
  `reference_id` bigint(20) UNSIGNED DEFAULT NULL,
  `reference_no` varchar(60) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `journal_entries`
--

CREATE TABLE `journal_entries` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `entry_no` varchar(40) NOT NULL,
  `entry_date` date NOT NULL,
  `reference_type` varchar(40) DEFAULT NULL,
  `reference_id` bigint(20) UNSIGNED DEFAULT NULL,
  `reference_no` varchar(60) DEFAULT NULL,
  `memo` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `total_debit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_credit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `reversed_by_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `journal_lines`
--

CREATE TABLE `journal_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `journal_entry_id` bigint(20) UNSIGNED NOT NULL,
  `account_id` bigint(20) UNSIGNED NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `debit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `credit` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `lab_orders`
--

CREATE TABLE `lab_orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `visit_id` bigint(20) UNSIGNED DEFAULT NULL,
  `order_no` varchar(40) NOT NULL,
  `qr_token` varchar(80) DEFAULT NULL,
  `order_date` date NOT NULL,
  `priority` enum('routine','urgent') NOT NULL DEFAULT 'routine',
  `status` varchar(30) NOT NULL DEFAULT 'ordered',
  `status_reason` varchar(255) DEFAULT NULL,
  `status_notes` varchar(255) DEFAULT NULL,
  `status_at` datetime DEFAULT NULL,
  `status_by` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `lab_order_items`
--

CREATE TABLE `lab_order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `lab_order_id` bigint(20) UNSIGNED NOT NULL,
  `lab_test_id` bigint(20) UNSIGNED NOT NULL,
  `slip_no` varchar(40) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'ordered',
  `status_reason` varchar(255) DEFAULT NULL,
  `status_notes` varchar(255) DEFAULT NULL,
  `status_at` datetime DEFAULT NULL,
  `status_by` bigint(20) UNSIGNED DEFAULT NULL,
  `recollection_requested_at` datetime DEFAULT NULL,
  `recollection_count` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `result_value` varchar(160) DEFAULT NULL,
  `result_unit` varchar(40) DEFAULT NULL,
  `reference_range` varchar(120) DEFAULT NULL,
  `result_notes` varchar(255) DEFAULT NULL,
  `collected_at` datetime DEFAULT NULL,
  `result_at` datetime DEFAULT NULL,
  `technician_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `lab_tests`
--

CREATE TABLE `lab_tests` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `product_id` bigint(20) UNSIGNED DEFAULT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(160) NOT NULL,
  `specimen` varchar(80) DEFAULT NULL,
  `unit` varchar(40) DEFAULT NULL,
  `reference_range` varchar(120) DEFAULT NULL,
  `price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `lab_tests`
--

INSERT INTO `lab_tests` (`id`, `company_id`, `category_id`, `product_id`, `code`, `name`, `specimen`, `unit`, `reference_range`, `price`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, NULL, 'CBC', 'Complete Blood Count (CBC)', 'Whole blood', 'x10^9/L', '4.0 - 11.0', 6.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(2, 1, 1, NULL, 'HGB', 'Hemoglobin', 'Whole blood', 'g/dL', '12 - 16', 8.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(3, 1, 1, NULL, 'PLT', 'Platelet Count', 'Whole blood', 'x10^9/L', '150 - 450', 7.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(4, 1, 2, NULL, 'GLU', 'Blood Glucose', 'Serum', 'mg/dL', '70 - 110', 5.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(5, 1, 2, NULL, 'LIPID', 'Lipid Profile', 'Serum', NULL, 'See report', 15.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(6, 1, 2, NULL, 'LFT', 'Liver Function Test', 'Serum', NULL, 'See report', 20.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(7, 1, 3, NULL, 'UCULT', 'Urine Culture', 'Urine', NULL, 'No growth', 12.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(8, 1, 3, NULL, 'SCULT', 'Stool Culture', 'Stool', NULL, 'No pathogens', 12.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(9, 1, 4, NULL, 'ANA', 'ANA Test', 'Serum', NULL, 'Negative', 20.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(10, 1, 4, NULL, 'RF', 'Rheumatoid Factor', 'Serum', NULL, 'Negative', 18.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(11, 1, 5, NULL, 'HBSAG', 'Hepatitis B Surface Antigen', 'Serum', NULL, 'Negative', 10.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(12, 1, 5, NULL, 'HIV', 'HIV Test', 'Serum', NULL, 'Negative', 15.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(13, 1, 6, NULL, 'MALARIA', 'Malaria Test', 'Whole blood', NULL, 'Negative', 8.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(14, 1, 6, NULL, 'STOOL-O', 'Stool Ova & Cyst', 'Stool', NULL, 'Negative', 10.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(15, 1, 7, NULL, 'BIOPSY', 'Tissue Biopsy', 'Tissue', NULL, 'Normal', 50.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(16, 1, 7, NULL, 'HISTAIN', 'Histological Staining', 'Tissue', NULL, 'Normal', 35.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(17, 1, 8, NULL, 'PAP', 'Pap Smear', 'Cervical smear', NULL, 'Normal', 20.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(18, 1, 8, NULL, 'FNAC', 'Fine Needle Aspiration', 'Aspirate', NULL, 'Normal', 30.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(19, 1, 9, NULL, 'PCR', 'PCR Test', 'Swab', NULL, 'Negative', 40.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(20, 1, 9, NULL, 'DNA-SEQ', 'DNA Sequencing', 'Whole blood', NULL, 'N/A', 100.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(21, 1, 10, NULL, 'URINE', 'Urinalysis', 'Urine', NULL, 'Normal', 15.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(22, 1, 10, NULL, 'CHEM', 'Blood Chemistry Panel', 'Serum', NULL, 'See report', 25.0000, 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27');

-- --------------------------------------------------------

--
-- Table structure for table `lab_test_categories`
--

CREATE TABLE `lab_test_categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL,
  `code` varchar(30) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `lab_test_categories`
--

INSERT INTO `lab_test_categories` (`id`, `company_id`, `name`, `code`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Hematology', 'HEMA', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(2, 1, 'Biochemistry', 'BIOC', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(3, 1, 'Microbiology', 'MICR', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(4, 1, 'Immunology', 'IMMU', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(5, 1, 'Serology', 'SERO', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(6, 1, 'Parasitology', 'PARA', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(7, 1, 'Histopathology', 'HIST', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(8, 1, 'Cytology', 'CYTO', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(9, 1, 'Molecular Biology', 'MOLE', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27'),
(10, 1, 'Clinical Pathology', 'CLPA', 1, '2026-09-27 12:14:27', '2026-09-27 12:14:27');

-- --------------------------------------------------------

--
-- Table structure for table `locations`
--

CREATE TABLE `locations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(160) NOT NULL,
  `location_type` enum('store','warehouse','bin','pos') NOT NULL DEFAULT 'store',
  `address` text DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `locations`
--

INSERT INTO `locations` (`id`, `company_id`, `branch_id`, `code`, `name`, `location_type`, `address`, `is_default`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'HQ-WH', 'Main Warehouse', 'warehouse', NULL, 1, 1, '2026-09-13 01:43:41', '2026-09-14 18:37:29'),
(2, 1, 1, 'HQ-POS', 'HQ Storefront', 'pos', NULL, 0, 0, '2026-09-13 01:43:41', '2026-09-14 18:37:23'),
(3, 1, 2, 'BRB-ST', 'Berbera Store', 'store', NULL, 0, 0, '2026-09-13 01:43:41', '2026-09-14 18:38:37'),
(4, 1, 3, 'BRG-ST', 'Gabiley Store', 'store', NULL, 0, 0, '2026-09-13 01:43:41', '2026-09-14 18:38:40');

-- --------------------------------------------------------

--
-- Table structure for table `login_attempts`
--

CREATE TABLE `login_attempts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `username` varchar(80) NOT NULL,
  `ip_address` varchar(45) NOT NULL,
  `success` tinyint(1) NOT NULL DEFAULT 0,
  `attempted_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `login_attempts`
--

INSERT INTO `login_attempts` (`id`, `username`, `ip_address`, `success`, `attempted_at`) VALUES
(1, 'daha', '::1', 0, '2026-10-03 11:14:06'),
(2, 'admin', '::1', 1, '2026-10-03 11:14:18');

-- --------------------------------------------------------

--
-- Table structure for table `money_accounts`
--

CREATE TABLE `money_accounts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `code` varchar(40) NOT NULL,
  `account_type` enum('cash','bank','mobile','wallet','card','other') NOT NULL DEFAULT 'mobile',
  `provider` varchar(80) DEFAULT NULL,
  `account_no` varchar(80) DEFAULT NULL,
  `holder_name` varchar(120) DEFAULT NULL,
  `gl_account_id` bigint(20) UNSIGNED NOT NULL,
  `opening_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `opening_date` date DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `money_account_transfers`
--

CREATE TABLE `money_account_transfers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `transfer_no` varchar(40) NOT NULL,
  `transfer_date` date NOT NULL,
  `from_account_id` bigint(20) UNSIGNED NOT NULL,
  `to_account_id` bigint(20) UNSIGNED NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `status` enum('posted','void') NOT NULL DEFAULT 'posted',
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `money_account_txns`
--

CREATE TABLE `money_account_txns` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `money_account_id` bigint(20) UNSIGNED NOT NULL,
  `txn_date` date NOT NULL,
  `txn_type` enum('opening','in','out','transfer_in','transfer_out','adjustment') NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `reference_type` varchar(40) DEFAULT NULL,
  `reference_id` bigint(20) UNSIGNED DEFAULT NULL,
  `reference_no` varchar(80) DEFAULT NULL,
  `transfer_id` bigint(20) UNSIGNED DEFAULT NULL,
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `memo` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `notifications`
--

CREATE TABLE `notifications` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `n_type` varchar(40) NOT NULL,
  `title` varchar(160) NOT NULL,
  `message` text DEFAULT NULL,
  `reference_type` varchar(40) DEFAULT NULL,
  `reference_id` bigint(20) UNSIGNED DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `password_resets`
--

CREATE TABLE `password_resets` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `email` varchar(160) NOT NULL,
  `code_hash` varchar(255) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `attempts` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `patients`
--

CREATE TABLE `patients` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED DEFAULT NULL,
  `mrn` varchar(40) NOT NULL,
  `full_name` varchar(160) NOT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `gender` enum('male','female','other') DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `blood_group` varchar(8) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `emergency_contact_name` varchar(120) DEFAULT NULL,
  `emergency_contact_phone` varchar(40) DEFAULT NULL,
  `document_type` enum('passport','national_id') DEFAULT NULL,
  `document_no` varchar(40) DEFAULT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `registered_at` datetime NOT NULL DEFAULT current_timestamp(),
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `patient_allergies`
--

CREATE TABLE `patient_allergies` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `allergen` varchar(160) NOT NULL,
  `reaction` varchar(255) DEFAULT NULL,
  `severity` enum('mild','moderate','severe') NOT NULL DEFAULT 'mild',
  `recorded_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `patient_medical_history`
--

CREATE TABLE `patient_medical_history` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `condition_name` varchar(160) NOT NULL,
  `details` text DEFAULT NULL,
  `since_date` date DEFAULT NULL,
  `status` enum('active','resolved') NOT NULL DEFAULT 'active',
  `recorded_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `payment_no` varchar(40) NOT NULL,
  `payment_date` date NOT NULL,
  `party_type` enum('customer','supplier') NOT NULL,
  `customer_id` bigint(20) UNSIGNED DEFAULT NULL,
  `supplier_id` bigint(20) UNSIGNED DEFAULT NULL,
  `payment_method_id` bigint(20) UNSIGNED NOT NULL,
  `money_account_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` decimal(18,4) NOT NULL,
  `allocated_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `direction` enum('in','out') NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payment_allocations`
--

CREATE TABLE `payment_allocations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `payment_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_type` enum('sales','purchase') NOT NULL,
  `sales_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `purchase_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` decimal(18,4) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payment_methods`
--

CREATE TABLE `payment_methods` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(80) NOT NULL,
  `code` varchar(20) NOT NULL,
  `method_type` enum('cash','bank','card','mobile','credit','other') NOT NULL DEFAULT 'cash',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payment_methods`
--

INSERT INTO `payment_methods` (`id`, `company_id`, `name`, `code`, `method_type`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Cash', 'CASH', 'cash', 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(2, 1, 'Bank Transfer', 'BANK', 'bank', 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(3, 1, 'Card', 'CARD', 'card', 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(4, 1, 'Mobile Money', 'MOB', 'mobile', 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(5, 1, 'On Account', 'CR', 'credit', 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42');

-- --------------------------------------------------------

--
-- Table structure for table `payment_terms`
--

CREATE TABLE `payment_terms` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(80) NOT NULL,
  `code` varchar(20) NOT NULL,
  `days` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payment_terms`
--

INSERT INTO `payment_terms` (`id`, `company_id`, `name`, `code`, `days`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Cash', 'COD', 0, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(2, 1, 'Net 30', 'N30', 30, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42');

-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

CREATE TABLE `permissions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(80) NOT NULL,
  `name` varchar(160) NOT NULL,
  `module` varchar(40) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `permissions`
--

INSERT INTO `permissions` (`id`, `code`, `name`, `module`, `created_at`) VALUES
(1, 'dashboard.view', 'View dashboard', 'dashboard', '2026-09-13 01:43:06'),
(2, 'companies.manage', 'Manage companies', 'settings', '2026-09-13 01:43:06'),
(3, 'branches.view', 'View branches', 'settings', '2026-09-13 01:43:06'),
(4, 'branches.manage', 'Manage branches', 'settings', '2026-09-13 01:43:06'),
(5, 'locations.view', 'View locations', 'settings', '2026-09-13 01:43:06'),
(6, 'locations.manage', 'Manage locations', 'settings', '2026-09-13 01:43:06'),
(7, 'products.view', 'View products', 'products', '2026-09-13 01:43:06'),
(8, 'products.create', 'Create products', 'products', '2026-09-13 01:43:06'),
(9, 'products.update', 'Update products', 'products', '2026-09-13 01:43:06'),
(10, 'products.delete', 'Archive products', 'products', '2026-09-13 01:43:06'),
(11, 'categories.manage', 'Manage categories', 'products', '2026-09-13 01:43:06'),
(12, 'brands.manage', 'Manage brands', 'products', '2026-09-13 01:43:06'),
(13, 'units.manage', 'Manage units', 'products', '2026-09-13 01:43:06'),
(14, 'inventory.view', 'View inventory', 'inventory', '2026-09-13 01:43:06'),
(15, 'inventory.adjust', 'Adjust stock', 'inventory', '2026-09-13 01:43:06'),
(16, 'inventory.transfer', 'Transfer stock', 'inventory', '2026-09-13 01:43:06'),
(17, 'inventory.count', 'Stock count', 'inventory', '2026-09-13 01:43:06'),
(18, 'inventory.approve', 'Approve inventory documents', 'inventory', '2026-09-13 01:43:06'),
(19, 'purchases.view', 'View purchases', 'purchases', '2026-09-13 01:43:06'),
(20, 'purchases.create', 'Create purchases', 'purchases', '2026-09-13 01:43:06'),
(21, 'purchases.approve', 'Approve purchases', 'purchases', '2026-09-13 01:43:06'),
(22, 'purchases.receive', 'Receive goods', 'purchases', '2026-09-13 01:43:06'),
(23, 'purchases.invoice', 'Purchase invoices', 'purchases', '2026-09-13 01:43:06'),
(24, 'purchases.return', 'Purchase returns', 'purchases', '2026-09-13 01:43:06'),
(25, 'sales.view', 'View sales', 'sales', '2026-09-13 01:43:06'),
(26, 'sales.create', 'Create sales', 'sales', '2026-09-13 01:43:06'),
(27, 'sales.approve', 'Approve sales', 'sales', '2026-09-13 01:43:06'),
(28, 'sales.deliver', 'Deliver sales', 'sales', '2026-09-13 01:43:06'),
(29, 'sales.invoice', 'Sales invoices', 'sales', '2026-09-13 01:43:06'),
(30, 'sales.return', 'Sales returns', 'sales', '2026-09-13 01:43:06'),
(31, 'pos.use', 'Use POS', 'sales', '2026-09-13 01:43:06'),
(32, 'customers.view', 'View customers', 'customers', '2026-09-13 01:43:06'),
(33, 'customers.manage', 'Manage customers', 'customers', '2026-09-13 01:43:06'),
(34, 'suppliers.view', 'View suppliers', 'suppliers', '2026-09-13 01:43:06'),
(35, 'suppliers.manage', 'Manage suppliers', 'suppliers', '2026-09-13 01:43:06'),
(36, 'accounting.view', 'View accounting', 'accounting', '2026-09-13 01:43:06'),
(37, 'accounting.post', 'Post journals', 'accounting', '2026-09-13 01:43:06'),
(38, 'accounting.manage', 'Manage chart of accounts', 'accounting', '2026-09-13 01:43:06'),
(39, 'payments.manage', 'Manage payments', 'accounting', '2026-09-13 01:43:06'),
(40, 'expenses.manage', 'Manage expenses', 'accounting', '2026-09-13 01:43:06'),
(41, 'employees.view', 'View employees', 'employees', '2026-09-13 01:43:06'),
(42, 'employees.manage', 'Manage employees', 'employees', '2026-09-13 01:43:06'),
(43, 'users.manage', 'Manage users', 'settings', '2026-09-13 01:43:06'),
(44, 'roles.manage', 'Manage roles', 'settings', '2026-09-13 01:43:06'),
(45, 'reports.view', 'View reports', 'reports', '2026-09-13 01:43:06'),
(46, 'settings.manage', 'Manage settings', 'settings', '2026-09-13 01:43:06'),
(47, 'audit.view', 'View audit logs', 'settings', '2026-09-13 01:43:06'),
(48, 'notifications.view', 'View notifications', 'dashboard', '2026-09-13 01:43:06'),
(49, 'search.use', 'Global search', 'dashboard', '2026-09-13 01:43:06'),
(50, 'dashboard.card.sales', 'Dashboard card: Total sales', 'dashboard', '2026-09-14 19:14:02'),
(51, 'dashboard.card.purchases', 'Dashboard card: Purchases', 'dashboard', '2026-09-14 19:14:02'),
(52, 'dashboard.card.profit', 'Dashboard card: Gross profit', 'dashboard', '2026-09-14 19:14:02'),
(53, 'dashboard.card.stock', 'Dashboard card: Stock value', 'dashboard', '2026-09-14 19:14:02'),
(54, 'dashboard.card.receivables', 'Dashboard card: Receivables', 'dashboard', '2026-09-14 19:14:02'),
(55, 'dashboard.card.payables', 'Dashboard card: Payables', 'dashboard', '2026-09-14 19:14:02'),
(56, 'dashboard.card.cash', 'Dashboard card: Cash balance', 'dashboard', '2026-09-14 19:14:02'),
(57, 'dashboard.card.low_stock', 'Dashboard card: Low stock', 'dashboard', '2026-09-14 19:14:02'),
(58, 'dashboard.card.sales_chart', 'Dashboard card: Sales chart', 'dashboard', '2026-09-14 19:14:02'),
(59, 'dashboard.card.branch_chart', 'Dashboard card: Branch chart', 'dashboard', '2026-09-14 19:14:02'),
(60, 'dashboard.card.top_products', 'Dashboard card: Top products', 'dashboard', '2026-09-14 19:14:02'),
(61, 'dashboard.card.category_stock', 'Dashboard card: Category stock', 'dashboard', '2026-09-14 19:14:02'),
(62, 'dashboard.card.low_table', 'Dashboard card: Low stock table', 'dashboard', '2026-09-14 19:14:02'),
(63, 'customers.create', 'Create customers', 'customers', '2026-09-14 19:14:02'),
(64, 'customers.update', 'Update customers', 'customers', '2026-09-14 19:14:02'),
(65, 'customers.delete', 'Delete customers', 'customers', '2026-09-14 19:14:02'),
(66, 'suppliers.create', 'Create suppliers', 'suppliers', '2026-09-14 19:14:02'),
(67, 'suppliers.update', 'Update suppliers', 'suppliers', '2026-09-14 19:14:02'),
(68, 'suppliers.delete', 'Delete suppliers', 'suppliers', '2026-09-14 19:14:02'),
(69, 'employees.create', 'Create employees', 'employees', '2026-09-14 19:14:02'),
(70, 'employees.update', 'Update employees', 'employees', '2026-09-14 19:14:02'),
(71, 'employees.delete', 'Delete employees', 'employees', '2026-09-14 19:14:02'),
(72, 'money.view', 'View money accounts', 'accounting', '2026-09-14 19:14:02'),
(73, 'money.create', 'Create money accounts', 'accounting', '2026-09-14 19:14:02'),
(74, 'money.update', 'Update money accounts', 'accounting', '2026-09-14 19:14:02'),
(75, 'money.delete', 'Delete money accounts', 'accounting', '2026-09-14 19:14:02'),
(76, 'inventory.tab.stock', 'Inventory tab stock', 'inventory', '2026-09-14 19:32:32'),
(77, 'inventory.tab.ledger', 'Inventory tab ledger', 'inventory', '2026-09-14 19:32:32'),
(78, 'inventory.tab.valuation', 'Inventory tab valuation', 'inventory', '2026-09-14 19:32:32'),
(79, 'inventory.tab.low', 'Inventory tab low', 'inventory', '2026-09-14 19:32:32'),
(80, 'inventory.tab.expiring', 'Inventory tab expiring', 'inventory', '2026-09-14 19:32:32'),
(81, 'inventory.tab.transfers', 'Inventory tab transfers', 'inventory', '2026-09-14 19:32:32'),
(82, 'inventory.tab.adjustments', 'Inventory tab adjustments', 'inventory', '2026-09-14 19:32:32'),
(83, 'inventory.tab.counts', 'Inventory tab counts', 'inventory', '2026-09-14 19:32:32'),
(84, 'purchases.tab.requests', 'Purchases tab requests', 'purchases', '2026-09-14 19:32:32'),
(85, 'purchases.tab.orders', 'Purchases tab orders', 'purchases', '2026-09-14 19:32:32'),
(86, 'purchases.tab.receipts', 'Purchases tab receipts', 'purchases', '2026-09-14 19:32:32'),
(87, 'purchases.tab.invoices', 'Purchases tab invoices', 'purchases', '2026-09-14 19:32:32'),
(88, 'purchases.tab.returns', 'Purchases tab returns', 'purchases', '2026-09-14 19:32:32'),
(89, 'sales.tab.quotations', 'Sales tab quotations', 'sales', '2026-09-14 19:32:32'),
(90, 'sales.tab.orders', 'Sales tab orders', 'sales', '2026-09-14 19:32:32'),
(91, 'sales.tab.deliveries', 'Sales tab deliveries', 'sales', '2026-09-14 19:32:32'),
(92, 'sales.tab.invoices', 'Sales tab invoices', 'sales', '2026-09-14 19:32:32'),
(93, 'sales.tab.returns', 'Sales tab returns', 'sales', '2026-09-14 19:32:32'),
(94, 'accounting.tab.journals', 'Accounting tab journals', 'accounting', '2026-09-14 19:32:32'),
(95, 'accounting.tab.accounts', 'Accounting tab accounts', 'accounting', '2026-09-14 19:32:32'),
(96, 'accounting.tab.payments', 'Accounting tab payments', 'accounting', '2026-09-14 19:32:32'),
(97, 'accounting.tab.expenses', 'Accounting tab expenses', 'accounting', '2026-09-14 19:32:32'),
(98, 'accounting.tab.money', 'Accounting tab money', 'accounting', '2026-09-14 19:32:32'),
(99, 'money.tab.accounts', 'Money tab accounts', 'money', '2026-09-14 19:32:32'),
(100, 'money.tab.transfers', 'Money tab transfers', 'money', '2026-09-14 19:32:32'),
(101, 'users.tab.users', 'Users tab users', 'users', '2026-09-14 19:32:32'),
(102, 'users.tab.privileges', 'Users tab privileges', 'users', '2026-09-14 19:32:32'),
(103, 'reports.tab.overview', 'Reports tab overview', 'reports', '2026-09-14 19:32:32'),
(104, 'reports.tab.financial', 'Reports tab financial', 'reports', '2026-09-14 19:32:32'),
(105, 'reports.tab.sales', 'Reports tab sales', 'reports', '2026-09-14 19:32:32'),
(106, 'reports.tab.purchases', 'Reports tab purchases', 'reports', '2026-09-14 19:32:32'),
(107, 'reports.tab.ledger', 'Reports tab ledger', 'reports', '2026-09-14 19:32:32'),
(108, 'reports.tab.receivables', 'Reports tab receivables', 'reports', '2026-09-14 19:32:32'),
(109, 'reports.tab.payables', 'Reports tab payables', 'reports', '2026-09-14 19:32:32'),
(110, 'reports.tab.cash', 'Reports tab cash', 'reports', '2026-09-14 19:32:32'),
(111, 'reports.tab.inventory', 'Reports tab inventory', 'reports', '2026-09-14 19:32:32'),
(112, 'reports.tab.activity', 'Reports tab activity', 'reports', '2026-09-14 19:32:32'),
(113, 'reports.tab.tax_audit', 'Reports tab tax audit', 'reports', '2026-09-14 19:32:32'),
(114, 'notifications.tab.all', 'Notifications tab all', 'notifications', '2026-09-14 19:32:32'),
(115, 'notifications.tab.stock', 'Notifications tab stock', 'notifications', '2026-09-14 19:32:32'),
(116, 'notifications.tab.expiry', 'Notifications tab expiry', 'notifications', '2026-09-14 19:32:32'),
(117, 'notifications.tab.invoices', 'Notifications tab invoices', 'notifications', '2026-09-14 19:32:32'),
(118, 'notifications.tab.system', 'Notifications tab system', 'notifications', '2026-09-14 19:32:32'),
(119, 'settings.tab.brand', 'Settings tab brand', 'settings', '2026-09-14 19:32:32'),
(120, 'settings.tab.logos', 'Settings tab logos', 'settings', '2026-09-14 19:32:32'),
(121, 'settings.tab.org', 'Settings tab org', 'settings', '2026-09-14 19:32:32'),
(122, 'settings.tab.catalog', 'Settings tab catalog', 'settings', '2026-09-14 19:32:32'),
(123, 'settings.tab.audit', 'Settings tab audit', 'settings', '2026-09-14 19:32:32'),
(124, 'reports.item.overview', 'Reports item overview', 'reports', '2026-09-14 19:49:11'),
(125, 'reports.item.balance_sheet', 'Reports item balance sheet', 'reports', '2026-09-14 19:49:11'),
(126, 'reports.item.pnl', 'Reports item pnl', 'reports', '2026-09-14 19:49:11'),
(127, 'reports.item.cash_flow', 'Reports item cash flow', 'reports', '2026-09-14 19:49:11'),
(128, 'reports.item.ar', 'Reports item ar', 'reports', '2026-09-14 19:49:11'),
(129, 'reports.item.ap', 'Reports item ap', 'reports', '2026-09-14 19:49:11'),
(130, 'reports.item.trial_balance', 'Reports item trial balance', 'reports', '2026-09-14 19:49:11'),
(131, 'reports.item.gl', 'Reports item gl', 'reports', '2026-09-14 19:49:11'),
(132, 'reports.item.account_bank', 'Reports item account bank', 'reports', '2026-09-14 19:49:11'),
(133, 'reports.item.expense_by_account', 'Reports item expense by account', 'reports', '2026-09-14 19:49:11'),
(134, 'reports.item.sales_analysis', 'Reports item sales analysis', 'reports', '2026-09-14 19:49:11'),
(135, 'reports.item.inventory', 'Reports item inventory', 'reports', '2026-09-14 19:49:11'),
(136, 'reports.item.sales', 'Reports item sales', 'reports', '2026-09-14 19:49:11'),
(137, 'reports.item.sales_detail', 'Reports item sales detail', 'reports', '2026-09-14 19:49:11'),
(138, 'reports.item.sales_summary', 'Reports item sales summary', 'reports', '2026-09-14 19:49:11'),
(139, 'reports.item.sales_returns', 'Reports item sales returns', 'reports', '2026-09-14 19:49:11'),
(140, 'reports.item.customer_summary', 'Reports item customer summary', 'reports', '2026-09-14 19:49:11'),
(141, 'reports.item.sales_return_summary', 'Reports item sales return summary', 'reports', '2026-09-14 19:49:11'),
(142, 'reports.item.sales_return_detail', 'Reports item sales return detail', 'reports', '2026-09-14 19:49:11'),
(143, 'reports.item.customer_statement', 'Reports item customer statement', 'reports', '2026-09-14 19:49:11'),
(144, 'reports.item.sales_by_product', 'Reports item sales by product', 'reports', '2026-09-14 19:49:11'),
(145, 'reports.item.sales_by_category', 'Reports item sales by category', 'reports', '2026-09-14 19:49:11'),
(146, 'reports.item.sales_by_customer', 'Reports item sales by customer', 'reports', '2026-09-14 19:49:11'),
(147, 'reports.item.sales_by_branch', 'Reports item sales by branch', 'reports', '2026-09-14 19:49:11'),
(148, 'reports.item.sales_by_store', 'Reports item sales by store', 'reports', '2026-09-14 19:49:11'),
(149, 'reports.item.sales_by_employee', 'Reports item sales by employee', 'reports', '2026-09-14 19:49:11'),
(150, 'reports.item.sales_by_payment', 'Reports item sales by payment', 'reports', '2026-09-14 19:49:11'),
(151, 'reports.item.discounts', 'Reports item discounts', 'reports', '2026-09-14 19:49:11'),
(152, 'reports.item.sales_tax', 'Reports item sales tax', 'reports', '2026-09-14 19:49:11'),
(153, 'reports.item.purchases', 'Reports item purchases', 'reports', '2026-09-14 19:49:11'),
(154, 'reports.item.purchase_detail', 'Reports item purchase detail', 'reports', '2026-09-14 19:49:11'),
(155, 'reports.item.purchase_by_supplier', 'Reports item purchase by supplier', 'reports', '2026-09-14 19:49:11'),
(156, 'reports.item.purchase_by_product', 'Reports item purchase by product', 'reports', '2026-09-14 19:49:11'),
(157, 'reports.item.purchase_returns', 'Reports item purchase returns', 'reports', '2026-09-14 19:49:11'),
(158, 'reports.item.purchase_tax', 'Reports item purchase tax', 'reports', '2026-09-14 19:49:11'),
(159, 'reports.item.supplier_statement', 'Reports item supplier statement', 'reports', '2026-09-14 19:49:11'),
(160, 'reports.item.supplier_summary', 'Reports item supplier summary', 'reports', '2026-09-14 19:49:11'),
(161, 'reports.item.ap_invoices', 'Reports item ap invoices', 'reports', '2026-09-14 19:49:11'),
(162, 'reports.item.chart_of_accounts', 'Reports item chart of accounts', 'reports', '2026-09-14 19:49:11'),
(163, 'reports.item.journals', 'Reports item journals', 'reports', '2026-09-14 19:49:11'),
(164, 'reports.item.journal_details', 'Reports item journal details', 'reports', '2026-09-14 19:49:11'),
(165, 'reports.item.account_statement', 'Reports item account statement', 'reports', '2026-09-14 19:49:11'),
(166, 'reports.item.cash_book', 'Reports item cash book', 'reports', '2026-09-14 19:49:11'),
(167, 'reports.item.bank_book', 'Reports item bank book', 'reports', '2026-09-14 19:49:11'),
(168, 'reports.item.day_book', 'Reports item day book', 'reports', '2026-09-14 19:49:11'),
(169, 'reports.item.opening_balances', 'Reports item opening balances', 'reports', '2026-09-14 19:49:11'),
(170, 'reports.item.unposted', 'Reports item unposted', 'reports', '2026-09-14 19:49:11'),
(171, 'reports.item.posted_journals', 'Reports item posted journals', 'reports', '2026-09-14 19:49:11'),
(172, 'reports.item.void_journals', 'Reports item void journals', 'reports', '2026-09-14 19:49:11'),
(173, 'reports.item.ar_invoices', 'Reports item ar invoices', 'reports', '2026-09-14 19:49:11'),
(174, 'reports.item.ar_aging', 'Reports item ar aging', 'reports', '2026-09-14 19:49:11'),
(175, 'reports.item.customer_payments', 'Reports item customer payments', 'reports', '2026-09-14 19:49:11'),
(176, 'reports.item.overdue_customers', 'Reports item overdue customers', 'reports', '2026-09-14 19:49:11'),
(177, 'reports.item.ap_aging', 'Reports item ap aging', 'reports', '2026-09-14 19:49:11'),
(178, 'reports.item.supplier_payments', 'Reports item supplier payments', 'reports', '2026-09-14 19:49:11'),
(179, 'reports.item.overdue_suppliers', 'Reports item overdue suppliers', 'reports', '2026-09-14 19:49:11'),
(180, 'reports.item.cash_position', 'Reports item cash position', 'reports', '2026-09-14 19:49:11'),
(181, 'reports.item.money_balances', 'Reports item money balances', 'reports', '2026-09-14 19:49:11'),
(182, 'reports.item.money_statement', 'Reports item money statement', 'reports', '2026-09-14 19:49:11'),
(183, 'reports.item.money_transfers', 'Reports item money transfers', 'reports', '2026-09-14 19:49:11'),
(184, 'reports.item.money_activity', 'Reports item money activity', 'reports', '2026-09-14 19:49:11'),
(185, 'reports.item.cash_in_out', 'Reports item cash in out', 'reports', '2026-09-14 19:49:11'),
(186, 'reports.item.cash_transactions', 'Reports item cash transactions', 'reports', '2026-09-14 19:49:11'),
(187, 'reports.item.bank_transactions', 'Reports item bank transactions', 'reports', '2026-09-14 19:49:11'),
(188, 'reports.item.cashier', 'Reports item cashier', 'reports', '2026-09-14 19:49:11'),
(189, 'reports.item.pos_closing', 'Reports item pos closing', 'reports', '2026-09-14 19:49:11'),
(190, 'reports.item.daily_cash', 'Reports item daily cash', 'reports', '2026-09-14 19:49:11'),
(191, 'reports.item.branch_cash', 'Reports item branch cash', 'reports', '2026-09-14 19:49:11'),
(192, 'reports.item.stock_movement', 'Reports item stock movement', 'reports', '2026-09-14 19:49:11'),
(193, 'reports.item.cogs', 'Reports item cogs', 'reports', '2026-09-14 19:49:11'),
(194, 'reports.item.inventory_profit', 'Reports item inventory profit', 'reports', '2026-09-14 19:49:11'),
(195, 'reports.item.stock_adjustments', 'Reports item stock adjustments', 'reports', '2026-09-14 19:49:11'),
(196, 'reports.item.expired', 'Reports item expired', 'reports', '2026-09-14 19:49:11'),
(197, 'reports.item.near_expiry', 'Reports item near expiry', 'reports', '2026-09-14 19:49:11'),
(198, 'reports.item.slow_moving', 'Reports item slow moving', 'reports', '2026-09-14 19:49:11'),
(199, 'reports.item.fast_moving', 'Reports item fast moving', 'reports', '2026-09-14 19:49:11'),
(200, 'reports.item.dead_stock', 'Reports item dead stock', 'reports', '2026-09-14 19:49:11'),
(201, 'reports.item.negative_stock', 'Reports item negative stock', 'reports', '2026-09-14 19:49:11'),
(202, 'reports.item.stock_transfers', 'Reports item stock transfers', 'reports', '2026-09-14 19:49:11'),
(203, 'reports.item.low_stock', 'Reports item low stock', 'reports', '2026-09-14 19:49:11'),
(204, 'reports.item.stock_variance', 'Reports item stock variance', 'reports', '2026-09-14 19:49:12'),
(205, 'reports.item.audit_trail', 'Reports item audit trail', 'reports', '2026-09-14 19:49:12'),
(206, 'reports.item.login_history', 'Reports item login history', 'reports', '2026-09-14 19:49:12'),
(207, 'reports.item.recent_activity', 'Reports item recent activity', 'reports', '2026-09-14 19:49:12'),
(208, 'reports.item.user_activity', 'Reports item user activity', 'reports', '2026-09-14 19:49:12'),
(209, 'reports.item.tax_summary', 'Reports item tax summary', 'reports', '2026-09-14 19:49:12'),
(210, 'reports.item.expenses', 'Reports item expenses', 'reports', '2026-09-14 19:49:12'),
(211, 'reports.item.expense_by_branch', 'Reports item expense by branch', 'reports', '2026-09-14 19:49:12'),
(212, 'reports.item.reversed_journals', 'Reports item reversed journals', 'reports', '2026-09-14 19:49:12'),
(213, 'reports.item.unbalanced', 'Reports item unbalanced', 'reports', '2026-09-14 19:49:12'),
(214, 'reports.item.backdated', 'Reports item backdated', 'reports', '2026-09-14 19:49:12'),
(215, 'settings.tab.branches', 'Settings tab branches', 'settings', '2026-09-14 19:49:12'),
(216, 'settings.tab.stores', 'Settings tab stores', 'settings', '2026-09-14 19:49:12'),
(217, 'inventory.transfers.create', 'Inventory transfers create', 'inventory', '2026-09-14 19:57:00'),
(218, 'inventory.transfers.update', 'Inventory transfers update', 'inventory', '2026-09-14 19:57:00'),
(219, 'inventory.transfers.delete', 'Inventory transfers delete', 'inventory', '2026-09-14 19:57:00'),
(220, 'inventory.adjustments.create', 'Inventory adjustments create', 'inventory', '2026-09-14 19:57:00'),
(221, 'inventory.adjustments.update', 'Inventory adjustments update', 'inventory', '2026-09-14 19:57:00'),
(222, 'inventory.adjustments.delete', 'Inventory adjustments delete', 'inventory', '2026-09-14 19:57:00'),
(223, 'inventory.counts.create', 'Inventory counts create', 'inventory', '2026-09-14 19:57:00'),
(224, 'inventory.counts.update', 'Inventory counts update', 'inventory', '2026-09-14 19:57:00'),
(225, 'inventory.counts.delete', 'Inventory counts delete', 'inventory', '2026-09-14 19:57:00'),
(226, 'purchases.requests.create', 'Purchases requests create', 'purchases', '2026-09-14 19:57:00'),
(227, 'purchases.requests.update', 'Purchases requests update', 'purchases', '2026-09-14 19:57:00'),
(228, 'purchases.requests.delete', 'Purchases requests delete', 'purchases', '2026-09-14 19:57:00'),
(229, 'purchases.orders.create', 'Purchases orders create', 'purchases', '2026-09-14 19:57:00'),
(230, 'purchases.orders.update', 'Purchases orders update', 'purchases', '2026-09-14 19:57:00'),
(231, 'purchases.orders.delete', 'Purchases orders delete', 'purchases', '2026-09-14 19:57:00'),
(232, 'purchases.receipts.create', 'Purchases receipts create', 'purchases', '2026-09-14 19:57:00'),
(233, 'purchases.receipts.update', 'Purchases receipts update', 'purchases', '2026-09-14 19:57:00'),
(234, 'purchases.receipts.delete', 'Purchases receipts delete', 'purchases', '2026-09-14 19:57:00'),
(235, 'purchases.invoices.create', 'Purchases invoices create', 'purchases', '2026-09-14 19:57:00'),
(236, 'purchases.invoices.update', 'Purchases invoices update', 'purchases', '2026-09-14 19:57:00'),
(237, 'purchases.invoices.delete', 'Purchases invoices delete', 'purchases', '2026-09-14 19:57:00'),
(238, 'purchases.returns.create', 'Purchases returns create', 'purchases', '2026-09-14 19:57:00'),
(239, 'purchases.returns.update', 'Purchases returns update', 'purchases', '2026-09-14 19:57:00'),
(240, 'purchases.returns.delete', 'Purchases returns delete', 'purchases', '2026-09-14 19:57:00'),
(241, 'sales.quotations.create', 'Sales quotations create', 'sales', '2026-09-14 19:57:00'),
(242, 'sales.quotations.update', 'Sales quotations update', 'sales', '2026-09-14 19:57:00'),
(243, 'sales.quotations.delete', 'Sales quotations delete', 'sales', '2026-09-14 19:57:00'),
(244, 'sales.orders.create', 'Sales orders create', 'sales', '2026-09-14 19:57:00'),
(245, 'sales.orders.update', 'Sales orders update', 'sales', '2026-09-14 19:57:00'),
(246, 'sales.orders.delete', 'Sales orders delete', 'sales', '2026-09-14 19:57:00'),
(247, 'sales.deliveries.create', 'Sales deliveries create', 'sales', '2026-09-14 19:57:00'),
(248, 'sales.deliveries.update', 'Sales deliveries update', 'sales', '2026-09-14 19:57:00'),
(249, 'sales.deliveries.delete', 'Sales deliveries delete', 'sales', '2026-09-14 19:57:00'),
(250, 'sales.invoices.create', 'Sales invoices create', 'sales', '2026-09-14 19:57:00'),
(251, 'sales.invoices.update', 'Sales invoices update', 'sales', '2026-09-14 19:57:00'),
(252, 'sales.invoices.delete', 'Sales invoices delete', 'sales', '2026-09-14 19:57:00'),
(253, 'sales.returns.create', 'Sales returns create', 'sales', '2026-09-14 19:57:00'),
(254, 'sales.returns.update', 'Sales returns update', 'sales', '2026-09-14 19:57:00'),
(255, 'sales.returns.delete', 'Sales returns delete', 'sales', '2026-09-14 19:57:00'),
(256, 'accounting.journals.create', 'Accounting journals create', 'accounting', '2026-09-14 19:57:00'),
(257, 'accounting.journals.update', 'Accounting journals update', 'accounting', '2026-09-14 19:57:00'),
(258, 'accounting.journals.delete', 'Accounting journals delete', 'accounting', '2026-09-14 19:57:00'),
(259, 'accounting.payments.create', 'Accounting payments create', 'accounting', '2026-09-14 19:57:00'),
(260, 'accounting.payments.update', 'Accounting payments update', 'accounting', '2026-09-14 19:57:01'),
(261, 'accounting.payments.delete', 'Accounting payments delete', 'accounting', '2026-09-14 19:57:01'),
(262, 'accounting.expenses.create', 'Accounting expenses create', 'accounting', '2026-09-14 19:57:01'),
(263, 'accounting.expenses.update', 'Accounting expenses update', 'accounting', '2026-09-14 19:57:01'),
(264, 'accounting.expenses.delete', 'Accounting expenses delete', 'accounting', '2026-09-14 19:57:01'),
(265, 'money.accounts.create', 'Money accounts create', 'money', '2026-09-14 19:57:01'),
(266, 'money.accounts.update', 'Money accounts update', 'money', '2026-09-14 19:57:01'),
(267, 'money.accounts.delete', 'Money accounts delete', 'money', '2026-09-14 19:57:01'),
(268, 'money.transfers.create', 'Money transfers create', 'money', '2026-09-14 19:57:01'),
(269, 'users.users.create', 'Users users create', 'users', '2026-09-14 19:57:01'),
(270, 'users.users.update', 'Users users update', 'users', '2026-09-14 19:57:01'),
(271, 'users.users.delete', 'Users users delete', 'users', '2026-09-14 19:57:01'),
(272, 'settings.brand.update', 'Settings brand update', 'settings', '2026-09-14 19:57:01'),
(273, 'settings.logos.update', 'Settings logos update', 'settings', '2026-09-14 19:57:01'),
(274, 'settings.branches.create', 'Settings branches create', 'settings', '2026-09-14 19:57:01'),
(275, 'settings.branches.update', 'Settings branches update', 'settings', '2026-09-14 19:57:01'),
(276, 'settings.branches.delete', 'Settings branches delete', 'settings', '2026-09-14 19:57:01'),
(277, 'settings.stores.create', 'Settings stores create', 'settings', '2026-09-14 19:57:01'),
(278, 'settings.stores.update', 'Settings stores update', 'settings', '2026-09-14 19:57:01'),
(279, 'settings.stores.delete', 'Settings stores delete', 'settings', '2026-09-14 19:57:01'),
(280, 'settings.catalog.create', 'Settings catalog create', 'settings', '2026-09-14 19:57:01'),
(281, 'settings.catalog.update', 'Settings catalog update', 'settings', '2026-09-14 19:57:01'),
(282, 'settings.catalog.delete', 'Settings catalog delete', 'settings', '2026-09-14 19:57:01'),
(283, 'reports.item.daily_closing', 'Reports item daily closing', 'reports', '2026-09-20 17:13:56'),
(284, 'reports.item.daily_report', 'Reports item daily report', 'reports', '2026-09-20 17:13:56'),
(285, 'inventory.tab.variants', 'Inventory tab: Size / colour', 'inventory', '2026-09-27 00:51:21'),
(286, 'reports.tab.products', 'Reports tab: Products / Dharka', 'reports', '2026-09-27 00:51:21'),
(287, 'reports.tab.medicines', 'Reports tab medicines', 'reports', '2026-09-27 00:51:21'),
(288, 'reports.tab.audit', 'Reports tab audit', 'reports', '2026-09-27 00:51:21'),
(289, 'reports.tab.customers', 'Reports tab customers', 'reports', '2026-09-27 00:51:21'),
(290, 'reports.tab.finance', 'Reports tab finance', 'reports', '2026-09-27 00:51:21'),
(291, 'reports.tab.suppliers', 'Reports tab suppliers', 'reports', '2026-09-27 00:51:21'),
(292, 'reports.tab.tax', 'Reports tab tax', 'reports', '2026-09-27 00:51:21'),
(293, 'reports.item.product_list', 'Report: Product list / Dharka', 'reports', '2026-09-27 00:51:21'),
(294, 'reports.item.variant_stock', 'Report: Variant stock', 'reports', '2026-09-27 00:51:21'),
(295, 'reports.item.product_by_category', 'Report: Product by category', 'reports', '2026-09-27 00:51:21'),
(296, 'reports.item.product_by_brand', 'Report: Product by brand', 'reports', '2026-09-27 00:51:21'),
(297, 'reports.item.product_by_size', 'Report: Product by size', 'reports', '2026-09-27 00:51:21'),
(298, 'reports.item.product_by_color', 'Report: Product by colour', 'reports', '2026-09-27 00:51:21'),
(299, 'reports.item.sales_by_size', 'Report: Sales by size', 'reports', '2026-09-27 00:51:21'),
(300, 'reports.item.sales_by_color', 'Report: Sales by colour', 'reports', '2026-09-27 00:51:21'),
(301, 'reports.item.sales_by_brand', 'Report: Sales by brand', 'reports', '2026-09-27 00:51:21'),
(302, 'reports.item.profit_by_size', 'Report: Profit by size', 'reports', '2026-09-27 00:51:21'),
(303, 'reports.item.profit_by_color', 'Report: Profit by colour', 'reports', '2026-09-27 00:51:21'),
(304, 'reports.item.profit_by_brand', 'Report: Profit by brand', 'reports', '2026-09-27 00:51:21'),
(305, 'reports.item.profit_by_category', 'Report: Profit by category', 'reports', '2026-09-27 00:51:21'),
(306, 'reports.item.medicine_list', 'Reports item medicine list', 'reports', '2026-09-27 00:51:21'),
(307, 'reports.item.current_stock', 'Reports item current stock', 'reports', '2026-09-27 00:51:21'),
(308, 'reports.item.stock_valuation', 'Reports item stock valuation', 'reports', '2026-09-27 00:51:21'),
(309, 'reports.item.batch_stock', 'Reports item batch stock', 'reports', '2026-09-27 00:51:21'),
(310, 'reports.item.expiry_analysis', 'Reports item expiry analysis', 'reports', '2026-09-27 00:51:21'),
(311, 'reports.item.customer_balance', 'Reports item customer balance', 'reports', '2026-09-27 00:51:21'),
(312, 'reports.item.gross_profit', 'Reports item gross profit', 'reports', '2026-09-27 00:51:21'),
(313, 'reports.item.out_of_stock', 'Reports item out of stock', 'reports', '2026-09-27 00:51:21'),
(314, 'reports.item.payment_audit', 'Reports item payment audit', 'reports', '2026-09-27 00:51:21'),
(315, 'reports.item.payments_all', 'Reports item payments all', 'reports', '2026-09-27 00:51:21'),
(316, 'reports.item.purchase_audit', 'Reports item purchase audit', 'reports', '2026-09-27 00:51:21'),
(317, 'reports.item.sales_audit', 'Reports item sales audit', 'reports', '2026-09-27 00:51:21'),
(318, 'reports.item.stock_audit', 'Reports item stock audit', 'reports', '2026-09-27 00:51:21'),
(319, 'reports.item.stock_movement_summary', 'Reports item stock movement summary', 'reports', '2026-09-27 00:51:21'),
(320, 'reports.item.supplier_balance', 'Reports item supplier balance', 'reports', '2026-09-27 00:51:21'),
(321, 'reports.item.supplier_list', 'Reports item supplier list', 'reports', '2026-09-27 00:51:21'),
(322, 'reports.item.supplier_purchase_history', 'Reports item supplier purchase history', 'reports', '2026-09-27 00:51:21'),
(323, 'reports.item.tax_transactions', 'Reports item tax transactions', 'reports', '2026-09-27 00:51:21'),
(324, 'patients.view', 'View patients', 'patients', '2026-09-27 00:51:21'),
(325, 'patients.create', 'Register patients', 'patients', '2026-09-27 00:51:21'),
(326, 'patients.update', 'Update patients', 'patients', '2026-09-27 00:51:21'),
(327, 'patients.delete', 'Archive patients', 'patients', '2026-09-27 00:51:21'),
(328, 'doctors.view', 'View doctors', 'doctors', '2026-09-27 00:51:21'),
(329, 'doctors.manage', 'Manage doctors', 'doctors', '2026-09-27 00:51:21'),
(330, 'appointments.view', 'View appointments', 'appointments', '2026-09-27 00:51:21'),
(331, 'appointments.manage', 'Manage appointments', 'appointments', '2026-09-27 00:51:21'),
(332, 'visits.view', 'View visits & consultations', 'visits', '2026-09-27 00:51:21'),
(333, 'visits.consult', 'Open consultations', 'visits', '2026-09-27 00:51:21'),
(334, 'prescriptions.view', 'View prescriptions', 'prescriptions', '2026-09-27 00:51:21'),
(335, 'prescriptions.create', 'Write prescriptions', 'prescriptions', '2026-09-27 00:51:21'),
(336, 'pharmacy.view', 'View pharmacy queue', 'pharmacy', '2026-09-27 00:51:21'),
(337, 'pharmacy.dispense', 'Dispense medicines', 'pharmacy', '2026-09-27 00:51:21'),
(338, 'labtests.view', 'View lab tests', 'laboratory', '2026-09-27 00:51:21'),
(339, 'labtests.manage', 'Manage lab test catalog', 'laboratory', '2026-09-27 00:51:21'),
(340, 'laborders.view', 'View lab orders', 'laboratory', '2026-09-27 00:51:21'),
(341, 'laborders.create', 'Create lab orders', 'laboratory', '2026-09-27 00:51:21'),
(342, 'laborders.process', 'Process lab samples & results', 'laboratory', '2026-09-27 00:51:21'),
(383, 'laborders.discount', 'Apply discounts on lab orders', 'laboratory', '2026-09-27 14:13:32'),
(384, 'laborders.override', 'Override finished lab tests', 'laboratory', '2026-09-27 23:23:12'),
(385, 'dashboard.card.clinic_patients', 'Dashboard card: Clinic patients', 'dashboard', '2026-10-01 10:42:02'),
(386, 'dashboard.card.clinic_appointments', 'Dashboard card: Appointments today', 'dashboard', '2026-10-01 10:42:02'),
(387, 'dashboard.card.clinic_waiting', 'Dashboard card: Waiting queue', 'dashboard', '2026-10-01 10:42:02'),
(388, 'dashboard.card.clinic_visits', 'Dashboard card: Visits today', 'dashboard', '2026-10-01 10:42:02'),
(389, 'dashboard.card.clinic_rx', 'Dashboard card: Pending Rx', 'dashboard', '2026-10-01 10:42:02'),
(390, 'dashboard.card.clinic_lab', 'Dashboard card: Pending lab', 'dashboard', '2026-10-01 10:42:02'),
(391, 'dashboard.card.near_expiry', 'Dashboard card: Near expiry', 'dashboard', '2026-10-01 10:42:02'),
(392, 'dashboard.card.today_schedule', 'Dashboard card: Today schedule', 'dashboard', '2026-10-01 10:42:02'),
(393, 'dashboard.card.invoices_count', 'Dashboard card: Invoice count', 'dashboard', '2026-10-01 10:42:02'),
(394, 'dashboard.card.paid_sales', 'Dashboard card: Paid sales', 'dashboard', '2026-10-01 10:42:02'),
(395, 'dashboard.card.cogs', 'Dashboard card: COGS', 'dashboard', '2026-10-01 10:42:02'),
(396, 'dashboard.card.returns', 'Dashboard card: Sales returns', 'dashboard', '2026-10-01 10:42:02'),
(397, 'dashboard.card.patient_balances', 'Dashboard card: Patient balances', 'dashboard', '2026-10-01 10:42:02'),
(398, 'dashboard.card.unpaid_invoices', 'Dashboard card: Unpaid invoices', 'dashboard', '2026-10-01 10:42:02'),
(399, 'dashboard.card.overdue_ar', 'Dashboard card: Overdue AR', 'dashboard', '2026-10-01 10:42:02'),
(400, 'dashboard.card.suppliers_count', 'Dashboard card: Suppliers', 'dashboard', '2026-10-01 10:42:02'),
(401, 'dashboard.card.supplier_balances', 'Dashboard card: Supplier balances', 'dashboard', '2026-10-01 10:42:02'),
(402, 'dashboard.card.overdue_ap', 'Dashboard card: Overdue AP', 'dashboard', '2026-10-01 10:42:02'),
(403, 'dashboard.card.inventory_qty', 'Dashboard card: Stock units', 'dashboard', '2026-10-01 10:42:02'),
(404, 'dashboard.card.open_po', 'Dashboard card: Open POs', 'dashboard', '2026-10-01 10:42:02'),
(405, 'dashboard.card.open_so', 'Dashboard card: Open sales orders', 'dashboard', '2026-10-01 10:42:02'),
(406, 'dashboard.card.products_on_hand', 'Dashboard card: Products on hand', 'dashboard', '2026-10-01 10:42:02'),
(407, 'dashboard.card.pending_transfers', 'Dashboard card: Pending transfers', 'dashboard', '2026-10-01 10:42:02'),
(408, 'dashboard.card.purchases_chart', 'Dashboard card: Purchases chart', 'dashboard', '2026-10-01 10:42:02'),
(409, 'dashboard.card.recent_invoices', 'Dashboard card: Recent invoices', 'dashboard', '2026-10-01 10:42:02'),
(410, 'dashboard.card.top_customers', 'Dashboard card: Top patients', 'dashboard', '2026-10-01 10:42:02'),
(411, 'dashboard.card.recent_payments', 'Dashboard card: Recent payments', 'dashboard', '2026-10-01 10:42:02'),
(412, 'dashboard.card.audit_log', 'Dashboard card: Audit log', 'dashboard', '2026-10-01 10:42:02'),
(413, 'dashboard.action.patient', 'Dashboard button: Patient', 'dashboard', '2026-10-01 10:48:36'),
(414, 'dashboard.action.appointment', 'Dashboard button: Appointment', 'dashboard', '2026-10-01 10:48:36'),
(415, 'dashboard.action.pharmacy', 'Dashboard button: Pharmacy', 'dashboard', '2026-10-01 10:48:36'),
(416, 'dashboard.action.invoice', 'Dashboard button: Invoice', 'dashboard', '2026-10-01 10:48:36'),
(417, 'dashboard.action.pos', 'Dashboard button: POS', 'dashboard', '2026-10-01 10:48:36'),
(418, 'visits.discount', 'Discount consultation fees', 'visits', '2026-10-01 11:05:27'),
(419, 'reports.item.today_profit', 'Reports item today profit', 'reports', '2026-10-03 11:14:19'),
(420, 'reports.item.monthly_summary', 'Reports item monthly summary', 'reports', '2026-10-03 11:14:19'),
(421, 'reports.item.accounting_health', 'Reports item accounting health', 'reports', '2026-10-03 11:14:19'),
(422, 'reports.item.sales_vs_cost', 'Reports item sales vs cost', 'reports', '2026-10-04 17:02:58'),
(423, 'reports.item.invoice_profitability', 'Reports item invoice profitability', 'reports', '2026-10-04 17:02:58');

-- --------------------------------------------------------

--
-- Table structure for table `pharmacy_dispensings`
--

CREATE TABLE `pharmacy_dispensings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `prescription_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `dispensing_no` varchar(40) NOT NULL,
  `dispensing_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'dispensed',
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `sales_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `payment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `dispensed_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `pharmacy_dispensing_items`
--

CREATE TABLE `pharmacy_dispensing_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `dispensing_id` bigint(20) UNSIGNED NOT NULL,
  `prescription_item_id` bigint(20) UNSIGNED DEFAULT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `batch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `pi_probe`
--

CREATE TABLE `pi_probe` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `file_path` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `positions`
--

CREATE TABLE `positions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `department_id` bigint(20) UNSIGNED DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `code` varchar(30) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `positions`
--

INSERT INTO `positions` (`id`, `company_id`, `department_id`, `name`, `code`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'Developer', 'DEV', 1, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(2, 1, NULL, 'Branch Manager', 'POS-00001', 1, '2026-09-14 17:23:49', '2026-09-14 17:23:49'),
(3, 1, NULL, 'sales', 'POS-00002', 1, '2026-09-14 18:30:32', '2026-09-14 18:30:32');

-- --------------------------------------------------------

--
-- Table structure for table `prescriptions`
--

CREATE TABLE `prescriptions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `visit_id` bigint(20) UNSIGNED DEFAULT NULL,
  `prescription_no` varchar(40) NOT NULL,
  `prescription_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'pending',
  `notes` text DEFAULT NULL,
  `draft_sales_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `prescription_items`
--

CREATE TABLE `prescription_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `prescription_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `unit_id` bigint(20) UNSIGNED DEFAULT NULL,
  `quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `dispensed_quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `dose` varchar(80) DEFAULT NULL,
  `frequency` varchar(80) DEFAULT NULL,
  `duration` varchar(80) DEFAULT NULL,
  `route` varchar(40) DEFAULT NULL,
  `instructions` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'pending',
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `products`
--

CREATE TABLE `products` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `sku` varchar(60) NOT NULL,
  `barcode` varchar(80) DEFAULT NULL,
  `name` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `product_type` enum('stock','service','bundle') NOT NULL DEFAULT 'stock',
  `variant_mode` enum('none','size','color','size_color') NOT NULL DEFAULT 'none',
  `gender` enum('unisex','men','women','boys','girls','kids','baby') NOT NULL DEFAULT 'unisex',
  `season` varchar(40) DEFAULT NULL,
  `material` varchar(80) DEFAULT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `brand_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `tax_id` bigint(20) UNSIGNED DEFAULT NULL,
  `cost_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `sale_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `wholesale_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `min_qty` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `max_qty` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `reorder_qty` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `track_batch` tinyint(1) NOT NULL DEFAULT 0,
  `track_serial` tinyint(1) NOT NULL DEFAULT 0,
  `image_path` varchar(255) DEFAULT NULL,
  `status` enum('active','inactive','archived') NOT NULL DEFAULT 'active',
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_bundle_items`
--

CREATE TABLE `product_bundle_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `bundle_product_id` bigint(20) UNSIGNED NOT NULL,
  `item_product_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL DEFAULT 1.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_images`
--

CREATE TABLE `product_images` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `file_path` varchar(255) NOT NULL,
  `alt_text` varchar(160) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_suppliers`
--

CREATE TABLE `product_suppliers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_sku` varchar(80) DEFAULT NULL,
  `lead_time_days` int(10) UNSIGNED DEFAULT NULL,
  `last_cost` decimal(18,4) DEFAULT NULL,
  `is_preferred` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_units`
--

CREATE TABLE `product_units` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `factor` decimal(18,6) NOT NULL DEFAULT 1.000000,
  `is_purchase` tinyint(1) NOT NULL DEFAULT 0,
  `is_sale` tinyint(1) NOT NULL DEFAULT 0,
  `barcode` varchar(80) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_variants`
--

CREATE TABLE `product_variants` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `size_id` bigint(20) UNSIGNED DEFAULT NULL,
  `color_id` bigint(20) UNSIGNED DEFAULT NULL,
  `sku` varchar(80) NOT NULL,
  `barcode` varchar(80) DEFAULT NULL,
  `cost_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `sale_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `position` int(11) NOT NULL DEFAULT 0,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_invoices`
--

CREATE TABLE `purchase_invoices` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `goods_receipt_id` bigint(20) UNSIGNED DEFAULT NULL,
  `invoice_no` varchar(40) NOT NULL,
  `supplier_invoice_no` varchar(80) DEFAULT NULL,
  `invoice_date` date NOT NULL,
  `due_date` date DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `paid_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_invoice_items`
--

CREATE TABLE `purchase_invoice_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `purchase_invoice_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_orders`
--

CREATE TABLE `purchase_orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_request_id` bigint(20) UNSIGNED DEFAULT NULL,
  `po_no` varchar(40) NOT NULL,
  `po_date` date NOT NULL,
  `expected_date` date DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `approved_by` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `reference` varchar(60) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_order_items`
--

CREATE TABLE `purchase_order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `qty_received` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_returned` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_short` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_requests`
--

CREATE TABLE `purchase_requests` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `request_no` varchar(40) NOT NULL,
  `requested_by` bigint(20) UNSIGNED DEFAULT NULL,
  `request_date` date NOT NULL,
  `needed_date` date DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_request_items`
--

CREATE TABLE `purchase_request_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `purchase_request_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `notes` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_returns`
--

CREATE TABLE `purchase_returns` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `return_no` varchar(40) NOT NULL,
  `return_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_return_items`
--

CREATE TABLE `purchase_return_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `purchase_return_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `quotations`
--

CREATE TABLE `quotations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `quotation_no` varchar(40) NOT NULL,
  `quotation_date` date NOT NULL,
  `valid_until` date DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `quotation_items`
--

CREATE TABLE `quotation_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `quotation_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

CREATE TABLE `roles` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED DEFAULT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_system` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `roles`
--

INSERT INTO `roles` (`id`, `company_id`, `code`, `name`, `description`, `is_system`, `created_at`, `updated_at`) VALUES
(1, 1, 'admin', 'Administrator', 'Full access', 1, '2026-09-13 01:43:41', '2026-09-13 01:43:41'),
(2, 1, 'branch_manager', 'Branch Manager', NULL, 1, '2026-09-13 01:43:41', '2026-09-13 01:43:41'),
(3, 1, 'inventory_manager', 'Inventory Manager', NULL, 1, '2026-09-13 01:43:41', '2026-09-13 01:43:41'),
(4, 1, 'cashier', 'Cashier', NULL, 1, '2026-09-13 01:43:41', '2026-09-13 01:43:41'),
(5, 1, 'accountant', 'Accountant', NULL, 1, '2026-09-13 01:43:41', '2026-09-13 01:43:41'),
(6, 1, 'developer', 'Developer', 'Full system access', 1, '2026-09-14 14:29:51', '2026-09-14 14:29:51');

-- --------------------------------------------------------

--
-- Table structure for table `role_permissions`
--

CREATE TABLE `role_permissions` (
  `role_id` bigint(20) UNSIGNED NOT NULL,
  `permission_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `role_permissions`
--

INSERT INTO `role_permissions` (`role_id`, `permission_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(1, 4),
(1, 5),
(1, 6),
(1, 7),
(1, 8),
(1, 9),
(1, 10),
(1, 11),
(1, 12),
(1, 13),
(1, 14),
(1, 15),
(1, 16),
(1, 17),
(1, 18),
(1, 19),
(1, 20),
(1, 21),
(1, 22),
(1, 23),
(1, 24),
(1, 25),
(1, 26),
(1, 27),
(1, 28),
(1, 29),
(1, 30),
(1, 31),
(1, 32),
(1, 33),
(1, 34),
(1, 35),
(1, 36),
(1, 37),
(1, 38),
(1, 39),
(1, 40),
(1, 41),
(1, 42),
(1, 43),
(1, 44),
(1, 45),
(1, 46),
(1, 47),
(1, 48),
(1, 49),
(1, 50),
(1, 51),
(1, 52),
(1, 53),
(1, 54),
(1, 55),
(1, 56),
(1, 57),
(1, 58),
(1, 59),
(1, 60),
(1, 61),
(1, 62),
(1, 63),
(1, 64),
(1, 65),
(1, 66),
(1, 67),
(1, 68),
(1, 69),
(1, 70),
(1, 71),
(1, 72),
(1, 73),
(1, 74),
(1, 75),
(1, 76),
(1, 77),
(1, 78),
(1, 79),
(1, 80),
(1, 81),
(1, 82),
(1, 83),
(1, 84),
(1, 85),
(1, 86),
(1, 87),
(1, 88),
(1, 89),
(1, 90),
(1, 91),
(1, 92),
(1, 93),
(1, 94),
(1, 95),
(1, 96),
(1, 97),
(1, 98),
(1, 99),
(1, 100),
(1, 101),
(1, 102),
(1, 103),
(1, 104),
(1, 105),
(1, 106),
(1, 107),
(1, 108),
(1, 109),
(1, 110),
(1, 111),
(1, 112),
(1, 113),
(1, 114),
(1, 115),
(1, 116),
(1, 117),
(1, 118),
(1, 119),
(1, 120),
(1, 121),
(1, 122),
(1, 123),
(1, 124),
(1, 125),
(1, 126),
(1, 127),
(1, 128),
(1, 129),
(1, 130),
(1, 131),
(1, 132),
(1, 133),
(1, 134),
(1, 135),
(1, 136),
(1, 137),
(1, 138),
(1, 139),
(1, 140),
(1, 141),
(1, 142),
(1, 143),
(1, 144),
(1, 145),
(1, 146),
(1, 147),
(1, 148),
(1, 149),
(1, 150),
(1, 151),
(1, 152),
(1, 153),
(1, 154),
(1, 155),
(1, 156),
(1, 157),
(1, 158),
(1, 159),
(1, 160),
(1, 161),
(1, 162),
(1, 163),
(1, 164),
(1, 165),
(1, 166),
(1, 167),
(1, 168),
(1, 169),
(1, 170),
(1, 171),
(1, 172),
(1, 173),
(1, 174),
(1, 175),
(1, 176),
(1, 177),
(1, 178),
(1, 179),
(1, 180),
(1, 181),
(1, 182),
(1, 183),
(1, 184),
(1, 185),
(1, 186),
(1, 187),
(1, 188),
(1, 189),
(1, 190),
(1, 191),
(1, 192),
(1, 193),
(1, 194),
(1, 195),
(1, 196),
(1, 197),
(1, 198),
(1, 199),
(1, 200),
(1, 201),
(1, 202),
(1, 203),
(1, 204),
(1, 205),
(1, 206),
(1, 207),
(1, 208),
(1, 209),
(1, 210),
(1, 211),
(1, 212),
(1, 213),
(1, 214),
(1, 215),
(1, 216),
(1, 217),
(1, 218),
(1, 219),
(1, 220),
(1, 221),
(1, 222),
(1, 223),
(1, 224),
(1, 225),
(1, 226),
(1, 227),
(1, 228),
(1, 229),
(1, 230),
(1, 231),
(1, 232),
(1, 233),
(1, 234),
(1, 235),
(1, 236),
(1, 237),
(1, 238),
(1, 239),
(1, 240),
(1, 241),
(1, 242),
(1, 243),
(1, 244),
(1, 245),
(1, 246),
(1, 247),
(1, 248),
(1, 249),
(1, 250),
(1, 251),
(1, 252),
(1, 253),
(1, 254),
(1, 255),
(1, 256),
(1, 257),
(1, 258),
(1, 259),
(1, 260),
(1, 261),
(1, 262),
(1, 263),
(1, 264),
(1, 265),
(1, 266),
(1, 267),
(1, 268),
(1, 269),
(1, 270),
(1, 271),
(1, 272),
(1, 273),
(1, 274),
(1, 275),
(1, 276),
(1, 277),
(1, 278),
(1, 279),
(1, 280),
(1, 281),
(1, 282),
(1, 283),
(1, 284),
(1, 285),
(1, 286),
(1, 287),
(1, 288),
(1, 289),
(1, 290),
(1, 291),
(1, 292),
(1, 293),
(1, 294),
(1, 295),
(1, 296),
(1, 297),
(1, 298),
(1, 299),
(1, 300),
(1, 301),
(1, 302),
(1, 303),
(1, 304),
(1, 305),
(1, 306),
(1, 307),
(1, 308),
(1, 309),
(1, 310),
(1, 311),
(1, 312),
(1, 313),
(1, 314),
(1, 315),
(1, 316),
(1, 317),
(1, 318),
(1, 319),
(1, 320),
(1, 321),
(1, 322),
(1, 323),
(1, 324),
(1, 325),
(1, 326),
(1, 327),
(1, 328),
(1, 329),
(1, 330),
(1, 331),
(1, 332),
(1, 333),
(1, 334),
(1, 335),
(1, 336),
(1, 337),
(1, 338),
(1, 339),
(1, 340),
(1, 341),
(1, 342),
(1, 383),
(1, 384),
(1, 385),
(1, 386),
(1, 387),
(1, 388),
(1, 389),
(1, 390),
(1, 391),
(1, 392),
(1, 393),
(1, 394),
(1, 395),
(1, 396),
(1, 397),
(1, 398),
(1, 399),
(1, 400),
(1, 401),
(1, 402),
(1, 403),
(1, 404),
(1, 405),
(1, 406),
(1, 407),
(1, 408),
(1, 409),
(1, 410),
(1, 411),
(1, 412),
(1, 413),
(1, 414),
(1, 415),
(1, 416),
(1, 417),
(1, 418),
(1, 419),
(1, 420),
(1, 421),
(1, 422),
(1, 423),
(2, 1),
(2, 3),
(2, 5),
(2, 7),
(2, 8),
(2, 9),
(2, 14),
(2, 15),
(2, 16),
(2, 17),
(2, 18),
(2, 19),
(2, 20),
(2, 21),
(2, 22),
(2, 23),
(2, 25),
(2, 26),
(2, 27),
(2, 28),
(2, 29),
(2, 31),
(2, 32),
(2, 33),
(2, 34),
(2, 35),
(2, 41),
(2, 45),
(2, 48),
(2, 49),
(2, 285),
(3, 1),
(3, 7),
(3, 8),
(3, 9),
(3, 11),
(3, 12),
(3, 13),
(3, 14),
(3, 15),
(3, 16),
(3, 17),
(3, 18),
(3, 19),
(3, 20),
(3, 22),
(3, 45),
(3, 48),
(3, 49),
(3, 285),
(4, 1),
(4, 7),
(4, 14),
(4, 25),
(4, 26),
(4, 29),
(4, 31),
(4, 32),
(4, 48),
(4, 49),
(5, 1),
(5, 19),
(5, 23),
(5, 25),
(5, 29),
(5, 32),
(5, 34),
(5, 36),
(5, 37),
(5, 38),
(5, 39),
(5, 40),
(5, 45),
(5, 48),
(5, 49),
(6, 1),
(6, 2),
(6, 3),
(6, 4),
(6, 5),
(6, 6),
(6, 7),
(6, 8),
(6, 9),
(6, 10),
(6, 11),
(6, 12),
(6, 13),
(6, 14),
(6, 15),
(6, 16),
(6, 17),
(6, 18),
(6, 19),
(6, 20),
(6, 21),
(6, 22),
(6, 23),
(6, 24),
(6, 25),
(6, 26),
(6, 27),
(6, 28),
(6, 29),
(6, 30),
(6, 31),
(6, 32),
(6, 33),
(6, 34),
(6, 35),
(6, 36),
(6, 37),
(6, 38),
(6, 39),
(6, 40),
(6, 41),
(6, 42),
(6, 43),
(6, 44),
(6, 45),
(6, 46),
(6, 47),
(6, 48),
(6, 49),
(6, 285);

-- --------------------------------------------------------

--
-- Table structure for table `sales_invoices`
--

CREATE TABLE `sales_invoices` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `sales_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `delivery_id` bigint(20) UNSIGNED DEFAULT NULL,
  `invoice_no` varchar(40) NOT NULL,
  `invoice_date` date NOT NULL,
  `due_date` date DEFAULT NULL,
  `invoice_type` enum('standard','pos') NOT NULL DEFAULT 'standard',
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `paid_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `cogs_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `reference` varchar(60) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sales_invoice_items`
--

CREATE TABLE `sales_invoice_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `sales_invoice_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sales_orders`
--

CREATE TABLE `sales_orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `quotation_id` bigint(20) UNSIGNED DEFAULT NULL,
  `so_no` varchar(40) NOT NULL,
  `so_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `reserved` tinyint(1) NOT NULL DEFAULT 0,
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sales_order_items`
--

CREATE TABLE `sales_order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `sales_order_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `qty_delivered` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sales_returns`
--

CREATE TABLE `sales_returns` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `sales_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `return_no` varchar(40) NOT NULL,
  `return_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sales_return_items`
--

CREATE TABLE `sales_return_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `sales_return_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `unit_price` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `serial_numbers`
--

CREATE TABLE `serial_numbers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `serial_no` varchar(120) NOT NULL,
  `status` enum('in_stock','reserved','sold','returned','scrapped') NOT NULL DEFAULT 'in_stock',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `settings`
--

CREATE TABLE `settings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED DEFAULT NULL,
  `setting_key` varchar(80) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `settings`
--

INSERT INTO `settings` (`id`, `company_id`, `setting_key`, `setting_value`, `created_at`, `updated_at`) VALUES
(1, 1, 'invoice_footer', 'Thank you for Bussines with Seven12  Pharmacy & Clinic.', '2026-09-13 01:43:42', '2026-09-27 00:53:32'),
(2, 1, 'pos_default_customer', '118', '2026-09-13 01:43:42', '2026-10-03 11:11:04'),
(3, 1, 'logo_path', 'branding/logo-main-1-1789387789.png', '2026-09-14 00:06:05', '2026-09-14 15:09:49'),
(4, 1, 'system_name', 'seven12  Pharmacy & Clinic', '2026-09-14 00:07:21', '2026-09-27 00:53:32'),
(5, 1, 'system_short_name', 'seven12', '2026-09-14 00:07:21', '2026-09-27 00:53:32'),
(6, 1, 'login_subtitle', 'Sign in to Seven12  Pharmacy & Clinic', '2026-09-14 00:07:21', '2026-09-27 00:53:32'),
(7, 1, 'footer_text', '© 2026 Seven12 Pharmacy & Clinic.', '2026-09-14 00:07:21', '2026-09-27 00:53:32'),
(8, 1, 'phone_2', '', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(9, 1, 'smtp_host', 'smtp.gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(10, 1, 'smtp_port', '587', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(11, 1, 'smtp_user', 'warsantech7@gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(12, 1, 'smtp_from_email', 'warsantech7@gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(13, 1, 'smtp_from_name', 'seven12  Pharmacy & Clinic', '2026-09-14 15:09:34', '2026-09-27 00:53:32'),
(14, 1, 'icon_logo_path', 'branding/logo-icon-1-1789999946.png', '2026-09-14 15:09:53', '2026-09-27 00:53:32'),
(15, 1, 'favicon_path', 'branding/logo-favicon-1-1789999948.png', '2026-09-14 15:09:57', '2026-09-27 00:53:32'),
(16, 1, 'invoice_logo_path', 'branding/logo-invoice-1-1789387809.png', '2026-09-14 15:10:09', '2026-09-14 15:10:09'),
(17, 1, 'smtp_pass', 'cycqgdbqcwpvdyba', '2026-09-15 10:19:03', '2026-09-15 10:19:03');

-- --------------------------------------------------------

--
-- Table structure for table `sizes`
--

CREATE TABLE `sizes` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(60) NOT NULL,
  `code` varchar(24) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `specializations`
--

CREATE TABLE `specializations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `specializations`
--

INSERT INTO `specializations` (`id`, `company_id`, `code`, `name`, `description`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, NULL, 'General Medicine', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(2, 1, NULL, 'Paediatrics', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(3, 1, NULL, 'Internal Medicine', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(4, 1, NULL, 'Surgery', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(5, 1, NULL, 'Orthopaedics', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(6, 1, NULL, 'Obstetrics & Gynaecology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(7, 1, NULL, 'Cardiology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(8, 1, NULL, 'Dermatology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(9, 1, NULL, 'Ophthalmology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(10, 1, NULL, 'Ear, Nose & Throat', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(11, 1, NULL, 'Dentistry', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(12, 1, NULL, 'Radiology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(13, 1, NULL, 'Anaesthesiology', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(14, 1, NULL, 'Emergency Medicine', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(15, 1, NULL, 'Laboratory', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(16, 1, NULL, 'Pharmacy', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(17, 1, NULL, 'Nursing', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(18, 1, NULL, 'Midwifery', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(19, 1, NULL, 'Physiotherapy', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(20, 1, NULL, 'Nutrition', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(21, 1, NULL, 'Public Health', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(22, 1, NULL, 'Administration', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(23, 1, NULL, 'Finance & Accounting', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(24, 1, NULL, 'Sales & Store', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30'),
(25, 1, NULL, 'generral medicine', NULL, 1, '2026-09-29 14:16:30', '2026-09-29 14:16:30');

-- --------------------------------------------------------

--
-- Table structure for table `stock_adjustments`
--

CREATE TABLE `stock_adjustments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `adjustment_no` varchar(40) NOT NULL,
  `adjustment_date` date NOT NULL,
  `adjustment_type` enum('increase','decrease','count_variance') NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `approved_by` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `journal_entry_id` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_adjustment_items`
--

CREATE TABLE `stock_adjustment_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `stock_adjustment_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `qty_system` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_actual` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_diff` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_balances`
--

CREATE TABLE `stock_balances` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `batch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `reserved_quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `available_quantity` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `avg_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_counts`
--

CREATE TABLE `stock_counts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `count_no` varchar(40) NOT NULL,
  `count_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `approved_by` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `posted_by` bigint(20) UNSIGNED DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `stock_adjustment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_count_items`
--

CREATE TABLE `stock_count_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `stock_count_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `qty_system` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_counted` decimal(18,4) DEFAULT NULL,
  `qty_diff` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_reservations`
--

CREATE TABLE `stock_reservations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `batch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `reference_type` varchar(40) NOT NULL,
  `reference_id` bigint(20) UNSIGNED NOT NULL,
  `status` enum('active','released','consumed') NOT NULL DEFAULT 'active',
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_transfers`
--

CREATE TABLE `stock_transfers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `transfer_no` varchar(40) NOT NULL,
  `from_branch_id` bigint(20) UNSIGNED NOT NULL,
  `from_location_id` bigint(20) UNSIGNED NOT NULL,
  `to_branch_id` bigint(20) UNSIGNED NOT NULL,
  `to_location_id` bigint(20) UNSIGNED NOT NULL,
  `transfer_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `approved_by` bigint(20) UNSIGNED DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `shipped_by` bigint(20) UNSIGNED DEFAULT NULL,
  `shipped_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stock_transfer_items`
--

CREATE TABLE `stock_transfer_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `stock_transfer_id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `variant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `unit_id` bigint(20) UNSIGNED NOT NULL,
  `quantity` decimal(18,4) NOT NULL,
  `qty_shipped` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `qty_received` decimal(18,4) NOT NULL DEFAULT 0.0000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `suppliers`
--

CREATE TABLE `suppliers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(160) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `credit_limit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `payment_term_id` bigint(20) UNSIGNED DEFAULT NULL,
  `opening_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `current_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `taxes`
--

CREATE TABLE `taxes` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(80) NOT NULL,
  `code` varchar(20) NOT NULL,
  `rate` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `is_inclusive` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `taxes`
--

INSERT INTO `taxes` (`id`, `company_id`, `name`, `code`, `rate`, `is_inclusive`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Zero', 'Z', 0.0000, 0, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(2, 1, 'VAT 5%', 'V5', 5.0000, 0, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42');

-- --------------------------------------------------------

--
-- Table structure for table `units`
--

CREATE TABLE `units` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(80) NOT NULL,
  `code` varchar(20) NOT NULL,
  `is_base` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `units`
--

INSERT INTO `units` (`id`, `company_id`, `name`, `code`, `is_base`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Piece', 'pcs', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(2, 1, 'Tablet', 'tab', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(3, 1, 'Capsule', 'cap', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(4, 1, 'Pill', 'pill', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(5, 1, 'Syrup', 'syrup', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(6, 1, 'Bottle', 'btl', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(7, 1, 'Injection', 'inj', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(8, 1, 'Ampoule', 'amp', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(9, 1, 'Vial', 'vial', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(10, 1, 'Sachet', 'sach', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(11, 1, 'Strip', 'strip', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(12, 1, 'Blister', 'blister', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(13, 1, 'Tube', 'tube', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(14, 1, 'Cream', 'cream', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(15, 1, 'Ointment', 'oint', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(16, 1, 'Gel', 'gel', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(17, 1, 'Lotion', 'lotion', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(18, 1, 'Drops', 'drops', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(19, 1, 'Eye Drops', 'edrops', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(20, 1, 'Nasal Drops', 'ndrops', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(21, 1, 'Spray', 'spray', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(22, 1, 'Inhaler', 'inh', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(23, 1, 'Suppository', 'supp', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(24, 1, 'Patch', 'patch', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(25, 1, 'Powder', 'pwd', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(26, 1, 'Granules', 'gran', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(27, 1, 'Solution', 'sol', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(28, 1, 'Suspension', 'susp', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(29, 1, 'IV Fluid', 'iv', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(30, 1, 'Bag', 'bag', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(31, 1, 'Box', 'box', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(32, 1, 'Carton', 'ctn', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(33, 1, 'Pack', 'pack', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(34, 1, 'Case', 'case', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(35, 1, 'Dozen', 'dz', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28');

-- --------------------------------------------------------

--
-- Table structure for table `unit_conversions`
--

CREATE TABLE `unit_conversions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `from_unit_id` bigint(20) UNSIGNED NOT NULL,
  `to_unit_id` bigint(20) UNSIGNED NOT NULL,
  `factor` decimal(18,6) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `unit_conversions`
--

INSERT INTO `unit_conversions` (`id`, `company_id`, `from_unit_id`, `to_unit_id`, `factor`, `created_at`, `updated_at`) VALUES
(1, 1, 2, 1, 24.000000, '2026-09-13 01:43:42', '2026-09-13 01:43:42');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `employee_id` bigint(20) UNSIGNED DEFAULT NULL,
  `username` varchar(60) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `avatar_path` varchar(255) DEFAULT NULL,
  `full_name` varchar(160) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `status` enum('active','inactive','locked') NOT NULL DEFAULT 'active',
  `privilege_mode` varchar(20) NOT NULL DEFAULT 'role',
  `failed_attempts` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  `default_branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `default_location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `company_id`, `employee_id`, `username`, `email`, `phone`, `address`, `avatar_path`, `full_name`, `password_hash`, `status`, `privilege_mode`, `failed_attempts`, `locked_until`, `last_login_at`, `last_login_ip`, `must_change_password`, `default_branch_id`, `default_location_id`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, NULL, 'admin', 'admin@local', NULL, NULL, 'avatars/u1-833ebb0531db.jpg', 'Administrator', '$2y$10$ZWBvVNsCehyvaNKrhkzFcOPnmyLCGkjkBrVd12YVT4F7YtlsesBCK', 'active', 'role', 0, NULL, '2026-10-03 11:14:18', '::1', 0, 1, 1, '2026-10-03 11:11:04', '2026-10-03 11:14:19', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `user_branches`
--

CREATE TABLE `user_branches` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_branches`
--

INSERT INTO `user_branches` (`user_id`, `branch_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(1, 4);

-- --------------------------------------------------------

--
-- Table structure for table `user_locations`
--

CREATE TABLE `user_locations` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_locations`
--

INSERT INTO `user_locations` (`user_id`, `location_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(1, 4);

-- --------------------------------------------------------

--
-- Table structure for table `user_permissions`
--

CREATE TABLE `user_permissions` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `permission_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_roles`
--

CREATE TABLE `user_roles` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `role_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_roles`
--

INSERT INTO `user_roles` (`user_id`, `role_id`) VALUES
(1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `visits`
--

CREATE TABLE `visits` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `patient_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `appointment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `department_id` bigint(20) UNSIGNED DEFAULT NULL,
  `visit_no` varchar(40) NOT NULL,
  `visit_date` date NOT NULL,
  `visit_type` enum('opd','emergency','follow_up','inpatient') NOT NULL DEFAULT 'opd',
  `chief_complaint` text DEFAULT NULL,
  `symptoms` text DEFAULT NULL,
  `clinical_notes` text DEFAULT NULL,
  `diagnosis` text DEFAULT NULL,
  `treatment_plan` text DEFAULT NULL,
  `follow_up_date` date DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'in_consultation',
  `consultation_fee` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `charge_consultation` tinyint(1) NOT NULL DEFAULT 1,
  `consultation_discount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `sales_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `visit_vitals`
--

CREATE TABLE `visit_vitals` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `company_id` bigint(20) UNSIGNED NOT NULL,
  `visit_id` bigint(20) UNSIGNED NOT NULL,
  `temperature` decimal(5,2) DEFAULT NULL,
  `blood_pressure` varchar(20) DEFAULT NULL,
  `pulse` int(11) DEFAULT NULL,
  `respiratory_rate` int(11) DEFAULT NULL,
  `oxygen_saturation` decimal(5,2) DEFAULT NULL,
  `weight` decimal(7,2) DEFAULT NULL,
  `height` decimal(7,2) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `recorded_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Stand-in structure for view `vw_variant_stock`
-- (See below for the actual view)
--
CREATE TABLE `vw_variant_stock` (
`variant_id` bigint(20) unsigned
,`company_id` bigint(20) unsigned
,`product_id` bigint(20) unsigned
,`product_name` varchar(200)
,`product_sku` varchar(60)
,`variant_sku` varchar(80)
,`barcode` varchar(80)
,`size_name` varchar(60)
,`size_code` varchar(24)
,`color_name` varchar(60)
,`color_code` varchar(24)
,`hex_code` varchar(9)
,`cost_price` decimal(18,4)
,`sale_price` decimal(18,4)
,`stock_qty` decimal(40,4)
,`stock_value` decimal(58,8)
);

-- --------------------------------------------------------

--
-- Structure for view `vw_variant_stock`
--
DROP TABLE IF EXISTS `vw_variant_stock`;

CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `vw_variant_stock`  AS SELECT `pv`.`id` AS `variant_id`, `pv`.`company_id` AS `company_id`, `pv`.`product_id` AS `product_id`, `p`.`name` AS `product_name`, `p`.`sku` AS `product_sku`, `pv`.`sku` AS `variant_sku`, `pv`.`barcode` AS `barcode`, coalesce(`s`.`name`,'—') AS `size_name`, coalesce(`s`.`code`,'') AS `size_code`, coalesce(`c`.`name`,'—') AS `color_name`, coalesce(`c`.`code`,'') AS `color_code`, `c`.`hex_code` AS `hex_code`, coalesce(`pv`.`cost_price`,0) AS `cost_price`, coalesce(`pv`.`sale_price`,0) AS `sale_price`, coalesce(sum(`sb`.`available_quantity`),0) AS `stock_qty`, coalesce(sum(`sb`.`quantity` * `sb`.`avg_cost`),0) AS `stock_value` FROM ((((`product_variants` `pv` join `products` `p` on(`p`.`id` = `pv`.`product_id`)) left join `sizes` `s` on(`s`.`id` = `pv`.`size_id`)) left join `colors` `c` on(`c`.`id` = `pv`.`color_id`)) left join `stock_balances` `sb` on(`sb`.`variant_id` = `pv`.`id`)) WHERE `pv`.`is_active` = 1 GROUP BY `pv`.`id`, `pv`.`company_id`, `pv`.`product_id`, `p`.`name`, `p`.`sku`, `pv`.`sku`, `pv`.`barcode`, `s`.`name`, `s`.`code`, `c`.`name`, `c`.`code`, `c`.`hex_code`, `pv`.`cost_price`, `pv`.`sale_price` ;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `accounts`
--
ALTER TABLE `accounts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_accounts_company_code` (`company_id`,`code`),
  ADD KEY `idx_accounts_type` (`account_type`),
  ADD KEY `fk_accounts_parent` (`parent_id`);

--
-- Indexes for table `appointments`
--
ALTER TABLE `appointments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_appt_company_no` (`company_id`,`appointment_no`),
  ADD KEY `idx_appt_date` (`company_id`,`appointment_date`),
  ADD KEY `idx_appt_patient` (`patient_id`),
  ADD KEY `idx_appt_doctor` (`doctor_id`),
  ADD KEY `idx_appt_status` (`status`),
  ADD KEY `fk_appt_branch` (`branch_id`),
  ADD KEY `fk_appt_department` (`department_id`);

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_audit_company_time` (`company_id`,`created_at`),
  ADD KEY `idx_audit_entity` (`entity_type`,`entity_id`),
  ADD KEY `idx_audit_user` (`user_id`),
  ADD KEY `idx_audit_action` (`action`);

--
-- Indexes for table `batches`
--
ALTER TABLE `batches`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_batches` (`product_id`,`batch_no`),
  ADD KEY `idx_batches_expiry` (`expiry_date`),
  ADD KEY `fk_batches_company` (`company_id`);

--
-- Indexes for table `branches`
--
ALTER TABLE `branches`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_branches_company_code` (`company_id`,`code`),
  ADD KEY `idx_branches_company` (`company_id`);

--
-- Indexes for table `brands`
--
ALTER TABLE `brands`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_brands_company_code` (`company_id`,`code`);

--
-- Indexes for table `cash_sessions`
--
ALTER TABLE `cash_sessions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_cash_session_no` (`company_id`,`session_no`),
  ADD KEY `idx_cash_session_open` (`company_id`,`branch_id`,`cashier_id`,`status`),
  ADD KEY `idx_cash_session_date` (`company_id`,`session_date`),
  ADD KEY `idx_cash_session_account` (`money_account_id`);

--
-- Indexes for table `cash_session_counts`
--
ALTER TABLE `cash_session_counts`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_csc_session` (`cash_session_id`);

--
-- Indexes for table `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_categories_company_code` (`company_id`,`code`),
  ADD KEY `idx_categories_parent` (`parent_id`);

--
-- Indexes for table `colors`
--
ALTER TABLE `colors`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_colors_company_code` (`company_id`,`code`),
  ADD KEY `idx_colors_order` (`company_id`,`sort_order`);

--
-- Indexes for table `companies`
--
ALTER TABLE `companies`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_companies_code` (`code`),
  ADD KEY `idx_companies_currency` (`currency_id`);

--
-- Indexes for table `currencies`
--
ALTER TABLE `currencies`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_currencies_code` (`code`);

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_customers_company_code` (`company_id`,`code`),
  ADD KEY `idx_customers_name` (`name`),
  ADD KEY `fk_customers_term` (`payment_term_id`);

--
-- Indexes for table `deliveries`
--
ALTER TABLE `deliveries`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_dn_company_no` (`company_id`,`delivery_no`),
  ADD KEY `idx_dn_so` (`sales_order_id`),
  ADD KEY `fk_dn_branch` (`branch_id`),
  ADD KEY `fk_dn_location` (`location_id`),
  ADD KEY `fk_dn_customer` (`customer_id`);

--
-- Indexes for table `delivery_items`
--
ALTER TABLE `delivery_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_di_dn` (`delivery_id`),
  ADD KEY `fk_di_soi` (`sales_order_item_id`),
  ADD KEY `fk_di_product` (`product_id`),
  ADD KEY `fk_di_unit` (`unit_id`),
  ADD KEY `idx_di_variant` (`variant_id`);

--
-- Indexes for table `departments`
--
ALTER TABLE `departments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_departments_company_code` (`company_id`,`code`);

--
-- Indexes for table `diagnoses`
--
ALTER TABLE `diagnoses`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_diag_patient` (`patient_id`),
  ADD KEY `idx_diag_visit` (`visit_id`),
  ADD KEY `fk_diag_company` (`company_id`),
  ADD KEY `fk_diag_doctor` (`doctor_id`);

--
-- Indexes for table `doctors`
--
ALTER TABLE `doctors`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_doctors_company_no` (`company_id`,`doctor_no`),
  ADD KEY `idx_doctors_department` (`department_id`),
  ADD KEY `idx_doctors_user` (`user_id`),
  ADD KEY `idx_doctors_name` (`full_name`),
  ADD KEY `fk_doctors_branch` (`branch_id`),
  ADD KEY `fk_doctors_employee` (`employee_id`),
  ADD KEY `idx_doctors_specialization` (`specialization_id`);

--
-- Indexes for table `document_sequences`
--
ALTER TABLE `document_sequences`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_doc_seq` (`company_id`,`doc_type`);

--
-- Indexes for table `employees`
--
ALTER TABLE `employees`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_employees_company_no` (`company_id`,`employee_no`),
  ADD KEY `idx_employees_branch` (`branch_id`),
  ADD KEY `fk_employees_dept` (`department_id`),
  ADD KEY `fk_employees_position` (`position_id`),
  ADD KEY `idx_employees_specialization` (`specialization_id`);

--
-- Indexes for table `expenses`
--
ALTER TABLE `expenses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_exp_company_no` (`company_id`,`expense_no`),
  ADD KEY `fk_exp_branch` (`branch_id`),
  ADD KEY `fk_exp_account` (`account_id`),
  ADD KEY `fk_exp_pm` (`payment_method_id`),
  ADD KEY `fk_exp_je` (`journal_entry_id`);

--
-- Indexes for table `goods_receipts`
--
ALTER TABLE `goods_receipts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_grn_company_no` (`company_id`,`grn_no`),
  ADD KEY `idx_grn_po` (`purchase_order_id`),
  ADD KEY `idx_grn_status` (`status`),
  ADD KEY `fk_grn_branch` (`branch_id`),
  ADD KEY `fk_grn_location` (`location_id`),
  ADD KEY `fk_grn_supplier` (`supplier_id`),
  ADD KEY `fk_grn_created` (`created_by`);

--
-- Indexes for table `goods_receipt_items`
--
ALTER TABLE `goods_receipt_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_gri_grn` (`goods_receipt_id`),
  ADD KEY `fk_gri_poi` (`purchase_order_item_id`),
  ADD KEY `fk_gri_product` (`product_id`),
  ADD KEY `fk_gri_unit` (`unit_id`),
  ADD KEY `idx_gri_variant` (`variant_id`);

--
-- Indexes for table `inventory_transactions`
--
ALTER TABLE `inventory_transactions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_it_company_date` (`company_id`,`created_at`),
  ADD KEY `idx_it_product` (`product_id`,`created_at`),
  ADD KEY `idx_it_location` (`location_id`),
  ADD KEY `idx_it_ref` (`reference_type`,`reference_id`),
  ADD KEY `idx_it_type` (`txn_type`),
  ADD KEY `fk_it_branch` (`branch_id`),
  ADD KEY `fk_it_batch` (`batch_id`),
  ADD KEY `fk_it_user` (`created_by`),
  ADD KEY `idx_it_variant` (`variant_id`);

--
-- Indexes for table `journal_entries`
--
ALTER TABLE `journal_entries`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_je_company_no` (`company_id`,`entry_no`),
  ADD KEY `idx_je_date` (`entry_date`),
  ADD KEY `idx_je_ref` (`reference_type`,`reference_id`),
  ADD KEY `fk_je_branch` (`branch_id`);

--
-- Indexes for table `journal_lines`
--
ALTER TABLE `journal_lines`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_jl_je` (`journal_entry_id`),
  ADD KEY `idx_jl_account` (`account_id`);

--
-- Indexes for table `lab_orders`
--
ALTER TABLE `lab_orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_laborder_company_no` (`company_id`,`order_no`),
  ADD KEY `idx_laborder_patient` (`patient_id`),
  ADD KEY `idx_laborder_doctor` (`doctor_id`),
  ADD KEY `idx_laborder_status` (`status`),
  ADD KEY `fk_laborder_branch` (`branch_id`),
  ADD KEY `fk_laborder_visit` (`visit_id`);

--
-- Indexes for table `lab_order_items`
--
ALTER TABLE `lab_order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_loi_order` (`lab_order_id`),
  ADD KEY `idx_loi_test` (`lab_test_id`),
  ADD KEY `fk_loi_tech` (`technician_id`),
  ADD KEY `idx_loi_status` (`status`),
  ADD KEY `idx_loi_slip` (`slip_no`);

--
-- Indexes for table `lab_tests`
--
ALTER TABLE `lab_tests`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_labtest_company_code` (`company_id`,`code`),
  ADD KEY `idx_labtest_category` (`category_id`);

--
-- Indexes for table `lab_test_categories`
--
ALTER TABLE `lab_test_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_ltc_company_code` (`company_id`,`code`);

--
-- Indexes for table `locations`
--
ALTER TABLE `locations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_locations_branch_code` (`branch_id`,`code`),
  ADD KEY `idx_locations_company` (`company_id`),
  ADD KEY `idx_locations_branch` (`branch_id`);

--
-- Indexes for table `login_attempts`
--
ALTER TABLE `login_attempts`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_login_attempts_user_time` (`username`,`attempted_at`),
  ADD KEY `idx_login_attempts_ip_time` (`ip_address`,`attempted_at`);

--
-- Indexes for table `money_accounts`
--
ALTER TABLE `money_accounts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_money_accounts_code` (`company_id`,`code`),
  ADD KEY `idx_money_accounts_company` (`company_id`),
  ADD KEY `idx_money_accounts_type` (`account_type`),
  ADD KEY `idx_money_accounts_gl` (`gl_account_id`);

--
-- Indexes for table `money_account_transfers`
--
ALTER TABLE `money_account_transfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_money_xfer_no` (`company_id`,`transfer_no`),
  ADD KEY `idx_money_xfer_company` (`company_id`);

--
-- Indexes for table `money_account_txns`
--
ALTER TABLE `money_account_txns`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_mat_account_date` (`money_account_id`,`txn_date`,`id`),
  ADD KEY `idx_mat_company` (`company_id`),
  ADD KEY `idx_mat_ref` (`reference_type`,`reference_id`);

--
-- Indexes for table `notifications`
--
ALTER TABLE `notifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_notif_user_read` (`user_id`,`is_read`),
  ADD KEY `idx_notif_company` (`company_id`,`created_at`);

--
-- Indexes for table `password_resets`
--
ALTER TABLE `password_resets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_pr_email` (`email`),
  ADD KEY `idx_pr_user` (`user_id`);

--
-- Indexes for table `patients`
--
ALTER TABLE `patients`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_patients_company_mrn` (`company_id`,`mrn`),
  ADD KEY `idx_patients_name` (`full_name`),
  ADD KEY `idx_patients_phone` (`phone`),
  ADD KEY `idx_patients_customer` (`customer_id`);

--
-- Indexes for table `patient_allergies`
--
ALTER TABLE `patient_allergies`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_allergy_patient` (`patient_id`),
  ADD KEY `fk_allergy_company` (`company_id`);

--
-- Indexes for table `patient_medical_history`
--
ALTER TABLE `patient_medical_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_history_patient` (`patient_id`),
  ADD KEY `fk_history_company` (`company_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pay_company_no` (`company_id`,`payment_no`),
  ADD KEY `idx_pay_customer` (`customer_id`),
  ADD KEY `idx_pay_supplier` (`supplier_id`),
  ADD KEY `fk_pay_branch` (`branch_id`),
  ADD KEY `fk_pay_method` (`payment_method_id`),
  ADD KEY `fk_pay_je` (`journal_entry_id`);

--
-- Indexes for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_pa_payment` (`payment_id`),
  ADD KEY `fk_pa_si` (`sales_invoice_id`),
  ADD KEY `fk_pa_pi` (`purchase_invoice_id`);

--
-- Indexes for table `payment_methods`
--
ALTER TABLE `payment_methods`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pm_company_code` (`company_id`,`code`);

--
-- Indexes for table `payment_terms`
--
ALTER TABLE `payment_terms`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pt_company_code` (`company_id`,`code`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_permissions_code` (`code`),
  ADD KEY `idx_permissions_module` (`module`);

--
-- Indexes for table `pharmacy_dispensings`
--
ALTER TABLE `pharmacy_dispensings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_disp_company_no` (`company_id`,`dispensing_no`),
  ADD KEY `idx_disp_prescription` (`prescription_id`),
  ADD KEY `idx_disp_patient` (`patient_id`),
  ADD KEY `fk_disp_branch` (`branch_id`),
  ADD KEY `fk_disp_location` (`location_id`);

--
-- Indexes for table `pharmacy_dispensing_items`
--
ALTER TABLE `pharmacy_dispensing_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_dispi_disp` (`dispensing_id`),
  ADD KEY `idx_dispi_product` (`product_id`),
  ADD KEY `fk_dispi_item` (`prescription_item_id`),
  ADD KEY `fk_dispi_batch` (`batch_id`);

--
-- Indexes for table `pi_probe`
--
ALTER TABLE `pi_probe`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pi_path` (`file_path`),
  ADD KEY `idx_pi_product` (`product_id`),
  ADD KEY `idx_pi_variant` (`variant_id`);

--
-- Indexes for table `positions`
--
ALTER TABLE `positions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_positions_company_code` (`company_id`,`code`),
  ADD KEY `idx_positions_dept` (`department_id`);

--
-- Indexes for table `prescriptions`
--
ALTER TABLE `prescriptions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_rx_company_no` (`company_id`,`prescription_no`),
  ADD KEY `idx_rx_patient` (`patient_id`),
  ADD KEY `idx_rx_doctor` (`doctor_id`),
  ADD KEY `idx_rx_status` (`status`),
  ADD KEY `fk_rx_branch` (`branch_id`),
  ADD KEY `fk_rx_visit` (`visit_id`);

--
-- Indexes for table `prescription_items`
--
ALTER TABLE `prescription_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_rxi_rx` (`prescription_id`),
  ADD KEY `idx_rxi_product` (`product_id`),
  ADD KEY `fk_rxi_unit` (`unit_id`);

--
-- Indexes for table `products`
--
ALTER TABLE `products`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_products_company_sku` (`company_id`,`sku`),
  ADD UNIQUE KEY `uq_products_company_barcode` (`company_id`,`barcode`),
  ADD KEY `idx_products_category` (`category_id`),
  ADD KEY `idx_products_brand` (`brand_id`),
  ADD KEY `idx_products_name` (`name`),
  ADD KEY `idx_products_status` (`status`),
  ADD KEY `fk_products_unit` (`unit_id`),
  ADD KEY `fk_products_tax` (`tax_id`),
  ADD KEY `fk_products_created_by` (`created_by`),
  ADD KEY `idx_products_variant_mode` (`variant_mode`),
  ADD KEY `idx_products_gender` (`gender`);

--
-- Indexes for table `product_bundle_items`
--
ALTER TABLE `product_bundle_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_bundle` (`bundle_product_id`),
  ADD KEY `fk_bundle_item` (`item_product_id`);

--
-- Indexes for table `product_images`
--
ALTER TABLE `product_images`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_product_images_path` (`file_path`),
  ADD KEY `idx_product_images_product` (`product_id`,`sort_order`),
  ADD KEY `idx_product_images_variant` (`variant_id`),
  ADD KEY `fk_product_images_company` (`company_id`);

--
-- Indexes for table `product_suppliers`
--
ALTER TABLE `product_suppliers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_product_suppliers` (`product_id`,`supplier_id`),
  ADD KEY `idx_ps_supplier` (`supplier_id`);

--
-- Indexes for table `product_units`
--
ALTER TABLE `product_units`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_product_units` (`product_id`,`unit_id`),
  ADD KEY `fk_pu_unit` (`unit_id`);

--
-- Indexes for table `product_variants`
--
ALTER TABLE `product_variants`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_variants_company_sku` (`company_id`,`sku`),
  ADD UNIQUE KEY `uq_variants_axes` (`product_id`,`size_id`,`color_id`),
  ADD KEY `idx_variants_product` (`product_id`),
  ADD KEY `idx_variants_barcode` (`company_id`,`barcode`),
  ADD KEY `idx_variants_size` (`size_id`),
  ADD KEY `idx_variants_color` (`color_id`);

--
-- Indexes for table `purchase_invoices`
--
ALTER TABLE `purchase_invoices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pi_company_no` (`company_id`,`invoice_no`),
  ADD KEY `idx_pi_supplier` (`supplier_id`),
  ADD KEY `idx_pi_status` (`status`),
  ADD KEY `fk_pi_branch` (`branch_id`),
  ADD KEY `fk_pi_po` (`purchase_order_id`),
  ADD KEY `fk_pi_grn` (`goods_receipt_id`),
  ADD KEY `fk_pi_created` (`created_by`);

--
-- Indexes for table `purchase_invoice_items`
--
ALTER TABLE `purchase_invoice_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_pii_pi` (`purchase_invoice_id`),
  ADD KEY `fk_pii_product` (`product_id`),
  ADD KEY `fk_pii_unit` (`unit_id`),
  ADD KEY `idx_pii_variant` (`variant_id`);

--
-- Indexes for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_po_company_no` (`company_id`,`po_no`),
  ADD KEY `idx_po_supplier` (`supplier_id`),
  ADD KEY `idx_po_status` (`status`),
  ADD KEY `fk_po_branch` (`branch_id`),
  ADD KEY `fk_po_location` (`location_id`),
  ADD KEY `fk_po_pr` (`purchase_request_id`),
  ADD KEY `fk_po_created` (`created_by`);

--
-- Indexes for table `purchase_order_items`
--
ALTER TABLE `purchase_order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_poi_po` (`purchase_order_id`),
  ADD KEY `fk_poi_product` (`product_id`),
  ADD KEY `fk_poi_unit` (`unit_id`),
  ADD KEY `idx_poi_variant` (`variant_id`);

--
-- Indexes for table `purchase_requests`
--
ALTER TABLE `purchase_requests`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pr_company_no` (`company_id`,`request_no`),
  ADD KEY `idx_pr_branch` (`branch_id`),
  ADD KEY `idx_pr_status` (`status`),
  ADD KEY `fk_pr_user` (`requested_by`);

--
-- Indexes for table `purchase_request_items`
--
ALTER TABLE `purchase_request_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_pri_pr` (`purchase_request_id`),
  ADD KEY `fk_pri_product` (`product_id`),
  ADD KEY `fk_pri_unit` (`unit_id`);

--
-- Indexes for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_pret_company_no` (`company_id`,`return_no`),
  ADD KEY `fk_pret_branch` (`branch_id`),
  ADD KEY `fk_pret_location` (`location_id`),
  ADD KEY `fk_pret_supplier` (`supplier_id`),
  ADD KEY `fk_pret_pi` (`purchase_invoice_id`);

--
-- Indexes for table `purchase_return_items`
--
ALTER TABLE `purchase_return_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_preti_ret` (`purchase_return_id`),
  ADD KEY `fk_preti_product` (`product_id`),
  ADD KEY `fk_preti_unit` (`unit_id`);

--
-- Indexes for table `quotations`
--
ALTER TABLE `quotations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_quot_company_no` (`company_id`,`quotation_no`),
  ADD KEY `idx_quot_customer` (`customer_id`),
  ADD KEY `fk_quot_branch` (`branch_id`);

--
-- Indexes for table `quotation_items`
--
ALTER TABLE `quotation_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_qi_q` (`quotation_id`),
  ADD KEY `fk_qi_product` (`product_id`),
  ADD KEY `fk_qi_unit` (`unit_id`),
  ADD KEY `idx_qi_variant` (`variant_id`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_roles_company_code` (`company_id`,`code`);

--
-- Indexes for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD PRIMARY KEY (`role_id`,`permission_id`),
  ADD KEY `idx_rp_permission` (`permission_id`);

--
-- Indexes for table `sales_invoices`
--
ALTER TABLE `sales_invoices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_si_company_no` (`company_id`,`invoice_no`),
  ADD KEY `idx_si_customer` (`customer_id`),
  ADD KEY `idx_si_status` (`status`),
  ADD KEY `idx_si_date` (`invoice_date`),
  ADD KEY `fk_si_branch` (`branch_id`),
  ADD KEY `fk_si_location` (`location_id`),
  ADD KEY `fk_si_so` (`sales_order_id`),
  ADD KEY `fk_si_dn` (`delivery_id`);

--
-- Indexes for table `sales_invoice_items`
--
ALTER TABLE `sales_invoice_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sii_si` (`sales_invoice_id`),
  ADD KEY `fk_sii_product` (`product_id`),
  ADD KEY `fk_sii_unit` (`unit_id`),
  ADD KEY `idx_sii_variant` (`variant_id`);

--
-- Indexes for table `sales_orders`
--
ALTER TABLE `sales_orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_so_company_no` (`company_id`,`so_no`),
  ADD KEY `idx_so_customer` (`customer_id`),
  ADD KEY `idx_so_status` (`status`),
  ADD KEY `fk_so_branch` (`branch_id`),
  ADD KEY `fk_so_location` (`location_id`),
  ADD KEY `fk_so_quot` (`quotation_id`);

--
-- Indexes for table `sales_order_items`
--
ALTER TABLE `sales_order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_soi_so` (`sales_order_id`),
  ADD KEY `fk_soi_product` (`product_id`),
  ADD KEY `fk_soi_unit` (`unit_id`),
  ADD KEY `idx_soi_variant` (`variant_id`);

--
-- Indexes for table `sales_returns`
--
ALTER TABLE `sales_returns`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sret_company_no` (`company_id`,`return_no`),
  ADD KEY `fk_sret_branch` (`branch_id`),
  ADD KEY `fk_sret_location` (`location_id`),
  ADD KEY `fk_sret_customer` (`customer_id`),
  ADD KEY `fk_sret_si` (`sales_invoice_id`);

--
-- Indexes for table `sales_return_items`
--
ALTER TABLE `sales_return_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sreti_ret` (`sales_return_id`),
  ADD KEY `fk_sreti_product` (`product_id`),
  ADD KEY `fk_sreti_unit` (`unit_id`);

--
-- Indexes for table `serial_numbers`
--
ALTER TABLE `serial_numbers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_serials_company_no` (`company_id`,`serial_no`),
  ADD KEY `idx_serials_product` (`product_id`),
  ADD KEY `fk_serials_location` (`location_id`);

--
-- Indexes for table `settings`
--
ALTER TABLE `settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_settings_company_key` (`company_id`,`setting_key`);

--
-- Indexes for table `sizes`
--
ALTER TABLE `sizes`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sizes_company_code` (`company_id`,`code`),
  ADD KEY `idx_sizes_order` (`company_id`,`sort_order`);

--
-- Indexes for table `specializations`
--
ALTER TABLE `specializations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_specializations_company_name` (`company_id`,`name`),
  ADD KEY `idx_specializations_active` (`is_active`);

--
-- Indexes for table `stock_adjustments`
--
ALTER TABLE `stock_adjustments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sa_company_no` (`company_id`,`adjustment_no`),
  ADD KEY `idx_sa_status` (`status`),
  ADD KEY `fk_sa_branch` (`branch_id`),
  ADD KEY `fk_sa_location` (`location_id`);

--
-- Indexes for table `stock_adjustment_items`
--
ALTER TABLE `stock_adjustment_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sai_sa` (`stock_adjustment_id`),
  ADD KEY `fk_sai_product` (`product_id`),
  ADD KEY `fk_sai_unit` (`unit_id`);

--
-- Indexes for table `stock_balances`
--
ALTER TABLE `stock_balances`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_stock_balance` (`location_id`,`product_id`,`variant_id`,`batch_id`),
  ADD KEY `idx_stock_company` (`company_id`),
  ADD KEY `idx_stock_branch` (`branch_id`),
  ADD KEY `idx_stock_product` (`product_id`),
  ADD KEY `idx_stock_available` (`available_quantity`),
  ADD KEY `fk_sb_batch` (`batch_id`),
  ADD KEY `idx_stock_variant` (`variant_id`);

--
-- Indexes for table `stock_counts`
--
ALTER TABLE `stock_counts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sc_company_no` (`company_id`,`count_no`),
  ADD KEY `idx_sc_status` (`status`),
  ADD KEY `fk_sc_branch` (`branch_id`),
  ADD KEY `fk_sc_location` (`location_id`),
  ADD KEY `fk_sc_adj` (`stock_adjustment_id`);

--
-- Indexes for table `stock_count_items`
--
ALTER TABLE `stock_count_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sci_sc` (`stock_count_id`),
  ADD KEY `fk_sci_product` (`product_id`),
  ADD KEY `fk_sci_unit` (`unit_id`);

--
-- Indexes for table `stock_reservations`
--
ALTER TABLE `stock_reservations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_res_ref` (`reference_type`,`reference_id`),
  ADD KEY `idx_res_status` (`status`),
  ADD KEY `fk_res_company` (`company_id`),
  ADD KEY `fk_res_location` (`location_id`),
  ADD KEY `fk_res_product` (`product_id`),
  ADD KEY `idx_res_variant` (`variant_id`);

--
-- Indexes for table `stock_transfers`
--
ALTER TABLE `stock_transfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_st_company_no` (`company_id`,`transfer_no`),
  ADD KEY `idx_st_status` (`status`),
  ADD KEY `fk_st_from_branch` (`from_branch_id`),
  ADD KEY `fk_st_from_loc` (`from_location_id`),
  ADD KEY `fk_st_to_branch` (`to_branch_id`),
  ADD KEY `fk_st_to_loc` (`to_location_id`);

--
-- Indexes for table `stock_transfer_items`
--
ALTER TABLE `stock_transfer_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sti_st` (`stock_transfer_id`),
  ADD KEY `fk_sti_product` (`product_id`),
  ADD KEY `fk_sti_unit` (`unit_id`);

--
-- Indexes for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_suppliers_company_code` (`company_id`,`code`),
  ADD KEY `idx_suppliers_name` (`name`),
  ADD KEY `fk_suppliers_term` (`payment_term_id`);

--
-- Indexes for table `taxes`
--
ALTER TABLE `taxes`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_taxes_company_code` (`company_id`,`code`);

--
-- Indexes for table `units`
--
ALTER TABLE `units`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_units_company_code` (`company_id`,`code`);

--
-- Indexes for table `unit_conversions`
--
ALTER TABLE `unit_conversions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_unit_conv` (`from_unit_id`,`to_unit_id`),
  ADD KEY `idx_unit_conv_company` (`company_id`),
  ADD KEY `fk_unit_conv_to` (`to_unit_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_users_username` (`username`),
  ADD UNIQUE KEY `uq_users_email` (`email`),
  ADD KEY `idx_users_company` (`company_id`),
  ADD KEY `idx_users_status` (`status`),
  ADD KEY `fk_users_branch` (`default_branch_id`),
  ADD KEY `fk_users_location` (`default_location_id`),
  ADD KEY `fk_users_employee` (`employee_id`);

--
-- Indexes for table `user_branches`
--
ALTER TABLE `user_branches`
  ADD PRIMARY KEY (`user_id`,`branch_id`),
  ADD KEY `idx_ub_branch` (`branch_id`);

--
-- Indexes for table `user_locations`
--
ALTER TABLE `user_locations`
  ADD PRIMARY KEY (`user_id`,`location_id`),
  ADD KEY `idx_ul_location` (`location_id`);

--
-- Indexes for table `user_permissions`
--
ALTER TABLE `user_permissions`
  ADD PRIMARY KEY (`user_id`,`permission_id`),
  ADD KEY `idx_up_permission` (`permission_id`);

--
-- Indexes for table `user_roles`
--
ALTER TABLE `user_roles`
  ADD PRIMARY KEY (`user_id`,`role_id`),
  ADD KEY `idx_ur_role` (`role_id`);

--
-- Indexes for table `visits`
--
ALTER TABLE `visits`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_visits_company_no` (`company_id`,`visit_no`),
  ADD KEY `idx_visits_patient` (`patient_id`),
  ADD KEY `idx_visits_doctor` (`doctor_id`),
  ADD KEY `idx_visits_date` (`company_id`,`visit_date`),
  ADD KEY `fk_visits_branch` (`branch_id`),
  ADD KEY `fk_visits_appointment` (`appointment_id`),
  ADD KEY `fk_visits_department` (`department_id`);

--
-- Indexes for table `visit_vitals`
--
ALTER TABLE `visit_vitals`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_vitals_visit` (`visit_id`),
  ADD KEY `fk_vitals_company` (`company_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `accounts`
--
ALTER TABLE `accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=29;

--
-- AUTO_INCREMENT for table `appointments`
--
ALTER TABLE `appointments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `batches`
--
ALTER TABLE `batches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `branches`
--
ALTER TABLE `branches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `brands`
--
ALTER TABLE `brands`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `cash_sessions`
--
ALTER TABLE `cash_sessions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `cash_session_counts`
--
ALTER TABLE `cash_session_counts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `categories`
--
ALTER TABLE `categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=35;

--
-- AUTO_INCREMENT for table `colors`
--
ALTER TABLE `colors`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `companies`
--
ALTER TABLE `companies`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `currencies`
--
ALTER TABLE `currencies`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=119;

--
-- AUTO_INCREMENT for table `deliveries`
--
ALTER TABLE `deliveries`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `delivery_items`
--
ALTER TABLE `delivery_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `departments`
--
ALTER TABLE `departments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `diagnoses`
--
ALTER TABLE `diagnoses`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `doctors`
--
ALTER TABLE `doctors`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `document_sequences`
--
ALTER TABLE `document_sequences`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=33;

--
-- AUTO_INCREMENT for table `employees`
--
ALTER TABLE `employees`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `expenses`
--
ALTER TABLE `expenses`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `goods_receipts`
--
ALTER TABLE `goods_receipts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `goods_receipt_items`
--
ALTER TABLE `goods_receipt_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `inventory_transactions`
--
ALTER TABLE `inventory_transactions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `journal_entries`
--
ALTER TABLE `journal_entries`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `journal_lines`
--
ALTER TABLE `journal_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `lab_orders`
--
ALTER TABLE `lab_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `lab_order_items`
--
ALTER TABLE `lab_order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `lab_tests`
--
ALTER TABLE `lab_tests`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=47;

--
-- AUTO_INCREMENT for table `lab_test_categories`
--
ALTER TABLE `lab_test_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=12;

--
-- AUTO_INCREMENT for table `locations`
--
ALTER TABLE `locations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `login_attempts`
--
ALTER TABLE `login_attempts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `money_accounts`
--
ALTER TABLE `money_accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `money_account_transfers`
--
ALTER TABLE `money_account_transfers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `money_account_txns`
--
ALTER TABLE `money_account_txns`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `notifications`
--
ALTER TABLE `notifications`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `password_resets`
--
ALTER TABLE `password_resets`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `patients`
--
ALTER TABLE `patients`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `patient_allergies`
--
ALTER TABLE `patient_allergies`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `patient_medical_history`
--
ALTER TABLE `patient_medical_history`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payment_methods`
--
ALTER TABLE `payment_methods`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `payment_terms`
--
ALTER TABLE `payment_terms`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=424;

--
-- AUTO_INCREMENT for table `pharmacy_dispensings`
--
ALTER TABLE `pharmacy_dispensings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `pharmacy_dispensing_items`
--
ALTER TABLE `pharmacy_dispensing_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `pi_probe`
--
ALTER TABLE `pi_probe`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `positions`
--
ALTER TABLE `positions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `prescriptions`
--
ALTER TABLE `prescriptions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `prescription_items`
--
ALTER TABLE `prescription_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `products`
--
ALTER TABLE `products`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_bundle_items`
--
ALTER TABLE `product_bundle_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_images`
--
ALTER TABLE `product_images`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_suppliers`
--
ALTER TABLE `product_suppliers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_units`
--
ALTER TABLE `product_units`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_variants`
--
ALTER TABLE `product_variants`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_invoices`
--
ALTER TABLE `purchase_invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_invoice_items`
--
ALTER TABLE `purchase_invoice_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_order_items`
--
ALTER TABLE `purchase_order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_requests`
--
ALTER TABLE `purchase_requests`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_request_items`
--
ALTER TABLE `purchase_request_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_return_items`
--
ALTER TABLE `purchase_return_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `quotations`
--
ALTER TABLE `quotations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `quotation_items`
--
ALTER TABLE `quotation_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `sales_invoices`
--
ALTER TABLE `sales_invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sales_invoice_items`
--
ALTER TABLE `sales_invoice_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sales_orders`
--
ALTER TABLE `sales_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sales_order_items`
--
ALTER TABLE `sales_order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sales_returns`
--
ALTER TABLE `sales_returns`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sales_return_items`
--
ALTER TABLE `sales_return_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `serial_numbers`
--
ALTER TABLE `serial_numbers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `settings`
--
ALTER TABLE `settings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=18;

--
-- AUTO_INCREMENT for table `sizes`
--
ALTER TABLE `sizes`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `specializations`
--
ALTER TABLE `specializations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=28;

--
-- AUTO_INCREMENT for table `stock_adjustments`
--
ALTER TABLE `stock_adjustments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_adjustment_items`
--
ALTER TABLE `stock_adjustment_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_balances`
--
ALTER TABLE `stock_balances`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_counts`
--
ALTER TABLE `stock_counts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_count_items`
--
ALTER TABLE `stock_count_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_reservations`
--
ALTER TABLE `stock_reservations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_transfers`
--
ALTER TABLE `stock_transfers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stock_transfer_items`
--
ALTER TABLE `stock_transfer_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `suppliers`
--
ALTER TABLE `suppliers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `taxes`
--
ALTER TABLE `taxes`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `units`
--
ALTER TABLE `units`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=36;

--
-- AUTO_INCREMENT for table `unit_conversions`
--
ALTER TABLE `unit_conversions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `visits`
--
ALTER TABLE `visits`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `visit_vitals`
--
ALTER TABLE `visit_vitals`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `accounts`
--
ALTER TABLE `accounts`
  ADD CONSTRAINT `fk_accounts_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_accounts_parent` FOREIGN KEY (`parent_id`) REFERENCES `accounts` (`id`);

--
-- Constraints for table `appointments`
--
ALTER TABLE `appointments`
  ADD CONSTRAINT `fk_appt_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_appt_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_appt_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  ADD CONSTRAINT `fk_appt_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`),
  ADD CONSTRAINT `fk_appt_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`);

--
-- Constraints for table `batches`
--
ALTER TABLE `batches`
  ADD CONSTRAINT `fk_batches_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_batches_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`);

--
-- Constraints for table `branches`
--
ALTER TABLE `branches`
  ADD CONSTRAINT `fk_branches_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `brands`
--
ALTER TABLE `brands`
  ADD CONSTRAINT `fk_brands_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `cash_session_counts`
--
ALTER TABLE `cash_session_counts`
  ADD CONSTRAINT `fk_csc_session` FOREIGN KEY (`cash_session_id`) REFERENCES `cash_sessions` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `categories`
--
ALTER TABLE `categories`
  ADD CONSTRAINT `fk_categories_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_categories_parent` FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`);

--
-- Constraints for table `colors`
--
ALTER TABLE `colors`
  ADD CONSTRAINT `fk_colors_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `companies`
--
ALTER TABLE `companies`
  ADD CONSTRAINT `fk_companies_currency` FOREIGN KEY (`currency_id`) REFERENCES `currencies` (`id`);

--
-- Constraints for table `customers`
--
ALTER TABLE `customers`
  ADD CONSTRAINT `fk_customers_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_customers_term` FOREIGN KEY (`payment_term_id`) REFERENCES `payment_terms` (`id`);

--
-- Constraints for table `deliveries`
--
ALTER TABLE `deliveries`
  ADD CONSTRAINT `fk_dn_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_dn_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_dn_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_dn_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_dn_so` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`);

--
-- Constraints for table `delivery_items`
--
ALTER TABLE `delivery_items`
  ADD CONSTRAINT `fk_di_dn` FOREIGN KEY (`delivery_id`) REFERENCES `deliveries` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_di_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_di_soi` FOREIGN KEY (`sales_order_item_id`) REFERENCES `sales_order_items` (`id`),
  ADD CONSTRAINT `fk_di_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `departments`
--
ALTER TABLE `departments`
  ADD CONSTRAINT `fk_departments_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `diagnoses`
--
ALTER TABLE `diagnoses`
  ADD CONSTRAINT `fk_diag_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_diag_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`),
  ADD CONSTRAINT `fk_diag_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  ADD CONSTRAINT `fk_diag_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `doctors`
--
ALTER TABLE `doctors`
  ADD CONSTRAINT `fk_doctors_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_doctors_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_doctors_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  ADD CONSTRAINT `fk_doctors_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  ADD CONSTRAINT `fk_doctors_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `document_sequences`
--
ALTER TABLE `document_sequences`
  ADD CONSTRAINT `fk_doc_seq_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `employees`
--
ALTER TABLE `employees`
  ADD CONSTRAINT `fk_employees_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_employees_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_employees_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  ADD CONSTRAINT `fk_employees_position` FOREIGN KEY (`position_id`) REFERENCES `positions` (`id`);

--
-- Constraints for table `expenses`
--
ALTER TABLE `expenses`
  ADD CONSTRAINT `fk_exp_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  ADD CONSTRAINT `fk_exp_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_exp_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_exp_je` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  ADD CONSTRAINT `fk_exp_pm` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods` (`id`);

--
-- Constraints for table `goods_receipts`
--
ALTER TABLE `goods_receipts`
  ADD CONSTRAINT `fk_grn_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_grn_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_grn_created` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_grn_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_grn_po` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`),
  ADD CONSTRAINT `fk_grn_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `goods_receipt_items`
--
ALTER TABLE `goods_receipt_items`
  ADD CONSTRAINT `fk_gri_grn` FOREIGN KEY (`goods_receipt_id`) REFERENCES `goods_receipts` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_gri_poi` FOREIGN KEY (`purchase_order_item_id`) REFERENCES `purchase_order_items` (`id`),
  ADD CONSTRAINT `fk_gri_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_gri_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `inventory_transactions`
--
ALTER TABLE `inventory_transactions`
  ADD CONSTRAINT `fk_it_batch` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`),
  ADD CONSTRAINT `fk_it_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_it_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_it_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_it_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_it_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_it_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`);

--
-- Constraints for table `journal_entries`
--
ALTER TABLE `journal_entries`
  ADD CONSTRAINT `fk_je_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_je_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `journal_lines`
--
ALTER TABLE `journal_lines`
  ADD CONSTRAINT `fk_jl_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  ADD CONSTRAINT `fk_jl_je` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `lab_orders`
--
ALTER TABLE `lab_orders`
  ADD CONSTRAINT `fk_laborder_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_laborder_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_laborder_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`),
  ADD CONSTRAINT `fk_laborder_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  ADD CONSTRAINT `fk_laborder_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`);

--
-- Constraints for table `lab_order_items`
--
ALTER TABLE `lab_order_items`
  ADD CONSTRAINT `fk_loi_order` FOREIGN KEY (`lab_order_id`) REFERENCES `lab_orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_loi_tech` FOREIGN KEY (`technician_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_loi_test` FOREIGN KEY (`lab_test_id`) REFERENCES `lab_tests` (`id`);

--
-- Constraints for table `lab_tests`
--
ALTER TABLE `lab_tests`
  ADD CONSTRAINT `fk_labtest_category` FOREIGN KEY (`category_id`) REFERENCES `lab_test_categories` (`id`),
  ADD CONSTRAINT `fk_labtest_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `lab_test_categories`
--
ALTER TABLE `lab_test_categories`
  ADD CONSTRAINT `fk_ltc_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `locations`
--
ALTER TABLE `locations`
  ADD CONSTRAINT `fk_locations_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_locations_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `notifications`
--
ALTER TABLE `notifications`
  ADD CONSTRAINT `fk_notif_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `patients`
--
ALTER TABLE `patients`
  ADD CONSTRAINT `fk_patients_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_patients_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`);

--
-- Constraints for table `patient_allergies`
--
ALTER TABLE `patient_allergies`
  ADD CONSTRAINT `fk_allergy_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_allergy_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `patient_medical_history`
--
ALTER TABLE `patient_medical_history`
  ADD CONSTRAINT `fk_history_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_history_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `fk_pay_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_pay_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_pay_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_pay_je` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  ADD CONSTRAINT `fk_pay_method` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods` (`id`),
  ADD CONSTRAINT `fk_pay_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  ADD CONSTRAINT `fk_pa_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_pa_pi` FOREIGN KEY (`purchase_invoice_id`) REFERENCES `purchase_invoices` (`id`),
  ADD CONSTRAINT `fk_pa_si` FOREIGN KEY (`sales_invoice_id`) REFERENCES `sales_invoices` (`id`);

--
-- Constraints for table `payment_methods`
--
ALTER TABLE `payment_methods`
  ADD CONSTRAINT `fk_pm_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `payment_terms`
--
ALTER TABLE `payment_terms`
  ADD CONSTRAINT `fk_pt_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `pharmacy_dispensings`
--
ALTER TABLE `pharmacy_dispensings`
  ADD CONSTRAINT `fk_disp_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_disp_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_disp_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_disp_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  ADD CONSTRAINT `fk_disp_prescription` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions` (`id`);

--
-- Constraints for table `pharmacy_dispensing_items`
--
ALTER TABLE `pharmacy_dispensing_items`
  ADD CONSTRAINT `fk_dispi_batch` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`),
  ADD CONSTRAINT `fk_dispi_disp` FOREIGN KEY (`dispensing_id`) REFERENCES `pharmacy_dispensings` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_dispi_item` FOREIGN KEY (`prescription_item_id`) REFERENCES `prescription_items` (`id`),
  ADD CONSTRAINT `fk_dispi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`);

--
-- Constraints for table `positions`
--
ALTER TABLE `positions`
  ADD CONSTRAINT `fk_positions_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_positions_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`);

--
-- Constraints for table `prescriptions`
--
ALTER TABLE `prescriptions`
  ADD CONSTRAINT `fk_rx_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_rx_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_rx_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`),
  ADD CONSTRAINT `fk_rx_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`),
  ADD CONSTRAINT `fk_rx_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`);

--
-- Constraints for table `prescription_items`
--
ALTER TABLE `prescription_items`
  ADD CONSTRAINT `fk_rxi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_rxi_rx` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_rxi_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `products`
--
ALTER TABLE `products`
  ADD CONSTRAINT `fk_products_brand` FOREIGN KEY (`brand_id`) REFERENCES `brands` (`id`),
  ADD CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`),
  ADD CONSTRAINT `fk_products_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_products_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_products_tax` FOREIGN KEY (`tax_id`) REFERENCES `taxes` (`id`),
  ADD CONSTRAINT `fk_products_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `product_bundle_items`
--
ALTER TABLE `product_bundle_items`
  ADD CONSTRAINT `fk_bundle_item` FOREIGN KEY (`item_product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_bundle_parent` FOREIGN KEY (`bundle_product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_images`
--
ALTER TABLE `product_images`
  ADD CONSTRAINT `fk_product_images_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_product_images_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_product_images_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`);

--
-- Constraints for table `product_suppliers`
--
ALTER TABLE `product_suppliers`
  ADD CONSTRAINT `fk_ps_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ps_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `product_units`
--
ALTER TABLE `product_units`
  ADD CONSTRAINT `fk_pu_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_pu_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `product_variants`
--
ALTER TABLE `product_variants`
  ADD CONSTRAINT `fk_variants_color` FOREIGN KEY (`color_id`) REFERENCES `colors` (`id`),
  ADD CONSTRAINT `fk_variants_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_variants_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_variants_size` FOREIGN KEY (`size_id`) REFERENCES `sizes` (`id`);

--
-- Constraints for table `purchase_invoices`
--
ALTER TABLE `purchase_invoices`
  ADD CONSTRAINT `fk_pi_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_pi_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_pi_created` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_pi_grn` FOREIGN KEY (`goods_receipt_id`) REFERENCES `goods_receipts` (`id`),
  ADD CONSTRAINT `fk_pi_po` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`),
  ADD CONSTRAINT `fk_pi_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `purchase_invoice_items`
--
ALTER TABLE `purchase_invoice_items`
  ADD CONSTRAINT `fk_pii_pi` FOREIGN KEY (`purchase_invoice_id`) REFERENCES `purchase_invoices` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_pii_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_pii_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  ADD CONSTRAINT `fk_po_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_po_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_po_created` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_po_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_po_pr` FOREIGN KEY (`purchase_request_id`) REFERENCES `purchase_requests` (`id`),
  ADD CONSTRAINT `fk_po_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `purchase_order_items`
--
ALTER TABLE `purchase_order_items`
  ADD CONSTRAINT `fk_poi_po` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_poi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_poi_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `purchase_requests`
--
ALTER TABLE `purchase_requests`
  ADD CONSTRAINT `fk_pr_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_pr_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_pr_user` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `purchase_request_items`
--
ALTER TABLE `purchase_request_items`
  ADD CONSTRAINT `fk_pri_pr` FOREIGN KEY (`purchase_request_id`) REFERENCES `purchase_requests` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_pri_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_pri_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  ADD CONSTRAINT `fk_pret_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_pret_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_pret_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_pret_pi` FOREIGN KEY (`purchase_invoice_id`) REFERENCES `purchase_invoices` (`id`),
  ADD CONSTRAINT `fk_pret_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`);

--
-- Constraints for table `purchase_return_items`
--
ALTER TABLE `purchase_return_items`
  ADD CONSTRAINT `fk_preti_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_preti_ret` FOREIGN KEY (`purchase_return_id`) REFERENCES `purchase_returns` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_preti_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `quotations`
--
ALTER TABLE `quotations`
  ADD CONSTRAINT `fk_quot_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_quot_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_quot_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`);

--
-- Constraints for table `quotation_items`
--
ALTER TABLE `quotation_items`
  ADD CONSTRAINT `fk_qi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_qi_q` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_qi_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `roles`
--
ALTER TABLE `roles`
  ADD CONSTRAINT `fk_roles_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD CONSTRAINT `fk_rp_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `sales_invoices`
--
ALTER TABLE `sales_invoices`
  ADD CONSTRAINT `fk_si_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_si_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_si_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_si_dn` FOREIGN KEY (`delivery_id`) REFERENCES `deliveries` (`id`),
  ADD CONSTRAINT `fk_si_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_si_so` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`);

--
-- Constraints for table `sales_invoice_items`
--
ALTER TABLE `sales_invoice_items`
  ADD CONSTRAINT `fk_sii_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sii_si` FOREIGN KEY (`sales_invoice_id`) REFERENCES `sales_invoices` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_sii_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `sales_orders`
--
ALTER TABLE `sales_orders`
  ADD CONSTRAINT `fk_so_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_so_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_so_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_so_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_so_quot` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`);

--
-- Constraints for table `sales_order_items`
--
ALTER TABLE `sales_order_items`
  ADD CONSTRAINT `fk_soi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_soi_so` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_soi_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `sales_returns`
--
ALTER TABLE `sales_returns`
  ADD CONSTRAINT `fk_sret_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_sret_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_sret_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_sret_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_sret_si` FOREIGN KEY (`sales_invoice_id`) REFERENCES `sales_invoices` (`id`);

--
-- Constraints for table `sales_return_items`
--
ALTER TABLE `sales_return_items`
  ADD CONSTRAINT `fk_sreti_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sreti_ret` FOREIGN KEY (`sales_return_id`) REFERENCES `sales_returns` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_sreti_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `serial_numbers`
--
ALTER TABLE `serial_numbers`
  ADD CONSTRAINT `fk_serials_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_serials_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_serials_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`);

--
-- Constraints for table `settings`
--
ALTER TABLE `settings`
  ADD CONSTRAINT `fk_settings_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `sizes`
--
ALTER TABLE `sizes`
  ADD CONSTRAINT `fk_sizes_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `specializations`
--
ALTER TABLE `specializations`
  ADD CONSTRAINT `fk_specializations_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `stock_adjustments`
--
ALTER TABLE `stock_adjustments`
  ADD CONSTRAINT `fk_sa_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_sa_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_sa_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`);

--
-- Constraints for table `stock_adjustment_items`
--
ALTER TABLE `stock_adjustment_items`
  ADD CONSTRAINT `fk_sai_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sai_sa` FOREIGN KEY (`stock_adjustment_id`) REFERENCES `stock_adjustments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_sai_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `stock_balances`
--
ALTER TABLE `stock_balances`
  ADD CONSTRAINT `fk_sb_batch` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`),
  ADD CONSTRAINT `fk_sb_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_sb_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_sb_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_sb_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sb_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`);

--
-- Constraints for table `stock_counts`
--
ALTER TABLE `stock_counts`
  ADD CONSTRAINT `fk_sc_adj` FOREIGN KEY (`stock_adjustment_id`) REFERENCES `stock_adjustments` (`id`),
  ADD CONSTRAINT `fk_sc_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_sc_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_sc_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`);

--
-- Constraints for table `stock_count_items`
--
ALTER TABLE `stock_count_items`
  ADD CONSTRAINT `fk_sci_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sci_sc` FOREIGN KEY (`stock_count_id`) REFERENCES `stock_counts` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_sci_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `stock_reservations`
--
ALTER TABLE `stock_reservations`
  ADD CONSTRAINT `fk_res_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_res_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_res_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_res_variant` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`);

--
-- Constraints for table `stock_transfers`
--
ALTER TABLE `stock_transfers`
  ADD CONSTRAINT `fk_st_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_st_from_branch` FOREIGN KEY (`from_branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_st_from_loc` FOREIGN KEY (`from_location_id`) REFERENCES `locations` (`id`),
  ADD CONSTRAINT `fk_st_to_branch` FOREIGN KEY (`to_branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_st_to_loc` FOREIGN KEY (`to_location_id`) REFERENCES `locations` (`id`);

--
-- Constraints for table `stock_transfer_items`
--
ALTER TABLE `stock_transfer_items`
  ADD CONSTRAINT `fk_sti_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  ADD CONSTRAINT `fk_sti_st` FOREIGN KEY (`stock_transfer_id`) REFERENCES `stock_transfers` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_sti_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD CONSTRAINT `fk_suppliers_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_suppliers_term` FOREIGN KEY (`payment_term_id`) REFERENCES `payment_terms` (`id`);

--
-- Constraints for table `taxes`
--
ALTER TABLE `taxes`
  ADD CONSTRAINT `fk_taxes_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `units`
--
ALTER TABLE `units`
  ADD CONSTRAINT `fk_units_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`);

--
-- Constraints for table `unit_conversions`
--
ALTER TABLE `unit_conversions`
  ADD CONSTRAINT `fk_unit_conv_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_unit_conv_from` FOREIGN KEY (`from_unit_id`) REFERENCES `units` (`id`),
  ADD CONSTRAINT `fk_unit_conv_to` FOREIGN KEY (`to_unit_id`) REFERENCES `units` (`id`);

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `fk_users_branch` FOREIGN KEY (`default_branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_users_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_users_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  ADD CONSTRAINT `fk_users_location` FOREIGN KEY (`default_location_id`) REFERENCES `locations` (`id`);

--
-- Constraints for table `user_branches`
--
ALTER TABLE `user_branches`
  ADD CONSTRAINT `fk_ub_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ub_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_locations`
--
ALTER TABLE `user_locations`
  ADD CONSTRAINT `fk_ul_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ul_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_roles`
--
ALTER TABLE `user_roles`
  ADD CONSTRAINT `fk_ur_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ur_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `visits`
--
ALTER TABLE `visits`
  ADD CONSTRAINT `fk_visits_appointment` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`),
  ADD CONSTRAINT `fk_visits_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `fk_visits_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_visits_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  ADD CONSTRAINT `fk_visits_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`),
  ADD CONSTRAINT `fk_visits_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`id`);

--
-- Constraints for table `visit_vitals`
--
ALTER TABLE `visit_vitals`
  ADD CONSTRAINT `fk_vitals_company` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  ADD CONSTRAINT `fk_vitals_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
