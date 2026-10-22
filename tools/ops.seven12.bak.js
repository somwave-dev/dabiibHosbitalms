function inventoryTabs() {
  if (window.UI?.ensureDateHelpers) UI.ensureDateHelpers();
  return [
    ['stock', 'Overview'], ['ledger', 'Ledger'], ['valuation', 'Valuation'],
    ['low', 'Low stock'], ['variants', 'Size / colour'], ['transfers', 'Transfers'],
    ['adjustments', 'Adjustments'], ['counts', 'Stock counts'],
  ];
}

function invModes() {
  return [
    { id: 'table', label: 'Table', icon: 'bi-table' },
    { id: 'compact', label: 'Compact', icon: 'bi-list' },
    { id: 'cards', label: 'Cards', icon: 'bi-grid' },
  ];
}

function invProductLink(row, label) {
  const id = row.product_id || row.id;
  const text = label || row.name || row.product_name || row.sku || '—';
  return UI.nameLink('#/products/' + id, text, DT.icon('products'));
}

function invStockCard(row) {
  return `<a class="inv-card" href="#/products/${row.product_id}">
    ${DT.nameCell(row.name, row.sku, DT.icon('inventory'))}
    <div class="inv-card-meta">
      <div>${UI.esc(row.location_name || '')}<br><strong>${DT.stockQty(row.available_quantity, row.reorder_qty)}</strong> available</div>
      <div class="text-end">${DT.stockStatus(row)}<div class="mt-1 small text-muted">Cost ${UI.money(row.cost_price)}</div><div class="mt-1">${UI.money(row.avg_cost)}</div></div>
    </div>
  </a>`;
}

async function viewStockRow(row) {
  await DT.viewPanel({
    title: row.name || row.product_name || 'Stock',
    subtitle: row.sku || '',
    icon: DT.icon('inventory'),
    fields: [
      ['SKU', `<span class="table-code">${UI.esc(row.variant_sku || row.sku || '')}</span>`],
      ['Store', UI.esc(row.location_name || '')],
      ['Branch', UI.esc(row.branch_name || '')],
      row.category_name ? ['Category', DT.pill(row.category_name)] : null,
      row.size_name ? ['Size', DT.sizeBadge(row.size_name)] : null,
      row.color_name ? ['Colour', DT.colorBadge(row.color_name, row.hex_code)] : null,
      ['On hand', DT.stockQty(row.quantity ?? row.available_quantity, row.reorder_qty)],
      ['Reserved', UI.qty(row.reserved_quantity)],
      ['Available', DT.stockQty(row.available_quantity, row.reorder_qty)],
      ['Cost', UI.money(row.cost_price)],
      ['Avg cost', UI.money(row.avg_cost)],
      ['Status', DT.stockStatus(row)],
    ].filter(Boolean),
    footer: `<div class="view-panel-actions no-print">
      <a class="btn btn-outline-primary btn-sm" href="#/products/${row.product_id}"><i class="bi ${DT.icon('products')} me-1"></i>Product</a>
      <a class="btn btn-outline-success btn-sm" href="#/inventory/ledger"><i class="bi ${DT.icon('audit')} me-1"></i>Ledger</a>
    </div>`,
  });
}

Pages.inventory = async function (parts) {
  const requested = parts[0] || 'stock';
  const resolved = ERP.resolveTab('inventory', inventoryTabs(), requested, '#/inventory/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Inventory tabs assigned to this account.');
    return;
  }
  if (tab === 'transfers') {
    if (parts[1]) { await Pages.transferView(parts[1]); return; }
    await Pages.transfers(); return;
  }
  if (tab === 'adjustments') {
    if (parts[1]) { await Pages.adjustmentView(parts[1]); return; }
    await Pages.adjustments(); return;
  }
  if (tab === 'counts') {
    if (parts[1]) { await Pages.countView(parts[1]); return; }
    await Pages.counts(); return;
  }
  if (tab === 'variants') {
    await Pages.variants();
    return;
  }

  const titles = { stock: 'Live balances by store', ledger: 'Every stock in and out', valuation: 'What stock is worth', low: 'Below reorder or out of stock' };
  const ledgerProduct = sessionStorage.getItem('erp_ledger_product') || '';
  const [summaryRes, locsRes, catsRes] = await Promise.all([
    (tab === 'stock' || tab === 'low') ? AppAPI.get('/inventory/summary').catch(() => ({ data: {} })) : Promise.resolve({ data: {} }),
    AppAPI.get('/locations?lookup=1').catch(() => ({ data: { rows: [] } })),
    AppAPI.get('/categories?lookup=1').catch(() => ({ data: { rows: [] } })),
  ]);
  const k = summaryRes.data || {};
  const locs = locsRes.data?.rows || locsRes.data || [];
  const cats = catsRes.data?.rows || [];
  const modeKey = 'inventory';
  const showKpis = tab === 'stock' || tab === 'low';

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Inventory',
      subtitle: titles[tab] || '',
      actions: `${UI.modeToggle(modeKey, invModes())}
        <button class="btn btn-outline-secondary btn-sm" type="button" id="invPrint"><i class="bi bi-printer me-1"></i>Print</button>
        <a class="btn btn-outline-secondary btn-sm" href="#/reports/inventory/stock_movement"><i class="bi bi-bar-chart-line me-1"></i>Reports</a>`,
    })}
    ${UI.pills(tabs, tab, '#/inventory/')}
    ${showKpis ? `<div class="row g-2 dash-kpis mb-3">
      <div class="col-6 col-md-4 col-xl">${UI.stat('SKUs', UI.qty(k.skus), 'bi-tags', 'primary', '#/products')}</div>
      <div class="col-6 col-md-4 col-xl">${UI.stat('On hand', UI.qty(k.qty), 'bi-stack', 'success')}</div>
      <div class="col-6 col-md-4 col-xl">${UI.stat('Value', UI.money(k.value), 'bi-currency-dollar', 'primary', '#/inventory/valuation')}</div>
      <div class="col-6 col-md-4 col-xl">${UI.stat('Low stock', UI.qty(k.low_rows), 'bi-exclamation-triangle', 'warning', '#/inventory/low')}</div>
      <div class="col-6 col-md-4 col-xl">${UI.stat('Out of stock', UI.qty(k.out_rows), 'bi-x-circle', 'danger', '#/inventory/low')}</div>
      <div class="col-6 col-md-4 col-xl">${UI.stat('Variants', UI.qty(k.variants), 'bi-grid-3x3-gap', 'info', '#/variants')}</div>
    </div>` : ''}
    ${DT.tableCard({
      id: 'invTable',
      filters: tab === 'ledger' ? `
        <input type="date" class="form-control form-control-sm" id="ledFrom" title="From">
        <input type="date" class="form-control form-control-sm" id="ledTo" title="To">
            <select class="form-select form-select-sm lookup-skip" id="ledType">
              <option value="">All types</option>
              <option value="purchase">Purchase</option>
              <option value="sale">Sale</option>
              <option value="adjust_in">Adjustment In</option>
              <option value="adjust_out">Adjustment Out</option>
              <option value="transfer_in">Transfer In</option>
              <option value="transfer_out">Transfer Out</option>
              <option value="return">Return</option>
            </select>
        <button class="btn btn-sm btn-primary" type="button" id="ledApply">Apply</button>` : (tab === 'stock' || tab === 'low' ? `
        <select class="form-select form-select-sm lookup-skip" id="invFilter">
          <option value="${tab === 'low' ? 'low' : ''}">${tab === 'low' ? 'Low / out of stock' : 'All stock'}</option>
          <option value="in">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
          <option value="reserved">Reserved</option>
        </select>
        <select class="form-select form-select-sm lookup-skip" id="invStore">
          <option value="">All stores</option>
          ${locs.map((l) => `<option value="${l.id}">${UI.esc(l.name)}</option>`).join('')}
        </select>
        <select class="form-select form-select-sm lookup-skip" id="invCat">
          <option value="">All categories</option>
          ${cats.map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
        </select>
        <select class="form-select form-select-sm lookup-skip" id="invVariant">
          <option value="">All items</option>
          <option value="variants">With size / colour</option>
          <option value="simple">Simple items</option>
        </select>` : ''),
    })}
    <div id="invCards" class="inv-grid"></div>`;

  const paintCards = (dt) => {
    const grid = document.getElementById('invCards');
    if (!grid) return;
    const rows = dt.rows({ page: 'current' }).data().toArray();
    grid.innerHTML = rows.length
      ? rows.map(invStockCard).join('')
      : `<div class="dash-empty"><i class="bi bi-inbox"></i>Nothing here yet</div>`;
  };

  const bindCardDraw = (dt) => {
    dt.on('draw', () => paintCards(dt));
    UI.bindModes(modeKey, () => paintCards(dt));
    paintCards(dt);
  };

  if (tab === 'stock' || tab === 'low') {
    if (tab === 'low') document.getElementById('invFilter').value = 'low';
    const dt = DT.server('#invTable', {
      url: '/inventory/stock',
      extra: { filter: tab === 'low' ? 'low' : '' },
      buttons: true,
      printTitle: 'Inventory stock',
      searchPlaceholder: 'Search SKU, product…',
      empty: `<div class="dt-empty"><i class="bi bi-box-seam"></i><div class="fw-semibold">No stock rows</div><div>Receive a purchase or add opening qty to see balances.</div></div>`,
      columns: [
        { title: 'Product', data: 'name', render: (_v, _, r) => DT.nameCell(r.name, r.sku, DT.icon('inventory')) },
        { title: 'Size', data: 'size_name', render: (v, _, r) => r.variant_id ? DT.sizeBadge(v) : DT.emptyCell('') },
        { title: 'Colour', data: 'color_name', render: (v, _, r) => r.variant_id ? DT.colorBadge(v, r.hex_code) : DT.emptyCell('') },
        { title: 'Store', data: 'location_name', render: (v, _, r) => `${UI.esc(v || '')}${r.branch_name ? `<div class="small text-muted">${UI.esc(r.branch_name)}</div>` : ''}` },
        { title: 'Available', data: 'available_quantity', className: 'text-end', render: (v, _, r) => DT.stockQty(v, r.reorder_qty) },
        { title: 'Reserved', data: 'reserved_quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: 'On hand', data: 'quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: 'Cost', data: 'cost_price', className: 'num', render: (v) => UI.money(v) },
        { title: 'Avg cost', data: 'avg_cost', className: 'num', render: (v) => UI.money(v) },
        { title: 'Status', data: null, render: (_v, _, r) => DT.stockStatus(r) },
        DT.actionCol((r) => DT.rowActions(r, [
          { act: 'view', title: 'View', icon: DT.icon('view') },
          { act: 'ledger', title: 'Ledger', icon: DT.icon('audit'), class: 'btn-outline-success' },
          { act: 'print', title: 'Print', icon: DT.icon('print') },
        ])),
      ],
      on: {
        view: (r) => viewStockRow(r),
        ledger: (r) => { sessionStorage.setItem('erp_ledger_product', String(r.product_id)); location.hash = '#/inventory/ledger'; },
        print: (r) => UI.printDoc({
          title: r.name,
          subtitle: r.sku,
          fields: [['SKU', r.sku], ['Store', r.location_name], ['Available', UI.qty(r.available_quantity)], ['On hand', UI.qty(r.quantity)], ['Cost', UI.money(r.cost_price)], ['Avg cost', UI.money(r.avg_cost)]],
        }),
      },
      rowClick: (r) => viewStockRow(r),
    });
    const apply = () => dt.setExtra({
      filter: document.getElementById('invFilter')?.value || '',
      location_id: document.getElementById('invStore')?.value || '',
      category_id: document.getElementById('invCat')?.value || '',
      item: document.getElementById('invVariant')?.value || '',
    });
    ['invFilter', 'invStore', 'invCat', 'invVariant'].forEach((id) => document.getElementById(id)?.addEventListener('change', apply));
    bindCardDraw(dt);
    document.getElementById('invPrint').onclick = () => DT.printView(dt, 'Inventory stock');
  } else if (tab === 'ledger') {
    if (ledgerProduct) sessionStorage.removeItem('erp_ledger_product');
    const ledgerDt = DT.server('#invTable', {
      url: '/inventory/ledger',
      extra: ledgerProduct ? { product_id: ledgerProduct } : {},
      buttons: true,
      printTitle: 'Stock ledger',
      searchPlaceholder: 'Search SKU, product, reference…',
      columns: [
        { title: 'When', data: 'created_at' },
        { title: 'Type', data: 'txn_type', render: (v) => DT.statusBadge(v) },
        { title: 'Ref', data: 'reference_no', render: (v, _, r) => v ? UI.entityLink(r.txn_type, r.reference_id || r.id, v) : '—' },
        { title: 'Product', data: 'name', render: (_v, _, r) => invProductLink(r, r.name) },
        { title: 'Store', data: 'location_name', render: (v) => UI.esc(v) },
        { title: 'In', data: 'qty_in', className: 'num', render: (v) => Number(v) > 0 ? `<span class="qty-pos">${UI.qty(v)}</span>` : UI.qty(v) },
        { title: 'Out', data: 'qty_out', className: 'num', render: (v) => Number(v) > 0 ? `<span class="qty-neg">${UI.qty(v)}</span>` : UI.qty(v) },
        { title: 'After', data: 'qty_after', className: 'num', render: (v) => UI.qty(v) },
      ],
    });
    document.getElementById('ledApply')?.addEventListener('click', () => {
      ledgerDt.setExtra({
        from: document.getElementById('ledFrom')?.value || '',
        to: document.getElementById('ledTo')?.value || '',
        txn_type: document.getElementById('ledType')?.value || '',
        product_id: ledgerProduct || '',
      });
    });
    UI.bindModes(modeKey);
    document.getElementById('invPrint').onclick = () => DT.printView(ledgerDt, 'Stock ledger');
  } else if (tab === 'valuation') {
    const res = await AppAPI.get('/inventory/valuation');
    const rows = res.data.rows || [];
    const totalVal = rows.reduce((s, r) => s + Number(r.stock_value || 0), 0);
    const dt = DT.client('#invTable', {
      data: rows,
      buttons: true,
      printTitle: 'Stock valuation',
      columns: [
        { title: 'Product', data: 'name', render: (_v, _, r) => invProductLink(r, r.name) },
        { title: 'SKU', data: 'sku', render: (v) => `<span class="table-code">${UI.esc(v)}</span>` },
        { title: 'Category', data: 'category_name', render: (v) => DT.pill(v) },
        { title: 'Qty', data: 'quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: 'Value', data: 'stock_value', className: 'num', render: (v) => UI.money(v) },
      ],
    });
    const grid = document.getElementById('invCards');
    const paint = () => {
      grid.innerHTML = rows.map((r) => `<a class="inv-card" href="#/products/${r.product_id}">
        ${DT.nameCell(r.name, r.sku, DT.icon('inventory'))}
        <div class="inv-card-meta"><div>${UI.qty(r.quantity)} units</div><strong>${UI.money(r.stock_value)}</strong></div>
      </a>`).join('') || `<div class="dash-empty">No valuation rows</div>`;
    };
    UI.bindModes(modeKey, paint);
    paint();
    document.getElementById('invPrint').onclick = () => UI.printDoc({
      title: 'Stock valuation',
      subtitle: 'Total ' + UI.money(totalVal),
      columns: ['sku', 'name', 'category_name', 'quantity', 'stock_value'],
      rows,
      kpis: [{ label: 'Total value', value: UI.money(totalVal) }, { label: 'Products', value: UI.qty(rows.length) }],
    });
  }
};

Pages.transfers = async function () {
  const canInsert = ERP.canTabAction('inventory', 'transfers', 'insert');
  const locs = (await AppAPI.get('/locations?lookup=1').catch(() => ({ data: { rows: [] } }))).data.rows || [];
  const locName = (id) => locs.find((l) => String(l.id) === String(id))?.name || id || '—';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Transfers',
      subtitle: 'Move stock between stores',
      actions: `${UI.modeToggle('inventory', invModes())}
        ${canInsert ? '<button class="btn btn-primary btn-sm" id="nt"><i class="bi bi-plus-lg"></i> New transfer</button>' : ''}`,
    })}
    ${UI.pills(ERP.filterTabs('inventory', inventoryTabs()), 'transfers', '#/inventory/')}
    ${DT.tableCard({
      id: 'trTable',
      filters: `<select class="form-select form-select-sm lookup-skip" id="trStatus">
        <option value="">All statuses</option>
        <option value="draft">Draft</option><option value="pending">Pending</option>
        <option value="approved">Approved</option><option value="in_transit">In transit</option>
        <option value="received">Received</option><option value="cancelled">Cancelled</option>
      </select>`,
    })}`;
  const nt = document.getElementById('nt');
  if (nt) nt.onclick = () => Pages.transferForm();
  const dt = DT.server('#trTable', {
    url: '/transfers',
    buttons: true,
    printTitle: 'Stock transfers',
    columns: [
      { title: 'No', data: 'transfer_no', render: (v, _, r) => `<a class="table-id-link" href="#" data-dt-act="view" data-id="${UI.esc(r.id)}">${UI.esc(v || '')}</a>` },
      { title: 'Date', data: 'transfer_date' },
      { title: 'From', data: 'from_location_id', render: (v) => UI.esc(locName(v)) },
      { title: 'To', data: 'to_location_id', render: (v) => UI.esc(locName(v)) },
      { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
      DT.actionCol((t) => DT.rowActions(t, [
        { act: 'view', title: 'Open', icon: 'bi-eye' },
        { act: 'print', title: 'Print', icon: DT.icon('print') },
      ])),
    ],
    on: {
      view: (t) => { location.hash = '#/inventory/transfers/' + t.id; },
      print: (t) => {
        sessionStorage.setItem('erp_inv_print', '1');
        location.hash = '#/inventory/transfers/' + t.id;
      },
    },
    rowClick: (t) => { location.hash = '#/inventory/transfers/' + t.id; },
  });
  document.getElementById('trStatus')?.addEventListener('change', (e) => dt.setExtra({ status: e.target.value }));
  UI.bindModes('inventory');
};

