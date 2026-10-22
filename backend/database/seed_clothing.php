<?php

/**
 * Look90 — clothing catalogue seeder.
 *
 * Creates a fresh clothing shop: 50 garments with full Size × Colour matrices,
 * opening stock through the real stock engine, plus customers and suppliers.
 *
 * Run AFTER wiping the business data:
 *   mysql -u root look90 < backend/database/look90_wipe_business_data.sql
 *   php backend/database/seed_clothing.php
 *
 * Re-running is safe: products whose SKU already exists are skipped.
 */

declare(strict_types=1);

$backend = dirname(__DIR__);
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
DB::boot(require $backend . '/config/database.php');

$companyId = (int) DB::fetch('SELECT MIN(id) c FROM companies')['c'];
$branch = DB::fetch('SELECT id, name FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);
$store = DB::fetch(
    'SELECT id, name FROM locations WHERE company_id = ? AND is_default = 1 ORDER BY id LIMIT 1',
    [$companyId]
) ?: DB::fetch('SELECT id, name FROM locations WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId]);

if (!$branch || !$store) {
    exit("FAIL: no branch / store seed data — run seed.php first.\n");
}

$branchId = (int) $branch['id'];
$locationId = (int) $store['id'];

$user = DB::fetch('SELECT * FROM users WHERE company_id = ? AND status = "active" ORDER BY id LIMIT 1', [$companyId]);
$_SESSION = [
    'user' => $user,
    'context' => ['company_id' => $companyId, 'branch_id' => $branchId, 'location_id' => $locationId],
    'permissions' => ['*'],
    'branch_ids' => [$branchId],
    'location_ids' => [$locationId],
];

echo "Company #{$companyId} · branch {$branch['name']} · store {$store['name']}\n\n";

/** id => code lookups so the catalogue below can be written by code. */
function codeMap(string $table, int $companyId, string $codeCol = 'code'): array
{
    $map = [];
    foreach (DB::fetchAll('SELECT id, `' . $codeCol . '` c FROM `' . $table . '` WHERE company_id = ?', [$companyId]) as $r) {
        $map[strtoupper((string) $r['c'])] = (int) $r['id'];
    }
    return $map;
}

$cats = codeMap('categories', $companyId);
$brands = codeMap('brands', $companyId);
$units = codeMap('units', $companyId);
$sizes = codeMap('sizes', $companyId);
$colors = codeMap('colors', $companyId);

// ============================================================
// Customers & suppliers (the walk-in customer #1 is preserved by the wipe)
// ============================================================

$customerNames = [
    ['Ayaan Cabdi Warsame', '+252 61 555 0101', 'Mogadishu'],
    ['Maxamed Cali Nuur', '+252 61 555 0102', 'Mogadishu'],
    ['Hodan Yuusuf Farax', '+252 61 555 0103', 'Hargeisa'],
    ['Cabdirahman Xasan', '+252 61 555 0104', 'Kismayo'],
    ['Faduumo Cismaan', '+252 61 555 0105', 'Mogadishu'],
    ['Ilhaan Shire', '+252 61 555 0106', 'Bosaso'],
    ['Khadiija Maxamuud', '+252 61 555 0107', 'Mogadishu'],
    ['Sacdiya Aadan', '+252 61 555 0108', 'Baidoa'],
    ['Bashiir Faarax', '+252 61 555 0109', 'Mogadishu'],
    ['Nimco Jaamac', '+252 61 555 0110', 'Galkayo'],
];
$cSeq = (int) DB::fetch('SELECT COALESCE(MAX(id), 0) c FROM customers')['c'];
foreach ($customerNames as $i => [$name, $phone, $city]) {
    $code = 'C-' . str_pad((string) ($cSeq + $i + 1), 5, '0', STR_PAD_LEFT);
    $exists = DB::fetch('SELECT id FROM customers WHERE company_id = ? AND code = ?', [$companyId, $code]);
    if ($exists) {
        continue;
    }
    DB::insert('customers', [
        'company_id' => $companyId,
        'code' => $code,
        'name' => $name,
        'phone' => $phone,
        'city' => $city,
        'credit_limit' => 500,
        'payment_term_id' => 1,
        'opening_balance' => 0,
        'current_balance' => 0,
        'status' => 'active',
    ]);
}
echo 'Customers: ' . count($customerNames) . " ready\n";

$supplierRows = [
    ['Somali Textile Import', '+252 61 700 0201', 'Dubai', 'UAE'],
    ['Istanbul Garment Trading', '+90 212 555 0202', 'Istanbul', 'Turkey'],
    ['Guangzhou Apparel Co.', '+86 20 555 0203', 'Guangzhou', 'China'],
    ['Mogadishu Fabric Market', '+252 61 700 0204', 'Mogadishu', 'Somalia'],
    ['Hargeisa Shoe Wholesale', '+252 63 700 0205', 'Hargeisa', 'Somalia'],
    ['Nairobi Fashion Supplies', '+254 20 555 0206', 'Nairobi', 'Kenya'],
];
$sSeq = (int) DB::fetch('SELECT COALESCE(MAX(id), 0) c FROM suppliers')['c'];
foreach ($supplierRows as $i => [$name, $phone, $city, $country]) {
    $code = 'S-' . str_pad((string) ($sSeq + $i + 1), 5, '0', STR_PAD_LEFT);
    $exists = DB::fetch('SELECT id FROM suppliers WHERE company_id = ? AND code = ?', [$companyId, $code]);
    if ($exists) {
        continue;
    }
    DB::insert('suppliers', [
        'company_id' => $companyId,
        'code' => $code,
        'name' => $name,
        'phone' => $phone,
        'city' => $city,
        'address' => $city . ', ' . $country,
        'credit_limit' => 5000,
        'payment_term_id' => 2,
        'opening_balance' => 0,
        'current_balance' => 0,
        'status' => 'active',
    ]);
}
echo 'Suppliers: ' . count($supplierRows) . " ready\n\n";

/** Named size sets so the catalogue rows stay readable. */
$sizeSets = [
    'tops'     => ['XS', 'S', 'M', 'L', 'XL', '2XL'],
    'alpha'    => ['S', 'M', 'L', 'XL', '2XL'],
    'alpha3'   => ['S', 'M', 'L'],
    'pants'    => ['30', '32', '34', '36', '38'],
    'pants_w'  => ['28', '30', '32', '34', '36'],
    'shoe_m'   => ['40', '41', '42', '43', '44'],
    'shoe_w'   => ['36', '37', '38', '39', '40'],
    'kid'      => ['3-4Y', '5-6Y', '7-8Y', '9-10Y'],
    'kid_sm'   => ['5-6Y', '7-8Y', '9-10Y'],
    'baby'     => ['1-2Y', '3-4Y'],
    'kid_shoe' => ['28', '30', '32', '34'],
    'free'     => ['FREE'],
];

/**
 * The catalogue.
 * [name, category, brand, unit, gender, variant_mode, size set, colours, cost, price, reorder]
 */
$catalogue = [
    // ---------------- MEN ----------------
    ['Men Classic Crew Neck T-Shirt', 'MEN-TSH', 'LOCAL', 'pcs', 'men', 'size_color', 'tops', ['BLK', 'WHT', 'NVY', 'GRY'], 4.20, 9.50, 6],
    ['Men Polo Shirt', 'MEN-TSH', 'IMPORT', 'pcs', 'men', 'size_color', 'alpha', ['WHT', 'NVY', 'RED'], 6.80, 14.90, 5],
    ['Men Oxford Long Sleeve Shirt', 'MEN-SHT', 'IMPORT', 'pcs', 'men', 'size_color', 'alpha', ['WHT', 'SKY'], 8.50, 19.90, 5],
    ['Men Check Casual Shirt', 'MEN-SHT', 'LOCAL', 'pcs', 'men', 'size_color', 'alpha', ['BLU', 'RED', 'GRN'], 7.20, 16.50, 4],
    ['Men Slim Fit Jeans', 'MEN-JNS', 'IMPORT', 'pcs', 'men', 'size_color', 'pants', ['DNM', 'BLK'], 11.00, 24.90, 4],
    ['Men Chino Trousers', 'MEN-TRS', 'IMPORT', 'pcs', 'men', 'size_color', 'pants', ['BGE', 'OLV', 'NVY'], 9.80, 21.90, 4],
    ['Men Formal Trousers', 'MEN-TRS', 'LOCAL', 'pcs', 'men', 'size_color', 'pants', ['BLK', 'GRY'], 10.50, 23.50, 3],
    ['Men Denim Jacket', 'MEN-JKT', 'IMPORT', 'pcs', 'men', 'size_color', 'alpha', ['DNM'], 16.00, 34.90, 3],
    ['Men Bomber Jacket', 'MEN-JKT', 'IMPORT', 'pcs', 'men', 'size_color', 'alpha3', ['BLK', 'OLV'], 18.50, 39.90, 3],
    ['Men Fleece Hoodie', 'MEN-JKT', 'LOCAL', 'pcs', 'men', 'size_color', 'alpha', ['GRY', 'BLK', 'MAR'], 12.00, 27.50, 4],
    ['Men Two-Piece Suit', 'MEN-SUT', 'IMPORT', 'set', 'men', 'size_color', 'pants', ['BLK', 'NVY'], 45.00, 99.00, 2],
    ['Men Kaftan', 'MEN-KFT', 'LOCAL', 'pcs', 'men', 'size_color', 'alpha', ['WHT', 'CRM', 'BLU'], 13.50, 29.90, 3],
    ['Men Cargo Shorts', 'MEN-SHR', 'LOCAL', 'pcs', 'men', 'size_color', 'alpha', ['OLV', 'BGE'], 7.50, 16.90, 4],
    ['Men Macawiis (Traditional)', 'TRD-MCW', 'LOCAL', 'pcs', 'men', 'color', 'free', ['MLT', 'BLU', 'GRN', 'GRY'], 5.50, 12.50, 6],
    ['Men Sport Tracksuit', 'SPORT', 'IMPORT', 'set', 'men', 'size_color', 'alpha', ['BLK', 'BLU'], 22.00, 47.50, 3],
    ['Men Underwear 2-Pack', 'UND-MEN', 'LOCAL', 'pack', 'men', 'size_color', 'alpha', ['BLK', 'GRY'], 3.80, 8.90, 8],

    // ---------------- WOMEN ----------------
    ['Women Floral Summer Dress', 'WMN-DRS', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha', ['PNK', 'MLT', 'BLU'], 14.00, 31.90, 4],
    ['Women Maxi Dress', 'WMN-DRS', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha3', ['MAR', 'NVY'], 17.50, 38.50, 3],
    ['Women Abaya', 'WMN-ABY', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha', ['BLK', 'NVY', 'BRN'], 19.00, 42.00, 5],
    ['Women Hijab', 'WMN-HJB', 'LOCAL', 'pcs', 'women', 'color', 'free', ['BLK', 'WHT', 'BGE', 'MAR', 'GRN'], 3.20, 7.50, 10],
    ['Women Chiffon Blouse', 'WMN-BLS', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha', ['WHT', 'CRM', 'PNK'], 8.80, 19.50, 4],
    ['Women Pleated Skirt', 'WMN-SKT', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha3', ['BLK', 'BGE', 'NVY'], 9.50, 21.00, 3],
    ['Women High-Waist Jeans', 'WMN-TRS', 'IMPORT', 'pcs', 'women', 'size_color', 'pants_w', ['DNM', 'GRY'], 12.50, 27.90, 4],
    ['Women Linen Trousers', 'WMN-TRS', 'IMPORT', 'pcs', 'women', 'size_color', 'pants_w', ['BGE', 'WHT', 'OLV'], 10.80, 23.90, 3],
    ['Women Kaftan Dress', 'WMN-KFT', 'LOCAL', 'pcs', 'women', 'size_color', 'alpha', ['CRM', 'GLD', 'PUR'], 16.50, 36.90, 3],
    ['Women Denim Jacket', 'WMN-JKT', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha3', ['DNM'], 15.00, 33.50, 3],
    ['Women Knit Cardigan', 'WMN-JKT', 'LOCAL', 'pcs', 'women', 'size_color', 'alpha', ['BGE', 'GRY', 'PUR'], 11.50, 25.90, 4],
    ['Women Sports Leggings', 'SPORT', 'LOCAL', 'pcs', 'women', 'size_color', 'alpha', ['BLK', 'NVY'], 6.50, 14.90, 6],
    ['Women Evening Gown', 'WMN-DRS', 'IMPORT', 'pcs', 'women', 'size_color', 'alpha3', ['BLK', 'PUR', 'NVY'], 34.00, 75.00, 2],
    ['Women Guntiino (Traditional)', 'TRD-GNT', 'LOCAL', 'pcs', 'women', 'color', 'free', ['MLT', 'GLD', 'PNK'], 12.00, 26.50, 4],
    ['Women Shawl', 'TRD-SHW', 'LOCAL', 'pcs', 'women', 'color', 'free', ['BGE', 'GRY', 'MAR'], 7.00, 15.90, 5],
    ['Women Scarf', 'ACC-SCF', 'LOCAL', 'pcs', 'women', 'color', 'free', ['MLT', 'PNK', 'SKY'], 4.50, 10.50, 6],

    // ---------------- KIDS ----------------
    ['Kids Boys T-Shirt 2-Pack', 'KID-BOY', 'LOCAL', 'pack', 'boys', 'size_color', 'kid', ['BLK', 'WHT', 'BLU'], 5.20, 12.50, 6],
    ['Kids Girls Summer Dress', 'KID-GRL', 'IMPORT', 'pcs', 'girls', 'size_color', 'kid', ['PNK', 'PUR', 'YEL'], 7.50, 17.50, 4],
    ['Kids Baby Romper', 'KID-BBY', 'IMPORT', 'pcs', 'baby', 'size_color', 'baby', ['CRM', 'SKY'], 4.80, 11.50, 5],
    ['Kids School Uniform Shirt', 'KID-SCH', 'LOCAL', 'pcs', 'kids', 'size_color', 'kid', ['WHT', 'SKY'], 4.00, 9.00, 10],
    ['Kids School Trousers', 'KID-SCH', 'LOCAL', 'pcs', 'kids', 'size_color', 'kid', ['NVY', 'BLK'], 4.80, 10.90, 10],
    ['Kids Fleece Hoodie', 'KID-BOY', 'LOCAL', 'pcs', 'kids', 'size_color', 'kid_sm', ['GRY', 'RED'], 6.20, 14.50, 5],
    ['Kids Sandals', 'SHO-KID', 'LOCAL', 'pair', 'kids', 'size_color', 'kid_shoe', ['BRN', 'BLK'], 5.50, 12.90, 4],

    // ---------------- SHOES ----------------
    ['Men Leather Formal Shoes', 'SHO-MEN', 'IMPORT', 'pair', 'men', 'size_color', 'shoe_m', ['BLK', 'BRN'], 21.00, 46.90, 3],
    ['Men Casual Sneakers', 'SHO-SNK', 'IMPORT', 'pair', 'men', 'size_color', 'shoe_m', ['WHT', 'BLK', 'NVY'], 16.50, 36.90, 4],
    ['Men Leather Sandals', 'SHO-SND', 'LOCAL', 'pair', 'men', 'size_color', 'shoe_m', ['BRN', 'BLK'], 8.50, 19.50, 4],
    ['Women High Heels', 'SHO-WMN', 'IMPORT', 'pair', 'women', 'size_color', 'shoe_w', ['BLK', 'MAR', 'CRM'], 15.00, 34.50, 3],
    ['Women Canvas Sneakers', 'SHO-SNK', 'IMPORT', 'pair', 'women', 'size_color', 'shoe_w', ['WHT', 'PNK'], 13.50, 30.90, 4],
    ['Women Ballerina Flats', 'SHO-WMN', 'IMPORT', 'pair', 'women', 'size_color', 'shoe_w', ['BLK', 'BGE'], 11.00, 25.50, 4],

    // ---------------- ACCESSORIES & BAGS ----------------
    ['Leather Belt', 'ACC-BLT', 'IMPORT', 'pcs', 'unisex', 'color', 'free', ['BRN', 'BLK'], 5.00, 12.00, 6],
    ['Classic Wrist Watch', 'ACC-WCH', 'IMPORT', 'pcs', 'unisex', 'color', 'free', ['SLV', 'GLD'], 18.00, 39.90, 3],
    ['Baseball Cap', 'ACC-CAP', 'LOCAL', 'pcs', 'unisex', 'color', 'free', ['BLK', 'WHT', 'NVY'], 3.80, 9.00, 8],
    ['Travel Backpack', 'BAG-BKP', 'IMPORT', 'pcs', 'unisex', 'color', 'free', ['BLK', 'GRY', 'NVY'], 14.50, 32.50, 3],
    ['Trolley Travel Bag', 'BAG-TRV', 'IMPORT', 'pcs', 'unisex', 'color', 'free', ['BLK', 'NVY'], 28.00, 62.00, 2],
];

// ============================================================
// Create the catalogue
// ============================================================

$productService = new ProductService();
$inventory = new InventoryService();

$taxId = (int) DB::fetch('SELECT id FROM taxes WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'];
$tagSeq = [];
$created = 0;
$skipped = 0;
$variantCount = 0;
$stockUnits = 0.0;
$stockValue = 0.0;
$variantIndex = 0;
$productIndex = -1;

// Two whole garments ship as sold out, and every 9th variant of the rest is
// empty too, so the Out-of-stock report and the sold-out alerts have real data.
$soldOutProducts = [12, 43];

foreach ($catalogue as $row) {
    [$name, $catCode, $brandCode, $unitCode, $gender, $mode, $sizeKey, $colorCodes, $cost, $price, $reorder] = $row;
    $productIndex++;

    $catCode = strtoupper($catCode);
    if (!isset($cats[$catCode])) {
        echo "  ! skip {$name} — unknown category {$catCode}\n";
        continue;
    }

    // Readable base SKU: last segment of the category code + a running number.
    $tag = preg_replace('/[^A-Z0-9]/', '', (string) preg_replace('/^[A-Z]+-/', '', $catCode));
    if ($tag === '') {
        $tag = 'ITEM';
    }
    $tagSeq[$tag] = ($tagSeq[$tag] ?? 0) + 1;
    $baseSku = $tag . '-' . str_pad((string) $tagSeq[$tag], 3, '0', STR_PAD_LEFT);

    if (DB::fetch('SELECT id FROM products WHERE company_id = ? AND sku = ?', [$companyId, $baseSku])) {
        $skipped++;
        continue;
    }

    $sizeCodes = $mode === 'color' ? [null] : ($sizeSets[$sizeKey] ?? ['FREE']);
    $colorList = $mode === 'size' ? [null] : $colorCodes;

    $variants = [];
    foreach ($colorList as $colorCode) {
        foreach ($sizeCodes as $sizeCode) {
            if ($colorCode !== null && !isset($colors[strtoupper((string) $colorCode)])) {
                continue;
            }
            if ($sizeCode !== null && !isset($sizes[strtoupper((string) $sizeCode)])) {
                continue;
            }
            $sku = VariantService::buildSku(
                $baseSku,
                $sizeCode !== null ? (string) $sizeCode : null,
                $colorCode !== null ? (string) $colorCode : null,
                $companyId
            );
            $variants[] = [
                'size_id' => $sizeCode !== null ? $sizes[strtoupper((string) $sizeCode)] : null,
                'color_id' => $colorCode !== null ? $colors[strtoupper((string) $colorCode)] : null,
                'sku' => $sku,
                'barcode' => strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $sku)),
                'cost_price' => $cost,
                'sale_price' => $price,
                'is_active' => 1,
            ];
        }
    }

    if (!$variants) {
        echo "  ! skip {$name} — no valid size / colour combination\n";
        continue;
    }

    $product = $productService->save(null, [
        'sku' => $baseSku,
        'barcode' => '',
        'name' => $name,
        'description' => $name . ' — ' . $catCode,
        'product_type' => 'stock',
        'variant_mode' => $mode,
        'gender' => $gender,
        'season' => '',
        'material' => '',
        'category_id' => $cats[$catCode],
        'brand_id' => $brands[strtoupper($brandCode)] ?? null,
        'unit_id' => $units[strtoupper($unitCode)] ?? reset($units),
        'tax_id' => $taxId,
        'cost_price' => $cost,
        'sale_price' => $price,
        'wholesale_price' => round($price * 0.8, 2),
        'min_qty' => $reorder,
        'max_qty' => $reorder * 6,
        'reorder_qty' => $reorder,
        'status' => 'active',
        'variants' => $variants,
    ]);

    $productId = (int) $product['id'];
    $created++;

    foreach ($product['variants'] as $v) {
        $variantIndex++;
        $qty = 0;
        if (!in_array($productIndex, $soldOutProducts, true) && $variantIndex % 9 !== 0) {
            $qty = 4 + (crc32((string) $v['sku']) % 27);
        }
        if ($qty > 0) {
            $inventory->receiveStock([
                'company_id' => $companyId,
                'branch_id' => $branchId,
                'location_id' => $locationId,
                'product_id' => $productId,
                'variant_id' => (int) $v['id'],
                'quantity' => $qty,
                'unit_cost' => (float) $v['cost_price'],
                'txn_type' => 'adjust_in',
                'reference_type' => 'opening',
                'reference_no' => 'OPENING',
                'notes' => 'Opening stock (clothing seed)',
            ]);
            $variantCount++;
            $stockUnits += $qty;
            $stockValue += $qty * (float) $v['cost_price'];
        }
    }
}

echo "Products created : {$created}" . ($skipped ? " (skipped {$skipped} existing)" : '') . "\n";
echo 'Variants stocked : ' . $variantCount . "\n";
echo 'Opening units    : ' . number_format($stockUnits) . "\n";
echo 'Stock value      : ' . number_format($stockValue, 2) . "\n";

$totals = DB::fetch(
    'SELECT (SELECT COUNT(*) FROM products WHERE company_id = ?) products,
            (SELECT COUNT(*) FROM product_variants WHERE company_id = ?) variants,
            (SELECT COUNT(*) FROM customers WHERE company_id = ?) customers,
            (SELECT COUNT(*) FROM suppliers WHERE company_id = ?) suppliers',
    [$companyId, $companyId, $companyId, $companyId]
);
echo "\nIn database now: {$totals['products']} products · {$totals['variants']} variants · {$totals['customers']} customers · {$totals['suppliers']} suppliers\n";
