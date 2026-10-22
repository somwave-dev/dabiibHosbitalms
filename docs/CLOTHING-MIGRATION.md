# Pharmacy → Clothing Store migration (Look 90)

**Status: executed.** This document records what was changed, why, and how to
rebuild the environment from scratch.

---

## 1. What changed

| Area | Before | After |
|---|---|---|
| Database | `abuhurayrapharmacy` | **`look90`** |
| App name | Abu Hurayra Pharmacy | **Look 90** |
| Domain model | Medicine / batch / expiry | **Product / variant / size / colour** |
| Sellable unit | `products` row | `product_variants` row (Size × Colour) |
| Stock key | store × product × batch | store × product × **variant** × lot |
| Expiry / near-expiry / batch reports | present | **removed** |
| Medicine reports | present | **Product / variant reports** |
| Prescription, doctor, patient, dispensing | present | **never existed in this schema** |

The ERP core (sales, purchases, inventory, accounting, money accounts, cash
closing, customers, suppliers, users, branches, audit) was **not** rewritten.

---

## 2. Design decision

`products` stays the **generic master table** — no `clothing_products` table was
created. Clothing attributes live on:

* `product_variants` — one row per Size × Colour, holding its own SKU, barcode,
  cost, price and (through `stock_balances.variant_id`) its own stock.
* `sizes`, `colors` — master data with sort order and colour swatches.
* `products.variant_mode` (`none` | `size` | `color` | `size_color`) — tells the
  UI which axes to show, so the POS and product form adapt automatically.

`variant_id` is **nullable everywhere**. A line without a `variant_id` behaves
exactly as before, which is why the legacy rows keep working untouched and the
model generalises to shoes, bags, cosmetics or supermarket goods later.

---

## 3. Files

### New schema / data

| File | Purpose |
|---|---|
| `backend/database/clothing_migration.sql` | sizes, colors, product_variants, `variant_id` columns + FKs + `vw_variant_stock` |
| `backend/database/clothing_seed.sql` | 25 sizes, 21 colours, 50 categories, clothing units, brands |
| `backend/database/clothing_permissions.sql` | new permission codes + carry-over of old grants |
| `backend/database/look90_wipe_business_data.sql` | **empties** all business data, keeps the app usable, rebrands to Look 90 |
| `backend/database/seed_clothing.php` | creates 50 garments + Size × Colour matrices + opening stock + customers + suppliers |
| `backend/database/product_images.sql` | `product_images` table (many pictures per garment) + adopts any legacy `products.image_path` |
| `backend/database/seed_product_images.php` | draws 4 PNG pictures per garment with a built-in pure-PHP PNG writer (no GD needed) |

### New code

| File | Purpose |
|---|---|
| `backend/services/VariantService.php` | variant CRUD, matrix sync, SKU builder, barcode scanner, stock board |
| `backend/controllers/VariantController.php` | `/variants`, `/variants/scan`, `/variants/counters`, `/variants/product/{id}` |
| `backend/services/ProductImageService.php` | gallery: list, multi-upload, delete, set primary, reorder |
| `frontend/assets/js/pages/products.js` | Products catalogue + variant stock board + Size × Colour editor + picture preview |

`frontend/assets/js/pages/medicines.js` was **deleted**; `#/medicines` links now
redirect to `#/products`.

### Modified (highlights)

* `backend/services/InventoryService.php` — `variant_id` in the stock key, ledger
  and reservations (`IS NULL`-safe SQL so legacy balances never duplicate).
* `backend/services/ProductService.php` — clothing attributes, variant sync,
  `variants[]` on every product payload, `variant_mode` filter.
* `backend/services/SalesService.php`, `PurchaseService.php`, `TransferService.php`
  — `variant_id` threaded through invoices, receipts, returns, transfers,
  adjustments and the POS checkout.
* `backend/services/ReportService.php` — pharmacy report group replaced by
  Products; new reports (see §5); `current_stock` no longer speaks expiry.
* `backend/services/DashboardService.php` — `products_on_hand` / `variants_on_hand`
  replace `medicines_on_hand`; `top_variants` replaces the expiring-batches panel.
* `backend/services/PrivilegeService.php` — `inventory.tab.variants` and
  `reports.tab.products` replace their pharmacy equivalents.
* `backend/config/*`, `.env.example`, `.htaccess` — all point at `look90`.

---

## 4. Rebuilding from scratch

