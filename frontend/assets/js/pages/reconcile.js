/**
 * Reconciliation — the accounting integrity engine on screen.
 */
function reconcileIcon(key) {
  return ({
    money_accounts: 'safe2',
    receivables: 'arrow-down-left',
    payables: 'arrow-up-right',
    received_not_billed: 'truck',
    cash_sales: 'cash-stack',
    paid_without_voucher: 'file-earmark-check',
    payments: 'cash-coin',
    duplicates: 'copy',
    receipts: 'box-arrow-in-down',
    sales_revenue: 'graph-up-arrow',
    inventory: 'boxes',
    cash_sessions: 'clock-history',
    reversals: 'arrow-counterclockwise',
  })[key] || 'shield-check';
}

const RECON_NESTED_KEYS = new Set(['wallets', 'items', 'lines', 'meta', 'details', 'breakdown']);

const RECON_COLUMN_ORDER = [
  'gl_code', 'gl_name', 'code', 'name', 'session_no', 'invoice_no', 'payment_no',
  'reference_no', 'customer_name', 'supplier_name', 'product_name', 'money_account_name',
  'wallet_count', 'ledger_balance', 'gl_balance', 'gl_before_opening', 'difference',
  'amount', 'expected_amount', 'actual_amount', 'variance_amount', 'cash_debit', 'paid_amount',
  'total_amount', 'status', 'ok', 'gl_account_id', 'id',
];

const RECON_HIDE_KEYS = new Set(['ok']);

function reconcileBool(value) {
  return value === true || value === 1 || String(value).toLowerCase() === 'true';
}

function reconcileRowBad(row) {
  if (!row || typeof row !== 'object') return false;
  if ('ok' in row && !reconcileBool(row.ok)) return true;
  const d = Number(row.difference ?? row.variance_amount ?? 0);
  return Number.isFinite(d) && Math.abs(d) > 0.0001;
}

