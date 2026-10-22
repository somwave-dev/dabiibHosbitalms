<?php

class ProductController
{
    private ProductService $svc;

    public function __construct()
    {
        $this->svc = new ProductService();
    }

    public function index(Request $req): void
    {
        Response::success($this->svc->list($req->query));
    }

    public function show(Request $req, array $params): void
    {
        Response::success($this->svc->getDetail((int) $params['id']));
    }

    public function store(Request $req): void
    {
        Response::success($this->svc->save(null, $req->body), 'Created', 201);
    }

    public function update(Request $req, array $params): void
    {
        Response::success($this->svc->save((int) $params['id'], $req->body), 'Updated');
    }

    public function destroy(Request $req, array $params): void
    {
        $this->svc->archive((int) $params['id']);
        Response::success(null, 'Archived');
    }

    /** POST /products/{id}/restore — bring an archived product back. */
    public function restore(Request $req, array $params): void
    {
        Response::success($this->svc->unarchive((int) $params['id']), 'Product restored');
    }

    public function upload(Request $req, array $params): void
    {
        if (empty($req->files['image'])) {
            throw new AppException('No image uploaded', 422);
        }
        Response::success($this->svc->uploadImage((int) $params['id'], $req->files['image']), 'Image uploaded');
    }

    /** GET /products/{id}/images — the whole gallery. */
    public function images(Request $req, array $params): void
    {
        $this->svc->assertCompanyProduct((int) $params['id']);
        Response::success((new ProductImageService())->listForProduct((int) $params['id']));
    }

    /** POST /products/{id}/images — upload one or many pictures at once. */
    public function uploadImages(Request $req, array $params): void
    {
        $files = $req->files['images'] ?? $req->files['image'] ?? [];
        if (!$files) {
            throw new AppException('Choose at least one image', 422);
        }
        $variantId = (int) $req->input('variant_id', 0) ?: null;
        $alt = trim((string) $req->input('alt_text', ''));
        Response::success(
            (new ProductImageService())->add((int) $params['id'], $files, $variantId, $alt ?: null),
            'Images uploaded',
            201
        );
    }

    /** DELETE /products/{id}/images/{imageId} */
    public function deleteImage(Request $req, array $params): void
    {
        Response::success(
            (new ProductImageService())->delete((int) $params['id'], (int) $params['imageId']),
            'Image deleted'
        );
    }

    /** POST /products/{id}/images/{imageId}/primary */
    public function primaryImage(Request $req, array $params): void
    {
        Response::success(
            (new ProductImageService())->setPrimary((int) $params['id'], (int) $params['imageId']),
            'Primary image updated'
        );
    }

    /** POST /products/{id}/images/reorder — body: { ids: [..] } */
    public function reorderImages(Request $req, array $params): void
    {
        $ids = $req->body['ids'] ?? $req->input('ids', []);
        if (!is_array($ids)) {
            throw new AppException('ids must be a list', 422);
        }
        Response::success((new ProductImageService())->reorder((int) $params['id'], $ids), 'Order saved');
    }

    public function lookup(Request $req): void
    {
        $q = trim((string) $req->input('q', ''));
        $barcode = trim((string) $req->input('barcode', ''));
        if ($barcode !== '') {
            $row = $this->svc->lookupList('', $barcode);
            Response::success($row ?: null);
            return;
        }
        Response::success($this->svc->lookupList($q, ''));
    }

    /**
     * Clothing POS scanner: resolve a typed/scanned code to a product, and to
     * the exact Size × Colour variant when the code belongs to one.
     */
    public function scan(Request $req): void
    {
        $code = trim((string) $req->input('code', $req->input('q', '')));
        $match = (new VariantService())->scan($code);
        if (!$match) {
            throw new AppException('No product matches "' . $code . '"', 404);
        }
        $variants = [];
        if (($match['variant_mode'] ?? 'none') !== 'none') {
            $variants = (new VariantService())->listForProduct((int) $match['id']);
        }
        $match['variants'] = $variants;
        Response::success($match);
    }

    /** GET /products/{id}/variants */
    public function variants(Request $req, array $params): void
    {
        Response::success((new VariantService())->listForProduct((int) $params['id']));
    }

    /** POST /products/{id}/variants — replace the whole Size × Colour matrix. */
    public function saveVariants(Request $req, array $params): void
    {
        $rows = $req->body['variants'] ?? $req->body;
        if (!is_array($rows)) {
            throw new AppException('Variants must be a list', 422);
        }
        $this->svc->assertCompanyProduct((int) $params['id']);
        Response::success(
            (new VariantService())->syncForProduct((int) $params['id'], array_values($rows)),
            'Variants saved'
        );
    }

    /** POST /products/{id}/variant-generate — auto-fill a Size × Colour matrix. */
    public function generateVariants(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $p = $this->svc->assertCompanyProduct($id);
        $mode = ProductService::resolveVariantMode($p['variant_mode']);
        if ($mode === 'none') {
            throw new AppException('Set the variant mode (Size / Colour) before generating', 422);
        }
        $sizes = $req->input('size_ids', []);
        $colors = $req->input('color_ids', []);
        if (!is_array($sizes)) {
            $sizes = array_filter(array_map('trim', explode(',', (string) $sizes)));
        }
        if (!is_array($colors)) {
            $colors = array_filter(array_map('trim', explode(',', (string) $colors)));
        }
        $cid = Context::companyId();
        $out = [];
        $position = 0;
        $used = [];
        $sizeList = $mode === 'color' ? [null] : (count($sizes) ? $sizes : [null]);
        $colorList = $mode === 'size' ? [null] : (count($colors) ? $colors : [null]);
        foreach ($colorList as $colorId) {
            foreach ($sizeList as $sizeId) {
                $sizeRow = $sizeId ? DB::fetch('SELECT code FROM sizes WHERE id = ? AND company_id = ?', [(int) $sizeId, $cid]) : null;
                $colorRow = $colorId ? DB::fetch('SELECT code FROM colors WHERE id = ? AND company_id = ?', [(int) $colorId, $cid]) : null;
                $sku = VariantService::buildSku((string) $p['sku'], $sizeRow['code'] ?? null, $colorRow['code'] ?? null, $cid);
                while (isset($used[$sku])) {
                    $sku .= '-X';
                }
                $used[$sku] = true;
                $out[] = [
                    'size_id' => $sizeId ? (int) $sizeId : null,
                    'color_id' => $colorId ? (int) $colorId : null,
                    'sku' => $sku,
                    'barcode' => VariantService::buildBarcode($sku, $cid),
                    'cost_price' => (float) $p['cost_price'],
                    'sale_price' => (float) $p['sale_price'],
                    'position' => $position++,
                    'is_active' => 1,
                ];
            }
        }
        Response::success(['variants' => $out]);
    }
}
