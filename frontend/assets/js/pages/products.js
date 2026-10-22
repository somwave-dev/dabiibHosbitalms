/**
 * Products — pharmacy catalog (batches, expiry, live stock).
 * Legacy #/medicines routes redirect here from app.js.
 */

function prodExpiryCell(v) {
  if (!v) return '<span class="text-muted">—</span>';
  const d = String(v).slice(0, 10);
  const days = Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000);
  if (days < 0) return `<span class="status-badge status-expired"><i class="bi bi-x-circle"></i> ${UI.date(d)}</span>`;
  if (days <= 90) return `<span class="status-badge status-low"><i class="bi bi-exclamation-triangle"></i> ${UI.date(d)}</span>`;
  return `<span class="text-muted">${UI.date(d)}</span>`;
}

Pages.products = async function (parts) {
  if (parts[0] === 'new') return Pages.productForm(null, { pharmacy: true });
  if (parts[0] && parts[1] === 'edit') return Pages.productForm(parts[0], { pharmacy: true });
  if (parts[0]) return Pages.productView(parts[0]);

  let cats = { data: { rows: [] } };
  let summaryRes = { data: {} };
  let supplierRes = { data: { rows: [] } };
  try {
    [cats, summaryRes] = await Promise.all([
      AppAPI.get('/categories?lookup=1'),
      AppAPI.get('/inventory/summary'),
    ]);
  } catch { /* optional */ }
  // The supplier filter is a convenience: never let it block the catalogue.
  try {
    supplierRes = await AppAPI.get('/lookups/suppliers');
  } catch { /* optional */ }
  const k = summaryRes.data || {};
  const suppliers = UI.rowsFrom(supplierRes);

  const prodFilters = `
        <div><label class="form-label" for="filterProdStatus">Status</label>
          <select class="form-select form-select-sm lookup-skip" id="filterProdStatus">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select></div>
        <div><label class="form-label" for="filterProdStock">Stock</label>
          <select class="form-select form-select-sm lookup-skip" id="filterProdStock">
            <option value="">All stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select></div>
        <div><label class="form-label" for="filterProdExpiry">Expiry</label>
          <select class="form-select form-select-sm lookup-skip" id="filterProdExpiry">
            <option value="">All expiry</option>
            <option value="near">Expiring (90 days)</option>
            <option value="expired">Expired</option>
          </select></div>
        <div><label class="form-label" for="filterProdCategory">Category</label>
          <select class="form-select form-select-sm lookup-skip" id="filterProdCategory">
            <option value="">All categories</option>
            ${(cats.data.rows || []).map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
          </select></div>
        <div><label class="form-label" for="filterProdSupplier">Supplier</label>
          <select class="form-select form-select-sm lookup-skip" id="filterProdSupplier">
            <option value="">All suppliers</option>
            ${suppliers.map((s) => `<option value="${s.id}">${UI.esc(s.name || '')}</option>`).join('')}
          </select></div>`;

  const pageRoot = document.getElementById('page');
  pageRoot.classList.add('prod-catalog-page');
  pageRoot.innerHTML = `
    ${UI.pageHead({
      title: 'Products',
      subtitle: 'Catalog — batches, expiry and live stock',
      actions: `
        <button class="btn btn-outline-secondary btn-sm" id="btnRefreshProd" type="button">
          <i class="bi bi-arrow-clockwise me-1"></i>Refresh
        </button>
        <button class="btn btn-primary btn-sm" id="btnAddProduct" type="button">
          <i class="bi bi-plus-lg me-1"></i>Add product
        </button>`,
    })}
    ${UI.listFilterPanel({ filters: prodFilters, summary: UI.inventoryKpiRow(k) })}
    ${DT.tableCard({
      id: 'productTable',
      columns: ['#', 'SKU', 'Image', 'Product', 'Type', 'Unit', 'Category', 'Supplier', 'Batch', 'Expiry', 'Stock', 'Cost', 'Sale price', 'Status', 'Actions'],
    })}`;

  const productTable = DT.server('#productTable', {
    url: '/products',
    extra: { product_type: 'stock' },
    buttons: true,
    pageLength: 25,
    searchPlaceholder: 'Search product, SKU, barcode…',
    empty: `<div class="dt-empty"><i class="bi bi-capsule"></i><div class="fw-semibold">No products yet</div><div>Add your first item to track batches and stock.</div></div>`,
    columns: [
      { data: null, orderable: false, searchable: false, className: 'col-no', render: (_v, _t, _r, meta) => (meta.row + 1 + (meta.settings?._iDisplayStart || 0)) },
      { data: 'sku', render: (v) => v ? `<span class="text-muted small">${UI.esc(v)}</span>` : DT.emptyCell('') },
      { data: 'image_path', className: 'prod-thumb-col', orderable: false, searchable: false, render: (_v, _t, row) => productThumbCell(row, 48) },
      {
        data: 'name',
        className: 'med-name-col',
        render: (v, _t, row) => `<a class="table-name-link" href="#/products/${row.id}"><i class="bi bi-capsule"></i><span>${UI.esc(v)}</span></a>`,
      },
      { data: 'product_type', render: (v) => DT.typeBadge(v || 'stock') },
      { data: 'unit_name', render: (v) => DT.pill(v) },
      { data: 'category_name', render: (v) => v ? DT.pill(v, 'med-pill-form') : '—' },
      {
        data: 'supplier_name',
        render: (v, _t, row) => (v
          ? (row.supplier_id
            ? UI.nameLink('#/suppliers/' + row.supplier_id, v, 'bi-truck')
            : `<span class="text-muted">${UI.esc(v)}</span>`)
          : '<span class="text-muted">—</span>'),
      },
      { data: 'batch_number', render: (v) => v ? `<span class="med-batch"><i class="bi bi-layers me-1"></i>${UI.esc(v)}</span>` : '—' },
      { data: 'expiry_date', render: (v) => prodExpiryCell(v) },
      { data: 'stock', className: 'text-end', render: (v, _t, row) => DT.stockQty(v, row.reorder_qty) },
      { data: 'cost_price', className: 'text-end', render: (v, _t, row) => {
        const wac = UI.inventoryUnitCost(row);
        const cat = Number(v || 0);
        if (wac > 0.0001) {
          const tip = Math.abs(wac - cat) > 0.0001 ? ` title="Catalog ${UI.money(cat)}"` : '';
          return `<span${tip}>${UI.money(wac)}</span>`;
        }
        return UI.money(cat);
      } },
      { data: 'sale_price', className: 'text-end', render: (v, _t, row) => {
        const n = Number(v || 0);
        if (n <= 0) return `<button type="button" class="btn btn-sm btn-outline-danger" data-dt-act="price" data-id="${row.id}">Set price</button>`;
        const min = UI.inventoryUnitCost(row) || Number(row.min_sell_price || 0);
        const warn = n + 0.0001 < min ? ' text-warning' : '';
        return `<button type="button" class="btn btn-link btn-sm p-0 table-name-text${warn}" data-dt-act="price" data-id="${row.id}">${UI.money(n)}</button>`;
      } },
      { data: null, orderable: false, searchable: false, render: (_v, _t, row) => DT.stockStatus(row) },
      DT.actionCol((row) => DT.rowActions(row, [
        { act: 'view', title: 'View', icon: 'bi-eye', class: 'btn-outline-primary' },
        { act: 'edit', title: 'Edit', icon: 'bi-pencil' },
        { act: 'price', title: 'Sale price', icon: 'bi-tag', class: 'btn-outline-success' },
        { act: 'stock', title: 'Stock', icon: 'bi-box-seam', class: 'btn-outline-success' },
        { act: 'delete', label: 'Archive', icon: 'bi-trash3', more: true, danger: true },
      ])),
    ],
    on: {
      view: (row) => { location.hash = '#/products/' + row.id; },
      edit: (row) => Pages.productForm(row.id, { pharmacy: true }),
      price: (row) => setProductPrice(row),
      stock: (row) => { location.hash = '#/inventory/ledger?product_id=' + row.id; },
      delete: (row) => deleteProduct(row.id, productTable),
      preview: (row) => Pages.productPreview(row.id),
    },
    rowClick: (row) => { location.hash = '#/products/' + row.id; },
  });

  document.getElementById('btnAddProduct').onclick = () => Pages.productForm(null, { pharmacy: true });
  document.getElementById('btnRefreshProd').onclick = () => productTable.ajax.reload(null, false);

  const applyFilters = () => {
    productTable.setExtra({
      status: document.getElementById('filterProdStatus').value,
      stock: document.getElementById('filterProdStock').value,
      expiry: document.getElementById('filterProdExpiry').value,
      category_id: document.getElementById('filterProdCategory').value,
      supplier_id: document.getElementById('filterProdSupplier').value,
    });
  };
  ['filterProdStatus', 'filterProdStock', 'filterProdExpiry', 'filterProdCategory', 'filterProdSupplier'].forEach((id) => {
    document.getElementById(id).addEventListener('change', applyFilters);
  });
};

