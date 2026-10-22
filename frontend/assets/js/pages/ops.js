function acctT(key, fallback = '') {
  return (window.AcctLang && AcctLang.t(key, fallback)) || fallback || key;
}

/** Posted invoices/returns: void & reverse disabled only when policy flag is explicitly true. */
function docVoidReverseLocked(kind) {
  const L = window.AcctLang || {};
  if (kind === 'invoices' && L.immutablePostedInvoices === true) return true;
  if (kind === 'returns' && L.immutablePostedReturns === true) return true;
  return false;
}

function invStatusFilterOpts(apSide = false) {
  return [
    ['draft', acctT('draft', 'Draft')],
    ['unpaid', acctT('unpaid', 'Unpaid')],
    ['overdue', acctT('overdue', 'Overdue')],
    ['partial', acctT('partial', 'Partial')],
    ['paid', acctT('paid', 'Paid')],
    ['void', acctT('void', 'Void')],
  ];
}

/** Post sales return with refund method + money account (no silent default wallet). */
async function confirmPostSalesReturn(returnId) {
  const prev = (await AppAPI.post('/sales/returns/' + returnId + '/post-preview', {})).data;
  const st = prev.settlement || {};
  const returnAmt = Number(st.return_amount ?? prev.return_amount ?? 0);
  const arCredit = Number(st.ar_credit ?? 0);
  const cashRefund = Number(st.refundable_cash ?? 0);
  const invLabel = prev.invoice_no ? `Invoice ${prev.invoice_no}` : 'Linked invoice';
  let wallets = [];
  try {
    const ma = await AppAPI.get('/money-accounts?lookup=1');
    wallets = ma.data?.rows || ma.data || [];
  } catch { /* empty */ }
  const bid = Number(ERP.session?.context?.branch_id || 0);
  const preferredAcct = Number(prev.suggested_money_account_id || prev.money_account_id || 0);
  const sortedWallets = [...wallets].sort((a, b) => {
    const sa = Number(a.id) === preferredAcct ? -1 : 0;
    const sb = Number(b.id) === preferredAcct ? -1 : 0;
    if (sa !== sb) return sa - sb;
    const ba = Number(a.branch_id) === bid ? -1 : 0;
    const bb = Number(b.branch_id) === bid ? -1 : 0;
    return ba - bb;
  });
  const walletOpts = sortedWallets.map((w) =>
    `<option value="${w.id}"${Number(w.id) === preferredAcct ? ' selected' : ''}>${UI.esc(w.name || w.code || ('#' + w.id))} (${UI.esc(w.account_type || 'wallet')})</option>`
  ).join('');
  const needsWallet = cashRefund > 0.0001;
  const html = `<div class="text-start small">
    <p class="mb-2"><strong>${UI.esc(prev.return_no || 'Return')}</strong> · ${UI.money(returnAmt)}<br>
    <span class="text-muted">${UI.esc(invLabel)}</span></p>
    <ul class="mb-2 ps-3">
      <li>Resellable lines restock at original cost (batch when known).</li>
      <li>Receivable reduction: <strong>${UI.money(arCredit)}</strong>${st.outstanding_before > 0 ? ` (outstanding was ${UI.money(st.outstanding_before)})` : ''}.</li>
      <li>Original invoice stays posted.</li>
    </ul>
    ${needsWallet ? `<p class="mb-2">Refund from customer payments: <strong>${UI.money(cashRefund)}</strong></p>
    <div class="mb-2">
      <label class="form-label fw-semibold">Refund method</label>
      <div class="form-check">
        <input class="form-check-input" type="radio" name="sretRefundMethod" id="sretRefundWallet" value="wallet" checked>
        <label class="form-check-label" for="sretRefundWallet">Pay from money account (cash / bank / mobile)</label>
      </div>
      <div class="form-check">
        <input class="form-check-input" type="radio" name="sretRefundMethod" id="sretRefundCredit" value="credit">
        <label class="form-check-label" for="sretRefundCredit">Keep as customer credit (no wallet movement)</label>
      </div>
    </div>
    <div class="mb-0" id="sretWalletWrap">
      <label class="form-label" for="sretMoneyAcct">Pay refund from</label>
      <select id="sretMoneyAcct" class="form-select form-select-sm">
        <option value="">Select account…</option>${walletOpts}
      </select>
      <div class="form-text">Uses the wallet that received payment on the invoice when known.</div>
    </div>` : `<p class="mb-0 text-muted">No cash refund — only customer debt / AR is adjusted.</p>
    <input type="hidden" id="sretRefundCreditOnly" value="1">`}
  </div>`;
  const r = await Swal.fire({
    ...UI.swalBase(),
    title: 'Post sales return?',
    html,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Post return',
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    customClass: {
      popup: 'erp-swal',
      confirmButton: 'btn btn-sm btn-danger',
      cancelButton: 'btn btn-sm btn-outline-secondary',
      actions: 'erp-swal-actions',
    },
    didOpen: () => {
      const syncWallet = () => {
        const wrap = document.getElementById('sretWalletWrap');
        const wallet = document.getElementById('sretRefundWallet');
        if (wrap && wallet) wrap.classList.toggle('d-none', !wallet.checked);
      };
      document.getElementById('sretRefundWallet')?.addEventListener('change', syncWallet);
      document.getElementById('sretRefundCredit')?.addEventListener('change', syncWallet);
      syncWallet();
      const acctSel = document.getElementById('sretMoneyAcct');
      if (acctSel && preferredAcct > 0 && !acctSel.value) {
        acctSel.value = String(preferredAcct);
      }
      if (needsWallet && preferredAcct > 0) {
        const walletRadio = document.getElementById('sretRefundWallet');
        if (walletRadio) walletRadio.checked = true;
        syncWallet();
      }
    },
    preConfirm: async () => {
      const creditOnly = document.getElementById('sretRefundCreditOnly');
      let refundMethod = 'credit';
      let moneyAccountId = null;
      if (!creditOnly) {
        const picked = document.querySelector('input[name="sretRefundMethod"]:checked')?.value || 'wallet';
        refundMethod = picked;
        if (picked === 'wallet') {
          moneyAccountId = Number(document.getElementById('sretMoneyAcct')?.value || 0);
          if (!moneyAccountId) {
            Swal.showValidationMessage('Select the money account to pay the refund from.');
            return false;
          }
        }
      }
      const body = { refund_method: refundMethod };
      if (moneyAccountId) body.money_account_id = moneyAccountId;
      try {
        return await AppAPI.post('/sales/returns/' + returnId + '/post', body);
      } catch (err) {
        Swal.showValidationMessage(UI.formatError(err));
        return false;
      }
    },
  });
  if (r.isConfirmed) {
    UI.toast('Return posted');
    return r.value;
  }
  return null;
}

/** Post cash sale: amount collected (partial → partial status; full → paid). Walk-in: full only, input disabled. */
async function confirmPostCashSale(invoiceId, doc, opts = {}) {
  const total = Number(doc.total_amount ?? doc.grand_total ?? 0);
  const party = {
    id: doc.customer_id,
    customer_id: doc.customer_id,
    name: doc.customer_name,
    code: doc.customer_code,
  };
  const walkIn = UI.isWalkInParty(party);
  let cashWalletName = '';
  let moneyAccountId = null;
  try {
    const ma = await AppAPI.get('/money-accounts?lookup=1');
    const rows = ma.data?.rows || ma.data || [];
    const bid = Number(ERP.session?.context?.branch_id || 0);
    const cashRows = rows.filter((row) => String(row.account_type || '').toLowerCase() === 'cash');
    const pick = cashRows.find((row) => Number(row.branch_id) === bid) || cashRows[0] || rows[0];
    if (pick?.id) moneyAccountId = Number(pick.id);
    cashWalletName = pick?.name || '';
  } catch { /* server default */ }
  const walletLine = cashWalletName
    ? `Lacagta waxaa lagu qorayaa Money account: <strong>${UI.esc(cashWalletName)}</strong> (iyo GL Cash).`
    : 'Lacagta waxaa lagu qorayaa cash wallet-ka default (Money accounts).';
  const dueHint = walkIn
    ? `<p class="mb-2 text-muted small">Walk-in customer — lacagta oo dhan waa la qabtay (${UI.money(total)}).</p>`
    : `<p class="mb-2 text-muted small">Geli lacagta maanta la qabtay. Haddii ay ka yar tahay wadarta, invoice wuxuu noqonayaa <strong>Partial</strong>; haddii ay dhamaato wadarta, <strong>Paid</strong>.</p>`;
  const html = `<div class="text-start small">
    <p class="mb-2">${walletLine}</p>
    ${dueHint}
    <div class="mb-0">
      <label class="form-label fw-semibold" for="salCashPaidAmt">Lacagta la qabtay</label>
      <div class="input-group input-group-sm">
        <span class="input-group-text">${UI.esc(ERP.session?.company?.currency_symbol || '$')}</span>
        <input type="number" class="form-control" id="salCashPaidAmt" min="0" step="0.01"
          value="${UI.moneyInput(total)}" ${walkIn ? 'disabled readonly' : ''} />
      </div>
      <div class="form-text">Wadarta invoice: <strong>${UI.money(total)}</strong></div>
    </div>
  </div>`;
  const confirmLabel = opts.confirmText || acctT('postCashSale', 'Post cash sale');
  const r = await Swal.fire({
    ...UI.swalBase(),
    title: confirmLabel + '?',
    html,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: confirmLabel,
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    customClass: {
      popup: 'erp-swal',
      confirmButton: 'btn btn-sm btn-success',
      cancelButton: 'btn btn-sm btn-outline-secondary',
      actions: 'erp-swal-actions',
    },
    preConfirm: async () => {
      const raw = document.getElementById('salCashPaidAmt')?.value;
      let amt = walkIn ? total : Number(raw);
      if (!Number.isFinite(amt) || amt <= 0) {
        Swal.showValidationMessage('Geli lacagta la qabtay (ka weyn eber).');
        return false;
      }
      if (amt > total + 0.0001) {
        Swal.showValidationMessage(`Lacagtu ma dhaafi karto wadarta invoice (${UI.money(total)}).`);
        return false;
      }
      const body = { cash: true, payment_amount: amt };
      if (moneyAccountId) body.money_account_id = moneyAccountId;
      try {
        return await AppAPI.post('/sales/invoices/' + invoiceId + '/post', body);
      } catch (err) {
        Swal.showValidationMessage(UI.formatError(err));
        return false;
      }
    },
  });
  if (r.isConfirmed) {
    UI.toast('Updated');
    return r.value;
  }
  return null;
}

function syncSalInvoiceListFooter(payload) {
  const table = document.getElementById('docTable');
  if (!table || !window.jQuery || !$.fn.DataTable.isDataTable(table)) return;
  const ls = payload?.list_summary;
  if (!ls) return;
  const dt = $(table).DataTable();
  const settings = dt.settings()[0];
  settings._reportGrandTotals = {
    total_amount: Number(ls.total_amount || 0),
    paid_amount: Number(ls.paid_gross != null ? ls.paid_gross : (ls.paid_amount || 0)),
  };
  if (window.DT?.updateReportFooter) DT.updateReportFooter(dt);
}

function paintSalInvoiceSummary(payload) {
  const box = document.getElementById('salSummary');
  if (!box) return;
  const p = payload?.summary?.payment;
  if (!p) {
    box.innerHTML = '';
    return;
  }
  const card = (label, count, amount, filter, tone) => {
    const active = (document.getElementById('salStatus')?.value || '') === filter;
    return `<button type="button" class="report-preset sal-sum-card tone-${tone || 'plain'}${active ? ' active' : ''}" data-sal-filter="${UI.esc(filter)}">
      <span class="report-preset-n">${UI.qty(count)}</span>
      <span class="report-preset-l">${UI.esc(label)}</span>
      <span class="report-preset-s">${UI.money(amount)}</span>
    </button>`;
  };
  box.innerHTML = `<div class="report-presets doc-status-presets sal-invoice-presets">${
    card('All sales', p.invoice_count, p.total_sales, '', 'plain')
  }${card('Paid', p.paid_count, p.paid_amount, 'paid', 'success')
  }${card('Partial', p.partial_count, p.partial_amount, 'partial', 'warning')
  }${card('Unpaid', p.unpaid_count, p.unpaid_amount, 'unpaid', 'danger')
  }${card('Overdue', p.overdue_count, p.overdue_amount, 'overdue', 'danger')
  }${card('Draft', p.draft_count, p.draft_amount, 'draft', 'secondary')
  }</div>`;
  box.querySelectorAll('[data-sal-filter]').forEach((btn) => {
    btn.onclick = () => {
      const v = btn.getAttribute('data-sal-filter') || '';
      const st = document.getElementById('salStatus');
      if (st) st.value = v;
      document.getElementById('salApply')?.click();
    };
  });
}

