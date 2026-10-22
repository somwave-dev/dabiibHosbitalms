# SEVEN12 — one database for the clinic + pharmacy app (`seven12`)

**Status: executed on this machine (2026-09-27).** This document records what was
wrong, what `seven12` was missing, the exact commands that fixed it and how to
verify or roll back.

---

## 1. What was wrong

Two databases existed side by side and the app was running on the wrong one:

| | `look90` (the app was using it) | `seven12` (the real data) |
|---|---|---|
| Tables / views | 83 + 1 | 74 |
| PRIMARY KEYs | **32 of 83** | 74 of 74 |
| AUTO_INCREMENT columns | **3** | 69 |
| FOREIGN KEYs | **6** | 196 |
| UNIQUE keys | 23 | 48 |
| Permission codes | 342 | 284 |
| Products | 50 (clothing demo) | **685 medicines** |
| Sales invoices / lines | 0 / 0 | **157 / 998** |
| Inventory transactions | 386 | 1116 |
| Customers | 17 | 66 |
| Clinic rows (patients, visits, …) | 0 | 0 |
| Brand | seven12 Pharmacy & Clinic | Abu-hurera Trading Co. |

`look90` is a **partial phpMyAdmin import**: every table arrived, but the
`PRIMARY KEY` / `AUTO_INCREMENT` / `FOREIGN KEY` sections of the dump never ran
(that is why `users.id` had to be hand-allocated with `MAX(id) + 1` in the probe
tools, and why inserts could land as `id = 0`). `seven12` is structurally sound
but was created before the clinic / size-and-colour layer existed, so those
objects — and 58 permission codes the code asks for by name — were missing.

## 2. What the application needed

* **Clinic layer (16 tables)** — created automatically on first use by
  `ClinicService::ensureSchema()`: patients, patient_allergies,
  patient_medical_history, doctors, appointments, visits, visit_vitals,
  diagnoses, prescriptions, prescription_items, pharmacy_dispensings,
  pharmacy_dispensing_items, lab_test_categories, lab_tests, lab_orders,
  lab_order_items.
* **Cash sessions (2 tables)** — `CashSessionService::ensureSchema()`:
  cash_sessions, cash_session_counts.
* **Size / colour layer (4 tables + 23 columns + 1 view)** —
  `backend/database/clothing_migration.sql`: sizes, colors, product_variants,
  `variant_id` on the 16 stock / document-line tables, `products.variant_mode`,
  `gender`, `season`, `material`, and the `vw_variant_stock` view;
  `backend/database/product_images.sql`: product_images.
* **Columns** — `sales_invoices.reference`, `purchase_orders.reference`.
* **RBAC** — 58 permission codes (`patients.*`, `doctors.*`, `appointments.*`,
  `visits.*`, `prescriptions.*`, `pharmacy.*`, `lab*.*`,
  `inventory.tab.variants`, the Products/Customers/Suppliers/Finance/Tax/Audit
  report tabs and their items) plus the grants an administrator needs.
* **Brand** — company name / legal name / e-mail / phone / address and the four
  logo files, which only existed in `look90`.

## 3. What was run, in order

```bat
:: 0. backup first
"C:\xampp\mysql\bin\mysqldump.exe" -u root --single-transaction --routines --triggers ^
    --default-character-set=utf8mb4 seven12 > db\seven12_backup_20260927.sql

:: 1. size / colour layer
"C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 ^
    < backend\database\clothing_migration.sql

:: 2. product image gallery
"C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 ^
    < backend\database\product_images.sql

:: 3. reference columns + 58 permission codes + grants
"C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 ^
    < backend\database\seven12_clinic_merge.sql

:: 4. brand (company record + branding settings + logos)
"C:\xampp\mysql\bin\mysql.exe" -u root --default-character-set=utf8mb4 seven12 ^
    < backend\database\seven12_rebrand.sql

:: 5. create the runtime tables (clinic + cash sessions) without waiting for a page load
php tools\db-merge-probe.php ensure
```

Result: `seven12` = 97 tables, 97 PRIMARY KEYs, 265 FOREIGN KEYs, 342 permission
codes, every application read working, `look90` untouched.