/** Public URL for a gallery file path such as "products/p1-front-ab12.png". */
function productImageUrl(path) {
  return path ? `${AppAPI.base}/uploads/${path}` : '';
}

/** Small rounded thumbnail used in tables. */
function productThumbCell(row, size = 58) {
  const url = productImageUrl(row.image_path || (row.images || [])[0]?.file_path || '');
  const count = Number((row.images || []).length || row.image_count || 0);
  const inner = url
    ? `<img src="${UI.esc(url)}" alt="${UI.esc(row.name || '')}" loading="lazy">`
    : `<i class="bi ${DT.icon('products')}"></i>`;
  return `<button type="button" class="prod-thumb ${url ? '' : 'is-empty'}" data-dt-act="preview" data-id="${row.id}"
      style="--thumb:${size}px" title="Preview ${UI.esc(row.name || '')}">
      ${inner}
      ${count > 1 ? `<span class="prod-thumb-count">${count}</span>` : ''}
    </button>`;
}

/**
 * Large gallery with previous / next arrows, a counter and a thumbnail strip.
 * Works in the preview modal and on the product detail page alike.
 */
function galleryHtml(product, opts = {}) {
  const images = product.images || [];
  const main = images[0] || null;
  const tall = opts.tall ? 'is-tall' : '';
  if (!images.length) {
    return `<div class="prod-gallery ${tall}">
      <div class="prod-gallery-main is-empty">
        <i class="bi ${DT.icon('products')}"></i>
        <span>No pictures yet</span>
      </div>
    </div>`;
  }
  const many = images.length > 1;
  return `<div class="prod-gallery ${tall}" data-gallery data-count="${images.length}">
    <div class="prod-gallery-main">
      <img src="${UI.esc(productImageUrl(main.file_path))}" alt="${UI.esc(main.alt_text || product.name || '')}">
      ${many ? `
        <button type="button" class="prod-gallery-nav is-prev" data-gallery-nav="-1" title="Previous picture (←)">
          <i class="bi bi-chevron-left"></i>
        </button>
        <button type="button" class="prod-gallery-nav is-next" data-gallery-nav="1" title="Next picture (→)">
          <i class="bi bi-chevron-right"></i>
        </button>
        <span class="prod-gallery-counter" data-gallery-counter>1 / ${images.length}</span>
      ` : ''}
    </div>
    ${many ? `<div class="prod-gallery-strip">
      ${images.map((img, i) => `<button type="button" class="prod-gallery-thumb ${i === 0 ? 'active' : ''}"
          data-index="${i}"
          data-src="${UI.esc(productImageUrl(img.file_path))}"
          data-alt="${UI.esc(img.alt_text || product.name || '')}"
          title="${UI.esc(img.alt_text || '')}">
          <img src="${UI.esc(productImageUrl(img.file_path))}" alt="" loading="lazy">
        </button>`).join('')}
    </div>` : ''}
  </div>`;
}

/**
 * Wire arrows, thumbnails, keyboard and swipe. Returns a `go(index)` function
 * so callers (e.g. the manage list) can jump to a picture too.
 */
function bindGallery(scope) {
  const root = scope || document;
  const gallery = root.querySelector('[data-gallery]');
  if (!gallery) return null;

  const img = gallery.querySelector('.prod-gallery-main img');
  const thumbs = [...gallery.querySelectorAll('.prod-gallery-thumb')];
  const counter = gallery.querySelector('[data-gallery-counter]');
  const total = thumbs.length;
  if (!img || !total) return null;

  let index = Math.max(0, thumbs.findIndex((t) => t.classList.contains('active')));

  const go = (next) => {
    index = ((next % total) + total) % total;   // wrap around both ways
    const thumb = thumbs[index];
    img.src = thumb.dataset.src;
    img.alt = thumb.dataset.alt || '';
    thumbs.forEach((t, i) => t.classList.toggle('active', i === index));
    if (counter) counter.textContent = `${index + 1} / ${total}`;
    thumb.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  thumbs.forEach((t, i) => t.addEventListener('click', () => go(i)));
  gallery.querySelector('[data-gallery-nav="-1"]')?.addEventListener('click', (e) => { e.preventDefault(); go(index - 1); });
  gallery.querySelector('[data-gallery-nav="1"]')?.addEventListener('click', (e) => { e.preventDefault(); go(index + 1); });

  // Keyboard ← → while this gallery is on screen.
  if (!gallery.dataset.keysBound) {
    gallery.dataset.keysBound = '1';
    document.addEventListener('keydown', (e) => {
      if (!gallery.isConnected || gallery.offsetParent === null) return;
      if (/input|textarea|select/i.test(e.target?.tagName || '')) return;
      if (e.key === 'ArrowLeft') { go(index - 1); e.preventDefault(); } else if (e.key === 'ArrowRight') { go(index + 1); e.preventDefault(); }
    });
  }

  // Swipe on touch devices.
  const main = gallery.querySelector('.prod-gallery-main');
  if (main) {
    let startX = null;
    main.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    main.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) < 40) return;
      go(dx < 0 ? index + 1 : index - 1);
    }, { passive: true });
  }

  return go;
}

