-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Sep 25, 2026 at 05:15 PM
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
-- Database: `look90`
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
(1, 1, NULL, '1000', 'Cash on Hand', 'asset', 'cash', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(2, 1, NULL, '1010', 'Bank', 'asset', 'bank', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(3, 1, NULL, '1100', 'Accounts Receivable', 'asset', 'ar', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(4, 1, NULL, '1200', 'Inventory Asset', 'asset', 'inventory', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(5, 1, NULL, '2000', 'Accounts Payable', 'liability', 'ap', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(6, 1, NULL, '3000', 'Owner Equity', 'equity', 'equity', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(7, 1, NULL, '4000', 'Sales Revenue', 'revenue', 'revenue', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(8, 1, NULL, '5000', 'Cost of Goods Sold', 'expense', 'cogs', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(9, 1, NULL, '6000', 'Operating Expenses', 'expense', 'opex', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(10, 1, NULL, '6100', 'Rent Expense', 'expense', 'opex', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(11, 1, NULL, '6200', 'Utilities Expense', 'expense', 'opex', 1, 1, '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(12, 1, NULL, '1030', 'Mobile Money', 'asset', 'mobile', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(13, 1, 12, '1031', 'EVC Plus', 'asset', 'mobile', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(14, 1, 12, '1032', 'Zaad', 'asset', 'mobile', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(15, 1, 12, '1033', 'Sahal', 'asset', 'mobile', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(16, 1, NULL, '1040', 'Card & Digital', 'asset', 'card', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(17, 1, 16, '1041', 'Card Receivables', 'asset', 'card', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(18, 1, 16, '1051', 'Digital Wallet', 'asset', 'wallet', 1, 1, '2026-09-14 18:21:08', '2026-09-14 18:21:08'),
(19, 1, 12, '1034', 'E-Dahab', 'asset', 'mobile', 0, 1, '2026-09-14 18:50:27', '2026-09-14 18:50:27'),
(20, 1, 12, '1035', 'E-Dahab', 'asset', 'mobile', 0, 1, '2026-09-14 18:52:09', '2026-09-14 18:52:09'),
(21, 1, 12, '1036', 'Merchant E-Dahab', 'asset', 'mobile', 0, 1, '2026-09-14 18:53:53', '2026-09-14 18:53:53');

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
  `status` varchar(30) NOT NULL DEFAULT 'scheduled',
  `checked_in_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `appointments`
--

INSERT INTO `appointments` (`id`, `company_id`, `branch_id`, `patient_id`, `doctor_id`, `department_id`, `appointment_no`, `appointment_date`, `appointment_time`, `reason`, `notes`, `status`, `checked_in_at`, `completed_at`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 1, 2, 'APPT-00001', '2026-09-25', NULL, NULL, NULL, 'in_consultation', NULL, NULL, 1, '2026-09-25 16:42:47', '2026-09-25 16:50:39');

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
(1, 1, 1, 1, 'CREATE', 'product', 1, NULL, '{\"sku\":\"TSH-001\",\"barcode\":null,\"name\":\"Men Classic Crew Neck T-Shirt\",\"description\":\"Men Classic Crew Neck T-Shirt — MEN-TSH\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":45,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"4.2000\",\"sale_price\":\"9.5000\",\"wholesale_price\":\"7.6000\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(2, 1, 1, 1, 'CREATE', 'product', 2, NULL, '{\"sku\":\"TSH-002\",\"barcode\":null,\"name\":\"Men Polo Shirt\",\"description\":\"Men Polo Shirt — MEN-TSH\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":45,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"6.8000\",\"sale_price\":\"14.9000\",\"wholesale_price\":\"11.9200\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(3, 1, 1, 1, 'CREATE', 'product', 3, NULL, '{\"sku\":\"SHT-001\",\"barcode\":null,\"name\":\"Men Oxford Long Sleeve Shirt\",\"description\":\"Men Oxford Long Sleeve Shirt — MEN-SHT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":46,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"8.5000\",\"sale_price\":\"19.9000\",\"wholesale_price\":\"15.9200\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(4, 1, 1, 1, 'CREATE', 'product', 4, NULL, '{\"sku\":\"SHT-002\",\"barcode\":null,\"name\":\"Men Check Casual Shirt\",\"description\":\"Men Check Casual Shirt — MEN-SHT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":46,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"7.2000\",\"sale_price\":\"16.5000\",\"wholesale_price\":\"13.2000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(5, 1, 1, 1, 'CREATE', 'product', 5, NULL, '{\"sku\":\"JNS-001\",\"barcode\":null,\"name\":\"Men Slim Fit Jeans\",\"description\":\"Men Slim Fit Jeans — MEN-JNS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":48,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"11.0000\",\"sale_price\":\"24.9000\",\"wholesale_price\":\"19.9200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(6, 1, 1, 1, 'CREATE', 'product', 6, NULL, '{\"sku\":\"TRS-001\",\"barcode\":null,\"name\":\"Men Chino Trousers\",\"description\":\"Men Chino Trousers — MEN-TRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":47,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"9.8000\",\"sale_price\":\"21.9000\",\"wholesale_price\":\"17.5200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(7, 1, 1, 1, 'CREATE', 'product', 7, NULL, '{\"sku\":\"TRS-002\",\"barcode\":null,\"name\":\"Men Formal Trousers\",\"description\":\"Men Formal Trousers — MEN-TRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":47,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"10.5000\",\"sale_price\":\"23.5000\",\"wholesale_price\":\"18.8000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(8, 1, 1, 1, 'CREATE', 'product', 8, NULL, '{\"sku\":\"JKT-001\",\"barcode\":null,\"name\":\"Men Denim Jacket\",\"description\":\"Men Denim Jacket — MEN-JKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":49,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"16.0000\",\"sale_price\":\"34.9000\",\"wholesale_price\":\"27.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(9, 1, 1, 1, 'CREATE', 'product', 9, NULL, '{\"sku\":\"JKT-002\",\"barcode\":null,\"name\":\"Men Bomber Jacket\",\"description\":\"Men Bomber Jacket — MEN-JKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":49,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"18.5000\",\"sale_price\":\"39.9000\",\"wholesale_price\":\"31.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(10, 1, 1, 1, 'CREATE', 'product', 10, NULL, '{\"sku\":\"JKT-003\",\"barcode\":null,\"name\":\"Men Fleece Hoodie\",\"description\":\"Men Fleece Hoodie — MEN-JKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":49,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"12.0000\",\"sale_price\":\"27.5000\",\"wholesale_price\":\"22.0000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(11, 1, 1, 1, 'CREATE', 'product', 11, NULL, '{\"sku\":\"SUT-001\",\"barcode\":null,\"name\":\"Men Two-Piece Suit\",\"description\":\"Men Two-Piece Suit — MEN-SUT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":50,\"brand_id\":3,\"unit_id\":37,\"tax_id\":1,\"cost_price\":\"45.0000\",\"sale_price\":\"99.0000\",\"wholesale_price\":\"79.2000\",\"min_qty\":\"2.0000\",\"max_qty\":\"12.0000\",\"reorder_qty\":\"2.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(12, 1, 1, 1, 'CREATE', 'product', 12, NULL, '{\"sku\":\"KFT-001\",\"barcode\":null,\"name\":\"Men Kaftan\",\"description\":\"Men Kaftan — MEN-KFT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":51,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"13.5000\",\"sale_price\":\"29.9000\",\"wholesale_price\":\"23.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(13, 1, 1, 1, 'CREATE', 'product', 13, NULL, '{\"sku\":\"SHR-001\",\"barcode\":null,\"name\":\"Men Cargo Shorts\",\"description\":\"Men Cargo Shorts — MEN-SHR\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":52,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"7.5000\",\"sale_price\":\"16.9000\",\"wholesale_price\":\"13.5200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(14, 1, 1, 1, 'CREATE', 'product', 14, NULL, '{\"sku\":\"MCW-001\",\"barcode\":null,\"name\":\"Men Macawiis (Traditional)\",\"description\":\"Men Macawiis (Traditional) — TRD-MCW\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":82,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"5.5000\",\"sale_price\":\"12.5000\",\"wholesale_price\":\"10.0000\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(15, 1, 1, 1, 'CREATE', 'product', 15, NULL, '{\"sku\":\"SPORT-001\",\"barcode\":null,\"name\":\"Men Sport Tracksuit\",\"description\":\"Men Sport Tracksuit — SPORT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":42,\"brand_id\":3,\"unit_id\":37,\"tax_id\":1,\"cost_price\":\"22.0000\",\"sale_price\":\"47.5000\",\"wholesale_price\":\"38.0000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(16, 1, 1, 1, 'CREATE', 'product', 16, NULL, '{\"sku\":\"MEN-001\",\"barcode\":null,\"name\":\"Men Underwear 2-Pack\",\"description\":\"Men Underwear 2-Pack — UND-MEN\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":79,\"brand_id\":2,\"unit_id\":33,\"tax_id\":1,\"cost_price\":\"3.8000\",\"sale_price\":\"8.9000\",\"wholesale_price\":\"7.1200\",\"min_qty\":\"8.0000\",\"max_qty\":\"48.0000\",\"reorder_qty\":\"8.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:30'),
(17, 1, 1, 1, 'CREATE', 'product', 17, NULL, '{\"sku\":\"DRS-001\",\"barcode\":null,\"name\":\"Women Floral Summer Dress\",\"description\":\"Women Floral Summer Dress — WMN-DRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":53,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"14.0000\",\"sale_price\":\"31.9000\",\"wholesale_price\":\"25.5200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(18, 1, 1, 1, 'CREATE', 'product', 18, NULL, '{\"sku\":\"DRS-002\",\"barcode\":null,\"name\":\"Women Maxi Dress\",\"description\":\"Women Maxi Dress — WMN-DRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":53,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"17.5000\",\"sale_price\":\"38.5000\",\"wholesale_price\":\"30.8000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(19, 1, 1, 1, 'CREATE', 'product', 19, NULL, '{\"sku\":\"ABY-001\",\"barcode\":null,\"name\":\"Women Abaya\",\"description\":\"Women Abaya — WMN-ABY\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":54,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"19.0000\",\"sale_price\":\"42.0000\",\"wholesale_price\":\"33.6000\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(20, 1, 1, 1, 'CREATE', 'product', 20, NULL, '{\"sku\":\"HJB-001\",\"barcode\":null,\"name\":\"Women Hijab\",\"description\":\"Women Hijab — WMN-HJB\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":55,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"3.2000\",\"sale_price\":\"7.5000\",\"wholesale_price\":\"6.0000\",\"min_qty\":\"10.0000\",\"max_qty\":\"60.0000\",\"reorder_qty\":\"10.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(21, 1, 1, 1, 'CREATE', 'product', 21, NULL, '{\"sku\":\"BLS-001\",\"barcode\":null,\"name\":\"Women Chiffon Blouse\",\"description\":\"Women Chiffon Blouse — WMN-BLS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":56,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"8.8000\",\"sale_price\":\"19.5000\",\"wholesale_price\":\"15.6000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(22, 1, 1, 1, 'CREATE', 'product', 22, NULL, '{\"sku\":\"SKT-001\",\"barcode\":null,\"name\":\"Women Pleated Skirt\",\"description\":\"Women Pleated Skirt — WMN-SKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":57,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"9.5000\",\"sale_price\":\"21.0000\",\"wholesale_price\":\"16.8000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(23, 1, 1, 1, 'CREATE', 'product', 23, NULL, '{\"sku\":\"TRS-003\",\"barcode\":null,\"name\":\"Women High-Waist Jeans\",\"description\":\"Women High-Waist Jeans — WMN-TRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":58,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"12.5000\",\"sale_price\":\"27.9000\",\"wholesale_price\":\"22.3200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(24, 1, 1, 1, 'CREATE', 'product', 24, NULL, '{\"sku\":\"TRS-004\",\"barcode\":null,\"name\":\"Women Linen Trousers\",\"description\":\"Women Linen Trousers — WMN-TRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":58,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"10.8000\",\"sale_price\":\"23.9000\",\"wholesale_price\":\"19.1200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(25, 1, 1, 1, 'CREATE', 'product', 25, NULL, '{\"sku\":\"KFT-002\",\"barcode\":null,\"name\":\"Women Kaftan Dress\",\"description\":\"Women Kaftan Dress — WMN-KFT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":59,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"16.5000\",\"sale_price\":\"36.9000\",\"wholesale_price\":\"29.5200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(26, 1, 1, 1, 'CREATE', 'product', 26, NULL, '{\"sku\":\"JKT-004\",\"barcode\":null,\"name\":\"Women Denim Jacket\",\"description\":\"Women Denim Jacket — WMN-JKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":60,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"15.0000\",\"sale_price\":\"33.5000\",\"wholesale_price\":\"26.8000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(27, 1, 1, 1, 'CREATE', 'product', 27, NULL, '{\"sku\":\"JKT-005\",\"barcode\":null,\"name\":\"Women Knit Cardigan\",\"description\":\"Women Knit Cardigan — WMN-JKT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":60,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"11.5000\",\"sale_price\":\"25.9000\",\"wholesale_price\":\"20.7200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(28, 1, 1, 1, 'CREATE', 'product', 28, NULL, '{\"sku\":\"SPORT-002\",\"barcode\":null,\"name\":\"Women Sports Leggings\",\"description\":\"Women Sports Leggings — SPORT\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":42,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"6.5000\",\"sale_price\":\"14.9000\",\"wholesale_price\":\"11.9200\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(29, 1, 1, 1, 'CREATE', 'product', 29, NULL, '{\"sku\":\"DRS-003\",\"barcode\":null,\"name\":\"Women Evening Gown\",\"description\":\"Women Evening Gown — WMN-DRS\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":53,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"34.0000\",\"sale_price\":\"75.0000\",\"wholesale_price\":\"60.0000\",\"min_qty\":\"2.0000\",\"max_qty\":\"12.0000\",\"reorder_qty\":\"2.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(30, 1, 1, 1, 'CREATE', 'product', 30, NULL, '{\"sku\":\"GNT-001\",\"barcode\":null,\"name\":\"Women Guntiino (Traditional)\",\"description\":\"Women Guntiino (Traditional) — TRD-GNT\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":83,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"12.0000\",\"sale_price\":\"26.5000\",\"wholesale_price\":\"21.2000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(31, 1, 1, 1, 'CREATE', 'product', 31, NULL, '{\"sku\":\"SHW-001\",\"barcode\":null,\"name\":\"Women Shawl\",\"description\":\"Women Shawl — TRD-SHW\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":84,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"7.0000\",\"sale_price\":\"15.9000\",\"wholesale_price\":\"12.7200\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(32, 1, 1, 1, 'CREATE', 'product', 32, NULL, '{\"sku\":\"SCF-001\",\"barcode\":null,\"name\":\"Women Scarf\",\"description\":\"Women Scarf — ACC-SCF\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":76,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"4.5000\",\"sale_price\":\"10.5000\",\"wholesale_price\":\"8.4000\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(33, 1, 1, 1, 'CREATE', 'product', 33, NULL, '{\"sku\":\"BOY-001\",\"barcode\":null,\"name\":\"Kids Boys T-Shirt 2-Pack\",\"description\":\"Kids Boys T-Shirt 2-Pack — KID-BOY\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"boys\",\"season\":null,\"material\":null,\"category_id\":61,\"brand_id\":2,\"unit_id\":33,\"tax_id\":1,\"cost_price\":\"5.2000\",\"sale_price\":\"12.5000\",\"wholesale_price\":\"10.0000\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(34, 1, 1, 1, 'CREATE', 'product', 34, NULL, '{\"sku\":\"GRL-001\",\"barcode\":null,\"name\":\"Kids Girls Summer Dress\",\"description\":\"Kids Girls Summer Dress — KID-GRL\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"girls\",\"season\":null,\"material\":null,\"category_id\":62,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"7.5000\",\"sale_price\":\"17.5000\",\"wholesale_price\":\"14.0000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(35, 1, 1, 1, 'CREATE', 'product', 35, NULL, '{\"sku\":\"BBY-001\",\"barcode\":null,\"name\":\"Kids Baby Romper\",\"description\":\"Kids Baby Romper — KID-BBY\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"baby\",\"season\":null,\"material\":null,\"category_id\":63,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"4.8000\",\"sale_price\":\"11.5000\",\"wholesale_price\":\"9.2000\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(36, 1, 1, 1, 'CREATE', 'product', 36, NULL, '{\"sku\":\"SCH-001\",\"barcode\":null,\"name\":\"Kids School Uniform Shirt\",\"description\":\"Kids School Uniform Shirt — KID-SCH\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"kids\",\"season\":null,\"material\":null,\"category_id\":64,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"4.0000\",\"sale_price\":\"9.0000\",\"wholesale_price\":\"7.2000\",\"min_qty\":\"10.0000\",\"max_qty\":\"60.0000\",\"reorder_qty\":\"10.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(37, 1, 1, 1, 'CREATE', 'product', 37, NULL, '{\"sku\":\"SCH-002\",\"barcode\":null,\"name\":\"Kids School Trousers\",\"description\":\"Kids School Trousers — KID-SCH\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"kids\",\"season\":null,\"material\":null,\"category_id\":64,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"4.8000\",\"sale_price\":\"10.9000\",\"wholesale_price\":\"8.7200\",\"min_qty\":\"10.0000\",\"max_qty\":\"60.0000\",\"reorder_qty\":\"10.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(38, 1, 1, 1, 'CREATE', 'product', 38, NULL, '{\"sku\":\"BOY-002\",\"barcode\":null,\"name\":\"Kids Fleece Hoodie\",\"description\":\"Kids Fleece Hoodie — KID-BOY\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"kids\",\"season\":null,\"material\":null,\"category_id\":61,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"6.2000\",\"sale_price\":\"14.5000\",\"wholesale_price\":\"11.6000\",\"min_qty\":\"5.0000\",\"max_qty\":\"30.0000\",\"reorder_qty\":\"5.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(39, 1, 1, 1, 'CREATE', 'product', 39, NULL, '{\"sku\":\"KID-001\",\"barcode\":null,\"name\":\"Kids Sandals\",\"description\":\"Kids Sandals — SHO-KID\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"kids\",\"season\":null,\"material\":null,\"category_id\":67,\"brand_id\":2,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"5.5000\",\"sale_price\":\"12.9000\",\"wholesale_price\":\"10.3200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(40, 1, 1, 1, 'CREATE', 'product', 40, NULL, '{\"sku\":\"MEN-002\",\"barcode\":null,\"name\":\"Men Leather Formal Shoes\",\"description\":\"Men Leather Formal Shoes — SHO-MEN\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":65,\"brand_id\":3,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"21.0000\",\"sale_price\":\"46.9000\",\"wholesale_price\":\"37.5200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:31'),
(41, 1, 1, 1, 'CREATE', 'product', 41, NULL, '{\"sku\":\"SNK-001\",\"barcode\":null,\"name\":\"Men Casual Sneakers\",\"description\":\"Men Casual Sneakers — SHO-SNK\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":69,\"brand_id\":3,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"16.5000\",\"sale_price\":\"36.9000\",\"wholesale_price\":\"29.5200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(42, 1, 1, 1, 'CREATE', 'product', 42, NULL, '{\"sku\":\"SND-001\",\"barcode\":null,\"name\":\"Men Leather Sandals\",\"description\":\"Men Leather Sandals — SHO-SND\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"men\",\"season\":null,\"material\":null,\"category_id\":68,\"brand_id\":2,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"8.5000\",\"sale_price\":\"19.5000\",\"wholesale_price\":\"15.6000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(43, 1, 1, 1, 'CREATE', 'product', 43, NULL, '{\"sku\":\"WMN-001\",\"barcode\":null,\"name\":\"Women High Heels\",\"description\":\"Women High Heels — SHO-WMN\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":66,\"brand_id\":3,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"15.0000\",\"sale_price\":\"34.5000\",\"wholesale_price\":\"27.6000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(44, 1, 1, 1, 'CREATE', 'product', 44, NULL, '{\"sku\":\"SNK-002\",\"barcode\":null,\"name\":\"Women Canvas Sneakers\",\"description\":\"Women Canvas Sneakers — SHO-SNK\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":69,\"brand_id\":3,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"13.5000\",\"sale_price\":\"30.9000\",\"wholesale_price\":\"24.7200\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(45, 1, 1, 1, 'CREATE', 'product', 45, NULL, '{\"sku\":\"WMN-002\",\"barcode\":null,\"name\":\"Women Ballerina Flats\",\"description\":\"Women Ballerina Flats — SHO-WMN\",\"product_type\":\"stock\",\"variant_mode\":\"size_color\",\"gender\":\"women\",\"season\":null,\"material\":null,\"category_id\":66,\"brand_id\":3,\"unit_id\":36,\"tax_id\":1,\"cost_price\":\"11.0000\",\"sale_price\":\"25.5000\",\"wholesale_price\":\"20.4000\",\"min_qty\":\"4.0000\",\"max_qty\":\"24.0000\",\"reorder_qty\":\"4.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(46, 1, 1, 1, 'CREATE', 'product', 46, NULL, '{\"sku\":\"BLT-001\",\"barcode\":null,\"name\":\"Leather Belt\",\"description\":\"Leather Belt — ACC-BLT\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":73,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"5.0000\",\"sale_price\":\"12.0000\",\"wholesale_price\":\"9.6000\",\"min_qty\":\"6.0000\",\"max_qty\":\"36.0000\",\"reorder_qty\":\"6.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(47, 1, 1, 1, 'CREATE', 'product', 47, NULL, '{\"sku\":\"WCH-001\",\"barcode\":null,\"name\":\"Classic Wrist Watch\",\"description\":\"Classic Wrist Watch — ACC-WCH\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":74,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"18.0000\",\"sale_price\":\"39.9000\",\"wholesale_price\":\"31.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(48, 1, 1, 1, 'CREATE', 'product', 48, NULL, '{\"sku\":\"CAP-001\",\"barcode\":null,\"name\":\"Baseball Cap\",\"description\":\"Baseball Cap — ACC-CAP\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":77,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"3.8000\",\"sale_price\":\"9.0000\",\"wholesale_price\":\"7.2000\",\"min_qty\":\"8.0000\",\"max_qty\":\"48.0000\",\"reorder_qty\":\"8.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(49, 1, 1, 1, 'CREATE', 'product', 49, NULL, '{\"sku\":\"BKP-001\",\"barcode\":null,\"name\":\"Travel Backpack\",\"description\":\"Travel Backpack — BAG-BKP\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":71,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"14.5000\",\"sale_price\":\"32.5000\",\"wholesale_price\":\"26.0000\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(50, 1, 1, 1, 'CREATE', 'product', 50, NULL, '{\"sku\":\"TRV-001\",\"barcode\":null,\"name\":\"Trolley Travel Bag\",\"description\":\"Trolley Travel Bag — BAG-TRV\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":72,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"28.0000\",\"sale_price\":\"62.0000\",\"wholesale_price\":\"49.6000\",\"min_qty\":\"2.0000\",\"max_qty\":\"12.0000\",\"reorder_qty\":\"2.0000\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":1}', NULL, '', '2026-09-23 13:36:32'),
(65, 1, 1, 1, 'DELETE', 'product_images', 265, '{\"id\":265,\"company_id\":1,\"product_id\":48,\"variant_id\":null,\"file_path\":\"products\\/p48-front-5b197ac6.png\",\"alt_text\":\"Baseball Cap — Front view\",\"sort_order\":0,\"is_primary\":1,\"created_by\":1,\"created_at\":\"2026-09-23 14:21:40\",\"updated_at\":\"2026-09-23 14:21:40\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:33:28'),
(66, 1, 1, 1, 'DELETE', 'product_images', 266, '{\"id\":266,\"company_id\":1,\"product_id\":48,\"variant_id\":null,\"file_path\":\"products\\/p48-colors-c15680d6.png\",\"alt_text\":\"Baseball Cap — Available colours\",\"sort_order\":1,\"is_primary\":1,\"created_by\":1,\"created_at\":\"2026-09-23 14:21:40\",\"updated_at\":\"2026-09-23 15:33:28\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:33:34'),
(67, 1, 1, 1, 'DELETE', 'product_images', 267, '{\"id\":267,\"company_id\":1,\"product_id\":48,\"variant_id\":null,\"file_path\":\"products\\/p48-fabric-0b62e149.png\",\"alt_text\":\"Baseball Cap — Fabric detail\",\"sort_order\":2,\"is_primary\":1,\"created_by\":1,\"created_at\":\"2026-09-23 14:21:40\",\"updated_at\":\"2026-09-23 15:33:34\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:33:38'),
(68, 1, 1, 1, 'DELETE', 'product', 48, '{\"id\":48,\"company_id\":1,\"sku\":\"CAP-001\",\"barcode\":\"CAP001\",\"name\":\"Baseball Cap\",\"description\":\"Baseball Cap — ACC-CAP\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":77,\"brand_id\":2,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"3.8000\",\"sale_price\":\"9.0000\",\"wholesale_price\":\"7.2000\",\"min_qty\":\"8.0000\",\"max_qty\":\"48.0000\",\"reorder_qty\":\"8.0000\",\"track_batch\":0,\"track_serial\":0,\"image_path\":\"products\\/p48-alt-58ed2841.png\",\"status\":\"active\",\"created_by\":1,\"created_at\":\"2026-09-23 13:36:32\",\"updated_at\":\"2026-09-23 15:33:38\",\"archived_at\":null}', '{\"status\":\"archived\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:34:21'),
(69, 1, 1, 1, 'DELETE', 'product', 47, '{\"id\":47,\"company_id\":1,\"sku\":\"WCH-001\",\"barcode\":\"WCH001\",\"name\":\"Classic Wrist Watch\",\"description\":\"Classic Wrist Watch — ACC-WCH\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":74,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"18.0000\",\"sale_price\":\"39.9000\",\"wholesale_price\":\"31.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"image_path\":\"products\\/p47-front-77f15b06.png\",\"status\":\"active\",\"created_by\":1,\"created_at\":\"2026-09-23 13:36:32\",\"updated_at\":\"2026-09-23 15:26:55\",\"archived_at\":null}', '{\"status\":\"archived\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:34:31'),
(78, 1, 1, 1, 'DELETE', 'product_images', 164, '{\"id\":164,\"company_id\":1,\"product_id\":35,\"variant_id\":null,\"file_path\":\"products\\/p35-alt-24937a72.png\",\"alt_text\":\"Kids Baby Romper — Second colourway\",\"sort_order\":3,\"is_primary\":0,\"created_by\":1,\"created_at\":\"2026-09-23 13:49:44\",\"updated_at\":\"2026-09-23 13:49:44\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:41:03'),
(79, 1, 1, 1, 'DELETE', 'product_images', 163, '{\"id\":163,\"company_id\":1,\"product_id\":35,\"variant_id\":null,\"file_path\":\"products\\/p35-fabric-0ac1772d.png\",\"alt_text\":\"Kids Baby Romper — Fabric detail\",\"sort_order\":2,\"is_primary\":0,\"created_by\":1,\"created_at\":\"2026-09-23 13:49:44\",\"updated_at\":\"2026-09-23 13:49:44\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:41:21'),
(80, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"added\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:41:42'),
(81, 1, 1, 1, 'DELETE', 'product_images', 162, '{\"id\":162,\"company_id\":1,\"product_id\":35,\"variant_id\":null,\"file_path\":\"products\\/p35-colors-b80e6124.png\",\"alt_text\":\"Kids Baby Romper — Available colours\",\"sort_order\":1,\"is_primary\":0,\"created_by\":1,\"created_at\":\"2026-09-23 13:49:44\",\"updated_at\":\"2026-09-23 13:49:44\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:42:40'),
(82, 1, 1, 1, 'DELETE', 'product_images', 161, '{\"id\":161,\"company_id\":1,\"product_id\":35,\"variant_id\":null,\"file_path\":\"products\\/p35-front-bea82f55.png\",\"alt_text\":\"Kids Baby Romper — Front view\",\"sort_order\":0,\"is_primary\":1,\"created_by\":1,\"created_at\":\"2026-09-23 13:49:44\",\"updated_at\":\"2026-09-23 13:49:44\"}', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 15:42:45'),
(83, 1, 1, 9, 'LOGIN', 'user', 9, NULL, NULL, '::1', '', '2026-09-23 15:43:44'),
(84, 1, 1, 9, 'RESTORE', 'product', 47, '{\"id\":47,\"company_id\":1,\"sku\":\"WCH-001\",\"barcode\":\"WCH001\",\"name\":\"Classic Wrist Watch\",\"description\":\"Classic Wrist Watch — ACC-WCH\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":74,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"18.0000\",\"sale_price\":\"39.9000\",\"wholesale_price\":\"31.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"image_path\":\"products\\/p47-front-77f15b06.png\",\"status\":\"archived\",\"created_by\":1,\"created_at\":\"2026-09-23 13:36:32\",\"updated_at\":\"2026-09-23 15:34:31\",\"archived_at\":\"2026-09-23 15:34:31\"}', '{\"status\":\"active\",\"archived_at\":null}', '::1', '', '2026-09-23 15:43:44'),
(85, 1, 1, 9, 'UPDATE', 'product_images', 1, NULL, '{\"added\":1}', '::1', '', '2026-09-23 15:43:45'),
(86, 1, 1, 9, 'DELETE', 'product_images', 270, '{\"id\":270,\"company_id\":1,\"product_id\":1,\"variant_id\":null,\"file_path\":\"products\\/p1-992e7a4dbcbf.png\",\"alt_text\":\"Men Classic Crew Neck T-Shirt\",\"sort_order\":4,\"is_primary\":0,\"created_by\":9,\"created_at\":\"2026-09-23 15:43:45\",\"updated_at\":\"2026-09-23 15:43:45\"}', NULL, '::1', '', '2026-09-23 15:43:45'),
(87, 1, 1, 9, 'LOGOUT', 'user', 9, NULL, NULL, '::1', '', '2026-09-23 15:43:45'),
(88, 1, 1, 10, 'LOGIN', 'user', 10, NULL, NULL, '::1', '', '2026-09-23 15:43:57'),
(89, 1, 1, 10, 'RESTORE', 'product', 47, '{\"id\":47,\"company_id\":1,\"sku\":\"WCH-001\",\"barcode\":\"WCH001\",\"name\":\"Classic Wrist Watch\",\"description\":\"Classic Wrist Watch — ACC-WCH\",\"product_type\":\"stock\",\"variant_mode\":\"color\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":74,\"brand_id\":3,\"unit_id\":1,\"tax_id\":1,\"cost_price\":\"18.0000\",\"sale_price\":\"39.9000\",\"wholesale_price\":\"31.9200\",\"min_qty\":\"3.0000\",\"max_qty\":\"18.0000\",\"reorder_qty\":\"3.0000\",\"track_batch\":0,\"track_serial\":0,\"image_path\":\"products\\/p47-front-77f15b06.png\",\"status\":\"archived\",\"created_by\":1,\"created_at\":\"2026-09-23 13:36:32\",\"updated_at\":\"2026-09-23 15:43:45\",\"archived_at\":\"2026-09-23 15:43:45\"}', '{\"status\":\"active\",\"archived_at\":null}', '::1', '', '2026-09-23 15:43:58'),
(90, 1, 1, 10, 'UPDATE', 'product_images', 1, NULL, '{\"added\":1}', '::1', '', '2026-09-23 15:43:58'),
(91, 1, 1, 10, 'DELETE', 'product_images', 271, '{\"id\":271,\"company_id\":1,\"product_id\":1,\"variant_id\":null,\"file_path\":\"products\\/p1-d24d2616fa73.png\",\"alt_text\":\"Men Classic Crew Neck T-Shirt\",\"sort_order\":4,\"is_primary\":0,\"created_by\":10,\"created_at\":\"2026-09-23 15:43:58\",\"updated_at\":\"2026-09-23 15:43:58\"}', NULL, '::1', '', '2026-09-23 15:43:58'),
(92, 1, 1, 10, 'LOGOUT', 'user', 10, NULL, NULL, '::1', '', '2026-09-23 15:43:58'),
(97, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"added\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:06:59'),
(98, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"reordered\":2,\"main\":272}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:07:15'),
(99, 1, 1, 1, 'CREATE', 'purchase_order', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:15:38'),
(100, 1, 1, 1, 'APPROVE', 'purchase_order', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(101, 1, 1, 1, 'CREATE', 'goods_receipt', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(102, 1, 1, 1, 'POST', 'goods_receipt', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(103, 1, 1, 1, 'CREATE', 'purchase_invoice', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(104, 1, 1, 1, 'POST', 'journal_entry', 2, NULL, '{\"entry_no\":\"JE-00359\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(105, 1, 1, 1, 'POST', 'purchase_invoice', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(106, 1, 1, 1, 'APPROVE_COMPLETE', 'purchase_order', 1, NULL, '{\"stock\":true,\"ap\":true}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-23 16:16:09'),
(107, 1, 1, 11, 'LOGIN', 'user', 11, NULL, NULL, '::1', '', '2026-09-23 16:32:15'),
(108, 1, 1, 11, 'CREATE', 'product', 59, NULL, '{\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-A\",\"expiry_date\":\"2026-10-23\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":11}', '::1', '', '2026-09-23 16:32:15'),
(109, 1, 1, 11, 'UPDATE', 'product', 59, '{\"id\":59,\"company_id\":1,\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2026-10-23\",\"batch_no\":\"LOT-PROBE-A\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":11,\"created_at\":\"2026-09-23 16:32:15\",\"updated_at\":\"2026-09-23 16:32:15\",\"archived_at\":null}', '{\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-B\",\"expiry_date\":\"2026-09-09\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:15'),
(110, 1, 1, 11, 'UPDATE', 'product', 59, '{\"id\":59,\"company_id\":1,\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2026-09-09\",\"batch_no\":\"LOT-PROBE-B\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":11,\"created_at\":\"2026-09-23 16:32:15\",\"updated_at\":\"2026-09-23 16:32:15\",\"archived_at\":null}', '{\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":null,\"expiry_date\":null,\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:15'),
(111, 1, 1, 11, 'UPDATE', 'product', 59, '{\"id\":59,\"company_id\":1,\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":null,\"batch_no\":null,\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":11,\"created_at\":\"2026-09-23 16:32:15\",\"updated_at\":\"2026-09-23 16:32:15\",\"archived_at\":null}', '{\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-C\",\"expiry_date\":\"2028-09-23\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:15'),
(112, 1, 1, 11, 'DELETE', 'product', 59, '{\"id\":59,\"company_id\":1,\"sku\":\"SKU-00001\",\"barcode\":\"SKU00001\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2028-09-23\",\"batch_no\":\"LOT-PROBE-C\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":11,\"created_at\":\"2026-09-23 16:32:15\",\"updated_at\":\"2026-09-23 16:32:15\",\"archived_at\":null}', '{\"status\":\"archived\"}', '::1', '', '2026-09-23 16:32:16'),
(113, 1, 1, 11, 'LOGOUT', 'user', 11, NULL, NULL, '::1', '', '2026-09-23 16:32:16'),
(114, 1, 1, 12, 'LOGIN', 'user', 12, NULL, NULL, '::1', '', '2026-09-23 16:32:32'),
(115, 1, 1, 12, 'CREATE', 'product', 60, NULL, '{\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-A\",\"expiry_date\":\"2026-10-23\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\",\"company_id\":1,\"created_by\":12}', '::1', '', '2026-09-23 16:32:32');
INSERT INTO `audit_logs` (`id`, `company_id`, `branch_id`, `user_id`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `ip_address`, `user_agent`, `created_at`) VALUES
(116, 1, 1, 12, 'UPDATE', 'product', 60, '{\"id\":60,\"company_id\":1,\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2026-10-23\",\"batch_no\":\"LOT-PROBE-A\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":12,\"created_at\":\"2026-09-23 16:32:32\",\"updated_at\":\"2026-09-23 16:32:32\",\"archived_at\":null}', '{\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-B\",\"expiry_date\":\"2026-09-09\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:32'),
(117, 1, 1, 12, 'UPDATE', 'product', 60, '{\"id\":60,\"company_id\":1,\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2026-09-09\",\"batch_no\":\"LOT-PROBE-B\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":12,\"created_at\":\"2026-09-23 16:32:32\",\"updated_at\":\"2026-09-23 16:32:32\",\"archived_at\":null}', '{\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":null,\"expiry_date\":null,\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:32'),
(118, 1, 1, 12, 'UPDATE', 'product', 60, '{\"id\":60,\"company_id\":1,\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":null,\"batch_no\":null,\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":12,\"created_at\":\"2026-09-23 16:32:32\",\"updated_at\":\"2026-09-23 16:32:32\",\"archived_at\":null}', '{\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"batch_no\":\"LOT-PROBE-C\",\"expiry_date\":\"2028-09-23\",\"track_batch\":0,\"track_serial\":0,\"status\":\"active\"}', '::1', '', '2026-09-23 16:32:32'),
(119, 1, 1, 12, 'DELETE', 'product', 60, '{\"id\":60,\"company_id\":1,\"sku\":\"SKU-00002\",\"barcode\":\"SKU00002\",\"name\":\"Probe Paracetamol 500mg\",\"description\":null,\"product_type\":\"stock\",\"variant_mode\":\"none\",\"gender\":\"unisex\",\"season\":null,\"material\":null,\"category_id\":null,\"brand_id\":null,\"unit_id\":1,\"tax_id\":null,\"cost_price\":\"1.5000\",\"sale_price\":\"2.5000\",\"wholesale_price\":\"0.0000\",\"min_qty\":\"0.0000\",\"max_qty\":\"0.0000\",\"reorder_qty\":\"0.0000\",\"expiry_date\":\"2028-09-23\",\"batch_no\":\"LOT-PROBE-C\",\"track_batch\":0,\"track_serial\":0,\"image_path\":null,\"status\":\"active\",\"created_by\":12,\"created_at\":\"2026-09-23 16:32:32\",\"updated_at\":\"2026-09-23 16:32:32\",\"archived_at\":null}', '{\"status\":\"archived\"}', '::1', '', '2026-09-23 16:32:33'),
(120, 1, 1, 12, 'LOGOUT', 'user', 12, NULL, NULL, '::1', '', '2026-09-23 16:32:33'),
(121, 1, 1, 13, 'LOGIN', 'user', 13, NULL, NULL, '::1', '', '2026-09-23 16:54:14'),
(122, 1, 1, 13, 'CREATE', 'quotation', 1, NULL, '{\"customer_id\":1,\"customer\":\"Walk-in Customer\",\"customer_code\":\"WALK\",\"customer_phone\":null,\"branch_id\":1,\"branch\":\"Head Office\",\"store_id\":1,\"store\":\"Main Warehouse\",\"items\":[{\"product_id\":1,\"product\":\"Men Classic Crew Neck T-Shirt\",\"sku\":\"TSH-001\",\"qty\":2,\"unit_price\":10,\"discount\":0,\"tax\":0}],\"created_by\":\"Unit probe\",\"quotation_no\":\"QT-00001\",\"subtotal\":\"20.0000\",\"discount_amount\":\"0.0000\",\"tax_amount\":\"0.0000\",\"total_amount\":\"20.0000\"}', '::1', '', '2026-09-23 16:54:14'),
(123, 1, 1, 13, 'LOGOUT', 'user', 13, NULL, NULL, '::1', '', '2026-09-23 16:54:14'),
(124, 1, 1, 14, 'LOGIN', 'user', 14, NULL, NULL, '::1', '', '2026-09-23 17:48:55'),
(125, 1, 1, 14, 'LOGOUT', 'user', 14, NULL, NULL, '::1', '', '2026-09-23 17:48:55'),
(126, 1, 1, 15, 'LOGIN', 'user', 15, NULL, NULL, '::1', '', '2026-09-23 17:50:49'),
(127, 1, 1, 15, 'LOGOUT', 'user', 15, NULL, NULL, '::1', '', '2026-09-23 17:50:49'),
(128, 1, 1, 16, 'LOGIN', 'user', 16, NULL, NULL, '::1', '', '2026-09-23 17:52:21'),
(129, 1, 1, 16, 'LOGOUT', 'user', 16, NULL, NULL, '::1', '', '2026-09-23 17:52:21'),
(130, 1, 1, 18, 'LOGIN', 'user', 18, NULL, NULL, '::1', '', '2026-09-23 18:16:22'),
(131, 1, 1, 18, 'LOGOUT', 'user', 18, NULL, NULL, '::1', '', '2026-09-23 18:16:22'),
(132, 1, 1, 19, 'LOGIN', 'user', 19, NULL, NULL, '::1', '', '2026-09-23 18:17:29'),
(133, 1, 1, 19, 'LOGOUT', 'user', 19, NULL, NULL, '::1', '', '2026-09-23 18:17:30'),
(134, 1, 1, 20, 'LOGIN', 'user', 20, NULL, NULL, '::1', '', '2026-09-23 18:17:43'),
(135, 1, 1, 20, 'LOGOUT', 'user', 20, NULL, NULL, '::1', '', '2026-09-23 18:17:44'),
(136, 1, 1, 21, 'LOGIN', 'user', 21, NULL, NULL, '::1', '', '2026-09-23 18:18:07'),
(137, 1, 1, 21, 'LOGOUT', 'user', 21, NULL, NULL, '::1', '', '2026-09-23 18:18:08'),
(138, 1, 1, 22, 'LOGIN', 'user', 22, NULL, NULL, '::1', '', '2026-09-23 18:18:09'),
(139, 1, 1, 22, 'POST', 'journal_entry', 3, NULL, '{\"entry_no\":\"JE-00360\"}', '::1', '', '2026-09-23 18:18:09'),
(140, 1, 1, 22, 'LOGOUT', 'user', 22, NULL, NULL, '::1', '', '2026-09-23 18:18:09'),
(141, 1, 1, 1, 'LOGIN', 'user', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-24 15:29:02'),
(142, 1, 1, 1, 'CREATE', 'cash_session', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-24 15:40:14'),
(143, 1, 1, 1, 'LOGIN', 'user', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 14:08:24'),
(144, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"added\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 15:05:21'),
(145, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"reordered\":3,\"main\":272}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 15:05:32'),
(146, 1, 1, 1, 'UPDATE', 'product_images', 35, NULL, '{\"reordered\":3,\"main\":273}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 15:05:38'),
(147, 1, 1, 1, 'LOGIN', 'user', 1, NULL, NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 16:10:56'),
(148, 1, 1, 1, 'CREATE', 'patient', 1, NULL, '{\"mrn\":\"MRN-00001\",\"full_name\":\"ali abdi\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 16:41:19'),
(149, 1, 1, 1, 'CREATE', 'doctor', 1, NULL, '{\"doctor_no\":\"DOC-00001\",\"full_name\":\"ahmed\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 16:41:56'),
(150, 1, 1, 1, 'CREATE', 'appointment', 1, NULL, '{\"appointment_no\":\"APPT-00001\",\"patient_id\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 16:42:47'),
(151, 1, 1, 1, 'CREATE', 'visit', 1, NULL, '{\"visit_no\":\"VIS-00001\",\"patient_id\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 16:50:39'),
(152, 1, 1, 1, 'CREATE', 'visit', 2, NULL, '{\"visit_no\":\"VIS-00002\",\"patient_id\":1}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:03:38'),
(153, 1, 1, 1, 'UPDATE', 'visit', 2, '{\"id\":2,\"company_id\":1,\"branch_id\":1,\"patient_id\":1,\"doctor_id\":1,\"appointment_id\":null,\"department_id\":null,\"visit_no\":\"VIS-00002\",\"visit_date\":\"2026-09-25\",\"visit_type\":\"opd\",\"chief_complaint\":\"new col\",\"symptoms\":null,\"clinical_notes\":null,\"diagnosis\":null,\"treatment_plan\":null,\"follow_up_date\":null,\"status\":\"in_consultation\",\"consultation_fee\":\"10.0000\",\"created_by\":1,\"created_at\":\"2026-09-25 17:03:38\",\"updated_at\":\"2026-09-25 17:03:38\"}', '{\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":\"\",\"treatment_plan\":\"\",\"follow_up_date\":\"2026-09-25\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:03:57'),
(154, 1, 1, 1, 'UPDATE', 'visit', 2, '{\"id\":2,\"company_id\":1,\"branch_id\":1,\"patient_id\":1,\"doctor_id\":1,\"appointment_id\":null,\"department_id\":null,\"visit_no\":\"VIS-00002\",\"visit_date\":\"2026-09-25\",\"visit_type\":\"opd\",\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":null,\"treatment_plan\":null,\"follow_up_date\":\"2026-09-25\",\"status\":\"in_consultation\",\"consultation_fee\":\"10.0000\",\"created_by\":1,\"created_at\":\"2026-09-25 17:03:38\",\"updated_at\":\"2026-09-25 17:03:57\"}', '{\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":\"\",\"treatment_plan\":\"\",\"follow_up_date\":\"2026-09-25\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:03:59'),
(155, 1, 1, 1, 'UPDATE', 'visit', 2, '{\"id\":2,\"company_id\":1,\"branch_id\":1,\"patient_id\":1,\"doctor_id\":1,\"appointment_id\":null,\"department_id\":null,\"visit_no\":\"VIS-00002\",\"visit_date\":\"2026-09-25\",\"visit_type\":\"opd\",\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":null,\"treatment_plan\":null,\"follow_up_date\":\"2026-09-25\",\"status\":\"in_consultation\",\"consultation_fee\":\"10.0000\",\"created_by\":1,\"created_at\":\"2026-09-25 17:03:38\",\"updated_at\":\"2026-09-25 17:03:57\"}', '{\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":\"\",\"treatment_plan\":\"\",\"follow_up_date\":\"2026-09-25\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:03:59'),
(156, 1, 1, 1, 'UPDATE', 'visit', 2, '{\"id\":2,\"company_id\":1,\"branch_id\":1,\"patient_id\":1,\"doctor_id\":1,\"appointment_id\":null,\"department_id\":null,\"visit_no\":\"VIS-00002\",\"visit_date\":\"2026-09-25\",\"visit_type\":\"opd\",\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":null,\"treatment_plan\":null,\"follow_up_date\":\"2026-09-25\",\"status\":\"in_consultation\",\"consultation_fee\":\"10.0000\",\"created_by\":1,\"created_at\":\"2026-09-25 17:03:38\",\"updated_at\":\"2026-09-25 17:03:57\"}', '{\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":\"\",\"treatment_plan\":\"\",\"follow_up_date\":\"2026-09-25\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:04:00'),
(157, 1, 1, 1, 'UPDATE', 'visit', 2, '{\"id\":2,\"company_id\":1,\"branch_id\":1,\"patient_id\":1,\"doctor_id\":1,\"appointment_id\":null,\"department_id\":null,\"visit_no\":\"VIS-00002\",\"visit_date\":\"2026-09-25\",\"visit_type\":\"opd\",\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":null,\"treatment_plan\":null,\"follow_up_date\":\"2026-09-25\",\"status\":\"in_consultation\",\"consultation_fee\":\"10.0000\",\"created_by\":1,\"created_at\":\"2026-09-25 17:03:38\",\"updated_at\":\"2026-09-25 17:03:57\"}', '{\"chief_complaint\":\"new col\",\"symptoms\":\"malaria\",\"clinical_notes\":\"normal\",\"diagnosis\":\"\",\"treatment_plan\":\"\",\"follow_up_date\":\"2026-09-25\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36', '2026-09-25 17:04:00');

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

--
-- Dumping data for table `brands`
--

INSERT INTO `brands` (`id`, `company_id`, `name`, `code`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'No Brand', 'NOBRAND', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(2, 1, 'Local', 'LOCAL', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(3, 1, 'Imported', 'IMPORT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36');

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

--
-- Dumping data for table `cash_sessions`
--

INSERT INTO `cash_sessions` (`id`, `company_id`, `branch_id`, `location_id`, `money_account_id`, `session_no`, `session_date`, `cashier_id`, `opened_at`, `opening_amount`, `closed_at`, `expected_amount`, `actual_amount`, `variance_amount`, `cash_in_total`, `cash_out_total`, `breakdown_json`, `variance_reason`, `notes`, `status`, `closed_by`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 5, 'CS-00012', '2026-09-24', 1, '2026-09-24 15:40:14', 0.0000, NULL, NULL, NULL, NULL, 0.0000, 0.0000, NULL, NULL, NULL, 'open', NULL, 1, '2026-09-24 15:40:14', '2026-09-24 15:40:14');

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

--
-- Dumping data for table `categories`
--

INSERT INTO `categories` (`id`, `company_id`, `parent_id`, `name`, `description`, `code`, `is_active`, `created_at`, `updated_at`) VALUES
(35, 1, NULL, 'Men', NULL, 'MEN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(36, 1, NULL, 'Women', NULL, 'WOMEN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(37, 1, NULL, 'Children', NULL, 'KIDS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(38, 1, NULL, 'Shoes', NULL, 'SHOES', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(39, 1, NULL, 'Bags', NULL, 'BAGS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(40, 1, NULL, 'Accessories', NULL, 'ACC', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(41, 1, NULL, 'Underwear', NULL, 'UNDER', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(42, 1, NULL, 'Sportswear', NULL, 'SPORT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(43, 1, NULL, 'Traditional', NULL, 'TRAD', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(44, 1, NULL, 'Fabric', NULL, 'FABRIC', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(45, 1, 35, 'T-Shirts', NULL, 'MEN-TSH', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(46, 1, 35, 'Shirts', NULL, 'MEN-SHT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(47, 1, 35, 'Trousers', NULL, 'MEN-TRS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(48, 1, 35, 'Jeans', NULL, 'MEN-JNS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(49, 1, 35, 'Jackets', NULL, 'MEN-JKT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(50, 1, 35, 'Suits', NULL, 'MEN-SUT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(51, 1, 35, 'Kaftan', NULL, 'MEN-KFT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(52, 1, 35, 'Shorts', NULL, 'MEN-SHR', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(53, 1, 36, 'Dresses', NULL, 'WMN-DRS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(54, 1, 36, 'Abaya', NULL, 'WMN-ABY', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(55, 1, 36, 'Hijab', NULL, 'WMN-HJB', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(56, 1, 36, 'Blouses', NULL, 'WMN-BLS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(57, 1, 36, 'Skirts', NULL, 'WMN-SKT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(58, 1, 36, 'Trousers', NULL, 'WMN-TRS', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(59, 1, 36, 'Kaftan', NULL, 'WMN-KFT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(60, 1, 36, 'Jackets', NULL, 'WMN-JKT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(61, 1, 37, 'Boys Wear', NULL, 'KID-BOY', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(62, 1, 37, 'Girls Wear', NULL, 'KID-GRL', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(63, 1, 37, 'Baby Wear', NULL, 'KID-BBY', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(64, 1, 37, 'School Wear', NULL, 'KID-SCH', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(65, 1, 38, 'Men Shoes', NULL, 'SHO-MEN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(66, 1, 38, 'Women Shoes', NULL, 'SHO-WMN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(67, 1, 38, 'Kids Shoes', NULL, 'SHO-KID', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(68, 1, 38, 'Sandals', NULL, 'SHO-SND', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(69, 1, 38, 'Sneakers', NULL, 'SHO-SNK', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(70, 1, 39, 'Handbags', NULL, 'BAG-HND', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(71, 1, 39, 'Backpacks', NULL, 'BAG-BKP', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(72, 1, 39, 'Travel Bags', NULL, 'BAG-TRV', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(73, 1, 40, 'Belts', NULL, 'ACC-BLT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(74, 1, 40, 'Watches', NULL, 'ACC-WCH', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(75, 1, 40, 'Jewellery', NULL, 'ACC-JWL', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(76, 1, 40, 'Scarves', NULL, 'ACC-SCF', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(77, 1, 40, 'Cap & Hat', NULL, 'ACC-CAP', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(78, 1, 40, 'Sunglasses', NULL, 'ACC-SUN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(79, 1, 41, 'Men Underwear', NULL, 'UND-MEN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(80, 1, 41, 'Women Underwear', NULL, 'UND-WMN', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(81, 1, 41, 'Socks', NULL, 'UND-SOC', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(82, 1, 43, 'Macawiis', NULL, 'TRD-MCW', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(83, 1, 43, 'Guntiino', NULL, 'TRD-GNT', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(84, 1, 43, 'Shawl', NULL, 'TRD-SHW', 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36');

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

--
-- Dumping data for table `colors`
--

INSERT INTO `colors` (`id`, `company_id`, `name`, `code`, `hex_code`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Black', 'BLK', '#111111', 10, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(2, 1, 'White', 'WHT', '#FFFFFF', 20, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(3, 1, 'Grey', 'GRY', '#9CA3AF', 30, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(4, 1, 'Navy', 'NVY', '#1E3A8A', 40, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(5, 1, 'Blue', 'BLU', '#2563EB', 50, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(6, 1, 'Sky', 'SKY', '#38BDF8', 60, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(7, 1, 'Red', 'RED', '#DC2626', 70, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(8, 1, 'Maroon', 'MAR', '#7F1D1D', 80, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(9, 1, 'Pink', 'PNK', '#EC4899', 90, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(10, 1, 'Purple', 'PUR', '#7C3AED', 100, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(11, 1, 'Green', 'GRN', '#16A34A', 110, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(12, 1, 'Olive', 'OLV', '#65735B', 120, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(13, 1, 'Yellow', 'YEL', '#FACC15', 130, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(14, 1, 'Orange', 'ORG', '#F97316', 140, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(15, 1, 'Brown', 'BRN', '#78350F', 150, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(16, 1, 'Beige', 'BGE', '#E7D3B3', 160, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(17, 1, 'Cream', 'CRM', '#FDF6E3', 170, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(18, 1, 'Gold', 'GLD', '#D4AF37', 180, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(19, 1, 'Silver', 'SLV', '#C0C0C0', 190, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(20, 1, 'Denim', 'DNM', '#3B5B8C', 200, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(21, 1, 'Multi', 'MLT', '#F472B6', 210, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36');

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
(1, 'LOOK90', 'Look 90', 'Look 90 Clothing Store', 'TAX-100200', 'info@look90.local', '+252-615-060068', 'Suqa-xolaha, Road fadhi xun, Mogadishu', 'Mogadishu', 'Somaliland', 1, 'branding/logo-main-1-1789387789.png', 1, '2026-09-13 01:43:41', '2026-09-23 13:37:17');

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
(1, 1, 'WALK', 'Walk-in Customer', NULL, NULL, NULL, NULL, NULL, 0.0000, 1, 0.0000, 0.0000, 'active', '2026-09-15 01:46:10', '2026-09-23 13:36:12', NULL),
(134, 1, 'C-00002', 'Ayaan Cabdi Warsame', NULL, '+252 61 555 0101', NULL, NULL, 'Mogadishu', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(135, 1, 'C-00003', 'Maxamed Cali Nuur', NULL, '+252 61 555 0102', NULL, NULL, 'Mogadishu', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(136, 1, 'C-00004', 'Hodan Yuusuf Farax', NULL, '+252 61 555 0103', NULL, NULL, 'Hargeisa', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(137, 1, 'C-00005', 'Cabdirahman Xasan', NULL, '+252 61 555 0104', NULL, NULL, 'Kismayo', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(138, 1, 'C-00006', 'Faduumo Cismaan', NULL, '+252 61 555 0105', NULL, NULL, 'Mogadishu', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(139, 1, 'C-00007', 'Ilhaan Shire', NULL, '+252 61 555 0106', NULL, NULL, 'Bosaso', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(140, 1, 'C-00008', 'Khadiija Maxamuud', NULL, '+252 61 555 0107', NULL, NULL, 'Mogadishu', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(141, 1, 'C-00009', 'Sacdiya Aadan', NULL, '+252 61 555 0108', NULL, NULL, 'Baidoa', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(142, 1, 'C-00010', 'Bashiir Faarax', NULL, '+252 61 555 0109', NULL, NULL, 'Mogadishu', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(143, 1, 'C-00011', 'Nimco Jaamac', NULL, '+252 61 555 0110', NULL, NULL, 'Galkayo', 500.0000, 1, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(144, 1, 'C-00066', 'Somali Textile Import', NULL, '+252 61 700 0201', 1, 'Dubai, UAE', 'Dubai', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(145, 1, 'C-00067', 'Istanbul Garment Trading', NULL, '+90 212 555 0202', 2, 'Istanbul, Turkey', 'Istanbul', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(146, 1, 'C-00068', 'Guangzhou Apparel Co.', NULL, '+86 20 555 0203', 3, 'Guangzhou, China', 'Guangzhou', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(147, 1, 'C-00069', 'Mogadishu Fabric Market', NULL, '+252 61 700 0204', 4, 'Mogadishu, Somalia', 'Mogadishu', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(148, 1, 'C-00070', 'Hargeisa Shoe Wholesale', NULL, '+252 63 700 0205', 5, 'Hargeisa, Somalia', 'Hargeisa', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(149, 1, 'C-00071', 'Nairobi Fashion Supplies', NULL, '+254 20 555 0206', 6, 'Nairobi, Kenya', 'Nairobi', 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-23 14:25:13', '2026-09-23 14:25:13', NULL),
(150, 1, 'C-00072', 'ali abdi', NULL, '615018189', NULL, NULL, NULL, 0.0000, NULL, 0.0000, 0.0000, 'active', '2026-09-25 16:41:19', '2026-09-25 16:41:19', NULL);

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
  `license_no` varchar(80) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(160) DEFAULT NULL,
  `consultation_fee` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `doctors`
--

INSERT INTO `doctors` (`id`, `company_id`, `branch_id`, `user_id`, `employee_id`, `department_id`, `doctor_no`, `full_name`, `specialization`, `license_no`, `phone`, `email`, `consultation_fee`, `status`, `notes`, `created_by`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, 1, NULL, NULL, 2, 'DOC-00001', 'ahmed', 'generral medicine', NULL, NULL, NULL, 10.0000, 'active', NULL, 1, '2026-09-25 16:41:56', '2026-09-25 16:41:56', NULL);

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
(2, 1, 'PO', 'PO-', 2, 5, '2026-09-14 14:29:51', '2026-09-23 16:15:38'),
(3, 1, 'GRN', 'GRN-', 2, 5, '2026-09-14 14:29:51', '2026-09-23 16:16:09'),
(4, 1, 'PI', 'PI-', 2, 5, '2026-09-14 14:29:51', '2026-09-23 16:16:09'),
(5, 1, 'QT', 'QT-', 2, 5, '2026-09-14 14:29:51', '2026-09-23 16:54:14'),
(6, 1, 'SO', 'SO-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(7, 1, 'DN', 'DN-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(8, 1, 'SI', 'INV-', 1, 5, '2026-09-14 14:29:51', '2026-09-23 13:36:30'),
(9, 1, 'PAY', 'PAY-', 43, 5, '2026-09-14 14:29:51', '2026-09-23 13:36:12'),
(10, 1, 'JE', 'JE-', 361, 5, '2026-09-14 14:29:51', '2026-09-23 18:18:09'),
(11, 1, 'TR', 'TR-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(12, 1, 'ADJ', 'ADJ-', 1, 5, '2026-09-14 14:29:51', '2026-09-23 13:33:50'),
(13, 1, 'CNT', 'CNT-', 1, 5, '2026-09-14 14:29:51', '2026-09-23 13:33:50'),
(14, 1, 'EXP', 'EXP-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(15, 1, 'PRT', 'PRT-', 1, 5, '2026-09-14 14:29:51', '2026-09-23 13:33:50'),
(16, 1, 'SRT', 'SRT-', 1, 5, '2026-09-14 14:29:51', '2026-09-14 14:29:51'),
(17, 1, 'CUST', 'C-', 73, 5, '2026-09-14 15:36:45', '2026-09-25 16:41:19'),
(18, 1, 'SKU', 'SKU-', 3, 5, '2026-09-14 16:11:34', '2026-09-23 16:32:32'),
(19, 1, 'DEPT', 'DEPT-', 1, 5, '2026-09-14 17:23:27', '2026-09-15 01:46:10'),
(20, 1, 'POSN', 'POS-', 1, 5, '2026-09-14 17:23:49', '2026-09-15 01:46:10'),
(21, 1, 'EMP', 'EMP-', 7, 5, '2026-09-14 17:24:10', '2026-09-22 09:22:43'),
(22, 1, 'MAC', 'MAC-', 6, 5, '2026-09-14 17:59:12', '2026-09-22 19:53:53'),
(23, 1, 'SUP', 'S-', 4, 5, '2026-09-15 03:28:14', '2026-09-15 15:57:06'),
(24, 1, 'CS', 'CS-', 13, 5, '2026-09-22 19:56:00', '2026-09-24 15:40:14'),
(25, 1, 'MRN', 'MRN-', 2, 5, '2026-09-25 16:41:19', '2026-09-25 16:41:19'),
(26, 1, 'DOC', 'DOC-', 2, 5, '2026-09-25 16:41:56', '2026-09-25 16:41:56'),
(27, 1, 'APPT', 'APPT-', 2, 5, '2026-09-25 16:42:47', '2026-09-25 16:42:47'),
(28, 1, 'VIS', 'VIS-', 3, 5, '2026-09-25 16:50:39', '2026-09-25 17:03:38');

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

--
-- Dumping data for table `employees`
--

INSERT INTO `employees` (`id`, `company_id`, `branch_id`, `department_id`, `position_id`, `employee_no`, `first_name`, `last_name`, `email`, `phone`, `hire_date`, `status`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, 1, 1, 1, 'EMP-001', 'Abdishakuur', 'Mohamed', 'cabdishakuur292@gmail.com', NULL, '2026-09-14', 'active', '2026-09-14 14:29:51', '2026-09-14 14:29:51', NULL),
(2, 1, 1, 2, 2, 'EMP-00001', 'Abduqadir Abdulahi', 'Omar', 'saalaxbeer@gmail.com', NULL, '2026-09-14', 'active', '2026-09-14 17:24:10', '2026-09-17 07:47:49', NULL),
(3, 1, 1, 3, 3, 'EMP-00002', 'Abdirahman mursal', 'mohamed', 'yaziidmursal1213@gmail.com', NULL, '2026-09-14', 'active', '2026-09-14 18:30:43', '2026-09-15 10:14:26', NULL),
(4, 1, 1, 3, 3, 'EMP-00003', 'bakar ali', 'abdulahi', NULL, '612119994', '2026-09-14', 'active', '2026-09-14 18:41:18', '2026-09-14 18:41:18', NULL),
(5, 1, 1, 3, 3, 'EMP-00004', 'sayid ali tahlil', 'Mohamed', NULL, '616653236', '2026-09-14', 'active', '2026-09-14 18:41:49', '2026-09-14 18:41:49', NULL),
(10, 1, 1, 2, 2, 'EMP-00005', 'anas', 'ibrahim', NULL, '0616622108', '2026-09-21', 'active', '2026-09-21 08:29:47', '2026-09-21 08:29:47', NULL),
(11, 1, 1, 2, 2, 'EMP-00006', 'Cumar', 'Faaruuq', 'cumarfaaruuq2030@gmail.com', '0615809055', '2026-09-22', 'active', '2026-09-22 09:22:43', '2026-09-22 09:22:43', NULL);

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

--
-- Dumping data for table `goods_receipts`
--

INSERT INTO `goods_receipts` (`id`, `company_id`, `branch_id`, `location_id`, `purchase_order_id`, `supplier_id`, `grn_no`, `grn_date`, `status`, `notes`, `posted_by`, `posted_at`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 1, 4, 'GRN-00001', '2026-09-23', 'posted', 'Auto-received on approve PO-00001', 1, '2026-09-23 16:16:09', 1, '2026-09-23 16:16:09', '2026-09-23 16:16:09');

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

--
-- Dumping data for table `goods_receipt_items`
--

INSERT INTO `goods_receipt_items` (`id`, `goods_receipt_id`, `purchase_order_item_id`, `product_id`, `variant_id`, `unit_id`, `quantity`, `unit_cost`, `batch_no`, `expiry_date`) VALUES
(1, 1, 1, 33, NULL, 33, 1.0000, 5.2000, NULL, NULL),
(2, 1, 2, 38, NULL, 1, 1.0000, 6.2000, NULL, NULL),
(3, 1, 3, 6, NULL, 1, 1.0000, 9.8000, NULL, NULL);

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

--
-- Dumping data for table `inventory_transactions`
--

INSERT INTO `inventory_transactions` (`id`, `company_id`, `branch_id`, `location_id`, `product_id`, `variant_id`, `batch_id`, `txn_type`, `qty_in`, `qty_out`, `quantity`, `qty_before`, `qty_after`, `unit_cost`, `total_cost`, `reference_type`, `reference_id`, `reference_no`, `notes`, `created_by`, `created_at`) VALUES
(1, 1, 1, 1, 1, 1, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 4.2000, 54.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(2, 1, 1, 1, 1, 7, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 4.2000, 29.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(3, 1, 1, 1, 1, 19, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 4.2000, 67.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(4, 1, 1, 1, 1, 13, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 4.2000, 75.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(5, 1, 1, 1, 1, 2, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 4.2000, 67.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(6, 1, 1, 1, 1, 8, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 4.2000, 37.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(7, 1, 1, 1, 1, 20, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 4.2000, 67.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(8, 1, 1, 1, 1, 14, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 4.2000, 58.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(9, 1, 1, 1, 1, 9, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 4.2000, 46.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(10, 1, 1, 1, 1, 21, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 4.2000, 96.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(11, 1, 1, 1, 1, 15, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 4.2000, 71.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(12, 1, 1, 1, 1, 4, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 4.2000, 117.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(13, 1, 1, 1, 1, 10, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 4.2000, 25.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(14, 1, 1, 1, 1, 22, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 4.2000, 29.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(15, 1, 1, 1, 1, 16, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 4.2000, 21.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(16, 1, 1, 1, 1, 5, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 4.2000, 21.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(17, 1, 1, 1, 1, 23, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 4.2000, 33.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(18, 1, 1, 1, 1, 17, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 4.2000, 58.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(19, 1, 1, 1, 1, 6, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 4.2000, 113.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(20, 1, 1, 1, 1, 12, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 4.2000, 79.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(21, 1, 1, 1, 1, 24, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 4.2000, 88.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(22, 1, 1, 1, 1, 18, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 4.2000, 92.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(23, 1, 1, 1, 2, 25, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 6.8000, 129.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(24, 1, 1, 1, 2, 30, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 6.8000, 204.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(25, 1, 1, 1, 2, 26, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 6.8000, 74.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(26, 1, 1, 1, 2, 31, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 6.8000, 47.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(27, 1, 1, 1, 2, 36, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 6.8000, 34.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(28, 1, 1, 1, 2, 27, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 6.8000, 40.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(29, 1, 1, 1, 2, 32, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 6.8000, 183.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(30, 1, 1, 1, 2, 37, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 6.8000, 136.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(31, 1, 1, 1, 2, 28, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 6.8000, 136.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(32, 1, 1, 1, 2, 33, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 6.8000, 54.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(33, 1, 1, 1, 2, 29, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 6.8000, 27.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(34, 1, 1, 1, 2, 34, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 6.8000, 183.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(35, 1, 1, 1, 2, 39, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 6.8000, 74.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(36, 1, 1, 1, 3, 40, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 8.5000, 102.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(37, 1, 1, 1, 3, 45, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 8.5000, 93.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(38, 1, 1, 1, 3, 41, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 8.5000, 34.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(39, 1, 1, 1, 3, 46, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 8.5000, 221.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(40, 1, 1, 1, 3, 42, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 8.5000, 229.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(41, 1, 1, 1, 3, 43, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 8.5000, 136.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(42, 1, 1, 1, 3, 48, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 8.5000, 76.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(43, 1, 1, 1, 3, 44, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 8.5000, 204.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(44, 1, 1, 1, 3, 49, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 8.5000, 76.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(45, 1, 1, 1, 4, 50, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 7.2000, 180.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(46, 1, 1, 1, 4, 55, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 7.2000, 129.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(47, 1, 1, 1, 4, 60, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 7.2000, 158.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(48, 1, 1, 1, 4, 51, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 7.2000, 43.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(49, 1, 1, 1, 4, 61, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 7.2000, 165.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(50, 1, 1, 1, 4, 52, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 7.2000, 208.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(51, 1, 1, 1, 4, 57, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 7.2000, 50.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(52, 1, 1, 1, 4, 62, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 7.2000, 93.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(53, 1, 1, 1, 4, 53, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 7.2000, 100.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(54, 1, 1, 1, 4, 58, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 7.2000, 187.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(55, 1, 1, 1, 4, 63, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 7.2000, 50.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(56, 1, 1, 1, 4, 54, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 7.2000, 64.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(57, 1, 1, 1, 4, 64, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 7.2000, 93.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(58, 1, 1, 1, 5, 70, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 11.0000, 154.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(59, 1, 1, 1, 5, 65, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 11.0000, 253.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(60, 1, 1, 1, 5, 71, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 11.0000, 110.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(61, 1, 1, 1, 5, 66, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 11.0000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(62, 1, 1, 1, 5, 72, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 11.0000, 297.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(63, 1, 1, 1, 5, 67, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 11.0000, 154.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(64, 1, 1, 1, 5, 73, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 11.0000, 110.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(65, 1, 1, 1, 5, 74, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 11.0000, 44.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(66, 1, 1, 1, 5, 69, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 11.0000, 209.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(67, 1, 1, 1, 6, 85, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 9.8000, 39.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(68, 1, 1, 1, 6, 80, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 9.8000, 68.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(69, 1, 1, 1, 6, 75, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 9.8000, 284.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(70, 1, 1, 1, 6, 86, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 9.8000, 147.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(71, 1, 1, 1, 6, 81, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 9.8000, 196.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(72, 1, 1, 1, 6, 76, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 9.8000, 196.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(73, 1, 1, 1, 6, 82, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 9.8000, 176.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(74, 1, 1, 1, 6, 77, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 9.8000, 196.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(75, 1, 1, 1, 6, 88, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 9.8000, 245.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(76, 1, 1, 1, 6, 83, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 9.8000, 147.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(77, 1, 1, 1, 6, 78, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 9.8000, 196.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(78, 1, 1, 1, 6, 89, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 9.8000, 88.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(79, 1, 1, 1, 6, 84, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 9.8000, 78.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(80, 1, 1, 1, 6, 79, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 9.8000, 147.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(81, 1, 1, 1, 7, 95, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 10.5000, 52.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(82, 1, 1, 1, 7, 91, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 10.5000, 94.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(83, 1, 1, 1, 7, 96, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 10.5000, 283.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(84, 1, 1, 1, 7, 92, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 10.5000, 273.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(85, 1, 1, 1, 7, 97, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 10.5000, 189.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(86, 1, 1, 1, 7, 93, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 10.5000, 178.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(87, 1, 1, 1, 7, 98, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 10.5000, 84.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(88, 1, 1, 1, 7, 94, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 10.5000, 126.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(89, 1, 1, 1, 8, 100, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 16.0000, 352.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(90, 1, 1, 1, 8, 101, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 16.0000, 480.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(91, 1, 1, 1, 8, 102, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 16.0000, 288.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(92, 1, 1, 1, 8, 103, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 16.0000, 128.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(93, 1, 1, 1, 8, 104, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 16.0000, 208.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(94, 1, 1, 1, 9, 105, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 18.5000, 240.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(95, 1, 1, 1, 9, 108, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 18.5000, 129.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(96, 1, 1, 1, 9, 106, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 18.5000, 425.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(97, 1, 1, 1, 9, 107, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 18.5000, 462.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(98, 1, 1, 1, 9, 110, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 18.5000, 407.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(99, 1, 1, 1, 10, 116, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 12.0000, 72.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(100, 1, 1, 1, 10, 111, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 12.0000, 48.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(101, 1, 1, 1, 10, 121, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 12.0000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(102, 1, 1, 1, 10, 117, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 12.0000, 156.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(103, 1, 1, 1, 10, 112, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 12.0000, 204.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(104, 1, 1, 1, 10, 122, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 12.0000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(105, 1, 1, 1, 10, 113, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 12.0000, 276.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(106, 1, 1, 1, 10, 123, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 12.0000, 120.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(107, 1, 1, 1, 10, 119, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 12.0000, 276.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(108, 1, 1, 1, 10, 114, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 12.0000, 48.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(109, 1, 1, 1, 10, 124, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 12.0000, 144.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(110, 1, 1, 1, 10, 120, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 12.0000, 360.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(111, 1, 1, 1, 10, 115, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 12.0000, 240.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(112, 1, 1, 1, 10, 125, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 12.0000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(113, 1, 1, 1, 11, 131, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 45.0000, 990.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(114, 1, 1, 1, 11, 127, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 45.0000, 900.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(115, 1, 1, 1, 11, 132, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 45.0000, 450.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(116, 1, 1, 1, 11, 128, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 45.0000, 1215.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(117, 1, 1, 1, 11, 133, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 45.0000, 630.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(118, 1, 1, 1, 11, 129, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 45.0000, 180.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(119, 1, 1, 1, 11, 134, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 45.0000, 1035.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(120, 1, 1, 1, 11, 130, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 45.0000, 540.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(121, 1, 1, 1, 12, 136, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 13.5000, 297.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(122, 1, 1, 1, 12, 146, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 13.5000, 175.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(123, 1, 1, 1, 12, 141, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 13.5000, 391.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(124, 1, 1, 1, 12, 137, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 13.5000, 256.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(125, 1, 1, 1, 12, 147, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 13.5000, 135.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(126, 1, 1, 1, 12, 142, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 13.5000, 81.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(127, 1, 1, 1, 12, 138, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 13.5000, 175.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(128, 1, 1, 1, 12, 148, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 13.5000, 391.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(129, 1, 1, 1, 12, 139, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 13.5000, 243.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(130, 1, 1, 1, 12, 149, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 13.5000, 270.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(131, 1, 1, 1, 12, 144, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 13.5000, 229.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(132, 1, 1, 1, 12, 140, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 13.5000, 405.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(133, 1, 1, 1, 12, 150, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 13.5000, 162.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(134, 1, 1, 1, 12, 145, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 13.5000, 405.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(135, 1, 1, 1, 14, 164, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 5.5000, 115.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(136, 1, 1, 1, 14, 163, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 5.5000, 143.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(137, 1, 1, 1, 14, 161, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 5.5000, 38.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(138, 1, 1, 1, 15, 165, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 22.0000, 176.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(139, 1, 1, 1, 15, 170, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 22.0000, 110.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(140, 1, 1, 1, 15, 166, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 22.0000, 616.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(141, 1, 1, 1, 15, 171, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 22.0000, 154.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(142, 1, 1, 1, 15, 167, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 22.0000, 374.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(143, 1, 1, 1, 15, 172, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 22.0000, 286.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(144, 1, 1, 1, 15, 173, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 22.0000, 264.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(145, 1, 1, 1, 15, 169, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 22.0000, 616.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(146, 1, 1, 1, 15, 174, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 22.0000, 418.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(147, 1, 1, 1, 16, 175, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 3.8000, 106.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(148, 1, 1, 1, 16, 180, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 3.8000, 79.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(149, 1, 1, 1, 16, 176, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 3.8000, 98.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(150, 1, 1, 1, 16, 181, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 3.8000, 72.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(151, 1, 1, 1, 16, 177, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 3.8000, 57.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:30'),
(152, 1, 1, 1, 16, 178, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 3.8000, 53.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(153, 1, 1, 1, 16, 183, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 3.8000, 26.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(154, 1, 1, 1, 16, 179, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 3.8000, 95.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(155, 1, 1, 1, 16, 184, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 3.8000, 22.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(156, 1, 1, 1, 17, 195, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 14.0000, 392.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(157, 1, 1, 1, 17, 185, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 14.0000, 294.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(158, 1, 1, 1, 17, 190, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 14.0000, 266.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(159, 1, 1, 1, 17, 196, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 14.0000, 140.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(160, 1, 1, 1, 17, 191, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 14.0000, 182.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(161, 1, 1, 1, 17, 197, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 14.0000, 70.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(162, 1, 1, 1, 17, 187, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 14.0000, 308.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(163, 1, 1, 1, 17, 192, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 14.0000, 154.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(164, 1, 1, 1, 17, 198, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 14.0000, 378.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(165, 1, 1, 1, 17, 188, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 14.0000, 280.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(166, 1, 1, 1, 17, 193, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 14.0000, 126.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(167, 1, 1, 1, 17, 199, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 14.0000, 98.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(168, 1, 1, 1, 17, 194, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 14.0000, 252.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(169, 1, 1, 1, 18, 203, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 17.5000, 122.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(170, 1, 1, 1, 18, 200, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 17.5000, 262.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(171, 1, 1, 1, 18, 204, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 17.5000, 210.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(172, 1, 1, 1, 18, 201, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 17.5000, 490.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(173, 1, 1, 1, 18, 205, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 17.5000, 385.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(174, 1, 1, 1, 18, 202, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 17.5000, 122.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(175, 1, 1, 1, 19, 206, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 19.0000, 152.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(176, 1, 1, 1, 19, 216, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 19.0000, 171.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(177, 1, 1, 1, 19, 207, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 19.0000, 190.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(178, 1, 1, 1, 19, 212, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 19.0000, 380.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(179, 1, 1, 1, 19, 217, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 19.0000, 228.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(180, 1, 1, 1, 19, 208, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 19.0000, 152.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(181, 1, 1, 1, 19, 213, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 19.0000, 380.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(182, 1, 1, 1, 19, 218, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 19.0000, 171.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(183, 1, 1, 1, 19, 209, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 19.0000, 456.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(184, 1, 1, 1, 19, 219, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 19.0000, 570.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(185, 1, 1, 1, 19, 210, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 19.0000, 361.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(186, 1, 1, 1, 19, 215, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 19.0000, 228.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(187, 1, 1, 1, 19, 220, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 19.0000, 228.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(188, 1, 1, 1, 20, 221, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 3.2000, 25.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(189, 1, 1, 1, 20, 222, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 3.2000, 12.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(190, 1, 1, 1, 20, 224, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 3.2000, 35.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(191, 1, 1, 1, 20, 225, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 3.2000, 28.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(192, 1, 1, 1, 21, 226, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 8.8000, 246.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(193, 1, 1, 1, 21, 236, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 8.8000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(194, 1, 1, 1, 21, 231, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 8.8000, 176.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(195, 1, 1, 1, 21, 227, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 8.8000, 228.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(196, 1, 1, 1, 21, 237, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 8.8000, 123.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(197, 1, 1, 1, 21, 232, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 8.8000, 184.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(198, 1, 1, 1, 21, 228, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 8.8000, 255.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(199, 1, 1, 1, 21, 238, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 8.8000, 193.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(200, 1, 1, 1, 21, 229, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 8.8000, 149.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(201, 1, 1, 1, 21, 239, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 8.8000, 105.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(202, 1, 1, 1, 21, 234, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 8.8000, 70.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(203, 1, 1, 1, 21, 230, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 8.8000, 255.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(204, 1, 1, 1, 21, 240, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 8.8000, 158.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(205, 1, 1, 1, 21, 235, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 8.8000, 70.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(206, 1, 1, 1, 22, 241, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 9.5000, 190.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(207, 1, 1, 1, 22, 247, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 9.5000, 38.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(208, 1, 1, 1, 22, 242, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 9.5000, 171.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(209, 1, 1, 1, 22, 248, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 9.5000, 209.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(210, 1, 1, 1, 22, 245, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 9.5000, 123.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(211, 1, 1, 1, 22, 243, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 9.5000, 114.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(212, 1, 1, 1, 22, 249, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 9.5000, 161.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(213, 1, 1, 1, 22, 246, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 9.5000, 228.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(214, 1, 1, 1, 23, 255, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 12.5000, 275.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(215, 1, 1, 1, 23, 250, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 12.5000, 187.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(216, 1, 1, 1, 23, 251, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 12.5000, 337.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(217, 1, 1, 1, 23, 257, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 12.5000, 262.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(218, 1, 1, 1, 23, 252, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 12.5000, 100.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(219, 1, 1, 1, 23, 258, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 12.5000, 325.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(220, 1, 1, 1, 23, 253, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 12.5000, 287.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(221, 1, 1, 1, 23, 259, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 12.5000, 300.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(222, 1, 1, 1, 23, 254, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 12.5000, 225.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(223, 1, 1, 1, 24, 265, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 10.8000, 86.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(224, 1, 1, 1, 24, 260, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 10.8000, 313.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(225, 1, 1, 1, 24, 266, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 10.8000, 259.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(226, 1, 1, 1, 24, 271, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 10.8000, 226.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(227, 1, 1, 1, 24, 261, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 10.8000, 216.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(228, 1, 1, 1, 24, 267, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 10.8000, 280.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(229, 1, 1, 1, 24, 272, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 10.8000, 194.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(230, 1, 1, 1, 24, 262, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 10.8000, 237.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(231, 1, 1, 1, 24, 268, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 10.8000, 43.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(232, 1, 1, 1, 24, 263, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 10.8000, 43.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(233, 1, 1, 1, 24, 269, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 10.8000, 205.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(234, 1, 1, 1, 24, 274, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 10.8000, 302.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(235, 1, 1, 1, 24, 264, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 10.8000, 162.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(236, 1, 1, 1, 25, 285, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 16.5000, 132.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(237, 1, 1, 1, 25, 275, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 16.5000, 412.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(238, 1, 1, 1, 25, 280, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 16.5000, 396.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(239, 1, 1, 1, 25, 286, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 16.5000, 115.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(240, 1, 1, 1, 25, 281, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 16.5000, 346.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(241, 1, 1, 1, 25, 287, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 16.5000, 231.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(242, 1, 1, 1, 25, 277, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 16.5000, 297.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(243, 1, 1, 1, 25, 282, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 16.5000, 363.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(244, 1, 1, 1, 25, 288, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 16.5000, 330.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(245, 1, 1, 1, 25, 278, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 16.5000, 115.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(246, 1, 1, 1, 25, 283, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 16.5000, 231.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(247, 1, 1, 1, 25, 289, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 16.5000, 313.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(248, 1, 1, 1, 25, 284, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 16.5000, 247.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(249, 1, 1, 1, 26, 290, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 15.0000, 75.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(250, 1, 1, 1, 26, 291, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 15.0000, 285.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(251, 1, 1, 1, 26, 292, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 15.0000, 300.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(252, 1, 1, 1, 27, 298, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 11.5000, 310.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(253, 1, 1, 1, 27, 303, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 11.5000, 345.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(254, 1, 1, 1, 27, 293, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 11.5000, 149.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(255, 1, 1, 1, 27, 299, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 11.5000, 241.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(256, 1, 1, 1, 27, 294, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 11.5000, 184.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(257, 1, 1, 1, 27, 300, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 11.5000, 299.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(258, 1, 1, 1, 27, 305, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 11.5000, 69.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(259, 1, 1, 1, 27, 295, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 11.5000, 230.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(260, 1, 1, 1, 27, 301, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 11.5000, 218.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(261, 1, 1, 1, 27, 306, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 11.5000, 287.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(262, 1, 1, 1, 27, 296, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 11.5000, 195.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(263, 1, 1, 1, 27, 302, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 11.5000, 345.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31');
INSERT INTO `inventory_transactions` (`id`, `company_id`, `branch_id`, `location_id`, `product_id`, `variant_id`, `batch_id`, `txn_type`, `qty_in`, `qty_out`, `quantity`, `qty_before`, `qty_after`, `unit_cost`, `total_cost`, `reference_type`, `reference_id`, `reference_no`, `notes`, `created_by`, `created_at`) VALUES
(264, 1, 1, 1, 27, 297, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 11.5000, 57.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(265, 1, 1, 1, 28, 308, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 6.5000, 32.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(266, 1, 1, 1, 28, 313, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 6.5000, 188.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(267, 1, 1, 1, 28, 309, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 6.5000, 71.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(268, 1, 1, 1, 28, 314, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 6.5000, 188.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(269, 1, 1, 1, 28, 310, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 6.5000, 123.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(270, 1, 1, 1, 28, 315, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 6.5000, 156.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(271, 1, 1, 1, 28, 311, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 6.5000, 39.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(272, 1, 1, 1, 28, 312, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 6.5000, 162.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(273, 1, 1, 1, 28, 317, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 6.5000, 123.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(274, 1, 1, 1, 29, 318, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 34.0000, 238.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(275, 1, 1, 1, 29, 324, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 34.0000, 680.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(276, 1, 1, 1, 29, 321, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 34.0000, 204.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(277, 1, 1, 1, 29, 319, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 34.0000, 408.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(278, 1, 1, 1, 29, 325, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 34.0000, 748.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(279, 1, 1, 1, 29, 322, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 34.0000, 918.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(280, 1, 1, 1, 29, 326, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 34.0000, 340.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(281, 1, 1, 1, 29, 323, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 34.0000, 408.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(282, 1, 1, 1, 30, 329, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 12.0000, 216.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(283, 1, 1, 1, 30, 328, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 12.0000, 96.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(284, 1, 1, 1, 30, 327, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 12.0000, 96.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(285, 1, 1, 1, 31, 331, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 7.0000, 84.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(286, 1, 1, 1, 31, 332, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 7.0000, 210.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(287, 1, 1, 1, 31, 330, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 7.0000, 119.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(288, 1, 1, 1, 32, 334, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 4.5000, 81.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(289, 1, 1, 1, 32, 333, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 4.5000, 58.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(290, 1, 1, 1, 33, 336, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 5.2000, 20.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(291, 1, 1, 1, 33, 340, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 5.2000, 93.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(292, 1, 1, 1, 33, 344, NULL, 'adjust_in', 28.0000, 0.0000, 28.0000, 0.0000, 28.0000, 5.2000, 145.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(293, 1, 1, 1, 33, 337, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 5.2000, 114.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(294, 1, 1, 1, 33, 341, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 5.2000, 124.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(295, 1, 1, 1, 33, 345, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 5.2000, 36.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(296, 1, 1, 1, 33, 342, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 5.2000, 57.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(297, 1, 1, 1, 33, 346, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 5.2000, 93.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(298, 1, 1, 1, 33, 339, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 5.2000, 78.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(299, 1, 1, 1, 33, 343, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 5.2000, 57.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(300, 1, 1, 1, 33, 347, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 5.2000, 104.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(301, 1, 1, 1, 34, 348, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 7.5000, 52.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(302, 1, 1, 1, 34, 352, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 7.5000, 157.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(303, 1, 1, 1, 34, 356, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 7.5000, 135.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(304, 1, 1, 1, 34, 353, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 7.5000, 120.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(305, 1, 1, 1, 34, 357, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 7.5000, 187.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(306, 1, 1, 1, 34, 350, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 7.5000, 90.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(307, 1, 1, 1, 34, 354, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 7.5000, 112.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(308, 1, 1, 1, 34, 358, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 7.5000, 217.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(309, 1, 1, 1, 34, 351, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 7.5000, 135.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(310, 1, 1, 1, 34, 355, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 7.5000, 112.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(311, 1, 1, 1, 34, 359, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 7.5000, 90.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(312, 1, 1, 1, 35, 360, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 4.8000, 24.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(313, 1, 1, 1, 35, 363, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 4.8000, 52.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(314, 1, 1, 1, 35, 361, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 4.8000, 57.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(315, 1, 1, 1, 36, 364, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 4.0000, 56.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(316, 1, 1, 1, 36, 368, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 4.0000, 36.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(317, 1, 1, 1, 36, 365, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 4.0000, 20.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(318, 1, 1, 1, 36, 369, NULL, 'adjust_in', 24.0000, 0.0000, 24.0000, 0.0000, 24.0000, 4.0000, 96.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(319, 1, 1, 1, 36, 366, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 4.0000, 16.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(320, 1, 1, 1, 36, 367, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 4.0000, 16.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(321, 1, 1, 1, 36, 371, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 4.0000, 32.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(322, 1, 1, 1, 37, 376, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 4.8000, 96.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(323, 1, 1, 1, 37, 372, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 4.8000, 81.6000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(324, 1, 1, 1, 37, 377, NULL, 'adjust_in', 6.0000, 0.0000, 6.0000, 0.0000, 6.0000, 4.8000, 28.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(325, 1, 1, 1, 37, 373, NULL, 'adjust_in', 11.0000, 0.0000, 11.0000, 0.0000, 11.0000, 4.8000, 52.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(326, 1, 1, 1, 37, 378, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 4.8000, 91.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(327, 1, 1, 1, 37, 374, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 4.8000, 72.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(328, 1, 1, 1, 37, 375, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 4.8000, 24.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(329, 1, 1, 1, 38, 380, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 6.2000, 74.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(330, 1, 1, 1, 38, 383, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 6.2000, 130.2000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(331, 1, 1, 1, 38, 381, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 6.2000, 136.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(332, 1, 1, 1, 38, 384, NULL, 'adjust_in', 25.0000, 0.0000, 25.0000, 0.0000, 25.0000, 6.2000, 155.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(333, 1, 1, 1, 38, 382, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 6.2000, 136.4000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(334, 1, 1, 1, 38, 385, NULL, 'adjust_in', 14.0000, 0.0000, 14.0000, 0.0000, 14.0000, 6.2000, 86.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(335, 1, 1, 1, 39, 390, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 5.5000, 55.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(336, 1, 1, 1, 39, 391, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 5.5000, 148.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(337, 1, 1, 1, 39, 387, NULL, 'adjust_in', 17.0000, 0.0000, 17.0000, 0.0000, 17.0000, 5.5000, 93.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(338, 1, 1, 1, 39, 392, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 5.5000, 88.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(339, 1, 1, 1, 39, 388, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 5.5000, 66.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(340, 1, 1, 1, 39, 393, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 5.5000, 88.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(341, 1, 1, 1, 39, 389, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 5.5000, 165.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:31'),
(342, 1, 1, 1, 40, 394, NULL, 'adjust_in', 22.0000, 0.0000, 22.0000, 0.0000, 22.0000, 21.0000, 462.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(343, 1, 1, 1, 40, 397, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 21.0000, 147.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(344, 1, 1, 1, 40, 398, NULL, 'adjust_in', 8.0000, 0.0000, 8.0000, 0.0000, 8.0000, 21.0000, 168.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(345, 1, 1, 1, 40, 396, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 21.0000, 567.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(346, 1, 1, 1, 40, 399, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 21.0000, 483.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(347, 1, 1, 1, 41, 403, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 16.5000, 66.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(348, 1, 1, 1, 41, 400, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 16.5000, 115.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(349, 1, 1, 1, 41, 406, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 16.5000, 445.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(350, 1, 1, 1, 41, 404, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 16.5000, 478.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(351, 1, 1, 1, 41, 401, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 16.5000, 214.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(352, 1, 1, 1, 41, 405, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 16.5000, 264.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(353, 1, 1, 1, 41, 402, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 16.5000, 429.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(354, 1, 1, 1, 41, 408, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 16.5000, 495.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(355, 1, 1, 1, 42, 412, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 8.5000, 153.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(356, 1, 1, 1, 42, 409, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 8.5000, 195.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(357, 1, 1, 1, 42, 413, NULL, 'adjust_in', 12.0000, 0.0000, 12.0000, 0.0000, 12.0000, 8.5000, 102.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(358, 1, 1, 1, 42, 410, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 8.5000, 170.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(359, 1, 1, 1, 42, 414, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 8.5000, 85.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(360, 1, 1, 1, 43, 415, NULL, 'adjust_in', 7.0000, 0.0000, 7.0000, 0.0000, 7.0000, 15.0000, 105.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(361, 1, 1, 1, 43, 418, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 15.0000, 315.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(362, 1, 1, 1, 43, 421, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 15.0000, 345.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(363, 1, 1, 1, 43, 416, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 15.0000, 225.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(364, 1, 1, 1, 43, 419, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 15.0000, 300.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(365, 1, 1, 1, 43, 422, NULL, 'adjust_in', 9.0000, 0.0000, 9.0000, 0.0000, 9.0000, 15.0000, 135.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(366, 1, 1, 1, 43, 417, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 15.0000, 60.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(367, 1, 1, 1, 43, 420, NULL, 'adjust_in', 4.0000, 0.0000, 4.0000, 0.0000, 4.0000, 15.0000, 60.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(368, 1, 1, 1, 45, 430, NULL, 'adjust_in', 13.0000, 0.0000, 13.0000, 0.0000, 13.0000, 11.0000, 143.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(369, 1, 1, 1, 45, 433, NULL, 'adjust_in', 29.0000, 0.0000, 29.0000, 0.0000, 29.0000, 11.0000, 319.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(370, 1, 1, 1, 45, 434, NULL, 'adjust_in', 30.0000, 0.0000, 30.0000, 0.0000, 30.0000, 11.0000, 330.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(371, 1, 1, 1, 45, 432, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 11.0000, 198.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(372, 1, 1, 1, 45, 435, NULL, 'adjust_in', 21.0000, 0.0000, 21.0000, 0.0000, 21.0000, 11.0000, 231.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(373, 1, 1, 1, 46, 437, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 5.0000, 75.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(374, 1, 1, 1, 46, 436, NULL, 'adjust_in', 20.0000, 0.0000, 20.0000, 0.0000, 20.0000, 5.0000, 100.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(375, 1, 1, 1, 47, 439, NULL, 'adjust_in', 5.0000, 0.0000, 5.0000, 0.0000, 5.0000, 18.0000, 90.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(376, 1, 1, 1, 47, 438, NULL, 'adjust_in', 15.0000, 0.0000, 15.0000, 0.0000, 15.0000, 18.0000, 270.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(377, 1, 1, 1, 48, 440, NULL, 'adjust_in', 10.0000, 0.0000, 10.0000, 0.0000, 10.0000, 3.8000, 38.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(378, 1, 1, 1, 48, 442, NULL, 'adjust_in', 16.0000, 0.0000, 16.0000, 0.0000, 16.0000, 3.8000, 60.8000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(379, 1, 1, 1, 49, 443, NULL, 'adjust_in', 19.0000, 0.0000, 19.0000, 0.0000, 19.0000, 14.5000, 275.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(380, 1, 1, 1, 49, 444, NULL, 'adjust_in', 23.0000, 0.0000, 23.0000, 0.0000, 23.0000, 14.5000, 333.5000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(381, 1, 1, 1, 49, 445, NULL, 'adjust_in', 18.0000, 0.0000, 18.0000, 0.0000, 18.0000, 14.5000, 261.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(382, 1, 1, 1, 50, 446, NULL, 'adjust_in', 27.0000, 0.0000, 27.0000, 0.0000, 27.0000, 28.0000, 756.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(383, 1, 1, 1, 50, 447, NULL, 'adjust_in', 26.0000, 0.0000, 26.0000, 0.0000, 26.0000, 28.0000, 728.0000, 'opening', NULL, 'OPENING', 'Opening stock (clothing seed)', 1, '2026-09-23 13:36:32'),
(385, 1, 1, 1, 33, NULL, NULL, 'receive', 1.0000, 0.0000, 1.0000, 0.0000, 1.0000, 5.2000, 5.2000, 'goods_receipt', 1, 'GRN-00001', NULL, 1, '2026-09-23 16:16:09'),
(386, 1, 1, 1, 38, NULL, NULL, 'receive', 1.0000, 0.0000, 1.0000, 0.0000, 1.0000, 6.2000, 6.2000, 'goods_receipt', 1, 'GRN-00001', NULL, 1, '2026-09-23 16:16:09'),
(387, 1, 1, 1, 6, NULL, NULL, 'receive', 1.0000, 0.0000, 1.0000, 0.0000, 1.0000, 9.8000, 9.8000, 'goods_receipt', 1, 'GRN-00001', NULL, 1, '2026-09-23 16:16:09');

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

--
-- Dumping data for table `journal_entries`
--

INSERT INTO `journal_entries` (`id`, `company_id`, `branch_id`, `entry_no`, `entry_date`, `reference_type`, `reference_id`, `reference_no`, `memo`, `status`, `total_debit`, `total_credit`, `posted_by`, `posted_at`, `reversed_by_id`, `created_by`, `created_at`, `updated_at`) VALUES
(2, 1, 1, 'JE-00359', '2026-09-23', 'purchase_invoice', 1, 'PI-00001', 'Purchase invoice PI-00001', 'posted', 21.2000, 21.2000, 1, '2026-09-23 16:16:09', NULL, 1, '2026-09-23 16:16:09', '2026-09-23 16:16:09');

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

--
-- Dumping data for table `journal_lines`
--

INSERT INTO `journal_lines` (`id`, `journal_entry_id`, `account_id`, `description`, `debit`, `credit`) VALUES
(5, 2, 4, 'Purchase invoice PI-00001', 21.2000, 0.0000),
(6, 2, 5, 'Purchase invoice PI-00001', 0.0000, 21.2000);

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
  `order_date` date NOT NULL,
  `priority` enum('routine','urgent') NOT NULL DEFAULT 'routine',
  `status` varchar(30) NOT NULL DEFAULT 'ordered',
  `notes` text DEFAULT NULL,
  `total_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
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
  `status` varchar(30) NOT NULL DEFAULT 'ordered',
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
(4, 'daha', '192.145.174.62', 1, '2026-09-15 02:28:03'),
(5, 'abdquadir', '192.145.174.62', 0, '2026-09-15 05:37:31'),
(6, 'abduqadir', '192.145.174.62', 1, '2026-09-15 05:38:10'),
(7, 'abduqadir', '192.145.175.94', 1, '2026-09-15 05:51:15'),
(8, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:22:43'),
(9, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:22:55'),
(10, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:22:57'),
(11, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:23:10'),
(12, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:23:38'),
(13, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:24:12'),
(14, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:24:47'),
(15, 'daha', '192.145.174.56', 0, '2026-09-15 06:24:58'),
(16, 'daha', '192.145.174.56', 0, '2026-09-15 06:25:15'),
(17, 'daha', '192.145.174.56', 0, '2026-09-15 06:25:50'),
(18, 'abdirahman', '192.145.174.56', 0, '2026-09-15 06:26:05'),
(19, 'daha', '192.145.174.56', 0, '2026-09-15 06:26:30'),
(20, 'daha', '192.145.174.62', 1, '2026-09-15 06:27:56'),
(21, 'daha', '192.145.174.56', 0, '2026-09-15 06:28:24'),
(22, 'daha', '192.145.174.62', 1, '2026-09-15 06:59:08'),
(23, 'daha', '192.145.174.62', 0, '2026-09-15 07:58:15'),
(24, 'daha', '192.145.174.62', 0, '2026-09-15 07:58:27'),
(25, 'daha', '192.145.174.62', 1, '2026-09-15 07:58:38'),
(26, 'sayidali', '192.145.175.162', 1, '2026-09-15 09:56:05'),
(27, 'abduqadir', '192.145.174.142', 1, '2026-09-15 10:10:09'),
(28, 'abdirahman', '192.145.174.56', 0, '2026-09-15 10:11:10'),
(29, 'abdirahman', '192.145.174.56', 0, '2026-09-15 10:11:36'),
(30, 'abdirahman', '192.145.174.56', 0, '2026-09-15 10:11:47'),
(31, 'abdirahman', '192.145.174.56', 1, '2026-09-15 10:21:52'),
(32, 'abdirahman', '192.145.174.56', 1, '2026-09-15 10:23:16'),
(33, 'abduqadir', '192.145.174.142', 1, '2026-09-15 10:32:28'),
(34, 'abdirahman', '192.145.174.56', 1, '2026-09-15 11:24:32'),
(35, 'abduqadir', '192.145.174.142', 1, '2026-09-15 13:06:18'),
(36, 'daha', '192.145.175.104', 0, '2026-09-15 15:07:52'),
(37, 'daha', '192.145.175.104', 1, '2026-09-15 15:07:55'),
(38, 'abduqadir', '192.145.174.142', 0, '2026-09-15 15:34:34'),
(39, 'abduqadir', '192.145.174.142', 0, '2026-09-15 15:34:57'),
(40, 'abduqadir', '192.145.174.142', 0, '2026-09-15 15:35:01'),
(41, 'abduqadir', '192.145.174.142', 0, '2026-09-15 15:36:18'),
(42, 'abduqadir', '192.145.174.142', 1, '2026-09-15 15:36:41'),
(43, 'abduqadir', '192.145.174.142', 0, '2026-09-15 18:33:45'),
(44, 'abduqadir', '192.145.174.142', 0, '2026-09-15 18:33:49'),
(45, 'abduqadir', '192.145.174.142', 1, '2026-09-15 18:34:02'),
(46, 'daha', '192.145.174.166', 1, '2026-09-15 21:06:11'),
(47, 'abduqadir', '192.145.174.215', 1, '2026-09-16 10:23:52'),
(48, 'abduqadir', '192.145.175.213', 1, '2026-09-17 04:24:03'),
(49, 'abduqadir', '192.145.175.213', 1, '2026-09-17 06:30:14'),
(50, 'daha', '192.145.174.241', 1, '2026-09-17 06:41:25'),
(51, 'daha', '192.145.174.241', 1, '2026-09-17 06:41:26'),
(52, 'daha', '192.145.175.167', 1, '2026-09-17 07:14:55'),
(53, 'abduqadir', '192.145.170.104', 1, '2026-09-17 07:52:40'),
(54, 'abduqadir', '192.145.175.213', 1, '2026-09-17 09:58:39'),
(55, 'abduqadir', '192.145.175.213', 1, '2026-09-17 11:28:38'),
(56, 'abduqadir', '192.145.170.104', 1, '2026-09-17 11:31:17'),
(57, 'daha', '192.145.170.178', 1, '2026-09-17 12:39:33'),
(58, 'abdirahman', '192.145.170.104', 1, '2026-09-17 12:59:22'),
(59, 'daha', '192.145.175.195', 0, '2026-09-17 15:28:02'),
(60, 'daha', '192.145.175.195', 1, '2026-09-17 15:28:06'),
(61, 'daha', '192.145.175.195', 1, '2026-09-17 17:48:26'),
(62, 'abduqadir', '192.145.174.57', 1, '2026-09-18 08:12:09'),
(63, 'daha', '192.145.174.171', 1, '2026-09-18 11:22:54'),
(64, 'daha', '192.145.174.168', 1, '2026-09-18 12:23:07'),
(65, 'abdulqadir', '192.145.174.57', 0, '2026-09-18 13:37:12'),
(66, 'abduqadir', '192.145.174.57', 1, '2026-09-18 13:37:54'),
(67, 'daha', '192.145.174.168', 1, '2026-09-18 13:54:01'),
(68, 'daha', '192.145.174.168', 1, '2026-09-18 14:56:20'),
(69, 'abduqadir', '192.145.175.190', 1, '2026-09-18 18:55:06'),
(70, 'abduqadir', '192.145.175.190', 1, '2026-09-19 05:04:24'),
(71, 'abduqadir', '192.145.175.190', 1, '2026-09-19 09:58:33'),
(72, 'abduqadir', '192.145.175.190', 1, '2026-09-19 14:21:29'),
(73, 'daha', '192.145.170.174', 1, '2026-09-19 15:31:06'),
(74, 'daha', '192.145.175.167', 1, '2026-09-19 18:54:03'),
(75, 'abduqadir', '192.145.175.190', 1, '2026-09-19 19:18:32'),
(76, 'abduqadir', '192.145.175.190', 1, '2026-09-19 20:02:53'),
(77, 'abduqadir', '192.145.175.154', 1, '2026-09-20 04:57:59'),
(78, 'daha', '192.145.170.174', 1, '2026-09-20 09:23:25'),
(79, 'daha', '192.145.170.174', 1, '2026-09-20 09:23:48'),
(80, 'abduqadir', '192.145.174.243', 1, '2026-09-20 12:58:57'),
(81, 'daha', '192.145.170.105', 1, '2026-09-20 17:13:56'),
(82, 'daha', '192.145.174.171', 1, '2026-09-20 19:20:30'),
(83, 'abduqadir', '192.145.175.136', 1, '2026-09-21 04:47:41'),
(84, 'daha', '192.145.175.94', 1, '2026-09-21 05:12:42'),
(85, 'daha', '192.145.175.94', 1, '2026-09-21 05:48:26'),
(86, 'Sayidali', '192.145.175.95', 1, '2026-09-21 07:36:43'),
(87, 'Sayidali', '192.145.175.95', 1, '2026-09-21 07:37:13'),
(88, 'sayidali', '192.145.175.95', 1, '2026-09-21 07:37:38'),
(89, 'sayidali', '192.145.175.95', 1, '2026-09-21 07:37:43'),
(90, 'sayidali', '192.145.175.95', 1, '2026-09-21 07:38:18'),
(91, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:06:03'),
(92, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:06:07'),
(93, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:06:08'),
(94, 'daha', '192.145.175.204', 1, '2026-09-21 08:10:37'),
(95, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:18:51'),
(96, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:18:54'),
(97, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:18:57'),
(98, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:18:58'),
(99, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:19:06'),
(100, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:19:08'),
(101, 'sayidali', '192.145.174.57', 1, '2026-09-21 08:19:34'),
(102, 'daha', '192.145.175.33', 1, '2026-09-21 08:20:38'),
(103, 'moeguire', '192.145.174.57', 1, '2026-09-21 08:31:06'),
(104, 'sayidali', '192.145.175.190', 1, '2026-09-21 08:33:10'),
(105, 'moeguire', '192.145.174.57', 1, '2026-09-21 08:33:35'),
(106, 'abdirahman', '192.145.175.193', 1, '2026-09-21 10:39:05'),
(107, 'moeguire', '192.145.175.193', 1, '2026-09-21 10:40:55'),
(108, 'abduqadir', '192.145.175.101', 1, '2026-09-21 11:32:32'),
(109, 'abduqadir', '192.145.174.234', 1, '2026-09-22 05:27:03'),
(110, 'abdirahman', '192.145.174.234', 1, '2026-09-22 06:17:37'),
(111, 'moeguire', '192.145.174.234', 1, '2026-09-22 06:17:59'),
(112, 'daha', '192.145.175.204', 1, '2026-09-22 06:18:10'),
(113, 'moeguire', '192.145.174.234', 1, '2026-09-22 07:12:30'),
(114, 'cumarfaaruuq2030@gmail.com', '120.140.40.75', 0, '2026-09-22 08:20:47'),
(115, 'daha', '192.145.170.176', 1, '2026-09-22 08:40:06'),
(116, 'moeguire', '192.145.174.204', 1, '2026-09-22 10:09:01'),
(117, 'Cumar', '210.48.219.31', 1, '2026-09-22 10:45:55'),
(118, 'abduqadir', '192.145.174.32', 1, '2026-09-22 14:20:17'),
(119, 'daha', '::1', 1, '2026-09-23 12:30:57'),
(120, '_apicheck', '::1', 1, '2026-09-23 15:43:44'),
(121, '_apicheck', '::1', 1, '2026-09-23 15:43:57'),
(122, '_expirycheck', '::1', 1, '2026-09-23 16:32:15'),
(123, '_expirycheck', '::1', 1, '2026-09-23 16:32:32'),
(124, '_unitcheck', '::1', 1, '2026-09-23 16:54:14'),
(125, '_dashprobe', '::1', 1, '2026-09-23 17:48:55'),
(126, '_dashprobe', '::1', 1, '2026-09-23 17:50:49'),
(127, '_dashprobe', '::1', 1, '2026-09-23 17:52:21'),
(128, '_reportprobe', '::1', 1, '2026-09-23 18:16:22'),
(129, '_reportprobe', '::1', 1, '2026-09-23 18:17:29'),
(130, '_reportprobe', '::1', 1, '2026-09-23 18:17:43'),
(131, '_reportprobe', '::1', 1, '2026-09-23 18:18:07'),
(132, '_cashprobe', '::1', 1, '2026-09-23 18:18:09'),
(133, 'daha', '::1', 1, '2026-09-24 15:29:02'),
(134, 'daha', '::1', 1, '2026-09-25 14:08:24'),
(135, 'daha', '::1', 1, '2026-09-25 16:10:56');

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

--
-- Dumping data for table `money_accounts`
--

INSERT INTO `money_accounts` (`id`, `company_id`, `branch_id`, `name`, `code`, `account_type`, `provider`, `account_no`, `holder_name`, `gl_account_id`, `opening_balance`, `opening_date`, `is_active`, `notes`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'EVC Plus HQ', 'MAC-00001', 'mobile', 'EVC Plus', '619657224', 'Abu-Hurera', 13, 0.0000, '2026-09-14', 1, NULL, 1, '2026-09-14 17:59:12', '2026-09-14 18:59:48'),
(2, 1, 1, 'Merchant  EVC Plus', 'MAC-00002', 'mobile', 'EVC Plus', '712875', 'Abu-hurera Trading Co.', 13, 0.0000, '2026-09-14', 1, NULL, 1, '2026-09-14 18:47:30', '2026-09-14 19:00:59'),
(3, 1, 1, 'E-Dahab', 'MAC-00003', 'mobile', 'Dahabshiil', '628884518', 'Abu-hurera Trading Co.', 19, 0.0000, '2026-09-14', 1, NULL, 1, '2026-09-14 18:53:01', '2026-09-14 18:53:01'),
(4, 1, 1, 'Merchant E-Dahab', 'MAC-00004', 'mobile', 'E-Dahab', '078319', 'Abu-hurera Trading Co.', 21, 0.0000, '2026-09-14', 1, NULL, 1, '2026-09-14 18:54:02', '2026-09-14 18:54:02'),
(5, 1, 1, 'Cash on Hand', 'MAC-00005', 'cash', 'Abahurera', NULL, 'Abu-hurera Trading Co.', 1, 0.0000, '2026-09-22', 1, NULL, 1, '2026-09-22 19:53:53', '2026-09-22 19:53:53');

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

--
-- Dumping data for table `notifications`
--

INSERT INTO `notifications` (`id`, `company_id`, `user_id`, `n_type`, `title`, `message`, `reference_type`, `reference_id`, `is_read`, `created_at`) VALUES
(1, 1, NULL, 'low_stock', 'Low stock: Men Classic Crew Neck T-Shirt', 'TSH-001 at Main Warehouse — qty 5.0000', 'product', 1, 0, '2026-09-23 13:36:33'),
(2, 1, NULL, 'low_stock', 'Low stock: Men Polo Shirt', 'TSH-002 at Main Warehouse — qty 4.0000', 'product', 2, 0, '2026-09-23 13:36:33'),
(3, 1, NULL, 'low_stock', 'Low stock: Men Oxford Long Sleeve Shirt', 'SHT-001 at Main Warehouse — qty 4.0000', 'product', 3, 0, '2026-09-23 13:36:33'),
(4, 1, NULL, 'low_stock', 'Low stock: Men Slim Fit Jeans', 'JNS-001 at Main Warehouse — qty 4.0000', 'product', 5, 0, '2026-09-23 13:36:33'),
(5, 1, NULL, 'low_stock', 'Low stock: Men Chino Trousers', 'TRS-001 at Main Warehouse — qty 4.0000', 'product', 6, 0, '2026-09-23 13:36:33'),
(6, 1, NULL, 'low_stock', 'Low stock: Men Fleece Hoodie', 'JKT-003 at Main Warehouse — qty 4.0000', 'product', 10, 0, '2026-09-23 13:36:33'),
(7, 1, NULL, 'low_stock', 'Low stock: Men Underwear 2-Pack', 'MEN-001 at Main Warehouse — qty 7.0000', 'product', 16, 0, '2026-09-23 13:36:33'),
(8, 1, NULL, 'low_stock', 'Low stock: Women Hijab', 'HJB-001 at Main Warehouse — qty 8.0000', 'product', 20, 0, '2026-09-23 13:36:33'),
(9, 1, NULL, 'low_stock', 'Low stock: Women Sports Leggings', 'SPORT-002 at Main Warehouse — qty 5.0000', 'product', 28, 0, '2026-09-23 13:36:33'),
(10, 1, NULL, 'low_stock', 'Low stock: Kids Boys T-Shirt 2-Pack', 'BOY-001 at Main Warehouse — qty 4.0000', 'product', 33, 0, '2026-09-23 13:36:33'),
(11, 1, NULL, 'low_stock', 'Low stock: Kids Baby Romper', 'BBY-001 at Main Warehouse — qty 5.0000', 'product', 35, 0, '2026-09-23 13:36:33'),
(12, 1, NULL, 'low_stock', 'Low stock: Kids School Uniform Shirt', 'SCH-001 at Main Warehouse — qty 5.0000', 'product', 36, 0, '2026-09-23 13:36:33'),
(13, 1, NULL, 'low_stock', 'Low stock: Kids School Trousers', 'SCH-002 at Main Warehouse — qty 5.0000', 'product', 37, 0, '2026-09-23 13:36:33'),
(14, 1, NULL, 'low_stock', 'Low stock: Men Casual Sneakers', 'SNK-001 at Main Warehouse — qty 4.0000', 'product', 41, 1, '2026-09-23 13:36:33'),
(15, 1, NULL, 'po_approved', 'PO approved', 'PO-00001 is ready to receive', 'purchase_order', 1, 0, '2026-09-23 16:16:09'),
(16, 1, NULL, 'low_stock', 'Low stock: Kids Fleece Hoodie', 'BOY-002 at Main Warehouse — qty 1.0000', 'product', 38, 0, '2026-09-23 16:16:46'),
(17, 1, NULL, 'bill_unpaid', 'Unpaid bill: PI-00001', 'Mogadishu Fabric Market — balance 21.20 due 2026-10-07', 'purchase_invoice', 1, 0, '2026-09-23 16:16:46'),
(18, 1, NULL, 'low_stock', 'Low stock: Men Classic Crew Neck T-Shirt', 'TSH-001 at Main Warehouse — qty 5.0000', 'product', 1, 0, '2026-09-24 13:37:12'),
(19, 1, NULL, 'low_stock', 'Low stock: Men Polo Shirt', 'TSH-002 at Main Warehouse — qty 4.0000', 'product', 2, 0, '2026-09-24 13:37:12'),
(20, 1, NULL, 'low_stock', 'Low stock: Men Oxford Long Sleeve Shirt', 'SHT-001 at Main Warehouse — qty 4.0000', 'product', 3, 0, '2026-09-24 13:37:12'),
(21, 1, NULL, 'low_stock', 'Low stock: Men Slim Fit Jeans', 'JNS-001 at Main Warehouse — qty 4.0000', 'product', 5, 0, '2026-09-24 13:37:12'),
(22, 1, NULL, 'low_stock', 'Low stock: Men Chino Trousers', 'TRS-001 at Main Warehouse — qty 1.0000', 'product', 6, 0, '2026-09-24 13:37:12'),
(23, 1, NULL, 'low_stock', 'Low stock: Men Fleece Hoodie', 'JKT-003 at Main Warehouse — qty 4.0000', 'product', 10, 0, '2026-09-24 13:37:12'),
(24, 1, NULL, 'low_stock', 'Low stock: Men Underwear 2-Pack', 'MEN-001 at Main Warehouse — qty 7.0000', 'product', 16, 0, '2026-09-24 13:37:12'),
(25, 1, NULL, 'low_stock', 'Low stock: Women Hijab', 'HJB-001 at Main Warehouse — qty 8.0000', 'product', 20, 0, '2026-09-24 13:37:12'),
(26, 1, NULL, 'low_stock', 'Low stock: Women Sports Leggings', 'SPORT-002 at Main Warehouse — qty 5.0000', 'product', 28, 0, '2026-09-24 13:37:12'),
(27, 1, NULL, 'low_stock', 'Low stock: Kids Boys T-Shirt 2-Pack', 'BOY-001 at Main Warehouse — qty 1.0000', 'product', 33, 0, '2026-09-24 13:37:12'),
(28, 1, NULL, 'low_stock', 'Low stock: Kids Baby Romper', 'BBY-001 at Main Warehouse — qty 5.0000', 'product', 35, 0, '2026-09-24 13:37:12'),
(29, 1, NULL, 'low_stock', 'Low stock: Kids School Uniform Shirt', 'SCH-001 at Main Warehouse — qty 5.0000', 'product', 36, 0, '2026-09-24 13:37:12'),
(30, 1, NULL, 'low_stock', 'Low stock: Kids School Trousers', 'SCH-002 at Main Warehouse — qty 5.0000', 'product', 37, 0, '2026-09-24 13:37:12'),
(31, 1, NULL, 'low_stock', 'Low stock: Men Casual Sneakers', 'SNK-001 at Main Warehouse — qty 4.0000', 'product', 41, 0, '2026-09-24 13:37:12'),
(32, 1, NULL, 'low_stock', 'Low stock: Kids Fleece Hoodie', 'BOY-002 at Main Warehouse — qty 1.0000', 'product', 38, 0, '2026-09-24 16:48:47'),
(33, 1, NULL, 'bill_unpaid', 'Unpaid bill: PI-00001', 'Mogadishu Fabric Market — balance 21.20 due 2026-10-07', 'purchase_invoice', 1, 0, '2026-09-24 16:48:47'),
(34, 1, NULL, 'low_stock', 'Low stock: Men Classic Crew Neck T-Shirt', 'TSH-001 at Main Warehouse — qty 5.0000', 'product', 1, 0, '2026-09-25 14:08:25'),
(35, 1, NULL, 'low_stock', 'Low stock: Men Polo Shirt', 'TSH-002 at Main Warehouse — qty 4.0000', 'product', 2, 0, '2026-09-25 14:08:25'),
(36, 1, NULL, 'low_stock', 'Low stock: Men Oxford Long Sleeve Shirt', 'SHT-001 at Main Warehouse — qty 4.0000', 'product', 3, 0, '2026-09-25 14:08:25'),
(37, 1, NULL, 'low_stock', 'Low stock: Men Slim Fit Jeans', 'JNS-001 at Main Warehouse — qty 4.0000', 'product', 5, 0, '2026-09-25 14:08:25'),
(38, 1, NULL, 'low_stock', 'Low stock: Men Chino Trousers', 'TRS-001 at Main Warehouse — qty 1.0000', 'product', 6, 0, '2026-09-25 14:08:25'),
(39, 1, NULL, 'low_stock', 'Low stock: Men Fleece Hoodie', 'JKT-003 at Main Warehouse — qty 4.0000', 'product', 10, 0, '2026-09-25 14:08:25'),
(40, 1, NULL, 'low_stock', 'Low stock: Men Underwear 2-Pack', 'MEN-001 at Main Warehouse — qty 7.0000', 'product', 16, 0, '2026-09-25 14:08:25'),
(41, 1, NULL, 'low_stock', 'Low stock: Women Hijab', 'HJB-001 at Main Warehouse — qty 8.0000', 'product', 20, 0, '2026-09-25 14:08:25'),
(42, 1, NULL, 'low_stock', 'Low stock: Women Sports Leggings', 'SPORT-002 at Main Warehouse — qty 5.0000', 'product', 28, 0, '2026-09-25 14:08:25'),
(43, 1, NULL, 'low_stock', 'Low stock: Kids Boys T-Shirt 2-Pack', 'BOY-001 at Main Warehouse — qty 1.0000', 'product', 33, 0, '2026-09-25 14:08:25'),
(44, 1, NULL, 'low_stock', 'Low stock: Kids Baby Romper', 'BBY-001 at Main Warehouse — qty 5.0000', 'product', 35, 0, '2026-09-25 14:08:25'),
(45, 1, NULL, 'low_stock', 'Low stock: Kids School Uniform Shirt', 'SCH-001 at Main Warehouse — qty 5.0000', 'product', 36, 0, '2026-09-25 14:08:25'),
(46, 1, NULL, 'low_stock', 'Low stock: Kids School Trousers', 'SCH-002 at Main Warehouse — qty 5.0000', 'product', 37, 0, '2026-09-25 14:08:25'),
(47, 1, NULL, 'low_stock', 'Low stock: Men Casual Sneakers', 'SNK-001 at Main Warehouse — qty 4.0000', 'product', 41, 0, '2026-09-25 14:08:25'),
(48, 1, NULL, 'low_stock', 'Low stock: Kids Fleece Hoodie', 'BOY-002 at Main Warehouse — qty 1.0000', 'product', 38, 0, '2026-09-25 16:49:02'),
(49, 1, NULL, 'bill_unpaid', 'Unpaid bill: PI-00001', 'Mogadishu Fabric Market — balance 21.20 due 2026-10-07', 'purchase_invoice', 1, 0, '2026-09-25 16:49:02');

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

--
-- Dumping data for table `password_resets`
--

INSERT INTO `password_resets` (`id`, `user_id`, `email`, `code_hash`, `expires_at`, `used_at`, `attempts`, `created_at`) VALUES
(1, 2, 'yaziidmursal1213@gmail.com', '$2y$10$jq28X//pmNhVy81XWuSO.OS1SpFNdy9lackql0v8rf4k28ZblNLPW', '2026-09-15 10:30:45', NULL, 0, '2026-09-15 10:15:45'),
(2, 2, 'yaziidmursal1213@gmail.com', '$2y$10$S/fcsdLPxhX6kJ4F4vSnr.2ZGjwI6tXV1JWI7OYkQSGVPOYE7fOzy', '2026-09-15 10:32:16', NULL, 0, '2026-09-15 10:17:16'),
(3, 2, 'yaziidmursal1213@gmail.com', '$2y$10$RjEiyrsK2QnyNeGbsU5WoeRixmMULsTJhi4VexzOR8k99XLMbCwze', '2026-09-15 10:34:15', NULL, 0, '2026-09-15 10:19:15'),
(4, 2, 'yaziidmursal1213@gmail.com', '$2y$10$2XfybL3/eTW931WvYivb3.8LxsZUe37Mah22OAmzkxVNJhDzYPsqC', '2026-09-15 10:35:33', '2026-09-15 10:21:40', 1, '2026-09-15 10:20:33');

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
  `document_no` varchar(40) DEFAULT NULL,
  `document_type` enum('passport','national_id') DEFAULT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `registered_at` datetime NOT NULL DEFAULT current_timestamp(),
  `notes` varchar(255) DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `patients`
--

INSERT INTO `patients` (`id`, `company_id`, `customer_id`, `mrn`, `full_name`, `phone`, `gender`, `date_of_birth`, `blood_group`, `address`, `city`, `emergency_contact_name`, `emergency_contact_phone`, `document_no`, `document_type`, `status`, `registered_at`, `notes`, `created_by`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, 150, 'MRN-00001', 'ali abdi', '615018189', 'male', '2026-09-24', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'active', '2026-09-25 16:41:19', NULL, 1, '2026-09-25 16:41:19', '2026-09-25 16:41:19', NULL);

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
(285, 'reports.tab.finance', 'Reports tab finance', 'reports', '2026-09-22 05:27:03'),
(286, 'reports.tab.customers', 'Reports tab customers', 'reports', '2026-09-22 05:27:03'),
(287, 'reports.tab.suppliers', 'Reports tab suppliers', 'reports', '2026-09-22 05:27:03'),
(288, 'reports.tab.medicines', 'Reports tab medicines', 'reports', '2026-09-22 05:27:03'),
(289, 'reports.tab.audit', 'Reports tab audit', 'reports', '2026-09-22 05:27:03'),
(290, 'reports.tab.tax', 'Reports tab tax', 'reports', '2026-09-22 05:27:03'),
(291, 'reports.item.current_stock', 'Reports item current stock', 'reports', '2026-09-22 05:27:03'),
(292, 'reports.item.stock_valuation', 'Reports item stock valuation', 'reports', '2026-09-22 05:27:03'),
(293, 'reports.item.stock_movement_summary', 'Reports item stock movement summary', 'reports', '2026-09-22 05:27:03'),
(294, 'reports.item.batch_stock', 'Reports item batch stock', 'reports', '2026-09-22 05:27:03'),
(295, 'reports.item.out_of_stock', 'Reports item out of stock', 'reports', '2026-09-22 05:27:03'),
(296, 'reports.item.medicine_list', 'Reports item medicine list', 'reports', '2026-09-22 05:27:03'),
(297, 'reports.item.expiry_analysis', 'Reports item expiry analysis', 'reports', '2026-09-22 05:27:03'),
(298, 'reports.item.gross_profit', 'Reports item gross profit', 'reports', '2026-09-22 05:27:03'),
(299, 'reports.item.payments_all', 'Reports item payments all', 'reports', '2026-09-22 05:27:03'),
(300, 'reports.item.customer_balance', 'Reports item customer balance', 'reports', '2026-09-22 05:27:03'),
(301, 'reports.item.supplier_list', 'Reports item supplier list', 'reports', '2026-09-22 05:27:03'),
(302, 'reports.item.supplier_balance', 'Reports item supplier balance', 'reports', '2026-09-22 05:27:03'),
(303, 'reports.item.supplier_purchase_history', 'Reports item supplier purchase history', 'reports', '2026-09-22 05:27:03'),
(304, 'reports.item.stock_audit', 'Reports item stock audit', 'reports', '2026-09-22 05:27:03'),
(305, 'reports.item.sales_audit', 'Reports item sales audit', 'reports', '2026-09-22 05:27:03'),
(306, 'reports.item.purchase_audit', 'Reports item purchase audit', 'reports', '2026-09-22 05:27:03'),
(307, 'reports.item.payment_audit', 'Reports item payment audit', 'reports', '2026-09-22 05:27:03'),
(308, 'reports.item.tax_transactions', 'Reports item tax transactions', 'reports', '2026-09-22 05:27:03'),
(309, 'inventory.tab.variants', 'Inventory tab: Size / colour', 'inventory', '2026-09-23 13:15:54'),
(310, 'reports.tab.products', 'Reports tab: Products / Dharka', 'reports', '2026-09-23 13:15:54'),
(311, 'reports.item.product_list', 'Report: Product list / Dharka', 'reports', '2026-09-23 13:15:54'),
(312, 'reports.item.variant_stock', 'Report: Variant stock', 'reports', '2026-09-23 13:15:54'),
(313, 'reports.item.product_by_category', 'Report: Product by category', 'reports', '2026-09-23 13:15:54'),
(314, 'reports.item.product_by_brand', 'Report: Product by brand', 'reports', '2026-09-23 13:15:54'),
(315, 'reports.item.product_by_size', 'Report: Product by size', 'reports', '2026-09-23 13:15:54'),
(316, 'reports.item.product_by_color', 'Report: Product by colour', 'reports', '2026-09-23 13:15:54'),
(317, 'reports.item.sales_by_size', 'Report: Sales by size', 'reports', '2026-09-23 13:15:54'),
(318, 'reports.item.sales_by_color', 'Report: Sales by colour', 'reports', '2026-09-23 13:15:54'),
(319, 'reports.item.sales_by_brand', 'Report: Sales by brand', 'reports', '2026-09-23 13:15:54'),
(320, 'reports.item.profit_by_size', 'Report: Profit by size', 'reports', '2026-09-23 13:15:54'),
(321, 'reports.item.profit_by_color', 'Report: Profit by colour', 'reports', '2026-09-23 13:15:54'),
(322, 'reports.item.profit_by_brand', 'Report: Profit by brand', 'reports', '2026-09-23 13:15:54'),
(323, 'reports.item.profit_by_category', 'Report: Profit by category', 'reports', '2026-09-23 13:15:54'),
(324, 'patients.view', 'View patients', 'patients', '2026-09-25 16:21:40'),
(325, 'patients.create', 'Register patients', 'patients', '2026-09-25 16:21:40'),
(326, 'patients.update', 'Update patients', 'patients', '2026-09-25 16:21:40'),
(327, 'patients.delete', 'Archive patients', 'patients', '2026-09-25 16:21:40'),
(328, 'doctors.view', 'View doctors', 'doctors', '2026-09-25 16:21:40'),
(329, 'doctors.manage', 'Manage doctors', 'doctors', '2026-09-25 16:21:40'),
(330, 'appointments.view', 'View appointments', 'appointments', '2026-09-25 16:21:40'),
(331, 'appointments.manage', 'Manage appointments', 'appointments', '2026-09-25 16:21:40'),
(332, 'visits.view', 'View visits & consultations', 'visits', '2026-09-25 16:21:40'),
(333, 'visits.consult', 'Open consultations', 'visits', '2026-09-25 16:21:40'),
(334, 'prescriptions.view', 'View prescriptions', 'prescriptions', '2026-09-25 16:21:40'),
(335, 'prescriptions.create', 'Write prescriptions', 'prescriptions', '2026-09-25 16:21:40'),
(336, 'pharmacy.view', 'View pharmacy queue', 'pharmacy', '2026-09-25 16:21:40'),
(337, 'pharmacy.dispense', 'Dispense medicines', 'pharmacy', '2026-09-25 16:21:40'),
(338, 'labtests.view', 'View lab tests', 'laboratory', '2026-09-25 16:21:40'),
(339, 'labtests.manage', 'Manage lab test catalog', 'laboratory', '2026-09-25 16:21:40'),
(340, 'laborders.view', 'View lab orders', 'laboratory', '2026-09-25 16:21:40'),
(341, 'laborders.create', 'Create lab orders', 'laboratory', '2026-09-25 16:21:40'),
(342, 'laborders.process', 'Process lab samples & results', 'laboratory', '2026-09-25 16:21:40');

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
  `expiry_date` date DEFAULT NULL,
  `batch_no` varchar(80) DEFAULT NULL,
  `track_batch` tinyint(1) NOT NULL DEFAULT 0,
  `track_serial` tinyint(1) NOT NULL DEFAULT 0,
  `image_path` varchar(255) DEFAULT NULL,
  `status` enum('active','inactive','archived') NOT NULL DEFAULT 'active',
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `archived_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `products`
--

INSERT INTO `products` (`id`, `company_id`, `sku`, `barcode`, `name`, `description`, `product_type`, `variant_mode`, `gender`, `season`, `material`, `category_id`, `brand_id`, `unit_id`, `tax_id`, `cost_price`, `sale_price`, `wholesale_price`, `min_qty`, `max_qty`, `reorder_qty`, `expiry_date`, `batch_no`, `track_batch`, `track_serial`, `image_path`, `status`, `created_by`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, 'TSH-001', 'TSH001', 'Men Classic Crew Neck T-Shirt', 'Men Classic Crew Neck T-Shirt — MEN-TSH', 'stock', 'size_color', 'men', NULL, NULL, 45, 2, 1, 1, 4.2000, 9.5000, 7.6000, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p1-front-cf4ce455.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(2, 1, 'TSH-002', 'TSH002', 'Men Polo Shirt', 'Men Polo Shirt — MEN-TSH', 'stock', 'size_color', 'men', NULL, NULL, 45, 3, 1, 1, 6.8000, 14.9000, 11.9200, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p2-front-71ba61a6.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(3, 1, 'SHT-001', 'SHT001', 'Men Oxford Long Sleeve Shirt', 'Men Oxford Long Sleeve Shirt — MEN-SHT', 'stock', 'size_color', 'men', NULL, NULL, 46, 3, 1, 1, 8.5000, 19.9000, 15.9200, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p3-front-115b0f97.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(4, 1, 'SHT-002', 'SHT002', 'Men Check Casual Shirt', 'Men Check Casual Shirt — MEN-SHT', 'stock', 'size_color', 'men', NULL, NULL, 46, 2, 1, 1, 7.2000, 16.5000, 13.2000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p4-front-116f0330.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(5, 1, 'JNS-001', 'JNS001', 'Men Slim Fit Jeans', 'Men Slim Fit Jeans — MEN-JNS', 'stock', 'size_color', 'men', NULL, NULL, 48, 3, 1, 1, 11.0000, 24.9000, 19.9200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p5-front-86ae50d0.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(6, 1, 'TRS-001', 'TRS001', 'Men Chino Trousers', 'Men Chino Trousers — MEN-TRS', 'stock', 'size_color', 'men', NULL, NULL, 47, 3, 1, 1, 9.8000, 21.9000, 17.5200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p6-front-378e1788.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(7, 1, 'TRS-002', 'TRS002', 'Men Formal Trousers', 'Men Formal Trousers — MEN-TRS', 'stock', 'size_color', 'men', NULL, NULL, 47, 2, 1, 1, 10.5000, 23.5000, 18.8000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p7-front-4c348568.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(8, 1, 'JKT-001', 'JKT001', 'Men Denim Jacket', 'Men Denim Jacket — MEN-JKT', 'stock', 'size_color', 'men', NULL, NULL, 49, 3, 1, 1, 16.0000, 34.9000, 27.9200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p8-front-cbd9e0f0.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(9, 1, 'JKT-002', 'JKT002', 'Men Bomber Jacket', 'Men Bomber Jacket — MEN-JKT', 'stock', 'size_color', 'men', NULL, NULL, 49, 3, 1, 1, 18.5000, 39.9000, 31.9200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p9-front-8cfceaac.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(10, 1, 'JKT-003', 'JKT003', 'Men Fleece Hoodie', 'Men Fleece Hoodie — MEN-JKT', 'stock', 'size_color', 'men', NULL, NULL, 49, 2, 1, 1, 12.0000, 27.5000, 22.0000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p10-front-22b4803b.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(11, 1, 'SUT-001', 'SUT001', 'Men Two-Piece Suit', 'Men Two-Piece Suit — MEN-SUT', 'stock', 'size_color', 'men', NULL, NULL, 50, 3, 37, 1, 45.0000, 99.0000, 79.2000, 2.0000, 12.0000, 2.0000, NULL, NULL, 0, 0, 'products/p11-front-43c98cdf.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(12, 1, 'KFT-001', 'KFT001', 'Men Kaftan', 'Men Kaftan — MEN-KFT', 'stock', 'size_color', 'men', NULL, NULL, 51, 2, 1, 1, 13.5000, 29.9000, 23.9200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p12-front-6259b795.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(13, 1, 'SHR-001', 'SHR001', 'Men Cargo Shorts', 'Men Cargo Shorts — MEN-SHR', 'stock', 'size_color', 'men', NULL, NULL, 52, 2, 1, 1, 7.5000, 16.9000, 13.5200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p13-front-eb15b615.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(14, 1, 'MCW-001', 'MCW001', 'Men Macawiis (Traditional)', 'Men Macawiis (Traditional) — TRD-MCW', 'stock', 'color', 'men', NULL, NULL, 82, 2, 1, 1, 5.5000, 12.5000, 10.0000, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p14-front-b54a0d8c.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(15, 1, 'SPORT-001', 'SPORT001', 'Men Sport Tracksuit', 'Men Sport Tracksuit — SPORT', 'stock', 'size_color', 'men', NULL, NULL, 42, 3, 37, 1, 22.0000, 47.5000, 38.0000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p15-front-00388a31.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(16, 1, 'MEN-001', 'MEN001', 'Men Underwear 2-Pack', 'Men Underwear 2-Pack — UND-MEN', 'stock', 'size_color', 'men', NULL, NULL, 79, 2, 33, 1, 3.8000, 8.9000, 7.1200, 8.0000, 48.0000, 8.0000, NULL, NULL, 0, 0, 'products/p16-front-186e4f50.png', 'active', 1, '2026-09-23 13:36:30', '2026-09-23 15:26:55', NULL),
(17, 1, 'DRS-001', 'DRS001', 'Women Floral Summer Dress', 'Women Floral Summer Dress — WMN-DRS', 'stock', 'size_color', 'women', NULL, NULL, 53, 3, 1, 1, 14.0000, 31.9000, 25.5200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p17-front-f4616c58.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(18, 1, 'DRS-002', 'DRS002', 'Women Maxi Dress', 'Women Maxi Dress — WMN-DRS', 'stock', 'size_color', 'women', NULL, NULL, 53, 3, 1, 1, 17.5000, 38.5000, 30.8000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p18-front-f16a72d0.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(19, 1, 'ABY-001', 'ABY001', 'Women Abaya', 'Women Abaya — WMN-ABY', 'stock', 'size_color', 'women', NULL, NULL, 54, 3, 1, 1, 19.0000, 42.0000, 33.6000, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p19-front-b01b7b64.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(20, 1, 'HJB-001', 'HJB001', 'Women Hijab', 'Women Hijab — WMN-HJB', 'stock', 'color', 'women', NULL, NULL, 55, 2, 1, 1, 3.2000, 7.5000, 6.0000, 10.0000, 60.0000, 10.0000, NULL, NULL, 0, 0, 'products/p20-front-c87940a7.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(21, 1, 'BLS-001', 'BLS001', 'Women Chiffon Blouse', 'Women Chiffon Blouse — WMN-BLS', 'stock', 'size_color', 'women', NULL, NULL, 56, 3, 1, 1, 8.8000, 19.5000, 15.6000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p21-front-a67eb2ba.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(22, 1, 'SKT-001', 'SKT001', 'Women Pleated Skirt', 'Women Pleated Skirt — WMN-SKT', 'stock', 'size_color', 'women', NULL, NULL, 57, 3, 1, 1, 9.5000, 21.0000, 16.8000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p22-front-26421c3f.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(23, 1, 'TRS-003', 'TRS003', 'Women High-Waist Jeans', 'Women High-Waist Jeans — WMN-TRS', 'stock', 'size_color', 'women', NULL, NULL, 58, 3, 1, 1, 12.5000, 27.9000, 22.3200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p23-front-05125572.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(24, 1, 'TRS-004', 'TRS004', 'Women Linen Trousers', 'Women Linen Trousers — WMN-TRS', 'stock', 'size_color', 'women', NULL, NULL, 58, 3, 1, 1, 10.8000, 23.9000, 19.1200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p24-front-721808ba.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(25, 1, 'KFT-002', 'KFT002', 'Women Kaftan Dress', 'Women Kaftan Dress — WMN-KFT', 'stock', 'size_color', 'women', NULL, NULL, 59, 2, 1, 1, 16.5000, 36.9000, 29.5200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p25-front-440e6f42.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(26, 1, 'JKT-004', 'JKT004', 'Women Denim Jacket', 'Women Denim Jacket — WMN-JKT', 'stock', 'size_color', 'women', NULL, NULL, 60, 3, 1, 1, 15.0000, 33.5000, 26.8000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p26-front-be7b943b.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(27, 1, 'JKT-005', 'JKT005', 'Women Knit Cardigan', 'Women Knit Cardigan — WMN-JKT', 'stock', 'size_color', 'women', NULL, NULL, 60, 2, 1, 1, 11.5000, 25.9000, 20.7200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p27-front-4f2cc8f2.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(28, 1, 'SPORT-002', 'SPORT002', 'Women Sports Leggings', 'Women Sports Leggings — SPORT', 'stock', 'size_color', 'women', NULL, NULL, 42, 2, 1, 1, 6.5000, 14.9000, 11.9200, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p28-front-220d340e.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(29, 1, 'DRS-003', 'DRS003', 'Women Evening Gown', 'Women Evening Gown — WMN-DRS', 'stock', 'size_color', 'women', NULL, NULL, 53, 3, 1, 1, 34.0000, 75.0000, 60.0000, 2.0000, 12.0000, 2.0000, NULL, NULL, 0, 0, 'products/p29-front-ea7d5975.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(30, 1, 'GNT-001', 'GNT001', 'Women Guntiino (Traditional)', 'Women Guntiino (Traditional) — TRD-GNT', 'stock', 'color', 'women', NULL, NULL, 83, 2, 1, 1, 12.0000, 26.5000, 21.2000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p30-front-5c9451a3.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(31, 1, 'SHW-001', 'SHW001', 'Women Shawl', 'Women Shawl — TRD-SHW', 'stock', 'color', 'women', NULL, NULL, 84, 2, 1, 1, 7.0000, 15.9000, 12.7200, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p31-front-af45ace0.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(32, 1, 'SCF-001', 'SCF001', 'Women Scarf', 'Women Scarf — ACC-SCF', 'stock', 'color', 'women', NULL, NULL, 76, 2, 1, 1, 4.5000, 10.5000, 8.4000, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p32-front-1dd8c0a9.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(33, 1, 'BOY-001', 'BOY001', 'Kids Boys T-Shirt 2-Pack', 'Kids Boys T-Shirt 2-Pack — KID-BOY', 'stock', 'size_color', 'boys', NULL, NULL, 61, 2, 33, 1, 5.2000, 12.5000, 10.0000, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p33-front-95a549b8.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(34, 1, 'GRL-001', 'GRL001', 'Kids Girls Summer Dress', 'Kids Girls Summer Dress — KID-GRL', 'stock', 'size_color', 'girls', NULL, NULL, 62, 3, 1, 1, 7.5000, 17.5000, 14.0000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p34-front-6db41a56.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(35, 1, 'BBY-001', 'BBY001', 'Kids Baby Romper', 'Kids Baby Romper — KID-BBY', 'stock', 'size_color', 'baby', NULL, NULL, 63, 3, 1, 1, 4.8000, 11.5000, 9.2000, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p35-16ac8d29f5ee.jpg', 'active', 1, '2026-09-23 13:36:31', '2026-09-25 15:05:38', NULL),
(36, 1, 'SCH-001', 'SCH001', 'Kids School Uniform Shirt', 'Kids School Uniform Shirt — KID-SCH', 'stock', 'size_color', 'kids', NULL, NULL, 64, 2, 1, 1, 4.0000, 9.0000, 7.2000, 10.0000, 60.0000, 10.0000, NULL, NULL, 0, 0, 'products/p36-front-8622de7d.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(37, 1, 'SCH-002', 'SCH002', 'Kids School Trousers', 'Kids School Trousers — KID-SCH', 'stock', 'size_color', 'kids', NULL, NULL, 64, 2, 1, 1, 4.8000, 10.9000, 8.7200, 10.0000, 60.0000, 10.0000, NULL, NULL, 0, 0, 'products/p37-front-2a77befe.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(38, 1, 'BOY-002', 'BOY002', 'Kids Fleece Hoodie', 'Kids Fleece Hoodie — KID-BOY', 'stock', 'size_color', 'kids', NULL, NULL, 61, 2, 1, 1, 6.2000, 14.5000, 11.6000, 5.0000, 30.0000, 5.0000, NULL, NULL, 0, 0, 'products/p38-front-f1f35344.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(39, 1, 'KID-001', 'KID001', 'Kids Sandals', 'Kids Sandals — SHO-KID', 'stock', 'size_color', 'kids', NULL, NULL, 67, 2, 36, 1, 5.5000, 12.9000, 10.3200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p39-front-5eeaa3b2.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(40, 1, 'MEN-002', 'MEN002', 'Men Leather Formal Shoes', 'Men Leather Formal Shoes — SHO-MEN', 'stock', 'size_color', 'men', NULL, NULL, 65, 3, 36, 1, 21.0000, 46.9000, 37.5200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p40-front-9dfdadd3.png', 'active', 1, '2026-09-23 13:36:31', '2026-09-23 15:26:55', NULL),
(41, 1, 'SNK-001', 'SNK001', 'Men Casual Sneakers', 'Men Casual Sneakers — SHO-SNK', 'stock', 'size_color', 'men', NULL, NULL, 69, 3, 36, 1, 16.5000, 36.9000, 29.5200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p41-front-ba9c05f2.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(42, 1, 'SND-001', 'SND001', 'Men Leather Sandals', 'Men Leather Sandals — SHO-SND', 'stock', 'size_color', 'men', NULL, NULL, 68, 2, 36, 1, 8.5000, 19.5000, 15.6000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p42-front-ffe8eaef.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(43, 1, 'WMN-001', 'WMN001', 'Women High Heels', 'Women High Heels — SHO-WMN', 'stock', 'size_color', 'women', NULL, NULL, 66, 3, 36, 1, 15.0000, 34.5000, 27.6000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p43-front-7b7ac29e.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(44, 1, 'SNK-002', 'SNK002', 'Women Canvas Sneakers', 'Women Canvas Sneakers — SHO-SNK', 'stock', 'size_color', 'women', NULL, NULL, 69, 3, 36, 1, 13.5000, 30.9000, 24.7200, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p44-front-12b283fd.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(45, 1, 'WMN-002', 'WMN002', 'Women Ballerina Flats', 'Women Ballerina Flats — SHO-WMN', 'stock', 'size_color', 'women', NULL, NULL, 66, 3, 36, 1, 11.0000, 25.5000, 20.4000, 4.0000, 24.0000, 4.0000, NULL, NULL, 0, 0, 'products/p45-front-3312cad2.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(46, 1, 'BLT-001', 'BLT001', 'Leather Belt', 'Leather Belt — ACC-BLT', 'stock', 'color', 'unisex', NULL, NULL, 73, 3, 1, 1, 5.0000, 12.0000, 9.6000, 6.0000, 36.0000, 6.0000, NULL, NULL, 0, 0, 'products/p46-front-37a4cb31.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(47, 1, 'WCH-001', 'WCH001', 'Classic Wrist Watch', 'Classic Wrist Watch — ACC-WCH', 'stock', 'color', 'unisex', NULL, NULL, 74, 3, 1, 1, 18.0000, 39.9000, 31.9200, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p47-front-77f15b06.png', 'archived', 1, '2026-09-23 13:36:32', '2026-09-23 15:43:58', '2026-09-23 15:43:58'),
(48, 1, 'CAP-001', 'CAP001', 'Baseball Cap', 'Baseball Cap — ACC-CAP', 'stock', 'color', 'unisex', NULL, NULL, 77, 2, 1, 1, 3.8000, 9.0000, 7.2000, 8.0000, 48.0000, 8.0000, NULL, NULL, 0, 0, 'products/p48-alt-58ed2841.png', 'archived', 1, '2026-09-23 13:36:32', '2026-09-23 15:43:58', '2026-09-23 15:43:58'),
(49, 1, 'BKP-001', 'BKP001', 'Travel Backpack', 'Travel Backpack — BAG-BKP', 'stock', 'color', 'unisex', NULL, NULL, 71, 3, 1, 1, 14.5000, 32.5000, 26.0000, 3.0000, 18.0000, 3.0000, NULL, NULL, 0, 0, 'products/p49-front-0c67cb90.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL),
(50, 1, 'TRV-001', 'TRV001', 'Trolley Travel Bag', 'Trolley Travel Bag — BAG-TRV', 'stock', 'color', 'unisex', NULL, NULL, 72, 3, 1, 1, 28.0000, 62.0000, 49.6000, 2.0000, 12.0000, 2.0000, NULL, NULL, 0, 0, 'products/p50-front-d2ead61b.png', 'active', 1, '2026-09-23 13:36:32', '2026-09-23 15:26:55', NULL);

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

--
-- Dumping data for table `product_images`
--

INSERT INTO `product_images` (`id`, `company_id`, `product_id`, `variant_id`, `file_path`, `alt_text`, `sort_order`, `is_primary`, `created_by`, `created_at`, `updated_at`) VALUES
(25, 1, 1, NULL, 'products/p1-front-cf4ce455.png', 'Men Classic Crew Neck T-Shirt — Front view', 0, 1, 1, '2026-09-23 13:49:17', '2026-09-23 13:53:46'),
(26, 1, 1, NULL, 'products/p1-colors-1e01be63.png', 'Men Classic Crew Neck T-Shirt — Available colours', 1, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(27, 1, 1, NULL, 'products/p1-fabric-cf405bfe.png', 'Men Classic Crew Neck T-Shirt — Fabric detail', 2, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(28, 1, 1, NULL, 'products/p1-alt-2c276e80.png', 'Men Classic Crew Neck T-Shirt — Second colourway', 3, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(29, 1, 2, NULL, 'products/p2-front-71ba61a6.png', 'Men Polo Shirt — Front view', 0, 1, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(30, 1, 2, NULL, 'products/p2-colors-c6ea4845.png', 'Men Polo Shirt — Available colours', 1, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(31, 1, 2, NULL, 'products/p2-fabric-11a6fa05.png', 'Men Polo Shirt — Fabric detail', 2, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(32, 1, 2, NULL, 'products/p2-alt-17572a9e.png', 'Men Polo Shirt — Second colourway', 3, 0, 1, '2026-09-23 13:49:17', '2026-09-23 13:49:17'),
(33, 1, 3, NULL, 'products/p3-front-115b0f97.png', 'Men Oxford Long Sleeve Shirt — Front view', 0, 1, 1, '2026-09-23 13:49:18', '2026-09-23 13:49:18'),
(34, 1, 3, NULL, 'products/p3-colors-448e7f09.png', 'Men Oxford Long Sleeve Shirt — Available colours', 1, 0, 1, '2026-09-23 13:49:18', '2026-09-23 13:49:18'),
(35, 1, 3, NULL, 'products/p3-fabric-c51d217c.png', 'Men Oxford Long Sleeve Shirt — Fabric detail', 2, 0, 1, '2026-09-23 13:49:18', '2026-09-23 13:49:18'),
(36, 1, 3, NULL, 'products/p3-alt-e14aa677.png', 'Men Oxford Long Sleeve Shirt — Second colourway', 3, 0, 1, '2026-09-23 13:49:18', '2026-09-23 13:49:18'),
(37, 1, 4, NULL, 'products/p4-front-116f0330.png', 'Men Check Casual Shirt — Front view', 0, 1, 1, '2026-09-23 13:49:19', '2026-09-23 13:49:19'),
(38, 1, 4, NULL, 'products/p4-colors-43de89c4.png', 'Men Check Casual Shirt — Available colours', 1, 0, 1, '2026-09-23 13:49:19', '2026-09-23 13:49:19'),
(39, 1, 4, NULL, 'products/p4-fabric-58df37b4.png', 'Men Check Casual Shirt — Fabric detail', 2, 0, 1, '2026-09-23 13:49:19', '2026-09-23 13:49:19'),
(40, 1, 4, NULL, 'products/p4-alt-b649dd87.png', 'Men Check Casual Shirt — Second colourway', 3, 0, 1, '2026-09-23 13:49:19', '2026-09-23 13:49:19'),
(41, 1, 5, NULL, 'products/p5-front-86ae50d0.png', 'Men Slim Fit Jeans — Front view', 0, 1, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(42, 1, 5, NULL, 'products/p5-colors-713792b4.png', 'Men Slim Fit Jeans — Available colours', 1, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(43, 1, 5, NULL, 'products/p5-fabric-47bc8ef2.png', 'Men Slim Fit Jeans — Fabric detail', 2, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(44, 1, 5, NULL, 'products/p5-alt-ea7fa76b.png', 'Men Slim Fit Jeans — Second colourway', 3, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(45, 1, 6, NULL, 'products/p6-front-378e1788.png', 'Men Chino Trousers — Front view', 0, 1, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(46, 1, 6, NULL, 'products/p6-colors-d1bd6055.png', 'Men Chino Trousers — Available colours', 1, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(47, 1, 6, NULL, 'products/p6-fabric-b89ce228.png', 'Men Chino Trousers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(48, 1, 6, NULL, 'products/p6-alt-034d23e7.png', 'Men Chino Trousers — Second colourway', 3, 0, 1, '2026-09-23 13:49:20', '2026-09-23 13:49:20'),
(49, 1, 7, NULL, 'products/p7-front-4c348568.png', 'Men Formal Trousers — Front view', 0, 1, 1, '2026-09-23 13:49:21', '2026-09-23 13:49:21'),
(50, 1, 7, NULL, 'products/p7-colors-b3d724cc.png', 'Men Formal Trousers — Available colours', 1, 0, 1, '2026-09-23 13:49:21', '2026-09-23 13:49:21'),
(51, 1, 7, NULL, 'products/p7-fabric-20d4f994.png', 'Men Formal Trousers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:21', '2026-09-23 13:49:21'),
(52, 1, 7, NULL, 'products/p7-alt-7c88af6f.png', 'Men Formal Trousers — Second colourway', 3, 0, 1, '2026-09-23 13:49:21', '2026-09-23 13:49:21'),
(53, 1, 8, NULL, 'products/p8-front-cbd9e0f0.png', 'Men Denim Jacket — Front view', 0, 1, 1, '2026-09-23 13:49:22', '2026-09-23 13:49:22'),
(54, 1, 8, NULL, 'products/p8-colors-fb286742.png', 'Men Denim Jacket — Available colours', 1, 0, 1, '2026-09-23 13:49:22', '2026-09-23 13:49:22'),
(55, 1, 8, NULL, 'products/p8-fabric-af9199de.png', 'Men Denim Jacket — Fabric detail', 2, 0, 1, '2026-09-23 13:49:22', '2026-09-23 13:49:22'),
(56, 1, 8, NULL, 'products/p8-alt-307fb473.png', 'Men Denim Jacket — Second colourway', 3, 0, 1, '2026-09-23 13:49:22', '2026-09-23 13:49:22'),
(57, 1, 9, NULL, 'products/p9-front-8cfceaac.png', 'Men Bomber Jacket — Front view', 0, 1, 1, '2026-09-23 13:49:23', '2026-09-23 13:49:23'),
(58, 1, 9, NULL, 'products/p9-colors-6d747dde.png', 'Men Bomber Jacket — Available colours', 1, 0, 1, '2026-09-23 13:49:23', '2026-09-23 13:49:23'),
(59, 1, 9, NULL, 'products/p9-fabric-e2578801.png', 'Men Bomber Jacket — Fabric detail', 2, 0, 1, '2026-09-23 13:49:23', '2026-09-23 13:49:23'),
(60, 1, 9, NULL, 'products/p9-alt-50b50f84.png', 'Men Bomber Jacket — Second colourway', 3, 0, 1, '2026-09-23 13:49:23', '2026-09-23 13:49:23'),
(61, 1, 10, NULL, 'products/p10-front-22b4803b.png', 'Men Fleece Hoodie — Front view', 0, 1, 1, '2026-09-23 13:49:24', '2026-09-23 13:49:24'),
(62, 1, 10, NULL, 'products/p10-colors-2454ba56.png', 'Men Fleece Hoodie — Available colours', 1, 0, 1, '2026-09-23 13:49:24', '2026-09-23 13:49:24'),
(63, 1, 10, NULL, 'products/p10-fabric-241a8343.png', 'Men Fleece Hoodie — Fabric detail', 2, 0, 1, '2026-09-23 13:49:24', '2026-09-23 13:49:24'),
(64, 1, 10, NULL, 'products/p10-alt-e1b42a99.png', 'Men Fleece Hoodie — Second colourway', 3, 0, 1, '2026-09-23 13:49:24', '2026-09-23 13:49:24'),
(65, 1, 11, NULL, 'products/p11-front-43c98cdf.png', 'Men Two-Piece Suit — Front view', 0, 1, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(66, 1, 11, NULL, 'products/p11-colors-70698473.png', 'Men Two-Piece Suit — Available colours', 1, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(67, 1, 11, NULL, 'products/p11-fabric-e6a33a92.png', 'Men Two-Piece Suit — Fabric detail', 2, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(68, 1, 11, NULL, 'products/p11-alt-0cc9c23d.png', 'Men Two-Piece Suit — Second colourway', 3, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(69, 1, 12, NULL, 'products/p12-front-6259b795.png', 'Men Kaftan — Front view', 0, 1, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(70, 1, 12, NULL, 'products/p12-colors-8d19f027.png', 'Men Kaftan — Available colours', 1, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(71, 1, 12, NULL, 'products/p12-fabric-3d32dd00.png', 'Men Kaftan — Fabric detail', 2, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(72, 1, 12, NULL, 'products/p12-alt-48b9ba29.png', 'Men Kaftan — Second colourway', 3, 0, 1, '2026-09-23 13:49:25', '2026-09-23 13:49:25'),
(73, 1, 13, NULL, 'products/p13-front-eb15b615.png', 'Men Cargo Shorts — Front view', 0, 1, 1, '2026-09-23 13:49:26', '2026-09-23 13:49:26'),
(74, 1, 13, NULL, 'products/p13-colors-d1063c52.png', 'Men Cargo Shorts — Available colours', 1, 0, 1, '2026-09-23 13:49:26', '2026-09-23 13:49:26'),
(75, 1, 13, NULL, 'products/p13-fabric-e0b07d08.png', 'Men Cargo Shorts — Fabric detail', 2, 0, 1, '2026-09-23 13:49:26', '2026-09-23 13:49:26'),
(76, 1, 13, NULL, 'products/p13-alt-25ffa54e.png', 'Men Cargo Shorts — Second colourway', 3, 0, 1, '2026-09-23 13:49:26', '2026-09-23 13:49:26'),
(77, 1, 14, NULL, 'products/p14-front-b54a0d8c.png', 'Men Macawiis (Traditional) — Front view', 0, 1, 1, '2026-09-23 13:49:27', '2026-09-23 13:49:27'),
(78, 1, 14, NULL, 'products/p14-colors-9fc870e4.png', 'Men Macawiis (Traditional) — Available colours', 1, 0, 1, '2026-09-23 13:49:27', '2026-09-23 13:49:27'),
(79, 1, 14, NULL, 'products/p14-fabric-62591b17.png', 'Men Macawiis (Traditional) — Fabric detail', 2, 0, 1, '2026-09-23 13:49:27', '2026-09-23 13:49:27'),
(80, 1, 14, NULL, 'products/p14-alt-a099591b.png', 'Men Macawiis (Traditional) — Second colourway', 3, 0, 1, '2026-09-23 13:49:27', '2026-09-23 13:49:27'),
(81, 1, 15, NULL, 'products/p15-front-00388a31.png', 'Men Sport Tracksuit — Front view', 0, 1, 1, '2026-09-23 13:49:28', '2026-09-23 13:49:28'),
(82, 1, 15, NULL, 'products/p15-colors-837e6a52.png', 'Men Sport Tracksuit — Available colours', 1, 0, 1, '2026-09-23 13:49:28', '2026-09-23 13:49:28'),
(83, 1, 15, NULL, 'products/p15-fabric-c27e4088.png', 'Men Sport Tracksuit — Fabric detail', 2, 0, 1, '2026-09-23 13:49:28', '2026-09-23 13:49:28'),
(84, 1, 15, NULL, 'products/p15-alt-84c87da4.png', 'Men Sport Tracksuit — Second colourway', 3, 0, 1, '2026-09-23 13:49:28', '2026-09-23 13:49:28'),
(85, 1, 16, NULL, 'products/p16-front-186e4f50.png', 'Men Underwear 2-Pack — Front view', 0, 1, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(86, 1, 16, NULL, 'products/p16-colors-002b39e5.png', 'Men Underwear 2-Pack — Available colours', 1, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(87, 1, 16, NULL, 'products/p16-fabric-196656c8.png', 'Men Underwear 2-Pack — Fabric detail', 2, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(88, 1, 16, NULL, 'products/p16-alt-cd2e95f0.png', 'Men Underwear 2-Pack — Second colourway', 3, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(89, 1, 17, NULL, 'products/p17-front-f4616c58.png', 'Women Floral Summer Dress — Front view', 0, 1, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(90, 1, 17, NULL, 'products/p17-colors-15a94e1b.png', 'Women Floral Summer Dress — Available colours', 1, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(91, 1, 17, NULL, 'products/p17-fabric-f0303d75.png', 'Women Floral Summer Dress — Fabric detail', 2, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(92, 1, 17, NULL, 'products/p17-alt-30b4db61.png', 'Women Floral Summer Dress — Second colourway', 3, 0, 1, '2026-09-23 13:49:29', '2026-09-23 13:49:29'),
(93, 1, 18, NULL, 'products/p18-front-f16a72d0.png', 'Women Maxi Dress — Front view', 0, 1, 1, '2026-09-23 13:49:30', '2026-09-23 13:49:30'),
(94, 1, 18, NULL, 'products/p18-colors-7a7a338b.png', 'Women Maxi Dress — Available colours', 1, 0, 1, '2026-09-23 13:49:30', '2026-09-23 13:49:30'),
(95, 1, 18, NULL, 'products/p18-fabric-b9388352.png', 'Women Maxi Dress — Fabric detail', 2, 0, 1, '2026-09-23 13:49:30', '2026-09-23 13:49:30'),
(96, 1, 18, NULL, 'products/p18-alt-c2ac3558.png', 'Women Maxi Dress — Second colourway', 3, 0, 1, '2026-09-23 13:49:30', '2026-09-23 13:49:30'),
(97, 1, 19, NULL, 'products/p19-front-b01b7b64.png', 'Women Abaya — Front view', 0, 1, 1, '2026-09-23 13:49:31', '2026-09-23 13:49:31'),
(98, 1, 19, NULL, 'products/p19-colors-1d931f69.png', 'Women Abaya — Available colours', 1, 0, 1, '2026-09-23 13:49:31', '2026-09-23 13:49:31'),
(99, 1, 19, NULL, 'products/p19-fabric-d7a0f39a.png', 'Women Abaya — Fabric detail', 2, 0, 1, '2026-09-23 13:49:31', '2026-09-23 13:49:31'),
(100, 1, 19, NULL, 'products/p19-alt-13b89907.png', 'Women Abaya — Second colourway', 3, 0, 1, '2026-09-23 13:49:31', '2026-09-23 13:49:31'),
(105, 1, 21, NULL, 'products/p21-front-a67eb2ba.png', 'Women Chiffon Blouse — Front view', 0, 1, 1, '2026-09-23 13:49:32', '2026-09-23 13:49:32'),
(106, 1, 21, NULL, 'products/p21-colors-03514ba6.png', 'Women Chiffon Blouse — Available colours', 1, 0, 1, '2026-09-23 13:49:32', '2026-09-23 13:49:32'),
(107, 1, 21, NULL, 'products/p21-fabric-ec3187f6.png', 'Women Chiffon Blouse — Fabric detail', 2, 0, 1, '2026-09-23 13:49:32', '2026-09-23 13:49:32'),
(108, 1, 21, NULL, 'products/p21-alt-ec54cd9b.png', 'Women Chiffon Blouse — Second colourway', 3, 0, 1, '2026-09-23 13:49:32', '2026-09-23 13:49:32'),
(113, 1, 23, NULL, 'products/p23-front-05125572.png', 'Women High-Waist Jeans — Front view', 0, 1, 1, '2026-09-23 13:49:34', '2026-09-23 13:49:34'),
(114, 1, 23, NULL, 'products/p23-colors-cfc225b8.png', 'Women High-Waist Jeans — Available colours', 1, 0, 1, '2026-09-23 13:49:34', '2026-09-23 13:49:34'),
(115, 1, 23, NULL, 'products/p23-fabric-ae7e6aab.png', 'Women High-Waist Jeans — Fabric detail', 2, 0, 1, '2026-09-23 13:49:34', '2026-09-23 13:49:34'),
(116, 1, 23, NULL, 'products/p23-alt-e786a586.png', 'Women High-Waist Jeans — Second colourway', 3, 0, 1, '2026-09-23 13:49:34', '2026-09-23 13:49:34'),
(117, 1, 24, NULL, 'products/p24-front-721808ba.png', 'Women Linen Trousers — Front view', 0, 1, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(118, 1, 24, NULL, 'products/p24-colors-0fb4cda8.png', 'Women Linen Trousers — Available colours', 1, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(119, 1, 24, NULL, 'products/p24-fabric-eb2d3089.png', 'Women Linen Trousers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(120, 1, 24, NULL, 'products/p24-alt-7925236b.png', 'Women Linen Trousers — Second colourway', 3, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(121, 1, 25, NULL, 'products/p25-front-440e6f42.png', 'Women Kaftan Dress — Front view', 0, 1, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(122, 1, 25, NULL, 'products/p25-colors-a3908c8d.png', 'Women Kaftan Dress — Available colours', 1, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(123, 1, 25, NULL, 'products/p25-fabric-38b45046.png', 'Women Kaftan Dress — Fabric detail', 2, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(124, 1, 25, NULL, 'products/p25-alt-3e229e6f.png', 'Women Kaftan Dress — Second colourway', 3, 0, 1, '2026-09-23 13:49:35', '2026-09-23 13:49:35'),
(125, 1, 26, NULL, 'products/p26-front-be7b943b.png', 'Women Denim Jacket — Front view', 0, 1, 1, '2026-09-23 13:49:36', '2026-09-23 13:49:36'),
(126, 1, 26, NULL, 'products/p26-colors-13d63b65.png', 'Women Denim Jacket — Available colours', 1, 0, 1, '2026-09-23 13:49:36', '2026-09-23 13:49:36'),
(127, 1, 26, NULL, 'products/p26-fabric-157f2fcd.png', 'Women Denim Jacket — Fabric detail', 2, 0, 1, '2026-09-23 13:49:36', '2026-09-23 13:49:36'),
(128, 1, 26, NULL, 'products/p26-alt-e971952a.png', 'Women Denim Jacket — Second colourway', 3, 0, 1, '2026-09-23 13:49:36', '2026-09-23 13:49:36'),
(129, 1, 27, NULL, 'products/p27-front-4f2cc8f2.png', 'Women Knit Cardigan — Front view', 0, 1, 1, '2026-09-23 13:49:37', '2026-09-23 13:49:37'),
(130, 1, 27, NULL, 'products/p27-colors-fd384ece.png', 'Women Knit Cardigan — Available colours', 1, 0, 1, '2026-09-23 13:49:37', '2026-09-23 13:49:37'),
(131, 1, 27, NULL, 'products/p27-fabric-ac736726.png', 'Women Knit Cardigan — Fabric detail', 2, 0, 1, '2026-09-23 13:49:37', '2026-09-23 13:49:37'),
(132, 1, 27, NULL, 'products/p27-alt-41e9b22a.png', 'Women Knit Cardigan — Second colourway', 3, 0, 1, '2026-09-23 13:49:37', '2026-09-23 13:49:37'),
(133, 1, 28, NULL, 'products/p28-front-220d340e.png', 'Women Sports Leggings — Front view', 0, 1, 1, '2026-09-23 13:49:38', '2026-09-23 13:49:38'),
(134, 1, 28, NULL, 'products/p28-colors-1deb52e2.png', 'Women Sports Leggings — Available colours', 1, 0, 1, '2026-09-23 13:49:38', '2026-09-23 13:49:38'),
(135, 1, 28, NULL, 'products/p28-fabric-cd0496b0.png', 'Women Sports Leggings — Fabric detail', 2, 0, 1, '2026-09-23 13:49:38', '2026-09-23 13:49:38'),
(136, 1, 28, NULL, 'products/p28-alt-ae70d66e.png', 'Women Sports Leggings — Second colourway', 3, 0, 1, '2026-09-23 13:49:38', '2026-09-23 13:49:38'),
(137, 1, 29, NULL, 'products/p29-front-ea7d5975.png', 'Women Evening Gown — Front view', 0, 1, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(138, 1, 29, NULL, 'products/p29-colors-63d2960c.png', 'Women Evening Gown — Available colours', 1, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(139, 1, 29, NULL, 'products/p29-fabric-ecadf4cf.png', 'Women Evening Gown — Fabric detail', 2, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(140, 1, 29, NULL, 'products/p29-alt-3859eca6.png', 'Women Evening Gown — Second colourway', 3, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(141, 1, 30, NULL, 'products/p30-front-5c9451a3.png', 'Women Guntiino (Traditional) — Front view', 0, 1, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(142, 1, 30, NULL, 'products/p30-colors-8f8e9ff3.png', 'Women Guntiino (Traditional) — Available colours', 1, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(143, 1, 30, NULL, 'products/p30-fabric-9fca979d.png', 'Women Guntiino (Traditional) — Fabric detail', 2, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(144, 1, 30, NULL, 'products/p30-alt-f93065e1.png', 'Women Guntiino (Traditional) — Second colourway', 3, 0, 1, '2026-09-23 13:49:39', '2026-09-23 13:49:39'),
(153, 1, 33, NULL, 'products/p33-front-95a549b8.png', 'Kids Boys T-Shirt 2-Pack — Front view', 0, 1, 1, '2026-09-23 13:49:42', '2026-09-23 13:49:42'),
(154, 1, 33, NULL, 'products/p33-colors-24bb627f.png', 'Kids Boys T-Shirt 2-Pack — Available colours', 1, 0, 1, '2026-09-23 13:49:42', '2026-09-23 13:49:42'),
(155, 1, 33, NULL, 'products/p33-fabric-6d218cd7.png', 'Kids Boys T-Shirt 2-Pack — Fabric detail', 2, 0, 1, '2026-09-23 13:49:42', '2026-09-23 13:49:42'),
(156, 1, 33, NULL, 'products/p33-alt-8351fd86.png', 'Kids Boys T-Shirt 2-Pack — Second colourway', 3, 0, 1, '2026-09-23 13:49:42', '2026-09-23 13:49:42'),
(157, 1, 34, NULL, 'products/p34-front-6db41a56.png', 'Kids Girls Summer Dress — Front view', 0, 1, 1, '2026-09-23 13:49:43', '2026-09-23 13:49:43'),
(158, 1, 34, NULL, 'products/p34-colors-87a827a4.png', 'Kids Girls Summer Dress — Available colours', 1, 0, 1, '2026-09-23 13:49:43', '2026-09-23 13:49:43'),
(159, 1, 34, NULL, 'products/p34-fabric-3dcdf3d2.png', 'Kids Girls Summer Dress — Fabric detail', 2, 0, 1, '2026-09-23 13:49:43', '2026-09-23 13:49:43'),
(160, 1, 34, NULL, 'products/p34-alt-0c1c3f1b.png', 'Kids Girls Summer Dress — Second colourway', 3, 0, 1, '2026-09-23 13:49:43', '2026-09-23 13:49:43'),
(165, 1, 36, NULL, 'products/p36-front-8622de7d.png', 'Kids School Uniform Shirt — Front view', 0, 1, 1, '2026-09-23 13:49:44', '2026-09-23 13:49:44'),
(166, 1, 36, NULL, 'products/p36-colors-05937f47.png', 'Kids School Uniform Shirt — Available colours', 1, 0, 1, '2026-09-23 13:49:44', '2026-09-23 13:49:44'),
(167, 1, 36, NULL, 'products/p36-fabric-9d2a2bae.png', 'Kids School Uniform Shirt — Fabric detail', 2, 0, 1, '2026-09-23 13:49:44', '2026-09-23 13:49:44'),
(168, 1, 36, NULL, 'products/p36-alt-d34ed004.png', 'Kids School Uniform Shirt — Second colourway', 3, 0, 1, '2026-09-23 13:49:44', '2026-09-23 13:49:44'),
(169, 1, 37, NULL, 'products/p37-front-2a77befe.png', 'Kids School Trousers — Front view', 0, 1, 1, '2026-09-23 13:49:45', '2026-09-23 13:49:45'),
(170, 1, 37, NULL, 'products/p37-colors-38a3fdd8.png', 'Kids School Trousers — Available colours', 1, 0, 1, '2026-09-23 13:49:45', '2026-09-23 13:49:45'),
(171, 1, 37, NULL, 'products/p37-fabric-1a4f4090.png', 'Kids School Trousers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:45', '2026-09-23 13:49:45'),
(172, 1, 37, NULL, 'products/p37-alt-021a54f4.png', 'Kids School Trousers — Second colourway', 3, 0, 1, '2026-09-23 13:49:45', '2026-09-23 13:49:45'),
(173, 1, 38, NULL, 'products/p38-front-f1f35344.png', 'Kids Fleece Hoodie — Front view', 0, 1, 1, '2026-09-23 13:49:46', '2026-09-23 13:49:46'),
(174, 1, 38, NULL, 'products/p38-colors-102e228d.png', 'Kids Fleece Hoodie — Available colours', 1, 0, 1, '2026-09-23 13:49:46', '2026-09-23 13:49:46'),
(175, 1, 38, NULL, 'products/p38-fabric-a7aa07b1.png', 'Kids Fleece Hoodie — Fabric detail', 2, 0, 1, '2026-09-23 13:49:46', '2026-09-23 13:49:46'),
(176, 1, 38, NULL, 'products/p38-alt-7cf0ee68.png', 'Kids Fleece Hoodie — Second colourway', 3, 0, 1, '2026-09-23 13:49:46', '2026-09-23 13:49:46'),
(177, 1, 39, NULL, 'products/p39-front-5eeaa3b2.png', 'Kids Sandals — Front view', 0, 1, 1, '2026-09-23 13:49:47', '2026-09-23 13:49:47'),
(178, 1, 39, NULL, 'products/p39-colors-e304c956.png', 'Kids Sandals — Available colours', 1, 0, 1, '2026-09-23 13:49:47', '2026-09-23 13:49:47'),
(179, 1, 39, NULL, 'products/p39-fabric-bdf2ace0.png', 'Kids Sandals — Fabric detail', 2, 0, 1, '2026-09-23 13:49:47', '2026-09-23 13:49:47'),
(180, 1, 39, NULL, 'products/p39-alt-6a68cc57.png', 'Kids Sandals — Second colourway', 3, 0, 1, '2026-09-23 13:49:47', '2026-09-23 13:49:47'),
(181, 1, 40, NULL, 'products/p40-front-9dfdadd3.png', 'Men Leather Formal Shoes — Front view', 0, 1, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(182, 1, 40, NULL, 'products/p40-colors-41d4e42c.png', 'Men Leather Formal Shoes — Available colours', 1, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(183, 1, 40, NULL, 'products/p40-fabric-9adaad1c.png', 'Men Leather Formal Shoes — Fabric detail', 2, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(184, 1, 40, NULL, 'products/p40-alt-e971cd8f.png', 'Men Leather Formal Shoes — Second colourway', 3, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(185, 1, 41, NULL, 'products/p41-front-ba9c05f2.png', 'Men Casual Sneakers — Front view', 0, 1, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(186, 1, 41, NULL, 'products/p41-colors-0d6f99c6.png', 'Men Casual Sneakers — Available colours', 1, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(187, 1, 41, NULL, 'products/p41-fabric-a2f28d9d.png', 'Men Casual Sneakers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(188, 1, 41, NULL, 'products/p41-alt-32f2bff2.png', 'Men Casual Sneakers — Second colourway', 3, 0, 1, '2026-09-23 13:49:48', '2026-09-23 13:49:48'),
(189, 1, 42, NULL, 'products/p42-front-ffe8eaef.png', 'Men Leather Sandals — Front view', 0, 1, 1, '2026-09-23 13:49:49', '2026-09-23 13:49:49'),
(190, 1, 42, NULL, 'products/p42-colors-bd02638e.png', 'Men Leather Sandals — Available colours', 1, 0, 1, '2026-09-23 13:49:49', '2026-09-23 13:49:49'),
(191, 1, 42, NULL, 'products/p42-fabric-9cbd80d4.png', 'Men Leather Sandals — Fabric detail', 2, 0, 1, '2026-09-23 13:49:49', '2026-09-23 13:49:49'),
(192, 1, 42, NULL, 'products/p42-alt-ead9b922.png', 'Men Leather Sandals — Second colourway', 3, 0, 1, '2026-09-23 13:49:49', '2026-09-23 13:49:49'),
(193, 1, 43, NULL, 'products/p43-front-7b7ac29e.png', 'Women High Heels — Front view', 0, 1, 1, '2026-09-23 13:49:50', '2026-09-23 13:49:50'),
(194, 1, 43, NULL, 'products/p43-colors-f9edfce2.png', 'Women High Heels — Available colours', 1, 0, 1, '2026-09-23 13:49:50', '2026-09-23 13:49:50'),
(195, 1, 43, NULL, 'products/p43-fabric-663e2d3c.png', 'Women High Heels — Fabric detail', 2, 0, 1, '2026-09-23 13:49:50', '2026-09-23 13:49:50'),
(196, 1, 43, NULL, 'products/p43-alt-073de1ac.png', 'Women High Heels — Second colourway', 3, 0, 1, '2026-09-23 13:49:50', '2026-09-23 13:49:50'),
(197, 1, 44, NULL, 'products/p44-front-12b283fd.png', 'Women Canvas Sneakers — Front view', 0, 1, 1, '2026-09-23 13:49:51', '2026-09-23 13:49:51'),
(198, 1, 44, NULL, 'products/p44-colors-9f98fdab.png', 'Women Canvas Sneakers — Available colours', 1, 0, 1, '2026-09-23 13:49:51', '2026-09-23 13:49:51'),
(199, 1, 44, NULL, 'products/p44-fabric-5cc4d01c.png', 'Women Canvas Sneakers — Fabric detail', 2, 0, 1, '2026-09-23 13:49:51', '2026-09-23 13:49:51'),
(200, 1, 44, NULL, 'products/p44-alt-bf07d786.png', 'Women Canvas Sneakers — Second colourway', 3, 0, 1, '2026-09-23 13:49:51', '2026-09-23 13:49:51'),
(201, 1, 45, NULL, 'products/p45-front-3312cad2.png', 'Women Ballerina Flats — Front view', 0, 1, 1, '2026-09-23 13:49:52', '2026-09-23 13:49:52'),
(202, 1, 45, NULL, 'products/p45-colors-249128f9.png', 'Women Ballerina Flats — Available colours', 1, 0, 1, '2026-09-23 13:49:52', '2026-09-23 13:49:52'),
(203, 1, 45, NULL, 'products/p45-fabric-f18b2f55.png', 'Women Ballerina Flats — Fabric detail', 2, 0, 1, '2026-09-23 13:49:52', '2026-09-23 13:49:52'),
(204, 1, 45, NULL, 'products/p45-alt-eb83fc6f.png', 'Women Ballerina Flats — Second colourway', 3, 0, 1, '2026-09-23 13:49:52', '2026-09-23 13:49:52'),
(217, 1, 49, NULL, 'products/p49-front-0c67cb90.png', 'Travel Backpack — Front view', 0, 1, 1, '2026-09-23 13:49:55', '2026-09-23 13:49:55'),
(218, 1, 49, NULL, 'products/p49-colors-e889d2a0.png', 'Travel Backpack — Available colours', 1, 0, 1, '2026-09-23 13:49:55', '2026-09-23 13:49:55'),
(219, 1, 49, NULL, 'products/p49-fabric-fa1690d5.png', 'Travel Backpack — Fabric detail', 2, 0, 1, '2026-09-23 13:49:55', '2026-09-23 13:49:55'),
(220, 1, 49, NULL, 'products/p49-alt-2a0e0548.png', 'Travel Backpack — Second colourway', 3, 0, 1, '2026-09-23 13:49:55', '2026-09-23 13:49:55'),
(221, 1, 50, NULL, 'products/p50-front-d2ead61b.png', 'Trolley Travel Bag — Front view', 0, 1, 1, '2026-09-23 13:49:55', '2026-09-23 13:49:55'),
(222, 1, 50, NULL, 'products/p50-colors-aa53f778.png', 'Trolley Travel Bag — Available colours', 1, 0, 1, '2026-09-23 13:49:56', '2026-09-23 13:49:56'),
(223, 1, 50, NULL, 'products/p50-fabric-045d3369.png', 'Trolley Travel Bag — Fabric detail', 2, 0, 1, '2026-09-23 13:49:56', '2026-09-23 13:49:56'),
(224, 1, 50, NULL, 'products/p50-alt-32c92aff.png', 'Trolley Travel Bag — Second colourway', 3, 0, 1, '2026-09-23 13:49:56', '2026-09-23 13:49:56'),
(229, 1, 22, NULL, 'products/p22-front-26421c3f.png', 'Women Pleated Skirt — Front view', 0, 1, 1, '2026-09-23 14:20:24', '2026-09-23 14:20:24'),
(230, 1, 22, NULL, 'products/p22-colors-a7a49996.png', 'Women Pleated Skirt — Available colours', 1, 0, 1, '2026-09-23 14:20:24', '2026-09-23 14:20:24'),
(231, 1, 22, NULL, 'products/p22-fabric-a5e024a7.png', 'Women Pleated Skirt — Fabric detail', 2, 0, 1, '2026-09-23 14:20:24', '2026-09-23 14:20:24'),
(232, 1, 22, NULL, 'products/p22-alt-10394464.png', 'Women Pleated Skirt — Second colourway', 3, 0, 1, '2026-09-23 14:20:24', '2026-09-23 14:20:24'),
(241, 1, 46, NULL, 'products/p46-front-37a4cb31.png', 'Leather Belt — Front view', 0, 1, 1, '2026-09-23 14:20:26', '2026-09-23 14:20:26'),
(242, 1, 46, NULL, 'products/p46-colors-abad4538.png', 'Leather Belt — Available colours', 1, 0, 1, '2026-09-23 14:20:26', '2026-09-23 14:20:26'),
(243, 1, 46, NULL, 'products/p46-fabric-34c1c3c9.png', 'Leather Belt — Fabric detail', 2, 0, 1, '2026-09-23 14:20:26', '2026-09-23 14:20:26'),
(244, 1, 46, NULL, 'products/p46-alt-4ded2a18.png', 'Leather Belt — Second colourway', 3, 0, 1, '2026-09-23 14:20:26', '2026-09-23 14:20:26'),
(245, 1, 47, NULL, 'products/p47-front-77f15b06.png', 'Classic Wrist Watch — Front view', 0, 1, 1, '2026-09-23 14:20:27', '2026-09-23 14:20:27'),
(246, 1, 47, NULL, 'products/p47-colors-dd41cd69.png', 'Classic Wrist Watch — Available colours', 1, 0, 1, '2026-09-23 14:20:27', '2026-09-23 14:20:27'),
(247, 1, 47, NULL, 'products/p47-fabric-6af60277.png', 'Classic Wrist Watch — Fabric detail', 2, 0, 1, '2026-09-23 14:20:27', '2026-09-23 14:20:27'),
(248, 1, 47, NULL, 'products/p47-alt-a147a7f1.png', 'Classic Wrist Watch — Second colourway', 3, 0, 1, '2026-09-23 14:20:27', '2026-09-23 14:20:27'),
(253, 1, 20, NULL, 'products/p20-front-c87940a7.png', 'Women Hijab — Front view', 0, 1, 1, '2026-09-23 14:21:38', '2026-09-23 14:21:38'),
(254, 1, 20, NULL, 'products/p20-colors-c17b386d.png', 'Women Hijab — Available colours', 1, 0, 1, '2026-09-23 14:21:38', '2026-09-23 14:21:38'),
(255, 1, 20, NULL, 'products/p20-fabric-2e3b1c21.png', 'Women Hijab — Fabric detail', 2, 0, 1, '2026-09-23 14:21:38', '2026-09-23 14:21:38'),
(256, 1, 20, NULL, 'products/p20-alt-47c5b8a3.png', 'Women Hijab — Second colourway', 3, 0, 1, '2026-09-23 14:21:38', '2026-09-23 14:21:38'),
(257, 1, 31, NULL, 'products/p31-front-af45ace0.png', 'Women Shawl — Front view', 0, 1, 1, '2026-09-23 14:21:39', '2026-09-23 14:21:39'),
(258, 1, 31, NULL, 'products/p31-colors-196ea770.png', 'Women Shawl — Available colours', 1, 0, 1, '2026-09-23 14:21:39', '2026-09-23 14:21:39'),
(259, 1, 31, NULL, 'products/p31-fabric-2685e8b7.png', 'Women Shawl — Fabric detail', 2, 0, 1, '2026-09-23 14:21:39', '2026-09-23 14:21:39'),
(260, 1, 31, NULL, 'products/p31-alt-6e97ff1a.png', 'Women Shawl — Second colourway', 3, 0, 1, '2026-09-23 14:21:39', '2026-09-23 14:21:39'),
(261, 1, 32, NULL, 'products/p32-front-1dd8c0a9.png', 'Women Scarf — Front view', 0, 1, 1, '2026-09-23 14:21:40', '2026-09-23 14:21:40'),
(262, 1, 32, NULL, 'products/p32-colors-33ff37eb.png', 'Women Scarf — Available colours', 1, 0, 1, '2026-09-23 14:21:40', '2026-09-23 14:21:40'),
(263, 1, 32, NULL, 'products/p32-fabric-a802e380.png', 'Women Scarf — Fabric detail', 2, 0, 1, '2026-09-23 14:21:40', '2026-09-23 14:21:40'),
(264, 1, 32, NULL, 'products/p32-alt-22d3a47a.png', 'Women Scarf — Second colourway', 3, 0, 1, '2026-09-23 14:21:40', '2026-09-23 14:21:40'),
(268, 1, 48, NULL, 'products/p48-alt-58ed2841.png', 'Baseball Cap — Second colourway', 3, 1, 1, '2026-09-23 14:21:40', '2026-09-23 15:33:38'),
(269, 1, 35, NULL, 'products/p35-a7c73803f159.webp', 'Kids Baby Romper', 2, 0, 1, '2026-09-23 15:41:42', '2026-09-25 15:05:32'),
(272, 1, 35, NULL, 'products/p35-6282a5cf88c6.jpg', 'Kids Baby Romper', 1, 0, 1, '2026-09-23 16:06:59', '2026-09-25 15:05:38'),
(273, 1, 35, NULL, 'products/p35-16ac8d29f5ee.jpg', 'Kids Baby Romper', 0, 1, 1, '2026-09-25 15:05:21', '2026-09-25 15:05:38');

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

--
-- Dumping data for table `product_variants`
--

INSERT INTO `product_variants` (`id`, `company_id`, `product_id`, `size_id`, `color_id`, `sku`, `barcode`, `cost_price`, `sale_price`, `position`, `is_default`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 2, 1, 'TSH-001-BLK-XS', 'TSH001BLKXS', 4.2000, 9.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(2, 1, 1, 3, 1, 'TSH-001-BLK-S', 'TSH001BLKS', 4.2000, 9.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(3, 1, 1, 4, 1, 'TSH-001-BLK-M', 'TSH001BLKM', 4.2000, 9.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(4, 1, 1, 5, 1, 'TSH-001-BLK-L', 'TSH001BLKL', 4.2000, 9.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(5, 1, 1, 6, 1, 'TSH-001-BLK-XL', 'TSH001BLKXL', 4.2000, 9.5000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(6, 1, 1, 7, 1, 'TSH-001-BLK-2XL', 'TSH001BLK2XL', 4.2000, 9.5000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(7, 1, 1, 2, 2, 'TSH-001-WHT-XS', 'TSH001WHTXS', 4.2000, 9.5000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(8, 1, 1, 3, 2, 'TSH-001-WHT-S', 'TSH001WHTS', 4.2000, 9.5000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(9, 1, 1, 4, 2, 'TSH-001-WHT-M', 'TSH001WHTM', 4.2000, 9.5000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(10, 1, 1, 5, 2, 'TSH-001-WHT-L', 'TSH001WHTL', 4.2000, 9.5000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(11, 1, 1, 6, 2, 'TSH-001-WHT-XL', 'TSH001WHTXL', 4.2000, 9.5000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(12, 1, 1, 7, 2, 'TSH-001-WHT-2XL', 'TSH001WHT2XL', 4.2000, 9.5000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(13, 1, 1, 2, 4, 'TSH-001-NVY-XS', 'TSH001NVYXS', 4.2000, 9.5000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(14, 1, 1, 3, 4, 'TSH-001-NVY-S', 'TSH001NVYS', 4.2000, 9.5000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(15, 1, 1, 4, 4, 'TSH-001-NVY-M', 'TSH001NVYM', 4.2000, 9.5000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(16, 1, 1, 5, 4, 'TSH-001-NVY-L', 'TSH001NVYL', 4.2000, 9.5000, 15, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(17, 1, 1, 6, 4, 'TSH-001-NVY-XL', 'TSH001NVYXL', 4.2000, 9.5000, 16, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(18, 1, 1, 7, 4, 'TSH-001-NVY-2XL', 'TSH001NVY2XL', 4.2000, 9.5000, 17, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(19, 1, 1, 2, 3, 'TSH-001-GRY-XS', 'TSH001GRYXS', 4.2000, 9.5000, 18, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(20, 1, 1, 3, 3, 'TSH-001-GRY-S', 'TSH001GRYS', 4.2000, 9.5000, 19, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(21, 1, 1, 4, 3, 'TSH-001-GRY-M', 'TSH001GRYM', 4.2000, 9.5000, 20, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(22, 1, 1, 5, 3, 'TSH-001-GRY-L', 'TSH001GRYL', 4.2000, 9.5000, 21, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(23, 1, 1, 6, 3, 'TSH-001-GRY-XL', 'TSH001GRYXL', 4.2000, 9.5000, 22, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(24, 1, 1, 7, 3, 'TSH-001-GRY-2XL', 'TSH001GRY2XL', 4.2000, 9.5000, 23, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(25, 1, 2, 3, 2, 'TSH-002-WHT-S', 'TSH002WHTS', 6.8000, 14.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(26, 1, 2, 4, 2, 'TSH-002-WHT-M', 'TSH002WHTM', 6.8000, 14.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(27, 1, 2, 5, 2, 'TSH-002-WHT-L', 'TSH002WHTL', 6.8000, 14.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(28, 1, 2, 6, 2, 'TSH-002-WHT-XL', 'TSH002WHTXL', 6.8000, 14.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(29, 1, 2, 7, 2, 'TSH-002-WHT-2XL', 'TSH002WHT2XL', 6.8000, 14.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(30, 1, 2, 3, 4, 'TSH-002-NVY-S', 'TSH002NVYS', 6.8000, 14.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(31, 1, 2, 4, 4, 'TSH-002-NVY-M', 'TSH002NVYM', 6.8000, 14.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(32, 1, 2, 5, 4, 'TSH-002-NVY-L', 'TSH002NVYL', 6.8000, 14.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(33, 1, 2, 6, 4, 'TSH-002-NVY-XL', 'TSH002NVYXL', 6.8000, 14.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(34, 1, 2, 7, 4, 'TSH-002-NVY-2XL', 'TSH002NVY2XL', 6.8000, 14.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(35, 1, 2, 3, 7, 'TSH-002-RED-S', 'TSH002REDS', 6.8000, 14.9000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(36, 1, 2, 4, 7, 'TSH-002-RED-M', 'TSH002REDM', 6.8000, 14.9000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(37, 1, 2, 5, 7, 'TSH-002-RED-L', 'TSH002REDL', 6.8000, 14.9000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(38, 1, 2, 6, 7, 'TSH-002-RED-XL', 'TSH002REDXL', 6.8000, 14.9000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(39, 1, 2, 7, 7, 'TSH-002-RED-2XL', 'TSH002RED2XL', 6.8000, 14.9000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(40, 1, 3, 3, 2, 'SHT-001-WHT-S', 'SHT001WHTS', 8.5000, 19.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(41, 1, 3, 4, 2, 'SHT-001-WHT-M', 'SHT001WHTM', 8.5000, 19.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(42, 1, 3, 5, 2, 'SHT-001-WHT-L', 'SHT001WHTL', 8.5000, 19.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(43, 1, 3, 6, 2, 'SHT-001-WHT-XL', 'SHT001WHTXL', 8.5000, 19.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(44, 1, 3, 7, 2, 'SHT-001-WHT-2XL', 'SHT001WHT2XL', 8.5000, 19.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(45, 1, 3, 3, 6, 'SHT-001-SKY-S', 'SHT001SKYS', 8.5000, 19.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(46, 1, 3, 4, 6, 'SHT-001-SKY-M', 'SHT001SKYM', 8.5000, 19.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(47, 1, 3, 5, 6, 'SHT-001-SKY-L', 'SHT001SKYL', 8.5000, 19.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(48, 1, 3, 6, 6, 'SHT-001-SKY-XL', 'SHT001SKYXL', 8.5000, 19.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(49, 1, 3, 7, 6, 'SHT-001-SKY-2XL', 'SHT001SKY2XL', 8.5000, 19.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(50, 1, 4, 3, 5, 'SHT-002-BLU-S', 'SHT002BLUS', 7.2000, 16.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(51, 1, 4, 4, 5, 'SHT-002-BLU-M', 'SHT002BLUM', 7.2000, 16.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(52, 1, 4, 5, 5, 'SHT-002-BLU-L', 'SHT002BLUL', 7.2000, 16.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(53, 1, 4, 6, 5, 'SHT-002-BLU-XL', 'SHT002BLUXL', 7.2000, 16.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(54, 1, 4, 7, 5, 'SHT-002-BLU-2XL', 'SHT002BLU2XL', 7.2000, 16.5000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(55, 1, 4, 3, 7, 'SHT-002-RED-S', 'SHT002REDS', 7.2000, 16.5000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(56, 1, 4, 4, 7, 'SHT-002-RED-M', 'SHT002REDM', 7.2000, 16.5000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(57, 1, 4, 5, 7, 'SHT-002-RED-L', 'SHT002REDL', 7.2000, 16.5000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(58, 1, 4, 6, 7, 'SHT-002-RED-XL', 'SHT002REDXL', 7.2000, 16.5000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(59, 1, 4, 7, 7, 'SHT-002-RED-2XL', 'SHT002RED2XL', 7.2000, 16.5000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(60, 1, 4, 3, 11, 'SHT-002-GRN-S', 'SHT002GRNS', 7.2000, 16.5000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(61, 1, 4, 4, 11, 'SHT-002-GRN-M', 'SHT002GRNM', 7.2000, 16.5000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(62, 1, 4, 5, 11, 'SHT-002-GRN-L', 'SHT002GRNL', 7.2000, 16.5000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(63, 1, 4, 6, 11, 'SHT-002-GRN-XL', 'SHT002GRNXL', 7.2000, 16.5000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(64, 1, 4, 7, 11, 'SHT-002-GRN-2XL', 'SHT002GRN2XL', 7.2000, 16.5000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(65, 1, 5, 11, 20, 'JNS-001-DNM-30', 'JNS001DNM30', 11.0000, 24.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(66, 1, 5, 12, 20, 'JNS-001-DNM-32', 'JNS001DNM32', 11.0000, 24.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(67, 1, 5, 13, 20, 'JNS-001-DNM-34', 'JNS001DNM34', 11.0000, 24.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(68, 1, 5, 14, 20, 'JNS-001-DNM-36', 'JNS001DNM36', 11.0000, 24.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(69, 1, 5, 15, 20, 'JNS-001-DNM-38', 'JNS001DNM38', 11.0000, 24.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(70, 1, 5, 11, 1, 'JNS-001-BLK-30', 'JNS001BLK30', 11.0000, 24.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(71, 1, 5, 12, 1, 'JNS-001-BLK-32', 'JNS001BLK32', 11.0000, 24.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(72, 1, 5, 13, 1, 'JNS-001-BLK-34', 'JNS001BLK34', 11.0000, 24.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(73, 1, 5, 14, 1, 'JNS-001-BLK-36', 'JNS001BLK36', 11.0000, 24.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(74, 1, 5, 15, 1, 'JNS-001-BLK-38', 'JNS001BLK38', 11.0000, 24.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(75, 1, 6, 11, 16, 'TRS-001-BGE-30', 'TRS001BGE30', 9.8000, 21.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(76, 1, 6, 12, 16, 'TRS-001-BGE-32', 'TRS001BGE32', 9.8000, 21.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(77, 1, 6, 13, 16, 'TRS-001-BGE-34', 'TRS001BGE34', 9.8000, 21.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(78, 1, 6, 14, 16, 'TRS-001-BGE-36', 'TRS001BGE36', 9.8000, 21.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(79, 1, 6, 15, 16, 'TRS-001-BGE-38', 'TRS001BGE38', 9.8000, 21.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(80, 1, 6, 11, 12, 'TRS-001-OLV-30', 'TRS001OLV30', 9.8000, 21.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(81, 1, 6, 12, 12, 'TRS-001-OLV-32', 'TRS001OLV32', 9.8000, 21.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(82, 1, 6, 13, 12, 'TRS-001-OLV-34', 'TRS001OLV34', 9.8000, 21.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(83, 1, 6, 14, 12, 'TRS-001-OLV-36', 'TRS001OLV36', 9.8000, 21.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(84, 1, 6, 15, 12, 'TRS-001-OLV-38', 'TRS001OLV38', 9.8000, 21.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(85, 1, 6, 11, 4, 'TRS-001-NVY-30', 'TRS001NVY30', 9.8000, 21.9000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(86, 1, 6, 12, 4, 'TRS-001-NVY-32', 'TRS001NVY32', 9.8000, 21.9000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(87, 1, 6, 13, 4, 'TRS-001-NVY-34', 'TRS001NVY34', 9.8000, 21.9000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(88, 1, 6, 14, 4, 'TRS-001-NVY-36', 'TRS001NVY36', 9.8000, 21.9000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(89, 1, 6, 15, 4, 'TRS-001-NVY-38', 'TRS001NVY38', 9.8000, 21.9000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(90, 1, 7, 11, 1, 'TRS-002-BLK-30', 'TRS002BLK30', 10.5000, 23.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(91, 1, 7, 12, 1, 'TRS-002-BLK-32', 'TRS002BLK32', 10.5000, 23.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(92, 1, 7, 13, 1, 'TRS-002-BLK-34', 'TRS002BLK34', 10.5000, 23.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(93, 1, 7, 14, 1, 'TRS-002-BLK-36', 'TRS002BLK36', 10.5000, 23.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(94, 1, 7, 15, 1, 'TRS-002-BLK-38', 'TRS002BLK38', 10.5000, 23.5000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(95, 1, 7, 11, 3, 'TRS-002-GRY-30', 'TRS002GRY30', 10.5000, 23.5000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(96, 1, 7, 12, 3, 'TRS-002-GRY-32', 'TRS002GRY32', 10.5000, 23.5000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(97, 1, 7, 13, 3, 'TRS-002-GRY-34', 'TRS002GRY34', 10.5000, 23.5000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(98, 1, 7, 14, 3, 'TRS-002-GRY-36', 'TRS002GRY36', 10.5000, 23.5000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(99, 1, 7, 15, 3, 'TRS-002-GRY-38', 'TRS002GRY38', 10.5000, 23.5000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(100, 1, 8, 3, 20, 'JKT-001-DNM-S', 'JKT001DNMS', 16.0000, 34.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(101, 1, 8, 4, 20, 'JKT-001-DNM-M', 'JKT001DNMM', 16.0000, 34.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(102, 1, 8, 5, 20, 'JKT-001-DNM-L', 'JKT001DNML', 16.0000, 34.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(103, 1, 8, 6, 20, 'JKT-001-DNM-XL', 'JKT001DNMXL', 16.0000, 34.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(104, 1, 8, 7, 20, 'JKT-001-DNM-2XL', 'JKT001DNM2XL', 16.0000, 34.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(105, 1, 9, 3, 1, 'JKT-002-BLK-S', 'JKT002BLKS', 18.5000, 39.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(106, 1, 9, 4, 1, 'JKT-002-BLK-M', 'JKT002BLKM', 18.5000, 39.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(107, 1, 9, 5, 1, 'JKT-002-BLK-L', 'JKT002BLKL', 18.5000, 39.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(108, 1, 9, 3, 12, 'JKT-002-OLV-S', 'JKT002OLVS', 18.5000, 39.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(109, 1, 9, 4, 12, 'JKT-002-OLV-M', 'JKT002OLVM', 18.5000, 39.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(110, 1, 9, 5, 12, 'JKT-002-OLV-L', 'JKT002OLVL', 18.5000, 39.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(111, 1, 10, 3, 3, 'JKT-003-GRY-S', 'JKT003GRYS', 12.0000, 27.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(112, 1, 10, 4, 3, 'JKT-003-GRY-M', 'JKT003GRYM', 12.0000, 27.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(113, 1, 10, 5, 3, 'JKT-003-GRY-L', 'JKT003GRYL', 12.0000, 27.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(114, 1, 10, 6, 3, 'JKT-003-GRY-XL', 'JKT003GRYXL', 12.0000, 27.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(115, 1, 10, 7, 3, 'JKT-003-GRY-2XL', 'JKT003GRY2XL', 12.0000, 27.5000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(116, 1, 10, 3, 1, 'JKT-003-BLK-S', 'JKT003BLKS', 12.0000, 27.5000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(117, 1, 10, 4, 1, 'JKT-003-BLK-M', 'JKT003BLKM', 12.0000, 27.5000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(118, 1, 10, 5, 1, 'JKT-003-BLK-L', 'JKT003BLKL', 12.0000, 27.5000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(119, 1, 10, 6, 1, 'JKT-003-BLK-XL', 'JKT003BLKXL', 12.0000, 27.5000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(120, 1, 10, 7, 1, 'JKT-003-BLK-2XL', 'JKT003BLK2XL', 12.0000, 27.5000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(121, 1, 10, 3, 8, 'JKT-003-MAR-S', 'JKT003MARS', 12.0000, 27.5000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(122, 1, 10, 4, 8, 'JKT-003-MAR-M', 'JKT003MARM', 12.0000, 27.5000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(123, 1, 10, 5, 8, 'JKT-003-MAR-L', 'JKT003MARL', 12.0000, 27.5000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(124, 1, 10, 6, 8, 'JKT-003-MAR-XL', 'JKT003MARXL', 12.0000, 27.5000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(125, 1, 10, 7, 8, 'JKT-003-MAR-2XL', 'JKT003MAR2XL', 12.0000, 27.5000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(126, 1, 11, 11, 1, 'SUT-001-BLK-30', 'SUT001BLK30', 45.0000, 99.0000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(127, 1, 11, 12, 1, 'SUT-001-BLK-32', 'SUT001BLK32', 45.0000, 99.0000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(128, 1, 11, 13, 1, 'SUT-001-BLK-34', 'SUT001BLK34', 45.0000, 99.0000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(129, 1, 11, 14, 1, 'SUT-001-BLK-36', 'SUT001BLK36', 45.0000, 99.0000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(130, 1, 11, 15, 1, 'SUT-001-BLK-38', 'SUT001BLK38', 45.0000, 99.0000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(131, 1, 11, 11, 4, 'SUT-001-NVY-30', 'SUT001NVY30', 45.0000, 99.0000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(132, 1, 11, 12, 4, 'SUT-001-NVY-32', 'SUT001NVY32', 45.0000, 99.0000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(133, 1, 11, 13, 4, 'SUT-001-NVY-34', 'SUT001NVY34', 45.0000, 99.0000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(134, 1, 11, 14, 4, 'SUT-001-NVY-36', 'SUT001NVY36', 45.0000, 99.0000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(135, 1, 11, 15, 4, 'SUT-001-NVY-38', 'SUT001NVY38', 45.0000, 99.0000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(136, 1, 12, 3, 2, 'KFT-001-WHT-S', 'KFT001WHTS', 13.5000, 29.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(137, 1, 12, 4, 2, 'KFT-001-WHT-M', 'KFT001WHTM', 13.5000, 29.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(138, 1, 12, 5, 2, 'KFT-001-WHT-L', 'KFT001WHTL', 13.5000, 29.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(139, 1, 12, 6, 2, 'KFT-001-WHT-XL', 'KFT001WHTXL', 13.5000, 29.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(140, 1, 12, 7, 2, 'KFT-001-WHT-2XL', 'KFT001WHT2XL', 13.5000, 29.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(141, 1, 12, 3, 17, 'KFT-001-CRM-S', 'KFT001CRMS', 13.5000, 29.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(142, 1, 12, 4, 17, 'KFT-001-CRM-M', 'KFT001CRMM', 13.5000, 29.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(143, 1, 12, 5, 17, 'KFT-001-CRM-L', 'KFT001CRML', 13.5000, 29.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(144, 1, 12, 6, 17, 'KFT-001-CRM-XL', 'KFT001CRMXL', 13.5000, 29.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(145, 1, 12, 7, 17, 'KFT-001-CRM-2XL', 'KFT001CRM2XL', 13.5000, 29.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(146, 1, 12, 3, 5, 'KFT-001-BLU-S', 'KFT001BLUS', 13.5000, 29.9000, 10, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(147, 1, 12, 4, 5, 'KFT-001-BLU-M', 'KFT001BLUM', 13.5000, 29.9000, 11, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(148, 1, 12, 5, 5, 'KFT-001-BLU-L', 'KFT001BLUL', 13.5000, 29.9000, 12, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(149, 1, 12, 6, 5, 'KFT-001-BLU-XL', 'KFT001BLUXL', 13.5000, 29.9000, 13, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(150, 1, 12, 7, 5, 'KFT-001-BLU-2XL', 'KFT001BLU2XL', 13.5000, 29.9000, 14, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(151, 1, 13, 3, 12, 'SHR-001-OLV-S', 'SHR001OLVS', 7.5000, 16.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(152, 1, 13, 4, 12, 'SHR-001-OLV-M', 'SHR001OLVM', 7.5000, 16.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(153, 1, 13, 5, 12, 'SHR-001-OLV-L', 'SHR001OLVL', 7.5000, 16.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(154, 1, 13, 6, 12, 'SHR-001-OLV-XL', 'SHR001OLVXL', 7.5000, 16.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(155, 1, 13, 7, 12, 'SHR-001-OLV-2XL', 'SHR001OLV2XL', 7.5000, 16.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(156, 1, 13, 3, 16, 'SHR-001-BGE-S', 'SHR001BGES', 7.5000, 16.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(157, 1, 13, 4, 16, 'SHR-001-BGE-M', 'SHR001BGEM', 7.5000, 16.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(158, 1, 13, 5, 16, 'SHR-001-BGE-L', 'SHR001BGEL', 7.5000, 16.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(159, 1, 13, 6, 16, 'SHR-001-BGE-XL', 'SHR001BGEXL', 7.5000, 16.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(160, 1, 13, 7, 16, 'SHR-001-BGE-2XL', 'SHR001BGE2XL', 7.5000, 16.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(161, 1, 14, NULL, 21, 'MCW-001-MLT', 'MCW001MLT', 5.5000, 12.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(162, 1, 14, NULL, 5, 'MCW-001-BLU', 'MCW001BLU', 5.5000, 12.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(163, 1, 14, NULL, 11, 'MCW-001-GRN', 'MCW001GRN', 5.5000, 12.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(164, 1, 14, NULL, 3, 'MCW-001-GRY', 'MCW001GRY', 5.5000, 12.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(165, 1, 15, 3, 1, 'SPORT-001-BLK-S', 'SPORT001BLKS', 22.0000, 47.5000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(166, 1, 15, 4, 1, 'SPORT-001-BLK-M', 'SPORT001BLKM', 22.0000, 47.5000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(167, 1, 15, 5, 1, 'SPORT-001-BLK-L', 'SPORT001BLKL', 22.0000, 47.5000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(168, 1, 15, 6, 1, 'SPORT-001-BLK-XL', 'SPORT001BLKXL', 22.0000, 47.5000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(169, 1, 15, 7, 1, 'SPORT-001-BLK-2XL', 'SPORT001BLK2XL', 22.0000, 47.5000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(170, 1, 15, 3, 5, 'SPORT-001-BLU-S', 'SPORT001BLUS', 22.0000, 47.5000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(171, 1, 15, 4, 5, 'SPORT-001-BLU-M', 'SPORT001BLUM', 22.0000, 47.5000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(172, 1, 15, 5, 5, 'SPORT-001-BLU-L', 'SPORT001BLUL', 22.0000, 47.5000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(173, 1, 15, 6, 5, 'SPORT-001-BLU-XL', 'SPORT001BLUXL', 22.0000, 47.5000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(174, 1, 15, 7, 5, 'SPORT-001-BLU-2XL', 'SPORT001BLU2XL', 22.0000, 47.5000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(175, 1, 16, 3, 1, 'MEN-001-BLK-S', 'MEN001BLKS', 3.8000, 8.9000, 0, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(176, 1, 16, 4, 1, 'MEN-001-BLK-M', 'MEN001BLKM', 3.8000, 8.9000, 1, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(177, 1, 16, 5, 1, 'MEN-001-BLK-L', 'MEN001BLKL', 3.8000, 8.9000, 2, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(178, 1, 16, 6, 1, 'MEN-001-BLK-XL', 'MEN001BLKXL', 3.8000, 8.9000, 3, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(179, 1, 16, 7, 1, 'MEN-001-BLK-2XL', 'MEN001BLK2XL', 3.8000, 8.9000, 4, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(180, 1, 16, 3, 3, 'MEN-001-GRY-S', 'MEN001GRYS', 3.8000, 8.9000, 5, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(181, 1, 16, 4, 3, 'MEN-001-GRY-M', 'MEN001GRYM', 3.8000, 8.9000, 6, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(182, 1, 16, 5, 3, 'MEN-001-GRY-L', 'MEN001GRYL', 3.8000, 8.9000, 7, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(183, 1, 16, 6, 3, 'MEN-001-GRY-XL', 'MEN001GRYXL', 3.8000, 8.9000, 8, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(184, 1, 16, 7, 3, 'MEN-001-GRY-2XL', 'MEN001GRY2XL', 3.8000, 8.9000, 9, 0, 1, '2026-09-23 13:36:30', '2026-09-23 13:36:30'),
(185, 1, 17, 3, 9, 'DRS-001-PNK-S', 'DRS001PNKS', 14.0000, 31.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(186, 1, 17, 4, 9, 'DRS-001-PNK-M', 'DRS001PNKM', 14.0000, 31.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(187, 1, 17, 5, 9, 'DRS-001-PNK-L', 'DRS001PNKL', 14.0000, 31.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(188, 1, 17, 6, 9, 'DRS-001-PNK-XL', 'DRS001PNKXL', 14.0000, 31.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(189, 1, 17, 7, 9, 'DRS-001-PNK-2XL', 'DRS001PNK2XL', 14.0000, 31.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(190, 1, 17, 3, 21, 'DRS-001-MLT-S', 'DRS001MLTS', 14.0000, 31.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(191, 1, 17, 4, 21, 'DRS-001-MLT-M', 'DRS001MLTM', 14.0000, 31.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(192, 1, 17, 5, 21, 'DRS-001-MLT-L', 'DRS001MLTL', 14.0000, 31.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(193, 1, 17, 6, 21, 'DRS-001-MLT-XL', 'DRS001MLTXL', 14.0000, 31.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(194, 1, 17, 7, 21, 'DRS-001-MLT-2XL', 'DRS001MLT2XL', 14.0000, 31.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(195, 1, 17, 3, 5, 'DRS-001-BLU-S', 'DRS001BLUS', 14.0000, 31.9000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(196, 1, 17, 4, 5, 'DRS-001-BLU-M', 'DRS001BLUM', 14.0000, 31.9000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(197, 1, 17, 5, 5, 'DRS-001-BLU-L', 'DRS001BLUL', 14.0000, 31.9000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(198, 1, 17, 6, 5, 'DRS-001-BLU-XL', 'DRS001BLUXL', 14.0000, 31.9000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(199, 1, 17, 7, 5, 'DRS-001-BLU-2XL', 'DRS001BLU2XL', 14.0000, 31.9000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(200, 1, 18, 3, 8, 'DRS-002-MAR-S', 'DRS002MARS', 17.5000, 38.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(201, 1, 18, 4, 8, 'DRS-002-MAR-M', 'DRS002MARM', 17.5000, 38.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(202, 1, 18, 5, 8, 'DRS-002-MAR-L', 'DRS002MARL', 17.5000, 38.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(203, 1, 18, 3, 4, 'DRS-002-NVY-S', 'DRS002NVYS', 17.5000, 38.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(204, 1, 18, 4, 4, 'DRS-002-NVY-M', 'DRS002NVYM', 17.5000, 38.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(205, 1, 18, 5, 4, 'DRS-002-NVY-L', 'DRS002NVYL', 17.5000, 38.5000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(206, 1, 19, 3, 1, 'ABY-001-BLK-S', 'ABY001BLKS', 19.0000, 42.0000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(207, 1, 19, 4, 1, 'ABY-001-BLK-M', 'ABY001BLKM', 19.0000, 42.0000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(208, 1, 19, 5, 1, 'ABY-001-BLK-L', 'ABY001BLKL', 19.0000, 42.0000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(209, 1, 19, 6, 1, 'ABY-001-BLK-XL', 'ABY001BLKXL', 19.0000, 42.0000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(210, 1, 19, 7, 1, 'ABY-001-BLK-2XL', 'ABY001BLK2XL', 19.0000, 42.0000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(211, 1, 19, 3, 4, 'ABY-001-NVY-S', 'ABY001NVYS', 19.0000, 42.0000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(212, 1, 19, 4, 4, 'ABY-001-NVY-M', 'ABY001NVYM', 19.0000, 42.0000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(213, 1, 19, 5, 4, 'ABY-001-NVY-L', 'ABY001NVYL', 19.0000, 42.0000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(214, 1, 19, 6, 4, 'ABY-001-NVY-XL', 'ABY001NVYXL', 19.0000, 42.0000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(215, 1, 19, 7, 4, 'ABY-001-NVY-2XL', 'ABY001NVY2XL', 19.0000, 42.0000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(216, 1, 19, 3, 15, 'ABY-001-BRN-S', 'ABY001BRNS', 19.0000, 42.0000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(217, 1, 19, 4, 15, 'ABY-001-BRN-M', 'ABY001BRNM', 19.0000, 42.0000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(218, 1, 19, 5, 15, 'ABY-001-BRN-L', 'ABY001BRNL', 19.0000, 42.0000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(219, 1, 19, 6, 15, 'ABY-001-BRN-XL', 'ABY001BRNXL', 19.0000, 42.0000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(220, 1, 19, 7, 15, 'ABY-001-BRN-2XL', 'ABY001BRN2XL', 19.0000, 42.0000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(221, 1, 20, NULL, 1, 'HJB-001-BLK', 'HJB001BLK', 3.2000, 7.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(222, 1, 20, NULL, 2, 'HJB-001-WHT', 'HJB001WHT', 3.2000, 7.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(223, 1, 20, NULL, 16, 'HJB-001-BGE', 'HJB001BGE', 3.2000, 7.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(224, 1, 20, NULL, 8, 'HJB-001-MAR', 'HJB001MAR', 3.2000, 7.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(225, 1, 20, NULL, 11, 'HJB-001-GRN', 'HJB001GRN', 3.2000, 7.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(226, 1, 21, 3, 2, 'BLS-001-WHT-S', 'BLS001WHTS', 8.8000, 19.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(227, 1, 21, 4, 2, 'BLS-001-WHT-M', 'BLS001WHTM', 8.8000, 19.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(228, 1, 21, 5, 2, 'BLS-001-WHT-L', 'BLS001WHTL', 8.8000, 19.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(229, 1, 21, 6, 2, 'BLS-001-WHT-XL', 'BLS001WHTXL', 8.8000, 19.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(230, 1, 21, 7, 2, 'BLS-001-WHT-2XL', 'BLS001WHT2XL', 8.8000, 19.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(231, 1, 21, 3, 17, 'BLS-001-CRM-S', 'BLS001CRMS', 8.8000, 19.5000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(232, 1, 21, 4, 17, 'BLS-001-CRM-M', 'BLS001CRMM', 8.8000, 19.5000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(233, 1, 21, 5, 17, 'BLS-001-CRM-L', 'BLS001CRML', 8.8000, 19.5000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(234, 1, 21, 6, 17, 'BLS-001-CRM-XL', 'BLS001CRMXL', 8.8000, 19.5000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(235, 1, 21, 7, 17, 'BLS-001-CRM-2XL', 'BLS001CRM2XL', 8.8000, 19.5000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(236, 1, 21, 3, 9, 'BLS-001-PNK-S', 'BLS001PNKS', 8.8000, 19.5000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(237, 1, 21, 4, 9, 'BLS-001-PNK-M', 'BLS001PNKM', 8.8000, 19.5000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(238, 1, 21, 5, 9, 'BLS-001-PNK-L', 'BLS001PNKL', 8.8000, 19.5000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(239, 1, 21, 6, 9, 'BLS-001-PNK-XL', 'BLS001PNKXL', 8.8000, 19.5000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(240, 1, 21, 7, 9, 'BLS-001-PNK-2XL', 'BLS001PNK2XL', 8.8000, 19.5000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(241, 1, 22, 3, 1, 'SKT-001-BLK-S', 'SKT001BLKS', 9.5000, 21.0000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(242, 1, 22, 4, 1, 'SKT-001-BLK-M', 'SKT001BLKM', 9.5000, 21.0000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(243, 1, 22, 5, 1, 'SKT-001-BLK-L', 'SKT001BLKL', 9.5000, 21.0000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(244, 1, 22, 3, 16, 'SKT-001-BGE-S', 'SKT001BGES', 9.5000, 21.0000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(245, 1, 22, 4, 16, 'SKT-001-BGE-M', 'SKT001BGEM', 9.5000, 21.0000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(246, 1, 22, 5, 16, 'SKT-001-BGE-L', 'SKT001BGEL', 9.5000, 21.0000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(247, 1, 22, 3, 4, 'SKT-001-NVY-S', 'SKT001NVYS', 9.5000, 21.0000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(248, 1, 22, 4, 4, 'SKT-001-NVY-M', 'SKT001NVYM', 9.5000, 21.0000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(249, 1, 22, 5, 4, 'SKT-001-NVY-L', 'SKT001NVYL', 9.5000, 21.0000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(250, 1, 23, 10, 20, 'TRS-003-DNM-28', 'TRS003DNM28', 12.5000, 27.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(251, 1, 23, 11, 20, 'TRS-003-DNM-30', 'TRS003DNM30', 12.5000, 27.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(252, 1, 23, 12, 20, 'TRS-003-DNM-32', 'TRS003DNM32', 12.5000, 27.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(253, 1, 23, 13, 20, 'TRS-003-DNM-34', 'TRS003DNM34', 12.5000, 27.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(254, 1, 23, 14, 20, 'TRS-003-DNM-36', 'TRS003DNM36', 12.5000, 27.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(255, 1, 23, 10, 3, 'TRS-003-GRY-28', 'TRS003GRY28', 12.5000, 27.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(256, 1, 23, 11, 3, 'TRS-003-GRY-30', 'TRS003GRY30', 12.5000, 27.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(257, 1, 23, 12, 3, 'TRS-003-GRY-32', 'TRS003GRY32', 12.5000, 27.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(258, 1, 23, 13, 3, 'TRS-003-GRY-34', 'TRS003GRY34', 12.5000, 27.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(259, 1, 23, 14, 3, 'TRS-003-GRY-36', 'TRS003GRY36', 12.5000, 27.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(260, 1, 24, 10, 16, 'TRS-004-BGE-28', 'TRS004BGE28', 10.8000, 23.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(261, 1, 24, 11, 16, 'TRS-004-BGE-30', 'TRS004BGE30', 10.8000, 23.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(262, 1, 24, 12, 16, 'TRS-004-BGE-32', 'TRS004BGE32', 10.8000, 23.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(263, 1, 24, 13, 16, 'TRS-004-BGE-34', 'TRS004BGE34', 10.8000, 23.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(264, 1, 24, 14, 16, 'TRS-004-BGE-36', 'TRS004BGE36', 10.8000, 23.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(265, 1, 24, 10, 2, 'TRS-004-WHT-28', 'TRS004WHT28', 10.8000, 23.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(266, 1, 24, 11, 2, 'TRS-004-WHT-30', 'TRS004WHT30', 10.8000, 23.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(267, 1, 24, 12, 2, 'TRS-004-WHT-32', 'TRS004WHT32', 10.8000, 23.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(268, 1, 24, 13, 2, 'TRS-004-WHT-34', 'TRS004WHT34', 10.8000, 23.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(269, 1, 24, 14, 2, 'TRS-004-WHT-36', 'TRS004WHT36', 10.8000, 23.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(270, 1, 24, 10, 12, 'TRS-004-OLV-28', 'TRS004OLV28', 10.8000, 23.9000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(271, 1, 24, 11, 12, 'TRS-004-OLV-30', 'TRS004OLV30', 10.8000, 23.9000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(272, 1, 24, 12, 12, 'TRS-004-OLV-32', 'TRS004OLV32', 10.8000, 23.9000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(273, 1, 24, 13, 12, 'TRS-004-OLV-34', 'TRS004OLV34', 10.8000, 23.9000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(274, 1, 24, 14, 12, 'TRS-004-OLV-36', 'TRS004OLV36', 10.8000, 23.9000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(275, 1, 25, 3, 17, 'KFT-002-CRM-S', 'KFT002CRMS', 16.5000, 36.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(276, 1, 25, 4, 17, 'KFT-002-CRM-M', 'KFT002CRMM', 16.5000, 36.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(277, 1, 25, 5, 17, 'KFT-002-CRM-L', 'KFT002CRML', 16.5000, 36.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(278, 1, 25, 6, 17, 'KFT-002-CRM-XL', 'KFT002CRMXL', 16.5000, 36.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(279, 1, 25, 7, 17, 'KFT-002-CRM-2XL', 'KFT002CRM2XL', 16.5000, 36.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(280, 1, 25, 3, 18, 'KFT-002-GLD-S', 'KFT002GLDS', 16.5000, 36.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(281, 1, 25, 4, 18, 'KFT-002-GLD-M', 'KFT002GLDM', 16.5000, 36.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(282, 1, 25, 5, 18, 'KFT-002-GLD-L', 'KFT002GLDL', 16.5000, 36.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(283, 1, 25, 6, 18, 'KFT-002-GLD-XL', 'KFT002GLDXL', 16.5000, 36.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(284, 1, 25, 7, 18, 'KFT-002-GLD-2XL', 'KFT002GLD2XL', 16.5000, 36.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(285, 1, 25, 3, 10, 'KFT-002-PUR-S', 'KFT002PURS', 16.5000, 36.9000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(286, 1, 25, 4, 10, 'KFT-002-PUR-M', 'KFT002PURM', 16.5000, 36.9000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(287, 1, 25, 5, 10, 'KFT-002-PUR-L', 'KFT002PURL', 16.5000, 36.9000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(288, 1, 25, 6, 10, 'KFT-002-PUR-XL', 'KFT002PURXL', 16.5000, 36.9000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(289, 1, 25, 7, 10, 'KFT-002-PUR-2XL', 'KFT002PUR2XL', 16.5000, 36.9000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(290, 1, 26, 3, 20, 'JKT-004-DNM-S', 'JKT004DNMS', 15.0000, 33.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(291, 1, 26, 4, 20, 'JKT-004-DNM-M', 'JKT004DNMM', 15.0000, 33.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(292, 1, 26, 5, 20, 'JKT-004-DNM-L', 'JKT004DNML', 15.0000, 33.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(293, 1, 27, 3, 16, 'JKT-005-BGE-S', 'JKT005BGES', 11.5000, 25.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(294, 1, 27, 4, 16, 'JKT-005-BGE-M', 'JKT005BGEM', 11.5000, 25.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(295, 1, 27, 5, 16, 'JKT-005-BGE-L', 'JKT005BGEL', 11.5000, 25.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(296, 1, 27, 6, 16, 'JKT-005-BGE-XL', 'JKT005BGEXL', 11.5000, 25.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(297, 1, 27, 7, 16, 'JKT-005-BGE-2XL', 'JKT005BGE2XL', 11.5000, 25.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(298, 1, 27, 3, 3, 'JKT-005-GRY-S', 'JKT005GRYS', 11.5000, 25.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(299, 1, 27, 4, 3, 'JKT-005-GRY-M', 'JKT005GRYM', 11.5000, 25.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(300, 1, 27, 5, 3, 'JKT-005-GRY-L', 'JKT005GRYL', 11.5000, 25.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(301, 1, 27, 6, 3, 'JKT-005-GRY-XL', 'JKT005GRYXL', 11.5000, 25.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(302, 1, 27, 7, 3, 'JKT-005-GRY-2XL', 'JKT005GRY2XL', 11.5000, 25.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(303, 1, 27, 3, 10, 'JKT-005-PUR-S', 'JKT005PURS', 11.5000, 25.9000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(304, 1, 27, 4, 10, 'JKT-005-PUR-M', 'JKT005PURM', 11.5000, 25.9000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(305, 1, 27, 5, 10, 'JKT-005-PUR-L', 'JKT005PURL', 11.5000, 25.9000, 12, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(306, 1, 27, 6, 10, 'JKT-005-PUR-XL', 'JKT005PURXL', 11.5000, 25.9000, 13, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(307, 1, 27, 7, 10, 'JKT-005-PUR-2XL', 'JKT005PUR2XL', 11.5000, 25.9000, 14, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(308, 1, 28, 3, 1, 'SPORT-002-BLK-S', 'SPORT002BLKS', 6.5000, 14.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(309, 1, 28, 4, 1, 'SPORT-002-BLK-M', 'SPORT002BLKM', 6.5000, 14.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(310, 1, 28, 5, 1, 'SPORT-002-BLK-L', 'SPORT002BLKL', 6.5000, 14.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(311, 1, 28, 6, 1, 'SPORT-002-BLK-XL', 'SPORT002BLKXL', 6.5000, 14.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(312, 1, 28, 7, 1, 'SPORT-002-BLK-2XL', 'SPORT002BLK2XL', 6.5000, 14.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(313, 1, 28, 3, 4, 'SPORT-002-NVY-S', 'SPORT002NVYS', 6.5000, 14.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(314, 1, 28, 4, 4, 'SPORT-002-NVY-M', 'SPORT002NVYM', 6.5000, 14.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(315, 1, 28, 5, 4, 'SPORT-002-NVY-L', 'SPORT002NVYL', 6.5000, 14.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(316, 1, 28, 6, 4, 'SPORT-002-NVY-XL', 'SPORT002NVYXL', 6.5000, 14.9000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(317, 1, 28, 7, 4, 'SPORT-002-NVY-2XL', 'SPORT002NVY2XL', 6.5000, 14.9000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(318, 1, 29, 3, 1, 'DRS-003-BLK-S', 'DRS003BLKS', 34.0000, 75.0000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(319, 1, 29, 4, 1, 'DRS-003-BLK-M', 'DRS003BLKM', 34.0000, 75.0000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(320, 1, 29, 5, 1, 'DRS-003-BLK-L', 'DRS003BLKL', 34.0000, 75.0000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(321, 1, 29, 3, 10, 'DRS-003-PUR-S', 'DRS003PURS', 34.0000, 75.0000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(322, 1, 29, 4, 10, 'DRS-003-PUR-M', 'DRS003PURM', 34.0000, 75.0000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(323, 1, 29, 5, 10, 'DRS-003-PUR-L', 'DRS003PURL', 34.0000, 75.0000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(324, 1, 29, 3, 4, 'DRS-003-NVY-S', 'DRS003NVYS', 34.0000, 75.0000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(325, 1, 29, 4, 4, 'DRS-003-NVY-M', 'DRS003NVYM', 34.0000, 75.0000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(326, 1, 29, 5, 4, 'DRS-003-NVY-L', 'DRS003NVYL', 34.0000, 75.0000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(327, 1, 30, NULL, 21, 'GNT-001-MLT', 'GNT001MLT', 12.0000, 26.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(328, 1, 30, NULL, 18, 'GNT-001-GLD', 'GNT001GLD', 12.0000, 26.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(329, 1, 30, NULL, 9, 'GNT-001-PNK', 'GNT001PNK', 12.0000, 26.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(330, 1, 31, NULL, 16, 'SHW-001-BGE', 'SHW001BGE', 7.0000, 15.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(331, 1, 31, NULL, 3, 'SHW-001-GRY', 'SHW001GRY', 7.0000, 15.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(332, 1, 31, NULL, 8, 'SHW-001-MAR', 'SHW001MAR', 7.0000, 15.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(333, 1, 32, NULL, 21, 'SCF-001-MLT', 'SCF001MLT', 4.5000, 10.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(334, 1, 32, NULL, 9, 'SCF-001-PNK', 'SCF001PNK', 4.5000, 10.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(335, 1, 32, NULL, 6, 'SCF-001-SKY', 'SCF001SKY', 4.5000, 10.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(336, 1, 33, 21, 1, 'BOY-001-BLK-3-4Y', 'BOY001BLK34Y', 5.2000, 12.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(337, 1, 33, 22, 1, 'BOY-001-BLK-5-6Y', 'BOY001BLK56Y', 5.2000, 12.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(338, 1, 33, 23, 1, 'BOY-001-BLK-7-8Y', 'BOY001BLK78Y', 5.2000, 12.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(339, 1, 33, 24, 1, 'BOY-001-BLK-9-10Y', 'BOY001BLK910Y', 5.2000, 12.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(340, 1, 33, 21, 2, 'BOY-001-WHT-3-4Y', 'BOY001WHT34Y', 5.2000, 12.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(341, 1, 33, 22, 2, 'BOY-001-WHT-5-6Y', 'BOY001WHT56Y', 5.2000, 12.5000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(342, 1, 33, 23, 2, 'BOY-001-WHT-7-8Y', 'BOY001WHT78Y', 5.2000, 12.5000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(343, 1, 33, 24, 2, 'BOY-001-WHT-9-10Y', 'BOY001WHT910Y', 5.2000, 12.5000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(344, 1, 33, 21, 5, 'BOY-001-BLU-3-4Y', 'BOY001BLU34Y', 5.2000, 12.5000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(345, 1, 33, 22, 5, 'BOY-001-BLU-5-6Y', 'BOY001BLU56Y', 5.2000, 12.5000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(346, 1, 33, 23, 5, 'BOY-001-BLU-7-8Y', 'BOY001BLU78Y', 5.2000, 12.5000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(347, 1, 33, 24, 5, 'BOY-001-BLU-9-10Y', 'BOY001BLU910Y', 5.2000, 12.5000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(348, 1, 34, 21, 9, 'GRL-001-PNK-3-4Y', 'GRL001PNK34Y', 7.5000, 17.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(349, 1, 34, 22, 9, 'GRL-001-PNK-5-6Y', 'GRL001PNK56Y', 7.5000, 17.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(350, 1, 34, 23, 9, 'GRL-001-PNK-7-8Y', 'GRL001PNK78Y', 7.5000, 17.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(351, 1, 34, 24, 9, 'GRL-001-PNK-9-10Y', 'GRL001PNK910Y', 7.5000, 17.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(352, 1, 34, 21, 10, 'GRL-001-PUR-3-4Y', 'GRL001PUR34Y', 7.5000, 17.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(353, 1, 34, 22, 10, 'GRL-001-PUR-5-6Y', 'GRL001PUR56Y', 7.5000, 17.5000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(354, 1, 34, 23, 10, 'GRL-001-PUR-7-8Y', 'GRL001PUR78Y', 7.5000, 17.5000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(355, 1, 34, 24, 10, 'GRL-001-PUR-9-10Y', 'GRL001PUR910Y', 7.5000, 17.5000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(356, 1, 34, 21, 13, 'GRL-001-YEL-3-4Y', 'GRL001YEL34Y', 7.5000, 17.5000, 8, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(357, 1, 34, 22, 13, 'GRL-001-YEL-5-6Y', 'GRL001YEL56Y', 7.5000, 17.5000, 9, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(358, 1, 34, 23, 13, 'GRL-001-YEL-7-8Y', 'GRL001YEL78Y', 7.5000, 17.5000, 10, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(359, 1, 34, 24, 13, 'GRL-001-YEL-9-10Y', 'GRL001YEL910Y', 7.5000, 17.5000, 11, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(360, 1, 35, 20, 17, 'BBY-001-CRM-1-2Y', 'BBY001CRM12Y', 4.8000, 11.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(361, 1, 35, 21, 17, 'BBY-001-CRM-3-4Y', 'BBY001CRM34Y', 4.8000, 11.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(362, 1, 35, 20, 6, 'BBY-001-SKY-1-2Y', 'BBY001SKY12Y', 4.8000, 11.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(363, 1, 35, 21, 6, 'BBY-001-SKY-3-4Y', 'BBY001SKY34Y', 4.8000, 11.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(364, 1, 36, 21, 2, 'SCH-001-WHT-3-4Y', 'SCH001WHT34Y', 4.0000, 9.0000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(365, 1, 36, 22, 2, 'SCH-001-WHT-5-6Y', 'SCH001WHT56Y', 4.0000, 9.0000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(366, 1, 36, 23, 2, 'SCH-001-WHT-7-8Y', 'SCH001WHT78Y', 4.0000, 9.0000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(367, 1, 36, 24, 2, 'SCH-001-WHT-9-10Y', 'SCH001WHT910Y', 4.0000, 9.0000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(368, 1, 36, 21, 6, 'SCH-001-SKY-3-4Y', 'SCH001SKY34Y', 4.0000, 9.0000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(369, 1, 36, 22, 6, 'SCH-001-SKY-5-6Y', 'SCH001SKY56Y', 4.0000, 9.0000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(370, 1, 36, 23, 6, 'SCH-001-SKY-7-8Y', 'SCH001SKY78Y', 4.0000, 9.0000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(371, 1, 36, 24, 6, 'SCH-001-SKY-9-10Y', 'SCH001SKY910Y', 4.0000, 9.0000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(372, 1, 37, 21, 4, 'SCH-002-NVY-3-4Y', 'SCH002NVY34Y', 4.8000, 10.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(373, 1, 37, 22, 4, 'SCH-002-NVY-5-6Y', 'SCH002NVY56Y', 4.8000, 10.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(374, 1, 37, 23, 4, 'SCH-002-NVY-7-8Y', 'SCH002NVY78Y', 4.8000, 10.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(375, 1, 37, 24, 4, 'SCH-002-NVY-9-10Y', 'SCH002NVY910Y', 4.8000, 10.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(376, 1, 37, 21, 1, 'SCH-002-BLK-3-4Y', 'SCH002BLK34Y', 4.8000, 10.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(377, 1, 37, 22, 1, 'SCH-002-BLK-5-6Y', 'SCH002BLK56Y', 4.8000, 10.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(378, 1, 37, 23, 1, 'SCH-002-BLK-7-8Y', 'SCH002BLK78Y', 4.8000, 10.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(379, 1, 37, 24, 1, 'SCH-002-BLK-9-10Y', 'SCH002BLK910Y', 4.8000, 10.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(380, 1, 38, 22, 3, 'BOY-002-GRY-5-6Y', 'BOY002GRY56Y', 6.2000, 14.5000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(381, 1, 38, 23, 3, 'BOY-002-GRY-7-8Y', 'BOY002GRY78Y', 6.2000, 14.5000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(382, 1, 38, 24, 3, 'BOY-002-GRY-9-10Y', 'BOY002GRY910Y', 6.2000, 14.5000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(383, 1, 38, 22, 7, 'BOY-002-RED-5-6Y', 'BOY002RED56Y', 6.2000, 14.5000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(384, 1, 38, 23, 7, 'BOY-002-RED-7-8Y', 'BOY002RED78Y', 6.2000, 14.5000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(385, 1, 38, 24, 7, 'BOY-002-RED-9-10Y', 'BOY002RED910Y', 6.2000, 14.5000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(386, 1, 39, 10, 15, 'KID-001-BRN-28', 'KID001BRN28', 5.5000, 12.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(387, 1, 39, 11, 15, 'KID-001-BRN-30', 'KID001BRN30', 5.5000, 12.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(388, 1, 39, 12, 15, 'KID-001-BRN-32', 'KID001BRN32', 5.5000, 12.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(389, 1, 39, 13, 15, 'KID-001-BRN-34', 'KID001BRN34', 5.5000, 12.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(390, 1, 39, 10, 1, 'KID-001-BLK-28', 'KID001BLK28', 5.5000, 12.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(391, 1, 39, 11, 1, 'KID-001-BLK-30', 'KID001BLK30', 5.5000, 12.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(392, 1, 39, 12, 1, 'KID-001-BLK-32', 'KID001BLK32', 5.5000, 12.9000, 6, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(393, 1, 39, 13, 1, 'KID-001-BLK-34', 'KID001BLK34', 5.5000, 12.9000, 7, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(394, 1, 40, 16, 1, 'MEN-002-BLK-40', 'MEN002BLK40', 21.0000, 46.9000, 0, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(395, 1, 40, 17, 1, 'MEN-002-BLK-42', 'MEN002BLK42', 21.0000, 46.9000, 1, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(396, 1, 40, 18, 1, 'MEN-002-BLK-44', 'MEN002BLK44', 21.0000, 46.9000, 2, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(397, 1, 40, 16, 15, 'MEN-002-BRN-40', 'MEN002BRN40', 21.0000, 46.9000, 3, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(398, 1, 40, 17, 15, 'MEN-002-BRN-42', 'MEN002BRN42', 21.0000, 46.9000, 4, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(399, 1, 40, 18, 15, 'MEN-002-BRN-44', 'MEN002BRN44', 21.0000, 46.9000, 5, 0, 1, '2026-09-23 13:36:31', '2026-09-23 13:36:31'),
(400, 1, 41, 16, 2, 'SNK-001-WHT-40', 'SNK001WHT40', 16.5000, 36.9000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(401, 1, 41, 17, 2, 'SNK-001-WHT-42', 'SNK001WHT42', 16.5000, 36.9000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(402, 1, 41, 18, 2, 'SNK-001-WHT-44', 'SNK001WHT44', 16.5000, 36.9000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32');
INSERT INTO `product_variants` (`id`, `company_id`, `product_id`, `size_id`, `color_id`, `sku`, `barcode`, `cost_price`, `sale_price`, `position`, `is_default`, `is_active`, `created_at`, `updated_at`) VALUES
(403, 1, 41, 16, 1, 'SNK-001-BLK-40', 'SNK001BLK40', 16.5000, 36.9000, 3, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(404, 1, 41, 17, 1, 'SNK-001-BLK-42', 'SNK001BLK42', 16.5000, 36.9000, 4, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(405, 1, 41, 18, 1, 'SNK-001-BLK-44', 'SNK001BLK44', 16.5000, 36.9000, 5, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(406, 1, 41, 16, 4, 'SNK-001-NVY-40', 'SNK001NVY40', 16.5000, 36.9000, 6, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(407, 1, 41, 17, 4, 'SNK-001-NVY-42', 'SNK001NVY42', 16.5000, 36.9000, 7, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(408, 1, 41, 18, 4, 'SNK-001-NVY-44', 'SNK001NVY44', 16.5000, 36.9000, 8, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(409, 1, 42, 16, 15, 'SND-001-BRN-40', 'SND001BRN40', 8.5000, 19.5000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(410, 1, 42, 17, 15, 'SND-001-BRN-42', 'SND001BRN42', 8.5000, 19.5000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(411, 1, 42, 18, 15, 'SND-001-BRN-44', 'SND001BRN44', 8.5000, 19.5000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(412, 1, 42, 16, 1, 'SND-001-BLK-40', 'SND001BLK40', 8.5000, 19.5000, 3, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(413, 1, 42, 17, 1, 'SND-001-BLK-42', 'SND001BLK42', 8.5000, 19.5000, 4, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(414, 1, 42, 18, 1, 'SND-001-BLK-44', 'SND001BLK44', 8.5000, 19.5000, 5, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(415, 1, 43, 14, 1, 'WMN-001-BLK-36', 'WMN001BLK36', 15.0000, 34.5000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(416, 1, 43, 15, 1, 'WMN-001-BLK-38', 'WMN001BLK38', 15.0000, 34.5000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(417, 1, 43, 16, 1, 'WMN-001-BLK-40', 'WMN001BLK40', 15.0000, 34.5000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(418, 1, 43, 14, 8, 'WMN-001-MAR-36', 'WMN001MAR36', 15.0000, 34.5000, 3, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(419, 1, 43, 15, 8, 'WMN-001-MAR-38', 'WMN001MAR38', 15.0000, 34.5000, 4, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(420, 1, 43, 16, 8, 'WMN-001-MAR-40', 'WMN001MAR40', 15.0000, 34.5000, 5, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(421, 1, 43, 14, 17, 'WMN-001-CRM-36', 'WMN001CRM36', 15.0000, 34.5000, 6, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(422, 1, 43, 15, 17, 'WMN-001-CRM-38', 'WMN001CRM38', 15.0000, 34.5000, 7, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(423, 1, 43, 16, 17, 'WMN-001-CRM-40', 'WMN001CRM40', 15.0000, 34.5000, 8, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(424, 1, 44, 14, 2, 'SNK-002-WHT-36', 'SNK002WHT36', 13.5000, 30.9000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(425, 1, 44, 15, 2, 'SNK-002-WHT-38', 'SNK002WHT38', 13.5000, 30.9000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(426, 1, 44, 16, 2, 'SNK-002-WHT-40', 'SNK002WHT40', 13.5000, 30.9000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(427, 1, 44, 14, 9, 'SNK-002-PNK-36', 'SNK002PNK36', 13.5000, 30.9000, 3, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(428, 1, 44, 15, 9, 'SNK-002-PNK-38', 'SNK002PNK38', 13.5000, 30.9000, 4, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(429, 1, 44, 16, 9, 'SNK-002-PNK-40', 'SNK002PNK40', 13.5000, 30.9000, 5, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(430, 1, 45, 14, 1, 'WMN-002-BLK-36', 'WMN002BLK36', 11.0000, 25.5000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(431, 1, 45, 15, 1, 'WMN-002-BLK-38', 'WMN002BLK38', 11.0000, 25.5000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(432, 1, 45, 16, 1, 'WMN-002-BLK-40', 'WMN002BLK40', 11.0000, 25.5000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(433, 1, 45, 14, 16, 'WMN-002-BGE-36', 'WMN002BGE36', 11.0000, 25.5000, 3, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(434, 1, 45, 15, 16, 'WMN-002-BGE-38', 'WMN002BGE38', 11.0000, 25.5000, 4, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(435, 1, 45, 16, 16, 'WMN-002-BGE-40', 'WMN002BGE40', 11.0000, 25.5000, 5, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(436, 1, 46, NULL, 15, 'BLT-001-BRN', 'BLT001BRN', 5.0000, 12.0000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(437, 1, 46, NULL, 1, 'BLT-001-BLK', 'BLT001BLK', 5.0000, 12.0000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(438, 1, 47, NULL, 19, 'WCH-001-SLV', 'WCH001SLV', 18.0000, 39.9000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(439, 1, 47, NULL, 18, 'WCH-001-GLD', 'WCH001GLD', 18.0000, 39.9000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(440, 1, 48, NULL, 1, 'CAP-001-BLK', 'CAP001BLK', 3.8000, 9.0000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(441, 1, 48, NULL, 2, 'CAP-001-WHT', 'CAP001WHT', 3.8000, 9.0000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(442, 1, 48, NULL, 4, 'CAP-001-NVY', 'CAP001NVY', 3.8000, 9.0000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(443, 1, 49, NULL, 1, 'BKP-001-BLK', 'BKP001BLK', 14.5000, 32.5000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(444, 1, 49, NULL, 3, 'BKP-001-GRY', 'BKP001GRY', 14.5000, 32.5000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(445, 1, 49, NULL, 4, 'BKP-001-NVY', 'BKP001NVY', 14.5000, 32.5000, 2, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(446, 1, 50, NULL, 1, 'TRV-001-BLK', 'TRV001BLK', 28.0000, 62.0000, 0, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32'),
(447, 1, 50, NULL, 4, 'TRV-001-NVY', 'TRV001NVY', 28.0000, 62.0000, 1, 0, 1, '2026-09-23 13:36:32', '2026-09-23 13:36:32');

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

--
-- Dumping data for table `purchase_invoices`
--

INSERT INTO `purchase_invoices` (`id`, `company_id`, `branch_id`, `supplier_id`, `purchase_order_id`, `goods_receipt_id`, `invoice_no`, `supplier_invoice_no`, `invoice_date`, `due_date`, `status`, `subtotal`, `tax_amount`, `discount_amount`, `total_amount`, `paid_amount`, `journal_entry_id`, `notes`, `posted_by`, `posted_at`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 4, 1, NULL, 'PI-00001', NULL, '2026-09-23', NULL, 'posted', 21.2000, 0.0000, 0.0000, 21.2000, 0.0000, 2, 'Auto-billed on approve PO-00001', 1, '2026-09-23 16:16:09', 1, '2026-09-23 16:16:09', '2026-09-23 16:16:09');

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

--
-- Dumping data for table `purchase_invoice_items`
--

INSERT INTO `purchase_invoice_items` (`id`, `purchase_invoice_id`, `product_id`, `variant_id`, `unit_id`, `quantity`, `unit_cost`, `tax_rate`, `discount_amount`, `line_total`) VALUES
(1, 1, 33, NULL, 33, 1.0000, 5.2000, 0.0000, 0.0000, 5.2000),
(2, 1, 38, NULL, 1, 1.0000, 6.2000, 0.0000, 0.0000, 6.2000),
(3, 1, 6, NULL, 1, 1.0000, 9.8000, 0.0000, 0.0000, 9.8000);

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
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchase_orders`
--

INSERT INTO `purchase_orders` (`id`, `company_id`, `branch_id`, `location_id`, `supplier_id`, `purchase_request_id`, `po_no`, `po_date`, `expected_date`, `status`, `subtotal`, `tax_amount`, `discount_amount`, `total_amount`, `notes`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 4, NULL, 'PO-00001', '2026-09-23', NULL, 'received', 21.2000, 0.0000, 0.0000, 21.2000, NULL, 1, '2026-09-23 16:16:09', 1, '2026-09-23 16:15:38', '2026-09-23 16:16:09');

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

--
-- Dumping data for table `purchase_order_items`
--

INSERT INTO `purchase_order_items` (`id`, `purchase_order_id`, `product_id`, `variant_id`, `unit_id`, `quantity`, `qty_received`, `qty_returned`, `unit_cost`, `tax_rate`, `discount_amount`, `line_total`, `qty_short`) VALUES
(1, 1, 33, NULL, 33, 1.0000, 1.0000, 0.0000, 5.2000, 0.0000, 0.0000, 5.2000, 0.0000),
(2, 1, 38, NULL, 1, 1.0000, 1.0000, 0.0000, 6.2000, 0.0000, 0.0000, 6.2000, 0.0000),
(3, 1, 6, NULL, 1, 1.0000, 1.0000, 0.0000, 9.8000, 0.0000, 0.0000, 9.8000, 0.0000);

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
(2, 309),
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
(3, 309),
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
(6, 309);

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
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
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
(1, 1, 'invoice_footer', 'Thank you for shopping with Look 90.', '2026-09-13 01:43:42', '2026-09-23 13:33:50'),
(2, 1, 'pos_default_customer', '1', '2026-09-13 01:43:42', '2026-09-13 01:43:42'),
(3, 1, 'logo_path', 'branding/logo-main-1-1789387789.png', '2026-09-14 00:06:05', '2026-09-14 15:09:49'),
(4, 1, 'system_name', 'Look 90', '2026-09-14 00:07:21', '2026-09-23 13:33:50'),
(5, 1, 'system_short_name', 'Look 90', '2026-09-14 00:07:21', '2026-09-23 13:33:50'),
(6, 1, 'login_subtitle', 'Sign in to Look 90', '2026-09-14 00:07:21', '2026-09-23 13:33:50'),
(7, 1, 'footer_text', '© 2026 Abu-hurera Trading Co.', '2026-09-14 00:07:21', '2026-09-14 15:09:34'),
(8, 1, 'phone_2', '', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(9, 1, 'smtp_host', 'smtp.gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(10, 1, 'smtp_port', '587', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(11, 1, 'smtp_user', 'warsantech7@gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(12, 1, 'smtp_from_email', 'warsantech7@gmail.com', '2026-09-14 15:09:34', '2026-09-14 15:09:34'),
(13, 1, 'smtp_from_name', 'Look 90 Clothing Store', '2026-09-14 15:09:34', '2026-09-23 13:33:50'),
(14, 1, 'icon_logo_path', 'branding/logo-icon-1-1789999946.png', '2026-09-14 15:09:53', '2026-09-23 16:15:57'),
(15, 1, 'favicon_path', 'branding/logo-favicon-1-1789999948.png', '2026-09-14 15:09:57', '2026-09-23 16:15:57'),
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

--
-- Dumping data for table `sizes`
--

INSERT INTO `sizes` (`id`, `company_id`, `name`, `code`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'XXS', 'XXS', 10, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(2, 1, 'XS', 'XS', 20, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(3, 1, 'S', 'S', 30, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(4, 1, 'M', 'M', 40, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(5, 1, 'L', 'L', 50, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(6, 1, 'XL', 'XL', 60, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(7, 1, 'XXL', '2XL', 70, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(8, 1, '3XL', '3XL', 80, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(9, 1, '4XL', '4XL', 90, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(10, 1, '28', '28', 100, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(11, 1, '30', '30', 110, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(12, 1, '32', '32', 120, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(13, 1, '34', '34', 130, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(14, 1, '36', '36', 140, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(15, 1, '38', '38', 150, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(16, 1, '40', '40', 160, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(17, 1, '42', '42', 170, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(18, 1, '44', '44', 180, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(19, 1, '46', '46', 190, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(20, 1, '1-2Y', '1-2Y', 200, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(21, 1, '3-4Y', '3-4Y', 210, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(22, 1, '5-6Y', '5-6Y', 220, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(23, 1, '7-8Y', '7-8Y', 230, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(24, 1, '9-10Y', '9-10Y', 240, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(25, 1, 'Free', 'FREE', 250, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36');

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

--
-- Dumping data for table `stock_balances`
--

INSERT INTO `stock_balances` (`id`, `company_id`, `branch_id`, `location_id`, `product_id`, `variant_id`, `batch_id`, `quantity`, `reserved_quantity`, `available_quantity`, `avg_cost`, `updated_at`) VALUES
(1, 1, 1, 1, 1, 1, NULL, 13.0000, 0.0000, 13.0000, 4.2000, '2026-09-23 13:36:30'),
(2, 1, 1, 1, 1, 7, NULL, 7.0000, 0.0000, 7.0000, 4.2000, '2026-09-23 13:36:30'),
(3, 1, 1, 1, 1, 19, NULL, 16.0000, 0.0000, 16.0000, 4.2000, '2026-09-23 13:36:30'),
(4, 1, 1, 1, 1, 13, NULL, 18.0000, 0.0000, 18.0000, 4.2000, '2026-09-23 13:36:30'),
(5, 1, 1, 1, 1, 2, NULL, 16.0000, 0.0000, 16.0000, 4.2000, '2026-09-23 13:36:30'),
(6, 1, 1, 1, 1, 8, NULL, 9.0000, 0.0000, 9.0000, 4.2000, '2026-09-23 13:36:30'),
(7, 1, 1, 1, 1, 20, NULL, 16.0000, 0.0000, 16.0000, 4.2000, '2026-09-23 13:36:30'),
(8, 1, 1, 1, 1, 14, NULL, 14.0000, 0.0000, 14.0000, 4.2000, '2026-09-23 13:36:30'),
(9, 1, 1, 1, 1, 9, NULL, 11.0000, 0.0000, 11.0000, 4.2000, '2026-09-23 13:36:30'),
(10, 1, 1, 1, 1, 21, NULL, 23.0000, 0.0000, 23.0000, 4.2000, '2026-09-23 13:36:30'),
(11, 1, 1, 1, 1, 15, NULL, 17.0000, 0.0000, 17.0000, 4.2000, '2026-09-23 13:36:30'),
(12, 1, 1, 1, 1, 4, NULL, 28.0000, 0.0000, 28.0000, 4.2000, '2026-09-23 13:36:30'),
(13, 1, 1, 1, 1, 10, NULL, 6.0000, 0.0000, 6.0000, 4.2000, '2026-09-23 13:36:30'),
(14, 1, 1, 1, 1, 22, NULL, 7.0000, 0.0000, 7.0000, 4.2000, '2026-09-23 13:36:30'),
(15, 1, 1, 1, 1, 16, NULL, 5.0000, 0.0000, 5.0000, 4.2000, '2026-09-23 13:36:30'),
(16, 1, 1, 1, 1, 5, NULL, 5.0000, 0.0000, 5.0000, 4.2000, '2026-09-23 13:36:30'),
(17, 1, 1, 1, 1, 23, NULL, 8.0000, 0.0000, 8.0000, 4.2000, '2026-09-23 13:36:30'),
(18, 1, 1, 1, 1, 17, NULL, 14.0000, 0.0000, 14.0000, 4.2000, '2026-09-23 13:36:30'),
(19, 1, 1, 1, 1, 6, NULL, 27.0000, 0.0000, 27.0000, 4.2000, '2026-09-23 13:36:30'),
(20, 1, 1, 1, 1, 12, NULL, 19.0000, 0.0000, 19.0000, 4.2000, '2026-09-23 13:36:30'),
(21, 1, 1, 1, 1, 24, NULL, 21.0000, 0.0000, 21.0000, 4.2000, '2026-09-23 13:36:30'),
(22, 1, 1, 1, 1, 18, NULL, 22.0000, 0.0000, 22.0000, 4.2000, '2026-09-23 13:36:30'),
(23, 1, 1, 1, 2, 25, NULL, 19.0000, 0.0000, 19.0000, 6.8000, '2026-09-23 13:36:30'),
(24, 1, 1, 1, 2, 30, NULL, 30.0000, 0.0000, 30.0000, 6.8000, '2026-09-23 13:36:30'),
(25, 1, 1, 1, 2, 26, NULL, 11.0000, 0.0000, 11.0000, 6.8000, '2026-09-23 13:36:30'),
(26, 1, 1, 1, 2, 31, NULL, 7.0000, 0.0000, 7.0000, 6.8000, '2026-09-23 13:36:30'),
(27, 1, 1, 1, 2, 36, NULL, 5.0000, 0.0000, 5.0000, 6.8000, '2026-09-23 13:36:30'),
(28, 1, 1, 1, 2, 27, NULL, 6.0000, 0.0000, 6.0000, 6.8000, '2026-09-23 13:36:30'),
(29, 1, 1, 1, 2, 32, NULL, 27.0000, 0.0000, 27.0000, 6.8000, '2026-09-23 13:36:30'),
(30, 1, 1, 1, 2, 37, NULL, 20.0000, 0.0000, 20.0000, 6.8000, '2026-09-23 13:36:30'),
(31, 1, 1, 1, 2, 28, NULL, 20.0000, 0.0000, 20.0000, 6.8000, '2026-09-23 13:36:30'),
(32, 1, 1, 1, 2, 33, NULL, 8.0000, 0.0000, 8.0000, 6.8000, '2026-09-23 13:36:30'),
(33, 1, 1, 1, 2, 29, NULL, 4.0000, 0.0000, 4.0000, 6.8000, '2026-09-23 13:36:30'),
(34, 1, 1, 1, 2, 34, NULL, 27.0000, 0.0000, 27.0000, 6.8000, '2026-09-23 13:36:30'),
(35, 1, 1, 1, 2, 39, NULL, 11.0000, 0.0000, 11.0000, 6.8000, '2026-09-23 13:36:30'),
(36, 1, 1, 1, 3, 40, NULL, 12.0000, 0.0000, 12.0000, 8.5000, '2026-09-23 13:36:30'),
(37, 1, 1, 1, 3, 45, NULL, 11.0000, 0.0000, 11.0000, 8.5000, '2026-09-23 13:36:30'),
(38, 1, 1, 1, 3, 41, NULL, 4.0000, 0.0000, 4.0000, 8.5000, '2026-09-23 13:36:30'),
(39, 1, 1, 1, 3, 46, NULL, 26.0000, 0.0000, 26.0000, 8.5000, '2026-09-23 13:36:30'),
(40, 1, 1, 1, 3, 42, NULL, 27.0000, 0.0000, 27.0000, 8.5000, '2026-09-23 13:36:30'),
(41, 1, 1, 1, 3, 43, NULL, 16.0000, 0.0000, 16.0000, 8.5000, '2026-09-23 13:36:30'),
(42, 1, 1, 1, 3, 48, NULL, 9.0000, 0.0000, 9.0000, 8.5000, '2026-09-23 13:36:30'),
(43, 1, 1, 1, 3, 44, NULL, 24.0000, 0.0000, 24.0000, 8.5000, '2026-09-23 13:36:30'),
(44, 1, 1, 1, 3, 49, NULL, 9.0000, 0.0000, 9.0000, 8.5000, '2026-09-23 13:36:30'),
(45, 1, 1, 1, 4, 50, NULL, 25.0000, 0.0000, 25.0000, 7.2000, '2026-09-23 13:36:30'),
(46, 1, 1, 1, 4, 55, NULL, 18.0000, 0.0000, 18.0000, 7.2000, '2026-09-23 13:36:30'),
(47, 1, 1, 1, 4, 60, NULL, 22.0000, 0.0000, 22.0000, 7.2000, '2026-09-23 13:36:30'),
(48, 1, 1, 1, 4, 51, NULL, 6.0000, 0.0000, 6.0000, 7.2000, '2026-09-23 13:36:30'),
(49, 1, 1, 1, 4, 61, NULL, 23.0000, 0.0000, 23.0000, 7.2000, '2026-09-23 13:36:30'),
(50, 1, 1, 1, 4, 52, NULL, 29.0000, 0.0000, 29.0000, 7.2000, '2026-09-23 13:36:30'),
(51, 1, 1, 1, 4, 57, NULL, 7.0000, 0.0000, 7.0000, 7.2000, '2026-09-23 13:36:30'),
(52, 1, 1, 1, 4, 62, NULL, 13.0000, 0.0000, 13.0000, 7.2000, '2026-09-23 13:36:30'),
(53, 1, 1, 1, 4, 53, NULL, 14.0000, 0.0000, 14.0000, 7.2000, '2026-09-23 13:36:30'),
(54, 1, 1, 1, 4, 58, NULL, 26.0000, 0.0000, 26.0000, 7.2000, '2026-09-23 13:36:30'),
(55, 1, 1, 1, 4, 63, NULL, 7.0000, 0.0000, 7.0000, 7.2000, '2026-09-23 13:36:30'),
(56, 1, 1, 1, 4, 54, NULL, 9.0000, 0.0000, 9.0000, 7.2000, '2026-09-23 13:36:30'),
(57, 1, 1, 1, 4, 64, NULL, 13.0000, 0.0000, 13.0000, 7.2000, '2026-09-23 13:36:30'),
(58, 1, 1, 1, 5, 70, NULL, 14.0000, 0.0000, 14.0000, 11.0000, '2026-09-23 13:36:30'),
(59, 1, 1, 1, 5, 65, NULL, 23.0000, 0.0000, 23.0000, 11.0000, '2026-09-23 13:36:30'),
(60, 1, 1, 1, 5, 71, NULL, 10.0000, 0.0000, 10.0000, 11.0000, '2026-09-23 13:36:30'),
(61, 1, 1, 1, 5, 66, NULL, 12.0000, 0.0000, 12.0000, 11.0000, '2026-09-23 13:36:30'),
(62, 1, 1, 1, 5, 72, NULL, 27.0000, 0.0000, 27.0000, 11.0000, '2026-09-23 13:36:30'),
(63, 1, 1, 1, 5, 67, NULL, 14.0000, 0.0000, 14.0000, 11.0000, '2026-09-23 13:36:30'),
(64, 1, 1, 1, 5, 73, NULL, 10.0000, 0.0000, 10.0000, 11.0000, '2026-09-23 13:36:30'),
(65, 1, 1, 1, 5, 74, NULL, 4.0000, 0.0000, 4.0000, 11.0000, '2026-09-23 13:36:30'),
(66, 1, 1, 1, 5, 69, NULL, 19.0000, 0.0000, 19.0000, 11.0000, '2026-09-23 13:36:30'),
(67, 1, 1, 1, 6, 85, NULL, 4.0000, 0.0000, 4.0000, 9.8000, '2026-09-23 13:36:30'),
(68, 1, 1, 1, 6, 80, NULL, 7.0000, 0.0000, 7.0000, 9.8000, '2026-09-23 13:36:30'),
(69, 1, 1, 1, 6, 75, NULL, 29.0000, 0.0000, 29.0000, 9.8000, '2026-09-23 13:36:30'),
(70, 1, 1, 1, 6, 86, NULL, 15.0000, 0.0000, 15.0000, 9.8000, '2026-09-23 13:36:30'),
(71, 1, 1, 1, 6, 81, NULL, 20.0000, 0.0000, 20.0000, 9.8000, '2026-09-23 13:36:30'),
(72, 1, 1, 1, 6, 76, NULL, 20.0000, 0.0000, 20.0000, 9.8000, '2026-09-23 13:36:30'),
(73, 1, 1, 1, 6, 82, NULL, 18.0000, 0.0000, 18.0000, 9.8000, '2026-09-23 13:36:30'),
(74, 1, 1, 1, 6, 77, NULL, 20.0000, 0.0000, 20.0000, 9.8000, '2026-09-23 13:36:30'),
(75, 1, 1, 1, 6, 88, NULL, 25.0000, 0.0000, 25.0000, 9.8000, '2026-09-23 13:36:30'),
(76, 1, 1, 1, 6, 83, NULL, 15.0000, 0.0000, 15.0000, 9.8000, '2026-09-23 13:36:30'),
(77, 1, 1, 1, 6, 78, NULL, 20.0000, 0.0000, 20.0000, 9.8000, '2026-09-23 13:36:30'),
(78, 1, 1, 1, 6, 89, NULL, 9.0000, 0.0000, 9.0000, 9.8000, '2026-09-23 13:36:30'),
(79, 1, 1, 1, 6, 84, NULL, 8.0000, 0.0000, 8.0000, 9.8000, '2026-09-23 13:36:30'),
(80, 1, 1, 1, 6, 79, NULL, 15.0000, 0.0000, 15.0000, 9.8000, '2026-09-23 13:36:30'),
(81, 1, 1, 1, 7, 95, NULL, 5.0000, 0.0000, 5.0000, 10.5000, '2026-09-23 13:36:30'),
(82, 1, 1, 1, 7, 91, NULL, 9.0000, 0.0000, 9.0000, 10.5000, '2026-09-23 13:36:30'),
(83, 1, 1, 1, 7, 96, NULL, 27.0000, 0.0000, 27.0000, 10.5000, '2026-09-23 13:36:30'),
(84, 1, 1, 1, 7, 92, NULL, 26.0000, 0.0000, 26.0000, 10.5000, '2026-09-23 13:36:30'),
(85, 1, 1, 1, 7, 97, NULL, 18.0000, 0.0000, 18.0000, 10.5000, '2026-09-23 13:36:30'),
(86, 1, 1, 1, 7, 93, NULL, 17.0000, 0.0000, 17.0000, 10.5000, '2026-09-23 13:36:30'),
(87, 1, 1, 1, 7, 98, NULL, 8.0000, 0.0000, 8.0000, 10.5000, '2026-09-23 13:36:30'),
(88, 1, 1, 1, 7, 94, NULL, 12.0000, 0.0000, 12.0000, 10.5000, '2026-09-23 13:36:30'),
(89, 1, 1, 1, 8, 100, NULL, 22.0000, 0.0000, 22.0000, 16.0000, '2026-09-23 13:36:30'),
(90, 1, 1, 1, 8, 101, NULL, 30.0000, 0.0000, 30.0000, 16.0000, '2026-09-23 13:36:30'),
(91, 1, 1, 1, 8, 102, NULL, 18.0000, 0.0000, 18.0000, 16.0000, '2026-09-23 13:36:30'),
(92, 1, 1, 1, 8, 103, NULL, 8.0000, 0.0000, 8.0000, 16.0000, '2026-09-23 13:36:30'),
(93, 1, 1, 1, 8, 104, NULL, 13.0000, 0.0000, 13.0000, 16.0000, '2026-09-23 13:36:30'),
(94, 1, 1, 1, 9, 105, NULL, 13.0000, 0.0000, 13.0000, 18.5000, '2026-09-23 13:36:30'),
(95, 1, 1, 1, 9, 108, NULL, 7.0000, 0.0000, 7.0000, 18.5000, '2026-09-23 13:36:30'),
(96, 1, 1, 1, 9, 106, NULL, 23.0000, 0.0000, 23.0000, 18.5000, '2026-09-23 13:36:30'),
(97, 1, 1, 1, 9, 107, NULL, 25.0000, 0.0000, 25.0000, 18.5000, '2026-09-23 13:36:30'),
(98, 1, 1, 1, 9, 110, NULL, 22.0000, 0.0000, 22.0000, 18.5000, '2026-09-23 13:36:30'),
(99, 1, 1, 1, 10, 116, NULL, 6.0000, 0.0000, 6.0000, 12.0000, '2026-09-23 13:36:30'),
(100, 1, 1, 1, 10, 111, NULL, 4.0000, 0.0000, 4.0000, 12.0000, '2026-09-23 13:36:30'),
(101, 1, 1, 1, 10, 121, NULL, 11.0000, 0.0000, 11.0000, 12.0000, '2026-09-23 13:36:30'),
(102, 1, 1, 1, 10, 117, NULL, 13.0000, 0.0000, 13.0000, 12.0000, '2026-09-23 13:36:30'),
(103, 1, 1, 1, 10, 112, NULL, 17.0000, 0.0000, 17.0000, 12.0000, '2026-09-23 13:36:30'),
(104, 1, 1, 1, 10, 122, NULL, 11.0000, 0.0000, 11.0000, 12.0000, '2026-09-23 13:36:30'),
(105, 1, 1, 1, 10, 113, NULL, 23.0000, 0.0000, 23.0000, 12.0000, '2026-09-23 13:36:30'),
(106, 1, 1, 1, 10, 123, NULL, 10.0000, 0.0000, 10.0000, 12.0000, '2026-09-23 13:36:30'),
(107, 1, 1, 1, 10, 119, NULL, 23.0000, 0.0000, 23.0000, 12.0000, '2026-09-23 13:36:30'),
(108, 1, 1, 1, 10, 114, NULL, 4.0000, 0.0000, 4.0000, 12.0000, '2026-09-23 13:36:30'),
(109, 1, 1, 1, 10, 124, NULL, 12.0000, 0.0000, 12.0000, 12.0000, '2026-09-23 13:36:30'),
(110, 1, 1, 1, 10, 120, NULL, 30.0000, 0.0000, 30.0000, 12.0000, '2026-09-23 13:36:30'),
(111, 1, 1, 1, 10, 115, NULL, 20.0000, 0.0000, 20.0000, 12.0000, '2026-09-23 13:36:30'),
(112, 1, 1, 1, 10, 125, NULL, 11.0000, 0.0000, 11.0000, 12.0000, '2026-09-23 13:36:30'),
(113, 1, 1, 1, 11, 131, NULL, 22.0000, 0.0000, 22.0000, 45.0000, '2026-09-23 13:36:30'),
(114, 1, 1, 1, 11, 127, NULL, 20.0000, 0.0000, 20.0000, 45.0000, '2026-09-23 13:36:30'),
(115, 1, 1, 1, 11, 132, NULL, 10.0000, 0.0000, 10.0000, 45.0000, '2026-09-23 13:36:30'),
(116, 1, 1, 1, 11, 128, NULL, 27.0000, 0.0000, 27.0000, 45.0000, '2026-09-23 13:36:30'),
(117, 1, 1, 1, 11, 133, NULL, 14.0000, 0.0000, 14.0000, 45.0000, '2026-09-23 13:36:30'),
(118, 1, 1, 1, 11, 129, NULL, 4.0000, 0.0000, 4.0000, 45.0000, '2026-09-23 13:36:30'),
(119, 1, 1, 1, 11, 134, NULL, 23.0000, 0.0000, 23.0000, 45.0000, '2026-09-23 13:36:30'),
(120, 1, 1, 1, 11, 130, NULL, 12.0000, 0.0000, 12.0000, 45.0000, '2026-09-23 13:36:30'),
(121, 1, 1, 1, 12, 136, NULL, 22.0000, 0.0000, 22.0000, 13.5000, '2026-09-23 13:36:30'),
(122, 1, 1, 1, 12, 146, NULL, 13.0000, 0.0000, 13.0000, 13.5000, '2026-09-23 13:36:30'),
(123, 1, 1, 1, 12, 141, NULL, 29.0000, 0.0000, 29.0000, 13.5000, '2026-09-23 13:36:30'),
(124, 1, 1, 1, 12, 137, NULL, 19.0000, 0.0000, 19.0000, 13.5000, '2026-09-23 13:36:30'),
(125, 1, 1, 1, 12, 147, NULL, 10.0000, 0.0000, 10.0000, 13.5000, '2026-09-23 13:36:30'),
(126, 1, 1, 1, 12, 142, NULL, 6.0000, 0.0000, 6.0000, 13.5000, '2026-09-23 13:36:30'),
(127, 1, 1, 1, 12, 138, NULL, 13.0000, 0.0000, 13.0000, 13.5000, '2026-09-23 13:36:30'),
(128, 1, 1, 1, 12, 148, NULL, 29.0000, 0.0000, 29.0000, 13.5000, '2026-09-23 13:36:30'),
(129, 1, 1, 1, 12, 139, NULL, 18.0000, 0.0000, 18.0000, 13.5000, '2026-09-23 13:36:30'),
(130, 1, 1, 1, 12, 149, NULL, 20.0000, 0.0000, 20.0000, 13.5000, '2026-09-23 13:36:30'),
(131, 1, 1, 1, 12, 144, NULL, 17.0000, 0.0000, 17.0000, 13.5000, '2026-09-23 13:36:30'),
(132, 1, 1, 1, 12, 140, NULL, 30.0000, 0.0000, 30.0000, 13.5000, '2026-09-23 13:36:30'),
(133, 1, 1, 1, 12, 150, NULL, 12.0000, 0.0000, 12.0000, 13.5000, '2026-09-23 13:36:30'),
(134, 1, 1, 1, 12, 145, NULL, 30.0000, 0.0000, 30.0000, 13.5000, '2026-09-23 13:36:30'),
(135, 1, 1, 1, 14, 164, NULL, 21.0000, 0.0000, 21.0000, 5.5000, '2026-09-23 13:36:30'),
(136, 1, 1, 1, 14, 163, NULL, 26.0000, 0.0000, 26.0000, 5.5000, '2026-09-23 13:36:30'),
(137, 1, 1, 1, 14, 161, NULL, 7.0000, 0.0000, 7.0000, 5.5000, '2026-09-23 13:36:30'),
(138, 1, 1, 1, 15, 165, NULL, 8.0000, 0.0000, 8.0000, 22.0000, '2026-09-23 13:36:30'),
(139, 1, 1, 1, 15, 170, NULL, 5.0000, 0.0000, 5.0000, 22.0000, '2026-09-23 13:36:30'),
(140, 1, 1, 1, 15, 166, NULL, 28.0000, 0.0000, 28.0000, 22.0000, '2026-09-23 13:36:30'),
(141, 1, 1, 1, 15, 171, NULL, 7.0000, 0.0000, 7.0000, 22.0000, '2026-09-23 13:36:30'),
(142, 1, 1, 1, 15, 167, NULL, 17.0000, 0.0000, 17.0000, 22.0000, '2026-09-23 13:36:30'),
(143, 1, 1, 1, 15, 172, NULL, 13.0000, 0.0000, 13.0000, 22.0000, '2026-09-23 13:36:30'),
(144, 1, 1, 1, 15, 173, NULL, 12.0000, 0.0000, 12.0000, 22.0000, '2026-09-23 13:36:30'),
(145, 1, 1, 1, 15, 169, NULL, 28.0000, 0.0000, 28.0000, 22.0000, '2026-09-23 13:36:30'),
(146, 1, 1, 1, 15, 174, NULL, 19.0000, 0.0000, 19.0000, 22.0000, '2026-09-23 13:36:30'),
(147, 1, 1, 1, 16, 175, NULL, 28.0000, 0.0000, 28.0000, 3.8000, '2026-09-23 13:36:30'),
(148, 1, 1, 1, 16, 180, NULL, 21.0000, 0.0000, 21.0000, 3.8000, '2026-09-23 13:36:30'),
(149, 1, 1, 1, 16, 176, NULL, 26.0000, 0.0000, 26.0000, 3.8000, '2026-09-23 13:36:30'),
(150, 1, 1, 1, 16, 181, NULL, 19.0000, 0.0000, 19.0000, 3.8000, '2026-09-23 13:36:30'),
(151, 1, 1, 1, 16, 177, NULL, 15.0000, 0.0000, 15.0000, 3.8000, '2026-09-23 13:36:30'),
(152, 1, 1, 1, 16, 178, NULL, 14.0000, 0.0000, 14.0000, 3.8000, '2026-09-23 13:36:31'),
(153, 1, 1, 1, 16, 183, NULL, 7.0000, 0.0000, 7.0000, 3.8000, '2026-09-23 13:36:31'),
(154, 1, 1, 1, 16, 179, NULL, 25.0000, 0.0000, 25.0000, 3.8000, '2026-09-23 13:36:31'),
(155, 1, 1, 1, 16, 184, NULL, 6.0000, 0.0000, 6.0000, 3.8000, '2026-09-23 13:36:31'),
(156, 1, 1, 1, 17, 195, NULL, 28.0000, 0.0000, 28.0000, 14.0000, '2026-09-23 13:36:31'),
(157, 1, 1, 1, 17, 185, NULL, 21.0000, 0.0000, 21.0000, 14.0000, '2026-09-23 13:36:31'),
(158, 1, 1, 1, 17, 190, NULL, 19.0000, 0.0000, 19.0000, 14.0000, '2026-09-23 13:36:31'),
(159, 1, 1, 1, 17, 196, NULL, 10.0000, 0.0000, 10.0000, 14.0000, '2026-09-23 13:36:31'),
(160, 1, 1, 1, 17, 191, NULL, 13.0000, 0.0000, 13.0000, 14.0000, '2026-09-23 13:36:31'),
(161, 1, 1, 1, 17, 197, NULL, 5.0000, 0.0000, 5.0000, 14.0000, '2026-09-23 13:36:31'),
(162, 1, 1, 1, 17, 187, NULL, 22.0000, 0.0000, 22.0000, 14.0000, '2026-09-23 13:36:31'),
(163, 1, 1, 1, 17, 192, NULL, 11.0000, 0.0000, 11.0000, 14.0000, '2026-09-23 13:36:31'),
(164, 1, 1, 1, 17, 198, NULL, 27.0000, 0.0000, 27.0000, 14.0000, '2026-09-23 13:36:31'),
(165, 1, 1, 1, 17, 188, NULL, 20.0000, 0.0000, 20.0000, 14.0000, '2026-09-23 13:36:31'),
(166, 1, 1, 1, 17, 193, NULL, 9.0000, 0.0000, 9.0000, 14.0000, '2026-09-23 13:36:31'),
(167, 1, 1, 1, 17, 199, NULL, 7.0000, 0.0000, 7.0000, 14.0000, '2026-09-23 13:36:31'),
(168, 1, 1, 1, 17, 194, NULL, 18.0000, 0.0000, 18.0000, 14.0000, '2026-09-23 13:36:31'),
(169, 1, 1, 1, 18, 203, NULL, 7.0000, 0.0000, 7.0000, 17.5000, '2026-09-23 13:36:31'),
(170, 1, 1, 1, 18, 200, NULL, 15.0000, 0.0000, 15.0000, 17.5000, '2026-09-23 13:36:31'),
(171, 1, 1, 1, 18, 204, NULL, 12.0000, 0.0000, 12.0000, 17.5000, '2026-09-23 13:36:31'),
(172, 1, 1, 1, 18, 201, NULL, 28.0000, 0.0000, 28.0000, 17.5000, '2026-09-23 13:36:31'),
(173, 1, 1, 1, 18, 205, NULL, 22.0000, 0.0000, 22.0000, 17.5000, '2026-09-23 13:36:31'),
(174, 1, 1, 1, 18, 202, NULL, 7.0000, 0.0000, 7.0000, 17.5000, '2026-09-23 13:36:31'),
(175, 1, 1, 1, 19, 206, NULL, 8.0000, 0.0000, 8.0000, 19.0000, '2026-09-23 13:36:31'),
(176, 1, 1, 1, 19, 216, NULL, 9.0000, 0.0000, 9.0000, 19.0000, '2026-09-23 13:36:31'),
(177, 1, 1, 1, 19, 207, NULL, 10.0000, 0.0000, 10.0000, 19.0000, '2026-09-23 13:36:31'),
(178, 1, 1, 1, 19, 212, NULL, 20.0000, 0.0000, 20.0000, 19.0000, '2026-09-23 13:36:31'),
(179, 1, 1, 1, 19, 217, NULL, 12.0000, 0.0000, 12.0000, 19.0000, '2026-09-23 13:36:31'),
(180, 1, 1, 1, 19, 208, NULL, 8.0000, 0.0000, 8.0000, 19.0000, '2026-09-23 13:36:31'),
(181, 1, 1, 1, 19, 213, NULL, 20.0000, 0.0000, 20.0000, 19.0000, '2026-09-23 13:36:31'),
(182, 1, 1, 1, 19, 218, NULL, 9.0000, 0.0000, 9.0000, 19.0000, '2026-09-23 13:36:31'),
(183, 1, 1, 1, 19, 209, NULL, 24.0000, 0.0000, 24.0000, 19.0000, '2026-09-23 13:36:31'),
(184, 1, 1, 1, 19, 219, NULL, 30.0000, 0.0000, 30.0000, 19.0000, '2026-09-23 13:36:31'),
(185, 1, 1, 1, 19, 210, NULL, 19.0000, 0.0000, 19.0000, 19.0000, '2026-09-23 13:36:31'),
(186, 1, 1, 1, 19, 215, NULL, 12.0000, 0.0000, 12.0000, 19.0000, '2026-09-23 13:36:31'),
(187, 1, 1, 1, 19, 220, NULL, 12.0000, 0.0000, 12.0000, 19.0000, '2026-09-23 13:36:31'),
(188, 1, 1, 1, 20, 221, NULL, 8.0000, 0.0000, 8.0000, 3.2000, '2026-09-23 13:36:31'),
(189, 1, 1, 1, 20, 222, NULL, 4.0000, 0.0000, 4.0000, 3.2000, '2026-09-23 13:36:31'),
(190, 1, 1, 1, 20, 224, NULL, 11.0000, 0.0000, 11.0000, 3.2000, '2026-09-23 13:36:31'),
(191, 1, 1, 1, 20, 225, NULL, 9.0000, 0.0000, 9.0000, 3.2000, '2026-09-23 13:36:31'),
(192, 1, 1, 1, 21, 226, NULL, 28.0000, 0.0000, 28.0000, 8.8000, '2026-09-23 13:36:31'),
(193, 1, 1, 1, 21, 236, NULL, 15.0000, 0.0000, 15.0000, 8.8000, '2026-09-23 13:36:31'),
(194, 1, 1, 1, 21, 231, NULL, 20.0000, 0.0000, 20.0000, 8.8000, '2026-09-23 13:36:31'),
(195, 1, 1, 1, 21, 227, NULL, 26.0000, 0.0000, 26.0000, 8.8000, '2026-09-23 13:36:31'),
(196, 1, 1, 1, 21, 237, NULL, 14.0000, 0.0000, 14.0000, 8.8000, '2026-09-23 13:36:31'),
(197, 1, 1, 1, 21, 232, NULL, 21.0000, 0.0000, 21.0000, 8.8000, '2026-09-23 13:36:31'),
(198, 1, 1, 1, 21, 228, NULL, 29.0000, 0.0000, 29.0000, 8.8000, '2026-09-23 13:36:31'),
(199, 1, 1, 1, 21, 238, NULL, 22.0000, 0.0000, 22.0000, 8.8000, '2026-09-23 13:36:31'),
(200, 1, 1, 1, 21, 229, NULL, 17.0000, 0.0000, 17.0000, 8.8000, '2026-09-23 13:36:31'),
(201, 1, 1, 1, 21, 239, NULL, 12.0000, 0.0000, 12.0000, 8.8000, '2026-09-23 13:36:31'),
(202, 1, 1, 1, 21, 234, NULL, 8.0000, 0.0000, 8.0000, 8.8000, '2026-09-23 13:36:31'),
(203, 1, 1, 1, 21, 230, NULL, 29.0000, 0.0000, 29.0000, 8.8000, '2026-09-23 13:36:31'),
(204, 1, 1, 1, 21, 240, NULL, 18.0000, 0.0000, 18.0000, 8.8000, '2026-09-23 13:36:31'),
(205, 1, 1, 1, 21, 235, NULL, 8.0000, 0.0000, 8.0000, 8.8000, '2026-09-23 13:36:31'),
(206, 1, 1, 1, 22, 241, NULL, 20.0000, 0.0000, 20.0000, 9.5000, '2026-09-23 13:36:31'),
(207, 1, 1, 1, 22, 247, NULL, 4.0000, 0.0000, 4.0000, 9.5000, '2026-09-23 13:36:31'),
(208, 1, 1, 1, 22, 242, NULL, 18.0000, 0.0000, 18.0000, 9.5000, '2026-09-23 13:36:31'),
(209, 1, 1, 1, 22, 248, NULL, 22.0000, 0.0000, 22.0000, 9.5000, '2026-09-23 13:36:31'),
(210, 1, 1, 1, 22, 245, NULL, 13.0000, 0.0000, 13.0000, 9.5000, '2026-09-23 13:36:31'),
(211, 1, 1, 1, 22, 243, NULL, 12.0000, 0.0000, 12.0000, 9.5000, '2026-09-23 13:36:31'),
(212, 1, 1, 1, 22, 249, NULL, 17.0000, 0.0000, 17.0000, 9.5000, '2026-09-23 13:36:31'),
(213, 1, 1, 1, 22, 246, NULL, 24.0000, 0.0000, 24.0000, 9.5000, '2026-09-23 13:36:31'),
(214, 1, 1, 1, 23, 255, NULL, 22.0000, 0.0000, 22.0000, 12.5000, '2026-09-23 13:36:31'),
(215, 1, 1, 1, 23, 250, NULL, 15.0000, 0.0000, 15.0000, 12.5000, '2026-09-23 13:36:31'),
(216, 1, 1, 1, 23, 251, NULL, 27.0000, 0.0000, 27.0000, 12.5000, '2026-09-23 13:36:31'),
(217, 1, 1, 1, 23, 257, NULL, 21.0000, 0.0000, 21.0000, 12.5000, '2026-09-23 13:36:31'),
(218, 1, 1, 1, 23, 252, NULL, 8.0000, 0.0000, 8.0000, 12.5000, '2026-09-23 13:36:31'),
(219, 1, 1, 1, 23, 258, NULL, 26.0000, 0.0000, 26.0000, 12.5000, '2026-09-23 13:36:31'),
(220, 1, 1, 1, 23, 253, NULL, 23.0000, 0.0000, 23.0000, 12.5000, '2026-09-23 13:36:31'),
(221, 1, 1, 1, 23, 259, NULL, 24.0000, 0.0000, 24.0000, 12.5000, '2026-09-23 13:36:31'),
(222, 1, 1, 1, 23, 254, NULL, 18.0000, 0.0000, 18.0000, 12.5000, '2026-09-23 13:36:31'),
(223, 1, 1, 1, 24, 265, NULL, 8.0000, 0.0000, 8.0000, 10.8000, '2026-09-23 13:36:31'),
(224, 1, 1, 1, 24, 260, NULL, 29.0000, 0.0000, 29.0000, 10.8000, '2026-09-23 13:36:31'),
(225, 1, 1, 1, 24, 266, NULL, 24.0000, 0.0000, 24.0000, 10.8000, '2026-09-23 13:36:31'),
(226, 1, 1, 1, 24, 271, NULL, 21.0000, 0.0000, 21.0000, 10.8000, '2026-09-23 13:36:31'),
(227, 1, 1, 1, 24, 261, NULL, 20.0000, 0.0000, 20.0000, 10.8000, '2026-09-23 13:36:31'),
(228, 1, 1, 1, 24, 267, NULL, 26.0000, 0.0000, 26.0000, 10.8000, '2026-09-23 13:36:31'),
(229, 1, 1, 1, 24, 272, NULL, 18.0000, 0.0000, 18.0000, 10.8000, '2026-09-23 13:36:31'),
(230, 1, 1, 1, 24, 262, NULL, 22.0000, 0.0000, 22.0000, 10.8000, '2026-09-23 13:36:31'),
(231, 1, 1, 1, 24, 268, NULL, 4.0000, 0.0000, 4.0000, 10.8000, '2026-09-23 13:36:31'),
(232, 1, 1, 1, 24, 263, NULL, 4.0000, 0.0000, 4.0000, 10.8000, '2026-09-23 13:36:31'),
(233, 1, 1, 1, 24, 269, NULL, 19.0000, 0.0000, 19.0000, 10.8000, '2026-09-23 13:36:31'),
(234, 1, 1, 1, 24, 274, NULL, 28.0000, 0.0000, 28.0000, 10.8000, '2026-09-23 13:36:31'),
(235, 1, 1, 1, 24, 264, NULL, 15.0000, 0.0000, 15.0000, 10.8000, '2026-09-23 13:36:31'),
(236, 1, 1, 1, 25, 285, NULL, 8.0000, 0.0000, 8.0000, 16.5000, '2026-09-23 13:36:31'),
(237, 1, 1, 1, 25, 275, NULL, 25.0000, 0.0000, 25.0000, 16.5000, '2026-09-23 13:36:31'),
(238, 1, 1, 1, 25, 280, NULL, 24.0000, 0.0000, 24.0000, 16.5000, '2026-09-23 13:36:31'),
(239, 1, 1, 1, 25, 286, NULL, 7.0000, 0.0000, 7.0000, 16.5000, '2026-09-23 13:36:31'),
(240, 1, 1, 1, 25, 281, NULL, 21.0000, 0.0000, 21.0000, 16.5000, '2026-09-23 13:36:31'),
(241, 1, 1, 1, 25, 287, NULL, 14.0000, 0.0000, 14.0000, 16.5000, '2026-09-23 13:36:31'),
(242, 1, 1, 1, 25, 277, NULL, 18.0000, 0.0000, 18.0000, 16.5000, '2026-09-23 13:36:31'),
(243, 1, 1, 1, 25, 282, NULL, 22.0000, 0.0000, 22.0000, 16.5000, '2026-09-23 13:36:31'),
(244, 1, 1, 1, 25, 288, NULL, 20.0000, 0.0000, 20.0000, 16.5000, '2026-09-23 13:36:31'),
(245, 1, 1, 1, 25, 278, NULL, 7.0000, 0.0000, 7.0000, 16.5000, '2026-09-23 13:36:31'),
(246, 1, 1, 1, 25, 283, NULL, 14.0000, 0.0000, 14.0000, 16.5000, '2026-09-23 13:36:31'),
(247, 1, 1, 1, 25, 289, NULL, 19.0000, 0.0000, 19.0000, 16.5000, '2026-09-23 13:36:31'),
(248, 1, 1, 1, 25, 284, NULL, 15.0000, 0.0000, 15.0000, 16.5000, '2026-09-23 13:36:31'),
(249, 1, 1, 1, 26, 290, NULL, 5.0000, 0.0000, 5.0000, 15.0000, '2026-09-23 13:36:31'),
(250, 1, 1, 1, 26, 291, NULL, 19.0000, 0.0000, 19.0000, 15.0000, '2026-09-23 13:36:31'),
(251, 1, 1, 1, 26, 292, NULL, 20.0000, 0.0000, 20.0000, 15.0000, '2026-09-23 13:36:31'),
(252, 1, 1, 1, 27, 298, NULL, 27.0000, 0.0000, 27.0000, 11.5000, '2026-09-23 13:36:31'),
(253, 1, 1, 1, 27, 303, NULL, 30.0000, 0.0000, 30.0000, 11.5000, '2026-09-23 13:36:31'),
(254, 1, 1, 1, 27, 293, NULL, 13.0000, 0.0000, 13.0000, 11.5000, '2026-09-23 13:36:31'),
(255, 1, 1, 1, 27, 299, NULL, 21.0000, 0.0000, 21.0000, 11.5000, '2026-09-23 13:36:31'),
(256, 1, 1, 1, 27, 294, NULL, 16.0000, 0.0000, 16.0000, 11.5000, '2026-09-23 13:36:31'),
(257, 1, 1, 1, 27, 300, NULL, 26.0000, 0.0000, 26.0000, 11.5000, '2026-09-23 13:36:31'),
(258, 1, 1, 1, 27, 305, NULL, 6.0000, 0.0000, 6.0000, 11.5000, '2026-09-23 13:36:31'),
(259, 1, 1, 1, 27, 295, NULL, 20.0000, 0.0000, 20.0000, 11.5000, '2026-09-23 13:36:31'),
(260, 1, 1, 1, 27, 301, NULL, 19.0000, 0.0000, 19.0000, 11.5000, '2026-09-23 13:36:31'),
(261, 1, 1, 1, 27, 306, NULL, 25.0000, 0.0000, 25.0000, 11.5000, '2026-09-23 13:36:31'),
(262, 1, 1, 1, 27, 296, NULL, 17.0000, 0.0000, 17.0000, 11.5000, '2026-09-23 13:36:31'),
(263, 1, 1, 1, 27, 302, NULL, 30.0000, 0.0000, 30.0000, 11.5000, '2026-09-23 13:36:31'),
(264, 1, 1, 1, 27, 297, NULL, 5.0000, 0.0000, 5.0000, 11.5000, '2026-09-23 13:36:31'),
(265, 1, 1, 1, 28, 308, NULL, 5.0000, 0.0000, 5.0000, 6.5000, '2026-09-23 13:36:31'),
(266, 1, 1, 1, 28, 313, NULL, 29.0000, 0.0000, 29.0000, 6.5000, '2026-09-23 13:36:31'),
(267, 1, 1, 1, 28, 309, NULL, 11.0000, 0.0000, 11.0000, 6.5000, '2026-09-23 13:36:31'),
(268, 1, 1, 1, 28, 314, NULL, 29.0000, 0.0000, 29.0000, 6.5000, '2026-09-23 13:36:31'),
(269, 1, 1, 1, 28, 310, NULL, 19.0000, 0.0000, 19.0000, 6.5000, '2026-09-23 13:36:31'),
(270, 1, 1, 1, 28, 315, NULL, 24.0000, 0.0000, 24.0000, 6.5000, '2026-09-23 13:36:31'),
(271, 1, 1, 1, 28, 311, NULL, 6.0000, 0.0000, 6.0000, 6.5000, '2026-09-23 13:36:31'),
(272, 1, 1, 1, 28, 312, NULL, 25.0000, 0.0000, 25.0000, 6.5000, '2026-09-23 13:36:31'),
(273, 1, 1, 1, 28, 317, NULL, 19.0000, 0.0000, 19.0000, 6.5000, '2026-09-23 13:36:31'),
(274, 1, 1, 1, 29, 318, NULL, 7.0000, 0.0000, 7.0000, 34.0000, '2026-09-23 13:36:31'),
(275, 1, 1, 1, 29, 324, NULL, 20.0000, 0.0000, 20.0000, 34.0000, '2026-09-23 13:36:31'),
(276, 1, 1, 1, 29, 321, NULL, 6.0000, 0.0000, 6.0000, 34.0000, '2026-09-23 13:36:31'),
(277, 1, 1, 1, 29, 319, NULL, 12.0000, 0.0000, 12.0000, 34.0000, '2026-09-23 13:36:31'),
(278, 1, 1, 1, 29, 325, NULL, 22.0000, 0.0000, 22.0000, 34.0000, '2026-09-23 13:36:31'),
(279, 1, 1, 1, 29, 322, NULL, 27.0000, 0.0000, 27.0000, 34.0000, '2026-09-23 13:36:31'),
(280, 1, 1, 1, 29, 326, NULL, 10.0000, 0.0000, 10.0000, 34.0000, '2026-09-23 13:36:31'),
(281, 1, 1, 1, 29, 323, NULL, 12.0000, 0.0000, 12.0000, 34.0000, '2026-09-23 13:36:31'),
(282, 1, 1, 1, 30, 329, NULL, 18.0000, 0.0000, 18.0000, 12.0000, '2026-09-23 13:36:31'),
(283, 1, 1, 1, 30, 328, NULL, 8.0000, 0.0000, 8.0000, 12.0000, '2026-09-23 13:36:31'),
(284, 1, 1, 1, 30, 327, NULL, 8.0000, 0.0000, 8.0000, 12.0000, '2026-09-23 13:36:31'),
(285, 1, 1, 1, 31, 331, NULL, 12.0000, 0.0000, 12.0000, 7.0000, '2026-09-23 13:36:31'),
(286, 1, 1, 1, 31, 332, NULL, 30.0000, 0.0000, 30.0000, 7.0000, '2026-09-23 13:36:31'),
(287, 1, 1, 1, 31, 330, NULL, 17.0000, 0.0000, 17.0000, 7.0000, '2026-09-23 13:36:31'),
(288, 1, 1, 1, 32, 334, NULL, 18.0000, 0.0000, 18.0000, 4.5000, '2026-09-23 13:36:31'),
(289, 1, 1, 1, 32, 333, NULL, 13.0000, 0.0000, 13.0000, 4.5000, '2026-09-23 13:36:31'),
(290, 1, 1, 1, 33, 336, NULL, 4.0000, 0.0000, 4.0000, 5.2000, '2026-09-23 13:36:31'),
(291, 1, 1, 1, 33, 340, NULL, 18.0000, 0.0000, 18.0000, 5.2000, '2026-09-23 13:36:31'),
(292, 1, 1, 1, 33, 344, NULL, 28.0000, 0.0000, 28.0000, 5.2000, '2026-09-23 13:36:31'),
(293, 1, 1, 1, 33, 337, NULL, 22.0000, 0.0000, 22.0000, 5.2000, '2026-09-23 13:36:31'),
(294, 1, 1, 1, 33, 341, NULL, 24.0000, 0.0000, 24.0000, 5.2000, '2026-09-23 13:36:31'),
(295, 1, 1, 1, 33, 345, NULL, 7.0000, 0.0000, 7.0000, 5.2000, '2026-09-23 13:36:31'),
(296, 1, 1, 1, 33, 342, NULL, 11.0000, 0.0000, 11.0000, 5.2000, '2026-09-23 13:36:31'),
(297, 1, 1, 1, 33, 346, NULL, 18.0000, 0.0000, 18.0000, 5.2000, '2026-09-23 13:36:31'),
(298, 1, 1, 1, 33, 339, NULL, 15.0000, 0.0000, 15.0000, 5.2000, '2026-09-23 13:36:31'),
(299, 1, 1, 1, 33, 343, NULL, 11.0000, 0.0000, 11.0000, 5.2000, '2026-09-23 13:36:31'),
(300, 1, 1, 1, 33, 347, NULL, 20.0000, 0.0000, 20.0000, 5.2000, '2026-09-23 13:36:31'),
(301, 1, 1, 1, 34, 348, NULL, 7.0000, 0.0000, 7.0000, 7.5000, '2026-09-23 13:36:31'),
(302, 1, 1, 1, 34, 352, NULL, 21.0000, 0.0000, 21.0000, 7.5000, '2026-09-23 13:36:31'),
(303, 1, 1, 1, 34, 356, NULL, 18.0000, 0.0000, 18.0000, 7.5000, '2026-09-23 13:36:31'),
(304, 1, 1, 1, 34, 353, NULL, 16.0000, 0.0000, 16.0000, 7.5000, '2026-09-23 13:36:31'),
(305, 1, 1, 1, 34, 357, NULL, 25.0000, 0.0000, 25.0000, 7.5000, '2026-09-23 13:36:31'),
(306, 1, 1, 1, 34, 350, NULL, 12.0000, 0.0000, 12.0000, 7.5000, '2026-09-23 13:36:31'),
(307, 1, 1, 1, 34, 354, NULL, 15.0000, 0.0000, 15.0000, 7.5000, '2026-09-23 13:36:31'),
(308, 1, 1, 1, 34, 358, NULL, 29.0000, 0.0000, 29.0000, 7.5000, '2026-09-23 13:36:31'),
(309, 1, 1, 1, 34, 351, NULL, 18.0000, 0.0000, 18.0000, 7.5000, '2026-09-23 13:36:31'),
(310, 1, 1, 1, 34, 355, NULL, 15.0000, 0.0000, 15.0000, 7.5000, '2026-09-23 13:36:31'),
(311, 1, 1, 1, 34, 359, NULL, 12.0000, 0.0000, 12.0000, 7.5000, '2026-09-23 13:36:31'),
(312, 1, 1, 1, 35, 360, NULL, 5.0000, 0.0000, 5.0000, 4.8000, '2026-09-23 13:36:31'),
(313, 1, 1, 1, 35, 363, NULL, 11.0000, 0.0000, 11.0000, 4.8000, '2026-09-23 13:36:31'),
(314, 1, 1, 1, 35, 361, NULL, 12.0000, 0.0000, 12.0000, 4.8000, '2026-09-23 13:36:31'),
(315, 1, 1, 1, 36, 364, NULL, 14.0000, 0.0000, 14.0000, 4.0000, '2026-09-23 13:36:31'),
(316, 1, 1, 1, 36, 368, NULL, 9.0000, 0.0000, 9.0000, 4.0000, '2026-09-23 13:36:31'),
(317, 1, 1, 1, 36, 365, NULL, 5.0000, 0.0000, 5.0000, 4.0000, '2026-09-23 13:36:31'),
(318, 1, 1, 1, 36, 369, NULL, 24.0000, 0.0000, 24.0000, 4.0000, '2026-09-23 13:36:31'),
(319, 1, 1, 1, 36, 366, NULL, 4.0000, 0.0000, 4.0000, 4.0000, '2026-09-23 13:36:31'),
(320, 1, 1, 1, 36, 367, NULL, 4.0000, 0.0000, 4.0000, 4.0000, '2026-09-23 13:36:31'),
(321, 1, 1, 1, 36, 371, NULL, 8.0000, 0.0000, 8.0000, 4.0000, '2026-09-23 13:36:31'),
(322, 1, 1, 1, 37, 376, NULL, 20.0000, 0.0000, 20.0000, 4.8000, '2026-09-23 13:36:31'),
(323, 1, 1, 1, 37, 372, NULL, 17.0000, 0.0000, 17.0000, 4.8000, '2026-09-23 13:36:31'),
(324, 1, 1, 1, 37, 377, NULL, 6.0000, 0.0000, 6.0000, 4.8000, '2026-09-23 13:36:31'),
(325, 1, 1, 1, 37, 373, NULL, 11.0000, 0.0000, 11.0000, 4.8000, '2026-09-23 13:36:31'),
(326, 1, 1, 1, 37, 378, NULL, 19.0000, 0.0000, 19.0000, 4.8000, '2026-09-23 13:36:31'),
(327, 1, 1, 1, 37, 374, NULL, 15.0000, 0.0000, 15.0000, 4.8000, '2026-09-23 13:36:31'),
(328, 1, 1, 1, 37, 375, NULL, 5.0000, 0.0000, 5.0000, 4.8000, '2026-09-23 13:36:31'),
(329, 1, 1, 1, 38, 380, NULL, 12.0000, 0.0000, 12.0000, 6.2000, '2026-09-23 13:36:31'),
(330, 1, 1, 1, 38, 383, NULL, 21.0000, 0.0000, 21.0000, 6.2000, '2026-09-23 13:36:31'),
(331, 1, 1, 1, 38, 381, NULL, 22.0000, 0.0000, 22.0000, 6.2000, '2026-09-23 13:36:31'),
(332, 1, 1, 1, 38, 384, NULL, 25.0000, 0.0000, 25.0000, 6.2000, '2026-09-23 13:36:31'),
(333, 1, 1, 1, 38, 382, NULL, 22.0000, 0.0000, 22.0000, 6.2000, '2026-09-23 13:36:31'),
(334, 1, 1, 1, 38, 385, NULL, 14.0000, 0.0000, 14.0000, 6.2000, '2026-09-23 13:36:31'),
(335, 1, 1, 1, 39, 390, NULL, 10.0000, 0.0000, 10.0000, 5.5000, '2026-09-23 13:36:31'),
(336, 1, 1, 1, 39, 391, NULL, 27.0000, 0.0000, 27.0000, 5.5000, '2026-09-23 13:36:31'),
(337, 1, 1, 1, 39, 387, NULL, 17.0000, 0.0000, 17.0000, 5.5000, '2026-09-23 13:36:31'),
(338, 1, 1, 1, 39, 392, NULL, 16.0000, 0.0000, 16.0000, 5.5000, '2026-09-23 13:36:31'),
(339, 1, 1, 1, 39, 388, NULL, 12.0000, 0.0000, 12.0000, 5.5000, '2026-09-23 13:36:31'),
(340, 1, 1, 1, 39, 393, NULL, 16.0000, 0.0000, 16.0000, 5.5000, '2026-09-23 13:36:31'),
(341, 1, 1, 1, 39, 389, NULL, 30.0000, 0.0000, 30.0000, 5.5000, '2026-09-23 13:36:31'),
(342, 1, 1, 1, 40, 394, NULL, 22.0000, 0.0000, 22.0000, 21.0000, '2026-09-23 13:36:32'),
(343, 1, 1, 1, 40, 397, NULL, 7.0000, 0.0000, 7.0000, 21.0000, '2026-09-23 13:36:32'),
(344, 1, 1, 1, 40, 398, NULL, 8.0000, 0.0000, 8.0000, 21.0000, '2026-09-23 13:36:32'),
(345, 1, 1, 1, 40, 396, NULL, 27.0000, 0.0000, 27.0000, 21.0000, '2026-09-23 13:36:32'),
(346, 1, 1, 1, 40, 399, NULL, 23.0000, 0.0000, 23.0000, 21.0000, '2026-09-23 13:36:32'),
(347, 1, 1, 1, 41, 403, NULL, 4.0000, 0.0000, 4.0000, 16.5000, '2026-09-23 13:36:32'),
(348, 1, 1, 1, 41, 400, NULL, 7.0000, 0.0000, 7.0000, 16.5000, '2026-09-23 13:36:32'),
(349, 1, 1, 1, 41, 406, NULL, 27.0000, 0.0000, 27.0000, 16.5000, '2026-09-23 13:36:32'),
(350, 1, 1, 1, 41, 404, NULL, 29.0000, 0.0000, 29.0000, 16.5000, '2026-09-23 13:36:32'),
(351, 1, 1, 1, 41, 401, NULL, 13.0000, 0.0000, 13.0000, 16.5000, '2026-09-23 13:36:32'),
(352, 1, 1, 1, 41, 405, NULL, 16.0000, 0.0000, 16.0000, 16.5000, '2026-09-23 13:36:32'),
(353, 1, 1, 1, 41, 402, NULL, 26.0000, 0.0000, 26.0000, 16.5000, '2026-09-23 13:36:32'),
(354, 1, 1, 1, 41, 408, NULL, 30.0000, 0.0000, 30.0000, 16.5000, '2026-09-23 13:36:32'),
(355, 1, 1, 1, 42, 412, NULL, 18.0000, 0.0000, 18.0000, 8.5000, '2026-09-23 13:36:32'),
(356, 1, 1, 1, 42, 409, NULL, 23.0000, 0.0000, 23.0000, 8.5000, '2026-09-23 13:36:32'),
(357, 1, 1, 1, 42, 413, NULL, 12.0000, 0.0000, 12.0000, 8.5000, '2026-09-23 13:36:32'),
(358, 1, 1, 1, 42, 410, NULL, 20.0000, 0.0000, 20.0000, 8.5000, '2026-09-23 13:36:32'),
(359, 1, 1, 1, 42, 414, NULL, 10.0000, 0.0000, 10.0000, 8.5000, '2026-09-23 13:36:32'),
(360, 1, 1, 1, 43, 415, NULL, 7.0000, 0.0000, 7.0000, 15.0000, '2026-09-23 13:36:32'),
(361, 1, 1, 1, 43, 418, NULL, 21.0000, 0.0000, 21.0000, 15.0000, '2026-09-23 13:36:32'),
(362, 1, 1, 1, 43, 421, NULL, 23.0000, 0.0000, 23.0000, 15.0000, '2026-09-23 13:36:32'),
(363, 1, 1, 1, 43, 416, NULL, 15.0000, 0.0000, 15.0000, 15.0000, '2026-09-23 13:36:32'),
(364, 1, 1, 1, 43, 419, NULL, 20.0000, 0.0000, 20.0000, 15.0000, '2026-09-23 13:36:32'),
(365, 1, 1, 1, 43, 422, NULL, 9.0000, 0.0000, 9.0000, 15.0000, '2026-09-23 13:36:32'),
(366, 1, 1, 1, 43, 417, NULL, 4.0000, 0.0000, 4.0000, 15.0000, '2026-09-23 13:36:32'),
(367, 1, 1, 1, 43, 420, NULL, 4.0000, 0.0000, 4.0000, 15.0000, '2026-09-23 13:36:32'),
(368, 1, 1, 1, 45, 430, NULL, 13.0000, 0.0000, 13.0000, 11.0000, '2026-09-23 13:36:32'),
(369, 1, 1, 1, 45, 433, NULL, 29.0000, 0.0000, 29.0000, 11.0000, '2026-09-23 13:36:32'),
(370, 1, 1, 1, 45, 434, NULL, 30.0000, 0.0000, 30.0000, 11.0000, '2026-09-23 13:36:32'),
(371, 1, 1, 1, 45, 432, NULL, 18.0000, 0.0000, 18.0000, 11.0000, '2026-09-23 13:36:32'),
(372, 1, 1, 1, 45, 435, NULL, 21.0000, 0.0000, 21.0000, 11.0000, '2026-09-23 13:36:32'),
(373, 1, 1, 1, 46, 437, NULL, 15.0000, 0.0000, 15.0000, 5.0000, '2026-09-23 13:36:32'),
(374, 1, 1, 1, 46, 436, NULL, 20.0000, 0.0000, 20.0000, 5.0000, '2026-09-23 13:36:32'),
(375, 1, 1, 1, 47, 439, NULL, 5.0000, 0.0000, 5.0000, 18.0000, '2026-09-23 13:36:32'),
(376, 1, 1, 1, 47, 438, NULL, 15.0000, 0.0000, 15.0000, 18.0000, '2026-09-23 13:36:32'),
(377, 1, 1, 1, 48, 440, NULL, 10.0000, 0.0000, 10.0000, 3.8000, '2026-09-23 13:36:32'),
(378, 1, 1, 1, 48, 442, NULL, 16.0000, 0.0000, 16.0000, 3.8000, '2026-09-23 13:36:32'),
(379, 1, 1, 1, 49, 443, NULL, 19.0000, 0.0000, 19.0000, 14.5000, '2026-09-23 13:36:32'),
(380, 1, 1, 1, 49, 444, NULL, 23.0000, 0.0000, 23.0000, 14.5000, '2026-09-23 13:36:32'),
(381, 1, 1, 1, 49, 445, NULL, 18.0000, 0.0000, 18.0000, 14.5000, '2026-09-23 13:36:32'),
(382, 1, 1, 1, 50, 446, NULL, 27.0000, 0.0000, 27.0000, 28.0000, '2026-09-23 13:36:32'),
(383, 1, 1, 1, 50, 447, NULL, 26.0000, 0.0000, 26.0000, 28.0000, '2026-09-23 13:36:32'),
(388, 1, 1, 1, 33, NULL, NULL, 1.0000, 0.0000, 1.0000, 5.2000, '2026-09-23 16:16:09'),
(389, 1, 1, 1, 38, NULL, NULL, 1.0000, 0.0000, 1.0000, 6.2000, '2026-09-23 16:16:09'),
(390, 1, 1, 1, 6, NULL, NULL, 1.0000, 0.0000, 1.0000, 9.8000, '2026-09-23 16:16:09');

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

--
-- Dumping data for table `suppliers`
--

INSERT INTO `suppliers` (`id`, `company_id`, `code`, `name`, `email`, `phone`, `address`, `city`, `credit_limit`, `payment_term_id`, `opening_balance`, `current_balance`, `status`, `created_at`, `updated_at`, `archived_at`) VALUES
(1, 1, 'S-00001', 'Somali Textile Import', NULL, '+252 61 700 0201', 'Dubai, UAE', 'Dubai', 5000.0000, 2, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(2, 1, 'S-00002', 'Istanbul Garment Trading', NULL, '+90 212 555 0202', 'Istanbul, Turkey', 'Istanbul', 5000.0000, 2, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(3, 1, 'S-00003', 'Guangzhou Apparel Co.', NULL, '+86 20 555 0203', 'Guangzhou, China', 'Guangzhou', 5000.0000, 2, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(4, 1, 'S-00004', 'Mogadishu Fabric Market', NULL, '+252 61 700 0204', 'Mogadishu, Somalia', 'Mogadishu', 5000.0000, 2, 0.0000, 21.2000, 'active', '2026-09-23 13:36:30', '2026-09-23 16:16:09', NULL),
(5, 1, 'S-00005', 'Hargeisa Shoe Wholesale', NULL, '+252 63 700 0205', 'Hargeisa, Somalia', 'Hargeisa', 5000.0000, 2, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL),
(6, 1, 'S-00006', 'Nairobi Fashion Supplies', NULL, '+254 20 555 0206', 'Nairobi, Kenya', 'Nairobi', 5000.0000, 2, 0.0000, 0.0000, 'active', '2026-09-23 13:36:30', '2026-09-23 13:36:30', NULL);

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
(2, 1, 'Tablet', 'tab', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(3, 1, 'Capsule', 'cap', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(4, 1, 'Pill', 'pill', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(5, 1, 'Syrup', 'syrup', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(6, 1, 'Bottle', 'btl', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(7, 1, 'Injection', 'inj', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(8, 1, 'Ampoule', 'amp', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(9, 1, 'Vial', 'vial', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(10, 1, 'Sachet', 'sach', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(11, 1, 'Strip', 'strip', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(12, 1, 'Blister', 'blister', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(13, 1, 'Tube', 'tube', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(14, 1, 'Cream', 'cream', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(15, 1, 'Ointment', 'oint', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(16, 1, 'Gel', 'gel', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(17, 1, 'Lotion', 'lotion', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(18, 1, 'Drops', 'drops', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(19, 1, 'Eye Drops', 'edrops', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(20, 1, 'Nasal Drops', 'ndrops', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(21, 1, 'Spray', 'spray', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(22, 1, 'Inhaler', 'inh', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(23, 1, 'Suppository', 'supp', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(24, 1, 'Patch', 'patch', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(25, 1, 'Powder', 'pwd', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(26, 1, 'Granules', 'gran', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(27, 1, 'Solution', 'sol', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(28, 1, 'Suspension', 'susp', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(29, 1, 'IV Fluid', 'iv', 1, 0, '2026-09-14 16:56:28', '2026-09-23 15:31:01'),
(30, 1, 'Bag', 'bag', 1, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(31, 1, 'Box', 'box', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(32, 1, 'Carton', 'ctn', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(33, 1, 'Pack', 'pack', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(34, 1, 'Case', 'case', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(35, 1, 'Dozen', 'dz', 0, 1, '2026-09-14 16:56:28', '2026-09-14 16:56:28'),
(36, 1, 'Pair', 'pair', 1, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(37, 1, 'Set', 'set', 1, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(38, 1, 'Meter', 'mtr', 1, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(39, 1, 'Yard', 'yd', 0, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(40, 1, 'Roll', 'roll', 0, 1, '2026-09-23 12:23:36', '2026-09-23 12:23:36'),
(46, 1, 'Bundle', 'bdl', 0, 1, '2026-09-23 15:31:01', '2026-09-23 15:31:01'),
(47, 1, 'Bale', 'bale', 0, 1, '2026-09-23 15:31:01', '2026-09-23 15:31:01'),
(48, 1, 'Lot', 'lot', 0, 1, '2026-09-23 15:31:01', '2026-09-23 15:31:01'),
(49, 1, 'Kit', 'kit', 0, 1, '2026-09-23 15:31:01', '2026-09-23 15:31:01'),
(50, 1, 'Gross', 'grs', 0, 1, '2026-09-23 15:31:01', '2026-09-23 15:31:01');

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
(1, 1, 1, 'daha', 'cabdishakuur292@gmail.com', NULL, NULL, 'avatars/u1-833ebb0531db.jpg', 'Abdishakuur Mohamed', '$2y$10$mrJ9dlbUUw8CS7Hv.WCH6utXbJpCXnk2iBkrvTkfNZSEoqSXuMxtG', 'active', 'custom', 0, NULL, '2026-09-25 16:10:56', '::1', 0, 1, 1, '2026-09-14 14:29:51', '2026-09-25 16:10:56', NULL),
(2, 1, 3, 'abdirahman', 'yaziidmursal1213@gmail.com', NULL, NULL, NULL, 'Abdirahman mursal mohamed', '$2y$10$QTK9/XIYh2dAc0pJLLiLYeg2GjArpdqJ3RbHiKbfUeEMDS0t3WRtm', 'inactive', 'role', 0, NULL, '2026-09-17 15:59:22', '192.145.170.104', 0, 1, 1, '2026-09-14 18:36:37', '2026-09-17 16:43:03', NULL),
(3, 1, 2, 'abduqadir', 'saalaxbeer@gmail.com', NULL, NULL, NULL, 'Abduqadir Abdulahi Omar', '$2y$10$J.//EkjJWInoFQn.0tXOAuLk6fLCTek3xA8mNbE9ArePjVdjMlqZ.', 'active', 'role', 0, NULL, '2026-09-22 17:20:17', '192.145.174.32', 0, 1, 1, '2026-09-14 18:42:28', '2026-09-22 14:20:17', NULL),
(4, 1, 4, 'bakar', NULL, '612119994', NULL, NULL, 'bakar ali abdulahi', '$2y$10$FLd4lEHkJh3SUJkDnnJWFu85hFhWelBQcby7CvRqnv34yhdqJ0lb.', 'inactive', 'role', 0, NULL, NULL, NULL, 0, 1, 1, '2026-09-14 18:50:23', '2026-09-17 16:42:45', NULL),
(5, 1, 5, 'sayidali', NULL, '616653236', NULL, NULL, 'sayid ali tahlil Mohamed', '$2y$10$1HRW3Ph9.zYioZk1F.3TKuowxkqegfBqSMp3lxlXbXLE9Njuh8RDO', 'active', 'role', 0, NULL, '2026-09-21 11:33:10', '192.145.175.190', 0, 1, 1, '2026-09-14 18:50:43', '2026-09-21 08:33:10', NULL),
(6, 1, 10, 'moeguire', NULL, '0616622108', NULL, NULL, 'anas ibrahim', '$2y$10$1aUYwpRnD89vzduB1cCNROGZPSOxbdcQwpj3G8AI6Rnq43udPC1bq', 'active', 'role', 0, NULL, '2026-09-22 13:09:01', '192.145.174.204', 0, 1, 1, '2026-09-21 08:30:13', '2026-09-22 10:09:01', NULL),
(7, 1, 11, 'cumar', 'cumarfaaruuq2030@gmail.com', '0615809055', NULL, NULL, 'Cumar Faaruuq', '$2y$10$KnOBXNCz6TxDgjdzI2ojo.gc/haXw.VfZaLPNWyRRKtGu6E0sstp6', 'active', 'role', 0, NULL, '2026-09-22 13:45:55', '210.48.219.31', 0, 1, 1, '2026-09-22 09:23:06', '2026-09-22 10:45:55', NULL);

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
(1, 4),
(2, 1),
(3, 1),
(4, 1),
(5, 1),
(6, 1),
(7, 1);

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
(1, 4),
(2, 1),
(3, 1),
(4, 1),
(5, 1),
(6, 1),
(7, 1);

-- --------------------------------------------------------

--
-- Table structure for table `user_permissions`
--

CREATE TABLE `user_permissions` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `permission_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_permissions`
--

INSERT INTO `user_permissions` (`user_id`, `permission_id`) VALUES
(1, 1),
(1, 3),
(1, 4),
(1, 5),
(1, 6),
(1, 7),
(1, 8),
(1, 9),
(1, 10),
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
(1, 34),
(1, 36),
(1, 37),
(1, 38),
(1, 39),
(1, 40),
(1, 41),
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
(1, 123);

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
(1, 1),
(1, 6),
(2, 4),
(3, 1),
(4, 4),
(5, 4),
(6, 1),
(7, 1);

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
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `visits`
--

INSERT INTO `visits` (`id`, `company_id`, `branch_id`, `patient_id`, `doctor_id`, `appointment_id`, `department_id`, `visit_no`, `visit_date`, `visit_type`, `chief_complaint`, `symptoms`, `clinical_notes`, `diagnosis`, `treatment_plan`, `follow_up_date`, `status`, `consultation_fee`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 1, 1, NULL, 'VIS-00001', '2026-09-25', 'opd', 'hh', NULL, NULL, NULL, NULL, NULL, 'in_consultation', 10.0000, 1, '2026-09-25 16:50:39', '2026-09-25 16:50:39'),
(2, 1, 1, 1, 1, NULL, NULL, 'VIS-00002', '2026-09-25', 'opd', 'new col', 'malaria', 'normal', NULL, NULL, '2026-09-25', 'in_consultation', 10.0000, 1, '2026-09-25 17:03:38', '2026-09-25 17:03:57');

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
  ADD KEY `fk_doctors_employee` (`employee_id`);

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
  ADD KEY `fk_employees_position` (`position_id`);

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
  ADD KEY `fk_loi_tech` (`technician_id`);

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
  ADD KEY `idx_products_gender` (`gender`),
  ADD KEY `idx_products_expiry` (`company_id`,`expiry_date`);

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

--
-- AUTO_INCREMENT for table `appointments`
--
ALTER TABLE `appointments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=158;

--
-- AUTO_INCREMENT for table `batches`
--
ALTER TABLE `batches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `branches`
--
ALTER TABLE `branches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `brands`
--
ALTER TABLE `brands`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `cash_sessions`
--
ALTER TABLE `cash_sessions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `cash_session_counts`
--
ALTER TABLE `cash_session_counts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `categories`
--
ALTER TABLE `categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=85;

--
-- AUTO_INCREMENT for table `colors`
--
ALTER TABLE `colors`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=151;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `diagnoses`
--
ALTER TABLE `diagnoses`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `doctors`
--
ALTER TABLE `doctors`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `document_sequences`
--
ALTER TABLE `document_sequences`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=29;

--
-- AUTO_INCREMENT for table `employees`
--
ALTER TABLE `employees`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=12;

--
-- AUTO_INCREMENT for table `expenses`
--
ALTER TABLE `expenses`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `goods_receipts`
--
ALTER TABLE `goods_receipts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `goods_receipt_items`
--
ALTER TABLE `goods_receipt_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `inventory_transactions`
--
ALTER TABLE `inventory_transactions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=391;

--
-- AUTO_INCREMENT for table `journal_entries`
--
ALTER TABLE `journal_entries`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `journal_lines`
--
ALTER TABLE `journal_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `lab_test_categories`
--
ALTER TABLE `lab_test_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `locations`
--
ALTER TABLE `locations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `login_attempts`
--
ALTER TABLE `login_attempts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=136;

--
-- AUTO_INCREMENT for table `money_accounts`
--
ALTER TABLE `money_accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=50;

--
-- AUTO_INCREMENT for table `password_resets`
--
ALTER TABLE `password_resets`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `patients`
--
ALTER TABLE `patients`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=343;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=61;

--
-- AUTO_INCREMENT for table `product_bundle_items`
--
ALTER TABLE `product_bundle_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_images`
--
ALTER TABLE `product_images`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=274;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=448;

--
-- AUTO_INCREMENT for table `purchase_invoices`
--
ALTER TABLE `purchase_invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `purchase_invoice_items`
--
ALTER TABLE `purchase_invoice_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `purchase_order_items`
--
ALTER TABLE `purchase_order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `quotation_items`
--
ALTER TABLE `quotation_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `sales_invoices`
--
ALTER TABLE `sales_invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `sales_invoice_items`
--
ALTER TABLE `sales_invoice_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=26;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=394;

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
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `taxes`
--
ALTER TABLE `taxes`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `units`
--
ALTER TABLE `units`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=51;

--
-- AUTO_INCREMENT for table `unit_conversions`
--
ALTER TABLE `unit_conversions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=23;

--
-- AUTO_INCREMENT for table `visits`
--
ALTER TABLE `visits`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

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