```powershell
mysql -u root -e "CREATE DATABASE look90 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root look90 < backend/database/erp_inventory_complete.sql
mysql -u root look90 < backend/database/clothing_migration.sql
mysql -u root look90 < backend/database/clothing_seed.sql
mysql -u root look90 < backend/database/clothing_permissions.sql

# One-time copy of the existing pharmacy data (as performed for this migration)
mysqldump -u root abuhurayrapharmacy > %TEMP%\old.sql
mysql -u root look90 < %TEMP%\old.sql
```
### Starting the shop with empty business data

```powershell
# 1. Back up first
mysqldump -u root look90 > db\look90_backup.sql

# 2. Empty every catalogue / stock / buying / selling / accounting row.
#    Keeps users, roles, branches, stores, settings, chart of accounts,
#    taxes, payment methods, units, categories, brands, sizes, colours and
#    customer #1 (the POS walk-in customer).
mysql -u root look90 < backend/database/look90_wipe_business_data.sql

# 3. Create 50 garments with full Size × Colour matrices + opening stock,
#    plus 10 customers and 6 suppliers. Re-running only adds missing SKUs.
php backend/database/seed_clothing.php

# 4. Give every garment four catalogue pictures (front, colourways, fabric,
#    second colourway). Skips products that already have pictures.
mysql -u root look90 < backend/database/product_images.sql
php backend/database/seed_product_images.php
```



Config comes from `backend/config/settings.php` (committed) with optional
overrides in `backend/config/settings.local.php` or a project-root `.env`
(see `.env.example`).

---

## 4.1 Product pictures

Each garment can hold **many** pictures. `product_images` is the source of
truth and `products.image_path` is mirrored from the primary row, so invoices,
the POS grid and older screens keep working untouched.

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/products/{id}/images` | the gallery, primary first |
| `POST /api/v1/products/{id}/images` | upload one or many files (`images[]`) |
| `POST /api/v1/products/{id}/images/reorder` | `{ ids: [...] }` |
| `POST /api/v1/products/{id}/images/{imageId}/primary` | make a picture primary |
| `DELETE /api/v1/products/{id}/images/{imageId}` | delete row + file, promotes the next |

Where pictures appear:

* **Products table** — 58 px thumbnail with a picture-count badge; click it to
  open the preview.
* **Preview modal** (`Pages.productPreview`) — **← / → arrows**, a `1 / 4`
  counter, a clickable thumbnail strip, keyboard arrows, swipe on touch,
  badges, prices, stock KPIs and the full Size × Colour stock table, with footer
  jumps to *Open product*, *Size & colour* and *Stock*.
* **Product detail page** — the same gallery, plus caption + multi-file upload
  and a manage list to make-primary or delete a picture.
* **POS grid** — unchanged code, now shows the garment photos automatically.

`seed_product_images.php` needs no GD: PHP's `zlib` + `crc32` are enough to
write truecolour PNGs, so `PngCanvas` draws gradient backdrops, hangers and
garment silhouettes (200 files, ≈0.85 MB). Silhouettes follow the category —
`top`, `trousers`, `skirt`, `dress`, `cap`, `watch`, `belt`, `scarf`, `shoe`,
`bag`, `accessory` — and each picture is detailed for its family (cap brim and
crown seams, a watch face with hands at 10:10, a belt buckle with holes, scarf
fringe, skirt pleats, shoe sole, bag handles). Colours come from the product's
own variants.

Re-draw selected products after changing the art:

```powershell
php backend/database/seed_product_images.php --only=20,22,46,47,48 --force
```

---

## 4.2 The Size & colour grid panel

`#/variants/product/{id}` builds a garment's matrix. The axes are picked from
**chips**, not a cramped multi-select:

* Colour chips carry the real **swatch** (`colors.hex_code`) and a ✓ when chosen.
* Each axis has a **filter box**, **All** and **Clear**, and a live *N chosen*
  pill.
* A **live preview** answers the question that used to need mental arithmetic:
  `24 combinations (6 sizes × 4 colours)` plus `3 already in the matrix ·
  21 new`. It reads the row count straight from `#variantRows`, so it stays
  right after a generate.
* `+ New size` / `+ New colour` call the shared `UI.quickAdd`, then re-read the
  lookup so the new entry arrives with its code / swatch and stays selected.
* The hidden `<select multiple>`s are still in the DOM as the single source of
  truth, so `bindVariantEditor` keeps reading `selectedOptions` unchanged.
  Axis visibility comes from `vgenAxisHidden()` (the `d-none` on the axis
  wrapper) rather than the old `.mb-3` sniffing.