/**
 * Product preview — a quick look at the garment with all of its pictures,
 * prices and the Size × Colour stock matrix, without leaving the list.
 */
Pages.productPreview = async function (productId) {
  let p;
  try {
    p = (await AppAPI.get('/products/' + productId)).data;
  } catch (error) {
    UI.error(error);
    return;
  }

  const variants = p.variants || [];
  const images = p.images || [];
  const st = p.stats || {};
  const badge = (text, icon) => (text
    ? `<span class="prod-preview-badge"><i class="bi ${icon}"></i>${UI.esc(text)}</span>`
    : '');
  const price = (label, value, tone = '') => `<div class="prod-preview-price ${tone}">
    <span>${label}</span><strong>${UI.money(value)}</strong></div>`;

  const variantRows = variants.length
    ? `<div class="table-responsive prod-detail-scroll-sm">
        <table class="table table-sm align-middle mb-0 variant-grid">
          <thead><tr><th>Size</th><th>Colour</th><th>SKU</th><th class="text-end">Stock</th><th class="text-end">Price</th></tr></thead>
          <tbody>${variants.map((v) => `<tr>
            <td>${DT.sizeBadge(v.size_name)}</td>
            <td>${DT.colorBadge(v.color_name, v.hex_code)}</td>
            <td class="small">${UI.esc(v.sku || '')}</td>
            <td class="text-end">${DT.stockQty(v.stock, p.reorder_qty)}</td>
            <td class="text-end">${UI.money(v.sale_price)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`
    : UI.empty('Simple item', 'This product has no Size / Colour variants.');

  const el = await UI.modalForm(
    'Preview — ' + (p.name || ''),
    `<div class="prod-preview">
      <div class="row g-3">
        <div class="col-lg-5">
          ${galleryHtml(p, { tall: true })}
          ${images.length > 1 ? `<div class="small text-muted mt-2">${images.length} pictures — click a thumbnail to change the main image.</div>` : ''}
        </div>
        <div class="col-lg-7">
          <div class="d-flex flex-wrap gap-2 mb-2">
            ${badge(p.category_name, 'bi-tags')}
            ${badge(p.brand_name, 'bi-award')}
            ${badge(p.gender, 'bi-person')}
            ${badge(p.variant_mode === 'none' ? 'Simple' : String(p.variant_mode).replace('_', ' + '), DT.icon('variant'))}
            ${UI.badge(p.status || 'active')}
          </div>
          <div class="prod-preview-kv">
            <div><span>SKU</span><strong>${UI.esc(p.sku || '—')}</strong></div>
            <div><span>Barcode</span><strong>${UI.esc(p.barcode || '—')}</strong></div>
            <div><span>Season</span><strong>${UI.esc(p.season || '—')}</strong></div>
            <div><span>Material</span><strong>${UI.esc(p.material || '—')}</strong></div>
          </div>
          <div class="prod-preview-prices">
            ${price('Cost', p.cost_price)}
            ${price('Sale price', p.sale_price, 'is-primary')}
            ${price('Wholesale', p.wholesale_price)}
            ${price('Stock value', st.stock_value)}
          </div>
          <div class="prod-preview-kv mt-3">
            <div><span>On hand</span><strong>${DT.stockQty(p.stock, p.reorder_qty)}</strong></div>
            <div><span>Variants</span><strong>${variants.length}</strong></div>
            <div><span>Reorder at</span><strong>${UI.qty(p.reorder_qty)}</strong></div>
            <div><span>Times sold</span><strong>${UI.esc(String(st.times_sold || 0))}</strong></div>
          </div>
          <h6 class="mt-4 mb-2"><i class="bi ${DT.icon('variant')} me-2"></i>Size / colour stock</h6>
          ${variantRows}
        </div>
      </div>
    </div>`,
    async () => { /* preview only — actions live in the footer */ },
    { size: 'modal-xl', submitText: 'Close' }
  );

  bindGallery(el);

  // Footer actions so the manager can jump straight into the real screens.
  const footer = el.querySelector('.modal-footer');
  footer?.insertAdjacentHTML('afterbegin', `
    <button type="button" class="btn btn-outline-primary btn-sm me-auto" id="previewOpenBtn"><i class="bi bi-box-arrow-up-right me-1"></i>Open product</button>
    <button type="button" class="btn btn-outline-secondary btn-sm" id="previewVariantBtn"><i class="bi ${DT.icon('variant')} me-1"></i>Size &amp; colour</button>
    <button type="button" class="btn btn-outline-secondary btn-sm" id="previewStockBtn"><i class="bi ${DT.icon('inventory')} me-1"></i>Stock</button>
  `);

  const goto = (hash) => {
    bootstrap.Modal.getInstance(el)?.hide();
    setTimeout(() => { location.hash = hash; }, 240);
  };
  el.querySelector('#previewOpenBtn')?.addEventListener('click', () => goto('#/products/' + p.id));
  el.querySelector('#previewVariantBtn')?.addEventListener('click', () => goto('#/variants/product/' + p.id));
  el.querySelector('#previewStockBtn')?.addEventListener('click', () => {
    bootstrap.Modal.getInstance(el)?.hide();
    setTimeout(() => viewProductStock(p.id), 240);
  });
};

/** "Size + Colour · 4 variants" so a garment never hides its matrix. */
function variantSummaryCell(mode, row) {
  const count = Number(row.variant_count || 0);
  const label = {
    size_color: 'Size + Colour',
    size: 'Size only',
    color: 'Colour only',
  }[String(mode || 'none')] || 'Simple';
  if (!count) {
    return `<span class="variant-chip variant-chip-none"><i class="bi ${DT.icon('variant')}"></i>${UI.esc(label)}</span>`;
  }
  return `<button type="button" class="variant-chip variant-chip-on" data-dt-act="variants" data-id="${row.id}">
      <i class="bi ${DT.icon('variant')}"></i>${UI.esc(label)}
      <span class="variant-chip-count">${count}</span>
    </button>`;
}

/** Variant stock board: Product × Size × Colour, with filters. */
Pages.variants = async function (parts) {
  if (parts[0] === 'product' && parts[1]) return Pages.variantEditor(parts[1]);

  let sizes = { data: { rows: [] } };
  let colors = { data: { rows: [] } };
  let cats = { data: { rows: [] } };
  try {
    [sizes, colors, cats] = await Promise.all([
      AppAPI.get('/sizes?lookup=1'),
      AppAPI.get('/colors?lookup=1'),
      AppAPI.get('/categories?lookup=1'),
    ]);
  } catch { /* optional */ }

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Variant stock',
      subtitle: 'Every sellable unit — product × size × colour',
      back: '#/products',
    })}
    ${DT.tableCard({
      id: 'variantTable',
      filters: `
        <select class="form-select form-select-sm lookup-skip" id="filterVarSize">
          <option value="">All sizes</option>
          ${(sizes.data.rows || []).map((s) => `<option value="${s.id}">${UI.esc(s.name)}</option>`).join('')}
        </select>
        <select class="form-select form-select-sm lookup-skip" id="filterVarColor">
          <option value="">All colours</option>
          ${(colors.data.rows || []).map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
        </select>
        <select class="form-select form-select-sm lookup-skip" id="filterVarCategory">
          <option value="">All categories</option>
          ${(cats.data.rows || []).map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
        </select>
        <select class="form-select form-select-sm" id="filterVarStock">
          <option value="">All stock</option>
          <option value="in">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>`,
      columns: ['Product', 'SKU', 'Size', 'Colour', 'Barcode', 'Stock', 'Cost', 'Price', 'Value'],
    })}`;

  const variantTable = DT.server('#variantTable', {
    url: '/variants',
    extra: { per_page: 50 },
    buttons: true,
    pageLength: 50,
    searchPlaceholder: 'Search product, variant SKU or barcode…',
    empty: `<div class="dt-empty"><i class="bi ${DT.icon('variant')}"></i><div class="fw-semibold">No variants yet</div><div>Open a garment and set its Size / Colour matrix.</div></div>`,
    columns: [
      { data: 'product_name', render: (v, _t, row) => UI.nameLink('#/products/' + row.product_id, v, DT.icon('products')) },
      { data: 'sku', render: (v) => UI.esc(v) },
      { data: 'size_name', render: (v) => DT.sizeBadge(v) },
      { data: 'color_name', render: (v, _t, row) => DT.colorBadge(v, row.hex_code) },
      { data: 'barcode', render: (v) => v ? `<span class="med-batch"><i class="bi bi-upc me-1"></i>${UI.esc(v)}</span>` : DT.emptyCell('') },
      { data: 'stock', className: 'text-end', render: (v, _t, row) => DT.stockQty(v, row.reorder_qty) },
      { data: 'cost_price', className: 'text-end', render: (v) => UI.money(v) },
      { data: 'sale_price', className: 'text-end', render: (v) => UI.money(v) },
      { data: 'stock_value', className: 'text-end', render: (v) => UI.money(v) },
    ],
    columnDefs: [{ targets: [8], orderable: false }],
    blockRowOpen: true,
  });

  const applyFilters = () => {
    variantTable.setExtra({
      size_id: document.getElementById('filterVarSize').value,
      color_id: document.getElementById('filterVarColor').value,
      category_id: document.getElementById('filterVarCategory').value,
      stock: document.getElementById('filterVarStock').value,
    });
  };
  ['filterVarSize', 'filterVarColor', 'filterVarCategory', 'filterVarStock'].forEach((id) => {
    document.getElementById(id).onchange = applyFilters;
  });
};

/**
 * Size × Colour editor for one garment.
 * Rows keep their variant ids so saving updates the same rows instead of
 * duplicating them; stock history is protected server-side.
 */
Pages.variantEditor = async function (productId) {
  let product;
  let sizes = [];
  let colors = [];
  try {
    const [p, s, c] = await Promise.all([
      AppAPI.get('/products/' + productId),
      AppAPI.get('/sizes?lookup=1'),
      AppAPI.get('/colors?lookup=1'),
    ]);
    product = p.data;
    sizes = s.data.rows || [];
    colors = c.data.rows || [];
  } catch (error) {
    UI.error(error);
    return;
  }

  const mode = product.variant_mode || 'none';
  if (mode === 'none') {
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({ title: 'Size & colour', subtitle: UI.esc(product.name), back: '#/products/' + productId })}
      <div class="card-soft p-4">
        ${UI.empty('Simple item', 'Set "Item type" to Size and/or Colour in the product form first, then save and come back.')}
        <a class="btn btn-primary btn-sm mt-3" href="#/products/${productId}/edit"><i class="bi bi-pencil me-1"></i>Edit product</a>
      </div>`;
    return;
  }

  const existing = product.variants || [];
  const modeLabel = { size: 'Size only', color: 'Colour only', size_color: 'Size + Colour' }[mode] || mode;
  const rowHtml = (v) => buildVariantRow(v, product);

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Size & colour — ' + UI.esc(product.name),
      subtitle: UI.esc((product.sku || '') + ' · ' + modeLabel),
      back: '#/products/' + productId,
      actions: '<button class="btn btn-primary btn-sm" id="btnSaveVariants" type="button"><i class="bi bi-check2 me-1"></i>Save matrix</button>',
    })}
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card-soft vgen-card p-4">
          <div class="vgen-title">
            <span class="vgen-icon"><i class="bi bi-magic"></i></span>
            <div>
              <h6 class="mb-0">Generate the grid</h6>
              <p class="text-muted small mb-0">Pick the axes, generate every combination, then adjust SKUs, barcodes and prices.</p>
            </div>
          </div>

          <div class="vgen-axis ${mode === 'color' ? 'd-none' : ''}" id="genSizeAxis">
            <div class="vgen-axis-head">
              <label class="form-label mb-0" for="genSizes">Sizes</label>
              <span class="vgen-badge" id="genSizeCount">none</span>
            </div>
            <div class="vgen-tools">
              <label class="vgen-search">
                <i class="bi bi-search"></i>
                <input type="search" id="genSizeSearch" class="form-control form-control-sm lookup-skip" placeholder="Find a size…" autocomplete="off">
              </label>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-axis-all="sizes">All</button>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-axis-none="sizes">Clear</button>
            </div>
            <div class="vgen-chips" id="genSizeChips"></div>
            <select class="d-none" id="genSizes" multiple></select>
            <button type="button" class="btn btn-link btn-sm px-0" data-quick-add="size" data-target="#genSizes">
              <i class="bi bi-plus-lg me-1"></i>New size
            </button>
          </div>

          <div class="vgen-axis ${mode === 'size' ? 'd-none' : ''}" id="genColorAxis">
            <div class="vgen-axis-head">
              <label class="form-label mb-0" for="genColors">Colours</label>
              <span class="vgen-badge" id="genColorCount">none</span>
            </div>
            <div class="vgen-tools">
              <label class="vgen-search">
                <i class="bi bi-search"></i>
                <input type="search" id="genColorSearch" class="form-control form-control-sm lookup-skip" placeholder="Find a colour…" autocomplete="off">
              </label>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-axis-all="colors">All</button>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-axis-none="colors">Clear</button>
            </div>
            <div class="vgen-chips" id="genColorChips"></div>
            <select class="d-none" id="genColors" multiple></select>
            <button type="button" class="btn btn-link btn-sm px-0" data-quick-add="color" data-target="#genColors">
              <i class="bi bi-plus-lg me-1"></i>New colour
            </button>
          </div>

          <div class="vgen-preview" id="genPreview"></div>

          <button type="button" class="btn btn-primary w-100 mt-2" id="btnGenerate">
            <i class="bi bi-magic me-1"></i>Generate combinations
          </button>
        </div>
      </div>
      <div class="col-lg-8">
        <div class="card-soft">
          <div class="vgen-matrix-head">
            <h6 class="mb-0"><i class="bi bi-grid-3x3-gap me-2"></i>Matrix</h6>
            <span class="vgen-badge" id="varCount">${existing.length} row${existing.length === 1 ? '' : 's'}</span>
          </div>
          <div class="table-responsive prod-detail-scroll">
            <table class="table table-sm align-middle mb-0 variant-grid ${mode === 'color' ? 'is-coloronly' : (mode === 'size' ? 'is-sizeonly' : '')}">
              <thead><tr>
                <th style="min-width:80px">Size</th>
                <th style="min-width:110px">Colour</th>
                <th style="min-width:150px">SKU</th>
                <th style="min-width:140px">Barcode</th>
                <th style="min-width:95px">Cost</th>
                <th style="min-width:95px">Price</th>
                <th class="text-end">Stock</th>
                <th class="text-center">On</th>
                <th class="d-none"></th>
              </tr></thead>
              <tbody id="variantRows">${existing.map(rowHtml).join('') || emptyVariantRow()}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`;

  UI.bindPage();
  bindVariantAxis(sizes, colors);
  bindVariantEditor(productId, existing, sizes, colors, product);
};

/**
 * The "Generate the grid" panel.
 *
 * Sizes and colours are picked from clickable chips (colours carry their real
 * swatch) with a filter box and All / Clear helpers. The hidden multi-selects
 * stay in the DOM as the single source of truth, so the generate + save
 * handlers keep reading them exactly as before.
 */
const VGEN = {
  sizes: {
    key: 'sizes', noun: 'size',
    select: 'genSizes', wrap: 'genSizeAxis', chips: 'genSizeChips',
    count: 'genSizeCount', search: 'genSizeSearch', data: [],
  },
  colors: {
    key: 'colors', noun: 'colour',
    select: 'genColors', wrap: 'genColorAxis', chips: 'genColorChips',
    count: 'genColorCount', search: 'genColorSearch', data: [],
  },
};

function vgenSelected(axis) {
  const sel = document.getElementById(VGEN[axis].select);
  return [...(sel?.selectedOptions || [])].map((o) => String(o.value));
}

function vgenAxisHidden(axis) {
  return document.getElementById(VGEN[axis].wrap)?.classList.contains('d-none') === true;
}

function vgenChipHtml(axis, item, on) {
  const pressed = on ? 'true' : 'false';
  const tick = on ? '<i class="bi bi-check2 vgen-tick"></i>' : '';
  if (axis === 'colors') {
    return `<button type="button" class="vgen-chip is-color ${on ? 'is-on' : ''}"
        data-axis="colors" data-value="${item.id}" aria-pressed="${pressed}">
        <span class="vgen-swatch" style="--swatch:${UI.esc(item.hex_code || '#cbd5e1')}"></span>
        <span class="vgen-name">${UI.esc(item.name)}</span>
        ${tick}
      </button>`;
  }
  return `<button type="button" class="vgen-chip ${on ? 'is-on' : ''}"
      data-axis="sizes" data-value="${item.id}" aria-pressed="${pressed}">
      <span class="vgen-name">${UI.esc(item.name)}</span>
      ${tick}
    </button>`;
}

/** Draw the chips for one axis from the current data + selection. */
function paintVariantChips(axis) {
  const cfg = VGEN[axis];
  const sel = document.getElementById(cfg.select);
  const box = document.getElementById(cfg.chips);
  if (!sel || !box) return;

  const chosen = new Set(vgenSelected(axis));
  const q = String(document.getElementById(cfg.search)?.value || '').trim().toLowerCase();
  const rows = cfg.data.filter((o) => !q
    || String(o.name || '').toLowerCase().includes(q)
    || String(o.code || '').toLowerCase().includes(q));

  box.innerHTML = rows.length
    ? rows.map((o) => vgenChipHtml(axis, o, chosen.has(String(o.id)))).join('')
    : `<span class="vgen-empty">Nothing matches</span>`;

  const count = document.getElementById(cfg.count);
  if (count) {
    count.textContent = chosen.size ? `${chosen.size} chosen` : 'none yet';
    count.classList.toggle('is-on', chosen.size > 0);
  }
  paintVariantPreview();
}

/** How many combinations the current selection will make. */
function paintVariantPreview() {
  const el = document.getElementById('genPreview');
  if (!el) return;
  const noSizes = vgenAxisHidden('sizes');
  const noColors = vgenAxisHidden('colors');
  const nS = noSizes ? 1 : vgenSelected('sizes').length;
  const nC = noColors ? 1 : vgenSelected('colors').length;

  if ((!noSizes && nS === 0) || (!noColors && nC === 0)) {
    el.className = 'vgen-preview is-empty';
    el.innerHTML = `<i class="bi bi-info-circle me-1"></i>Pick at least one ${!noSizes && nS === 0 ? 'size' : 'colour'} to build the grid.`;
    return;
  }

  const total = nS * nC;
  const have = document.querySelectorAll('#variantRows tr[data-variant-row]').length;
  const fresh = Math.max(0, total - have);
  const parts = [];
  if (!noSizes) parts.push(`${nS} size${nS === 1 ? '' : 's'}`);
  if (!noColors) parts.push(`${nC} colour${nC === 1 ? '' : 's'}`);

  el.className = 'vgen-preview';
  el.innerHTML = `
    <div class="vgen-preview-math"><strong>${total}</strong> combination${total === 1 ? '' : 's'}
      <span class="text-muted">(${parts.join(' × ')})</span></div>
    <div class="vgen-preview-sub">${have
      ? `${have} already in the matrix · <strong>${fresh}</strong> new`
      : 'Nothing in the matrix yet'}</div>`;
}

/** Chips, filters, All / Clear, quick-add and the live count. */
function bindVariantAxis(sizes, colors) {
  VGEN.sizes.data = sizes || [];
  VGEN.colors.data = colors || [];

  // Fill the hidden selects from the loaded lookups (the source of truth).
  ['sizes', 'colors'].forEach((axis) => {
    const cfg = VGEN[axis];
    const sel = document.getElementById(cfg.select);
    if (!sel) return;
    const keep = new Set([...(sel.selectedOptions || [])].map((o) => String(o.value)));
    sel.innerHTML = cfg.data.map((o) => `<option value="${o.id}">${UI.esc(o.name)}</option>`).join('');
    [...sel.options].forEach((o) => { o.selected = keep.has(String(o.value)); });
    paintVariantChips(axis);
  });

  document.getElementById('page').onclick = async (e) => {
    // Guard: this handler lives on #page, so make sure we are still on the
    // size & colour editor before touching anything.
    if (!document.getElementById('genPreview')) return;

    const chip = e.target.closest('.vgen-chip[data-axis]');
    if (chip) {
      const axis = chip.dataset.axis;
      const sel = document.getElementById(VGEN[axis]?.select);
      const opt = [...(sel?.options || [])].find((o) => String(o.value) === String(chip.dataset.value));
      if (opt) opt.selected = !opt.selected;
      paintVariantChips(axis);
      return;
    }

    const pick = (flag, on) => {
      const axis = e.target.closest('[' + flag + ']')?.getAttribute(flag);
      if (!axis) return false;
      [...(document.getElementById(VGEN[axis]?.select)?.options || [])].forEach((o) => { o.selected = on; });
      paintVariantChips(axis);
      return true;
    };
    if (pick('data-axis-all', true) || pick('data-axis-none', false)) return;

    const quick = e.target.closest('[data-quick-add]');
    if (!quick) return;
    const axis = quick.dataset.quickAdd === 'size' ? 'sizes' : 'colors';
    const row = await UI.quickAdd(quick.dataset.quickAdd, document.querySelector(quick.dataset.target));
    if (!row) return;
    // Re-read the lookup so the new entry gets its code / swatch and stays picked.
    try {
      const fresh = await AppAPI.get('/' + (axis === 'sizes' ? 'sizes' : 'colors') + '?lookup=1');
      VGEN[axis].data = fresh.data.rows || VGEN[axis].data;
    } catch { /* keep what we have */ }
    paintVariantChips(axis);
  };

  ['sizes', 'colors'].forEach((axis) => {
    document.getElementById(VGEN[axis].search)?.addEventListener('input', () => paintVariantChips(axis));
  });

  // Editing a SKU keeps its auto-generated barcode in step.
  document.getElementById('variantRows')?.addEventListener('input', (e) => {
    const sku = e.target.closest('.var-sku');
    if (!sku) return;
    const bar = sku.closest('tr')?.querySelector('.var-barcode');
    if (bar && bar.classList.contains('is-auto')) bar.value = autoBarcode(sku.value);
  });
}

/**
 * Barcode derived from a variant SKU (CAP-001-BLK → CAP001BLK).
 * Mirrors VariantService::buildBarcode() so a row saved from here is scannable.
 */
function autoBarcode(sku) {
  const base = String(sku || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return base || '';
}

/** One matrix row (used both on first paint and after generating). */
function buildVariantRow(v, product) {
  const barcode = String(v.barcode || '').trim();
  const auto = barcode ? '' : autoBarcode(v.sku);
  return `
    <tr data-variant-row>
      <td>${v.size_id ? DT.sizeBadge(v.size_name) : '<span class="text-muted">—</span>'}</td>
      <td>${v.color_id ? DT.colorBadge(v.color_name, v.hex_code) : '<span class="text-muted">—</span>'}</td>
      <td><input class="form-control form-control-sm var-sku variant-code" value="${UI.esc(v.sku || '')}" placeholder="TS-BLK-M" spellcheck="false"></td>
      <td>
        <input class="form-control form-control-sm var-barcode variant-code ${auto ? 'is-auto' : ''}"
          value="${UI.esc(barcode || auto)}" placeholder="Scan or type" spellcheck="false"
          ${auto ? 'title="Generated from the SKU — save the matrix to keep it"' : ''}>
      </td>
      <td><input type="number" step="0.01" min="0" class="form-control form-control-sm var-cost" value="${UI.esc(UI.moneyInput(v.cost_price ?? product.cost_price))}"></td>
      <td><input type="number" step="0.01" min="0" class="form-control form-control-sm var-sale" value="${UI.esc(UI.moneyInput(v.sale_price ?? product.sale_price))}"></td>
      <td class="text-end">${DT.stockQty(v.stock || 0, product.reorder_qty || 0)}</td>
      <td class="text-center"><input type="checkbox" class="form-check-input var-active" ${Number(v.is_active ?? 1) === 1 ? 'checked' : ''}></td>
      <td class="d-none">
        <input type="hidden" class="var-size" value="${v.size_id || ''}">
        <input type="hidden" class="var-color" value="${v.color_id || ''}">
        <input type="hidden" class="var-id" value="${v.id || ''}">
      </td>
    </tr>`;
}

function emptyVariantRow() {
  return '<tr><td colspan="9" class="text-muted text-center py-4">No variants yet — generate the grid on the left.</td></tr>';
}

/** Wires the matrix editor buttons (generate / save). */
function bindVariantEditor(productId, existing, sizes, colors, product) {
  const repaint = () => {
    const rows = document.getElementById('variantRows');
    if (!rows) return;
    rows.innerHTML = existing.map((v) => buildVariantRow(v, product)).join('') || emptyVariantRow();
    const el = document.getElementById('varCount');
    if (el) el.textContent = `${existing.length} row${existing.length === 1 ? '' : 's'}`;
    paintVariantPreview();
  };

  document.getElementById('btnGenerate').onclick = async (e) => {
    const sizeSel = document.getElementById('genSizes');
    const colorSel = document.getElementById('genColors');
    const sizeIds = [...(sizeSel?.selectedOptions || [])].map((o) => o.value);
    const colorIds = [...(colorSel?.selectedOptions || [])].map((o) => o.value);
    const sizeHidden = vgenAxisHidden('sizes');
    const colorHidden = vgenAxisHidden('colors');
    if (!sizeHidden && !sizeIds.length) return UI.toast('Select at least one size', 'error');
    if (!colorHidden && !colorIds.length) return UI.toast('Select at least one colour', 'error');
    try {
      const res = await UI.withBusy(e.currentTarget, () => AppAPI.post('/products/' + productId + '/variant-generate', {
        size_ids: sizeIds,
        color_ids: colorIds,
      }));
      const sizeName = new Map(sizes.map((s) => [String(s.id), s.name]));
      const colorName = new Map(colors.map((c) => [String(c.id), c.name]));
      const colorHex = new Map(colors.map((c) => [String(c.id), c.hex_code]));
      const taken = new Set(existing.map((v) => `${v.size_id || ''}:${v.color_id || ''}`));
      let added = 0;
      (res.data.variants || []).forEach((g) => {
        const key = `${g.size_id || ''}:${g.color_id || ''}`;
        if (taken.has(key)) return;
        taken.add(key);
        added++;
        existing.push({
          id: '',
          size_id: g.size_id,
          color_id: g.color_id,
          size_name: sizeName.get(String(g.size_id)) || '',
          color_name: colorName.get(String(g.color_id)) || '',
          hex_code: colorHex.get(String(g.color_id)) || '',
          sku: g.sku,
          barcode: g.barcode || '',
          cost_price: g.cost_price,
          sale_price: g.sale_price,
          stock: 0,
          is_active: 1,
        });
      });
      repaint();
      UI.toast(added ? `${added} combination${added === 1 ? '' : 's'} added` : 'All combinations already exist');
    } catch (error) {
      UI.error(error);
    }
  };

  document.getElementById('btnSaveVariants').onclick = async (e) => {
    const payload = [...document.querySelectorAll('#variantRows tr[data-variant-row]')].map((tr) => ({
      id: tr.querySelector('.var-id').value || undefined,
      size_id: tr.querySelector('.var-size').value || null,
      color_id: tr.querySelector('.var-color').value || null,
      sku: tr.querySelector('.var-sku').value.trim(),
      barcode: tr.querySelector('.var-barcode').value.trim(),
      cost_price: tr.querySelector('.var-cost').value,
      sale_price: tr.querySelector('.var-sale').value,
      is_active: tr.querySelector('.var-active').checked ? 1 : 0,
    }));
    if (!payload.length) return UI.toast('Nothing to save — generate the grid first', 'error');
    if (payload.some((r) => !r.sku)) return UI.toast('Every variant needs a SKU', 'error');
    try {
      await UI.withBusy(e.currentTarget, () => AppAPI.post('/products/' + productId + '/variants', { variants: payload }));
      UI.toast('Size & colour matrix saved');
      location.hash = '#/products/' + productId;
    } catch (error) {
      UI.error(error);
    }
  };
}

/** Pricing modal launched from the product list. */
async function setProductPrice(row) {
  let full;
  try {
    full = (await AppAPI.get('/products/' + row.id)).data;
  } catch (error) {
    UI.error(error);
    return;
  }
  const catalog = Number(full.cost_price || 0);
  const wac = Number(full.wac ?? 0) || UI.inventoryUnitCost(full);
  const costDefault = wac > 0.0000001 ? wac : catalog;
  const floor = wac > 0.0000001 ? wac : (Number(full.min_sell_price || 0) || catalog);
  const field = (name, label, value) => `
    <div class="col-12"><label class="form-label">${label}</label>
      <input name="${name}" class="form-control" type="number" step="0.00001" min="0" value="${UI.esc(UI.moneyInput(value))}"></div>`;
  const catalogNote = catalog > 0.0001 && wac > 0.0001 && Math.abs(catalog - wac) > 0.0001
    ? `<div class="col-12"><div class="form-text">Catalog on file: <strong>${UI.money(catalog)}</strong> · live WAC: <strong>${UI.money(wac)}</strong>. After GRN or stock moves, catalog updates automatically; Save here only if you override manually.</div></div>`
    : `<div class="col-12"><div class="form-text">Avg stock cost (WAC) updates catalog automatically when inventory changes.</div></div>`;
  await UI.modalForm(
    'Pricing — ' + (full.name || ''),
    `<div class="row g-2">
      ${field('cost_price', 'Cost (avg stock / WAC)', costDefault)}
      ${field('sale_price', 'Sale price', full.sale_price)}
      ${catalogNote}
      <div class="col-12"><div class="form-text">Sale price floor: <strong>${UI.money(floor)}</strong>. A lower sale price is saved but flagged in the list.</div></div>
    </div>`,
    async (data) => {
      const saveCost = wac > 0.0000001 ? wac : UI.parseNum(data.cost_price, costDefault);
      await AppAPI.put('/products/' + row.id, {
        sku: full.sku,
        name: full.name,
        product_type: full.product_type,
        variant_mode: full.variant_mode,
        gender: full.gender,
        season: full.season,
        material: full.material,
        category_id: full.category_id || '',
        brand_id: full.brand_id || '',
        unit_id: full.unit_id,
        tax_id: full.tax_id || '',
        cost_price: saveCost,
        sale_price: data.sale_price,
        wholesale_price: full.wholesale_price || 0,
        min_qty: full.min_qty,
        max_qty: full.max_qty,
        reorder_qty: full.reorder_qty,
        status: full.status,
      });
      UI.toast('Pricing updated');
      ERP.route();
    },
    { size: 'modal-md', submitText: 'Save prices' }
  );
}

/** Stock panel: variant matrix first, then per-store balances and movements. */
async function viewProductStock(id) {
  try {
    const [product, stock, ledger] = await Promise.all([
      AppAPI.get('/products/' + id),
      AppAPI.get('/inventory/stock?product_id=' + id),
      AppAPI.get('/inventory/ledger?product_id=' + id + '&per_page=10'),
    ]);
    const p = product.data;
    const rows = stock.data.rows || [];
    const tx = ledger.data.rows || [];
    const variants = p.variants || [];
    await DT.viewPanel({
      title: 'Stock — ' + p.name,
      icon: DT.icon('stock'),
      fields: [
        ['SKU', UI.esc(p.sku)],
        ['On hand', DT.stockQty(p.stock, p.reorder_qty)],
        ['Reorder', UI.qty(p.reorder_qty)],
        ['Min / Max', `${UI.qty(p.min_qty)} / ${UI.qty(p.max_qty)}`],
      ],
      footer: `
        ${variants.length ? `<h6 class="mt-4">Size / colour stock</h6>
        <div class="table-responsive"><table class="table table-sm"><thead><tr><th>Size</th><th>Colour</th><th>SKU</th><th class="text-end">Qty</th></tr></thead><tbody>
          ${variants.map((v) => `<tr><td>${DT.sizeBadge(v.size_name)}</td><td>${DT.colorBadge(v.color_name, v.hex_code)}</td><td>${UI.esc(v.sku || '')}</td><td class="text-end">${DT.stockQty(v.stock, p.reorder_qty)}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
        <h6 class="mt-3">By store</h6>
        ${rows.length ? `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Store</th><th>Size</th><th>Colour</th><th class="text-end">Available</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td>${UI.esc(r.location_name)}</td><td>${DT.sizeBadge(r.size_name)}</td><td>${DT.colorBadge(r.color_name, r.hex_code)}</td><td class="text-end">${DT.stockQty(r.available_quantity, p.reorder_qty)}</td></tr>`).join('')}
        </tbody></table></div>` : UI.empty('No stock rows', 'This product has no balances yet.')}
        <h6 class="mt-3">Recent movements</h6>
        ${tx.length ? `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>When</th><th>Type</th><th class="text-end">In</th><th class="text-end">Out</th></tr></thead><tbody>
          ${tx.map((t) => `<tr><td>${UI.dateTime(t.created_at)}</td><td>${UI.esc(t.txn_type)}</td><td class="text-end">${UI.qty(t.qty_in)}</td><td class="text-end">${UI.qty(t.qty_out)}</td></tr>`).join('')}
        </tbody></table></div>` : UI.empty('No ledger rows', 'No inventory movements yet.')}
        <a class="btn btn-sm btn-outline-primary mt-2" href="#/inventory/ledger">Open ledger</a>`,
    });
  } catch (error) {
    UI.error(error);
  }
}

async function printProduct(id) {
  try {
    const p = (await AppAPI.get('/products/' + id)).data;
    const variants = p.variants || [];
    DT.printRecord(p.name, [
      ['SKU', UI.esc(p.sku)],
      ['Barcode', UI.esc(p.barcode || '—')],
      ['Category', UI.esc(p.category_name || '—')],
      ['Brand', UI.esc(p.brand_name || '—')],
      ['Sizes / Colours', `${variants.length} variant${variants.length === 1 ? '' : 's'}`],
      ['Cost', UI.money(p.cost_price)],
      ['Price', UI.money(p.sale_price)],
      ['Stock', UI.qty(p.stock)],
      ['Status', UI.esc(p.status)],
    ]);
  } catch (error) {
    UI.error(error);
  }
}

/** One label per Size × Colour — the barcode the cashier will scan. */
async function printVariantBarcodes(row) {
  try {
    const p = (await AppAPI.get('/products/' + row.id)).data;
    const variants = (p.variants || []).filter((v) => Number(v.is_active ?? 1) === 1);
    if (!variants.length) {
      UI.toast('This product has no variants yet', 'error');
      return;
    }
    DT.printRecord('Barcodes — ' + p.name, variants.map((v) => [
      [v.size_name || '—', UI.esc([v.color_name, v.sku].filter(Boolean).join(' · '))],
      ['Barcode', `<div style="font-size:22px;letter-spacing:.18em;font-family:monospace">${UI.esc(v.barcode || v.sku || '')}</div>`],
    ]));
  } catch (error) {
    UI.error(error);
  }
}

/** Clone a garment including its whole Size × Colour matrix. */
async function duplicateProduct(id) {
  try {
    const p = (await AppAPI.get('/products/' + id)).data;
    const baseSku = String(p.sku || 'ITEM').slice(0, 44) + '-COPY';
    const created = await AppAPI.post('/products', {
      sku: baseSku,
      barcode: '',
      name: (p.name || 'Product') + ' (copy)',
      product_type: p.product_type || 'stock',
      variant_mode: p.variant_mode || 'none',
      gender: p.gender || 'unisex',
      season: p.season || '',
      material: p.material || '',
      category_id: p.category_id || '',
      brand_id: p.brand_id || '',
      unit_id: p.unit_id,
      tax_id: p.tax_id || '',
      cost_price: p.cost_price,
      sale_price: p.sale_price,
      wholesale_price: p.wholesale_price,
      min_qty: p.min_qty,
      max_qty: p.max_qty,
      reorder_qty: p.reorder_qty,
      status: 'active',
    });
    const newId = created.data.id;
    const variants = (p.variants || []).map((v) => ({
      size_id: v.size_id,
      color_id: v.color_id,
      sku: [baseSku, v.color_code, v.size_code].filter(Boolean).join('-'),
      barcode: '',
      cost_price: v.cost_price,
      sale_price: v.sale_price,
      is_active: Number(v.is_active ?? 1) === 1 ? 1 : 0,
    }));
    if (variants.length) {
      await AppAPI.post('/products/' + newId + '/variants', { variants });
    }
    UI.toast('Product duplicated');
    location.hash = '#/products/' + newId;
  } catch (error) {
    UI.error(error);
  }
}

async function deleteProduct(id, table) {
  await DT.confirmDelete({
    title: 'Delete product?',
    text: 'This garment will be archived and hidden from the catalogue. Nothing is lost — filter the list by Archived to bring it back.',
    success: 'Product archived successfully.',
    request: () => AppAPI.del('/products/' + id),
    onDone: () => table?.ajax?.reload(null, false),
  });
}

/** Bring an archived garment back into the catalogue. */
async function restoreProduct(id, table) {
  const ok = await UI.confirmApi({
    title: 'Restore product?',
    text: 'It will show in the catalogue again with its Size × Colour matrix, pictures and stock unchanged.',
    confirmText: 'Restore',
    success: 'Product restored',
    request: () => AppAPI.post('/products/' + id + '/restore', {}),
  });
  if (ok) table?.ajax?.reload(null, false);
}

window.setProductPrice = setProductPrice;
window.viewProductStock = viewProductStock;
window.printProduct = printProduct;
window.printVariantBarcodes = printVariantBarcodes;
window.duplicateProduct = duplicateProduct;
window.deleteProduct = deleteProduct;
window.restoreProduct = restoreProduct;