The database the app connects to is chosen in `backend/config/settings.php`
(`db.connection`), and can be overridden per host with `DB_CONNECTION` /
`DB_NAME` in `.env` or `backend/config/settings.local.php`. Both files now point
at `seven12`; the `look90` profile is kept in `settings.php` so a rollback is a
one-line change.

---

## 4. Not copied from `look90`

`look90` holds the clothing-store **demo** catalogue — 50 garments, 447
size/colour variants, 195 generated pictures, 25 sizes, 21 colours, 3 goods
receipts, 1 purchase order, no sales at all. It is seed data produced by
`backend/database/seed_clothing.php`, not business data, so it was deliberately
left where it is; importing it would have mixed T-shirts into a live pharmacy
catalogue with phantom stock.

The clinic tables in `look90` are **empty** (0 patients, 0 visits, 0
prescriptions, 0 lab orders), so there was no clinic history to move.

If those garments are ever wanted in `seven12`, they can be re-created with
`php backend/database/seed_clothing.php` (the variant tables now exist) — but
they will appear in the pharmacy product list, so that is a business decision,
not a migration step.

## 5. Verifying

`tools/db-merge-probe.php` is the harness used for this migration. It reads both
schemas and, optionally, drives the real application:

```bat
php tools\db-merge-probe.php counts           :: row counts, look90 vs seven12
php tools\db-merge-probe.php audit            :: required objects vs the configured DB
php tools\db-merge-probe.php audit --db=look90 :: the same audit against the old copy
php tools\db-merge-probe.php ensure           :: create the runtime tables
php tools\db-merge-probe.php queries          :: every read path the app uses (services)
php tools\db-merge-probe.php http             :: temporary admin, real HTTP login, 28 endpoints
```

`audit` must end with `complete — nothing missing`; `http` logs in over HTTP
with a throwaway `merge_probe` user, calls every clinic + ERP endpoint and
deletes the user again. Last run: **28 endpoints healthy**.

## 6. Rolling back

1. `backend/config/settings.php` → `db.connection` back to `'look90'`
   (or set `DB_CONNECTION=look90` in `.env`).
2. Restore the pre-merge state of the real database if needed:
   `"C:\xampp\mysql\bin\mysql.exe" -u root seven12 < db\seven12_backup_20260927.sql`.

Nothing in steps 1–4 deletes or rewrites a row of business data: they only add
tables, columns and permission rows, and update the branding keys.

## 7. Production checklist (Hostinger / other host)

1. Back up the server database (`mysqldump`).
2. Make sure the database used by the app is named `seven12` (create it, or
   rename the old one) and that `.env` / `settings.local.php` has its
   credentials.
3. Run the four SQL files of section 3 in that order against it.
4. Run `php tools/db-merge-probe.php audit` on the server (or open
   `backend/public/db_connection_check.php`) — the clinic tables appear on the
   first page that uses them even without step 5 of section 3.
5. Log in with an account from `seven12` (`users` of that database), then check
   Dashboard → Patients → Pharmacy → Reports.

## 8. Code fix that came out of this

`backend/services/PharmacyService.php` was missing its `<?php` opening tag and
the first lines of its header comment (it has been broken since the clinic
module was restored upstream). PHP therefore printed the file instead of
defining the class: every pharmacy screen failed with
`Class "PharmacyService" not found`. The file header is restored and
`php -l` is clean; `PharmacyService::list()` is covered by
`php tools/db-merge-probe.php queries`.

## 9. Clinical form catalogues (chief complaint + examination findings)

The consultation form now writes two extra catalogues. Both are created by
`ClinicService::ensureSchema()` on the first clinic request, and the explicit
DDL is in `backend/database/clinical_findings.sql` for hosts that prefer to run
migrations by hand.

| Table | Purpose |
| --- | --- |
| `clinical_findings` | Reusable options per company + category (`examination`). `name_key` (trimmed, lower-cased, single-spaced) is unique within `(company_id, category)`, so concurrent custom entries collapse to one row. Seeded with 22 starter findings the first time the list is opened. |
| `visit_clinical_findings` | Many-to-many link between a visit and the selected findings (`UNIQUE (visit_id, finding_id)`), with `recorded_by` / `created_at`. Deleting a visit drops its links; the catalogue row survives. |