* The matrix side gained a sticky table head and a row-count pill.
* **The unused axis column is hidden.** A *Colour only* garment used to repeat
  an em-dash down the whole Size column; `.variant-grid.is-coloronly` /
  `.is-sizeonly` drop it (same for Size only).
* **Every variant gets a barcode.** `VariantService::buildBarcode()` derives an
  alphanumeric code from the SKU (`CAP-001-MAR` → `CAP001MAR`), skipping codes
  already in use, and `/variant-generate` returns it (it used to return `''`,
  which is why newly generated rows showed an empty Barcode box).
  `syncForProduct()` falls back to it whenever a row is saved with a blank
  barcode, and the browser mirrors the same rule (`autoBarcode()`) so the box is
  never left empty — an auto-filled code is dashed until the matrix is saved,
  and editing the SKU keeps it in step.
* **Housekeeping — pharmacy leftovers removed.** 20 files were deleted from the
  project: `db/erp_inventory (2).sql` (phpMyAdmin duplicate of the schema),
  `db/look90_backup_before_wipe.sql` (2.6 MB pre-wipe pharmacy dump — the
  untouched `abuhurayrapharmacy` database is still in MySQL as the fallback),
  `backend/storage/{full_purchase_reset,po_single_reset,live_repair_po00001,
  create_login_attempts}.sql`, `backend/storage/_live_repair_po.php`,
  `backend/storage/_av_ok.jpg`, 5 stale `logs/app-*.log`, 2 orphan avatars,
  4 superseded branding files and a stray `db/-Triggers.url` phpMyAdmin
  shortcut. Everything went into a safety zip **outside** the project
  (`htdocs/Look90_removed_files_2026-09-23.zip`). Deleting the pharmacy dumps
  was safe because no code references them. `db/README.md` documents that the
  folder is now the backup target. Project: **302 files / 3.1 MB**.
