<?php

/**
 * Look90 — backfill product barcodes.
 *
 * Products created before the barcode rule (and the seeded catalogue) carry no
 * barcode, so a tag for the garment itself cannot be scanned. This derives one
 * from the SKU exactly like ProductService::resolveBarcode():
 *
 *     TSH-001   →  TSH001
 *     CAP-001   →  CAP001
 *
 * Codes already used by another product or by a Size × Colour variant are
 * skipped, so nothing is ever duplicated. Products that already have a barcode
 * are never touched, so the script is safe to re-run.
 *
 * Usage:  php backend/database/backfill_product_barcodes.php [--dry-run]
 */

declare(strict_types=1);

$backend = dirname(__DIR__);
require $backend . '/helpers/Env.php';
Env::loadProject($backend);
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
DB::boot(require $backend . '/config/database.php');

$dryRun = in_array('--dry-run', array_slice($argv ?? [], 1), true);
$companyId = (int) DB::fetch('SELECT MIN(id) c FROM companies')['c'];

/** Is this code taken by any product or variant in the company? */
$taken = static function (string $code, int $companyId, int $selfId): bool {
    $p = DB::fetch(
        'SELECT id FROM products WHERE company_id = ? AND barcode = ? AND id <> ?',
        [$companyId, $code, $selfId]
    );
    if ($p) {
        return true;
    }
    return (bool) DB::fetch('SELECT id FROM product_variants WHERE company_id = ? AND barcode = ?', [$companyId, $code]);
};

$rows = DB::fetchAll(
    'SELECT id, sku, name FROM products
     WHERE company_id = ? AND (barcode IS NULL OR barcode = "")
     ORDER BY id',
    [$companyId]
);

$updated = 0;
$skipped = 0;
foreach ($rows as $p) {
    $base = strtoupper((string) preg_replace('/[^A-Za-z0-9]+/', '', (string) $p['sku']));
    if ($base === '') {
        $skipped++;
        echo "  skip  #{$p['id']} " . $p['name'] . " — no usable SKU\n";
        continue;
    }
    $base = substr($base, 0, 28);
    $candidate = $base;
    $n = 1;
    while ($taken($candidate, $companyId, (int) $p['id'])) {
        $n++;
        $candidate = $base . '-' . $n;
    }
    if (!$dryRun) {
        DB::update('products', ['barcode' => $candidate], 'id = ?', [(int) $p['id']]);
    }
    $updated++;
    echo '  ' . ($dryRun ? 'would set' : 'set') . "  {$p['sku']} → {$candidate}   ({$p['name']})\n";
}

echo "\n" . ($dryRun ? 'Dry run — nothing written. ' : '')
    . "Barcodes " . ($dryRun ? 'to fill' : 'filled') . ": {$updated}"
    . ($skipped ? "   skipped: {$skipped}" : '') . "\n";

$remaining = (int) DB::fetch(
    'SELECT COUNT(*) c FROM products WHERE company_id = ? AND (barcode IS NULL OR barcode = "")',
    [$companyId]
)['c'];
echo "Products still without a barcode: {$remaining}\n";
