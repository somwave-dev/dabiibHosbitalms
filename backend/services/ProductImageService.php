<?php

/**
 * Look90 — product image gallery.
 *
 * A garment can hold many images (front, back, colourway, fabric …). The first
 * image is mirrored into products.image_path so invoices, the POS grid and any
 * older screen keeps working without knowing about the gallery.
 */
class ProductImageService
{
    /** Gallery for a product, primary first then by sort order. */
    public function listForProduct(int $productId): array
    {
        return DB::fetchAll(
            'SELECT pi.*, pv.sku AS variant_sku, s.name AS size_name, c.name AS color_name, c.hex_code
             FROM product_images pi
             LEFT JOIN product_variants pv ON pv.id = pi.variant_id
             LEFT JOIN sizes s ON s.id = pv.size_id
             LEFT JOIN colors c ON c.id = pv.color_id
             WHERE pi.product_id = ? AND pi.company_id = ?
             ORDER BY pi.is_primary DESC, pi.sort_order, pi.id',
            [$productId, Context::companyId()]
        );
    }

    /**
     * Store one or more uploaded images.
     *
     * @param array $files entries from $_FILES (single or multi shape)
     * @return array the refreshed gallery
     */
    public function add(int $productId, array $files, ?int $variantId = null, ?string $altText = null): array
    {
        $companyId = Context::companyId();
        $product = DB::fetch('SELECT * FROM products WHERE id = ? AND company_id = ?', [$productId, $companyId]);
        if (!$product) {
            throw new AppException('Product not found', 404);
        }
        if ($variantId) {
            $ok = DB::fetch('SELECT id FROM product_variants WHERE id = ? AND product_id = ?', [$variantId, $productId]);
            if (!$ok) {
                throw new AppException('The selected variant does not belong to this product', 422);
            }
        }

        $normalised = self::normaliseFiles($files);
        if (!$normalised) {
            throw new AppException('No image uploaded', 422);
        }

        $app = require dirname(__DIR__) . '/config/app.php';
        $maxBytes = ((int) $app['upload_max_kb']) * 1024;
        $allowed = $app['allowed_image_mimes'];
        $extByMime = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ];