Pages.transferForm = async function () {
  const locs = await AppAPI.get('/locations');
  const el = await UI.modalForm('New transfer', `
    <div class="row g-2">
      <div class="col-md-6"><label class="form-label">From store</label><select name="from_location_id" class="form-select lookup-skip" required>${UI.selectOptions(locs.data.rows, 'id', 'name', ERP.session.context.location_id)}</select></div>
      <div class="col-md-6"><label class="form-label">To store</label><select name="to_location_id" class="form-select lookup-skip" required>${UI.selectOptions(locs.data.rows, 'id', 'name')}</select></div>
      <div class="col-md-8"><label class="form-label">Product</label>
        <select name="product_id" id="trProduct" class="form-select lookup-skip" required placeholder="Search product by name or SKU…">
          <option value="">Search product…</option>
        </select>
      </div>
      <div class="col-md-4"><label class="form-label">Qty</label><input name="quantity" class="form-control" type="number" step="0.0001" required></div>
    </div>`, async (d, form) => {
    if (!d.product_id) throw new Error('Select a product');
    const sel = form.querySelector('[name="product_id"]');
    const s2 = window.jQuery ? $(sel).select2('data')?.[0] : null;
    let unitId = s2?.unit_id || sel?.selectedOptions?.[0]?.dataset?.unitId;
    if (!unitId) {
      const p = (await AppAPI.get('/products/' + d.product_id)).data;
      unitId = p.unit_id;
    }
    await AppAPI.post('/transfers', {
      from_location_id: d.from_location_id, to_location_id: d.to_location_id,
      items: [{ product_id: d.product_id, unit_id: unitId, quantity: d.quantity }],
    });
    UI.toast('Transfer created'); ERP.route();
  }, { size: 'modal-md' });
  UI.initSelect2Ajax(el.querySelector('#trProduct'), {
    path: '/products?lookup=1&per_page=50',
    queryKey: 'search',
    placeholder: 'Search product by name or SKU…',
    parent: el,
    map: (r) => ({ id: r.id, text: r.name, sku: r.sku || '', unit_id: r.unit_id }),
    sub: (item) => item.sku || '',
  });
};

Pages.transferView = async function (id, opts = {}) {
  const t = (await AppAPI.get('/transfers/' + id)).data;
  const items = t.items || [];
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(t.transfer_no),
      subtitle: 'Stock transfer',
      back: '#/inventory/transfers',
      actions: `${DT.statusBadge(t.status)}
        <button class="btn btn-outline-secondary btn-sm" id="trPrint" type="button"><i class="bi bi-printer me-1"></i>Print</button>`,
    })}
    <div class="card-soft p-3 mb-3 xfer-doc">
      <div class="xfer-meta">
        <div><div class="label">Date</div><div class="fw-semibold">${UI.esc(t.transfer_date || '')}</div></div>
        <div><div class="label">From</div><div class="fw-semibold">${UI.esc(t.from_location_name || t.from_location_id)}</div></div>
        <div><div class="label">To</div><div class="fw-semibold">${UI.esc(t.to_location_name || t.to_location_id)}</div></div>
        <div><div class="label">Status</div><div>${DT.statusBadge(t.status)}</div></div>
      </div>
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Product</th><th class="text-end">Qty</th><th class="text-end">Shipped</th><th class="text-end">Received</th></tr></thead>
          <tbody>${items.map((i) => `<tr>
            <td>${i.product_id ? UI.nameLink('#/products/' + i.product_id, i.product_name, DT.icon('products')) : UI.esc(i.product_name)}</td>
            <td class="text-end">${UI.qty(i.quantity)}</td>
            <td class="text-end">${UI.qty(i.qty_shipped)}</td>
            <td class="text-end">${UI.qty(i.qty_received)}</td>
          </tr>`).join('') || '<tr><td colspan="4" class="text-muted">No lines</td></tr>'}</tbody>
        </table>
      </div>
    </div>
    <div class="d-flex gap-2 flex-wrap no-print">
      ${t.status === 'draft' && ERP.canTabAction('inventory', 'transfers', 'update') ? `<button class="btn btn-sm btn-outline-primary" data-a="submit">Submit</button>` : ''}
      ${['draft', 'pending'].includes(t.status) && ERP.canTabAction('inventory', 'transfers', 'update') ? `<button class="btn btn-sm btn-primary" data-a="approve">Approve</button>` : ''}
      ${t.status === 'approved' && ERP.canTabAction('inventory', 'transfers', 'update') ? `<button class="btn btn-sm btn-warning" data-a="ship">Ship</button>` : ''}
      ${['in_transit', 'partial'].includes(t.status) && ERP.canTabAction('inventory', 'transfers', 'update') ? `<button class="btn btn-sm btn-success" data-a="receive">Receive</button>` : ''}
      ${['draft', 'pending', 'approved'].includes(t.status) && ERP.canTabAction('inventory', 'transfers', 'delete') ? `<button class="btn btn-sm btn-outline-danger" data-a="cancel">Cancel</button>` : ''}
    </div>`;
  UI.bindPage();
  document.getElementById('trPrint').onclick = () => UI.printDoc({
    title: t.transfer_no,
    subtitle: 'Stock transfer · ' + (t.transfer_date || ''),
    columns: ['product_name', 'quantity', 'qty_shipped', 'qty_received'],
    rows: items,
    notes: `From ${t.from_location_name || t.from_location_id} to ${t.to_location_name || t.to_location_id}`,
  });
  if (opts.print) document.getElementById('trPrint').click();
  if (sessionStorage.getItem('erp_inv_print') === '1') {
    sessionStorage.removeItem('erp_inv_print');
    document.getElementById('trPrint')?.click();
  }
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    const act = b.dataset.a;
    const ok = await UI.confirmApi({
      title: b.textContent.trim() + '?',
      text: 'This will ' + act + ' the transfer.',
      confirmText: b.textContent.trim(),
      danger: act === 'cancel',
      success: 'Updated',
      request: () => AppAPI.post('/transfers/' + id + '/' + act, act === 'receive'
        ? { items: t.items.map((i) => ({ item_id: i.id, quantity: Number(i.qty_shipped) - Number(i.qty_received) })) }
        : {}),
    });
    if (ok) {
      const h = '#/inventory/transfers/' + id;
      if (location.hash === h) ERP.route();
      else location.hash = h;
    }
  });
};

Pages.adjustments = async function () {
  const canInsert = ERP.canTabAction('inventory', 'adjustments', 'insert');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Adjustments',
      subtitle: 'Increase, decrease or count variance',
      actions: canInsert ? '<button class="btn btn-primary btn-sm" id="na"><i class="bi bi-plus-lg"></i> New</button>' : '',
    })}
    ${UI.pills(ERP.filterTabs('inventory', inventoryTabs()), 'adjustments', '#/inventory/')}
    ${DT.tableCard({
      id: 'adjTable',
      filters: `<select class="form-select form-select-sm lookup-skip" id="adjStatus">
        <option value="">All statuses</option>
        <option value="draft">Draft</option><option value="approved">Approved</option>
        <option value="posted">Posted</option><option value="void">Void</option>
      </select>`,
    })}`;
  const na = document.getElementById('na');
  if (na) na.onclick = async () => {
    const el = await UI.modalForm('Adjustment', `
      <div class="erp-field">
        <label class="form-label">Type</label>
        <select name="adjustment_type" class="form-select lookup-skip"><option value="increase">Increase</option><option value="decrease">Decrease</option><option value="count_variance">Count variance</option></select>
      </div>
      <div class="erp-field">
        <label class="form-label">Reason</label>
        <input name="reason" class="form-control" placeholder="Why is stock changing?" required>
      </div>
      <div class="erp-field">
        <label class="form-label">Product</label>
        <select name="product_id" id="adjProduct" class="form-select lookup-skip" required placeholder="Search product by name or SKU…">
          <option value="">Search product…</option>
        </select>
      </div>
      <div class="erp-field">
        <label class="form-label">Qty difference</label>
        <input name="qty_diff" class="form-control" type="number" step="0.0001" placeholder="+ increase / − decrease" required>
      </div>`, async (d, form) => {
      if (!d.product_id) throw new Error('Select a product');
      const sel = form.querySelector('[name="product_id"]');
      const s2 = window.jQuery ? $(sel).select2('data')?.[0] : null;
      let unitId = s2?.unit_id || sel?.selectedOptions?.[0]?.dataset?.unitId;
      if (!unitId) {
        const p = (await AppAPI.get('/products/' + d.product_id)).data;
        unitId = p.unit_id;
      }
      await AppAPI.post('/adjustments', {
        location_id: ERP.session.context.location_id,
        adjustment_type: d.adjustment_type, reason: d.reason,
        items: [{ product_id: d.product_id, unit_id: unitId, qty_diff: d.qty_diff }],
      });
      UI.toast('Created'); ERP.route();
    }, { size: 'erp-modal-sm' });
    UI.initSelect2Ajax(el.querySelector('#adjProduct'), {
      path: '/products?lookup=1&per_page=50',
      queryKey: 'search',
      placeholder: 'Search product by name or SKU…',
      parent: el,
      map: (r) => ({ id: r.id, text: r.name, sku: r.sku || '', unit_id: r.unit_id }),
      sub: (item) => item.sku || '',
    });
  };
  const adjDt = DT.server('#adjTable', {
    url: '/adjustments',
    buttons: true,
    printTitle: 'Stock adjustments',
    ordering: true,
    order: [[0, 'desc']],
    columns: [
      { title: 'No', data: 'adjustment_no', name: 'id', render: (v, _, r) => `<a class="table-id-link" href="#/inventory/adjustments/${UI.esc(r.id)}">${UI.esc(v || '')}</a>` },
      {
        title: 'Product name',
        data: 'product_name',
        name: 'product_name',
        render: (v, _, r) => {
          const name = v || '—';
          const extra = Number(r.item_count || 0) > 1 ? ` <span class="text-muted small">(+${Number(r.item_count) - 1} more)</span>` : '';
          return `${UI.esc(name)}${extra}`;
        },
      },
      { title: 'Date', data: 'adjustment_date', name: 'adjustment_date' },
      { title: 'Type', data: 'adjustment_type', name: 'adjustment_type', render: (v) => DT.pill(v) },
      { title: 'Reason', data: 'reason', name: 'reason', render: (v) => UI.esc(v || '') },
      { title: 'Status', data: 'status', name: 'status', render: (v) => DT.statusBadge(v) },
      DT.actionCol((r) => {
        const canUpd = ERP.canTabAction('inventory', 'adjustments', 'update');
        const st = String(r.status || '');
        return DT.rowActions(r, [
          { act: 'view', title: 'Open', icon: 'bi-eye' },
          { act: 'print', title: 'Print', icon: DT.icon('print') },
          canUpd && st === 'draft'
            ? { act: 'approve', title: 'Approve', icon: 'bi-check2-circle', class: 'btn-primary' }
            : null,
          canUpd && (st === 'draft' || st === 'approved')
            ? { act: 'post', title: 'Post', icon: 'bi-check-circle', class: 'btn-success' }
            : null,
        ].filter(Boolean));
      }),
    ],
    on: {
      view: (r) => { location.hash = '#/inventory/adjustments/' + r.id; },
      print: (r) => {
        sessionStorage.setItem('erp_inv_print', '1');
        location.hash = '#/inventory/adjustments/' + r.id;
      },
      approve: async (r) => {
        const ok = await UI.confirmApi({
          title: 'Approve this adjustment?',
          text: r.adjustment_no,
          confirmText: 'Approve',
          success: 'Approved',
          request: () => AppAPI.post('/adjustments/' + r.id + '/approve', {}),
        });
        if (ok) adjDt.ajax.reload(null, false);
      },
      post: async (r) => {
        const ok = await UI.confirmApi({
          title: 'Post this adjustment?',
          text: 'Applies the stock change for ' + (r.adjustment_no || 'this document') + '.',
          confirmText: 'Post',
          success: 'Posted — stock updated',
          request: () => AppAPI.post('/adjustments/' + r.id + '/post', {}),
        });
        if (ok) adjDt.ajax.reload(null, false);
      },
    },
    rowClick: (r) => { location.hash = '#/inventory/adjustments/' + r.id; },
  });
  document.getElementById('adjStatus')?.addEventListener('change', (e) => adjDt.setExtra({ status: e.target.value }));
};

Pages.adjustmentView = async function (id, opts = {}) {
  const adj = (await AppAPI.get('/adjustments/' + id)).data;
  const items = adj.items || [];
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(adj.adjustment_no),
      subtitle: UI.esc(adj.reason || 'Stock adjustment'),
      back: '#/inventory/adjustments',
      actions: `${DT.statusBadge(adj.status)}
        <button class="btn btn-outline-secondary btn-sm" id="adjPrint" type="button"><i class="bi bi-printer me-1"></i>Print</button>`,
    })}
    <div class="card-soft p-3 mb-3">
      <div class="xfer-meta mb-3">
        <div><div class="label">Date</div><div class="fw-semibold">${UI.esc(adj.adjustment_date || '')}</div></div>
        <div><div class="label">Type</div><div>${DT.pill(adj.adjustment_type)}</div></div>
        <div><div class="label">Status</div><div>${DT.statusBadge(adj.status)}</div></div>
      </div>
      <table class="table table-sm mb-0"><thead><tr><th>Product</th><th class="text-end">Qty diff</th></tr></thead>
        <tbody>${items.map((i) => `<tr><td>${i.product_id ? UI.nameLink('#/products/' + i.product_id, i.product_name, DT.icon('products')) : UI.esc(i.product_name || '')}</td>
          <td class="text-end">${UI.qty(i.qty_diff)}</td></tr>`).join('') || '<tr><td colspan="2" class="text-muted">No lines</td></tr>'}</tbody></table>
    </div>
    <div class="d-flex gap-2 no-print">
      ${adj.status === 'draft' && ERP.canTabAction('inventory', 'adjustments', 'update') ? `<button class="btn btn-sm btn-primary" data-a="approve">Approve</button>` : ''}
      ${(adj.status === 'approved' || adj.status === 'draft') && ERP.canTabAction('inventory', 'adjustments', 'update') ? `<button class="btn btn-sm btn-success" data-a="post">Post</button>` : ''}
      ${adj.status === 'posted' && ERP.canTabAction('inventory', 'adjustments', 'delete') ? `<button class="btn btn-sm btn-outline-danger" data-a="void"><i class="bi bi-arrow-counterclockwise me-1"></i>Void / undo stock</button>` : ''}
      ${adj.status === 'void' ? `<div class="text-muted small align-self-center">Voided — stock was reversed. Create a <strong>New</strong> adjustment with the correct qty.</div>` : ''}
    </div>`;
  document.getElementById('adjPrint').onclick = () => UI.printDoc({
    title: adj.adjustment_no,
    subtitle: adj.reason || 'Stock adjustment',
    columns: ['product_name', 'qty_diff'],
    rows: items,
  });
  if (opts.print) document.getElementById('adjPrint').click();
  if (sessionStorage.getItem('erp_inv_print') === '1') {
    sessionStorage.removeItem('erp_inv_print');
    document.getElementById('adjPrint')?.click();
  }
  document.querySelectorAll('[data-a]').forEach((b) => {
    b.onclick = async () => {
      const act = b.dataset.a;
        const ok = await UI.confirmApi({
          title: act === 'void' ? 'Void / undo this adjustment?' : (act + ' this adjustment?'),
          text: act === 'void'
            ? 'Reverses the stock change (e.g. +1,683 becomes undone) and the inventory journal. Then create a New adjustment with the correct quantity.'
            : adj.adjustment_no,
          confirmText: act === 'post' ? 'Post' : (act === 'void' ? 'Void & undo stock' : 'Approve'),
          danger: act === 'void',
          success: act === 'void' ? 'Stock reversed — create a new adjustment if needed' : 'Done',
          request: () => AppAPI.post('/adjustments/' + adj.id + '/' + act, {}),
        });
      if (ok) {
        const h = '#/inventory/adjustments/' + id;
        if (location.hash === h) ERP.route();
        else location.hash = h;
      }
    };
  });
};

Pages.counts = async function () {
  const canInsert = ERP.canTabAction('inventory', 'counts', 'insert');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Stock counts',
      subtitle: 'Physical inventory',
      actions: canInsert ? '<button class="btn btn-primary btn-sm" id="nc"><i class="bi bi-plus-lg"></i> New count</button>' : '',
    })}
    ${UI.pills(ERP.filterTabs('inventory', inventoryTabs()), 'counts', '#/inventory/')}
    <div class="table-shell"><table id="cntTable" class="table table-hover w-100"></table></div>`;
  const nc = document.getElementById('nc');
  if (nc) nc.onclick = async (e) => {
    await UI.withBusy(e.currentTarget, async () => {
      await AppAPI.post('/counts', { location_id: ERP.session.context.location_id });
      UI.toast('Count created'); ERP.route();
    });
  };
  const canUpdate = ERP.canTabAction('inventory', 'counts', 'update');
  DT.server('#cntTable', {
    url: '/counts',
    buttons: true,
    columns: [
      { title: 'No', data: 'count_no', render: (v) => UI.idLink(v) },
      { title: 'Date', data: 'count_date' },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      DT.actionCol((r) => DT.rowActions(r, [
        { act: 'view', title: 'View', icon: DT.icon('view'), class: 'btn-outline-primary' },
        canUpdate ? { act: 'edit', title: 'Edit', icon: DT.icon('edit') } : null,
      ].filter(Boolean))),
    ],
    on: {
      view: (r) => { location.hash = '#/inventory/counts/' + r.id; },
      edit: (r) => { location.hash = '#/inventory/counts/' + r.id; },
    },
  });
};