function inventoryTabs() {
  if (window.UI?.ensureDateHelpers) UI.ensureDateHelpers();
  return [
    ['stock', 'Overview'], ['ledger', 'Ledger'], ['valuation', 'Valuation'],
    ['low', 'Low stock'], ['expiring', 'Expiring'], ['transfers', 'Transfers'],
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
  const id = row.product_id;
  const text = label || row.name || row.product_name || row.sku || '—';
  if (!id) return UI.esc(text);
  return UI.nameLink('#/medicines/' + id, text, DT.icon('medicines'));
}

function invStockCard(row) {
  return `<a class="inv-card" href="#/medicines/${row.product_id}">
    ${DT.nameCell(row.name, row.sku, DT.icon('inventory'))}
    <div class="inv-card-meta">
      <div>${UI.esc(row.location_name || '')}<br><strong>${DT.stockQty(row.available_quantity, row.reorder_qty)}</strong> available</div>
      <div class="text-end">${DT.stockStatus(row)}<div class="mt-1 small text-muted">WAC ${UI.money(UI.inventoryUnitCost(row))}</div><div class="mt-1">${UI.money(UI.inventoryStockValue(row))}</div></div>
    </div>
  </a>`;
}

async function viewStockRow(row) {
  await DT.viewPanel({
    title: row.name || row.product_name || 'Stock',
    subtitle: row.sku || '',
    icon: DT.icon('inventory'),
    fields: [
      ['SKU', `<span class="table-code">${UI.esc(row.sku || '')}</span>`],
      ['Store', UI.esc(row.location_name || '')],
      ['Branch', UI.esc(row.branch_name || '')],
      row.category_name ? ['Category', DT.pill(row.category_name)] : null,
      row.batch_no ? ['Batch', UI.esc(row.batch_no)] : null,
      row.expiry_date ? ['Expiry', DT.formatExpiry(row.expiry_date)] : null,
      ['On hand', DT.stockQty(row.quantity ?? row.available_quantity, row.reorder_qty)],
      ['Reserved', UI.qty(row.reserved_quantity)],
      ['Available', DT.stockQty(row.available_quantity, row.reorder_qty)],
      Number(row.on_order_qty) > 0.0001 ? ['On PO (not in stock yet)', UI.qty(row.on_order_qty)] : null,
      [acctT('catalogCost', 'Catalog cost'), UI.money(row.cost_price)],
      [acctT('currentWac', 'Current WAC'), UI.money(row.avg_cost)],
      ['Status', DT.stockStatus(row)],
    ].filter(Boolean),
    footer: `<div class="view-panel-actions no-print">
      <a class="btn btn-outline-primary btn-sm" href="#/medicines/${row.product_id}"><i class="bi bi-capsule me-1"></i>Medicine</a>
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

  const titles = { stock: 'Live balances by store', ledger: 'Every stock in and out', valuation: 'What stock is worth', low: 'Below reorder or out of stock', expiring: 'Batches nearing expiry' };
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
    ${(tab === 'stock' || tab === 'low') ? UI.listFilterPanel({
      filters: `
        <div><label class="form-label">Stock</label>
          <select class="form-select form-select-sm lookup-skip" id="invFilter">
            <option value="${tab === 'low' ? 'low' : ''}">${tab === 'low' ? 'Low / out of stock' : 'All stock'}</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="reserved">Reserved</option>
          </select></div>
        <div><label class="form-label">Store</label>
          <select class="form-select form-select-sm lookup-skip" id="invStore">
            <option value="">All stores</option>
            ${locs.map((l) => `<option value="${l.id}">${UI.esc(l.name)}</option>`).join('')}
          </select></div>
        <div><label class="form-label">Category</label>
          <select class="form-select form-select-sm lookup-skip" id="invCat">
            <option value="">All categories</option>
            ${cats.map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}
          </select></div>`,
      summary: showKpis ? UI.inventoryKpiRow(k) : '',
    }) : ''}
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
        <button class="btn btn-sm btn-primary" type="button" id="ledApply">Apply</button>` : (tab === 'expiring' ? `
        <select class="form-select form-select-sm lookup-skip" id="expScope">
          <option value="all" selected>Expired + within window</option>
          <option value="expired">Already expired only</option>
          <option value="upcoming">Not expired yet</option>
        </select>
        <select class="form-select form-select-sm lookup-skip" id="expDays">
          <option value="30">Within 30 days</option>
          <option value="60" selected>Within 60 days</option>
          <option value="90">Within 90 days</option>
          <option value="180">Within 180 days</option>
          <option value="365">Within 1 year</option>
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
        { title: 'Store', data: 'location_name', render: (v, _, r) => `${UI.esc(v || '')}${r.branch_name ? `<div class="small text-muted">${UI.esc(r.branch_name)}</div>` : ''}` },
        { title: 'Available', data: 'available_quantity', className: 'text-end', render: (v, _, r) => DT.stockQty(v, r.reorder_qty) },
        { title: 'On PO', data: 'on_order_qty', className: 'text-end', render: (v) => (Number(v) > 0.0001 ? UI.qty(v) : '<span class="text-muted">—</span>') },
        { title: 'Reserved', data: 'reserved_quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: 'On hand', data: 'quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: acctT('currentWac', 'Avg cost (WAC)'), data: 'avg_cost', className: 'num', render: (_v, _, r) => UI.money(UI.inventoryUnitCost(r)) },
        { title: acctT('stockValue', 'Stock value'), data: 'stock_value', className: 'num', render: (_v, _, r) => UI.money(UI.inventoryStockValue(r)) },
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
          fields: [['SKU', r.sku], ['Store', r.location_name], [acctT('availableQty', 'Available quantity'), UI.qty(r.available_quantity)], [acctT('stockOnHand', 'Stock on hand'), UI.qty(r.quantity)], [acctT('currentWac', 'Avg cost (WAC)'), UI.money(UI.inventoryUnitCost(r))], [acctT('stockValue', 'Stock value'), UI.money(UI.inventoryStockValue(r))], [acctT('catalogCost', 'Catalog cost'), UI.money(r.cost_price)]],
        }),
      },
      rowClick: (r) => viewStockRow(r),
    });
    const apply = () => dt.setExtra({
      filter: document.getElementById('invFilter')?.value || '',
      location_id: document.getElementById('invStore')?.value || '',
      category_id: document.getElementById('invCat')?.value || '',
    });
    ['invFilter', 'invStore', 'invCat'].forEach((id) => document.getElementById(id)?.addEventListener('change', apply));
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
      grid.innerHTML = rows.map((r) => `<a class="inv-card" href="#/medicines/${r.product_id}">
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
    if (window.RealtimeSync) {
      RealtimeSync.registerClientTable('#invTable', ['inventory_lists'], async () => {
        const res2 = await AppAPI.get('/inventory/valuation');
        rows = res2.data.rows || [];
        RealtimeSync.reloadClientTable('#invTable', rows);
        paint();
      });
    }
  } else if (tab === 'expiring') {
    const loadExp = async () => {
      const days = document.getElementById('expDays')?.value || 60;
      const scope = document.getElementById('expScope')?.value || 'all';
      const res = await AppAPI.get('/inventory/expiring?days=' + encodeURIComponent(days) + '&scope=' + encodeURIComponent(scope));
      return res.data.rows || [];
    };
    let rows = await loadExp();
    const dt = DT.client('#invTable', {
      data: rows,
      buttons: true,
      printTitle: 'Expiring batches',
      empty: `<div class="dt-empty"><i class="bi bi-calendar-x"></i><div class="fw-semibold">No expiring batches with stock</div><div>Try a wider window or “Already expired only”.</div></div>`,
      columns: [
        { title: 'Product', data: 'product_name', render: (_v, _, r) => invProductLink(r, r.product_name) },
        { title: 'Batch', data: 'batch_no', render: (v) => UI.esc(v || '—') },
        { title: 'Expiry', data: 'expiry_date', render: (v) => DT.formatExpiry(v) },
        { title: 'Available', data: 'available_quantity', className: 'num', render: (v) => UI.qty(v) },
        { title: 'Store', data: 'location_name', render: (v, _, r) => `${UI.esc(v || '')}${r.branch_name ? `<div class="small text-muted">${UI.esc(r.branch_name)}</div>` : ''}` },
      ],
    });
    const reloadExp = async () => {
      rows = await loadExp();
      dt.clear().rows.add(rows).draw();
    };
    document.getElementById('expDays')?.addEventListener('change', reloadExp);
    document.getElementById('expScope')?.addEventListener('change', () => {
      const scopeEl = document.getElementById('expScope');
      const daysEl = document.getElementById('expDays');
      if (daysEl) daysEl.disabled = scopeEl?.value === 'expired';
      reloadExp();
    });
    const scopeEl = document.getElementById('expScope');
    const daysEl = document.getElementById('expDays');
    if (daysEl && scopeEl?.value === 'expired') daysEl.disabled = true;
    UI.bindModes(modeKey);
    document.getElementById('invPrint').onclick = () => DT.printView(dt, 'Expiring batches');
    if (window.RealtimeSync) {
      RealtimeSync.registerClientTable('#invTable', ['inventory_lists'], reloadExp);
    }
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
        <select name="product_id" id="trProduct" class="form-select lookup-skip" required placeholder="Search medicine by name or SKU…">
          <option value="">Search medicine…</option>
        </select>
      </div>
      <div class="col-md-4"><label class="form-label">Qty</label><input name="quantity" class="form-control" type="number" step="any" required></div>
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
    placeholder: 'Search medicine by name or SKU…',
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
          <thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Qty</th><th class="text-end">Shipped</th><th class="text-end">Received</th></tr></thead>
          <tbody>${items.map((i, n) => `<tr>
            <td class="col-no">${n + 1}</td>
            <td>${i.product_id ? UI.nameLink('#/medicines/' + i.product_id, i.product_name, DT.icon('medicines')) : UI.esc(i.product_name)}</td>
            <td class="text-end">${UI.qty(i.quantity)}</td>
            <td class="text-end">${UI.qty(i.qty_shipped)}</td>
            <td class="text-end">${UI.qty(i.qty_received)}</td>
          </tr>`).join('') || '<tr><td colspan="5" class="text-muted">No lines</td></tr>'}</tbody>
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
        <select name="product_id" id="adjProduct" class="form-select lookup-skip" required placeholder="Search medicine by name or SKU…">
          <option value="">Search medicine…</option>
        </select>
      </div>
      <div class="erp-field">
        <label class="form-label" id="adjQtyLabel">Quantity to add</label>
        <input name="qty_diff" class="form-control" type="number" step="any" min="0" placeholder="Enter quantity" required>
      </div>`, async (d, form) => {
      if (!d.product_id) throw new Error('Select a product');
      const adjType = String(d.adjustment_type || 'increase');
      const qtyRaw = Number(d.qty_diff);
      if (adjType === 'count_variance') {
        if (!Number.isFinite(qtyRaw) || Math.abs(qtyRaw) < 0.0001) throw new Error('Enter a non-zero quantity (+ or −)');
      } else if (!Number.isFinite(qtyRaw) || qtyRaw <= 0) {
        throw new Error('Enter a quantity greater than zero');
      }
      const sel = form.querySelector('[name="product_id"]');
      const s2 = window.jQuery ? $(sel).select2('data')?.[0] : null;
      let unitId = s2?.unit_id || sel?.selectedOptions?.[0]?.dataset?.unitId;
      if (!unitId) {
        const p = (await AppAPI.get('/products/' + d.product_id)).data;
        unitId = p.unit_id;
      }
      let qtyDiff = Math.abs(qtyRaw);
      if (adjType === 'decrease') qtyDiff = -qtyDiff;
      else if (adjType === 'count_variance') qtyDiff = qtyRaw;
      await AppAPI.post('/adjustments', {
        location_id: ERP.session.context.location_id,
        adjustment_type: d.adjustment_type, reason: d.reason,
        items: [{ product_id: d.product_id, unit_id: unitId, qty_diff: qtyDiff }],
      });
      UI.toast('Created'); ERP.route();
    }, { size: 'erp-modal-sm' });
    const syncAdjQtyField = () => {
      const type = el.querySelector('[name="adjustment_type"]')?.value || 'increase';
      const label = el.querySelector('#adjQtyLabel');
      const input = el.querySelector('[name="qty_diff"]');
      if (!label || !input) return;
      if (type === 'decrease') {
        label.textContent = 'Quantity to remove';
        input.min = '0.0001';
        input.placeholder = 'How many units to take off stock?';
      } else if (type === 'count_variance') {
        label.textContent = 'Qty difference (+ or −)';
        input.removeAttribute('min');
        input.placeholder = '+ over count / − under count';
      } else {
        label.textContent = 'Quantity to add';
        input.min = '0.0001';
        input.placeholder = 'How many units to add to stock?';
      }
    };
    el.querySelector('[name="adjustment_type"]')?.addEventListener('change', syncAdjQtyField);
    syncAdjQtyField();
    UI.initSelect2Ajax(el.querySelector('#adjProduct'), {
      path: '/products?lookup=1&per_page=50',
      queryKey: 'search',
      placeholder: 'Search medicine by name or SKU…',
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
      <table class="table table-sm mb-0"><thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Qty diff</th></tr></thead>
        <tbody>${items.map((i, n) => `<tr><td class="col-no">${n + 1}</td><td>${i.product_id ? UI.nameLink('#/medicines/' + i.product_id, i.product_name, DT.icon('medicines')) : UI.esc(i.product_name || '')}</td>
          <td class="text-end">${UI.qty(i.qty_diff)}</td></tr>`).join('') || '<tr><td colspan="3" class="text-muted">No lines</td></tr>'}</tbody></table>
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
  const items = (d.items || []).map((i) => ({
    ...i,
    unit_price: i.unit_price ?? i.unit_cost ?? 0,
  }));
  const lineSub = items.reduce((s, i) => s + Number(i.line_total ?? (Number(i.quantity || 0) * Number(i.unit_price || 0))), 0);
  await UI.printInvoiceDoc({
    docTitle: titles[kind] || 'DOCUMENT',
    docRoute: 'purchases/' + kind + '/' + id,
    billLabel: d.supplier_name ? 'SUPPLIER' : 'DETAILS',
    invoice: {
      ...d,
      invoice_no: no,
      invoice_date: date,
      subtotal: d.subtotal != null ? d.subtotal : lineSub,
      items,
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
  // Prefer server authoritative remaining (posted GRN + draft reserve); fallback for legacy payloads
  if (i.qty_remaining_to_receive != null && i.qty_remaining_to_receive !== '') {
    return Number(i.qty_remaining_to_receive);
  }
  return Number(i.quantity || 0) - Number(i.qty_received || 0) - Number(i.qty_short || 0);
}

function poLinePostedGrn(i) {
  if (i.qty_posted_grn != null && i.qty_posted_grn !== '') return Number(i.qty_posted_grn);
  return Number(i.qty_received || 0);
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
      : 'Return medicines to the supplier. This decreases inventory for the quantities you enter.'}</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Returnable</th><th class="text-end">Return now</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td class="col-no">${idx + 1}</td>
          <td>${UI.esc(i.product_name || '')}${i.excess > 0.0001 ? ' <span class="badge text-bg-warning">extra ' + UI.qty(i.excess) + '</span>' : ''}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(i.qty_received || 0)}</td>
          <td class="text-end">${UI.qty(i.returnable)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="ret_${idx}" type="number" min="0" max="${i.returnable}" step="any" value="${poLineReturnDefault(i)}"></td>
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
  po = (await AppAPI.get('/purchases/orders/' + po.id)).data;
  const lines = (po.items || []).map((i) => ({ ...i, left: poLineOpen(i) })).filter((i) => i.left > 0.0001);
  if (!lines.length) {
    UI.toast('Nothing left to receive', 'warning');
    return;
  }
  let receiving = false;
  await UI.modalForm('Increase stock', `
    <p class="text-muted small mb-3">Enter how many arrived. Example: ordered 100, arrived 70 — type 70. The remaining 30 stays open until you receive it or close shortage.</p>
    <p class="small text-muted mb-2"><i class="bi bi-calendar2-event me-1"></i><strong>Batch</strong> and <strong>Expire</strong> fill the Expire column on Medicines (when batch tracking is on).</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0 dash-table">
        <thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Left</th><th class="text-end">Receive now</th><th>Batch</th><th>Expire</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td class="col-no">${idx + 1}</td>
          <td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(poLinePostedGrn(i))}</td>
          <td class="text-end">${UI.qty(i.left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="recv_${idx}" type="number" min="0" max="${i.left}" step="any" value="${i.left}"></td>
          <td style="min-width:100px"><input class="form-control form-control-sm" name="batch_${idx}" placeholder="Optional"></td>
          <td style="min-width:130px"><input class="form-control form-control-sm" name="expiry_${idx}" type="date"></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`, async (form) => {
    if (receiving) return;
    receiving = true;
    const items = lines.map((i, idx) => ({
      purchase_order_item_id: i.id,
      quantity: Number(form['recv_' + idx] || 0),
      unit_id: i.unit_id,
      unit_cost: i.unit_cost,
      batch_no: String(form['batch_' + idx] || '').trim() || null,
      expiry_date: form['expiry_' + idx] || null,
    })).filter((x) => x.quantity > 0);
    if (!items.length) {
      receiving = false;
      throw new Error('Enter a quantity to receive.');
    }
    try {
      await AppAPI.post('/purchases/orders/' + po.id + '/receive', { items });
      UI.toast('Stock increased');
      ERP.route();
    } catch (e) {
      receiving = false;
      throw e;
    }
  }, { size: 'modal-lg', submitText: 'Increase stock' });
}

async function closePoShortage(po) {
  const lines = (po.items || []).map((i) => ({ ...i, left: poLineOpen(i) })).filter((i) => i.left > 0.0001);
  if (!lines.length) {
    UI.toast('Nothing left to record as missing', 'warning');
    return;
  }
  await UI.modalForm('Close shortage', `
    <p class="text-muted small mb-3">Record medicines that will not arrive. This closes the remaining quantity without increasing stock.</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Left</th><th class="text-end">Missing now</th></tr></thead>
        <tbody>${lines.map((i, idx) => `<tr>
          <td class="col-no">${idx + 1}</td>
          <td>${UI.esc(i.product_name || '')}</td>
          <td class="text-end">${UI.qty(i.left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="short_${idx}" type="number" min="0" max="${i.left}" step="any" value="${i.left}"></td>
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
  // Receive stock lives on the PO page (Increase stock). Hide the old GRN tab.
  if ((parts[0] || '') === 'receipts') {
    if (parts[1]) {
      try {
        const d = (await AppAPI.get('/purchases/receipts/' + parts[1])).data;
        if (d?.purchase_order_id) {
          location.hash = '#/purchases/orders/' + d.purchase_order_id;
          return;
        }
      } catch (_) { /* fall through to orders */ }
    }
    location.hash = '#/purchases/orders';
    return;
  }
  const allTabs = [
    ['orders', 'Purchase order'],
    ['returns', 'Return stock'],
  ];
  const requested = parts[0] || 'orders';
  if (!parts[1] && (requested === 'requests' || requested === 'invoices' || requested === 'receipts')) {
    location.hash = '#/purchases/orders';
    return;
  }
  if (parts[1]) {
    if (!ERP.canTab('purchases', requested)) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'This purchasing tab is not assigned to your account.');
      return;
    }
    return Pages.purchaseDoc(requested, parts[1]);
  }
  const resolved = ERP.resolveTab('purchases', allTabs, requested, '#/purchases/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Purchasing tabs assigned to this account.');
    return;
  }
  const map = {
    requests: { list: '/purchases/requests', title: 'Purchase requests', newLabel: 'New request', headers: ['No', 'Date', 'Status'], keys: ['id', 'request_date', 'status'], cells: (r) => [UI.idLink(r.request_no, { href: '#/purchases/requests/' + r.id }), UI.date(r.request_date), UI.badge(r.status)], create: () => Pages.prForm(), open: (id) => location.hash = '#/purchases/requests/' + id },
    orders: { list: '/purchases/orders', title: 'Purchase orders', newLabel: 'New order', headers: ['No', 'Supplier', 'Reference', 'Date', 'Status', 'Total'], keys: ['id', 'supplier_name', 'reference', 'po_date', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.po_no, { href: '#/purchases/orders/' + r.id }), r.supplier_name || '—', UI.refCell(r.supplier_reference || r.doc_reference), UI.date(r.po_date), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.poForm(), open: (id) => location.hash = '#/purchases/orders/' + id },
    receipts: { list: '/purchases/receipts', title: 'Goods receipts', newLabel: 'New receipt', headers: ['No', 'Supplier', 'Reference', 'Date', 'Status'], keys: ['id', 'supplier_name', 'reference', 'grn_date', 'status'], cells: (r) => [UI.idLink(r.grn_no, { href: '#/purchases/receipts/' + r.id }), r.supplier_name || '—', UI.refCell(r.doc_reference), UI.date(r.grn_date), UI.badge(r.status)], create: () => Pages.grnForm(), open: (id) => location.hash = '#/purchases/receipts/' + id },
    invoices: { list: '/purchases/invoices', title: acctT('purchaseInvoice', 'Purchase invoice') + 's', newLabel: 'New vendor bill', headers: ['No', 'Supplier', 'Reference', 'Date', 'Doc', 'Payment', 'Overdue', 'Total', acctT('amountPaid', 'Amount paid')], keys: ['id', 'supplier_name', 'reference', 'invoice_date', '_doc', '_pay', '_overdue', 'total_amount', 'paid_amount'], cells: (r) => [UI.idLink(r.invoice_no, { href: '#/purchases/invoices/' + r.id }), r.supplier_name || '—', UI.refCell(r.doc_reference), UI.date(r.invoice_date), DT.invoiceDocBadge(r), DT.invoicePayBadge(r), DT.invoiceOverdueColumn(r), UI.money(r.total_amount), UI.money(r.paid_amount)], create: () => Pages.piForm(), open: (id) => location.hash = '#/purchases/invoices/' + id },
    returns: { list: '/purchases/returns', title: acctT('debitNote', 'Debit notes'), newLabel: 'New debit note', headers: ['No', 'Supplier', 'Reference', 'Date', 'Status', 'Total'], keys: ['id', 'supplier_name', 'reference', 'return_date', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.return_no, { href: '#/purchases/returns/' + r.id }), r.supplier_name || '—', UI.refCell(r.doc_reference), UI.date(r.return_date), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.pretForm(), open: (id) => location.hash = '#/purchases/returns/' + id },
  };
  const cfg = map[tab];
  const statusOpts = {
    requests: [['draft', 'Draft'], ['pending', 'Pending'], ['approved', 'Approved'], ['cancelled', 'Cancelled']],
    orders: [['draft', 'Draft'], ['pending', 'Pending'], ['approved', 'Approved'], ['partial', 'Partial'], ['received', 'Received'], ['cancelled', 'Cancelled']],
    receipts: [['draft', 'Draft'], ['posted', 'Posted']],
    invoices: invStatusFilterOpts(true),
    returns: [['draft', 'Draft'], ['posted', acctT('posted', 'Posted')], ['void', acctT('void', 'Void')]],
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
    'reverse-books': 'Reverses the journal entry and reports only. The invoice stays posted (not voided).',
    void: tab === 'returns'
      ? 'Voids this return: reverses stock, journal, and marks it void.'
      : 'Voids this invoice: reverses the journal, voids payments, and marks it void.',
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
    searchPlaceholder: 'Search number, supplier or reference…',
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
          if (!apLocked && canUpdate) acts.push({ act: 'post', title: acctT('postAp', 'Post to A/P'), icon: 'bi-check2-circle', class: 'btn-primary' });
        }
        if (tab === 'returns') {
          if (st !== 'posted' && canUpdate) acts.push({ act: 'post', title: 'Post return (decrease stock)', icon: 'bi-box-arrow-up', class: 'btn-outline-danger' });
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
      'reverse-books': (r) => runDocAction(r, 'reverse-books', 'Reverse books'),
      void: (r) => runDocAction(r, 'void', tab === 'returns' ? 'Void return' : 'Void invoice'),
    },
  });
  filterCtl = UI.bindDocListFilters(docDt, {
    prefix: 'pur',
    money: moneyTab,
    invoicePayFilters: tab === 'invoices',
    labels: tab === 'invoices' ? { posted: acctT('unpaid', 'Unpaid') } : {},
  });
};

/** Public read-only sales invoice (QR scan, no login). */
Pages.v = async function (parts) {
  const page = document.getElementById('page');
  if (parts[0] !== 'si' || !parts[1]) {
    if (page) page.innerHTML = UI.empty('Invalid link', 'This document link is not valid.');
    return;
  }
  const id = parts[1];
  const hashQuery = (location.hash.split('?')[1] || '');
  const v = new URLSearchParams(hashQuery).get('v') || new URLSearchParams(location.search.slice(1)).get('v');
  if (!v) {
    if (page) page.innerHTML = UI.empty('Invalid link', 'Missing verification code.');
    return;
  }
  const res = await fetch(
    AppAPI.base + '/public/sales-invoices/' + encodeURIComponent(id) + '?v=' + encodeURIComponent(v),
    { credentials: 'omit' },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Could not load invoice');
  const data = json.data || json;
  if (page) page.innerHTML = '';
  await UI.printInvoiceDoc({ ...data, view_token: v, public: true });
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
    invoices: apLocked ? [] : [['post', acctT('postAp', 'Post to A/P'), 'btn-primary']],
    returns: d.status === 'posted' ? [] : [['post', 'Post return (decrease stock)', 'btn-outline-danger']],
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
    'reverse-books': 'Reverses the journal entry and reports only. The invoice stays posted (not voided).',
    void: kind === 'returns'
      ? 'Voids this return: reverses stock, journal, and marks it void.'
      : 'Voids this invoice: reverses the journal, voids payments, and marks it void.',
    submit: 'Sends the request for approval.',
  };
  const draftEdit = (kind === 'invoices' || kind === 'returns' || kind === 'receipts')
    ? st === 'draft'
    : ['draft', 'pending'].includes(st);
  const canEdit = draftEdit && ['requests', 'orders', 'invoices', 'returns'].includes(kind) && canUpdate;
  const canRemove = draftEdit && canDelete;
  const workflowBtns = actions.filter((a) => {
    if (a[0] === 'void' || a[0] === 'reverse-books') return canDelete;
    if (kind === 'orders' && a[0] === 'approve') return canApprove;
    if (kind === 'orders' && (a[0] === 'receive' || a[0] === 'close-shortage')) return canReceive;
    if (kind === 'orders' && a[0] === 'return-stock') return canReturn;
    return canUpdate;
  }).map((a) => `<button type="button" class="btn btn-sm ${a[2] || 'btn-primary'}" data-a="${a[0]}">${a[1]}</button>`).join('');
  const headActions = [
    workflowBtns,
    canEdit ? '<button type="button" class="btn btn-sm btn-outline-primary" id="docEdit"><i class="bi bi-pencil"></i> Edit</button>' : '',
    canRemove ? '<button type="button" class="btn btn-sm btn-outline-danger" id="docRemove"><i class="bi bi-trash"></i> Remove</button>' : '',
    `<button type="button" class="btn btn-sm btn-outline-secondary" id="docPrint" data-page-print title="Print (Ctrl+P)"><i class="bi bi-printer"></i> Print</button>`,
    `<span data-doc-status>${kind === 'invoices' ? `<span class="inv-status-pair">${DT.invoiceDocBadge(d)}${DT.invoicePayBadge(d)}${DT.invoiceOverdueColumn(d)}</span>` : UI.badge(d.status)}</span>`,
  ].filter(Boolean).join('');
  const colCount = kind === 'orders' ? 9 : 5;
  const purchaseStatusHtml = (doc) => (kind === 'invoices'
    ? `<span class="inv-status-pair">${DT.invoiceDocBadge(doc)}${DT.invoicePayBadge(doc)}${DT.invoiceOverdueColumn(doc)}</span>`
    : UI.badge(doc.status));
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
          <div><span>Status</span><strong data-doc-status>${purchaseStatusHtml(d)}</strong></div>
          ${d.po_no && kind !== 'orders' ? `<div><span>PO</span><strong>${UI.esc(d.po_no)}</strong></div>` : ''}
          <div><span>Reference</span><strong>${UI.refCell(d.doc_reference || d.supplier_reference)}</strong></div>
          ${d.supplier_invoice_no ? `<div><span>Supplier inv.</span><strong>${UI.esc(d.supplier_invoice_no)}</strong></div>` : ''}
        </div>
      </div>
      <div class="pi-sheet-lines">
        <table class="table table-hover w-100 mb-0">
          <thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Ordered</th>${kind === 'orders' ? '<th class="text-end">Received</th><th class="text-end">Returned</th><th class="text-end">Short</th><th class="text-end">Left</th>' : ''}<th class="text-end">Price</th><th class="text-end">Total</th></tr></thead>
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
            return `<tr><td class="col-no">${n + 1}</td><td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}${excess > 0.0001 ? ` <span class="badge text-bg-warning">extra ${UI.qty(excess)}</span>` : ''}</td><td class="text-end">${UI.qty(qty)}</td>${kind === 'orders' ? `<td class="text-end">${UI.qty(got)}</td><td class="text-end">${UI.qty(returned)}</td><td class="text-end">${UI.qty(short)}</td><td class="text-end">${UI.qty(open)}</td>` : ''}<td class="text-end">${UI.money(price)}</td><td class="text-end fw-semibold">${UI.money(line)}</td></tr>`;
          }).join('') || `<tr><td colspan="${colCount}" class="text-muted text-center py-4">No items on this document.</td></tr>`}</tbody>
      </table>
    </div>
      <div class="pi-sheet-foot">
        <div class="text-muted small">${d.notes && !String(d.notes).startsWith('IMPORT|') ? UI.esc(d.notes) : ''}</div>
        <div class="pi-totals">
          <div><span>Order total</span><strong>${UI.money(orderTotal)}</strong></div>
          <div><span>Discount</span><strong>${UI.money(discount)}</strong></div>
          ${kind === 'orders' && returnedValue > 0.0001 ? `<div><span>Returns (stock + AP)</span><strong class="text-danger">−${UI.money(returnedValue)}</strong></div>` : ''}
          <div class="pi-grand"><span>${kind === 'orders' && returnedValue > 0.0001 ? 'Net payable' : 'Grand total'}</span><strong data-doc-grand>${UI.money(grand)}</strong></div>
        </div>
      </div>
    </div>`;
  if (window.RealtimeSync) {
    RealtimeSync.registerDetail({
      key: `detail:purchases:${kind}:${id}`,
      refresh: async () => {
        if (document.querySelector('.modal.show.erp-modal-doc form')) {
          UI.toast('This record was updated by another user.', 'warning');
          return;
        }
        const fresh = (await AppAPI.get('/purchases/' + kind + '/' + id)).data;
        document.querySelectorAll('[data-doc-status]').forEach((el) => { el.innerHTML = purchaseStatusHtml(fresh); });
        const g = Number(fresh.total_amount != null ? fresh.total_amount : grand);
        document.querySelectorAll('[data-doc-grand]').forEach((el) => { el.textContent = UI.money(g); });
      },
    });
  }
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
        : (b.dataset.a === 'reverse-books' ? 'Journal reversed — invoice unchanged' : 'Updated'),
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
        <input name="quantity" type="number" min="0" step="any" class="form-control" required placeholder="0">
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
      <input name="quantity" type="number" min="0" step="any" class="form-control" required placeholder="0">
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
    noDocRef: true,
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
    <div id="grnPreview" class="pi-grn-preview text-muted small">Select a purchase order to load its medicines.</div>`, async (d) => {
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
    try {
      await AppAPI.post('/purchases/receipts', { purchase_order_id: po.id, items, _internal: true });
      UI.toast('GRN drafted — post it to increase stock');
      location.hash = '#/purchases/receipts';
    } catch (e) {
      UI.toast(e.message || 'Could not create receipt', 'danger');
      throw e;
    }
  }, { size: 'erp-modal-sm' });
  const sel = el.querySelector('[name=purchase_order_id]');
  const preview = el.querySelector('#grnPreview');
  const showPo = async () => {
    if (!sel.value) { preview.innerHTML = 'Select a purchase order to load its medicines.'; preview.classList.add('text-muted'); return; }
    try {
      const po = (await AppAPI.get('/purchases/orders/' + sel.value)).data;
      const rows = (po.items || []).map((i, idx) => {
        const left = poLineOpen(i);
        return `<tr>
          <td class="col-no">${idx + 1}</td>
          <td>${UI.esc(i.product_name)}</td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td class="text-end">${UI.qty(i.qty_received || 0)}</td>
          <td class="text-end">${UI.qty(left)}</td>
          <td class="text-end" style="min-width:110px"><input class="form-control form-control-sm text-end" name="recv_${idx}" type="number" min="0" max="${left}" step="any" value="${left > 0 ? left : 0}" ${left <= 0 ? 'disabled' : ''}></td>
        </tr>`;
      }).join('');
      preview.classList.remove('text-muted');
      preview.innerHTML = `<div class="fw-semibold mb-1">${UI.esc(po.supplier_name || 'Supplier')} · ${UI.badge(po.status)}</div>
        <table class="table table-sm mb-0"><thead><tr><th class="col-no">No</th><th>Item name</th><th class="text-end">Ordered</th><th class="text-end">Received</th><th class="text-end">Left</th><th class="text-end">Receive now</th></tr></thead><tbody>${rows}</tbody></table>`;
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
  const colSpan = hasPrice ? 6 : 4;
  let medicines = [];
  let suppliers = [];
  try {
    const reqs = [AppAPI.get('/products/lookup')];
    if (hasSupplier) reqs.push(AppAPI.get('/lookups/suppliers'));
    const [medsRes, supsRes] = await Promise.all(reqs);
    medicines = UI.rowsFrom(medsRes);
    if (supsRes) suppliers = UI.rowsFrom(supsRes);
  } catch (err) {
    UI.error(err);
    return;
  }
  const medicineOptions = UI.productSelectOptions(medicines, 'cost');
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
    ? 'Select a purchase order to load medicines, or add a line below.'
    : 'Search any medicine and click Add.';
  const el = await UI.modalForm(opts.title, `
    <div id="piFormAlert" class="alert alert-danger d-none d-flex align-items-center" role="alert"></div>
    <div class="row g-2 mb-2">
      ${opts.fromPo ? `<div class="col-12">
        <label class="form-label">Purchase order</label>
        <select id="piPo" name="purchase_order_id" class="form-select lookup-skip"${(!existing && poRows.length) ? ' required' : ''}>${poOptions}</select>
        <div class="form-text">Only orders not yet billed (or whose invoice was voided). Supplier and medicines fill from the order.</div>
      </div>` : ''}
      ${hasSupplier ? `<div class="col-md-4 col-lg-5">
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
      <div class="col-md-2 col-lg-2">
        <label class="form-label">Status</label>
        <div class="erp-field-readonly">${UI.badge(existing?.status || 'draft')}</div>
      </div>
      ${opts.noDocRef ? '' : UI.docRefFieldHtml(existing?.doc_reference || existing?.supplier_reference || '')}
      ${opts.extraFields || ''}
    </div>
    <div class="quote-panel">
      <div class="quote-panel-head">Add medicines</div>
      <div class="pi-composer ${hasPrice ? '' : 'pi-composer-qty'}">
        <div>
          <label class="form-label">Item name</label>
          <div class="lookup-row">
            <select id="piProduct" class="form-select lookup-skip" placeholder="Search all medicines…">${medicineOptions}</select>
            <button type="button" class="btn btn-outline-primary lookup-add" id="piNewProduct" data-lookup="product" data-bound="1" title="Add new"><i class="bi bi-plus-lg"></i> New</button>
          </div>
        </div>
        <div>
          <label class="form-label">Qty</label>
          <input id="piQty" class="form-control erp-qty" type="number" min="0" step="any" value="1" data-erp-sentinel="1">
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
              <th class="col-no">No</th>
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
    if (!opts.noDocRef && UI.docRefMissing(d)) fail('Reference is required.');
    if (opts.fromPo && poRows.length && !existing && !d.purchase_order_id) fail('Select a purchase order to bill.');
    if (!items.length) fail('Add at least one medicine.');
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
    if (d.doc_reference != null && String(d.doc_reference).trim() !== '') {
      payload.doc_reference = String(d.doc_reference).trim();
    }
    if (d.supplier_reference != null) payload.supplier_reference = String(d.supplier_reference).trim();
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
    const disc = hasDiscount ? UI.readInputNumber(el.querySelector('#piDiscount'), 0) : 0;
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
        <td class="col-no">${i + 1}</td>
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
      opt.dataset.wac = UI.moneyInput(p.avg_cost ?? p.wac ?? 0);
      opt.dataset.cost = UI.moneyInput(UI.inventoryUnitCost(p));
      sel.appendChild(opt);
    }
    sel.dataset.unitId = p.unit_id || sel.selectedOptions[0]?.dataset.unitId || '';
    sel.dataset.sku = p.sku || '';
    sel.dataset.name = p.name || '';
    if (window.jQuery && $(sel).data('select2')) $(sel).val(id).trigger('change');
    else sel.value = id;
    if (hasPrice) {
      const unitCost = UI.inventoryUnitCost(p);
      el.querySelector('#piPrice').value = UI.moneyInput(unitCost > 0 ? unitCost : (p.price ?? p.cost_price ?? 0));
    }
  };
  const addItem = async () => {
    itemAlert('');
    const sel = el.querySelector('#piProduct');
    const productId = sel.value;
    if (!productId) { itemAlert('Search and select a medicine.'); return; }
    const qty = UI.readInputNumber(el.querySelector('#piQty'), 1);
    const price = hasPrice ? UI.readInputNumber(el.querySelector('#piPrice'), 0) : 0;
    if (!(qty > 0)) { itemAlert('Quantity must be greater than zero.'); return; }
    if (hasPrice && (price < 0 || Number.isNaN(price))) { itemAlert('Price cannot be negative.'); return; }
    let p;
    try {
      p = (await AppAPI.get('/products/' + productId)).data;
    } catch (err) {
      itemAlert(err.message || 'Could not load medicine.');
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
    const piQ = el.querySelector('#piQty');
    if (piQ) {
      piQ.value = '1';
      piQ.dataset.erpSentinel = '1';
      delete piQ.dataset.erpRestoreSentinel;
    }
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
        if (hasPrice) {
          el.querySelector('#piPrice').value = UI.moneyInput(UI.inventoryUnitCost({
            avg_cost: opt?.dataset.wac,
            cost_price: opt?.dataset.cost,
            quantity: opt?.dataset.stock || 1,
          }));
        }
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
    if (row?.id) await fillProduct(row);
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
        unit_name: i.unit_name || '',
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
  UI.whenModalShown(el, () => {
    UI.bindMoneyInputs(el);
    bindPiLookups();
  });
  if (existing) {
    const dateEl = el.querySelector('[name=date]');
    if (dateEl) dateEl.value = existing.invoice_date || existing.po_date || existing.request_date || existing.return_date || today;
    const notes = el.querySelector('[name=notes]');
    if (notes && existing.notes) notes.value = existing.notes;
    const docRefEl = el.querySelector('[name=doc_reference]');
    if (docRefEl) docRefEl.value = existing.doc_reference || existing.supplier_reference || '';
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
  const allTabs = [['quotations', 'Quotations'], ['invoices', acctT('salesInvoice', 'Sales invoice') + 's'], ['returns', acctT('salesReturn', 'Sales returns')]];
  const requested = parts[0] || 'invoices';
  if (!parts[1] && ['orders', 'deliveries'].includes(requested)) {
    location.hash = '#/sales/invoices';
    return;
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
    quotations: { list: '/sales/quotations', title: 'Quotations', newLabel: 'New quotation', headers: ['No', 'Customer', 'Reference', 'Date', 'Status', 'Total'], keys: ['id', 'customer_name', 'reference', 'quotation_date', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.quotation_no, { href: '#/sales/quotations/' + r.id }), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.refCell(r.doc_reference), UI.date(r.quotation_date), UI.badge(r.status === 'draft' ? 'quote' : r.status), UI.money(r.total_amount)], create: () => Pages.quoteForm(), open: (id) => { location.hash = '#/sales/quotations/' + id; } },
    orders: { list: '/sales/orders', title: 'Sales orders', newLabel: 'New SO', headers: ['No', 'Customer', 'Reference', 'Date', 'Status', 'Total'], keys: ['id', 'customer_name', 'reference', 'so_date', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.so_no, { href: '#/sales/orders/' + r.id }), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.refCell(r.doc_reference), UI.date(r.so_date), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.soForm(), open: (id) => location.hash = '#/sales/orders/' + id },
    deliveries: { list: '/sales/deliveries', title: 'Deliveries', newLabel: 'New delivery', headers: ['No', 'Date', 'Status'], keys: ['id', 'delivery_date', 'status'], cells: (r) => [UI.idLink(r.delivery_no, { href: '#/sales/deliveries/' + r.id }), UI.date(r.delivery_date), UI.badge(r.status)], create: () => Pages.dnForm(), open: (id) => location.hash = '#/sales/deliveries/' + id },
    invoices: { list: '/sales/invoices', title: acctT('salesInvoice', 'Sales invoice') + 's', newLabel: 'New sales invoice', headers: ['No', 'Customer', 'Source', 'Reference', 'Date', 'Doc', 'Payment', 'Overdue', 'Total', acctT('amountPaid', 'Amount paid')], keys: ['id', 'customer_name', '_source', 'reference', 'invoice_date', '_doc', '_pay', '_overdue', 'total_amount', 'paid_amount'], cells: (r) =>
      [UI.idLink(r.invoice_no, { href: '#/sales/invoices/' + r.id }), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), DT.invoiceSourceBadge(r), UI.refCell(r.doc_reference), UI.date(r.invoice_date), DT.invoiceDocBadge(r), DT.invoicePayBadge(r), DT.invoiceOverdueColumn(r), UI.money(r.total_amount), UI.money(r.paid_gross != null ? r.paid_gross : r.paid_amount)],
    create: () => Pages.siForm(), open: (id) => location.hash = '#/sales/invoices/' + id },
    returns: { list: '/sales/returns', title: acctT('salesReturn', 'Sales returns'), newLabel: acctT('newSalesReturn', 'New sales return'), headers: ['No', 'Customer', 'Reference', 'Date', 'Status', 'Total'], keys: ['id', 'customer_name', 'reference', 'return_date', 'status', 'total_amount'], cells: (r) => [UI.idLink(r.return_no, { href: '#/sales/returns/' + r.id }), UI.patientDisplayName({ name: r.customer_name, customer_name: r.customer_name }), UI.refCell(r.doc_reference), UI.date(r.return_date), UI.badge(r.status), UI.money(r.total_amount)], create: () => Pages.sretForm(), open: (id) => location.hash = '#/sales/returns/' + id },
  };
  const cfg = map[tab];
  const statusOpts = {
    quotations: [['draft', 'Quote (draft)'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['converted', 'Converted'], ['cancelled', 'Cancelled']],
    orders: [['draft', 'Draft'], ['confirmed', 'Confirmed'], ['partial', 'Partial'], ['fulfilled', 'Fulfilled'], ['cancelled', 'Cancelled']],
    deliveries: [['draft', 'Draft'], ['posted', 'Posted']],
    invoices: invStatusFilterOpts(false),
    returns: [['draft', 'Draft'], ['posted', acctT('posted', 'Posted')], ['void', acctT('void', 'Void')]],
  }[tab] || [];
  const moneyTab = tab === 'invoices' || tab === 'orders' || tab === 'quotations' || tab === 'returns';
  const salesHeadActions = () => (ERP.canTabAction('sales', tab, 'insert')
    ? `<button class="btn btn-primary btn-sm" type="button" id="nd"><i class="bi bi-plus-lg"></i> ${cfg.newLabel}</button>`
    : '');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Sales',
      subtitle: tab === 'invoices'
        ? 'Invoices from POS, pharmacy dispensing, and manual billing'
        : cfg.title,
      actions: salesHeadActions(),
    })}
    ${UI.pills(tabs, tab, '#/sales/')}
    ${UI.docListFilters({
      statuses: statusOpts,
      prefix: 'sal',
      money: false,
      summary: tab === 'invoices',
      from: tab === 'invoices' ? UI.isoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) : '',
      to: tab === 'invoices' ? UI.isoDate(new Date()) : '',
    })}
    <div class="table-shell"><table id="docTable" class="table table-hover w-100"></table></div>`;
  const snd = document.getElementById('nd');
  if (snd) snd.onclick = cfg.create;
  const canUpdateInv = ERP.canTabAction('sales', 'invoices', 'update');
  const postSalesInvoiceFromList = async (r, cash) => {
    const id = r.id;
    if (cash) {
      try {
        const ok = await confirmPostCashSale(id, r, { confirmText: acctT('postCashSale', 'Post cash sale') });
        if (ok) salDt.ajax.reload(null, false);
      } catch (err) {
        const errors = err?.payload?.errors || {};
        if (errors.product_id != null || errors.line) {
          try {
            sessionStorage.setItem('erp_sales_line_err', JSON.stringify({
              kind: 'invoices',
              id: String(id),
              product_id: errors.product_id != null ? Number(errors.product_id) : null,
              product_name: errors.product_name || '',
              line: errors.line || null,
              message: UI.cleanMessage(err?.message || err) || 'Line error',
            }));
          } catch (_) { /* ignore */ }
          location.hash = '#/sales/invoices/' + id;
        } else {
          UI.error(err);
        }
      }
      return;
    }
    const title = 'Post credit';
    const text = 'Post credit: qadarka wuxuu ku darayaa customer balance (AR). Marka lacag la qaato isticmaal Receive payment.';
    const ok = await UI.confirmApi({
      title: title + '?',
      text,
      confirmText: title,
      success: 'Updated',
      request: () => AppAPI.post('/sales/invoices/' + id + '/post', {}),
      onFail: (err) => {
        const errors = err?.payload?.errors || {};
        if (errors.product_id != null || errors.line) {
          try {
            sessionStorage.setItem('erp_sales_line_err', JSON.stringify({
              kind: 'invoices',
              id: String(id),
              product_id: errors.product_id != null ? Number(errors.product_id) : null,
              product_name: errors.product_name || '',
              line: errors.line || null,
              message: UI.cleanMessage(err?.message || err) || 'Line error',
            }));
          } catch (_) { /* ignore */ }
          location.hash = '#/sales/invoices/' + id;
        }
      },
    });
    if (ok) salDt.ajax.reload(null, false);
  };
  const salDt = DT.server('#docTable', {
    url: cfg.list,
    buttons: true,
    ordering: true,
    order: [[0, 'desc']],
    searchPlaceholder: 'Search number or patient…',
    reportFooter: tab === 'invoices',
    onPayload: tab === 'invoices'
      ? (payload) => {
        paintSalInvoiceSummary(payload);
        syncSalInvoiceListFooter(payload);
      }
      : undefined,
    columns: [
      ...cfg.headers.map((h, i) => ({ title: h, data: cfg.keys[i], name: cfg.keys[i], defaultContent: '', render: (_, __, row) => cfg.cells(row)[i] })),
      DT.actionCol((r) => {
        const acts = [{ act: 'view', title: 'View details', icon: 'bi-eye' }];
        if (tab === 'invoices') {
          acts.push({ act: 'print', title: 'Print', icon: 'bi-printer' });
          const st = String(r.status || '').toLowerCase();
          if (st === 'draft' && canUpdateInv) {
            acts.push({
              act: 'post',
              title: 'Post credit (customer AR)',
              icon: 'bi-journal-text',
              class: 'btn-primary',
            });
            acts.push({
              act: 'postcash',
              title: 'Post cash sale (default cash wallet)',
              icon: 'bi-cash-coin',
              class: 'btn-success',
            });
          }
        }
        if (tab === 'quotations') {
          const st = String(r.status || '').toLowerCase();
          if (['draft', 'sent', 'accepted'].includes(st) && ERP.canTabAction('sales', 'quotations', 'update')) {
            acts.push({ act: 'convert', title: 'Convert to invoice', icon: 'bi-arrow-right-circle' });
          }
        }
        return DT.rowActions(r, acts);
      }),
    ],
    on: {
      view: (r) => cfg.open(r.id),
      convert: async (r) => {
        const loc = Number(ERP.session?.context?.location_id || 0);
        if (!loc) {
          UI.error(new Error('Select a store in the header before converting to an invoice.'));
          return;
        }
        const ok = await UI.confirmApi({
          title: 'Convert to invoice?',
          text: 'Creates a draft sales invoice with the same customer and lines. Post it from Invoices when ready.',
          confirmText: 'Convert to invoice',
          success: 'Draft invoice created',
          request: () => AppAPI.post('/sales/quotations/' + r.id + '/convert', { location_id: loc }),
        });
        if (ok?.data?.id) location.hash = '#/sales/invoices/' + ok.data.id;
        else if (ok) ERP.route();
      },
      print: async (r) => {
        const pr = await AppAPI.get('/sales/invoices/' + r.id + '/print');
        UI.printInvoiceDoc({ ...pr.data, docRoute: 'sales/invoices/' + r.id });
      },
      post: (r) => postSalesInvoiceFromList(r, false),
      postcash: (r) => postSalesInvoiceFromList(r, true),
    },
  });
  const salFilters = UI.bindDocListFilters(salDt, {
    prefix: 'sal',
    money: false,
    invoicePayFilters: tab === 'invoices',
    labels: tab === 'invoices' ? { posted: acctT('unpaid', 'Unpaid') } : {},
  });
  if (tab === 'invoices') salFilters.apply();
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
      ? (docVoidReverseLocked('invoices') ? [] : [['reverse-draft', 'Reverse to draft', 'btn-outline-primary']])
      : (st === 'void'
        ? (docVoidReverseLocked('invoices') ? [] : [['reverse-draft', 'Reverse to draft', 'btn-outline-primary']])
        : [['post', acctT('postCreditSale', 'Post credit sale'), 'btn-primary'], ['postcash', acctT('postCashSale', 'Post cash sale'), 'btn-success']]),
    returns: st === 'posted'
      ? (docVoidReverseLocked('returns') ? [] : [['void', 'Void', 'btn-outline-danger'], ['reverse-draft', 'Reverse to draft', 'btn-outline-primary']])
      : (st === 'void'
        ? (docVoidReverseLocked('returns') ? [] : [['reverse-draft', 'Reverse to draft', 'btn-outline-primary']])
        : [['post', 'Post return', 'btn-outline-danger']]),
  }[kind] || [];
  const canUpdate = ERP.canTabAction('sales', kind, 'update');
  const canDelete = ERP.canTabAction('sales', kind, 'delete');
  const draftEdit = kind === 'quotations' ? ['draft', 'sent', 'accepted'].includes(st) : st === 'draft';
  const canEdit = draftEdit && ['quotations', 'orders', 'invoices', 'returns'].includes(kind) && canUpdate;
  const canRemove = draftEdit && canDelete;
  const canPayInv = kind === 'invoices'
    && (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'))
    && ['posted', 'partial', 'unpaid'].includes(st);
  const invoiceDue = (inv) => {
    if (inv.balance_due != null && !Number.isNaN(Number(inv.balance_due))) {
      return Math.max(0, Number(inv.balance_due));
    }
    const net = inv.net_total != null ? Number(inv.net_total) : Number(inv.total_amount || 0);
    return Math.max(0, net - Number(inv.paid_amount || 0));
  };
  const dueAmt = invoiceDue(d);
  // Cash the customer actually handed over: paid_amount is net of refunds.
  const paidShown = Number(d.paid_gross != null ? d.paid_gross : (d.paid_amount || 0));
  const payBtn = canPayInv && dueAmt > 0.0001
    ? `<button type="button" class="btn btn-sm btn-success" id="docPay"><i class="bi bi-cash-coin"></i> ${acctT('recordReceipt', 'Record receipt')}</button>`
    : '';
  const returnBtn = (kind === 'invoices' && posted && ERP.canTabAction('sales', 'returns', 'insert'))
    ? '<button type="button" class="btn btn-sm btn-outline-warning" id="docSalesReturn"><i class="bi bi-arrow-return-left"></i> Sales return</button>'
    : '';
  const workflowBtns = actions.filter((a) => {
    const isDel = a[0] === 'void' || a[0] === 'cancel';
    return isDel ? canDelete : canUpdate;
  }).map((a) => `<button type="button" class="btn btn-sm ${a[2] || 'btn-primary'}" data-a="${a[0]}">${a[1]}</button>`).join('');
  const printBtn = kind === 'invoices'
    ? '<button type="button" class="btn btn-sm btn-outline-secondary" id="printInv"><i class="bi bi-printer"></i> Print</button>'
    : '';
  const date = d.invoice_date || d.quotation_date || d.so_date || d.delivery_date || d.return_date || '';
  const invDay = String(date || '').slice(0, 10);
  const profitReportBtn = (kind === 'invoices' && posted && ERP.canReport('invoice_profitability', 'sales'))
    ? '<a class="btn btn-sm btn-outline-info" href="#" id="docProfitRep">'
      + '<i class="bi bi-pie-chart me-1"></i>Cost &amp; profit</a>'
    : '';
  const kindTitle = { quotations: 'Quotation', orders: 'Sales order', deliveries: 'Delivery', invoices: 'Sales invoice', returns: 'Sales return' }[kind] || 'Sales document';
  const items = d.items || [];
  const subtotal = Number(d.subtotal != null ? d.subtotal : items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_price || 0), 0));
  const discount = Number(d.discount_amount || 0);
  const taxAmt = Number(d.tax_amount || 0);
  const grand = Number(d.total_amount != null ? d.total_amount : (subtotal - discount - taxAmt));
  const statusHtml = kind === 'invoices'
    ? `<span class="inv-status-pair">${DT.invoiceDocBadge(d)}${DT.invoicePayBadge(d)}${DT.invoiceOverdueColumn(d)}</span>`
    : UI.badge(kind === 'quotations' && st === 'draft' ? 'quote' : d.status);
  const savedErr = readLineErr();
  // Invoice source (prescription / visit / POS / walk-in …) comes from the
  // document that raised the invoice. Only invoices carry it; the link is
  // rendered only when the API returned a route the user may open.
  const src = (kind === 'invoices' && d.source && typeof d.source === 'object') ? d.source : null;
  const srcRef = src && src.ref
    ? (src.route ? UI.idLink(src.ref, { href: src.route }) : UI.esc(src.ref))
    : '';
  const srcMeta = src ? `<div class="doc-source-line">
      <span class="text-muted">Source</span>
      ${DT.invoiceSourceBadge({ source_code: src.code, source_label: src.label, source_ref: src.ref })}
      ${src.detail ? `<span class="small text-muted">${UI.esc(src.detail)}</span>` : ''}
    </div>` : '';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(no),
      subtitle: kindTitle,
      back: '#/sales/' + kind,
      actions: [
        payBtn,
        returnBtn,
        profitReportBtn,
        workflowBtns,
        canEdit ? '<button type="button" class="btn btn-sm btn-outline-primary" id="docEdit"><i class="bi bi-pencil"></i> Edit</button>' : '',
        canRemove ? '<button type="button" class="btn btn-sm btn-outline-danger" id="docRemove"><i class="bi bi-trash"></i> Remove</button>' : '',
        printBtn,
        `<span data-doc-status>${statusHtml}</span>`,
      ].filter(Boolean).join(''),
    })}
    <div id="docLineErr" class="alert alert-danger d-flex align-items-start gap-2 ${savedErr ? '' : 'd-none'} mb-3" role="alert"></div>
    <div class="pi-sheet">
      <div class="pi-sheet-head">
        <div>
          <div class="pi-kicker">Customer</div>
          <div class="pi-supplier">${UI.esc(UI.patientDisplayName({ name: d.customer_name, customer_name: d.customer_name, code: d.customer_code }))}</div>
          ${d.customer_phone ? `<div class="text-muted small">${UI.esc(d.customer_phone)}</div>` : ''}
        </div>
        <div class="pi-meta">
          <div><span>Date</span><strong>${UI.date(date)}</strong></div>
          <div><span>Reference</span><strong>${UI.refCell(d.doc_reference)}</strong></div>
          ${src ? `<div><span>Source</span><strong>${UI.esc(src.label || 'Unknown / Legacy Source')}</strong>${srcRef ? `<div class="small">${srcRef}</div>` : ''}</div>` : ''}
          <div><span>Status</span><strong data-doc-status>${statusHtml}</strong></div>
          ${d.due_date ? `<div><span>Due</span><strong>${UI.date(d.due_date)}</strong></div>` : ''}
          ${kind === 'returns' && d.sales_invoice_id && d.invoice_no ? `<div><span>Invoice</span><strong>${UI.idLink(d.invoice_no, { href: '#/sales/invoices/' + d.sales_invoice_id })}</strong></div>` : ''}
        </div>
      </div>
      ${srcMeta}
      <div class="pi-sheet-lines">
        <table class="table table-hover w-100 mb-0">
          <thead><tr><th class="col-no">No</th><th>Product</th><th>Unit</th><th class="text-end">Qty</th><th class="text-end">Price</th><th class="text-end">Total</th></tr></thead>
          <tbody id="docLinesBody">${items.map((i, n) => `<tr data-product-id="${UI.esc(i.product_id)}"><td class="col-no">${n + 1}</td><td>${UI.esc(i.product_name || '')}${i.sku ? ` <span class="text-muted small">${UI.esc(i.sku)}</span>` : ''}</td><td>${UI.esc(i.unit_name || '—')}</td><td class="text-end">${UI.qty(i.quantity)}</td><td class="text-end">${UI.money(i.unit_price || 0)}</td><td class="text-end fw-semibold">${UI.money(i.line_total || 0)}</td></tr>`).join('') || '<tr><td colspan="7" class="text-muted text-center py-4">No items on this document.</td></tr>'}</tbody>
      </table>
    </div>
      <div class="pi-sheet-foot">
        <div class="text-muted small">${d.notes && !String(d.notes).startsWith('IMPORT|') ? UI.esc(d.notes) : ''}</div>
        <div class="pi-totals">
          <div><span>Subtotal</span><strong>${UI.money(subtotal)}</strong></div>
          <div><span>Discount</span><strong>${UI.money(discount)}</strong></div>
          ${kind === 'invoices' && taxAmt > 0.0001 ? `<div><span>Tax (VAT)</span><strong>${UI.money(taxAmt)}</strong></div>` : ''}
          <div class="pi-grand"><span>Grand total</span><strong data-doc-grand>${UI.money(grand)}</strong></div>
          ${kind === 'invoices' && Number(d.returned_total) > 0.0001 ? `<div><span>Sales returns</span><strong>−${UI.money(d.returned_total)}</strong></div>` : ''}
          ${kind === 'invoices' && Number(d.net_total) > 0.0001 && Number(d.returned_total) > 0.0001 ? `<div><span>Net after returns</span><strong>${UI.money(d.net_total)}</strong></div>` : ''}
          ${d.paid_amount != null ? `<div><span>${kind === 'invoices' && Number(d.refunded_total) > 0.0001 ? 'Paid (received)' : 'Paid'}</span><strong data-doc-paid>${UI.money(paidShown)}</strong></div>` : ''}
          ${kind === 'invoices' && Number(d.refunded_total) > 0.0001 ? `<div><span>Refunded</span><strong class="text-danger" data-doc-refunded>−${UI.money(d.refunded_total)}</strong></div>` : ''}
          ${kind === 'invoices' ? `<div data-doc-due-wrap class="${dueAmt > 0.0001 ? '' : 'd-none'}"><span>Due</span><strong data-doc-due>${UI.money(dueAmt)}</strong></div>` : ''}
        </div>
      </div>
    </div>`;
  if (savedErr) paintLineErr(savedErr);
  const applySalesDocLive = (fresh) => {
    if (document.querySelector('.modal.show.erp-modal-doc form')) {
      UI.toast('This record was updated by another user.', 'warning');
      return;
    }
    const st = String(fresh.status || '');
    const liveStatus = kind === 'invoices'
      ? DT.moneyStatus(fresh.status, fresh)
      : UI.badge(kind === 'quotations' && st === 'draft' ? 'quote' : fresh.status);
    document.querySelectorAll('[data-doc-status]').forEach((el) => { el.innerHTML = liveStatus; });
    const g = Number(fresh.total_amount != null ? fresh.total_amount : grand);
    document.querySelectorAll('[data-doc-grand]').forEach((el) => { el.textContent = UI.money(g); });
    if (fresh.paid_amount != null) {
      const paidFresh = Number(fresh.paid_gross != null ? fresh.paid_gross : fresh.paid_amount);
      document.querySelectorAll('[data-doc-paid]').forEach((el) => { el.textContent = UI.money(paidFresh); });
    }
    const due = invoiceDue(fresh);
    const dueWrap = document.querySelector('[data-doc-due-wrap]');
    const dueEl = document.querySelector('[data-doc-due]');
    if (dueWrap && dueEl) {
      dueWrap.classList.toggle('d-none', !(kind === 'invoices' && due > 0.0001));
      dueEl.textContent = UI.money(due);
    }
  };
  if (window.RealtimeSync) {
    RealtimeSync.registerDetail({
      key: `detail:sales:${kind}:${id}`,
      refresh: async () => {
        const fresh = (await AppAPI.get('/sales/' + kind + '/' + id)).data;
        applySalesDocLive(fresh);
      },
    });
  }
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    const act = b.dataset.a === 'postcash' ? 'post' : b.dataset.a;
    if (act === 'post' && kind === 'returns') {
      try {
        const ok = await confirmPostSalesReturn(id);
        if (ok) {
          clearLineErr();
          ERP.route();
        }
      } catch (err) {
        paintLineErr(writeLineErr(err));
        UI.error(err);
      }
      return;
    }
    if (b.dataset.a === 'postcash' && kind === 'invoices') {
      try {
        const ok = await confirmPostCashSale(id, d, { confirmText: b.textContent.trim() });
        if (ok) {
          clearLineErr();
          ERP.route();
        }
      } catch (err) {
        paintLineErr(writeLineErr(err));
        UI.error(err);
      }
      return;
    }
    let body = act === 'convert' ? { location_id: ERP.session.context.location_id } : {};
    const postCashHint = '';
    const postCreditHint = act === 'post' && b.dataset.a !== 'postcash' && kind === 'invoices'
      ? 'Post credit: qadarka wuxuu ku darayaa customer balance (AR). Marka lacag la qaato isticmaal Receive payment.'
      : '';
    const postReturnHint = act === 'post' && kind === 'returns'
      ? 'Posts sales return: Dr Sales Returns, Cr AR and/or refund wallet; restocks sellable lines. Original invoice stays unchanged.'
      : '';
    const ok = await UI.confirmApi({
      title: b.textContent.trim() + '?',
      text: act === 'void'
        ? 'Voids this document: reverses journal, stock and marks it void (cannot edit).'
        : (act === 'reverse-draft'
          ? (kind === 'invoices'
            ? 'Reverses journal, stock, and cash/receipt legs where applicable, then returns the invoice to Draft so you can edit and post again.'
            : 'Reverses journal, stock, and refund legs where applicable, then returns the document to Draft so you can edit and post again.')
          : (act === 'convert' && kind === 'quotations'
            ? 'Creates a draft sales invoice with the same customer, lines and totals. You can post it from Invoices.'
            : (postCashHint || postCreditHint || postReturnHint || 'Confirm this sales action.'))),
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
      if (act === 'convert' && kind === 'quotations' && ok.data?.id) {
        location.hash = '#/sales/invoices/' + ok.data.id;
        return;
      }
      ERP.route();
    }
  });
  document.getElementById('printInv')?.addEventListener('click', async () => {
    const pr = await AppAPI.get('/sales/invoices/' + id + '/print');
    UI.printInvoiceDoc(pr.data);
  });
  document.getElementById('docProfitRep')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (typeof Pages.openReport !== 'function') {
      location.hash = '#/reports/sales/invoice_profitability';
      return;
    }
    Pages.openReport('sales', 'invoice_profitability', {
      invoice_id: String(id),
      ...(invDay ? { from: invDay, to: invDay } : {}),
    });
  });
  document.getElementById('docSalesReturn')?.addEventListener('click', () => {
    if (typeof Pages.sretFormFromInvoice === 'function') {
      Pages.sretFormFromInvoice(d);
    }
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
    const removeHint = kind === 'invoices'
      ? 'Only draft invoices can be removed. Posted invoices must use Reverse to draft first.'
      : 'This cannot be undone.';
    const ok = await UI.confirmApi({
      title: 'Remove this draft?',
      text: removeHint,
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
  const editId = Number(existing?.id || 0);
  const isEdit = editId > 0;
  const meta = {
    quotations: { title: isEdit ? 'Edit quotation' : 'New quotation', submit: isEdit ? 'Save changes' : 'Save quotation', endpoint: isEdit ? '/sales/quotations/' + editId + '/update' : '/sales/quotations', success: isEdit ? 'Quotation updated' : 'Quotation created successfully', hash: '#/sales/quotations', extraUntil: true, needStore: false },
    invoices: { title: isEdit ? 'Edit invoice' : 'New invoice', submit: isEdit ? 'Save changes' : 'Save invoice', endpoint: isEdit ? '/sales/invoices/' + editId + '/update' : '/sales/invoices', success: isEdit ? 'Invoice updated' : 'Invoice drafted', hash: '#/sales/invoices', extraUntil: false, needStore: true },
    orders: { title: isEdit ? 'Edit sales order' : 'New sales order', submit: isEdit ? 'Save changes' : 'Save order', endpoint: isEdit ? '/sales/orders/' + editId + '/update' : '/sales/orders', success: isEdit ? 'Order updated' : 'SO created', hash: '#/sales/orders', extraUntil: false, needStore: true },
    returns: { title: isEdit ? 'Edit return' : 'New sales return', submit: isEdit ? 'Save changes' : 'Save return', endpoint: isEdit ? '/sales/returns/' + editId + '/update' : '/sales/returns', success: isEdit ? 'Return updated' : 'Return drafted', hash: '#/sales/returns', extraUntil: false, needStore: true },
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
  let medicines = [];
  let walletOpts = '';
  let defaultWalletId = '';
  const showInvPay = kind === 'invoices' && (!existing || String(existing.status || 'draft') === 'draft');
  const showRetRefund = kind === 'returns';
  const hideDocRef = kind === 'invoices';
  const hideUnit = kind === 'quotations';
  /** Sales documents: composer row (product, unit, qty, price) + Add item — not auto-add on pick. */
  const lineEditMode = false;
  const showRetInv = kind === 'returns';
  const linkInv = kind === 'returns'
    ? (existing?._linkInvoice || (existing?.sales_invoice_id && (existing?.invoice_no || existing?.linked_invoice_no)
      ? { id: existing.sales_invoice_id, invoice_no: existing.invoice_no || existing.linked_invoice_no }
      : null))
    : null;
  let invoiceLinesForReturn = Array.isArray(existing?._invoiceLines) ? existing._invoiceLines : [];
  let retDocCtx = {
    branch_id: branchId,
    location_id: storeId,
    invoice_date: null,
    invoice_no: linkInv?.invoice_no || '',
    invoice_subtotal: 0,
    invoice_discount: 0,
    invoice_total: 0,
    refund_money_account_id: 0,
    invoice_paid: 0,
  };
  const showRetRestock = kind === 'returns';
  const lineColspan = (hideUnit ? 6 : 7) + (showRetRestock ? 1 : 0);
  const retInvPreset = existing?.sales_invoice_id
    ? `<option value="${existing.sales_invoice_id}" selected>${UI.esc(existing.invoice_no || existing.linked_invoice_no || ('Invoice #' + existing.sales_invoice_id))}</option>`
    : (linkInv?.id ? `<option value="${linkInv.id}" selected>${UI.esc(linkInv.invoice_no)}</option>` : '');
  let retInvBlock = '';
  try {
    const reqs = [
      AppAPI.get('/customers?lookup=1'),
      AppAPI.get('/products/lookup'),
    ];
    if (showInvPay || showRetRefund) {
      reqs.push(AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })));
    }
    const results = await Promise.all(reqs);
    customers = results[0];
    medicines = UI.rowsFrom(results[1]);
    if (showInvPay || showRetRefund) {
      const rows = results[2]?.data?.rows || results[2]?.data || [];
      const wallets = rows.filter((r) => ['cash', 'bank', 'mobile', 'wallet'].includes(String(r.account_type || '').toLowerCase()));
      const pick = wallets.find((r) => Number(r.branch_id) === branchId)
        || wallets.find((r) => String(r.account_type).toLowerCase() === 'cash')
        || wallets[0];
      defaultWalletId = pick?.id ? String(pick.id) : '';
      walletOpts = wallets.map((w) =>
        `<option value="${w.id}"${String(w.id) === defaultWalletId ? ' selected' : ''}>${UI.esc(w.name)}${w.account_type ? ' · ' + UI.esc(w.account_type) : ''}</option>`
      ).join('') || '<option value="">No wallet — add under Money accounts</option>';
    }
  } catch (err) {
    UI.error(err);
    return;
  }
  if (showRetInv) {
    retInvBlock = `
      <div class="col-12">
        <label class="form-label" for="retInvoice">Sales invoice</label>
        <select id="retInvoice" name="sales_invoice_id" class="form-select lookup-skip" required>
          <option value="">Search invoice no or customer…</option>
          ${retInvPreset}
        </select>
        <div class="form-text">Posted, paid, or partial invoices. Picking one fills customer, branch, store, and returnable lines.</div>
        <div id="retInvMeta" class="small text-muted mt-1${retDocCtx.invoice_no ? '' : ' d-none'}"></div>
      </div>
      <div id="retRefundWrap" class="col-12 d-none">
        <div class="row g-2 align-items-end">
          <div class="col-md-6">
            <label class="form-label" for="retRefundMethod">Money</label>
            <select id="retRefundMethod" name="refund_method" class="form-select form-select-sm">
              <option value="credit">Customer credit / reduce debt</option>
              <option value="wallet">Refund cash / bank / wallet</option>
            </select>
            <div class="form-text" id="retRefundHint"></div>
          </div>
          <div class="col-md-6" id="retDraftWalletWrap">
            <label class="form-label" for="retMoneyAcctDraft">Refund from account</label>
            <select id="retMoneyAcctDraft" name="money_account_id" class="form-select form-select-sm">
              <option value="">Select account…</option>
              ${walletOpts}
            </select>
            <div class="form-text">Filled from the invoice payment when available.</div>
          </div>
        </div>
      </div>`;
  }
  const today = new Date().toISOString().slice(0, 10);
  const docDate = existing?.invoice_date || existing?.quotation_date || existing?.so_date || existing?.return_date || today;
  const defaultCustomerId = existing?.customer_id
    || UI.walkInCustomerId(customers?.data?.rows || customers?.data || []);
  const items = [];
  /** Sales invoices: optional VAT 5% (checkbox). Off by default; posts to tax wallet / liability when on. */
  const INVOICE_VAT_PERCENT = 5;
  const vatInitiallyOn = kind === 'invoices' && !!existing && (
    Number(existing.tax_amount || 0) > 0.0001
    || (existing.items || []).some((i) => Number(i.tax_rate || 0) > 0.0001)
  );
  let el;
  const getInvoiceVatRate = () => {
    if (kind !== 'invoices') return 0;
    return el?.querySelector('#invApplyVat')?.checked ? INVOICE_VAT_PERCENT : 0;
  };
  const calcInvoiceTotals = () => {
    const sub = items.reduce((s, it) => s + Number(it.qty) * Number(it.unit_price), 0);
    if (kind === 'returns') {
      const invSub = Number(retDocCtx.invoice_subtotal || 0);
      const invDisc = Number(retDocCtx.invoice_discount || 0);
      const invTotal = Number(retDocCtx.invoice_total || 0);
      if (invSub > 0.0001 && invTotal >= 0) {
        const share = Math.min(1, Math.max(0, sub / invSub));
        const disc = Math.round(invDisc * share * 100) / 100;
        const grand = Math.round(sub * (invTotal / invSub) * 100) / 100;
        return { sub, disc, tax: 0, grand, net: grand, returnShare: share };
      }
    }
    const disc = UI.readInputNumber(el?.querySelector('#quoteDiscTotal'), 0);
    const net = Math.max(0, sub - disc);
    const rate = getInvoiceVatRate();
    const tax = rate > 0
      ? Math.round((net * rate / 100) * 100) / 100
      : 0;
    // VAT on net sales (subtotal − discount); customer pays net + VAT (revenue = net, tax liability = tax).
    const grand = Math.max(0, rate > 0 ? net + tax : net);
    return { sub, disc, tax, grand, net };
  };
  const calcGrand = () => calcInvoiceTotals().grand;
  const invPayBlock = showInvPay ? `
        <div class="card-soft inv-pay-block inv-pay-row mt-2">
          <div class="row g-2 align-items-start">
            <div class="col-12 col-md-6">
              <div class="form-check mb-1 inv-pay-check">
                <input class="form-check-input" type="checkbox" id="invUnpaidAr" name="post_credit" value="1" checked>
                <label class="form-check-label fw-semibold" for="invUnpaidAr">Unpaid — accounts receivable</label>
              </div>
              <div class="form-text ms-4 mb-2">Check to post the full total on customer A/R when you save (no cash movement).</div>
              <div class="form-check mb-0 inv-pay-check">
                <input class="form-check-input" type="checkbox" id="invPayNow" name="pay_now" value="1">
                <label class="form-check-label fw-semibold" for="invPayNow">Paid now (cash / wallet)</label>
              </div>
              <div class="form-text ms-4">Check to record payment when you save.</div>
              <div id="invWalkInPayHint" class="form-text ms-4 text-info d-none">Walk-in: save as draft (no dayn), or check Paid now to post with full cash.</div>
            </div>
            <div class="col-12 col-md-6">
              <div class="row g-2 align-items-end inv-pay-cash-fields">
                <div class="col-6 col-sm-4">
                  <label class="form-label mb-0 small" for="invPayAmt">Received</label>
                  <input id="invPayAmt" class="form-control form-control-sm" type="number" min="0" step="0.01" value="0.00" disabled>
                </div>
                <div class="col-6 col-sm-4">
                  <label class="form-label mb-0 small" for="invPayDue">${acctT('onAccount', 'On account (A/R)')}</label>
                  <input id="invPayDue" class="form-control form-control-sm" type="text" value="—" readonly tabindex="-1">
                </div>
                <div class="col-12">
                  <label class="form-label mb-0 small" for="invMoneyAcct">Receive into</label>
                  <select id="invMoneyAcct" name="money_account_id" class="form-select form-select-sm" disabled>
                    <option value="">Default cash wallet</option>
                    ${walletOpts}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>` : '';
  el = await UI.modalForm(meta.title, `
    ${ERP.isSingleSite?.() && !linkInv ? '' : `<div class="d-flex flex-wrap gap-2 mb-2">
      ${ERP.isSingleSite?.() ? '' : `<span class="badge text-bg-primary"><i class="bi bi-building me-1"></i>${UI.esc(branch?.name || 'Branch #' + branchId)}</span>
      <span class="badge text-bg-secondary"><i class="bi bi-shop me-1"></i>${UI.esc(store?.name || (storeId ? 'Store #' + storeId : 'No store selected'))}</span>`}
      ${linkInv ? `<span class="badge text-bg-info"><i class="bi bi-receipt me-1"></i>${UI.esc(linkInv.invoice_no)}</span>` : ''}
    </div>`}
    <div id="quoteFormAlert" class="alert alert-danger d-none d-flex align-items-center" role="alert"></div>
    <div class="row g-2 mb-2">
      <div class="col-md-6">
        <label class="form-label" for="quoteCustomer">Customer</label>
        <div class="lookup-row">
          <select id="quoteCustomer" name="customer_id" class="form-select lookup-skip" required placeholder="Search customer…">${UI.selectOptions(customers.data.rows, 'id', 'name', defaultCustomerId)}</select>
          <button type="button" class="btn btn-outline-primary lookup-add" id="quoteNewCustomer" data-lookup="customer" data-bound="1" title="Add new">
            <i class="bi bi-plus-lg"></i> New
          </button>
        </div>
        <div class="invalid-feedback">Select a customer.</div>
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
      ${hideDocRef ? '' : UI.docRefFieldHtml(existing?.doc_reference || '', { colClass: 'col-md-3' })}
      ${retInvBlock}
    </div>
    ${showRetInv ? `<div id="retInvLinesWrap" class="card-soft p-2 mb-2 d-none">
      <div class="small fw-semibold mb-1"><i class="bi bi-receipt me-1"></i>Invoice lines — enter return qty (optional quick add)</div>
      <div class="table-responsive"><table class="table table-sm mb-0 align-middle">
        <thead><tr><th>Product</th><th class="text-end">Sold</th><th class="text-end">Returned</th><th class="text-end">Returnable</th><th class="text-end">Price</th><th class="text-end">Tax</th><th class="text-end">Return qty</th><th class="text-end">Amount</th><th></th></tr></thead>
        <tbody id="retInvLinesBody"></tbody>
      </table></div>
    </div>` : ''}
    <div class="quote-panel">
      <div class="quote-panel-head">${showRetInv ? 'Return lines' : 'Add products'}</div>
      ${kind === 'invoices' && meta.needStore ? `<div class="small text-muted px-3 pt-2">Products with stock at <strong>${UI.esc(store?.name || 'selected store')}</strong>. Change store in the header or receive stock (GRN) if the list is empty.</div>` : ''}
      <div class="quote-composer quote-composer-sale${lineEditMode ? ' quote-composer-product-only' : (hideUnit ? ' quote-composer-no-unit' : '')}" id="quoteComposerRow">
        <div>
          <label class="form-label" for="quoteProduct">Product</label>
          <div class="lookup-row">
            <select id="quoteProduct" class="form-select lookup-skip" placeholder="${kind === 'invoices' ? 'Search products in stock…' : 'Search all products…'}">${UI.productSelectOptions(medicines, 'sale')}</select>
            <button type="button" class="btn btn-outline-primary lookup-add" id="quoteNewProduct" data-lookup="product" data-bound="1" title="Add new product">
              <i class="bi bi-plus-lg"></i> New
            </button>
          </div>
          ${lineEditMode ? '' : (showRetInv ? '<div class="form-text">Optional if not using invoice lines above.</div>' : '')}
        </div>
        ${lineEditMode ? `<input type="hidden" id="quoteQty" value="1"><input type="hidden" id="quotePrice" value="">`
    : `${hideUnit ? '' : `<div>
          <label class="form-label" for="quoteUnit">Unit</label>
          <select id="quoteUnit" class="form-select lookup-skip">
            <option value="">Select product first</option>
          </select>
        </div>`}
        <div>
          <label class="form-label" for="quoteQty">Qty</label>
          <input id="quoteQty" class="form-control erp-qty" type="number" min="0" step="any" value="1" data-erp-sentinel="1">
        </div>
        <div>
          <label class="form-label" for="quotePrice">Sales price</label>
          <input id="quotePrice" class="form-control" type="text" inputmode="decimal" autocomplete="off" value="">
        </div>
        <div class="quote-composer-add">
          <label class="form-label d-none d-md-block">&nbsp;</label>
          <button type="button" class="btn btn-success" id="quoteAddItem"><i class="bi bi-plus-lg"></i> Add item</button>
        </div>`}
      </div>
      <div id="quoteItemAlert" class="alert alert-warning d-none mx-3 mb-2 py-2" role="alert"></div>
      <div class="quote-lines">
        <table class="table table-sm align-middle mb-0">
          <thead>
            <tr>
              <th class="col-no">No</th>
              <th>Item name</th>
              ${hideUnit ? '' : '<th>Unit</th>'}
              <th class="text-end">Qty</th>
              <th class="text-end">Sales price</th>
              ${showRetRestock ? '<th class="text-center" title="Uncheck if damaged or not resellable">Restock</th>' : ''}
              <th class="text-end">Total</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody id="quoteItems">
            <tr class="quote-empty"><td colspan="${lineColspan}" class="text-muted text-center">${lineEditMode ? 'No products yet. Search and select a product.' : 'No products yet. Search a product and click Add.'}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="quote-foot">
        <div class="quote-notes quote-notes-inline">
          <label class="form-label quote-notes-label" for="quoteNotes"><i class="bi bi-journal-text me-1"></i>Notes</label>
          <input id="quoteNotes" name="notes" type="text" class="form-control form-control-sm quote-notes-input" placeholder="Optional notes…" maxlength="500">
        </div>
        ${invPayBlock}
        <div class="quote-totals">
          <div>Subtotal <span class="fw-semibold text-body" id="quoteSub">0.00</span></div>
          ${kind === 'returns' ? '<div class="pi-disc-row d-none" id="retDiscRow">Discount <span class="fw-semibold text-body" id="retDiscShare">0.00</span><span class="small text-muted ms-1">(invoice share)</span></div>'
    : '<div class="pi-disc-row">Discount <input id="quoteDiscTotal" name="discount_amount" type="number" min="0" step="0.01" class="form-control form-control-sm quote-disc-input" value="0.00"></div>'}
          ${kind === 'invoices' ? `<div class="inv-vat-toggle">
            <label class="inv-vat-switch" for="invApplyVat">
              <input class="inv-vat-switch-input" type="checkbox" id="invApplyVat" name="apply_vat" value="1"${vatInitiallyOn ? ' checked' : ''}>
              <span class="inv-vat-switch-track" aria-hidden="true"></span>
              <span class="inv-vat-switch-label">
                <span class="inv-vat-switch-title">Apply VAT (${INVOICE_VAT_PERCENT}%)</span>
                <span class="inv-vat-switch-hint">On subtotal after discount · added to total (revenue ex-VAT)</span>
              </span>
            </label>
          </div>
          <div class="inv-vat-tax-row d-none" id="invVatTaxRow">VAT (${INVOICE_VAT_PERCENT}%) <span class="fw-semibold text-body" id="quoteTax">0.00</span></div>` : ''}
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
      showFormError('Select a customer.');
    }
    if (showRetInv) {
      el.querySelectorAll('.ret-inv-qty').forEach((inp) => syncRetInvQtyToItems(inp));
    }
    if (!items.length) showFormError('Add at least one product before saving.');
    const belowOnSave = items.filter((it) => it.below_cost);
    if (belowOnSave.length) {
      showFormError(belowOnSave.length === 1
        ? `${belowOnSave[0].name} — sales price cannot be below cost (${UI.money(belowOnSave[0].cost_floor)}).`
        : `${belowOnSave.length} lines are below cost. Raise sales price or remove those lines.`);
    }
    if (!hideDocRef && UI.docRefMissing(d)) showFormError('Reference is required.');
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
        tax_rate: kind === 'returns' ? 0 : getInvoiceVatRate(),
        ...(kind === 'returns' ? { restock_to_inventory: it.restock !== false ? 1 : 0 } : {}),
      })),
    };
    if (!hideDocRef) payload.doc_reference = d.doc_reference || null;
    if (kind === 'returns') {
      const invSel = el.querySelector('#retInvoice')?.value;
      const sid = invSel || existing?.sales_invoice_id || linkInv?.id;
      if (!sid) showFormError('Select the sales invoice you are returning against.');
      payload.sales_invoice_id = Number(sid);
      payload.branch_id = Number(retDocCtx.branch_id || branchId);
      payload.location_id = Number(retDocCtx.location_id || storeId) || null;
      payload.discount_amount = 0;
      const rm = el.querySelector('#retRefundMethod')?.value;
      if (rm) payload.refund_method = rm;
      const draftAcct = el.querySelector('#retMoneyAcctDraft')?.value;
      if (draftAcct) payload.money_account_id = Number(draftAcct);
      else if (retDocCtx.refund_money_account_id > 0) payload.money_account_id = retDocCtx.refund_money_account_id;
    }
    if (showInvPay) {
      const payNow = !!el.querySelector('#invPayNow')?.checked;
      const unpaidAr = !!el.querySelector('#invUnpaidAr')?.checked;
      const custRow = (customers?.data?.rows || customers?.data || []).find((c) => String(c.id) === String(d.customer_id));
      const walkInCust = UI.isWalkInParty(custRow || { customer_id: d.customer_id });
      if (unpaidAr && walkInCust) {
        showFormError('Walk-in customer cannot go on account (dayn). Save as draft or use Paid now.');
      }
      if (payNow) {
        const grand = calcGrand();
        payload.pay_now = true;
        let payAmt = walkInCust ? grand : UI.readInputNumber(el.querySelector('#invPayAmt'), 0);
        if (payAmt > grand + 0.0001) payAmt = grand;
        if (!(payAmt > 0)) showFormError('Enter how much the customer paid (not more than the total).');
        if (walkInCust && payAmt < grand - 0.0001) {
          showFormError('Walk-in customer must pay in full (no partial / dayn).');
        }
        payload.payment_amount = payAmt;
        payload.payment_mode = payAmt >= grand - 0.0001 ? 'full' : 'partial';
        const wid = el.querySelector('#invMoneyAcct')?.value;
        if (wid) payload.money_account_id = Number(wid);
      } else if (unpaidAr) {
        payload.post_credit = true;
      }
    }
    let createdId = null;
    try {
      const saved = await AppAPI.post(meta.endpoint, payload);
      createdId = saved.data?.id ?? null;
      try { sessionStorage.removeItem('erp_sales_line_err'); } catch { /* ignore */ }
    } catch (err) {
      composerLineErr = parseSaveLineErr(err);
      renderItems();
      const msg = composerLineErr.message || err?.message || 'Unable to save. Please check customer, product and quantity.';
      showFormError(msg);
      return;
    }
    const paidNow = !!payload.pay_now;
    const postedAr = !!payload.post_credit;
    UI.toast(paidNow
      ? (payload.payment_mode === 'partial' && payload.payment_amount < calcGrand() - 0.0001
        ? 'Invoice posted · partial payment on account'
        : 'Invoice posted and paid in full')
      : (postedAr ? 'Invoice posted on accounts receivable' : meta.success));
    location.hash = createdId ? `${meta.hash}/${createdId}` : meta.hash;
    await ERP.route();
  }, { size: (kind === 'invoices' || kind === 'quotations') ? 'modal-lg erp-modal-doc erp-modal-doc-compact' : 'modal-xl erp-modal-doc', submitText: meta.submit });

  el.querySelector('form')?.setAttribute('novalidate', 'novalidate');

  const lineTotal = (it) => Number(it.qty) * Number(it.unit_price);
  const syncPayUI = () => {
    if (!showInvPay) return;
    const grand = calcGrand();
    const payNow = el.querySelector('#invPayNow');
    const unpaidAr = el.querySelector('#invUnpaidAr');
    const onPaid = !!payNow?.checked;
    const onAr = !!unpaidAr?.checked;
    const amtIn = el.querySelector('#invPayAmt');
    const dueIn = el.querySelector('#invPayDue');
    const wallet = el.querySelector('#invMoneyAcct');
    const cashFields = el.querySelector('.inv-pay-cash-fields');
    if (cashFields) cashFields.classList.toggle('opacity-50', !onPaid);
    if (amtIn) {
      amtIn.disabled = !onPaid;
      amtIn.max = grand > 0 ? String(grand) : '';
    }
    if (wallet) wallet.disabled = !onPaid;
    const walk = isWalkInInvoiceCustomer();
    if (onAr && !onPaid) {
      if (dueIn) dueIn.value = grand > 0.0001 ? UI.money(grand) : UI.money(0);
      return;
    }
    if (!onPaid) {
      if (dueIn) dueIn.value = '—';
      return;
    }
    if (walk && amtIn) {
      amtIn.readOnly = true;
      amtIn.value = UI.moneyInput(grand);
      amtIn.dataset.touched = '1';
    } else if (amtIn) {
      amtIn.readOnly = false;
    }
    if (amtIn && !amtIn.dataset.touched && grand > 0) {
      amtIn.value = UI.moneyInput(grand);
    }
    let paid = walk ? grand : UI.readInputNumber(amtIn, 0);
    if (paid > grand + 0.0001) {
      paid = grand;
      if (amtIn) amtIn.value = UI.moneyInput(grand);
    }
    if (paid < 0) paid = 0;
    const due = Math.max(0, grand - paid);
    if (dueIn) dueIn.value = due > 0.0001 ? UI.money(due) : UI.money(0);
  };
  const invoiceCustomerRow = () => {
    const custSel = el.querySelector('#quoteCustomer');
    if (!custSel) return null;
    return (customers?.data?.rows || customers?.data || []).find((c) => String(c.id) === String(custSel.value))
      || { customer_id: custSel.value };
  };
  const isWalkInInvoiceCustomer = () => UI.isWalkInParty(invoiceCustomerRow() || {});
  const syncInvPayChecks = (source) => {
    const payNow = el.querySelector('#invPayNow');
    const unpaidAr = el.querySelector('#invUnpaidAr');
    if (!payNow || !unpaidAr) return;
    if (source === 'paid' && payNow.checked) {
      unpaidAr.checked = false;
      const amtIn = el.querySelector('#invPayAmt');
      if (amtIn && !amtIn.dataset.touched) amtIn.value = UI.moneyInput(calcGrand());
    } else if (source === 'unpaid' && unpaidAr.checked) {
      payNow.checked = false;
      const amtIn = el.querySelector('#invPayAmt');
      if (amtIn) amtIn.dataset.touched = '';
    } else if (!payNow.checked && !unpaidAr.checked && !isWalkInInvoiceCustomer()) {
      unpaidAr.checked = true;
    }
    syncPayUI();
  };
  const refreshWalkInPayRules = () => {
    if (!showInvPay) return;
    const custSel = el.querySelector('#quoteCustomer');
    const unpaidAr = el.querySelector('#invUnpaidAr');
    const payNow = el.querySelector('#invPayNow');
    const walkHint = el.querySelector('#invWalkInPayHint');
    if (!custSel || !unpaidAr) return;
    const walk = isWalkInInvoiceCustomer();
    unpaidAr.disabled = walk;
    if (walk) {
      unpaidAr.checked = false;
    } else if (!payNow?.checked && !unpaidAr.checked) {
      unpaidAr.checked = true;
    }
    if (walkHint) walkHint.classList.toggle('d-none', !walk);
    syncPayUI();
  };
  if (showInvPay) {
    el.querySelector('#invPayNow')?.addEventListener('change', (ev) => {
      if (!ev.target.checked) {
        const amtIn = el.querySelector('#invPayAmt');
        if (amtIn) amtIn.dataset.touched = '';
      }
      syncInvPayChecks('paid');
    });
    el.querySelector('#invUnpaidAr')?.addEventListener('change', () => syncInvPayChecks('unpaid'));
    el.querySelector('#invPayAmt')?.addEventListener('input', () => {
      const amtIn = el.querySelector('#invPayAmt');
      if (amtIn) amtIn.dataset.touched = '1';
      syncPayUI();
    });
    el.querySelector('#quoteCustomer')?.addEventListener('change', refreshWalkInPayRules);
  }
  const syncBelowCostAlert = () => {
    itemAlert('');
  };
  const resolveMinSalesPrice = (p, unitId) => {
    let base = Number(p.wac ?? 0);
    if (!(base > 0.0000001)) {
      base = UI.inventoryUnitCost({ ...p, cost_price: 0 });
    }
    if (!(base > 0.0000001)) return 0;
    const baseUnitId = Number(p.unit_id || 0);
    const uid = Number(unitId || 0);
    if (!uid || uid === baseUnitId) return base;
    const pu = (p.units || []).find((u) => Number(u.unit_id || u.id) === uid);
    const factor = pu ? Number(pu.factor || 0) : 0;
    if (factor > 0) return Math.round(base * factor * 100) / 100;
    return base;
  };
  const lineErr = existing?._lineError || null;
  let composerLineErr = null;
  const activeLineErr = () => composerLineErr || lineErr;
  const errProductId = () => {
    const e = activeLineErr();
    return e?.product_id != null ? Number(e.product_id) : null;
  };
  const parseSaveLineErr = (err) => {
    const errors = err?.payload?.errors || {};
    let productId = errors.product_id != null ? Number(errors.product_id) : null;
    let lineNo = errors.line != null ? Number(errors.line) : null;
    let productName = String(errors.product_name || '').trim();
    let msg = UI.cleanMessage(err?.message || err) || 'Unable to save.';
    const avail = errors.available;
    const req = errors.requested;
    if (!productId && lineNo && items[lineNo - 1]) {
      productId = Number(items[lineNo - 1].product_id);
      if (!productName) productName = items[lineNo - 1].name || '';
    }
    if (!productName && productId) {
      productName = items.find((it) => Number(it.product_id) === productId)?.name || '';
    }
    if (/Insufficient available stock/i.test(msg) && (avail != null || req != null) && productName) {
      msg = `${productName}: not enough stock`
        + (avail != null && req != null ? ` (have ${UI.qty(avail)}, need ${UI.qty(req)})` : '');
    }
    return { product_id: productId, line: lineNo, product_name: productName, message: msg };
  };
  const unitSel = () => el.querySelector('#quoteUnit');
  const setDefaultUnit = (p, selectedId = null) => {
    const prod = el.querySelector('#quoteProduct');
    if (!prod) return;
    const baseId = Number(selectedId ?? p.unit_id ?? prod.dataset.unitId ?? 0);
    prod.dataset.unitId = baseId ? String(baseId) : '';
    prod.dataset.unitName = String(p.unit_name || prod.dataset.unitName || '');
  };
  const fillUnits = (p, selectedId = null) => {
    if (hideUnit) {
      setDefaultUnit(p, selectedId);
      return;
    }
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
  const syncQuoteLineTotals = () => {
    const tb = el.querySelector('#quoteItems');
    tb?.querySelectorAll('tr[data-line-idx]').forEach((tr) => {
      const it = items[Number(tr.dataset.lineIdx)];
      if (!it) return;
      const tot = tr.querySelector('.quote-line-total');
      if (tot) tot.textContent = UI.money(lineTotal(it));
    });
    const { sub, tax, grand, disc } = calcInvoiceTotals();
    el.querySelector('#quoteSub').textContent = UI.money(sub);
    const retDiscEl = el.querySelector('#retDiscShare');
    if (retDiscEl) retDiscEl.textContent = UI.money(disc || 0);
    const taxEl = el.querySelector('#quoteTax');
    const vatRow = el.querySelector('#invVatTaxRow');
    const vatOn = getInvoiceVatRate() > 0;
    if (taxEl) taxEl.textContent = UI.money(tax);
    if (vatRow) vatRow.classList.toggle('d-none', !vatOn);
    el.querySelector('#quoteGrand').textContent = UI.money(grand);
    syncPayUI();
  };
  const validateLineQtyStock = async (it, newQty, lineIdx) => {
    if (!['invoices', 'orders', 'quotations'].includes(kind)) return true;
    let p;
    try {
      p = (await AppAPI.get('/products/' + it.product_id)).data;
    } catch {
      return true;
    }
    if (String(p.product_type || 'stock') !== 'stock') return true;
    const available = Number(p.stock || 0);
    const others = items.filter((x, j) => j !== lineIdx && Number(x.product_id) === Number(it.product_id))
      .reduce((s, x) => s + Number(x.qty), 0);
    if (newQty + others > available + 0.0001) {
      itemAlert(`${it.name} — cannot sell ${UI.qty(newQty + others)}. Stock available: ${UI.qty(available)}.`, 'danger');
      return false;
    }
    return true;
  };
  const applyLinePrice = async (it, price) => {
    if (price < 0 || Number.isNaN(price)) {
      itemAlert('Price cannot be negative.', 'danger');
      return false;
    }
    let p;
    try {
      p = (await AppAPI.get('/products/' + it.product_id)).data;
    } catch {
      it.unit_price = price;
      return true;
    }
    const min = resolveMinSalesPrice(p, it.unit_id);
    it.cost_floor = min;
    it.below_cost = min > 0 && price + 0.0001 < min;
    it.unit_price = price;
    return true;
  };
  const renderItems = () => {
    const tb = el.querySelector('#quoteItems');
    if (!items.length) {
      tb.innerHTML = `<tr class="quote-empty"><td colspan="${lineColspan}" class="text-muted text-center">${lineEditMode ? 'No products yet. Search and select a product.' : 'No products yet. Search a product and click Add.'}</td></tr>`;
    } else {
      tb.innerHTML = items.map((it, i) => {
        const le = activeLineErr();
        const pid = errProductId();
        const isErr = pid != null && Number(it.product_id) === pid;
        const isStock = isErr && /stock/i.test(String(le?.message || ''));
        const cls = [it.below_cost ? 'quote-row-below-cost' : '', isErr ? 'quote-row-error' : ''].filter(Boolean).join(' ');
        const title = isErr
          ? UI.esc(le?.message || 'Fix this line')
          : (it.below_cost ? UI.esc(`Below cost (${UI.money(it.cost_floor)})`) : '');
        const errTag = isErr
          ? `<span class="quote-error-tag">${isStock ? 'Out of stock' : 'Line error'}</span>`
          : '';
        return `<tr class="${cls}" data-product-id="${UI.esc(it.product_id)}" data-line-idx="${i}" title="${title}">
        <td class="col-no">${i + 1}</td>
        <td>${UI.esc(it.name)}${it.sku ? ` <span class="text-muted small">${UI.esc(it.sku)}</span>` : ''}${it.below_cost ? ' <span class="quote-below-tag">Below cost</span>' : ''}${errTag}</td>
        ${hideUnit && !lineEditMode ? '' : `<td>${UI.esc(it.unit_name || '—')}</td>`}
        <td class="text-end quote-line-qty-cell">${lineEditMode
    ? `<input type="number" class="form-control form-control-sm text-end quote-line-qty erp-qty" data-line-idx="${i}" min="0" step="any" value="${UI.esc(String(it.qty))}">`
    : UI.qty(it.qty)}</td>
        <td class="text-end quote-line-price-cell">${lineEditMode
    ? `<input type="text" class="form-control form-control-sm text-end quote-line-price" data-line-idx="${i}" inputmode="decimal" autocomplete="off" value="${UI.esc(UI.moneyInput(it.unit_price))}">`
    : UI.money(it.unit_price)}</td>
        ${showRetRestock ? `<td class="text-center">
          <input type="checkbox" class="form-check-input ret-restock-cb" data-ridx="${i}" ${it.restock !== false ? 'checked' : ''} title="Return to sellable stock">
        </td>` : ''}
        <td class="text-end fw-semibold quote-line-total">${UI.money(lineTotal(it))}</td>
        <td class="text-end text-nowrap">
          ${lineEditMode ? '' : '<button type="button" class="btn btn-sm btn-outline-secondary" data-qedit="' + i + '" title="Edit"><i class="bi bi-pencil"></i></button>'}
          <button type="button" class="btn btn-sm btn-outline-danger" data-qdel="${i}" title="Remove"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`;
      }).join('');
    }
    if (showRetRestock) {
      tb.querySelectorAll('.ret-restock-cb').forEach((cb) => {
        cb.onchange = () => {
          const it = items[Number(cb.dataset.ridx)];
          if (it) it.restock = cb.checked;
        };
      });
    }
    const { sub, tax, grand, disc } = calcInvoiceTotals();
    el.querySelector('#quoteSub').textContent = UI.money(sub);
    const retDiscEl = el.querySelector('#retDiscShare');
    if (retDiscEl) retDiscEl.textContent = UI.money(disc || 0);
    const taxEl = el.querySelector('#quoteTax');
    const vatRow = el.querySelector('#invVatTaxRow');
    const vatOn = getInvoiceVatRate() > 0;
    if (taxEl) taxEl.textContent = UI.money(tax);
    if (vatRow) vatRow.classList.toggle('d-none', !vatOn);
    el.querySelector('#quoteGrand').textContent = UI.money(grand);
    syncPayUI();
    syncBelowCostAlert();
    const le = activeLineErr();
    if (le?.message) {
      const msg = le.product_name && !String(le.message).includes(le.product_name)
        ? le.product_name + ' — ' + le.message
        : le.message;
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
    if (lineEditMode) {
      UI.bindMoneyInputs(tb);
      tb.querySelectorAll('.quote-line-qty').forEach((inp) => {
        inp.addEventListener('change', async () => {
          const idx = Number(inp.dataset.lineIdx);
          const it = items[idx];
          if (!it) return;
          const q = UI.readInputNumber(inp, it.qty);
          if (!(q > 0)) {
            inp.value = String(it.qty);
            itemAlert('Quantity must be greater than zero.');
            return;
          }
          if (!(await validateLineQtyStock(it, q, idx))) {
            inp.value = String(it.qty);
            return;
          }
          itemAlert('');
          it.qty = q;
          syncQuoteLineTotals();
        });
      });
      tb.querySelectorAll('.quote-line-price').forEach((inp) => {
        inp.addEventListener('change', async () => {
          const idx = Number(inp.dataset.lineIdx);
          const it = items[idx];
          if (!it) return;
          const price = UI.readInputNumber(inp, it.unit_price);
          const ok = await applyLinePrice(it, price);
          if (!ok) {
            inp.value = UI.moneyInput(it.unit_price);
            return;
          }
          itemAlert('');
          inp.value = UI.moneyInput(it.unit_price);
          syncQuoteLineTotals();
        });
      });
    }
    if (errProductId() != null) {
      requestAnimationFrame(() => {
        tb.querySelector('tr.quote-row-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    const uid = hideUnit ? Number(full.unit_id || p.unit_id || 0) : Number(unitSel()?.value || full.unit_id || 0);
    el.querySelector('#quotePrice').value = UI.moneyInput(p.unit_price ?? full.sale_price ?? full.unit_price ?? 0);
  };
  const addItem = async () => {
    itemAlert('');
    composerLineErr = null;
    const sel = el.querySelector('#quoteProduct');
    const productId = sel.value;
    if (!productId) { itemAlert('Select a product.'); return; }
    const qty = UI.readInputNumber(el.querySelector('#quoteQty'), 1);
    const price = UI.readInputNumber(el.querySelector('#quotePrice'), 0);
    let unitId = Number(unitSel()?.value || 0);
    if (hideUnit || lineEditMode) {
      unitId = Number(sel.dataset.unitId || 0);
    }
    if (!unitId) { itemAlert(hideUnit || lineEditMode ? 'Select a product first.' : 'Select a unit.'); return; }
    if (!(qty > 0)) { itemAlert('Quantity must be greater than zero.'); return; }
    if (price < 0 || Number.isNaN(price)) { itemAlert('Price cannot be negative.'); return; }
    let p;
    try {
      p = (await AppAPI.get('/products/' + productId)).data;
    } catch (err) {
      itemAlert(err.message || 'Could not load product.', 'danger');
      return;
    }
    const taxRate = getInvoiceVatRate();
    if (kind === 'returns') {
      const invId = el.querySelector('#retInvoice')?.value;
      if (!invId) {
        itemAlert('Select a sales invoice first.', 'danger');
        return;
      }
      const invLine = invoiceLinesForReturn.find(
        (l) => Number(l.product_id) === Number(p.id) && Number(l.unit_id) === unitId
      );
      if (!invLine) {
        itemAlert(`${p.name} — not on the linked invoice (check unit).`, 'danger');
        return;
      }
      const returnable = Number(invLine.returnable_qty ?? invLine.quantity ?? 0);
      const already = items
        .filter((it) => Number(it.product_id) === Number(p.id) && Number(it.unit_id) === unitId)
        .reduce((s, it) => s + Number(it.qty), 0);
      if (returnable <= 0.0001) {
        itemAlert(`${p.name} — nothing left to return on this invoice.`, 'danger');
        return;
      }
      if (qty + already > returnable + 0.0001) {
        itemAlert(`${p.name} — return qty ${UI.qty(qty + already)} exceeds ${UI.qty(returnable)} returnable.`, 'danger');
        return;
      }
      if (price < 0) {
        itemAlert('Price cannot be negative.', 'danger');
        return;
      }
    }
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
    const min = resolveMinSalesPrice(p, unitId);
    if (min > 0 && price + 0.0001 < min) {
      itemAlert(`${p.name} — sales price cannot be below stock avg cost (WAC) (${UI.money(min)}).`, 'danger');
      return;
    }
    const belowCost = min > 0 && price + 0.0001 < min;
    const s2 = window.jQuery ? $(sel).select2('data')[0] : null;
    const unitOpt = (hideUnit || lineEditMode) ? null : unitSel()?.selectedOptions?.[0];
    const unitLabel = unitOpt?.textContent?.replace(/\s*\(stock\)\s*$/, '').trim()
      || sel.dataset.unitName
      || p.unit_name
      || '';
    const line = {
      product_id: Number(p.id),
      unit_id: unitId,
      unit_name: unitLabel,
      name: p.name || s2?.text || sel.dataset.name,
      sku: p.sku || s2?.sku || sel.dataset.sku,
      qty,
      unit_price: price,
      discount: 0,
      tax_rate: taxRate,
      below_cost: belowCost,
      cost_floor: min,
      ...(showRetRestock ? { restock: true } : {}),
    };
    const dup = items.find((it) => Number(it.product_id) === line.product_id && Number(it.unit_id) === line.unit_id);
    if (dup) {
      dup.qty = Number(dup.qty) + qty;
      if (price > 0) dup.unit_price = price;
    } else {
      items.push(line);
    }
    if (window.jQuery && $(sel).data('select2')) $(sel).val(null).trigger('change');
    else sel.value = '';
    if (!lineEditMode && unitSel()) unitSel().innerHTML = '<option value="">Select product first</option>';
    else if (hideUnit || lineEditMode) {
      sel.dataset.unitId = '';
      sel.dataset.unitName = '';
    }
    const qIn = el.querySelector('#quoteQty');
    if (qIn) {
      qIn.value = '1';
      qIn.dataset.erpSentinel = '1';
      delete qIn.dataset.erpRestoreSentinel;
    }
    el.querySelector('#quotePrice').value = '';
    renderItems();
  };

  const syncRetInvQtyToItems = (inp) => {
    if (!inp) return;
    const pid = Number(inp.dataset.pid);
    const uid = Number(inp.dataset.uid);
    let q = UI.readInputNumber(inp, 0);
    const max = Number(inp.max || 0);
    if (q > max + 0.0001) {
      q = max;
      inp.value = max > 0 ? String(max) : '0';
    }
    for (let i = items.length - 1; i >= 0; i--) {
      if (Number(items[i].product_id) === pid && Number(items[i].unit_id) === uid) {
        items.splice(i, 1);
      }
    }
    if (q > 0.0001) {
      items.push({
        product_id: pid,
        unit_id: uid,
        unit_name: inp.dataset.unit || '',
        name: inp.dataset.name || '',
        sku: inp.dataset.sku || '',
        qty: q,
        unit_price: Number(inp.dataset.price || 0),
        discount: 0,
        tax_rate: 0,
        below_cost: false,
        cost_floor: 0,
        restock: true,
      });
    }
    renderItems();
  };
  const paintRetRefundPrefs = (inv) => {
    const wrap = el.querySelector('#retRefundWrap');
    if (!wrap) return;
    if (!inv) {
      wrap.classList.add('d-none');
      return;
    }
    wrap.classList.remove('d-none');
    const paid = Number(inv.paid_amount || 0);
    const refundAcct = Number(inv.refund_money_account_id || retDocCtx.refund_money_account_id || 0);
    const methodSel = el.querySelector('#retRefundMethod');
    const acctSel = el.querySelector('#retMoneyAcctDraft');
    const hint = el.querySelector('#retRefundHint');
    const walletWrap = el.querySelector('#retDraftWalletWrap');
    if (methodSel) {
      methodSel.value = paid > 0.0001 && refundAcct > 0 ? 'wallet' : (paid > 0.0001 ? 'wallet' : 'credit');
    }
    if (acctSel && refundAcct > 0) {
      acctSel.value = String(refundAcct);
    } else if (acctSel && defaultWalletId) {
      acctSel.value = defaultWalletId;
    }
    const syncWalletUi = () => {
      const isWallet = methodSel?.value === 'wallet';
      walletWrap?.classList.toggle('d-none', !isWallet);
    };
    if (methodSel && !methodSel.dataset.retRefundBound) {
      methodSel.dataset.retRefundBound = '1';
      methodSel.addEventListener('change', syncWalletUi);
    }
    syncWalletUi();
    if (hint) {
      hint.textContent = paid > 0.0001
        ? `Collected on invoice: ${UI.money(paid)}. Cash refund cannot exceed collected amount.`
        : 'No cash collected — return reduces customer debt only.';
    }
  };
  const retLineUnitEff = (l) => {
    const sold = Number(l.quantity || 0);
    const lineTot = Number(l.line_total ?? 0);
    if (sold > 0.0001 && lineTot > 0) return lineTot / sold;
    return Number(l.unit_price || 0);
  };
  const renderRetInvLines = () => {
    const wrap = el.querySelector('#retInvLinesWrap');
    const body = el.querySelector('#retInvLinesBody');
    if (!wrap || !body) return;
    const lines = (invoiceLinesForReturn || []).filter((l) => Number(l.returnable_qty ?? l.quantity ?? 0) > 0.0001);
    if (!lines.length) {
      wrap.classList.add('d-none');
      body.innerHTML = '';
      el.querySelector('#quoteComposerRow')?.classList.remove('d-none');
      return;
    }
    wrap.classList.remove('d-none');
    el.querySelector('#quoteComposerRow')?.classList.toggle('d-none', lines.length > 0);
    body.innerHTML = lines.map((l, idx) => {
      const ret = Number(l.returnable_qty ?? l.quantity ?? 0);
      const sold = Number(l.quantity || 0);
      const prev = Number(l.returned_qty || 0);
      const unitEff = retLineUnitEff(l);
      const taxRate = Number(l.tax_rate || 0);
      const lineDisc = Number(l.discount_amount || 0);
      const discPerUnit = sold > 0.0001 ? lineDisc / sold : 0;
      return `<tr data-ret-line="${idx}">
        <td>${UI.esc(l.product_name || l.name || '')}${l.sku ? ` <span class="text-muted small">${UI.esc(l.sku)}</span>` : ''}</td>
        <td class="text-end">${UI.qty(sold)}</td>
        <td class="text-end">${UI.qty(prev)}</td>
        <td class="text-end fw-semibold">${UI.qty(ret)}</td>
        <td class="text-end">${UI.money(unitEff)}${discPerUnit > 0.0001 ? `<div class="small text-muted">−${UI.money(discPerUnit)}/u</div>` : ''}</td>
        <td class="text-end">${taxRate > 0 ? UI.qty(taxRate) + '%' : '—'}</td>
        <td class="text-end" style="min-width:88px"><input type="number" class="form-control form-control-sm text-end ret-inv-qty" min="0" max="${ret}" step="any" value=""
          data-pid="${l.product_id}" data-uid="${l.unit_id}" data-price="${unitEff}" data-name="${UI.esc(l.product_name || '')}" data-unit="${UI.esc(l.unit_name || '')}" data-sku="${UI.esc(l.sku || '')}"></td>
        <td class="text-end ret-line-amt text-muted">0.00</td>
        <td class="text-end"><button type="button" class="btn btn-sm btn-outline-success ret-inv-add" data-idx="${idx}">Add</button></td>
      </tr>`;
    }).join('');
    body.querySelectorAll('.ret-inv-qty').forEach((inp) => {
      const syncAmt = () => {
        const q = UI.readInputNumber(inp, 0);
        const cell = inp.closest('tr')?.querySelector('.ret-line-amt');
        if (cell) {
          cell.textContent = UI.money(q * Number(inp.dataset.price || 0));
          cell.classList.toggle('text-muted', !(q > 0));
          cell.classList.toggle('fw-semibold', q > 0);
        }
      };
      inp.addEventListener('input', () => {
        syncAmt();
        syncRetInvQtyToItems(inp);
      });
      inp.addEventListener('change', () => syncRetInvQtyToItems(inp));
      syncAmt();
    });
    body.querySelectorAll('.ret-inv-add').forEach((btn) => {
      btn.onclick = () => {
        const inp = btn.closest('tr')?.querySelector('.ret-inv-qty');
        if (!inp) return;
        const q = UI.readInputNumber(inp, 0);
        if (!(q > 0)) { itemAlert('Enter return quantity.', 'warning'); return; }
        const pid = Number(inp.dataset.pid);
        const uid = Number(inp.dataset.uid);
        const max = Number(inp.max || 0);
        const already = items.filter((it) => Number(it.product_id) === pid && Number(it.unit_id) === uid)
          .reduce((s, it) => s + Number(it.qty), 0);
        if (q + already > max + 0.0001) {
          itemAlert(`Cannot return more than ${UI.qty(max - already)} for this line.`, 'danger');
          return;
        }
        items.push({
          product_id: pid,
          unit_id: uid,
          unit_name: inp.dataset.unit || '',
          name: inp.dataset.name || '',
          sku: inp.dataset.sku || '',
          qty: q,
          unit_price: Number(inp.dataset.price || 0),
          discount: 0,
          tax_rate: 0,
          below_cost: false,
          cost_floor: 0,
          restock: true,
        });
        inp.value = '0';
        renderItems();
      };
    });
  };
  const paintRetInvMeta = (inv) => {
    const meta = el.querySelector('#retInvMeta');
    if (!meta || !inv) {
      meta?.classList.add('d-none');
      return;
    }
    const parts = [
      inv.invoice_no ? `Invoice ${inv.invoice_no}` : '',
      inv.invoice_date ? UI.date(inv.invoice_date) : '',
      inv.customer_name ? UI.esc(inv.customer_name) : '',
    ].filter(Boolean);
    meta.innerHTML = parts.join(' · ');
    meta.classList.toggle('d-none', !parts.length);
  };
  const applyLinkedInvoice = async (invOrId, { clearLines = true } = {}) => {
    if (clearLines) {
      items.length = 0;
      composerLineErr = null;
    }
    if (!invOrId) {
      invoiceLinesForReturn = [];
      retDocCtx = {
        branch_id: branchId,
        location_id: storeId,
        invoice_date: null,
        invoice_no: '',
        invoice_subtotal: 0,
        invoice_discount: 0,
        invoice_total: 0,
        refund_money_account_id: 0,
        invoice_paid: 0,
      };
      paintRetInvMeta(null);
      paintRetRefundPrefs(null);
      renderRetInvLines();
      renderItems();
      return;
    }
    try {
      const inv = typeof invOrId === 'object' && invOrId.items
        ? invOrId
        : (await AppAPI.get('/sales/invoices/' + invOrId)).data;
      const lineSub = (inv.items || []).reduce((s, l) => s + Number(l.line_total ?? (Number(l.quantity) * Number(l.unit_price))), 0);
      retDocCtx = {
        branch_id: Number(inv.branch_id || branchId),
        location_id: Number(inv.location_id || storeId),
        invoice_date: inv.invoice_date || null,
        invoice_no: inv.invoice_no || '',
        invoice_subtotal: Number(inv.subtotal || 0) > 0.0001 ? Number(inv.subtotal) : lineSub,
        invoice_discount: Number(inv.discount_amount || 0),
        invoice_total: Number(inv.total_amount || 0),
        refund_money_account_id: Number(inv.refund_money_account_id || 0),
        invoice_paid: Number(inv.paid_amount || 0),
      };
      invoiceLinesForReturn = inv.items || [];
      if (custSel && inv.customer_id) {
        custSel.value = String(inv.customer_id);
        if (window.jQuery && $(custSel).data('select2')) {
          $(custSel).val(String(inv.customer_id)).trigger('change.select2');
        }
      }
      paintRetInvMeta(inv);
      paintRetRefundPrefs(inv);
      renderRetInvLines();
      renderItems();
    } catch (err) {
      invoiceLinesForReturn = [];
      renderRetInvLines();
      itemAlert(err.message || 'Could not load invoice lines.', 'danger');
    }
  };

  const prodSel = el.querySelector('#quoteProduct');
  const custSel = el.querySelector('#quoteCustomer');
  const bindQuoteLookups = () => {
    UI.initSelect2(custSel);
    if (showInvPay && custSel && window.jQuery) {
      $(custSel).off('select2:select.invPay').on('select2:select.invPay', () => refreshWalkInPayRules());
    }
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
      const priceIn = el.querySelector('#quotePrice');
      try {
        const p = (await AppAPI.get('/products/' + prodSel.value)).data;
        prodSel.dataset.unitId = String(p.unit_id || prodSel.dataset.unitId || '');
        prodSel.dataset.unitName = String(p.unit_name || '');
        fillUnits(p, p.unit_id);
        const uid = Number(unitSel()?.value || p.unit_id || 0);
        const floor = resolveMinSalesPrice(p, uid);
        if (priceIn) {
          const defaultSale = Number(p.sale_price ?? sale ?? 0);
          priceIn.value = UI.moneyInput(defaultSale > 0 ? defaultSale : floor);
        }
      } catch {
        fillUnits({ unit_id: prodSel.dataset.unitId, unit_name: 'Base unit', units: [] }, prodSel.dataset.unitId);
        if (sale != null && sale !== '' && priceIn) priceIn.value = UI.moneyInput(sale);
      }
    });
    const unitEl = unitSel();
    if (unitEl && window.jQuery) {
      $(unitEl).off('change.quoteUnit').on('change.quoteUnit', async () => {
        const pid = prodSel.value;
        if (!pid) return;
        try {
          const p = (await AppAPI.get('/products/' + pid)).data;
          const floor = resolveMinSalesPrice(p, Number(unitEl.value || 0));
          const priceIn = el.querySelector('#quotePrice');
          if (priceIn && floor > 0) priceIn.dataset.stockWacFloor = String(floor);
        } catch { /* ignore */ }
      });
    }
  };
  UI.whenModalShown(el, () => {
    UI.bindMoneyInputs(el);
    bindQuoteLookups();
    if (showInvPay) refreshWalkInPayRules();
    el.querySelector('#invApplyVat')?.addEventListener('change', () => {
      const rate = getInvoiceVatRate();
      items.forEach((it) => { it.tax_rate = rate; });
      renderItems();
    });
    if (showRetInv) {
      const invSel = el.querySelector('#retInvoice');
      if (invSel && UI.initSelect2Ajax) {
        UI.initSelect2Ajax(invSel, {
          path: '/sales/invoices',
          queryKey: 'search',
          minLength: 1,
          placeholder: 'Type invoice no or customer…',
          extra: { status_in: 'posted,paid,partial', per_page: 30, sort: 'id', dir: 'desc' },
          map: (r) => ({
            id: r.id,
            text: `${r.invoice_no || 'INV'} · ${r.customer_name || 'Customer'} · ${UI.date(r.invoice_date)} · ${UI.money(r.total_amount)}`,
            invoice_no: r.invoice_no,
            customer_name: r.customer_name,
          }),
        });
        $(invSel).off('select2:select.retInv select2:clear.retInv')
          .on('select2:select.retInv', (ev) => {
            applyLinkedInvoice(ev.params.data?.id || invSel.value, { clearLines: true });
          })
          .on('select2:clear.retInv', () => applyLinkedInvoice(null, { clearLines: true }));
      } else {
        invSel?.addEventListener('change', (ev) => {
          applyLinkedInvoice(ev.target.value, { clearLines: true });
        });
      }
      const preload = existing?.sales_invoice_id || linkInv?.id;
      if (preload) {
        applyLinkedInvoice(preload, { clearLines: !existing?.items?.length });
      }
    }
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
  el.querySelector('#quoteAddItem')?.addEventListener('click', () => addItem());
  el.querySelector('#quoteDiscTotal')?.addEventListener('input', () => renderItems());
  el.querySelector('#quoteDiscTotal')?.addEventListener('change', () => renderItems());
  el.querySelector('#quoteDiscTotal')?.addEventListener('keyup', () => renderItems());
  ['quoteQty', 'quotePrice'].forEach((id) => {
    el.querySelector('#' + id)?.addEventListener('keydown', (ev) => {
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
      below_cost: false,
      cost_floor: 0,
      ...(showRetRestock ? { restock: Number(i.restock_to_inventory ?? 1) !== 0 } : {}),
    });
  });
  const refreshCostFlags = async () => {
    for (const it of items) {
      try {
        const p = (await AppAPI.get('/products/' + it.product_id)).data;
        if (!it.unit_name) it.unit_name = p.unit_name || '';
        const min = resolveMinSalesPrice(p, it.unit_id);
        it.cost_floor = min;
        it.below_cost = min > 0 && Number(it.unit_price) + 0.0001 < min;
      } catch { /* ignore */ }
    }
  };
  if (existing?.notes) {
    const notes = el.querySelector('#quoteNotes');
    if (notes) notes.value = existing.notes;
  }
  if (existing?.discount_amount != null) {
    const disc = el.querySelector('#quoteDiscTotal');
    if (disc) disc.value = UI.moneyInput(existing.discount_amount);
  }
  await refreshCostFlags();
  renderItems();
  if (showRetInv && (existing?.sales_invoice_id || linkInv?.id)) {
    const acctSel = el.querySelector('#retMoneyAcctDraft');
    if (acctSel && existing?.money_account_id) {
      acctSel.value = String(existing.money_account_id);
    }
    if (existing?.refund_method) {
      const methodSel = el.querySelector('#retRefundMethod');
      if (methodSel) methodSel.value = existing.refund_method;
    }
  }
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

Pages.sretFormFromInvoice = async function (inv) {
  if (!inv?.id) return Pages.sretForm();
  let full = inv;
  if (!full.items?.length) {
    try { full = (await AppAPI.get('/sales/invoices/' + inv.id)).data; } catch { /* use partial */ }
  }
  const today = new Date().toISOString().slice(0, 10);
  return Pages.salesComposer('returns', {
    customer_id: full.customer_id,
    branch_id: full.branch_id,
    location_id: full.location_id,
    sales_invoice_id: full.id,
    _linkInvoice: { id: full.id, invoice_no: full.invoice_no },
    _invoiceLines: full.items || [],
    return_date: today,
    invoice_no: full.invoice_no,
    items: [],
  });
};