`visits.symptoms` is **not** dropped. Historical consultations keep their text;
`VisitService::get()` merges it into `chief_complaint` for display and the next
save of the merged complaint clears the legacy column (content preserved in
`chief_complaint`). The free-text detail stays in `visits.clinical_notes`, next
to the structured findings.

The complaint field itself stays one stored text value (`visits.chief_complaint`).
Its picker is a searchable **multi-select + Insert** control: the doctor can
select several common complaints (or type a custom sentence) and the chosen
phrases are appended to that one field, deduplicated by whole phrase. The picker
is only an input method — it is not posted, so no second complaint column is
created.

API: `GET /api/v1/clinical-findings?category=examination&q=…` (permission
`visits.view`) and `POST /api/v1/clinical-findings` (permission `visits.consult`,
returns the existing row with `existing: true` when the name already exists).
Visits accept `examination_finding_ids` (CSV/array of catalogue ids) and
`examination_findings` (JSON/CSV names for custom entries the browser could not
persist yet); both are validated against the company before any link changes.

Coverage: `php tools/_clinical-form-check.php` (schema, dedupe, relations,
reload, removal, history merge, completion) and
`node tools/_clinical-form-render-check.js` (all three forms + payload sync).

## 10. Laboratory specimen / unit picklists

The **Lab items registration** form now offers searchable **Specimen** and
**Test Unit** selects, each with a compact **+ Add New** panel. Adding an option
posts immediately, selects the saved row and leaves everything already typed in
the test form intact.

The options live in one small company-scoped table, created by
`ClinicService::ensureSchema()`; the explicit DDL is in
`backend/database/lab_catalog_options.sql` for hosts that run migrations by
hand.

| Column | Purpose |
| --- | --- |
| `option_kind` | `specimen` or `unit` — both lists share the table. |
| `name` / `name_key` | Display name and its trimmed, lower-cased, single-spaced key. |
| `sort_order` | Starter values keep their intended order; existing values follow. |
| `is_active` | An archived option disappears from the picker but keeps old references. |

`UNIQUE (company_id, option_kind, name_key)` is the final guard, so two stations
adding “Swab transport” at the same moment collapse to one row (the service
uses `ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`).

**Backward compatibility.** `lab_tests.specimen` and `lab_tests.unit` are not
changed, dropped or rewritten — every historical test keeps its exact text.
On the first read, the service seeds:

1. every distinct value already present in this company's `lab_tests` (existing
   spelling wins, e.g. `Whole blood` is not renamed to `Whole Blood`), then
2. the starter specimens (`Whole Blood`, `Serum`, `Plasma`, `Urine`, `Stool`,
   `Swab`, `Sputum`, `CSF`, `Tissue`, `Other`) and units (`mg/dL`, `mmol/L`,
   `g/dL`, `x10^9/L`, `%`, …).

The edit form also keeps a test's current value selectable even if it is not in
the catalogue yet, so opening and saving an old test cannot silently change its
specimen.

API:

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/lab-specimens` | `labtests.view` | `{ rows: [{ id, name, option_kind, sort_order }] }` |
| `POST` | `/api/v1/lab-specimens` | `labtests.manage` | `{ name }`; `201` new, `200` with `existing: true` |
| `GET` | `/api/v1/lab-units` | `labtests.view` | same shape |
| `POST` | `/api/v1/lab-units` | `labtests.manage` | `{ name }`; `201` new, `200` with `existing: true` |

Validation is server-side: blank names, names without a letter/number, and
names longer than 80 (specimen) / 40 (unit) characters are refused with `422`
and a `name` field error.

Coverage: `php tools/_lab-catalog-check.php` (seeding, existing values,
dedupe, validation, test save/read-back, rollback),
`node tools/_lab-entry-render-check.js` and
`node tools/clinic-lab-newtest-check.js` (form rendering, selects and panels).