Pages.countView = async function (id) {
  const c = (await AppAPI.get('/counts/' + id)).data;
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(c.count_no),
      subtitle: 'Physical count',
      back: '#/inventory/counts',
      actions: UI.badge(c.status),
    })}
    <div class="table-shell">
      <table id="countItems" class="table table-hover w-100">
        <thead><tr><th>Product</th><th>System</th><th>Counted</th></tr></thead>
        <tbody>${c.items.map((i) => `<tr><td>${UI.esc(i.product_name)}</td><td>${UI.qty(i.qty_system)}</td>
          <td><input class="form-control form-control-sm cnt" data-id="${i.id}" value="${i.qty_counted ?? ''}"></td></tr>`).join('')}</tbody>
      </table>
    </div>
    <div class="mt-3 d-flex gap-2">
      ${ERP.canTabAction('inventory', 'counts', 'update') ? '<button class="btn btn-outline-primary" id="saveC">Save counts</button>' : ''}
      ${ERP.canTabAction('inventory', 'counts', 'update') || ERP.can('inventory.approve') ? '<button class="btn btn-success" id="postC">Approve & post variance</button>' : ''}
    </div>`;
  DT.client('#countItems', { buttons: false, ordering: false, pageLength: 50 });
  const saveC = document.getElementById('saveC');
  if (saveC) saveC.onclick = async (e) => {
    const items = [...document.querySelectorAll('.cnt')].map((el) => ({ id: el.dataset.id, qty_counted: el.value || 0 }));
    await UI.withBusy(e.currentTarget, async () => {
      await AppAPI.put('/counts/' + id, { items });
      UI.toast('Saved');
    });
  };
  const postC = document.getElementById('postC');
  if (postC) postC.onclick = async () => {
    const ok = await UI.confirmApi({
      title: 'Post this count?',
      text: 'This will create an adjustment for variances.',
      confirmText: 'Post',
      success: 'Posted',
      request: () => AppAPI.post('/counts/' + id + '/post', {}),
    });
    if (ok) location.hash = '#/inventory/counts';
  };
};

async function printPurchaseDoc(kind, id) {
  const d = (await AppAPI.get('/purchases/' + kind + '/' + id)).data;
  const titles = {
    requests: 'PURCHASE REQUEST',
    orders: 'PURCHASE ORDER',
    receipts: 'GOODS RECEIPT',
    invoices: 'PURCHASE INVOICE',
    returns: 'PURCHASE RETURN',
  };
  const no = d.po_no || d.grn_no || d.invoice_no || d.request_no || d.return_no;
  const date = d.invoice_date || d.po_date || d.grn_date || d.request_date || d.return_date || '';
  await UI.printInvoiceDoc({
    docModule: 'purchases',
    docKind: kind,
    docId: id,
    docTitle: titles[kind] || 'DOCUMENT',
    billLabel: d.supplier_name ? 'SUPPLIER' : 'DETAILS',
    invoice: {
      ...d,
      invoice_no: no,
      invoice_date: date,
      items: (d.items || []).map((i) => ({
        ...i,
        unit_price: i.unit_price ?? i.unit_cost ?? 0,
      })),
    },
    supplier: {
      name: d.supplier_name || '',
      phone: d.supplier_phone || '',
      address: d.supplier_address || '',
      city: d.supplier_city || '',
    },
  });
}

function poLineOpen(i) {
  // Gross received — returns do not reopen Increase stock (avoids double receive)
  return Number(i.quantity || 0) - Number(i.qty_received || 0) - Number(i.qty_short || 0);
}

function poLineReturnable(i) {
  return Math.max(0, Number(i.qty_received || 0) - Number(i.qty_returned || 0));
}

/** Default return qty: excess net over ordered when over-received, else full returnable. */
function poLineReturnDefault(i) {
  const ret = poLineReturnable(i);
  const net = Math.max(0, Number(i.qty_received || 0) - Number(i.qty_returned || 0));
  const excess = Math.max(0, net - Number(i.quantity || 0));
  if (excess > 0.0001) return Math.min(ret, excess);
  return ret;
}

async function returnPoQty(po) {
  const lines = (po.items || []).map((i) => ({
    ...i,
    returnable: poLineReturnable(i),
    excess: Math.max(0, Math.max(0, Number(i.qty_received || 0) - Number(i.qty_returned || 0)) - Number(i.quantity || 0)),
  })).filter((i) => i.returnable > 0.0001);
  if (!lines.length) {
    UI.toast('No received stock to return on this PO. If it was closed with shortage only, inventory was never increased.', 'warning');
    return;
  }
  const hasExcess = lines.some((i) => i.excess > 0.0001);
  await UI.modalForm('Decrease stock', `
    <p class="text-muted small mb-3">${hasExcess
      ? 'This PO shows more Received than Ordered. Default quantities are the <strong>extra</strong> amount to remove from stock.'
      : 'Return products to the supplier. This decreases inventory for the quantities you enter.'}</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>Item</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Returnable</th><th class="text-end">Return now</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td>${UI.esc(i.product_name || '')}${i.excess > 0.0001 ? ' <span class="badge text-bg-warning">extra ' + UI.qty(i.excess) + '</span>' : ''}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(i.qty_received || 0)}</td>
          <td class="text-end">${UI.qty(i.returnable)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="ret_${idx}" type="number" min="0" max="${i.returnable}" step="0.0001" value="${poLineReturnDefault(i)}"></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`, async (form) => {
    const items = lines.map((i, idx) => ({
      purchase_order_item_id: i.id,
      quantity: Number(form['ret_' + idx] || 0),
    })).filter((x) => x.quantity > 0);
    if (!items.length) throw new Error('Enter a quantity to return.');
    await AppAPI.post('/purchases/orders/' + po.id + '/return-stock', { items });
    UI.toast('Stock decreased');
    ERP.route();
  }, { size: 'modal-lg', submitText: 'Decrease stock', danger: true });
}

async function receivePoQty(po) {
  const lines = (po.items || []).map((i) => ({ ...i, left: poLineOpen(i) })).filter((i) => i.left > 0.0001);
  if (!lines.length) {
    UI.toast('Nothing left to receive', 'warning');
    return;
  }
  await UI.modalForm('Increase stock', `
    <p class="text-muted small mb-3">Enter how many arrived. Example: ordered 100, arrived 70 — type 70. The remaining 30 stays open until you receive it or close shortage.</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>Item</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Left</th><th class="text-end">Receive now</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(i.qty_received || 0)}</td>
          <td class="text-end">${UI.qty(i.left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="recv_${idx}" type="number" min="0" max="${i.left}" step="0.0001" value="${i.left}"></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`, async (form) => {
    const items = lines.map((i, idx) => ({
      purchase_order_item_id: i.id,
      quantity: Number(form['recv_' + idx] || 0),
      unit_id: i.unit_id,
      unit_cost: i.unit_cost,
    })).filter((x) => x.quantity > 0);
    if (!items.length) throw new Error('Enter a quantity to receive.');
    await AppAPI.post('/purchases/orders/' + po.id + '/receive', { items });
    UI.toast('Stock increased');
    ERP.route();
  }, { size: 'modal-lg', submitText: 'Increase stock' });
}

async function closePoShortage(po) {
  const lines = (po.items || []).map((i) => ({ ...i, left: poLineOpen(i) })).filter((i) => i.left > 0.0001);
  if (!lines.length) {
    UI.toast('Nothing left to record as missing', 'warning');
    return;
  }
  await UI.modalForm('Close shortage', `
    <p class="text-muted small mb-3">Record products that will not arrive. This closes the remaining quantity without increasing stock.</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>Item</th><th class="text-end">Left</th><th class="text-end">Missing now</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td>${UI.esc(i.product_name || '')}</td>
          <td class="text-end">${UI.qty(i.left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="short_${idx}" type="number" min="0" max="${i.left}" step="0.0001" value="${i.left}"></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`, async (form) => {
    const items = lines.map((i, idx) => ({
      purchase_order_item_id: i.id,
      quantity: Number(form['short_' + idx] || 0),
    })).filter((x) => x.quantity > 0);
    if (!items.length) throw new Error('Enter a missing quantity.');
    await AppAPI.post('/purchases/orders/' + po.id + '/close-shortage', { items });
    UI.toast('Shortage closed');
    ERP.route();
  }, { size: 'modal-lg', submitText: 'Close shortage' });
}

Pages.purchases = async function (parts) {
  if (window.UI?.ensureDateHelpers) UI.ensureDateHelpers();
  const navTabs = [
    ['orders', 'Purchase order'],
    ['returns', 'Return stock'],
  ];
  const requested = parts[0] || 'orders';
  if (parts[1]) {
    if (!ERP.canTab('purchases', requested)) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'This purchasing tab is not assigned to your account.');
      return;
    }
    return Pages.purchaseDoc(requested, parts[1]);
  }
  if (['requests', 'receipts', 'invoices'].includes(requested)) {
    location.replace('#/purchases/orders');
    return;
  }
  const resolved = ERP.resolveTab('purchases', navTabs, requested, '#/purchases/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Purchasing tabs assigned to this account.');
    return;
  }
  const map = {
    requests: { list: '/purchases/requests', title: 'Purchase requests', newLabel: 'New request', headers: ['No', 'Date', 'Status'], keys: ['id', 'request_date', 'status'], cells: (r) => [UI.idLink(r.request_no, { href: '#/purchases/requests/' + r.id }), UI.date(r.request_date), UI.badge(r.status)], create: () => Pages.prForm(), open: (id) => location.hash = '#/purchases/requests/' + id },
    orders: { list: '/purchases/orders', title: 'Purchase orders', newLabel: 'New order', headers: ['No', 'Date', 'Supplier', 'Status', 'Total'], keys: ['id', 'po_date', 'supplier_name', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.po_no, { href: '#/purchases/orders/' + r.id }), UI.date(r.po_date), r.supplier_name || '—', UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.poForm(), open: (id) => location.hash = '#/purchases/orders/' + id },
    receipts: { list: '/purchases/receipts', title: 'Goods receipts', newLabel: 'New receipt', headers: ['No', 'Date', 'Supplier', 'Status'], keys: ['id', 'grn_date', 'supplier_name', 'status'], cells: (r) => [UI.idLink(r.grn_no, { href: '#/purchases/receipts/' + r.id }), UI.date(r.grn_date), r.supplier_name || '—', UI.badge(r.status)], create: () => Pages.grnForm(), open: (id) => location.hash = '#/purchases/receipts/' + id },
    invoices: { list: '/purchases/invoices', title: 'Purchase invoices', newLabel: 'New invoice', headers: ['No', 'Date', 'Supplier', 'Status', 'Total', 'Paid'], keys: ['id', 'invoice_date', 'supplier_name', 'status', 'total_amount', 'paid_amount'], cells: (r) => [UI.idLink(r.invoice_no, { href: '#/purchases/invoices/' + r.id }), UI.date(r.invoice_date), r.supplier_name || '—', DT.moneyStatus(r.status, r), UI.money(r.total_amount), UI.money(r.paid_amount)], create: () => Pages.piForm(), open: (id) => location.hash = '#/purchases/invoices/' + id },
    returns: { list: '/purchases/returns', title: 'Purchase returns', newLabel: 'New return', headers: ['No', 'Date', 'Supplier', 'Status', 'Total'], keys: ['id', 'return_date', 'supplier_name', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.return_no, { href: '#/purchases/returns/' + r.id }), UI.date(r.return_date), r.supplier_name || '—', UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.pretForm(), open: (id) => location.hash = '#/purchases/returns/' + id },
  };
  const cfg = map[tab];
  const statusOpts = {
    requests: [['draft', 'Draft'], ['pending', 'Pending'], ['approved', 'Approved'], ['cancelled', 'Cancelled']],
    orders: [['draft', 'Draft'], ['pending', 'Pending'], ['approved', 'Approved'], ['partial', 'Partial'], ['received', 'Received'], ['cancelled', 'Cancelled']],
    receipts: [['draft', 'Draft'], ['posted', 'Posted']],
    invoices: [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']],
    returns: [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']],
  }[tab] || [];
  const moneyTab = tab === 'invoices' || tab === 'orders' || tab === 'returns';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Purchasing',
      subtitle: cfg.title,
      actions: ERP.canTabAction('purchases', tab, 'insert')
        ? `<button class="btn btn-primary btn-sm" id="nd"><i class="bi bi-plus-lg"></i> ${cfg.newLabel}</button>`
        : '',
    })}
    ${UI.pills(tabs, tab, '#/purchases/')}
    ${UI.docListFilters({ statuses: statusOpts, prefix: 'pur', money: moneyTab })}
    <div class="table-shell"><table id="docTable" class="table table-hover w-100"></table></div>`;
  const nd = document.getElementById('nd');
  if (nd) nd.onclick = cfg.create;
  const canUpdate = ERP.canTabAction('purchases', tab, 'update');
  const canDelete = ERP.canTabAction('purchases', tab, 'delete');
  const canApprove = ERP.can('purchases.approve') || canUpdate;
  const canReceive = ERP.can('purchases.receive') || canUpdate;
  const canReturn = ERP.can('purchases.return') || canUpdate;
  const docHints = {
    approve: tab === 'orders'
      ? 'Approves the PO, receives all ordered qty into stock, and posts the supplier invoice to Accounts Payable.'
      : 'Approves this document.',
    submit: 'Sends the request for approval.',
    post: tab === 'receipts'
      ? 'Posts this receipt and increases stock.'
      : (tab === 'returns' ? 'Posts this return and decreases stock.' : 'Posts this document to Accounts Payable.'),
    void: 'This reverses the journal and reports for that document.',
    'return-stock': 'Returns received items and decreases stock.',
  };
  const runDocAction = async (r, act, title) => {
    const ok = await UI.confirmApi({
      title: title + '?',
      text: docHints[act] || 'This action cannot be easily undone.',
      confirmText: title,
      danger: act === 'void' || act === 'return-stock',
      success: act === 'approve' && tab === 'orders'
        ? 'Stock received and supplier bill posted to AP'
        : 'Updated',
      request: () => AppAPI.post('/purchases/' + tab + '/' + r.id + '/' + act, {}),
    });
    if (ok) docDt.ajax.reload(null, false);
  };
  let filterCtl = null;
  const docDt = DT.server('#docTable', {
    url: cfg.list,
    buttons: true,
    ordering: true,
    order: [[0, 'desc']],
    searchPlaceholder: 'Search number or supplier…',
    columns: [
      ...cfg.headers.map((h, i) => ({ title: h, data: cfg.keys[i], name: cfg.keys[i], defaultContent: '', render: (_, __, row) => cfg.cells(row)[i] })),
      DT.actionCol((r) => {
        const st = String(r.status || '');
        const apLocked = ['posted', 'paid', 'partial', 'void'].includes(st);
        const acts = [
          { act: 'view', title: 'Open', icon: 'bi-eye' },
          { act: 'print', title: 'Print', icon: 'bi-printer' },
        ];
        if (tab === 'requests' && canUpdate) {
          if (['draft', 'pending'].includes(st)) {
            acts.push({ act: 'submit', title: 'Submit', icon: 'bi-send', class: 'btn-outline-primary' });
            acts.push({ act: 'approve', title: 'Approve', icon: 'bi-check2-circle', class: 'btn-primary' });
          }
        }
        if (tab === 'orders') {
          if (['draft', 'pending'].includes(st) && canApprove) {
            acts.push({ act: 'approve', title: 'Approve (stock + AP)', icon: 'bi-check2-circle', class: 'btn-primary' });
          }
          if (['approved', 'partial', 'received'].includes(st)) {
            if (canReceive && ['approved', 'partial'].includes(st)) {
              acts.push({ act: 'receive', title: 'Increase stock', icon: 'bi-box-arrow-in-down', class: 'btn-success' });
              acts.push({ act: 'close-shortage', title: 'Close shortage', icon: 'bi-x-octagon', class: 'btn-outline-warning' });
            }
            if (canReturn) acts.push({ act: 'return-stock', title: 'Decrease stock', icon: 'bi-box-arrow-up', class: 'btn-outline-danger' });
          }
        }
        if (tab === 'receipts' && canUpdate && st !== 'posted') {
          acts.push({ act: 'post', title: 'Post (increase stock)', icon: 'bi-check-circle', class: 'btn-success' });
        }
        if (tab === 'invoices') {
          if (!apLocked && canUpdate) acts.push({ act: 'post', title: 'Post to AP', icon: 'bi-check2-circle', class: 'btn-primary' });
          if (['posted', 'paid', 'partial'].includes(st) && canDelete) {
            acts.push({ act: 'void', title: 'Void / reverse books', icon: 'bi-slash-circle', class: 'btn-outline-danger' });
          }
        }
        if (tab === 'returns') {
          if (st !== 'posted' && canUpdate) acts.push({ act: 'post', title: 'Post return (decrease stock)', icon: 'bi-box-arrow-up', class: 'btn-outline-danger' });
          if (st === 'posted' && canDelete) acts.push({ act: 'void', title: 'Void / reverse books', icon: 'bi-slash-circle', class: 'btn-outline-danger' });
        }
        return DT.rowActions(r, acts);
      }),
    ],
    onPayload: (payload) => filterCtl?.paintSummary(payload),
    on: {
      view: (r) => cfg.open(r.id),
      print: (r) => printPurchaseDoc(tab, r.id),
      submit: (r) => runDocAction(r, 'submit', 'Submit'),
      approve: (r) => runDocAction(r, 'approve', tab === 'orders' ? 'Approve (stock + AP)' : 'Approve'),
      receive: async (r) => {
        const d = (await AppAPI.get('/purchases/orders/' + r.id)).data;
        await receivePoQty(d);
      },
      'close-shortage': async (r) => {
        const d = (await AppAPI.get('/purchases/orders/' + r.id)).data;
        await closePoShortage(d);
      },
      'return-stock': async (r) => {
        const d = (await AppAPI.get('/purchases/orders/' + r.id)).data;
        await returnPoQty(d);
      },
      post: (r) => runDocAction(r, 'post', tab === 'receipts' ? 'Post (increase stock)' : (tab === 'returns' ? 'Post return' : 'Post to AP')),
      void: (r) => runDocAction(r, 'void', 'Void / reverse books'),
    },
  });
  filterCtl = UI.bindDocListFilters(docDt, {
    prefix: 'pur',
    money: moneyTab,
    labels: tab === 'invoices' ? { posted: 'Unpaid' } : {},
  });
};

async function editPurchaseDoc(kind, id) {
  const d = (await AppAPI.get('/purchases/' + kind + '/' + id)).data;
  if (kind === 'requests') return Pages.prForm(d);
  if (kind === 'orders') return Pages.poForm(d);
  if (kind === 'invoices') return Pages.piForm(d);
  if (kind === 'returns') return Pages.pretForm(d);
  UI.toast('This document cannot be edited here', 'warning');
}

Pages.purchaseDoc = async function (kind, id) {
  const res = await AppAPI.get('/purchases/' + kind + '/' + id);
  const d = res.data;
  const no = d.po_no || d.grn_no || d.invoice_no || d.request_no || d.return_no;
  const st = String(d.status || '');
  const posted = ['posted', 'paid', 'partial'].includes(st);
  const apLocked = posted || st === 'void';
  const items = d.items || [];
  const left = items.some((i) => poLineOpen(i) > 0.0001);
  const canReturnAny = items.some((i) => poLineReturnable(i) > 0.0001);
  const canUpdate = ERP.canTabAction('purchases', kind, 'update');
  const canDelete = ERP.canTabAction('purchases', kind, 'delete');
  const canApprove = ERP.can('purchases.approve') || canUpdate;
  const canReceive = ERP.can('purchases.receive') || canUpdate;
  const canReturn = ERP.can('purchases.return') || canUpdate;
  const orderActions = [];
  if (['draft', 'pending'].includes(st) && canApprove) {
    orderActions.push(['approve', 'Approve (stock + AP)', 'btn-primary']);
  }
  if (['approved', 'partial', 'received'].includes(st)) {
    if (canReceive && left) orderActions.push(['receive', 'Increase stock', 'btn-success']);
    if (canReceive && left) orderActions.push(['close-shortage', 'Close shortage', 'btn-outline-warning']);
    if (canReturn && canReturnAny) orderActions.push(['return-stock', 'Decrease stock', 'btn-outline-danger']);
  }
  const actions = {
    requests: [['submit', 'Submit', 'btn-outline-primary'], ['approve', 'Approve', 'btn-primary']],
    orders: orderActions,
    receipts: st === 'posted' ? [] : [['post', 'Post (increase stock)', 'btn-success']],
    invoices: apLocked
      ? (posted && canDelete ? [['void', 'Void / reverse books', 'btn-outline-danger']] : [])
      : [['post', 'Post to AP', 'btn-primary']],
    returns: d.status === 'posted' ? [['void', 'Void / reverse books', 'btn-outline-danger']] : [['post', 'Post return (decrease stock)', 'btn-outline-danger']],
  }[kind] || [];
  const subtotal = Number(d.subtotal != null ? d.subtotal : items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_cost || i.unit_price || 0), 0));
  const discount = Number(d.discount_amount || 0);
  const orderTotal = Number(d.total_amount != null ? d.total_amount : (subtotal - discount));
  const returnedValue = kind === 'orders'
    ? items.reduce((s, i) => s + Number(i.qty_returned || 0) * Number(i.unit_cost || 0), 0)
    : 0;
  const netPayable = kind === 'orders' ? Math.max(0, orderTotal - returnedValue) : orderTotal;
  const grand = netPayable;
  const date = d.invoice_date || d.po_date || d.grn_date || d.request_date || d.return_date || '';
  const kindTitle = {
    requests: 'Purchase request',
    orders: 'Purchase order',
    receipts: 'Goods receipt',
    invoices: 'Purchase invoice',
    returns: 'Purchase return',
  }[kind] || 'Document';
  const hints = {
    approve: 'Approves the PO, receives all ordered qty into stock, and posts the supplier invoice to Accounts Payable.',
    receive: 'Enter how many arrived. Remaining qty stays open until you receive it or close the shortage.',
    'close-shortage': 'Records the missing quantity so the PO can be closed without receiving it.',
    'return-stock': 'Returns received items and decreases stock.',
    post: kind === 'receipts' ? 'Posts this receipt and increases stock.' : (kind === 'returns' ? 'Posts this return and decreases stock.' : 'This action cannot be easily undone.'),
    void: 'This reverses the journal and reports for that document.',
    submit: 'Sends the request for approval.',
  };
  const draftEdit = (kind === 'invoices' || kind === 'returns' || kind === 'receipts')
    ? st === 'draft'
    : ['draft', 'pending'].includes(st);
  const canEdit = draftEdit && ['requests', 'orders', 'invoices', 'returns'].includes(kind) && canUpdate;
  const canRemove = draftEdit && canDelete;
  const workflowBtns = actions.filter((a) => {
    if (a[0] === 'void') return canDelete;
    if (kind === 'orders' && a[0] === 'approve') return canApprove;
    if (kind === 'orders' && (a[0] === 'receive' || a[0] === 'close-shortage')) return canReceive;
    if (kind === 'orders' && a[0] === 'return-stock') return canReturn;
    return canUpdate;
  }).map((a) => `<button type="button" class="btn btn-sm ${a[2] || 'btn-primary'}" data-a="${a[0]}">${a[1]}</button>`).join('');
  const headActions = [
    workflowBtns,
    canEdit ? '<button type="button" class="btn btn-sm btn-outline-primary" id="docEdit"><i class="bi bi-pencil"></i> Edit</button>' : '',
    canRemove ? '<button type="button" class="btn btn-sm btn-outline-danger" id="docRemove"><i class="bi bi-trash"></i> Remove</button>' : '',
    `<button type="button" class="btn btn-sm btn-outline-secondary" id="docPrint" title="Print (Ctrl+P)"><i class="bi bi-printer"></i> Print</button>`,
    kind === 'invoices' ? DT.moneyStatus(d.status, d) : UI.badge(d.status),
  ].filter(Boolean).join('');
  const colCount = kind === 'orders' ? 9 : 5;
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(no),
      subtitle: kindTitle,
      back: '#/purchases/' + kind,
      actions: headActions,
    })}
    <div class="pi-sheet">
      <div class="pi-sheet-head">
        <div>
          <div class="pi-kicker">Supplier</div>
          <div class="pi-supplier">${UI.esc(d.supplier_name || '—')}</div>
          ${d.supplier_phone ? `<div class="text-muted small">${UI.esc(d.supplier_phone)}</div>` : ''}
        </div>
        <div class="pi-meta">
          <div><span>Date</span><strong>${UI.date(date)}</strong></div>
          <div><span>Status</span><strong>${kind === 'invoices' ? DT.moneyStatus(d.status, d) : UI.badge(d.status)}</strong></div>
          ${d.po_no && kind !== 'orders' ? `<div><span>PO</span><strong>${UI.esc(d.po_no)}</strong></div>` : ''}
          ${d.supplier_invoice_no ? `<div><span>Supplier inv.</span><strong>${UI.esc(d.supplier_invoice_no)}</strong></div>` : ''}
        </div>
      </div>
      <div class="pi-sheet-lines">
        <table class="table table-hover w-100 mb-0">
          <thead><tr><th class="text-muted" style="width:3rem">No</th><th>Item name</th><th class="text-end">Ordered</th>${kind === 'orders' ? '<th class="text-end">Received</th><th class="text-end">Returned</th><th class="text-end">Short</th><th class="text-end">Left</th>' : ''}<th class="text-end">Price</th><th class="text-end">Total</th></tr></thead>
          <tbody>${items.map((i, n) => {
            const qty = Number(i.quantity || 0);
            const got = Number(i.qty_received || 0);
            const returned = Number(i.qty_returned || 0);
            const short = Number(i.qty_short || 0);
            // Left = still to receive (gross). Returns do not reopen Increase.
            const open = Math.max(0, qty - got - short);
            const excess = Math.max(0, got - qty);
            const price = Number(i.unit_cost || i.unit_price || 0);
            const line = Number(i.line_total != null ? i.line_total : qty * price);
            return `<tr><td class="text-muted">${n + 1}</td><td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}${excess > 0.0001 ? ` <span class="badge text-bg-warning">extra ${UI.qty(excess)}</span>` : ''}</td><td class="text-end">${UI.qty(qty)}</td>${kind === 'orders' ? `<td class="text-end">${UI.qty(got)}</td><td class="text-end">${UI.qty(returned)}</td><td class="text-end">${UI.qty(short)}</td><td class="text-end">${UI.qty(open)}</td>` : ''}<td class="text-end">${UI.money(price)}</td><td class="text-end fw-semibold">${UI.money(line)}</td></tr>`;
          }).join('') || `<tr><td colspan="${colCount}" class="text-muted text-center py-4">No items on this document.</td></tr>`}</tbody>
      </table>
    </div>
      <div class="pi-sheet-foot">
        <div class="text-muted small">${d.notes && !String(d.notes).startsWith('IMPORT|') ? UI.esc(d.notes) : ''}</div>
        <div class="pi-totals">
          <div><span>Order total</span><strong>${UI.money(orderTotal)}</strong></div>
          <div><span>Discount</span><strong>${UI.money(discount)}</strong></div>
          ${kind === 'orders' && returnedValue > 0.0001 ? `<div><span>Returns (stock + AP)</span><strong class="text-danger">−${UI.money(returnedValue)}</strong></div>` : ''}
          <div class="pi-grand"><span>${kind === 'orders' && returnedValue > 0.0001 ? 'Net payable' : 'Grand total'}</span><strong>${UI.money(grand)}</strong></div>
          ${kind === 'orders' ? `<div class="small text-muted mt-2" style="max-width:280px;text-align:right">
            Increase stock = inventory only (bill was set on Approve).<br>
            Decrease stock = inventory down + supplier AP credit.
          </div>` : ''}
        </div>
      </div>
    </div>`;
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    if (kind === 'orders' && b.dataset.a === 'receive') {
      await receivePoQty(d);
      return;
    }
    if (kind === 'orders' && b.dataset.a === 'close-shortage') {
      await closePoShortage(d);
      return;
    }
    if (kind === 'orders' && b.dataset.a === 'return-stock') {
      await returnPoQty(d);
      return;
    }
    const ok = await UI.confirmApi({
      title: b.textContent.trim() + '?',
      text: hints[b.dataset.a] || 'This action cannot be easily undone.',
      confirmText: b.textContent.trim(),
      danger: b.dataset.a === 'void' || b.dataset.a === 'return-stock',
      success: (kind === 'orders' && b.dataset.a === 'approve')
        ? 'Stock received and supplier bill posted to AP'
        : 'Updated',
      request: () => AppAPI.post('/purchases/' + kind + '/' + id + '/' + b.dataset.a, {}),
    });
    if (ok) ERP.route();
  });
  document.getElementById('docPrint')?.addEventListener('click', () => printPurchaseDoc(kind, id));
  document.getElementById('docEdit')?.addEventListener('click', () => editPurchaseDoc(kind, id));
  document.getElementById('docRemove')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({
      title: 'Remove this document?',
      text: 'Only a draft can be removed. This cannot be undone.',
      confirmText: 'Remove',
      danger: true,
      success: 'Removed',
      request: () => AppAPI.post('/purchases/' + kind + '/' + id + '/delete', {}),
    });
    if (ok) location.hash = '#/purchases/' + kind;
  });
};

function docLineModalHtml({ partyLabel, partyName, partyRows, products, priceName = 'unit_price', priceLabel = 'Price', priceRequired = false }) {
  return `
    <div class="erp-field">
      <label class="form-label">${UI.esc(partyLabel)}</label>
      <select name="${partyName}" class="form-select" required>${UI.selectOptions(partyRows, 'id', 'name')}</select>
    </div>
    <div class="erp-field">
      <label class="form-label">Product</label>
      <select name="product_id" class="form-select" required>${UI.selectOptions(products, 'id', 'name')}</select>
    </div>
    <div class="row g-2">
      <div class="col-6">
        <label class="form-label">Qty</label>
        <input name="quantity" type="number" min="0.0001" step="0.0001" class="form-control" required placeholder="0">
      </div>
      <div class="col-6">
        <label class="form-label">${UI.esc(priceLabel)}</label>
        <input name="${priceName}" type="number" min="0" step="0.01" class="form-control" ${priceRequired ? 'required' : ''} placeholder="0.00">
      </div>
    </div>`;
}

async function lineDocForm(title, extras, submit) {
  const [products] = extras;
  await UI.modalForm(title, `
    ${extras.html || ''}
    <div class="erp-field">
      <label class="form-label">Product</label>
      <select name="product_id" class="form-select" required>${UI.selectOptions(products, 'id', 'name')}</select>
    </div>
    <div class="erp-field">
      <label class="form-label">Qty</label>
      <input name="quantity" type="number" min="0.0001" step="0.0001" class="form-control" required placeholder="0">
    </div>`, async (d) => {
    const p = products.find((x) => String(x.id) === String(d.product_id));
    await submit(d, p);
  }, { size: 'erp-modal-sm' });
}

Pages.prForm = async function (existing) {
  await purchaseInvoiceForm({
    title: existing ? 'Edit purchase request' : 'Purchase request',
    submitText: existing ? 'Save changes' : 'Save request',
    endpoint: existing ? '/purchases/requests/' + existing.id + '/update' : '/purchases/requests',
    success: existing ? 'Request updated' : 'PR created',
    hash: '#/purchases/requests',
    hasSupplier: false,
    hasPrice: false,
    hasDiscount: false,
    existing,
    openSaved: true,
  });
};

Pages.poForm = async function (existing) {
  await purchaseInvoiceForm({
    title: existing ? 'Edit purchase order' : 'Purchase order',
    submitText: existing ? 'Save changes' : 'Save order',
    endpoint: existing ? '/purchases/orders/' + existing.id + '/update' : '/purchases/orders',
    success: existing ? 'Order updated' : 'Order saved. Approve it, then increase or decrease stock.',
    hash: '#/purchases/orders',
    openSaved: true,
    needLocation: true,
    existing,
  });
};

Pages.grnForm = async function () {
  const pos = (await AppAPI.get('/purchases/orders?status=approved')).data.rows;
  const extra = (await AppAPI.get('/purchases/orders?status=partial')).data.rows;
  const all = [...pos, ...extra];
  const el = await UI.modalForm('Goods receipt', `
    <div class="erp-field">
      <label class="form-label">Purchase order</label>
      <select name="purchase_order_id" class="form-select" required>
        <option value="">Search PO…</option>
        ${all.map((p) => `<option value="${p.id}" data-sub="${UI.esc(p.supplier_name || p.status || '')}">${UI.esc(p.po_no)}${p.total_amount ? ' · ' + UI.money(p.total_amount) : ''}</option>`).join('')}
      </select>
    </div>
    <div id="grnPreview" class="pi-grn-preview text-muted small">Select a purchase order to load its products.</div>`, async (d) => {
    const po = (await AppAPI.get('/purchases/orders/' + d.purchase_order_id)).data;
    const items = (po.items || []).map((i, idx) => {
      const left = poLineOpen(i);
      const qty = Number(d['recv_' + idx] ?? left);
      return {
        purchase_order_item_id: i.id,
        quantity: qty,
        unit_id: i.unit_id,
        unit_cost: i.unit_cost,
      };
    }).filter((i) => i.quantity > 0);
    if (!items.length) throw new Error('Enter a quantity to receive.');
    if (!items.length) throw new Error('Nothing left to receive on this PO.');
    await AppAPI.post('/purchases/receipts', { purchase_order_id: po.id, items });
    UI.toast('GRN drafted — post it to increase stock');
    location.hash = '#/purchases/receipts';
  }, { size: 'erp-modal-sm' });
  const sel = el.querySelector('[name=purchase_order_id]');
  const preview = el.querySelector('#grnPreview');
  const showPo = async () => {
    if (!sel.value) { preview.innerHTML = 'Select a purchase order to load its products.'; preview.classList.add('text-muted'); return; }
    try {
      const po = (await AppAPI.get('/purchases/orders/' + sel.value)).data;
      const rows = (po.items || []).map((i, idx) => {
        const left = poLineOpen(i);
        return `<tr>
          <td>${UI.esc(i.product_name)}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(i.qty_received || 0)}</td>
          <td class="text-end">${UI.qty(left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="recv_${idx}" type="number" min="0" max="${left}" step="0.0001" value="${left > 0 ? left : 0}" ${left <= 0 ? 'disabled' : ''}></td>
        </tr>`;
      }).join('');
      preview.classList.remove('text-muted');
      preview.innerHTML = `<div class="fw-semibold mb-1">${UI.esc(po.supplier_name || 'Supplier')} · ${UI.badge(po.status)}</div>
        <table class="table table-sm mb-0"><thead><tr><th>Item name</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Left</th><th class="text-end">Receive now</th></tr></thead><tbody>${rows}</tbody></table>`;
    } catch (err) {
      preview.textContent = err.message || 'Could not load PO.';
    }
  };
  sel.addEventListener('change', showPo);
  if (window.jQuery) $(sel).on('select2:select', showPo);
};

Pages.piForm = async function (existing) {
  let pos = [];
  try {
    pos = (await AppAPI.get('/purchases/orders?status_in=draft,pending,approved,partial,received,posted&unbilled=1&per_page=100')).data.rows || [];
  } catch { pos = []; }
  await purchaseInvoiceForm({
    title: existing ? 'Edit purchase invoice' : 'Purchase invoice',
    submitText: existing ? 'Save changes' : 'Save invoice',
    endpoint: existing ? '/purchases/invoices/' + existing.id + '/update' : '/purchases/invoices',
    success: existing ? 'Invoice updated' : 'Invoice drafted',
    hash: '#/purchases/invoices',
    openSaved: true,
    fromPo: true,
    purchaseOrders: pos,
    existing,
    extraFields: `
      <div class="col-md-4">
        <label class="form-label">Supplier invoice no.</label>
        <input name="supplier_invoice_no" class="form-control" placeholder="From the supplier bill">
      </div>
      <div class="col-md-4">
        <label class="form-label">Due date</label>
        <input name="due_date" type="date" class="form-control" value="${UI.esc(existing?.due_date ? String(existing.due_date).slice(0, 10) : UI.plusDays(7))}">
      </div>`,
  });
};

Pages.pretForm = async function (existing) {
  await purchaseInvoiceForm({
    title: existing ? 'Edit purchase return' : 'Purchase return',
    submitText: existing ? 'Save changes' : 'Save return',
    endpoint: existing ? '/purchases/returns/' + existing.id + '/update' : '/purchases/returns',
    success: existing ? 'Return updated' : 'Return drafted',
    hash: '#/purchases/returns',
    needLocation: true,
    existing,
    openSaved: true,
  });
};

async function purchaseInvoiceForm(opts) {
  const ctx = ERP.session?.context || {};
  const branchId = Number(ctx.branch_id || 0);
  const locationId = Number(ctx.location_id || 0);
  if (!branchId) {
    UI.error(new Error('Select a branch in the header before creating a purchase.'));
    return;
  }
  if (opts.needLocation && !locationId) {
    UI.error(new Error('Select a store in the header before creating this document.'));
    return;
  }
  const hasSupplier = opts.hasSupplier !== false;
  const hasPrice = opts.hasPrice !== false;
  const hasDiscount = opts.hasDiscount !== false;
  const today = new Date().toISOString().slice(0, 10);
  const items = [];
  // One extra column for the front-end-only "No." (no DB/API change).
  const colSpan = hasPrice ? 6 : 4;
  let products = [];
  let suppliers = [];
  try {
    const reqs = [AppAPI.get('/products/lookup')];
    if (hasSupplier) reqs.push(AppAPI.get('/lookups/suppliers'));
    const [medsRes, supsRes] = await Promise.all(reqs);
    products = UI.rowsFrom(medsRes);
    if (supsRes) suppliers = UI.rowsFrom(supsRes);
  } catch (err) {
    UI.error(err);
    return;
  }
  const productOptions = UI.productSelectOptions(products, 'cost');
  const supplierOptions = '<option value=""></option>' + suppliers.map((r) => {
    const tel = r.phone || r.telephone || r.mobile || '';
    return `<option value="${UI.esc(r.id)}" data-sub="${UI.esc(tel)}">${UI.esc(r.name)}</option>`;
  }).join('');
  const existing = opts.existing || null;
  const poRows = opts.purchaseOrders || [];
  const existingPoId = existing?.purchase_order_id || '';
  const poOptions = '<option value="">Select a purchase order…</option>' + poRows.map((p) => {
    const sub = [p.supplier_name, p.status, p.total_amount != null ? UI.money(p.total_amount) : ''].filter(Boolean).join(' · ');
    return `<option value="${UI.esc(p.id)}" data-sub="${UI.esc(sub)}"${String(p.id) === String(existingPoId) ? ' selected' : ''}>${UI.esc(p.po_no)}</option>`;
  }).join('');
  const emptyLineText = opts.fromPo
    ? 'Select a purchase order to load products, or add a line below.'
    : 'Search any product and click Add.';
  const el = await UI.modalForm(opts.title, `
    <div id="piFormAlert" class="alert alert-danger d-none d-flex align-items-center" role="alert"></div>
    <div class="row g-2 mb-2">
      ${opts.fromPo ? `<div class="col-12">
        <label class="form-label">Purchase order</label>
        <select id="piPo" name="purchase_order_id" class="form-select lookup-skip"${(!existing && poRows.length) ? ' required' : ''}>${poOptions}</select>
        <div class="form-text">Only orders not yet billed (or whose invoice was voided). Supplier and products fill from the order.</div>
      </div>` : ''}
      ${hasSupplier ? `<div class="col-md-5">
        <label class="form-label">Supplier</label>
        <div class="lookup-row">
          <select id="piSupplier" name="supplier_id" class="form-select lookup-skip" data-selection-sub="1" required placeholder="Search supplier…">${supplierOptions}</select>
          <button type="button" class="btn btn-outline-primary lookup-add" id="piNewSupplier" data-lookup="supplier" data-bound="1" title="Add new"><i class="bi bi-plus-lg"></i> New</button>
        </div>
      </div>` : ''}
      <div class="col-md-3">
        <label class="form-label">Date</label>
        <input name="date" type="date" class="form-control" value="${today}" required>
      </div>
      <div class="col-md-2">
        <label class="form-label">Status</label>
        <input class="form-control" value="Draft" disabled>
      </div>
      ${opts.extraFields || ''}
    </div>
    <div class="quote-panel">
      <div class="quote-panel-head">Add products</div>
      <div class="pi-composer ${hasPrice ? '' : 'pi-composer-qty'}">
        <div>
          <label class="form-label">Item name</label>
          <div class="lookup-row">
            <select id="piProduct" class="form-select lookup-skip" placeholder="Search all products…">${productOptions}</select>
            <button type="button" class="btn btn-outline-primary lookup-add" id="piNewProduct" data-lookup="product" data-bound="1" title="Add new"><i class="bi bi-plus-lg"></i> New</button>
          </div>
        </div>
        <div>
          <label class="form-label">Qty</label>
          <input id="piQty" class="form-control" type="number" min="0.0001" step="0.0001" value="1">
        </div>
        ${hasPrice ? `<div>
          <label class="form-label">Price</label>
          <input id="piPrice" class="form-control" type="number" min="0" step="0.01" value="0.00">
        </div>` : ''}
        <div class="quote-composer-add">
          <label class="form-label d-none d-md-block">&nbsp;</label>
          <button type="button" class="btn btn-success" id="piAddItem"><i class="bi bi-plus-lg"></i> Add</button>
        </div>
      </div>
      <div id="piItemAlert" class="alert alert-warning d-none mx-3 mb-2 py-2" role="alert"></div>
      <div class="quote-lines">
        <table class="table table-sm align-middle mb-0">
          <thead>
            <tr>
              <th class="text-muted" style="width:3rem">No.</th>
              <th>Item name</th>
              <th class="text-end">Qty</th>
              ${hasPrice ? '<th class="text-end">Price</th><th class="text-end">Total</th>' : ''}
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody id="piItems">
            <tr class="quote-empty"><td colspan="${colSpan}" class="text-muted text-center">${emptyLineText}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="quote-foot">
        <div class="quote-notes">
          <label class="form-label">Notes</label>
          <textarea name="notes" class="form-control" rows="1" placeholder="Optional"></textarea>
        </div>
        ${hasPrice ? `<div class="quote-totals">
          <div>Subtotal <span class="fw-semibold text-body" id="piSub">0.00</span></div>
          ${hasDiscount ? `<div class="pi-disc-row">Discount <input id="piDiscount" name="discount_amount" type="number" min="0" step="0.01" class="form-control form-control-sm" value="0"></div>` : '<div>Discount <span class="fw-semibold text-body">0.00</span></div>'}
          <div class="quote-grand">Grand total <span class="fw-bold" id="piGrand">0.00</span></div>
        </div>` : ''}
      </div>
    </div>`, async (d) => {
    const alertBox = el.querySelector('#piFormAlert');
    const fail = (msg) => {
      if (alertBox) {
        alertBox.classList.remove('d-none');
        alertBox.innerHTML = `${UI.alertIcon('danger')}<div>${UI.esc(msg)}</div>`;
      }
      throw new Error(msg);
    };
    if (alertBox) alertBox.classList.add('d-none');
    if (hasSupplier && !d.supplier_id) fail('Select a supplier.');
    if (opts.fromPo && poRows.length && !existing && !d.purchase_order_id) fail('Select a purchase order to bill.');
    if (!items.length) fail('Add at least one product.');
    const payload = {
      branch_id: branchId,
      date: d.date || today,
      notes: d.notes || null,
      items: items.map((it) => ({
        product_id: it.product_id,
        unit_id: it.unit_id,
        quantity: it.qty,
        unit_cost: it.price,
        tax_rate: 0,
        discount_amount: 0,
      })),
    };
    if (opts.needLocation) payload.location_id = locationId;
    if (hasSupplier) payload.supplier_id = Number(d.supplier_id);
    if (hasDiscount) payload.discount_amount = Number(d.discount_amount || 0);
    if (d.supplier_invoice_no) payload.supplier_invoice_no = d.supplier_invoice_no;
    if (d.due_date) payload.due_date = d.due_date;
    if (d.purchase_order_id) payload.purchase_order_id = Number(d.purchase_order_id);
    try {
      const saved = await AppAPI.post(opts.endpoint, payload);
      const id = saved.data?.id;
      UI.toast(opts.success);
      location.hash = (opts.openSaved && id) ? (opts.hash.replace(/\/$/, '') + '/' + id) : opts.hash;
      return;
    } catch (err) {
      fail(err?.message || 'Unable to save purchase.');
    }
  }, { size: 'modal-xl erp-modal-doc', submitText: opts.submitText });

  const totals = () => {
    const sub = items.reduce((s, it) => s + Number(it.qty) * Number(it.price || 0), 0);
    const disc = hasDiscount ? Number(el.querySelector('#piDiscount')?.value || 0) : 0;
    const grand = Math.max(0, sub - disc);
    const subEl = el.querySelector('#piSub');
    const grandEl = el.querySelector('#piGrand');
    if (subEl) subEl.textContent = UI.money(sub);
    if (grandEl) grandEl.textContent = UI.money(grand);
    return { sub, disc, grand };
  };
  const renderItems = () => {
    const tb = el.querySelector('#piItems');
    if (!items.length) {
      tb.innerHTML = `<tr class="quote-empty"><td colspan="${colSpan}" class="text-muted text-center">${emptyLineText}</td></tr>`;
    } else {
      tb.innerHTML = items.map((it, i) => `<tr>
        <td class="text-muted">${i + 1}</td>
        <td>${UI.esc(it.name)}${it.sku ? ` <span class="text-muted small">${UI.esc(it.sku)}</span>` : ''}</td>
        <td class="text-end">${UI.qty(it.qty)}</td>
        ${hasPrice ? `<td class="text-end">${UI.money(it.price)}</td><td class="text-end fw-semibold">${UI.money(it.qty * it.price)}</td>` : ''}
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-secondary" data-piedit="${i}" title="Edit"><i class="bi bi-pencil"></i></button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-pidel="${i}" title="Remove"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`).join('');
    }
    totals();
    tb.querySelectorAll('[data-piedit]').forEach((btn) => {
      btn.onclick = () => {
        const it = items.splice(Number(btn.dataset.piedit), 1)[0];
        if (!it) return;
        fillProduct(it);
        el.querySelector('#piQty').value = it.qty;
        if (hasPrice) el.querySelector('#piPrice').value = UI.moneyInput(it.price);
        renderItems();
      };
    });
    tb.querySelectorAll('[data-pidel]').forEach((btn) => {
      btn.onclick = () => { items.splice(Number(btn.dataset.pidel), 1); renderItems(); };
    });
  };
  const itemAlert = (msg) => {
    const box = el.querySelector('#piItemAlert');
    if (!msg) { box.classList.add('d-none'); box.textContent = ''; return; }
    box.classList.remove('d-none');
    box.textContent = msg;
  };
  const fillProduct = (p) => {
    const sel = el.querySelector('#piProduct');
    const id = String(p.product_id || p.id);
    if (!sel) return;
    if (!Array.from(sel.options).some((o) => o.value === id)) {
      const opt = new Option(p.name || ('#' + id), id, true, true);
      const sub = [p.sku, p.barcode, p.cost_price != null && p.cost_price !== '' ? UI.money(p.cost_price) : ''].filter(Boolean).join(' · ');
      opt.setAttribute('data-sub', sub);
      opt.dataset.unitId = p.unit_id || '';
      opt.dataset.sku = p.sku || '';
      opt.dataset.barcode = p.barcode || '';
      opt.dataset.cost = UI.moneyInput(p.cost_price ?? 0);
      sel.appendChild(opt);
    }
    sel.dataset.unitId = p.unit_id || sel.selectedOptions[0]?.dataset.unitId || '';
    sel.dataset.sku = p.sku || '';
    sel.dataset.name = p.name || '';
    if (window.jQuery && $(sel).data('select2')) $(sel).val(id).trigger('change');
    else sel.value = id;
    if (hasPrice && (p.cost_price != null || p.price != null)) {
      el.querySelector('#piPrice').value = UI.moneyInput(p.cost_price != null ? p.cost_price : p.price);
    } else if (hasPrice && sel.selectedOptions[0]?.dataset.cost) {
      el.querySelector('#piPrice').value = UI.moneyInput(sel.selectedOptions[0].dataset.cost);
    }
  };
  const addItem = async () => {
    itemAlert('');
    const sel = el.querySelector('#piProduct');
    const productId = sel.value;
    if (!productId) { itemAlert('Search and select a product.'); return; }
    const qty = Number(el.querySelector('#piQty').value);
    const price = hasPrice ? Number(el.querySelector('#piPrice').value) : 0;
    if (!(qty > 0)) { itemAlert('Quantity must be greater than zero.'); return; }
    if (hasPrice && (price < 0 || Number.isNaN(price))) { itemAlert('Price cannot be negative.'); return; }
    let p;
    try {
      p = (await AppAPI.get('/products/' + productId)).data;
    } catch (err) {
      itemAlert(err.message || 'Could not load product.');
      return;
    }
    const found = items.find((it) => String(it.product_id) === String(p.id) && (!hasPrice || Number(it.price) === Number(price)));
    if (found) found.qty = Number(found.qty) + qty;
    else {
      items.push({
        product_id: Number(p.id),
        unit_id: Number(p.unit_id || sel.dataset.unitId || sel.selectedOptions[0]?.dataset.unitId || 0),
        name: p.name,
        sku: p.sku || '',
        qty,
        price,
      });
    }
    if (window.jQuery && $(sel).data('select2')) $(sel).val(null).trigger('change');
    else sel.value = '';
    el.querySelector('#piQty').value = '1';
    if (hasPrice) el.querySelector('#piPrice').value = '0.00';
    renderItems();
  };

  const prodSel = el.querySelector('#piProduct');
  const supSel = hasSupplier ? el.querySelector('#piSupplier') : null;
  const bindPiLookups = () => {
    UI.initSelect2(prodSel);
    if (window.jQuery) {
      $(prodSel).off('select2:select.pi').on('select2:select.pi', (e) => {
        const opt = prodSel.selectedOptions[0];
        const d = e.params.data || {};
        prodSel.dataset.unitId = opt?.dataset.unitId || d.unit_id || '';
        prodSel.dataset.sku = opt?.dataset.sku || d.sku || '';
        prodSel.dataset.barcode = opt?.dataset.barcode || d.barcode || '';
        prodSel.dataset.name = d.text || d.name || opt?.text || '';
        if (hasPrice && opt?.dataset.cost) el.querySelector('#piPrice').value = UI.moneyInput(opt.dataset.cost);
      });
    }
    if (supSel) UI.initSelect2(supSel);
    if (poSel) {
      UI.initSelect2(poSel);
      if (window.jQuery) $(poSel).off('select2:select.pi').on('select2:select.pi', onPo);
    }
  };
  if (hasSupplier) {
    const newSup = el.querySelector('#piNewSupplier');
    newSup?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.jQuery) {
        try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
      }
    });
    newSup.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      UI.quickAdd('supplier', supSel);
    };
  }
  el.querySelector('#piNewProduct').addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (window.jQuery) {
      try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
    }
  });
  el.querySelector('#piNewProduct').onclick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const row = await UI.quickAdd('product');
    if (row?.id) fillProduct(row);
  };
  el.querySelector('#piAddItem').onclick = () => addItem();
  el.querySelector('#piDiscount')?.addEventListener('input', totals);
  el.querySelector('#piDiscount')?.addEventListener('change', totals);
  el.querySelector('#piDiscount')?.addEventListener('keyup', totals);
  ['piQty', 'piPrice'].forEach((id) => {
    el.querySelector('#' + id)?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); addItem(); }
    });
  });
  const applyDocLines = (doc) => {
    items.length = 0;
    (doc.items || []).forEach((i) => {
      items.push({
        product_id: Number(i.product_id),
        unit_id: Number(i.unit_id || 0),
        name: i.product_name || i.name || '',
        sku: i.sku || '',
        qty: Number(i.quantity || 0),
        price: Number(i.unit_cost ?? i.unit_price ?? 0),
      });
    });
    renderItems();
  };
  const setSupplier = (id) => {
    const sel = el.querySelector('#piSupplier');
    if (!sel || id == null || id === '') return;
    const val = String(id);
    if (window.jQuery && $(sel).data('select2')) $(sel).val(val).trigger('change');
    else sel.value = val;
  };
  const loadPo = async (poId, { fillNotes = false } = {}) => {
    if (!poId) return;
    const po = (await AppAPI.get('/purchases/orders/' + poId)).data;
    setSupplier(po.supplier_id);
    applyDocLines(po);
    if (hasDiscount) {
      const disc = el.querySelector('#piDiscount');
      if (disc) disc.value = po.discount_amount || 0;
    }
    if (fillNotes) {
      const notes = el.querySelector('[name=notes]');
      if (notes && po.notes) notes.value = po.notes;
    }
    totals();
  };
  const poSel = el.querySelector('#piPo');
  const onPo = () => {
    if (!poSel?.value) return;
    loadPo(poSel.value, { fillNotes: !existing }).catch((err) => UI.error(err));
  };
  poSel?.addEventListener('change', onPo);
  UI.whenModalShown(el, bindPiLookups);
  if (existing) {
    const dateEl = el.querySelector('[name=date]');
    if (dateEl) dateEl.value = existing.invoice_date || existing.po_date || existing.request_date || existing.return_date || today;
    const notes = el.querySelector('[name=notes]');
    if (notes && existing.notes) notes.value = existing.notes;
    const invNo = el.querySelector('[name=supplier_invoice_no]');
    if (invNo && existing.supplier_invoice_no) invNo.value = existing.supplier_invoice_no;
    const due = el.querySelector('[name=due_date]');
    if (due) {
      if (existing.due_date) due.value = String(existing.due_date).slice(0, 10);
      else if (!due.value) due.value = UI.plusDays(7);
    }
    if (hasDiscount) {
      const disc = el.querySelector('#piDiscount');
      if (disc) disc.value = existing.discount_amount || 0;
    }
    setSupplier(existing.supplier_id);
    applyDocLines(existing);
  }
}