* **Broken branding references fixed.** `icon_logo_path` and `favicon_path`
  pointed at two `.jpg` files that did not exist on disk (so the logo icon and
  the favicon 404'd); they now point at the newest existing `logo-icon-*.png` /
  `logo-favicon-*.png`. All four logo paths were verified to resolve.
* **Product pictures drag & drop.** The *Manage order* list on the product page
  is reorderable with native HTML5 drag events (no library): rows move live
  while dragging and the order is saved with
  `POST /products/{id}/images/reorder`. The server then makes the picture in
  position 1 the **main** one (`ProductImageService::reorder()`), because
  `listForProduct()` sorts by `is_primary DESC, sort_order` — without that the
  dragged picture would jump back under the old main image. `products.image_path`
  is mirrored, the row number turns green at position 1, and the main badge
  follows.
* **Gotcha — never use a bare `main` class.** `app.css` defines `.main` as the
  page wrapper (`margin-left: var(--sidebar-w); min-height: 100vh;`), so a badge
  written as `class="badge text-bg-success main"` inherited `min-height: 100vh`
  and rendered as a tall green bar down the card. The picture badge is now
  `is-main`; this also cost a real bug fix. Check generic single-word class names
  (`main`, `page`, `content`, `active`, `open`, …) before reusing them — every
  `.active` rule in this file is scoped, but `.main` is not.
* **Fact tiles.** `.profile-kv` (product page, customer, supplier, party and user
  profile — 20 tiles across `pages.js` and `party.js`) is now a card: a coloured
  icon bubble, a small uppercase label and a 1.02 rem bold value, in a
  `repeat(auto-fill, minmax(200px, 1fr))` grid. The bubble is drawn with CSS on
  the existing first-child `<i>`, so **no page markup had to change**; the
  product page passes a tone (`is-violet`, `is-green`, `is-rose`, …) as the 4th
  `kv()` argument and the others keep the neutral primary tint. Cost reads red,
  Sale price and Stock value green, Tax amber. `.prod-detail-dates` became pill
  chips.
* **Archive is reversible.** `DELETE /products/{id}` only sets `archived_at` +
  `status = 'archived'`; nothing is deleted. The Products list has an **Archived**
  button in the header (and *Archived* in the Status filter) which flips the list
  to the soft-deleted rows, where an archived row shows an **Archived** badge and
  a **Restore** action. `POST /products/{id}/restore` puts it back with its
  Size × Colour matrix, pictures and stock balances intact —
  `ProductService::unarchive()`. `list()` takes `archived=1` (only archived),
  `archived=all` (both) or nothing (catalogue as usual). The product page shows
  *Restore* instead of *Edit / Archive* while a garment is archived.
* **Pictures can be chosen before the first save.** The product form has a
  *Pictures* section: pick several files, see live thumbnails, and they are
  uploaded to the gallery right after the product is created (or updated). The
  file input is stripped from the JSON payload (`delete data.images`). After
  that, the product page's *Pictures* card remains the place to reorder,
  set-primary or delete them.
* **Units are a clothing list.** The pharmacy units (Tablet, Capsule, Syrup,
  Injection, Ampoule, Suppository, IV Fluid … 28 of them, used by **zero**
  products) are switched off by `backend/database/clothing_units.sql`, which is
  safe because `/units?lookup=1` filters on `is_active = 1` and no document line
  references them. The dropdown now shows only garment units —
  `Bag · Bale · Box · Bundle · Carton · Case · Dozen · Gross · Kit · Lot ·
  Meter · Pack · Pair · Piece · Roll · Set · Yard` — and a new product starts on
  **Piece** instead of an empty *Select…*. Re-running the script is harmless
  (unique key on `company_id + code`); flip `is_active` back to 1 to restore one.
* **Products get a barcode too.** `ProductService::resolveBarcode()` applies the
  same rule at product level (`TSH-001` → `TSH001`), so a tag for the garment
  itself scans to the Size × Colour picker. The New product form shows what will
  be used under the Barcode box (`Left blank → TSH001 will be used.`), and
  `backend/database/backfill_product_barcodes.php --dry-run` fills every legacy
  row (all 50 seeded products were blank before this).
* **IDs are auto-increment everywhere.** All 75 tables that carry an `id`
  column are `AUTO_INCREMENT`; the six that do not (`user_roles`,
  `user_permissions`, `user_branches`, `user_locations`, `role_permissions` and
  the `vw_variant_stock` view) are junction tables / a view with composite keys,
  which is correct. No service or form ever posts its own `id`, and a blank SKU
  on a new product is filled from the `SKU-` document sequence — so a new
  product always lands on `MAX(id)+1` with a readable SKU.

---

## 5. Report changes

**Removed** (keys no longer resolve): `expired`, `near_expiry`,
`expiry_analysis`, plus the `GET /api/v1/inventory/expiring` endpoint and the
Inventory *Expiring* tab.

**Added**

| Group | Report key | Label |
|---|---|---|
| Products | `product_list` | Product list |
| Products | `variant_stock` | Variant stock |
| Products | `product_by_category` / `_brand` / `_size` / `_color` | Product by category / brand / size / colour |
| Products | `batch_stock` | Stock by store (lots) |
| Sales | `sales_by_size` / `_color` / `_brand` | Sales by size / colour / brand |
| Finance | `profit_by_size` / `_color` / `_brand` / `_category` | Profit by size / colour / brand / category |
| Finance | `inventory_profit` | Profit by product |

`medicine_list` is kept as a **hidden alias** of `product_list` so saved links
and bookmarks keep working.

---

## 6. Operational notes

* **Existing catalogue data is untouched by the schema migration.** Legacy
  products have `variant_mode = 'none'` and no variants, so they behave as simple
  stock items. The shop was then emptied and reseeded with 50 real garments
  (see §8).
* **Stock moves per variant.** Receiving, selling, transferring and adjusting a
  Size × Colour updates only that variant; the product-level figure is the sum
  of its variants.
* **Scanning prefers the variant.** `/api/v1/variants/scan?code=` resolves a
  variant barcode/SKU first and falls back to the product; a product-level code
  on a garment opens the POS Size × Colour picker instead of guessing.
* **Deleting a variant is safe.** Removed matrix rows are hard-deleted only when
  they have no stock and no movement history; otherwise they are deactivated.
* **Permissions.** Every role that could open the pharmacy *Expiring* tab or
  *Medicines* report group was granted the equivalent clothing tab/report, so no
  user lost access.
* **Nothing is ever sold below cost, and nothing at stock 0.** A hard rule now
  runs on the server (`SalesService::assertNotBelowCost` + `costFloor`), so POS
  orders, invoices, quotations and draft edits all refuse a line priced under
  the garment's cost — the variant's own `cost_price` when the line is a
  Size × Colour, otherwise the product's. A line discount counts: 10.00 with
  6.00 off on one unit is treated as 4.00. The document-level discount is capped
  too (`assertDiscountKeepsMargin`), because it must not drag the sale under the
  cost of the goods; the error names the largest discount that still works.
  Cost 0 means "no cost on file" and is never blocked, so nothing breaks for
  items entered without a cost. In the till, `commitPrice()` reverts a below-cost
  price to the last valid one, `paint()` flags any offending line, and *Place
  order* stops with the offending product named. Cards with `stock <= 0` are
  drawn dead on the POS grid (`is-out`, dashed + striped + an *Out of stock*
  badge) and cannot be added; the Size × Colour picker refuses a 0-stock cell.
  Posting a stock-0 line is refused by the server with a message naming the
  product and variant SKU.
* **POS · Size × Colour picker highlights the picked cell.** Every cell has a
  visible border and its own background so the matrix reads clearly. A cell that
  is already on the ticket gets a **green 2 px border, a tinted background and a
  count badge** (`is-added`); the cell just tapped pops with a blue ring
  (`is-active`); a refused pick shakes red (`is-denied`); sold-out cells are
  dashed and striped (`is-out`). `markVariantCell()` updates a single button in
  place — the picker never re-renders, so it stays open and does not scroll away
  while the cashier keeps adding sizes.
* **Gotcha — `frontend/assets/css/app.css` is append-only territory.** An
  earlier edit landed inside the unclosed `.pos-line-variant { … }` rule, which
  made the whole *Product pictures* block a **nested** rule set (valid CSS
  nesting, applied only to `.pos-line-variant` descendants) and therefore inert.
  Before appending to this file, confirm the last rule closes properly — the
  brace count must stay balanced (`grep -c {` equals `grep -c }`) and every
  product / POS selector should sit at nesting depth 0.
* **POS · Select payment scrolls on its own.** `.pos-pays` is capped
  (`max-height: 100px`, `74px` under 700 px of viewport height) and scrolls, so
  a long list of cash / bank / mobile-money buttons never pushes *Print* and
  *Place order* off the ticket. `syncPayScroll()` adds a bottom fade plus a
  small *scroll* hint only while there is more to see, and `revealActivePay()`
  keeps the chosen method in view. `.pos-ticket-foot` shrinks and scrolls as a
  last resort on short screens; inside the mobile cart sheet the cap is lifted
  (`max-height: none`) because the sheet already scrolls as a whole.

---

## 7. Verification performed

Three throwaway harnesses were run against the live `look90` database and then
deleted. Their coverage:

1. **Variant engine** — matrix creation, per-variant stock isolation, product
   rollup, legacy non-variant balance safety, scanner precedence, stock board,
   counters.
2. **Clothing services** — report catalogue contents, 27 reports executed, the
   `medicine_list` legacy alias, dashboard KPI/chart keys, product list/detail
   clothing fields, variant board, scanner.
3. **HTTP routes** — 32 assertions through the real router, CSRF and permission
   middleware: product list/detail/scan, variant board/counters/scan, sizes,
   colours, inventory stock (with size + colour columns), inventory summary,
   the removed `expiring` endpoint returning 404, every new report endpoint,
   the dashboard, and a full create → generate matrix → save matrix → read →
   scan → clean-up write path.

All assertions passed, and the database was left clean (no test rows).

---

## 8. The seeded shop (current state)

`look90_wipe_business_data.sql` + `seed_clothing.php` were run against the live
database, so the system now looks like a freshly stocked clothing shop:

| | |
|---|---|
| Products | **50** garments (Men 16, Women 16, Kids 7, Shoes 6, Accessories/Bags 5) |
| Variants | **447** Size × Colour sellable units |
| Variants with stock | 383 (64 intentionally empty, incl. **2 fully sold-out garments**) |
| Opening units | 6,269 |
| Stock value | **$74,544.90** |
| Sizes / colours / categories | 25 / 21 / 50 |
| Customers | 11 (walk-in + 10 retail) |
| Suppliers | 6 (Dubai, Istanbul, Guangzhou, Mogadishu, Hargeisa, Nairobi) |
| Sales, purchases, payments, journals | empty — a clean start |

Variant SKUs are readable and scannable, e.g. `TSH-001-BLK-M` (barcode
`TSH001BLKM`) for "Men Classic Crew Neck T-Shirt / Black / M".

Opening stock was written through `InventoryService::receiveStock`, so
`inventory_transactions` (383 `adjust_in` / `OPENING` rows) and their
`avg_cost` agree with the balances — stock valuation, the ledger and COGS are
consistent from day one.