        $dir = dirname(__DIR__) . '/storage/uploads/products';
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        $nextOrder = (int) (DB::fetch(
            'SELECT COALESCE(MAX(sort_order), -1) m FROM product_images WHERE product_id = ?',
            [$productId]
        )['m'] ?? -1) + 1;
        $hasPrimary = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM product_images WHERE product_id = ? AND is_primary = 1',
            [$productId]
        )['c'] ?? 0) > 0;

        $saved = 0;
        foreach ($normalised as $file) {
            if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                throw new AppException('Image upload failed (error ' . (int) $file['error'] . ')', 422);
            }
            if ((int) ($file['size'] ?? 0) <= 0) {
                throw new AppException('The uploaded image is empty', 422);
            }
            if ((int) $file['size'] > $maxBytes) {
                throw new AppException('Image exceeds the ' . (int) $app['upload_max_kb'] . ' KB limit', 422);
            }
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = $finfo->file($file['tmp_name']);
            if (!in_array($mime, $allowed, true) || !isset($extByMime[$mime])) {
                throw new AppException('Invalid image type — use JPG, PNG, WEBP or GIF', 422);
            }
            $base = 'p' . $productId . '-' . bin2hex(random_bytes(6));
            $stored = ImageOptimizer::storeUpload(
                (string) $file['tmp_name'],
                $dir,
                $base,
                ImageOptimizer::productPreset()
            );
            $name = $stored['filename'];
            DB::insert('product_images', [
                'company_id' => $companyId,
                'product_id' => $productId,
                'variant_id' => $variantId,
                'file_path' => 'products/' . $name,
                'alt_text' => $altText ?: ($product['name'] ?? null),
                'sort_order' => $nextOrder++,
                'is_primary' => (!$hasPrimary && $saved === 0) ? 1 : 0,
                'created_by' => Context::userId(),
            ]);
            $saved++;
        }

        $this->syncPrimary($productId);
        AuditService::log('UPDATE', 'product_images', $productId, null, ['added' => $saved]);
        return $this->listForProduct($productId);
    }

    public function delete(int $productId, int $imageId): array
    {
        $companyId = Context::companyId();
        $row = DB::fetch(
            'SELECT * FROM product_images WHERE id = ? AND product_id = ? AND company_id = ?',
            [$imageId, $productId, $companyId]
        );
        if (!$row) {
            throw new AppException('Image not found', 404);
        }
        DB::execute('DELETE FROM product_images WHERE id = ?', [$imageId]);
        $file = dirname(__DIR__) . '/storage/uploads/' . $row['file_path'];
        if (is_file($file)) {
            @unlink($file);
        }
        // Promote the next image so the product is never left without a picture.
        if ((int) $row['is_primary'] === 1) {
            $next = DB::fetch(
                'SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order, id LIMIT 1',
                [$productId]
            );
            if ($next) {
                DB::update('product_images', ['is_primary' => 1], 'id = ?', [(int) $next['id']]);
            }
        }
        $this->syncPrimary($productId);
        AuditService::log('DELETE', 'product_images', $imageId, $row);
        return $this->listForProduct($productId);
    }

    public function setPrimary(int $productId, int $imageId): array
    {
        $companyId = Context::companyId();
        $row = DB::fetch(
            'SELECT id FROM product_images WHERE id = ? AND product_id = ? AND company_id = ?',
            [$imageId, $productId, $companyId]
        );
        if (!$row) {
            throw new AppException('Image not found', 404);
        }
        DB::execute('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [$productId]);
        DB::update('product_images', ['is_primary' => 1], 'id = ?', [$imageId]);
        $this->syncPrimary($productId);
        return $this->listForProduct($productId);
    }

    public function reorder(int $productId, array $ids): array
    {
        $companyId = Context::companyId();
        $order = 0;
        $first = null;
        foreach ($ids as $id) {
            $id = (int) $id;
            if ($id <= 0) {
                continue;
            }
            if ($first === null) {
                $first = $id;
            }
            DB::execute(
                'UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ? AND company_id = ?',
                [$order++, $id, $productId, $companyId]
            );
        }
        // The picture at the top of the list is the one customers see first, so
        // dragging a picture to the front also makes it the main one.
        if ($first) {
            DB::execute('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [$productId]);
            DB::update('product_images', ['is_primary' => 1], 'id = ?', [$first]);
        }
        $this->syncPrimary($productId);
        AuditService::log('UPDATE', 'product_images', $productId, null, ['reordered' => count($ids), 'main' => $first]);
        return $this->listForProduct($productId);
    }

    /** Keep products.image_path pointing at the primary gallery image. */
    public function syncPrimary(int $productId): void
    {
        $row = DB::fetch(
            'SELECT file_path FROM product_images
             WHERE product_id = ? ORDER BY is_primary DESC, sort_order, id LIMIT 1',
            [$productId]
        );
        DB::update('products', ['image_path' => $row['file_path'] ?? null], 'id = ?', [$productId]);
    }

    /** $_FILES can arrive flat or as name[] arrays — flatten both shapes. */
    private static function normaliseFiles(array $files): array
    {
        if (!isset($files['name'])) {
            return [];
        }
        if (!is_array($files['name'])) {
            return [$files];
        }
        $out = [];
        foreach (array_keys($files['name']) as $i) {
            $out[] = [
                'name' => $files['name'][$i],
                'type' => $files['type'][$i] ?? '',
                'tmp_name' => $files['tmp_name'][$i] ?? '',
                'error' => $files['error'][$i] ?? UPLOAD_ERR_NO_FILE,
                'size' => $files['size'][$i] ?? 0,
            ];
        }
        return $out;
    }
}