Pages.sales = async function (parts) {
  const allTabs = [['quotations', 'Quotations'], ['invoices', 'Invoices'], ['returns', 'Returns']];
  let requested = parts[0] || 'invoices';
  if (!parts[1] && ['orders', 'deliveries'].includes(requested)) {
    history.replaceState(null, '', location.pathname + location.search + '#/sales/invoices');
    requested = 'invoices';
  }
  if (parts[1]) {
    if (!ERP.canTab('sales', requested)) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'This sales tab is not assigned to your account.');
      return;
    }
    return Pages.salesDoc(requested, parts[1]);
  }
  const resolved = ERP.resolveTab('sales', allTabs, requested, '#/sales/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Sales tabs assigned to this account.');
    return;
  }
  const map = {
    quotations: { list: '/sales/quotations', title: 'Quotations', newLabel: 'New quote', headers: ['No', 'Date', 'Patient', 'Status', 'Total'], keys: ['id', 'quotation_date', 'customer_name', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.quotation_no, { href: '#/sales/quotations/' + r.id }), UI.date(r.quotation_date), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.quoteForm(), open: (id) => location.hash = '#/sales/quotations/' + id },
    orders: { list: '/sales/orders', title: 'Sales orders', newLabel: 'New SO', headers: ['No', 'Date', 'Patient', 'Status', 'Total'], keys: ['id', 'so_date', 'customer_name', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.so_no, { href: '#/sales/orders/' + r.id }), UI.date(r.so_date), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.soForm(), open: (id) => location.hash = '#/sales/orders/' + id },
    deliveries: { list: '/sales/deliveries', title: 'Deliveries', newLabel: 'New delivery', headers: ['No', 'Date', 'Status'], keys: ['id', 'delivery_date', 'status'], cells: (r) => [UI.idLink(r.delivery_no, { href: '#/sales/deliveries/' + r.id }), UI.date(r.delivery_date), UI.badge(r.status)], create: () => Pages.dnForm(), open: (id) => location.hash = '#/sales/deliveries/' + id },
    invoices: { list: '/sales/invoices', title: 'Sales invoices', newLabel: 'New invoice', headers: ['No', 'Date', 'Patient', 'Status', 'Total', 'Paid'], keys: ['id', 'invoice_date', 'customer_name', 'status', 'total_amount', 'paid_amount'], cells: (r) => [
      UI.idLink(r.invoice_no, { href: '#/sales/invoices/' + r.id }),
      UI.date(r.invoice_date),
      UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }),
      DT.moneyStatus(r.status, r),
      UI.money(r.total_amount),
      UI.money(r.paid_amount),
    ], create: () => Pages.siForm(), open: (id) => location.hash = '#/sales/invoices/' + id },
    returns: { list: '/sales/returns', title: 'Sales returns', newLabel: 'New return', headers: ['No', 'Date', 'Patient', 'Status', 'Total'], keys: ['id', 'return_date', 'customer_name', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.return_no, { href: '#/sales/returns/' + r.id }), UI.date(r.return_date), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.sretForm(), open: (id) => location.hash = '#/sales/returns/' + id },
  };
  const cfg = map[tab];
  const statusOpts = {
    quotations: [['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['converted', 'Converted'], ['cancelled', 'Cancelled']],
    orders: [['draft', 'Draft'], ['confirmed', 'Confirmed'], ['partial', 'Partial'], ['fulfilled', 'Fulfilled'], ['cancelled', 'Cancelled']],
    deliveries: [['draft', 'Draft'], ['posted', 'Posted']],
    invoices: [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']],
    returns: [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']],
  }[tab] || [];
  const moneyTab = tab === 'invoices' || tab === 'orders' || tab === 'quotations' || tab === 'returns';
  const pharmLink = tab === 'invoices' && ERP.can('pharmacy.view')
    ? '<a class="btn btn-outline-success btn-sm" href="#/pharmacy"><i class="bi bi-capsule me-1"></i>Pharmacy dispense</a>'
    : '';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Sales',
      subtitle: tab === 'invoices' ? 'Invoices from POS, pharmacy dispensing, and manual billing' : cfg.title,
      actions: `${pharmLink}${ERP.canTabAction('sales', tab, 'insert')
        ? `<button class="btn btn-primary btn-sm" id="nd"><i class="bi bi-plus-lg"></i> ${cfg.newLabel}</button>`
        : ''}`,
    })}
    ${tabs.length > 1 ? UI.pills(tabs, tab, '#/sales/') : ''}
    ${UI.docListFilters({ statuses: statusOpts, prefix: 'sal', money: moneyTab, summary: false })}
    <div class="table-shell"><table id="docTable" class="table table-hover w-100"></table></div>`;
  const snd = document.getElementById('nd');
  if (snd) snd.onclick = cfg.create;
  let salFilter = null;
  const salDt = DT.server('#docTable', {
    url: cfg.list,
    buttons: true,
    ordering: true,
    order: [[0, 'desc']],
    searchPlaceholder: 'Search number or patient…',
    columns: [
      ...cfg.headers.map((h, i) => ({ title: h, data: cfg.keys[i], name: cfg.keys[i], defaultContent: '', render: (_, __, row) => cfg.cells(row)[i] })),
      DT.actionCol((r) => DT.rowActions(r, [
        { act: 'view', title: 'Open', icon: 'bi-eye' },
        ...(tab === 'invoices' ? [{ act: 'print', title: 'Print', icon: 'bi-printer' }] : []),
      ])),
    ],
    on: {
      view: (r) => cfg.open(r.id),
      print: async (r) => {
        const pr = await AppAPI.get('/sales/invoices/' + r.id + '/print');
        UI.printInvoiceDoc({ ...pr.data, docModule: 'sales', docKind: 'invoices', docId: r.id });
      },
    },
  });
  salFilter = UI.bindDocListFilters(salDt, {
    prefix: 'sal',
    money: moneyTab,
    labels: tab === 'invoices' ? { posted: 'Unpaid' } : {},
  });
};

Pages.salesDoc = async function (kind, id) {
  const d = (await AppAPI.get('/sales/' + kind + '/' + id)).data;
  const no = d.quotation_no || d.so_no || d.delivery_no || d.invoice_no || d.return_no;
  const st = String(d.status || '');
  const posted = ['posted', 'paid', 'partial'].includes(st);
  const lineErrKey = 'erp_sales_line_err';
  const readLineErr = () => {
    try {
      const raw = sessionStorage.getItem(lineErrKey);
      if (!raw) return null;
      const info = JSON.parse(raw);
      if (String(info.kind) !== String(kind) || String(info.id) !== String(id)) return null;
      return info;
    } catch { return null; }
  };
  const writeLineErr = (err) => {
    const errors = err?.payload?.errors || {};
    const productId = errors.product_id != null ? Number(errors.product_id) : null;
    const info = {
      kind,
      id: String(id),
      product_id: productId,
      product_name: errors.product_name || '',
      line: errors.line || null,
      message: UI.cleanMessage(err?.message || err) || 'Line error',
    };
    sessionStorage.setItem(lineErrKey, JSON.stringify(info));
    return info;
  };
  const clearLineErr = () => {
    try {
      const raw = sessionStorage.getItem(lineErrKey);
      if (!raw) return;
      const info = JSON.parse(raw);
      if (String(info.kind) === String(kind) && String(info.id) === String(id)) {
        sessionStorage.removeItem(lineErrKey);
      }
    } catch { sessionStorage.removeItem(lineErrKey); }
  };
  const paintLineErr = (info) => {
    const box = document.getElementById('docLineErr');
    const rows = document.querySelectorAll('#docLinesBody tr[data-product-id]');
    rows.forEach((tr) => tr.classList.remove('row-error'));
    if (!info) {
      if (box) { box.classList.add('d-none'); box.innerHTML = ''; }
      return;
    }
    if (box) {
      box.classList.remove('d-none');
      const who = info.product_name
        ? `<strong>${UI.esc(info.product_name)}</strong>${info.line ? ` (line ${UI.esc(info.line)})` : ''}: `
        : (info.line ? `Line ${UI.esc(info.line)}: ` : '');
      box.innerHTML = `${UI.alertIcon('danger')}<div>${who}${UI.esc(info.message)}. Click <strong>Edit</strong> to fix this row.</div>`;
    }
    if (info.product_id != null) {
      rows.forEach((tr) => {
        if (String(tr.dataset.productId) === String(info.product_id)) tr.classList.add('row-error');
      });
      document.querySelector('#docLinesBody tr.row-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  const orderActions = [];
  if (kind === 'orders' && st === 'draft') orderActions.push(['reserve', 'Reserve stock', 'btn-primary']);
  if (kind === 'orders' && ['draft', 'reserved', 'partial'].includes(st)) orderActions.push(['cancel', 'Cancel / release', 'btn-outline-danger']);
  const actions = {
    quotations: ['draft', 'sent', 'accepted'].includes(st) ? [['convert', 'Convert to invoice', 'btn-primary']] : [],
    orders: orderActions,
    deliveries: st === 'draft' ? [['post', 'Post (issue stock)', 'btn-success']] : [],
    invoices: posted
      ? [['void', 'Void', 'btn-outline-danger'], ['reverse-draft', 'Reverse to draft', 'btn-outline-primary']]
      : (st === 'void'
        ? [['reverse-draft', 'Reverse to draft', 'btn-outline-primary']]
        : [['post', 'Post credit', 'btn-primary'], ['postcash', 'Post cash', 'btn-success']]),
    returns: st === 'posted'
      ? [['void', 'Void', 'btn-outline-danger'], ['reverse-draft', 'Reverse to draft', 'btn-outline-primary']]
      : (st === 'void'
        ? [['reverse-draft', 'Reverse to draft', 'btn-outline-primary']]
        : [['post', 'Post return', 'btn-outline-danger']]),
  }[kind] || [];
  const canUpdate = ERP.canTabAction('sales', kind, 'update');
  const canDelete = ERP.canTabAction('sales', kind, 'delete');
  const draftEdit = kind === 'quotations' ? ['draft', 'sent'].includes(st) : st === 'draft';
  const canEdit = draftEdit && ['quotations', 'orders', 'invoices', 'returns'].includes(kind) && canUpdate;
  const canRemove = draftEdit && canDelete;
  const canPayInv = kind === 'invoices'
    && (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'))
    && ['posted', 'partial', 'unpaid'].includes(st);
  const dueAmt = Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0));
  const payBtn = canPayInv && dueAmt > 0.0001
    ? '<button type="button" class="btn btn-sm btn-success" id="docPay"><i class="bi bi-cash-coin"></i> Receive payment</button>'
    : '';
  const workflowBtns = actions.filter((a) => {
    const isDel = a[0] === 'void' || a[0] === 'cancel';
    return isDel ? canDelete : canUpdate;
  }).map((a) => `<button type="button" class="btn btn-sm ${a[2] || 'btn-primary'}" data-a="${a[0]}">${a[1]}</button>`).join('');
  const printBtn = kind === 'invoices'
    ? '<button type="button" class="btn btn-sm btn-outline-secondary" id="printInv"><i class="bi bi-printer"></i> Print</button>'
    : '';
  const kindTitle = { quotations: 'Quotation', orders: 'Sales order', deliveries: 'Delivery', invoices: 'Sales invoice', returns: 'Sales return' }[kind] || 'Sales document';
  const date = d.invoice_date || d.quotation_date || d.so_date || d.delivery_date || d.return_date || '';
  const items = d.items || [];
  const subtotal = Number(d.subtotal != null ? d.subtotal : items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_price || 0), 0));
  const discount = Number(d.discount_amount || 0);
  const grand = Number(d.total_amount != null ? d.total_amount : (subtotal - discount));
  const statusHtml = kind === 'invoices' ? DT.moneyStatus(d.status, d) : UI.badge(d.status);
  const savedErr = readLineErr();
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(no),
      subtitle: kindTitle,
      back: '#/sales/' + kind,
      actions: [
        payBtn,
        workflowBtns,
        canEdit ? '<button type="button" class="btn btn-sm btn-outline-primary" id="docEdit"><i class="bi bi-pencil"></i> Edit</button>' : '',
        canRemove ? '<button type="button" class="btn btn-sm btn-outline-danger" id="docRemove"><i class="bi bi-trash"></i> Remove</button>' : '',
        printBtn,
        statusHtml,
      ].filter(Boolean).join(''),
    })}
    <div id="docLineErr" class="alert alert-danger d-flex align-items-start gap-2 ${savedErr ? '' : 'd-none'} mb-3" role="alert"></div>
    <div class="pi-sheet">
      <div class="pi-sheet-head">
        <div>
          <div class="pi-kicker">Patient</div>
          <div class="pi-supplier">${UI.esc(d.customer_name || '—')}</div>
          ${d.customer_phone ? `<div class="text-muted small">${UI.esc(d.customer_phone)}</div>` : ''}
        </div>
        <div class="pi-meta">
          <div><span>Date</span><strong>${UI.date(date)}</strong></div>
          <div><span>Status</span><strong>${statusHtml}</strong></div>
          ${d.invoice_type ? `<div><span>Type</span><strong>${UI.esc(d.invoice_type)}</strong></div>` : ''}
          ${d.due_date ? `<div><span>Due</span><strong>${UI.date(d.due_date)}</strong></div>` : ''}
        </div>
      </div>
      <div class="pi-sheet-lines">
        <table class="table table-hover w-100 mb-0">
          <thead><tr><th class="text-muted" style="width:3rem">No</th><th>Product</th><th>Unit</th><th class="text-end">Qty</th><th class="text-end">Price</th><th class="text-end">Total</th></tr></thead>
          <tbody id="docLinesBody">${items.map((i, n) => `<tr data-product-id="${UI.esc(i.product_id)}"><td class="text-muted">${n + 1}</td><td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}</td><td>${UI.esc(i.unit_name || '—')}</td><td class="text-end">${UI.qty(i.quantity)}</td><td class="text-end">${UI.money(i.unit_price || 0)}</td><td class="text-end fw-semibold">${UI.money(i.line_total || 0)}</td></tr>`).join('') || '<tr><td colspan="6" class="text-muted text-center py-4">No items on this document.</td></tr>'}</tbody>
      </table>
    </div>
      <div class="pi-sheet-foot">
        <div class="text-muted small">${d.notes && !String(d.notes).startsWith('IMPORT|') ? UI.esc(d.notes) : ''}</div>
        <div class="pi-totals">
          <div><span>Subtotal</span><strong>${UI.money(subtotal)}</strong></div>
          <div><span>Discount</span><strong>${UI.money(discount)}</strong></div>
          <div class="pi-grand"><span>Grand total</span><strong>${UI.money(grand)}</strong></div>
          ${d.paid_amount != null ? `<div><span>Paid</span><strong>${UI.money(d.paid_amount)}</strong></div>` : ''}
          ${kind === 'invoices' && dueAmt > 0.0001 ? `<div><span>Due</span><strong>${UI.money(dueAmt)}</strong></div>` : ''}
        </div>
      </div>
    </div>`;
  if (savedErr) paintLineErr(savedErr);
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    const act = b.dataset.a === 'postcash' ? 'post' : b.dataset.a;
    const body = b.dataset.a === 'postcash' ? { cash: true } : (act === 'convert' ? { location_id: ERP.session.context.location_id } : {});
    const ok = await UI.confirmApi({
      title: b.textContent.trim() + '?',
      text: act === 'void'
        ? 'Voids this document: reverses journal, stock and marks it void (cannot edit).'
        : (act === 'reverse-draft'
          ? 'Reverses books/stock if needed and returns this document to draft so you can edit and post again.'
          : (act === 'convert' && kind === 'quotations'
            ? 'Creates a draft sales invoice from this quotation (same patient and lines). You can post it from Invoices.'
            : 'Confirm this sales action.')),
      confirmText: b.textContent.trim(),
      danger: act === 'cancel' || act === 'void',
      success: act === 'convert' && kind === 'quotations' ? 'Draft invoice created' : 'Updated',
      request: () => AppAPI.post('/sales/' + kind + '/' + id + '/' + act, body),
      onFail: (err) => {
        if (act === 'post' || act === 'postcash') paintLineErr(writeLineErr(err));
      },
    });
    if (ok) {
      clearLineErr();
      const invId = ok?.data?.id;
      if (act === 'convert' && kind === 'quotations' && invId) {
        location.hash = '#/sales/invoices/' + invId;
      } else {
        ERP.route();
      }
    }
  });
  document.getElementById('printInv')?.addEventListener('click', async () => {
    const pr = await AppAPI.get('/sales/invoices/' + id + '/print');
    UI.printInvoiceDoc({ ...pr.data, docModule: 'sales', docKind: 'invoices', docId: id });
  });
  document.getElementById('docPay')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    UI.withBusy(btn, () => {
      if (typeof Pages.recordPayment !== 'function') throw new Error('Payment form is not loaded. Refresh the page.');
      return Pages.recordPayment({
        party_type: 'customer',
        customer_id: d.customer_id,
        customer_name: d.customer_name,
        invoice_id: d.id,
        amount: dueAmt,
      });
    }, { busyText: 'Opening...' }).catch(() => {});
  });
  document.getElementById('docEdit')?.addEventListener('click', () => {
    const hint = readLineErr();
    if (hint) d._lineError = hint;
    if (kind === 'invoices') return Pages.siForm(d);
    if (kind === 'quotations') return Pages.quoteForm(d);
    if (kind === 'orders') return Pages.soForm(d);
    if (kind === 'returns') return Pages.sretForm(d);
    UI.toast('This document cannot be edited here', 'warning');
  });
  document.getElementById('docRemove')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({
      title: 'Remove this draft?',
      text: 'This cannot be undone.',
      confirmText: 'Remove',
      danger: true,
      success: 'Removed',
      request: () => AppAPI.post('/sales/' + kind + '/' + id + '/delete', {}),
    });
    if (ok) {
      clearLineErr();
      location.hash = '#/sales/' + kind;
    }
  });
};

