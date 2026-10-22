-- ============================================================
-- seven12 — Laboratory test catalog seed
-- Run AFTER the clinic layer exists (ClinicService::ensureSchema()
-- creates lab_test_categories / lab_tests on first use), and after
-- the company row exists:
--   mysql -u root seven12 < backend/database/seven12_lab_seed.sql
-- Idempotent: safe to re-run (INSERT ... ON DUPLICATE KEY UPDATE
-- keyed on uq_ltc_company_code / uq_labtest_company_code).
--
-- Why this file exists: with an empty catalog the doctor's
-- "New lab order" modal renders "No tests in the catalog", so no
-- order can ever be raised. The list below is the standard panel
-- set; edit it afterwards in Laboratory → Test catalog or here.
-- ============================================================

SET NAMES utf8mb4;

SET @cid = (SELECT MIN(id) FROM companies);

-- ------------------------------------------------------------
-- CATEGORIES
-- ------------------------------------------------------------

INSERT INTO lab_test_categories (company_id, name, code, is_active) VALUES
  (@cid, 'Hematology',         'HEMA', 1),
  (@cid, 'Biochemistry',       'BIOC', 1),
  (@cid, 'Microbiology',       'MICR', 1),
  (@cid, 'Immunology',         'IMMU', 1),
  (@cid, 'Serology',           'SERO', 1),
  (@cid, 'Parasitology',       'PARA', 1),
  (@cid, 'Histopathology',     'HIST', 1),
  (@cid, 'Cytology',           'CYTO', 1),
  (@cid, 'Molecular Biology',  'MOLE', 1),
  (@cid, 'Clinical Pathology', 'CLPA', 1)
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = VALUES(is_active);

-- ------------------------------------------------------------
-- TESTS  (code, name, specimen, unit, reference range, price)
-- ------------------------------------------------------------

INSERT INTO lab_tests
  (company_id, category_id, code, name, specimen, unit, reference_range, price, is_active)
VALUES
  -- Hematology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'HEMA'), 'CBC',     'Complete Blood Count (CBC)',  'Whole blood',    'x10^9/L', '4.0 - 11.0',     6.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'HEMA'), 'HGB',     'Hemoglobin',                  'Whole blood',    'g/dL',    '12 - 16',        8.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'HEMA'), 'PLT',     'Platelet Count',              'Whole blood',    'x10^9/L', '150 - 450',      7.00, 1),
  -- Biochemistry
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'BIOC'), 'GLU',     'Blood Glucose',               'Serum',          'mg/dL',   '70 - 110',       5.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'BIOC'), 'LIPID',   'Lipid Profile',               'Serum',          NULL,      'See report',    15.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'BIOC'), 'LFT',     'Liver Function Test',         'Serum',          NULL,      'See report',    20.00, 1),
  -- Microbiology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'MICR'), 'UCULT',   'Urine Culture',               'Urine',          NULL,      'No growth',     12.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'MICR'), 'SCULT',   'Stool Culture',               'Stool',          NULL,      'No pathogens',  12.00, 1),
  -- Immunology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'IMMU'), 'ANA',     'ANA Test',                    'Serum',          NULL,      'Negative',      20.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'IMMU'), 'RF',      'Rheumatoid Factor',           'Serum',          NULL,      'Negative',      18.00, 1),
  -- Serology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'SERO'), 'HBSAG',   'Hepatitis B Surface Antigen', 'Serum',          NULL,      'Negative',      10.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'SERO'), 'HIV',     'HIV Test',                    'Serum',          NULL,      'Negative',      15.00, 1),
  -- Parasitology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'PARA'), 'MALARIA', 'Malaria Test',                'Whole blood',    NULL,      'Negative',       8.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'PARA'), 'STOOL-O', 'Stool Ova & Cyst',            'Stool',          NULL,      'Negative',      10.00, 1),
  -- Histopathology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'HIST'), 'BIOPSY',  'Tissue Biopsy',               'Tissue',         NULL,      'Normal',        50.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'HIST'), 'HISTAIN', 'Histological Staining',       'Tissue',         NULL,      'Normal',        35.00, 1),
  -- Cytology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'CYTO'), 'PAP',     'Pap Smear',                   'Cervical smear', NULL,      'Normal',        20.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'CYTO'), 'FNAC',    'Fine Needle Aspiration',      'Aspirate',       NULL,      'Normal',        30.00, 1),
  -- Molecular Biology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'MOLE'), 'PCR',     'PCR Test',                    'Swab',           NULL,      'Negative',      40.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'MOLE'), 'DNA-SEQ', 'DNA Sequencing',              'Whole blood',    NULL,      'N/A',          100.00, 1),
  -- Clinical Pathology
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'CLPA'), 'URINE',   'Urinalysis',                  'Urine',          NULL,      'Normal',        15.00, 1),
  (@cid, (SELECT id FROM lab_test_categories WHERE company_id = @cid AND code = 'CLPA'), 'CHEM',    'Blood Chemistry Panel',       'Serum',          NULL,      'See report',    25.00, 1)
ON DUPLICATE KEY UPDATE
  category_id     = VALUES(category_id),
  name            = VALUES(name),
  specimen        = VALUES(specimen),
  unit            = VALUES(unit),
  reference_range = VALUES(reference_range),
  price           = VALUES(price),
  is_active       = VALUES(is_active);
