/**
 * Medicines — a focused pharmacy catalog read over the existing product/stock
 * modules. It does not duplicate inventory: it reads /products and links down
 * to the real product detail, stock and pricing workflows.
 */

function medExpiry(v) {
  if (!v) return '<span class="text-muted">—</span>';
  const d = String(v).slice(0, 10);
  const days = Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000);
  if (days < 0) return `<span class="status-badge status-expired"><i class="bi bi-x-circle"></i> ${UI.date(d)}</span>`;
  if (days <= 90) return `<span class="status-badge status-low"><i class="bi bi-exclamation-triangle"></i> ${UI.date(d)}</span>`;
  return `<span class="text-muted">${UI.date(d)}</span>`;
}

Pages.medicines = async function (parts) {
  if (typeof Pages.productForm === 'function') {
    if (parts[0] === 'new') return Pages.productForm(null, { pharmacy: true });
    if (parts[0]) return Pages.productView(parts[0]);
  }
  const tail = (parts || []).join('/');
  location.replace('#/products' + (tail ? '/' + tail : ''));
  return;

  let cats = { data: { rows: [] } };
  try { cats = await AppAPI.get('/categories?lookup=1'); } catch { /* optional */ }

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Medicines',
      subtitle: 'Pharmacy catalog — batches, expiry and live stock',
      actions: `
        <button class="btn btn-outline-secondary btn-sm" id="btnRefreshMeds" type="button">
          <i class="bi bi-arrow-clockwise me-1"></i>Refresh
        </button>
        <button class="btn btn-primary btn-sm" id="btnAddMedicine" type="button">
          <i class="bi bi-plus-lg me-1"></i>Add Medicine
        </button>`,
    })}
    <div class="table-shell">
      <div class="table-toolbar">
        <div class="table-filters filter-row-single">
          <select class="form-select form-select-sm lookup-skip" id="filterMedStatus">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select class="form-select form-select-sm lookup-skip" id="filterMedStock">
            <option value="">All stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
          <select class="form-select form-select-sm lookup-skip" id="filterMedCategory" name="category_id">
            <option value="">All categories</option>
            ${(cats.data.rows || []).map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <table id="medicineTable" class="table table-hover w-100"></table>
    </div>`;

  const medicineTable = DT.server('#medicineTable', {
    url: '/products',
    extra: { product_type: 'stock' },
    buttons: true,
    pageLength: 25,
    searchPlaceholder: 'Search medicine, SKU, barcode…',
    columns: [
      { title: '#', data: null, orderable: false, searchable: false, className: 'col-no', render: (_v, _t, _r, meta) => (meta.row + 1 + (meta.settings?._iDisplayStart || 0)) },
      { title: 'Medicine', data: 'name', render: (v, _t, row) => `<a class="table-name-link" href="#/medicines/${row.id}"><i class="bi bi-capsule"></i><span>${UI.esc(v)}</span></a>` },
      { title: 'Unit', data: 'unit_name', render: (v) => DT.pill(v) },
      { title: 'Category', data: 'category_name', render: (v) => v ? DT.pill(v, 'med-pill-form') : '—' },
      { title: 'Batch', data: 'batch_number', render: (v) => v ? `<span class="med-batch"><i class="bi bi-layers me-1"></i>${UI.esc(v)}</span>` : '—' },
      { title: 'Expiry', data: 'expiry_date', render: (v) => medExpiry(v) },
      { title: 'Stock', data: 'stock', className: 'text-end', render: (v, _t, row) => DT.stockQty(v, row.reorder_qty) },
      { title: 'Cost', data: 'cost_price', className: 'text-end', render: (v, _t, row) => {
        const wac = UI.inventoryUnitCost(row);
        return UI.money(wac > 0.0001 ? wac : Number(v || 0));
      } },
      { title: 'Sale price', data: 'sale_price', className: 'text-end', render: (v, _t, row) => {
        const n = Number(v || 0);
        if (n <= 0) return '<button type="button" class="btn btn-sm btn-outline-danger" data-dt-act="price" data-id="' + row.id + '">Set price</button>';
        const min = UI.inventoryUnitCost(row) || Number(row.min_sell_price || 0);
        const warn = n + 0.0001 < min ? ' text-warning' : '';
        return `<button type="button" class="btn btn-link btn-sm p-0 table-name-text${warn}" data-dt-act="price" data-id="${row.id}">${UI.money(n)}</button>`;
      } },
      { title: 'Status', data: null, orderable: false, searchable: false, render: (_v, _t, row) => DT.stockStatus(row) },
      DT.actionCol((row) => DT.rowActions(row, [
        { act: 'view', title: 'View', icon: 'bi-eye', class: 'btn-outline-primary' },
        { act: 'edit', title: 'Edit', icon: 'bi-pencil' },
        { act: 'price', title: 'Sale price', icon: 'bi-tag', class: 'btn-outline-success' },
        { act: 'stock', title: 'Stock', icon: 'bi-box-seam', class: 'btn-outline-success' },
        { act: 'delete', label: 'Archive', icon: 'bi-trash3', more: true, danger: true },
      ])),
    ],
    on: {
      view: (row) => location.hash = '#/medicines/' + row.id,
      edit: (row) => {
        if (typeof Pages.productForm === 'function') Pages.productForm(row.id, { pharmacy: true });
        else location.hash = '#/products/' + row.id;
      },
      price: (row) => medSetPrice(row.id),
      stock: (row) => location.hash = '#/inventory/ledger?product_id=' + row.id,
      delete: (row) => medArchive(row.id, medicineTable),
    },
    rowClick: (row) => location.hash = '#/medicines/' + row.id,
  });

  document.getElementById('btnAddMedicine').onclick = () => {
    if (typeof Pages.productForm === 'function') Pages.productForm(null, { pharmacy: true });
    else location.hash = '#/products/new';
  };
  document.getElementById('btnRefreshMeds').onclick = () => medicineTable.ajax.reload(null, false);

  const applyFilters = () => {
    medicineTable.setExtra({
      status: document.getElementById('filterMedStatus').value,
      stock: document.getElementById('filterMedStock').value,
      category_id: document.getElementById('filterMedCategory').value,
    });
  };
  ['filterMedStatus', 'filterMedStock', 'filterMedCategory'].forEach((id) => {
    document.getElementById(id).addEventListener('change', applyFilters);
  });
};

async function medSetPrice(id) {
  let p;
  try { p = (await AppAPI.get('/products/' + id)).data; } catch (err) { UI.error(err); return; }
  const wac = Number(p.wac ?? 0) || UI.inventoryUnitCost(p);
  const min = wac > 0.0000001 ? wac : Number(p.cost_price || 0);
  await UI.modalForm('Sale price — ' + p.name, `
    <div class="mb-2">
      <label class="form-label">Avg cost (stock / WAC)</label>
      <input class="form-control" value="${UI.money(min)}" readonly>
    </div>
    <div class="mb-2">
      <label class="form-label">Sale price</label>
      <input name="sale_price" type="number" min="${min}" step="0.01" class="form-control" value="${p.sale_price > 0 ? p.sale_price : ''}" required>
      <div class="form-text">Cannot be below ${UI.money(min)}</div>
    </div>`, async (d) => {
    const sale = Number(d.sale_price);
    if (!(sale >= min)) throw new Error('Sale price cannot be below cost (' + UI.money(min) + ')');
    await AppAPI.put('/products/' + p.id, { sale_price: sale });
    UI.toast('Sale price saved');
    ERP.route();
  }, { size: 'erp-modal-sm', submitText: 'Save price' });
}

async function medArchive(id, table) {
  const ok = await UI.confirmApi({
    title: 'Archive medicine?',
    text: 'It will be hidden from the catalog. Restore any time from Products.',
    confirmText: 'Archive',
    danger: true,
    success: 'Archived',
    request: () => AppAPI.del('/products/' + id),
  });
  if (ok) table?.ajax?.reload(null, false);
}