Pages.quoteForm = async function (existing) {
  return Pages.salesComposer('quotations', existing);
};

Pages.siForm = async function (existing) {
  return Pages.salesComposer('invoices', existing);
};

Pages.soForm = async function (existing) {
  return Pages.salesComposer('orders', existing);
};

Pages.salesComposer = async function (kind = 'quotations', existing = null) {
  const meta = {
    quotations: { title: existing ? 'Edit quotation' : 'New quotation', submit: existing ? 'Save changes' : 'Save quotation', endpoint: existing ? '/sales/quotations/' + existing.id + '/update' : '/sales/quotations', success: existing ? 'Quotation updated' : 'Quotation created successfully', hash: '#/sales/quotations', extraUntil: true, needStore: false },
    invoices: { title: existing ? 'Edit invoice' : 'New invoice', submit: existing ? 'Save changes' : 'Save invoice', endpoint: existing ? '/sales/invoices/' + existing.id + '/update' : '/sales/invoices', success: existing ? 'Invoice updated' : 'Invoice drafted', hash: '#/sales/invoices', extraUntil: false, needStore: true },
    orders: { title: existing ? 'Edit sales order' : 'New sales order', submit: existing ? 'Save changes' : 'Save order', endpoint: existing ? '/sales/orders/' + existing.id + '/update' : '/sales/orders', success: existing ? 'Order updated' : 'SO created', hash: '#/sales/orders', extraUntil: false, needStore: true },
    returns: { title: existing ? 'Edit return' : 'New sales return', submit: existing ? 'Save changes' : 'Save return', endpoint: existing ? '/sales/returns/' + existing.id + '/update' : '/sales/returns', success: existing ? 'Return updated' : 'Return drafted', hash: '#/sales/returns', extraUntil: false, needStore: true },
  }[kind] || {};
  const ctx = ERP.session?.context || {};
  const branchId = Number(existing?.branch_id || ctx.branch_id || 0);
  const storeId = Number(existing?.location_id || ctx.location_id || 0);
  if (!branchId) {
    UI.error(new Error('Select a branch in the header before creating a document.'));
    return;
  }
  if (meta.needStore && !storeId) {
    UI.error(new Error('Select a store in the header before creating this document.'));
    return;
  }
  const branch = (ERP.session.branches || []).find((b) => String(b.id) === String(branchId));
  const store = (ERP.session.locations || []).find((l) => String(l.id) === String(storeId));
  let customers;
  let products = [];
  let payMethods = { data: { rows: [] } };
  let moneyAccounts = { data: { rows: [] } };
  const canPostInv = kind === 'invoices' && ERP.canTabAction('sales', 'invoices', 'update');
  const canCollectPay = kind === 'invoices' && (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'));
  const showInvPay = kind === 'invoices' && !!existing && String(existing.status || 'draft') === 'draft';
  try {
    const loads = [
      AppAPI.get('/customers?lookup=1'),
      AppAPI.get('/products/lookup'),
    ];
    if (showInvPay) {
      loads.push(AppAPI.get('/payment-methods').catch(() => ({ data: { rows: [] } })));
      loads.push(AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })));
    }
    const res = await Promise.all(loads);
    customers = res[0];
    products = UI.rowsFrom(res[1]);
    if (showInvPay) {
      payMethods = res[2] || payMethods;
      moneyAccounts = res[3] || moneyAccounts;
    }
  } catch (err) {
    UI.error(err);
    return;
  }
  const methodRows = payMethods.data?.rows || payMethods.data || [];
  const moneyRows = moneyAccounts.data?.rows || moneyAccounts.data || [];
  const today = new Date().toISOString().slice(0, 10);
  const docDate = existing?.invoice_date || existing?.quotation_date || existing?.so_date || today;
  const items = [];
  const el = await UI.modalForm(meta.title, `
    <div class="d-flex flex-wrap gap-2 mb-3">
      <span class="badge text-bg-primary"><i class="bi bi-building me-1"></i>${UI.esc(branch?.name || 'Branch #' + branchId)}</span>
      <span class="badge text-bg-secondary"><i class="bi bi-shop me-1"></i>${UI.esc(store?.name || (storeId ? 'Store #' + storeId : 'No store selected'))}</span>
    </div>
    <div id="quoteFormAlert" class="alert alert-danger d-none d-flex align-items-center" role="alert"></div>
    <div class="row g-2 mb-2">
      <div class="col-md-6">
        <label class="form-label" for="quoteCustomer">Patient</label>
        <div class="lookup-row">
          <select id="quoteCustomer" name="customer_id" class="form-select lookup-skip" required placeholder="Search patient…">${UI.selectOptions(customers.data.rows, 'id', 'name', existing?.customer_id)}</select>
          <button type="button" class="btn btn-outline-primary lookup-add" id="quoteNewCustomer" data-lookup="customer" data-bound="1" title="Add new">
            <i class="bi bi-plus-lg"></i> New
          </button>
        </div>
        <div class="invalid-feedback">Select a patient.</div>
      </div>
      <div class="col-md-3">
        <label class="form-label" for="quoteDate">Date</label>
        <input id="quoteDate" name="date" type="date" class="form-control" value="${UI.esc(docDate)}" required>
      </div>
      <div class="col-md-3">
        ${meta.extraUntil ? `<label class="form-label" for="quoteUntil">Valid until</label>
        <input id="quoteUntil" name="valid_until" type="date" class="form-control" value="${UI.esc(existing?.valid_until ? String(existing.valid_until).slice(0, 10) : UI.plusDays(7, docDate))}">` : `<label class="form-label" for="quoteDue">Due date</label>
        <input id="quoteDue" name="due_date" type="date" class="form-control" value="${UI.esc(existing?.due_date ? String(existing.due_date).slice(0, 10) : UI.plusDays(7, docDate))}">`}
      </div>
    </div>
    ${showInvPay ? `${canCollectPay ? `<div class="inv-pay-strip card-soft p-2 mb-2" id="invPayCard">
      <div class="inv-pay-line d-flex flex-wrap align-items-end gap-2">
        <label class="form-check mb-0 inv-pay-check flex-shrink-0">
          <input class="form-check-input" type="checkbox" id="invPaidNow" value="1">
          <span class="form-check-label">Patient paid now</span>
        </label>
        <div id="invPayFields" class="inv-pay-fields d-none flex-grow-1">
          <div class="row g-2 align-items-end">
            <div class="col-auto">
              <div class="btn-group btn-group-sm inv-pay-mode" role="group">
                <input type="radio" class="btn-check" name="invPayMode" id="invPayFull" value="full" checked>
                <label class="btn btn-outline-secondary" for="invPayFull">Full</label>
                <input type="radio" class="btn-check" name="invPayMode" id="invPayPartial" value="partial">
                <label class="btn btn-outline-secondary" for="invPayPartial">Partial</label>
              </div>
            </div>
            <div class="col-6 col-sm-3 col-lg-2">
              <label class="form-label small mb-0" for="invPayAmt">Received</label>
              <input id="invPayAmt" class="form-control form-control-sm" type="number" min="0" step="0.01" value="0.00">
            </div>
            <div class="col-6 col-sm-3 col-lg-2">
              <label class="form-label small mb-0" for="invPayAr">On account (AR)</label>
              <input id="invPayAr" class="form-control form-control-sm" type="text" readonly tabindex="-1">
            </div>
            <div class="col-sm-6 col-lg-4">
              <label class="form-label small mb-0" for="invMoneyAcct">Receive into</label>
              <select id="invMoneyAcct" class="form-select form-select-sm lookup-skip">
                <option value="">Cash / bank / wallet…</option>
                ${moneyRows.map((a) => `<option value="${a.id}">${UI.esc(a.name)}${a.account_type ? ' · ' + UI.esc(a.account_type) : ''}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
      </div>
      <div class="small text-muted mt-1" id="invPayLine">Total <strong id="invPayGrand">0.00</strong> · Received <strong id="invPayNow">0.00</strong> · AR <strong id="invPayDue">0.00</strong></div>
      <select id="invPayMethod" class="d-none lookup-skip">${methodRows.map((m, i) => `<option value="${m.id}" ${i === 0 ? 'selected' : ''}>${UI.esc(m.name)}</option>`).join('')}</select>
    </div>` : ''}` : ''}
    <div class="quote-panel">
      <div class="quote-panel-head">Add products</div>
      <div class="quote-composer quote-composer-sale">
        <div>
          <label class="form-label" for="quoteProduct">Product</label>
          <div class="lookup-row">
            <select id="quoteProduct" class="form-select lookup-skip" placeholder="Search all products…">${UI.productSelectOptions(products, 'sale')}</select>
            <button type="button" class="btn btn-outline-primary lookup-add" id="quoteNewProduct" data-lookup="product" data-bound="1" title="Add new">
              <i class="bi bi-plus-lg"></i> New
            </button>
          </div>
        </div>
        <div>
          <label class="form-label" for="quoteUnit">Unit</label>
          <select id="quoteUnit" class="form-select lookup-skip">
            <option value="">Select product first</option>
          </select>
        </div>
        <div>
          <label class="form-label" for="quoteQty">Qty</label>
          <input id="quoteQty" class="form-control" type="number" min="0.0001" step="0.0001" value="1">
        </div>
        <div>
          <label class="form-label" for="quotePrice">Price</label>
          <input id="quotePrice" class="form-control" type="number" min="0" step="0.01" value="0.00">
        </div>
        <div class="quote-composer-add">
          <label class="form-label d-none d-md-block">&nbsp;</label>
          <button type="button" class="btn btn-success" id="quoteAddItem"><i class="bi bi-plus-lg"></i> Add item</button>
        </div>
      </div>
      <div id="quoteItemAlert" class="alert alert-warning d-none mx-3 mb-2 py-2" role="alert"></div>
      <div class="quote-lines">
        <table class="table table-sm align-middle mb-0">
          <thead>
            <tr>
              <th>Product</th>
              <th>Unit</th>
              <th class="text-end">Qty</th>
              <th class="text-end">Price</th>
              <th class="text-end">Total</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody id="quoteItems">
            <tr class="quote-empty"><td colspan="6" class="text-muted text-center">No products yet. Search a product and click Add.</td></tr>
          </tbody>
        </table>
      </div>
      <div class="quote-foot">
        <div class="quote-notes">
          <label class="form-label" for="quoteNotes">Notes</label>
          <textarea id="quoteNotes" name="notes" class="form-control" rows="1" placeholder="Optional notes"></textarea>
        </div>
        <div class="quote-totals">
          <div>Subtotal <span class="fw-semibold text-body" id="quoteSub">0.00</span></div>
          <div class="pi-disc-row">Discount <input id="quoteDiscTotal" name="discount_amount" type="number" min="0" step="0.01" class="form-control form-control-sm" value="0.00"></div>
          <div class="quote-grand">Grand total <span class="fw-bold" id="quoteGrand">0.00</span></div>
        </div>
      </div>
    </div>`, async (d) => {
    const alertBox = el.querySelector('#quoteFormAlert');
    const showFormError = (msg) => {
      if (alertBox) {
        alertBox.classList.remove('d-none');
        alertBox.innerHTML = `${UI.alertIcon('danger')}<div>${UI.esc(msg)}</div>`;
      }
      throw new Error(msg);
    };
    el.querySelector('#quoteCustomer')?.classList.remove('is-invalid');
    if (alertBox) alertBox.classList.add('d-none');
    if (!branchId) showFormError('Select a valid branch in the header.');
    if (!d.customer_id) {
      el.querySelector('#quoteCustomer')?.classList.add('is-invalid');
      showFormError('Select a patient.');
    }
    if (!items.length) showFormError('Add at least one product before saving.');
    const payload = {
      branch_id: branchId,
      location_id: storeId || null,
      customer_id: Number(d.customer_id),
      date: d.date || today,
      valid_until: d.valid_until || null,
      due_date: d.due_date || null,
      notes: d.notes || null,
      discount_amount: Number(d.discount_amount || 0),
      items: items.map((it) => ({
        product_id: it.product_id,
        unit_id: it.unit_id,
        quantity: it.qty,
        unit_price: it.unit_price,
        discount_amount: 0,
        tax_rate: 0,
      })),
    };
    let saved;
    try {
      saved = await AppAPI.post(meta.endpoint, payload);
      try { sessionStorage.removeItem('erp_sales_line_err'); } catch { /* ignore */ }
    } catch (err) {
      const msg = err?.message || 'Unable to save. Please check patient, product and quantity.';
      showFormError(msg);
    }
    const invId = saved?.data?.id;
    if (kind === 'invoices' && invId && showInvPay) {
      const paidNow = canCollectPay && el.querySelector('#invPaidNow')?.checked;
      const postNow = canPostInv && paidNow;
      try {
        if (postNow) {
          await AppAPI.post('/sales/invoices/' + invId + '/post', {});
        }
        if (paidNow && postNow) {
          const posted = (await AppAPI.get('/sales/invoices/' + invId)).data;
          const dueBefore = Math.max(0, Number(posted.total_amount || 0) - Number(posted.paid_amount || 0));
          const mode = el.querySelector('input[name=invPayMode]:checked')?.value || 'full';
          let amt = Number(el.querySelector('#invPayAmt')?.value || 0);
          if (mode === 'full') amt = dueBefore;
          if (amt > dueBefore + 0.0001) showFormError('Received amount cannot exceed invoice total.');
          if (amt > 0.0001) {
            const methodId = el.querySelector('#invPayMethod')?.value || methodRows[0]?.id;
            const moneyId = el.querySelector('#invMoneyAcct')?.value;
            if (!methodId) showFormError('No payment method configured.');
            if (!moneyId) showFormError('Select Receive into (money account).');
            await AppAPI.post('/accounting/payments', {
              branch_id: branchId,
              party_type: 'customer',
              customer_id: Number(d.customer_id),
              payment_method_id: Number(methodId),
              money_account_id: Number(moneyId),
              payment_date: d.date || today,
              amount: amt,
              allocations: [{ invoice_id: invId, amount: amt }],
              notes: 'Invoice ' + (posted.invoice_no || invId),
            });
          }
        }
      } catch (err) {
        const msg = err?.message || 'Invoice saved but posting or payment failed.';
        showFormError(msg);
        location.hash = '#/sales/invoices/' + invId;
        await ERP.route();
        return;
      }
    }
    const paidSaved = kind === 'invoices' && invId && el.querySelector('#invPaidNow')?.checked;
    UI.toast(paidSaved ? 'Invoice posted — payment recorded' : meta.success);
    location.hash = invId && kind === 'invoices' ? '#/sales/invoices/' + invId : meta.hash;
    await ERP.route();
  }, { size: kind === 'invoices' ? 'modal-lg erp-modal-doc erp-modal-doc-compact' : 'modal-xl erp-modal-doc', submitText: kind === 'invoices' ? (existing ? meta.submit : 'Save invoice') : meta.submit });

  const lineTotal = (it) => Number(it.qty) * Number(it.unit_price);
  const syncBelowCostAlert = () => {
    const bad = items.filter((it) => it.below_cost);
    if (!bad.length) {
      itemAlert('');
      return;
    }
    const msg = bad.length === 1
      ? `${bad[0].name} cannot sell below cost (${UI.money(bad[0].cost_floor)}).`
      : `${bad.length} lines are below cost: ${bad.map((it) => it.name).join(', ')}.`;
    itemAlert(msg, 'danger');
  };
  const lineErr = existing?._lineError || null;
  const errProductId = lineErr?.product_id != null ? Number(lineErr.product_id) : null;
  const unitSel = () => el.querySelector('#quoteUnit');
  const fillUnits = (p, selectedId = null) => {
    const sel = unitSel();
    if (!sel) return;
    const baseId = Number(p.unit_id || 0);
    const baseName = p.unit_name || 'Base unit';
    const extras = (p.units || []).map((u) => ({
      id: Number(u.unit_id || u.id),
      name: u.name || ('Unit #' + (u.unit_id || u.id)),
    }));
    const opts = [{ id: baseId, name: baseName + ' (stock)' }];
    extras.forEach((u) => {
      if (u.id && u.id !== baseId && !opts.some((o) => o.id === u.id)) opts.push(u);
    });
    const prefer = selectedId != null ? Number(selectedId) : baseId;
    if (prefer && !opts.some((o) => o.id === prefer)) {
      opts.push({ id: prefer, name: 'Unit #' + prefer });
    }
    sel.innerHTML = opts.filter((o) => o.id).map((o) =>
      `<option value="${o.id}" ${Number(o.id) === Number(prefer) ? 'selected' : ''}>${UI.esc(o.name)}</option>`
    ).join('') || '<option value="">No units</option>';
  };
  const renderItems = () => {
    const tb = el.querySelector('#quoteItems');
    if (!items.length) {
      tb.innerHTML = `<tr class="quote-empty"><td colspan="6" class="text-muted text-center">No products yet. Search a product and click Add.</td></tr>`;
    } else {
      tb.innerHTML = items.map((it, i) => {
        const isErr = errProductId != null && Number(it.product_id) === errProductId;
        const cls = [it.below_cost ? 'quote-row-below-cost' : '', isErr ? 'quote-row-error' : ''].filter(Boolean).join(' ');
        const title = isErr
          ? UI.esc(lineErr.message || 'Fix unit on this product')
          : (it.below_cost ? UI.esc(`Below cost (${UI.money(it.cost_floor)})`) : '');
        return `<tr class="${cls}" data-product-id="${UI.esc(it.product_id)}" title="${title}">
        <td>${UI.esc(it.name)}${it.sku ? ` <span class="text-muted small">${UI.esc(it.sku)}</span>` : ''}${it.below_cost ? ' <span class="quote-below-tag">Below cost</span>' : ''}${isErr ? ' <span class="quote-error-tag">Unit error</span>' : ''}</td>
        <td>${UI.esc(it.unit_name || '—')}</td>
        <td class="text-end">${UI.qty(it.qty)}</td>
        <td class="text-end">${UI.money(it.unit_price)}</td>
        <td class="text-end fw-semibold">${UI.money(lineTotal(it))}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-secondary" data-qedit="${i}" title="Edit"><i class="bi bi-pencil"></i></button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-qdel="${i}" title="Remove"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`;
      }).join('');
    }
    const sub = items.reduce((s, it) => s + Number(it.qty) * Number(it.unit_price), 0);
    const disc = Number(el.querySelector('#quoteDiscTotal')?.value || 0);
    el.querySelector('#quoteSub').textContent = UI.money(sub);
    const grand = Math.max(0, sub - disc);
    el.querySelector('#quoteGrand').textContent = UI.money(grand);
    syncInvPaySummary(grand);
    syncBelowCostAlert();
    if (lineErr?.message) {
      const msg = (lineErr.product_name ? lineErr.product_name + ': ' : '') + lineErr.message;
      itemAlert(msg, 'danger');
    }
    tb.querySelectorAll('[data-qedit]').forEach((btn) => {
      btn.onclick = async () => {
        const it = items.splice(Number(btn.dataset.qedit), 1)[0];
        if (!it) return;
        await fillProduct(it);
        el.querySelector('#quoteQty').value = it.qty;
        el.querySelector('#quotePrice').value = UI.moneyInput(it.unit_price);
        renderItems();
      };
    });
    tb.querySelectorAll('[data-qdel]').forEach((btn) => {
      btn.onclick = () => {
        items.splice(Number(btn.dataset.qdel), 1);
        renderItems();
      };
    });
    if (errProductId != null) {
      requestAnimationFrame(() => {
        tb.querySelector('tr.quote-row-error')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };
  const itemAlert = (msg, tone = 'warning') => {
    const box = el.querySelector('#quoteItemAlert');
    if (!msg) { box.classList.add('d-none'); box.textContent = ''; box.className = 'alert alert-warning d-none mx-3 mb-2 py-2'; return; }
    box.className = `alert alert-${tone} mx-3 mb-2 py-2`;
    box.textContent = msg;
  };
  const fillProduct = async (p) => {
    const sel = el.querySelector('#quoteProduct');
    const id = String(p.product_id || p.id);
    if (!sel) return;
    let full = p;
    if (!p.unit_name || !Array.isArray(p.units)) {
      try {
        full = (await AppAPI.get('/products/' + id)).data;
      } catch { /* keep partial */ }
    }
    if (!Array.from(sel.options).some((o) => o.value === id)) {
      const opt = new Option(full.name || p.name, id, true, true);
      if (full.sku || p.sku) opt.setAttribute('data-sub', full.sku || p.sku);
      opt.dataset.unitId = full.unit_id || p.unit_id || '';
      opt.dataset.tax = full.tax_rate || p.tax_rate || 0;
      opt.dataset.sku = full.sku || p.sku || '';
      opt.dataset.sale = UI.moneyInput(full.sale_price ?? p.sale_price ?? p.unit_price ?? 0);
      sel.appendChild(opt);
    }
    sel.dataset.unitId = full.unit_id || p.unit_id || '';
    sel.dataset.taxRate = full.tax_rate || p.tax_rate || 0;
    sel.dataset.sku = full.sku || p.sku || '';
    sel.dataset.name = full.name || p.name || '';
    if (window.jQuery && $(sel).data('select2')) $(sel).val(id).trigger('change');
    else sel.value = id;
    fillUnits(full, p.unit_id || full.unit_id);
    el.querySelector('#quotePrice').value = UI.moneyInput(p.unit_price ?? full.sale_price ?? full.unit_price ?? 0);
  };
  const addItem = async () => {
    itemAlert('');
    const sel = el.querySelector('#quoteProduct');
    const productId = sel.value;
    if (!productId) { itemAlert('Select a product.'); return; }
    const qty = Number(el.querySelector('#quoteQty').value);
    const price = Number(el.querySelector('#quotePrice').value);
    const unitId = Number(unitSel()?.value || 0);
    if (!unitId) { itemAlert('Select a unit.'); return; }
    if (!(qty > 0)) { itemAlert('Quantity must be greater than zero.'); return; }
    if (price < 0 || Number.isNaN(price)) { itemAlert('Price cannot be negative.'); return; }
    let p;
    try {
      p = (await AppAPI.get('/products/' + productId)).data;
    } catch (err) {
      itemAlert(err.message || 'Could not load product.', 'danger');
      return;
    }
    const taxRate = 0;
    const checkStock = ['invoices', 'orders', 'quotations'].includes(kind);
    const isStock = String(p.product_type || 'stock') === 'stock';
    if (checkStock && isStock) {
      const available = Number(p.stock || 0);
      const already = items.filter((it) => Number(it.product_id) === Number(p.id)).reduce((s, it) => s + Number(it.qty), 0);
      if (qty + already > available + 0.0001) {
        itemAlert(
          `${p.name} — cannot sell ${UI.qty(qty + already)}. Stock available: ${UI.qty(available)}.`,
          'danger'
        );
        return;
      }
    }
    const min = Math.max(Number(p.min_sell_price || 0), Number(p.cost_price || 0), Number(p.avg_cost || 0));
    const belowCost = min > 0 && price + 0.0001 < min;
    const s2 = window.jQuery ? $(sel).select2('data')[0] : null;
    const unitOpt = unitSel()?.selectedOptions?.[0];
    items.push({
      product_id: Number(p.id),
      unit_id: unitId,
      unit_name: unitOpt?.textContent?.replace(/\s*\(stock\)\s*$/, '').trim() || p.unit_name || '',
      name: p.name || s2?.text || sel.dataset.name,
      sku: p.sku || s2?.sku || sel.dataset.sku,
      qty,
      unit_price: price,
      discount: 0,
      tax_rate: taxRate,
      below_cost: belowCost,
      cost_floor: min,
    });
    if (window.jQuery && $(sel).data('select2')) $(sel).val(null).trigger('change');
    else sel.value = '';
    if (unitSel()) unitSel().innerHTML = '<option value="">Select product first</option>';
    el.querySelector('#quoteQty').value = '1';
    el.querySelector('#quotePrice').value = '0.00';
    renderItems();
  };

  const prodSel = el.querySelector('#quoteProduct');
  const custSel = el.querySelector('#quoteCustomer');
  const bindQuoteLookups = () => {
    UI.initSelect2(custSel);
    UI.initSelect2(prodSel);
    if (!window.jQuery) return;
    $(prodSel).off('select2:select.quote').on('select2:select.quote', async (e) => {
      const opt = prodSel.selectedOptions[0];
      const d = e.params.data || {};
      prodSel.dataset.unitId = opt?.dataset.unitId || d.unit_id || '';
      prodSel.dataset.taxRate = opt?.dataset.tax || d.tax_rate || 0;
      prodSel.dataset.sku = opt?.dataset.sku || d.sku || '';
      prodSel.dataset.name = d.text || d.name || opt?.text || '';
      const sale = opt?.dataset.sale;
      if (sale != null && sale !== '') el.querySelector('#quotePrice').value = UI.moneyInput(sale);
      try {
        const p = (await AppAPI.get('/products/' + prodSel.value)).data;
        fillUnits(p, p.unit_id);
      } catch {
        fillUnits({ unit_id: prodSel.dataset.unitId, unit_name: 'Base unit', units: [] }, prodSel.dataset.unitId);
      }
    });
  };
  const syncInvPaySummary = (grandVal) => {
    if (kind !== 'invoices' || !showInvPay) return;
    const grand = grandVal != null ? grandVal : (() => {
      const sub = items.reduce((s, it) => s + Number(it.qty) * Number(it.unit_price), 0);
      const disc = Number(el.querySelector('#quoteDiscTotal')?.value || 0);
      return Math.max(0, sub - disc);
    })();
    const paidBox = el.querySelector('#invPaidNow');
    const fields = el.querySelector('#invPayFields');
    const amtInp = el.querySelector('#invPayAmt');
    const arInp = el.querySelector('#invPayAr');
    if (!paidBox || !fields) return;
    fields.classList.toggle('d-none', !paidBox.checked);
    const mode = el.querySelector('input[name=invPayMode]:checked')?.value || 'full';
    let paidNow = 0;
    if (paidBox.checked) {
      if (mode === 'full') {
        paidNow = grand;
        if (amtInp) {
          amtInp.value = UI.moneyInput(grand);
          amtInp.readOnly = true;
        }
      } else if (amtInp) {
        amtInp.readOnly = false;
        let v = Number(amtInp.value || 0);
        if (v > grand + 0.0001) {
          v = grand;
          amtInp.value = UI.moneyInput(grand);
        }
        paidNow = Math.max(0, v);
      }
    }
    paidNow = Math.min(Math.max(0, paidNow), grand);
    const due = Math.max(0, grand - paidNow);
    if (arInp) arInp.value = UI.money(due);
    const gEl = el.querySelector('#invPayGrand');
    const nEl = el.querySelector('#invPayNow');
    const dEl = el.querySelector('#invPayDue');
    if (gEl) gEl.textContent = UI.money(grand);
    if (nEl) nEl.textContent = UI.money(paidNow);
    if (dEl) dEl.textContent = UI.money(due);
  };
  UI.whenModalShown(el, () => {
    UI.bindMoneyInputs(el);
    bindQuoteLookups();
    el.querySelector('#invPaidNow')?.addEventListener('change', () => syncInvPaySummary());
    el.querySelectorAll('input[name=invPayMode]').forEach((r) => r.addEventListener('change', () => syncInvPaySummary()));
    el.querySelector('#invPayAmt')?.addEventListener('input', () => syncInvPaySummary());
    el.querySelector('#invPayAmt')?.addEventListener('change', () => syncInvPaySummary());
    syncInvPaySummary();
  });
  const addParty = (btn, key, sel) => {
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.jQuery) {
        try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
      }
    });
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      UI.quickAdd(key, sel);
    };
  };
  addParty(el.querySelector('#quoteNewCustomer'), 'customer', custSel);
  addParty(el.querySelector('#quoteNewProduct'), 'product', prodSel);
  el.querySelector('#quoteAddItem').onclick = () => addItem();
  el.querySelector('#quoteDiscTotal')?.addEventListener('input', () => renderItems());
  el.querySelector('#quoteDiscTotal')?.addEventListener('change', () => renderItems());
  el.querySelector('#quoteDiscTotal')?.addEventListener('keyup', () => renderItems());
  ['quoteQty', 'quotePrice'].forEach((id) => {
    el.querySelector('#' + id).addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); addItem(); }
    });
  });
  (existing?.items || []).forEach((i) => {
    items.push({
      product_id: Number(i.product_id),
      unit_id: Number(i.unit_id),
      unit_name: i.unit_name || '',
      name: i.product_name || '',
      sku: i.sku || '',
      qty: Number(i.quantity || 0),
      unit_price: Number(i.unit_price || 0),
      discount: 0,
      tax_rate: Number(i.tax_rate || 0),
    });
  });
  if (existing?.notes) {
    const notes = el.querySelector('#quoteNotes');
    if (notes) notes.value = existing.notes;
  }
  if (existing?.discount_amount != null) {
    const disc = el.querySelector('#quoteDiscTotal');
    if (disc) disc.value = UI.moneyInput(existing.discount_amount);
  }
  renderItems();
};

Pages.dnForm = async function () {
  const sos = (await AppAPI.get('/sales/orders?status=reserved')).data.rows;
  await UI.modalForm('Delivery', `
    <div class="erp-field">
      <label class="form-label">Sales order</label>
      <select name="sales_order_id" class="form-select" required>${sos.map((s) => `<option value="${s.id}">${UI.esc(s.so_no)}</option>`).join('')}</select>
    </div>`, async (d) => {
    const so = (await AppAPI.get('/sales/orders/' + d.sales_order_id)).data;
    const items = (so.items || []).map((i) => ({
      sales_order_item_id: i.id,
      product_id: i.product_id,
      unit_id: i.unit_id,
      quantity: Number(i.quantity) - Number(i.qty_delivered || 0),
    })).filter((i) => i.quantity > 0);
    if (!items.length) throw new Error('Nothing left to deliver on this order.');
    await AppAPI.post('/sales/deliveries', { sales_order_id: so.id, items });
    UI.toast('Delivery drafted'); location.hash = '#/sales/deliveries';
  }, { size: 'erp-modal-sm' });
};

Pages.sretForm = async function (existing) {
  return Pages.salesComposer('returns', existing);
};