/** Where to open the source document for this row. */
function reconcileTraceLinks(checkKey, row) {
  if (!row || typeof row !== 'object') return [];
  const links = [];
  const add = (href, label, icon) => {
    if (!href || !label) return;
    links.push({ href, label, icon: icon || 'box-arrow-up-right' });
  };

  const invId = row.sales_invoice_id || (row.invoice_no && row.id ? row.id : null);
  if (invId) {
    add(`#/sales/invoices/${invId}`, row.invoice_no || `Invoice #${invId}`, 'receipt');
  }
  if (row.payment_id) {
    add('#/accounting/payments', row.payment_no || `Payment #${row.payment_id}`, 'cash-coin');
  }
  if (row.money_account_id) {
    add(`#/money/view/${row.money_account_id}`, row.money_account_name || 'Wallet ledger', 'wallet2');
  }
  if (row.journal_entry_id) {
    add('#/accounting/journals', `Journal entry #${row.journal_entry_id}`, 'journal-text');
  }
  if (row.customer_id) {
    add(`#/customers/${row.customer_id}`, row.customer_name || 'Customer', 'person');
  }
  if (row.supplier_id) {
    add(`#/suppliers/${row.supplier_id}`, row.supplier_name || 'Supplier', 'truck');
  }
  if (row.product_id) {
    add(`#/medicines/${row.product_id}`, row.product_name || 'Medicine', 'capsule');
  }
  if (row.grn_id || row.goods_receipt_id) {
    const gid = row.grn_id || row.goods_receipt_id;
    add(`#/purchases/grn/${gid}`, row.reference_no || `GRN #${gid}`, 'box-arrow-in-down');
  }
  if (row.purchase_order_id) {
    add(`#/purchases/orders/${row.purchase_order_id}`, row.po_no || `PO #${row.purchase_order_id}`, 'bag-check');
  }

  if (checkKey === 'money_accounts') {
    if (row.gl_account_id) {
      const q = new URLSearchParams({ book: 'all' });
      if (row.gl_code) q.set('search', String(row.gl_code));
      add(`#/statements/account?${q.toString()}`, `GL ${row.gl_code || row.gl_name || 'account'}`, 'journal-richtext');
    }
    (row.wallets || []).forEach((w) => {
      if (w.id) add(`#/money/view/${w.id}`, w.name || w.code || `Wallet #${w.id}`, 'safe2');
    });
    if (Math.abs(Number(row.gl_before_opening || 0)) > 0.0001) {
      add('#/money', 'Fix opening on wallet', 'plus-circle');
    }
  }
  if (checkKey === 'cash_sessions' && (row.id || row.session_id)) {
    add('#/cashClosing', row.session_no || 'Cash session', 'cash-coin');
  }

  const seen = new Set();
  return links.filter((l) => {
    const k = l.href + l.label;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 5);
}

function reconcileTraceCell(checkKey, row) {
  const links = reconcileTraceLinks(checkKey, row);
  if (!links.length) return '<span class="text-muted">—</span>';
  return `<div class="rec-trace-cell">${links.map((l) =>
    `<a class="btn btn-sm btn-outline-secondary rec-trace-link" href="${l.href}" title="Open source document"><i class="bi bi-${l.icon}"></i><span>${UI.esc(l.label)}</span></a>`
  ).join('')}</div>`;
}

function reconcileColumnKeys(rows) {
  const keys = new Set();
  let hasWallets = false;
  (rows || []).forEach((r) => {
    if (!r || typeof r !== 'object') return;
    if (Array.isArray(r.wallets) && r.wallets.length) hasWallets = true;
    Object.keys(r).forEach((k) => {
      if (RECON_NESTED_KEYS.has(k) || RECON_HIDE_KEYS.has(k)) return;
      const v = r[k];
      if (v !== null && typeof v === 'object') return;
      keys.add(k);
    });
  });
  const ordered = [];
  RECON_COLUMN_ORDER.forEach((k) => {
    if (keys.has(k)) {
      ordered.push(k);
      keys.delete(k);
    }
  });
  [...keys].sort().forEach((k) => ordered.push(k));
  if (hasWallets) {
    const at = ordered.findIndex((k) => k === 'gl_name' || k === 'name');
    ordered.splice(at >= 0 ? at + 1 : 0, 0, '_wallets');
  }
  return ['_trace', ...ordered];
}

function reconcileCell(checkKey, key, value, row) {
  if (key === '_trace') return reconcileTraceCell(checkKey, row);
  if (key === '_wallets') {
    const ws = row?.wallets || [];
    if (!ws.length) return '<span class="text-muted">—</span>';
    return ws.map((w) => {
      const label = [w.code, w.name].filter(Boolean).join(' · ') || `#${w.id}`;
      const href = w.id ? `#/money/view/${w.id}` : '';
      return href
        ? `<a class="badge text-bg-light border text-decoration-none me-1 mb-1" href="${href}">${UI.esc(label)}</a>`
        : `<span class="badge text-bg-light border me-1 mb-1">${UI.esc(label)}</span>`;
    }).join('');
  }
  if (value === null || value === undefined || value === '') return '<span class="text-muted">—</span>';
  if (key === 'ok' || key === 'balanced') {
    return reconcileBool(value)
      ? '<span class="badge text-bg-success">OK</span>'
      : '<span class="badge text-bg-danger">Mismatch</span>';
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return '<span class="text-muted">—</span>';
  if (UI.isMoneyKey(key) || key === 'difference') {
    const n = Number(value);
    if (!Number.isFinite(n)) return UI.esc(String(value));
    const tone = key === 'difference' && Math.abs(n) > 0.0001 ? (n > 0 ? 'text-danger fw-semibold' : 'text-warning fw-semibold') : '';
    return `<span class="${tone}">${UI.money(n)}</span>`;
  }
  if (key === 'invoice_no' && row?.id) {
    return UI.idLink(row.invoice_no, { href: `#/sales/invoices/${row.id}` });
  }
  if (key === 'payment_no' && row?.payment_id) {
    return UI.esc(String(value));
  }
  return UI.cell(key, value);
}

function reconcileRowsTable(checkKey, rows, tableId) {
  if (!rows?.length) return '';
  const keys = reconcileColumnKeys(rows);
  if (!keys.length) return '';
  const thead = keys.map((k) => {
    const label = k === '_wallets' ? 'Wallets' : (k === '_trace' ? 'Trace source' : UI.humanize(k));
    const num = k !== '_trace' && k !== '_wallets' && (UI.isMoneyKey(k) || k === 'difference');
    return `<th class="${num ? 'num' : ''} ${k === '_trace' ? 'rec-col-trace' : ''}">${UI.esc(label)}</th>`;
  }).join('');
  const tbody = rows.map((r) => {
    const bad = reconcileRowBad(r);
    return `<tr class="${bad ? 'rec-row-warn' : ''}">${keys.map((k) => {
      const num = k !== '_trace' && k !== '_wallets' && (UI.isMoneyKey(k) || k === 'difference');
      return `<td class="${num ? 'text-end num' : ''} ${k === '_trace' ? 'rec-col-trace' : ''}">${reconcileCell(checkKey, k, k === '_wallets' ? null : r[k], r)}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<div class="reconcile-dt-wrap table-shell mt-2">
    <table id="${UI.esc(tableId)}" class="table table-sm table-hover w-100 reconcile-dt" data-rec-check="${UI.esc(checkKey || '')}">
      <thead class="table-light"><tr>${thead}</tr></thead>
      <tbody>${tbody}</tbody>
    </table>
  </div>`;
}

function reconcileInitTable(table) {
  if (!table) return;
  const wrap = table.closest('.reconcile-dt-wrap');
  if (window.jQuery && $.fn.DataTable.isDataTable(table)) {
    try { $(table).DataTable().columns.adjust(); } catch { /* ignore */ }
    return;
  }
  try {
    if (!window.DT || !window.jQuery || !$.fn.DataTable) throw new Error('DataTables not loaded');
    DT.client(table, {
      buttons: false,
      pageLength: 10,
      lengthMenu: [[5, 10, 25, 50, -1], [5, 10, 25, 50, 'All']],
      ordering: true,
      scrollX: true,
      autoWidth: false,
      searchPlaceholder: 'Filter rows…',
      order: [],
    });
    wrap?.classList.remove('reconcile-dt-wrap--fallback');
    table.classList.remove('reconcile-dt--plain');
    requestAnimationFrame(() => {
      try { $(table).DataTable().columns.adjust(); } catch { /* ignore */ }
    });
  } catch (e) {
    console.warn('[reconciliation] table init failed', e);
    table.classList.add('reconcile-dt--plain');
    wrap?.classList.add('reconcile-dt-wrap--fallback');
  }
}

function reconcileBindCollapses(root) {
  if (!root) return;
  root.querySelectorAll('.rec-check-collapse').forEach((panel) => {
    const card = panel.closest('.rec-check-card');
    const chevron = card?.querySelector('.rec-chevron');
    const runInit = () => panel.querySelectorAll('table.reconcile-dt').forEach(reconcileInitTable);
    panel.addEventListener('shown.bs.collapse', () => {
      chevron?.classList.add('rec-chevron--open');
      runInit();
    });
    panel.addEventListener('hidden.bs.collapse', () => {
      chevron?.classList.remove('rec-chevron--open');
    });
    if (panel.classList.contains('show')) {
      chevron?.classList.add('rec-chevron--open');
      runInit();
    }
  });
}

function reconcileCheckCard(c, idx) {
  const ok = !!c.ok;
  const diff = Number(c.difference || 0);
  const rows = (c.rows || []).filter((r) => r && typeof r === 'object');
  const tableId = `recDt_${String(c.key || idx).replace(/[^a-z0-9_]/gi, '_')}`;
  const collapseId = `recCollapse_${idx}_${String(c.key || 'x').replace(/[^a-z0-9_]/gi, '_')}`;
  const wide = rows.length > 0;
  const open = !ok && rows.length > 0;
  return `<div class="${wide ? 'col-12' : 'col-lg-6'}">
    <div class="card-soft p-3 h-100 rec-check-card ${ok ? '' : 'rec-check-card--warn'}">
      <div class="d-flex align-items-start gap-3 flex-wrap">
        <span class="fs-4 text-${ok ? 'success' : 'danger'}"><i class="bi bi-${reconcileIcon(c.key)}"></i></span>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
            <h6 class="mb-1">${UI.esc(c.label || c.key)}</h6>
            <span class="badge text-bg-${ok ? 'success' : 'danger'}">${ok ? 'Balanced' : 'Check'}</span>
          </div>
          <p class="small text-muted mb-1">${UI.esc(c.detail || '')}</p>
          ${diff ? `<div class="small"><span class="text-muted">Difference:</span> <strong class="text-${diff > 0 ? 'danger' : 'warning'}">${UI.money(diff)}</strong></div>` : ''}
          ${rows.length ? `
            <button class="btn btn-link btn-sm rec-collapse-toggle px-0 mt-2" type="button"
              data-bs-toggle="collapse" data-bs-target="#${collapseId}" aria-expanded="${open ? 'true' : 'false'}">
              <i class="bi bi-chevron-right rec-chevron ${open ? 'rec-chevron--open' : ''}"></i>
              <span>${rows.length} document(s) behind this check</span>
            </button>
            <div class="collapse rec-check-collapse ${open ? 'show' : ''}" id="${collapseId}">
              ${reconcileRowsTable(c.key, rows, tableId)}
            </div>` : ''}
        </div>
      </div>
    </div>
  </div>`;
}


Pages.reconciliation = async function () {
  if (!ERP.can('reconciliation.view')) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'Reconciliation permission is required.');
    return;
  }
  const canRepair = ERP.can('reconciliation.repair');
  const page = document.getElementById('page');
  let scan = null;

  const paint = () => {
    const host = document.getElementById('recBody');
    if (!host || !scan) return;
    const issues = Number(scan.issue_count || 0);
    const checks = scan.checks || [];
    const kpis = `<div class="row g-3 mb-3 report-summary">
      <div class="col-6 col-md-3">${UI.stat('Checks run', String(checks.length), 'bi-clipboard-check', 'primary')}</div>
      <div class="col-6 col-md-3">${UI.stat('Balanced', String(checks.length - issues), 'bi-check2-circle', 'success')}</div>
      <div class="col-6 col-md-3">${UI.stat('To review', String(issues), 'bi-exclamation-triangle', issues ? 'danger' : 'success')}</div>
      <div class="col-6 col-md-3">${UI.stat('Scanned at', scan.generated_at || '', 'bi-clock-history', 'secondary', null, true)}</div>
    </div>`;
    const headline = issues === 0
      ? '<div class="alert alert-success d-flex align-items-center gap-2"><i class="bi bi-shield-check"></i><div>Every figure in the books comes from the same transaction chain.</div></div>'
      : `<div class="alert alert-warning d-flex align-items-center gap-2"><i class="bi bi-shield-exclamation"></i><div>${issues} check(s) need attention. Expand a card and use <strong>Trace source</strong> to open the invoice, wallet or ledger line.</div></div>`;
    host.innerHTML = kpis + headline + `<div class="row g-3">${checks.map(reconcileCheckCard).join('')}</div>`;
    reconcileBindCollapses(host);
  };

  const load = async () => {
    scan = (await AppAPI.get('/accounting/integrity')).data;
    paint();
  };

  const repair = async (url, message) => {
    const ok = await UI.confirm(message, 'Repair the books?', { confirmText: 'Run repair' });
    if (!ok) return;
    try {
      const res = await AppAPI.post(url, {});
      UI.toast(res.message || 'Repair finished');
      await load();
    } catch (e) {
      UI.error(e);
    }
  };

  page.innerHTML = `${UI.pageHead({
    title: 'Reconciliation',
    subtitle: 'Money accounts and the ledger, checked against the documents that created them',
    actions: [
      '<button type="button" class="btn btn-sm btn-outline-primary" id="recRescan"><i class="bi bi-arrow-clockwise"></i> Run check again</button>',
      canRepair ? '<button type="button" class="btn btn-sm btn-outline-secondary" id="recFixCash"><i class="bi bi-cash-stack"></i> Record missing wallet entries</button>' : '',
      canRepair ? '<button type="button" class="btn btn-sm btn-outline-secondary" id="recFixAp"><i class="bi bi-truck"></i> Bill received goods</button>' : '',
    ].filter(Boolean).join(''),
  })}
  <div id="recBody">${UI.loading('Running the integrity checks...')}</div>`;

  document.getElementById('recRescan')?.addEventListener('click', () => load());
  document.getElementById('recFixCash')?.addEventListener('click', () => repair(
    '/accounting/integrity/repair-cash-sales',
    'Record the wallet entry for every settled counter sale that is in the ledger but missing from the money accounts? Nothing else is changed.'
  ));
  document.getElementById('recFixAp')?.addEventListener('click', () => repair(
    '/accounting/integrity/bill-received',
    'Raise supplier bills only for POs that pass GRN reconciliation (billable qty minus already invoiced; duplicate GRNs are skipped)?'
  ));

  try {
    await load();
  } catch (e) {
    page.innerHTML = UI.empty('Reconciliation unavailable', UI.formatError(e));
  }
};
