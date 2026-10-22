/**
 * Customer & supplier detail pages: card sections + date/status filters + DataTables.
 * Loaded after pages.js so these handlers replace the simpler ones.
 */

function partyIsoToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function partyIsoMonthStart() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-01';
}

/** Map UI date filters to statement API query (all history when both empty). */
function partyStatementApiQuery(from, to) {
  const f = String(from || '').trim();
  const t = String(to || '').trim();
  if (!f && !t) return { all: true, to: partyIsoToday() };
  if (f && t) return { from: f, to: t };
  if (f && !t) return { from: f, to: partyIsoToday() };
  return { from: partyIsoMonthStart(), to: t };
}

function partyBillingStatusBadge(status, row) {
  const s = String(status || '').toLowerCase();
  const tones = {
    received_billed: 'success',
    fully_billed: 'success',
    received_unbilled: 'warning',
    partially_billed: 'info',
    exception: 'danger',
    no_receipt: 'secondary',
  };
  const label = row?.billing_status_label || UI.humanize(String(s).replace(/_/g, ' '));
  return `<span class="badge text-bg-${tones[s] || 'secondary'}">${UI.esc(label)}</span>`;
}

function partyStatementApplyQuery(qs, from, to) {
  const q = partyStatementApiQuery(from, to);
  if (q.all) {
    qs.set('all', '1');
    qs.set('to', q.to);
  } else {
    qs.set('from', q.from);
    qs.set('to', q.to);
  }
}

function partySectionCard(id, title, icon, statuses = [], reportHref = '') {
  const isLedger = id === 'custLedger' || id === 'supLedger';
  const statusHtml = statuses.length
    ? `<div><label class="form-label">Status</label>
        <select class="form-select form-select-sm lookup-skip" data-pf="status">
          <option value="">All</option>
          ${statuses.map(([v, l]) => `<option value="${UI.esc(v)}">${UI.esc(l)}</option>`).join('')}
        </select></div>`
    : '';
  const reportBtn = reportHref
    ? `<a class="btn btn-sm btn-outline-primary" href="${UI.esc(reportHref)}"><i class="bi bi-file-earmark-text me-1"></i>Full report</a>`
    : '';
  const printBtn = isLedger
    ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-pf="print-stmt"><i class="bi bi-printer me-1"></i>Print</button>`
    : '';
  const rangeHtml = isLedger ? `<div><label class="form-label">Quick range</label>
      <select class="form-select form-select-sm lookup-skip" data-pf="range">
        <option value="all">All time</option>
        <option value="month" selected>This month</option>
        <option value="last">Last month</option>
        <option value="year">This year</option>
      </select></div>` : '';
  const filterActions = isLedger
    ? `<div class="d-flex flex-column gap-1 align-self-end">
        <button type="button" class="btn btn-sm btn-primary" data-pf="apply"><i class="bi bi-funnel me-1"></i>Apply</button>
        <button type="button" class="btn btn-sm btn-outline-secondary" data-pf="reset">Reset</button>
      </div>`
    : `<button type="button" class="btn btn-sm btn-primary" data-pf="apply"><i class="bi bi-funnel me-1"></i>Apply</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" data-pf="reset">Reset</button>`;
  return `<div class="card-soft p-3 h-100 party-section" data-party-section="${UI.esc(id)}">
    <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
      <h6 class="mb-0"><i class="bi bi-${UI.esc(icon)} me-1"></i>${UI.esc(title)}</h6>
      <div class="d-flex align-items-center gap-2 flex-wrap justify-content-end">
        ${reportBtn}
        ${printBtn}
        <span class="badge text-bg-light border party-sec-count" data-pf="count">0</span>
      </div>
    </div>
    <div class="table-filters report-filters mb-2 align-items-end">
      ${rangeHtml}
      <div><label class="form-label">From</label>
        <input type="date" class="form-control form-control-sm" data-pf="from"></div>
      <div><label class="form-label">To</label>
        <input type="date" class="form-control form-control-sm" data-pf="to"></div>
      ${statusHtml}
      ${filterActions}
    </div>
    ${isLedger ? '<div class="party-ledger-totals small mb-2" data-pf="totals"></div>' : ''}
    <div class="table-shell border-0 shadow-none bg-transparent">
      <table id="${UI.esc(id)}" class="table table-hover table-sm w-100"></table>
    </div>
  </div>`;
}

function mountPartySection(id, rows, columns, opts = {}) {
  const all = Array.isArray(rows) ? rows.slice() : [];
  const dateKey = opts.dateKey || 'date';
  const statusKey = opts.statusKey || 'status';
  const root = document.querySelector(`[data-party-section="${id}"]`);
  const countEl = root?.querySelector('[data-pf="count"]');
  const dt = DT.client('#' + id, {
    data: all,
    columns,
    buttons: true,
    pageLength: opts.pageLength || 10,
    order: opts.order || [[0, 'desc']],
    empty: opts.empty || 'Nothing here yet.',
    searchPlaceholder: opts.searchPlaceholder || 'Search…',
  });
  if (!dt || !root) return null;

  const rowDate = (r) => String(
    r[dateKey] || r.date || r.payment_date || r.invoice_date || r.po_date || r.so_date || r.return_date || r.grn_date || ''
  ).slice(0, 10);
  const rowStatus = (r) => String(r[statusKey] || r.type || '').toLowerCase();
  const statusMatch = (st, r) => {
    if (!st) return true;
    const rs = rowStatus(r);
    if (st === 'unpaid') {
      const due = Number(r.total_amount || 0) - Number(r.paid_amount || 0);
      return (rs === 'posted' || rs === 'partial' || rs === 'unpaid') && due > 0.0001;
    }
    if (st === 'bill' || st === 'invoice') return rs === 'invoice' || rs === 'bill';
    return rs === st;
  };

  const totalsEl = root.querySelector('[data-pf="totals"]');
  const partyRangeDates = (key) => {
    const d = new Date();
    const y = d.getFullYear();
    const p = (n) => String(n).padStart(2, '0');
    const today = y + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    if (key === 'last') {
      const start = new Date(y, d.getMonth() - 1, 1);
      const end = new Date(y, d.getMonth(), 0);
      return [UI.isoDate(start), UI.isoDate(end)];
    }
    if (key === 'year') return [y + '-01-01', today];
    if (key === 'all' || !key) return ['', ''];
    return [y + '-' + p(d.getMonth() + 1) + '-01', today];
  };

  const withRunningBalance = (rows) => {
    const sorted = rows.slice().sort((a, b) => String(rowDate(a)).localeCompare(String(rowDate(b))));
    let run = 0;
    const mapped = sorted.map((r) => {
      run += Number(r.debit || 0) - Number(r.credit || 0);
      return { ...r, balance: run };
    });
    return mapped.sort((a, b) => String(rowDate(b)).localeCompare(String(rowDate(a))));
  };

  const apply = () => {
    const from = root.querySelector('[data-pf="from"]')?.value || '';
    const to = root.querySelector('[data-pf="to"]')?.value || '';
    const st = (root.querySelector('[data-pf="status"]')?.value || '').toLowerCase();
    let filtered = all.filter((r) => {
      const d = rowDate(r);
      if (from && d && d < from) return false;
      if (to && d && d > to) return false;
      if (!statusMatch(st, r)) return false;
      return true;
    });
    if (opts.ledger) filtered = withRunningBalance(filtered);
    dt.clear();
    dt.rows.add(filtered);
    dt.draw();
    if (countEl) countEl.textContent = String(filtered.length);
    if (totalsEl && opts.ledger) {
      const debit = filtered.reduce((s, r) => s + Number(r.debit || 0), 0);
      const credit = filtered.reduce((s, r) => s + Number(r.credit || 0), 0);
      const closing = filtered.length ? Number(filtered[0].balance || 0) : 0;
      totalsEl.innerHTML = `<span class="text-muted">Period totals:</span>
        <strong class="ms-2">Debit ${UI.money(debit)}</strong>
        <strong class="ms-2">Credit ${UI.money(credit)}</strong>
        <strong class="ms-2">Balance ${UI.money(closing)}</strong>`;
    } else if (totalsEl) totalsEl.innerHTML = '';
  };

  const fromEl = root.querySelector('[data-pf="from"]');
  const toEl = root.querySelector('[data-pf="to"]');

  root.querySelector('[data-pf="range"]')?.addEventListener('change', (e) => {
    const [f, t] = partyRangeDates(e.target.value || '');
    if (fromEl) fromEl.value = f;
    if (toEl) toEl.value = t;
    apply();
  });
  root.querySelector('[data-pf="apply"]')?.addEventListener('click', apply);
  if (opts.ledger) {
    const range = root.querySelector('[data-pf="range"]');
    const [f, t] = partyRangeDates('month');
    if (range) range.value = 'month';
    if (fromEl) fromEl.value = f;
    if (toEl) toEl.value = t;
  }
  root.querySelector('[data-pf="reset"]')?.addEventListener('click', () => {
    const range = root.querySelector('[data-pf="range"]');
    if (range) {
      range.value = 'month';
      const [f, t] = partyRangeDates('month');
      if (fromEl) fromEl.value = f;
      if (toEl) toEl.value = t;
    } else {
      root.querySelectorAll('[data-pf="from"], [data-pf="to"]').forEach((el) => { el.value = ''; });
    }
    const sel = root.querySelector('[data-pf="status"]');
    if (sel) sel.value = '';
    apply();
  });
  root.querySelector('[data-pf="status"]')?.addEventListener('change', apply);
  if (typeof opts.onPrint === 'function') {
    root.querySelector('[data-pf="print-stmt"]')?.addEventListener('click', () => opts.onPrint());
  }
  apply();
  return {
    dt,
    replaceRows(newRows) {
      all.length = 0;
      (newRows || []).forEach((r) => all.push(r));
      apply();
    },
  };
}

function partyUpdateStatCards(prefix, c) {
  const map = prefix === 'supplier'
    ? {
      current_balance: c.current_balance,
      open_total: c.open_total,
      billed_total: c.billed_total,
      paid_total: c.paid_total,
      returned_total: c.returned_total,
      unbilled_received_total: c.unbilled_received_total,
      opening_balance: c.opening_balance,
      credit_limit: c.credit_limit,
    }
    : {
      current_balance: c.current_balance,
      open_total: c.open_total,
      billed_total: c.billed_total,
      paid_total: c.paid_total,
      returned_total: c.returned_total,
      opening_balance: c.opening_balance,
      credit_limit: c.credit_limit,
    };
  Object.entries(map).forEach(([key, val]) => {
    document.querySelectorAll(`[data-party-stat="${key}"] .value`).forEach((el) => {
      el.innerHTML = key === 'current_balance' ? UI.moneyCell(val, 'balance') : UI.money(val);
    });
  });
}

function partyRegisterDetail(type, id, sections, refreshBuilder) {
  if (!window.RealtimeSync) return;
  RealtimeSync.registerParty({
    type,
    id: String(id),
    refresh: refreshBuilder,
  });
}

/**
 * Receivables analytics shown above the customer list: summary cards, the aging
 * ladder and the customers to chase first. All figures come from the open sales
 * invoices themselves (/receivables/summary), never from a stored shortcut.
 */
function partyAgingLadder(aging, toneMap) {
  const keys = ['current', 'd1_30', 'd31_60', 'd61_90', 'd90_plus'];
  const labels = { current: 'Current', d1_30: '1-30', d31_60: '31-60', d61_90: '61-90', d90_plus: '90+' };
  const total = Number(aging.total || 0) || 1;
  return `<div class="row g-2">${keys.map((k) => {
    const v = Number(aging[k] || 0);
    const pct = Math.round((v / total) * 100);
    return `<div class="col-6 col-md">
      <div class="border rounded-3 p-2 h-100">
        <div class="small text-muted">${labels[k]}</div>
        <div class="fw-semibold">${UI.money(v)}</div>
        <div class="progress mt-1" style="height:4px"><div class="progress-bar bg-secondary" style="width:${pct}%"></div></div>
      </div>
    </div>`;
  }).join('')}</div>`;
}

function partyReceivablePanel(d) {
  if (!d || !d.summary) return '';
  const s = d.summary;
  const top = (d.rows || []).slice(0, 5);
  return `<div class="row g-3 mb-3 report-summary">
    <div class="col-6 col-md-3">${UI.stat('Total receivable', Number(s.total_debt), 'bi-wallet', 'plain', '#/accounting/reconciliation')}</div>
    <div class="col-6 col-md-3">${UI.stat('Overdue', Number(s.overdue_debt), 'bi-exclamation-circle', 'plain')}</div>
    <div class="col-6 col-md-3">${UI.stat('Customers owing', String(s.customers_with_debt), 'bi-people', 'plain')}</div>
    <div class="col-6 col-md-3">${UI.stat('Over 30 days', Number(s.overdue_30), 'bi-hourglass-split', 'plain')}</div>
  </div>
  <div class="card-soft p-3 mb-3">
    <div class="d-flex align-items-center justify-content-between mb-2">
      <h6 class="mb-0"><i class="bi bi-bar-chart-steps me-2"></i>Receivable aging</h6>
      <span class="small text-muted">${(d.rows || []).length} customer(s) with an open invoice</span>
    </div>
    ${partyAgingLadder(d.aging || {}, { current: 'success', d1_30: 'info', d31_60: 'warning', d61_90: 'warning', d90_plus: 'danger' })}
    ${d.oldest_outstanding ? `<div class="small text-muted mt-2"><i class="bi bi-clock-history me-1"></i>Oldest: <a href="#/customers/${d.oldest_outstanding.id}">${UI.esc(d.oldest_outstanding.name || '')}</a> · ${UI.money(d.oldest_outstanding.outstanding)} · ${d.oldest_outstanding.days_outstanding} day(s)</div>` : ''}
  </div>
  ${top.length ? `<div class="table-shell mb-3"><table class="table table-sm mb-0">
    <thead><tr><th>Customer</th><th class="text-end">Open invoices</th><th class="text-end">Outstanding</th><th class="text-end">Age</th></tr></thead>
    <tbody>${top.map((r) => `<tr>
      <td>${UI.nameLink('#/customers/' + r.id, r.name, 'bi-person')}</td>
      <td class="text-end">${UI.esc(String(r.invoice_count))}</td>
      <td class="text-end">${UI.money(r.outstanding)}</td>
      <td>${UI.badge(r.status)}</td>
    </tr>`).join('')}</tbody>
  </table></div>` : ''}`;
}

function partyPayablePanel(d) {
  if (!d || !d.summary) return '';
  const s = d.summary;
  const unbilled = (d.unbilled_received || []).slice(0, 5);
  return `<div class="row g-3 mb-3 report-summary">
    <div class="col-6 col-md-3">${UI.stat('Total payable', Number(s.total_debt), 'bi-wallet', 'danger', '#/accounting/reconciliation')}</div>
    <div class="col-6 col-md-3">${UI.stat('Billed', Number(s.billed_debt), 'bi-receipt', 'primary')}</div>
    <div class="col-6 col-md-3">${UI.stat('Received not billed', Number(s.received_not_billed), 'bi-truck', Number(s.received_not_billed) ? 'warning' : 'success')}</div>
    <div class="col-6 col-md-3">${UI.stat('Overdue', Number(s.overdue_debt), 'bi-exclamation-circle', Number(s.overdue_debt) ? 'danger' : 'success')}</div>
  </div>
  <div class="card-soft p-3 mb-3">
    <div class="flex-grow-1">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <h6 class="mb-0"><i class="bi bi-bar-chart-steps me-2"></i>Payable aging</h6>
        <span class="small text-muted">${(d.rows || []).length} supplier(s) with an open bill</span>
      </div>
      ${partyAgingLadder(d.aging || {}, { current: 'success', d1_30: 'info', d31_60: 'warning', d61_90: 'warning', d90_plus: 'danger' })}
      ${s.received_not_billed ? `<div class="small text-warning-emphasis mt-2"><i class="bi bi-exclamation-triangle me-1"></i>${s.unbilled_orders} order(s) received but not billed — ${UI.money(s.received_not_billed)} of goods are in stock without a supplier bill.</div>` : ''}
    </div>
  </div>
  ${unbilled.length ? `<div class="table-shell mb-3"><table class="table table-sm mb-0">
    <thead><tr><th>Order</th><th>Supplier</th><th>Status</th><th class="text-end">Billable</th><th class="text-end">GRN / PI</th></tr></thead>
    <tbody>${unbilled.map((r) => `<tr>
      <td>${UI.nameLink('#/purchases/orders/' + r.id, r.po_no, 'bi-truck')}</td>
      <td>${UI.nameLink('#/suppliers/' + r.supplier_id, r.supplier_name || '—', 'bi-truck')}</td>
      <td>${partyBillingStatusBadge(r.billing_status, r)}${r.can_auto_bill ? '' : ' <span class="badge text-bg-light border">Review</span>'}</td>
      <td class="text-end text-warning-emphasis">${UI.money(r.billable_value ?? r.unbilled_value)}</td>
      <td class="text-end text-muted small">${UI.esc(String(r.grn_count ?? '—'))} / ${UI.esc(String(r.pi_posted_count ?? '—'))}</td>
    </tr>`).join('')}</tbody>
  </table></div>` : ''}`;
}


function partyProfileHtml(c) {
  return `<div class="card-soft p-4 h-100">
    <div class="profile-hero mb-3">
      <span class="user-avatar user-avatar-fallback">${UI.esc(UI.initials(c.name))}</span>
      <div>
        <h2 class="h5 mb-1">${UI.esc(c.name)}</h2>
        <div>${UI.badge(c.status)}</div>
      </div>
    </div>
    <div class="profile-grid">
      <div class="profile-kv"><i class="bi bi-hash"></i><div><span>Code</span><strong>${UI.esc(c.code || '—')}</strong></div></div>
      <div class="profile-kv"><i class="bi bi-telephone"></i><div><span>Phone</span><strong>${UI.esc(c.phone || '—')}</strong></div></div>
      <div class="profile-kv"><i class="bi bi-envelope"></i><div><span>Email</span><strong>${UI.esc(c.email || '—')}</strong></div></div>
      <div class="profile-kv"><i class="bi bi-geo"></i><div><span>City</span><strong>${UI.esc(c.city || '—')}</strong></div></div>
      <div class="profile-kv"><i class="bi bi-calendar3"></i><div><span>Payment term</span><strong>${UI.esc(c.payment_term_name || (c.payment_term_days != null ? c.payment_term_days + ' days' : '—'))}</strong></div></div>
      <div class="profile-kv"><i class="bi bi-geo-alt"></i><div><span>Address</span><strong>${UI.esc(c.address || '—')}</strong></div></div>
    </div>
  </div>`;
}

function partyLedgerForPrint(sectionId, allLedger) {
  const root = document.querySelector(`[data-party-section="${sectionId}"]`);
  const from = root?.querySelector('[data-pf="from"]')?.value || '';
  const to = root?.querySelector('[data-pf="to"]')?.value || '';
  const status = (root?.querySelector('[data-pf="status"]')?.value || '').toLowerCase();
  let rows = null;
  try {
    if (window.jQuery && jQuery.fn?.dataTable?.isDataTable('#' + sectionId)) {
      rows = jQuery('#' + sectionId).DataTable().rows({ search: 'applied' }).data().toArray();
    }
  } catch { /* ignore */ }
  if (!rows) {
    const list = Array.isArray(allLedger) ? allLedger : [];
    rows = list.filter((r) => {
      const d = String(r.date || '').slice(0, 10);
      if (from && d && d < from) return false;
      if (to && d && d > to) return false;
      if (status) {
        const rs = String(r.type || r.status || '').toLowerCase();
        if (status === 'bill' || status === 'invoice') {
          if (!(rs === 'invoice' || rs === 'bill')) return false;
        } else if (rs !== status) {
          return false;
        }
      }
      return true;
    });
  }
  return { rows, from, to, status };
}

/**
 * Print a party statement through the Statement Engine, so the paper is exactly
 * the same sheet as #/statements/customer | #/statements/supplier (and every
 * other ledger): opening balance, running balance, period totals.
 * The section's own date filters are honoured; when the on-screen list is
 * filtered to one document type the printed statement still shows the whole
 * account, and says so in its notes.
 */
async function printPartyNow(kind, party, ledger) {
  const sectionId = kind === 'supplier' ? 'supLedger' : 'custLedger';
  const { from, to, status } = partyLedgerForPrint(sectionId, ledger);
  const key = kind === 'supplier' ? 'supplier_id' : 'customer_id';
  const qs = new URLSearchParams();
  if (Number(party.id)) qs.set(key, String(party.id));
  partyStatementApplyQuery(qs, from, to);
  try {
    const env = (await AppAPI.get('/statements/' + kind + '?' + qs.toString())).data;
    UI.printStatement(env);
  } catch (err) {
    UI.toast((err && err.message) || 'Could not build this statement', 'danger');
  }
}

Pages.customers = async function (parts) {
  const routeToken = ERP.pageToken();
  if (parts[0]) {
    const c = (await AppAPI.get('/customers/' + parts[0])).data;
    // Customer fetched: paint only while this profile is still the live page.
    if (!ERP.isActiveRoute('customers', routeToken)) return;
    const patientTitle = UI.patientDisplayName(c);
    const canUpdate = ERP.can('customers.update') || ERP.can('customers.manage');
    const invoices = c.invoices || [];
    const payments = c.payments || [];
    const orders = c.orders || [];
    const returns = c.returns || [];
    const ledger = c.ledger || [];
    const canPay = ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert');
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: UI.esc(patientTitle),
        subtitle: [UI.isWalkInParty(c) ? UI.WALK_IN_PATIENT : UI.REGISTERED_PATIENT, c.code, c.city, c.status].filter(Boolean).join(' · '),
        back: '#/customers',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/statements/customer?customer_id=${c.id}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          `<button type="button" class="btn btn-sm btn-outline-secondary" id="printCustStmt"><i class="bi bi-printer"></i> Print</button>`,
          canPay ? `<button type="button" class="btn btn-sm btn-success" id="payCust"><i class="bi bi-cash-coin"></i> Receive payment</button>` : '',
          canUpdate && !UI.isWalkInParty(c) ? '<button type="button" class="btn btn-sm btn-primary" id="editCust"><i class="bi bi-pencil"></i> Update customer</button>' : '',
        ].filter(Boolean).join(''),
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">${partyProfileHtml(c)}</div>
        <div class="col-lg-8">
          <div class="row g-3 report-summary">
            <div class="col-6 col-md-3" data-party-stat="current_balance">${UI.stat('AR balance', Number(c.current_balance || 0), 'bi-wallet', 'warning')}</div>
            <div class="col-6 col-md-3" data-party-stat="open_total">${UI.stat('Open invoices', Number(c.open_total || 0), 'bi-exclamation-circle', 'warning')}</div>
            <div class="col-6 col-md-3" data-party-stat="billed_total">${UI.stat('Billed', Number(c.billed_total || 0), 'bi-receipt', 'primary')}</div>
            <div class="col-6 col-md-3" data-party-stat="paid_total">${UI.stat('Paid', Number(c.paid_total || 0), 'bi-check2-circle', 'success')}</div>
            <div class="col-6 col-md-3" data-party-stat="returned_total">${UI.stat('Returns', Number(c.returned_total || 0), 'bi-arrow-return-left', 'info')}</div>
            <div class="col-6 col-md-3" data-party-stat="opening_balance">${UI.stat('Opening', Number(c.opening_balance || 0), 'bi-door-open', 'secondary')}</div>
            <div class="col-6 col-md-3" data-party-stat="credit_limit">${UI.stat('Credit limit', Number(c.credit_limit || 0), 'bi-shield', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Documents', String(invoices.length + orders.length + payments.length), 'bi-files', 'primary')}</div>
          </div>
        </div>
      </div>
      <div class="row g-3">
        <div class="col-12">${partySectionCard('custLedger', 'Customer statement', 'journal-text', [['bill', 'Bill'], ['payment', 'Payment'], ['return', 'Return'], ['receipt', 'Receipt'], ['opening', 'Opening']], `#/statements/customer?customer_id=${c.id}`)}</div>
        <div class="col-lg-6">${partySectionCard('custPayments', 'Payments', 'cash-coin')}</div>
        <div class="col-lg-6">${partySectionCard('custInvoices', 'Sales invoices', 'receipt', [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('custOrders', 'Sales orders', 'bag-check', [['draft', 'Draft'], ['confirmed', 'Confirmed'], ['fulfilled', 'Fulfilled'], ['cancelled', 'Cancelled']])}</div>
        <div class="col-lg-6">${partySectionCard('custReturns', 'Sales credit notes', 'arrow-return-left', [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']])}</div>
      </div>`;

    const secLedger = mountPartySection('custLedger', ledger, [
      { title: 'Date', data: 'date', render: (v) => UI.date(v || '') },
      { title: 'Type', data: 'type', render: (v) => UI.esc(v || '') },
      { title: 'Ref', data: 'ref', render: (v, _, r) => (r.href ? UI.idLink(v, { href: r.href }) : UI.idLink(v)) },
      { title: 'Debit', data: 'debit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Credit', data: 'credit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Balance', data: 'balance', className: 'text-end', render: (v) => (v != null && v !== '' ? UI.money(v) : '—') },
    ], { dateKey: 'date', statusKey: 'type', ledger: true, empty: 'No account movements yet.', onPrint: () => printPartyNow('customer', c, ledger) });

    const secPayments = mountPartySection('custPayments', payments, [
      { title: 'No', data: 'payment_no', render: (v) => UI.idLink(v, { href: '#/accounting/payments' }) },
      { title: 'Date', data: 'payment_date', render: (v) => UI.date(v || '') },
      { title: 'Method', data: 'method_name', render: (v, _, r) => UI.esc(v || r.status || '') },
      { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'payment_date', empty: 'No payments.' });

    const secInvoices = mountPartySection('custInvoices', invoices, [
      { title: 'No', data: 'invoice_no', render: (v, _, r) => UI.idLink(v, { href: '#/sales/invoices/' + r.id }) },
      { title: 'Date', data: 'invoice_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v, _, r) => DT.moneyStatus(v, r) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Paid', data: 'paid_amount', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Due', data: null, className: 'text-end', render: (_, __, r) => UI.money(Math.max(0, Number(r.total_amount || 0) - Number(r.paid_amount || 0))) },
      { title: 'Action', data: null, orderable: false, className: 'text-end', render: (_, __, r) => {
        const due = Number(r.total_amount || 0) - Number(r.paid_amount || 0);
        const ok = canPay && due > 0.0001 && ['posted', 'partial', 'unpaid'].includes(String(r.status || '').toLowerCase());
        return ok
          ? `<button type="button" class="btn btn-sm btn-outline-success party-pay-inv" data-pay-inv="${r.id}" data-due="${UI.esc(due)}">Pay</button>`
          : '—';
      } },
    ], { dateKey: 'invoice_date', statusKey: 'status', empty: 'No invoices yet.' });

    const secOrders = mountPartySection('custOrders', orders, [
      { title: 'No', data: 'so_no', render: (v, _, r) => UI.idLink(v, { href: '#/sales/orders/' + r.id }) },
      { title: 'Date', data: 'so_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'so_date', empty: 'No orders.' });

    const secReturns = mountPartySection('custReturns', returns, [
      { title: 'No', data: 'return_no', render: (v, _, r) => UI.idLink(v, { href: '#/sales/returns/' + r.id }) },
      { title: 'Date', data: 'return_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'return_date', empty: 'No returns.' });

    partyRegisterDetail('customer', c.id, null, async () => {
      const fresh = (await AppAPI.get('/customers/' + c.id)).data;
      if (!ERP.isActiveRoute('customers', routeToken)) return;
      partyUpdateStatCards('customer', fresh);
      secLedger?.replaceRows(fresh.ledger || []);
      secPayments?.replaceRows(fresh.payments || []);
      secInvoices?.replaceRows(fresh.invoices || []);
      secOrders?.replaceRows(fresh.orders || []);
      secReturns?.replaceRows(fresh.returns || []);
    });

    const openBusy = (btn, fn) => UI.withBusy(btn, fn, { busyText: 'Opening...' }).catch(() => {});
    document.getElementById('printCustStmt')?.addEventListener('click', () => printPartyNow('customer', c, ledger));
    document.getElementById('editCust')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => crudForm('customer', '/customers', partyFields(), c));
    });
    document.getElementById('payCust')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => {
        if (typeof Pages.recordPayment !== 'function') throw new Error('Payment form is not loaded. Refresh the page.');
        return Pages.recordPayment({
          party_type: 'customer',
          customer_id: c.id,
          customer_name: c.name,
          amount: Number(c.open_total || c.current_balance || 0) > 0 ? Number(c.open_total || c.current_balance) : undefined,
        });
      });
    });
    document.getElementById('page')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.party-pay-inv');
      if (!btn) return;
      openBusy(btn, () => {
        if (typeof Pages.recordPayment !== 'function') throw new Error('Payment form is not loaded. Refresh the page.');
        return Pages.recordPayment({
          party_type: 'customer',
          customer_id: c.id,
          customer_name: c.name,
          invoice_id: btn.dataset.payInv,
          amount: Number(btn.dataset.due || 0) || undefined,
        });
      });
    });
    return;
  }
  const arSummary = await AppAPI.get('/receivables/summary').then((r) => r.data).catch(() => null);
  await simpleCrud('Customers', '/customers', partyFields(), [
    ['Code', (r) => `<span class="table-code">${UI.esc(r.code || '')}</span>`],
    ['Name', (r) => UI.patientPartyLink(r.id, r.name, r.code)],
    ['Phone', (r) => UI.esc(r.phone || '')],
    ['Balance', (r) => UI.money(r.current_balance)],
    ['Status', (r) => UI.badge(r.status)],
  ], 'customers.manage', {
    subtitle: 'Walk-in and registered customer billing accounts',
    extraHtml: partyReceivablePanel(arSummary),
    deletePerm: 'customers.delete',
    canDeleteRow: (r) => {
      if (UI.isWalkInParty(r)) return false;
      const name = String(r.name || '').trim().toLowerCase();
      const code = String(r.code || '').trim().toUpperCase();
      return !(code === 'CASH' || name === 'cash sale');
    },
    deleteLabel: (r) => UI.patientDisplayName(r),
  });
};

Pages.suppliers = async function (parts) {
  const routeToken = ERP.pageToken();
  if (parts[0]) {
    const c = (await AppAPI.get('/suppliers/' + parts[0])).data;
    // Supplier fetched: paint only while this profile is still the live page.
    if (!ERP.isActiveRoute('suppliers', routeToken)) return;
    const canUpdate = ERP.can('suppliers.update') || ERP.can('suppliers.manage');
    const invoices = c.invoices || [];
    const payments = c.payments || [];
    const orders = c.orders || [];
    const receipts = c.receipts || [];
    const returns = c.returns || [];
    const products = c.products || [];
    const ledger = c.ledger || [];
    const receivingBilling = c.receiving_billing || c.unbilled_received || [];
    const unbilled = receivingBilling.filter((r) => Number(r.billable_value ?? r.unbilled_value ?? 0) > 0.0001);
    const billEligible = unbilled.filter((r) => r.can_auto_bill);
    const billReview = unbilled.filter((r) => !r.can_auto_bill);
    const unbilledTotal = Number(c.unbilled_received_total || 0);
    const billableAutoTotal = Number(
      c.billable_auto_total
      ?? billEligible.reduce((s, r) => s + Number(r.billable_value ?? r.unbilled_value ?? 0), 0)
    );
    const postedBillCount = invoices.filter((i) => ['posted', 'paid', 'partial'].includes(String(i.status || '').toLowerCase())).length;
    const canPay = ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert');
    const canBillReceived = ERP.can('accounting.post');
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: UI.esc(c.name),
        subtitle: [c.code, c.city, c.status].filter(Boolean).join(' · '),
        back: '#/suppliers',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/statements/supplier?supplier_id=${c.id}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          `<button type="button" class="btn btn-sm btn-outline-secondary" id="printSupStmt"><i class="bi bi-printer"></i> Print</button>`,
          canPay ? `<button type="button" class="btn btn-sm btn-success" id="paySup"><i class="bi bi-cash-coin"></i> Pay supplier</button>` : '',
          canUpdate ? '<button type="button" class="btn btn-sm btn-primary" id="editSup"><i class="bi bi-pencil"></i> Update supplier</button>' : '',
        ].filter(Boolean).join(''),
      })}
      ${unbilled.length ? `<div class="alert alert-warning d-flex flex-wrap align-items-center gap-3 mb-3" role="alert">
        <div class="flex-grow-1">
          <strong><i class="bi bi-exclamation-triangle me-1"></i>Received goods vs supplier bills (GRNI)</strong>
          <div class="small mt-1">${unbilled.length} order(s) still have billable receipt (${UI.money(unbilledTotal)} at line level).
            Only <strong>posted purchase invoices</strong> hit AP and this statement — not PO/GRN counts alone.
            ${billEligible.length ? `<strong>${billEligible.length}</strong> eligible to bill (${UI.money(billableAutoTotal)}).` : ''}
            ${billReview.length ? `<strong class="text-danger">${billReview.length}</strong> need review (duplicate GRN / mismatch) before auto-billing.` : ''}</div>
          <ul class="small mb-0 mt-2 ps-3">${unbilled.slice(0, 10).map((r) => {
            const ex = (r.exceptions || [])[0];
            const hint = ex?.message ? ` — ${ex.message}` : (r.can_auto_bill ? '' : ' — review required');
            return `<li>${UI.esc(r.po_no || 'PO')} · ${partyBillingStatusBadge(r.billing_status, r)} · ${UI.money(r.billable_value ?? r.unbilled_value)}${UI.esc(hint)}</li>`;
          }).join('')}</ul>
        </div>
        ${canBillReceived && billEligible.length ? '<button type="button" class="btn btn-sm btn-warning" id="billUnbilledSup"><i class="bi bi-receipt-cutoff me-1"></i>Bill eligible orders</button>' : ''}
      </div>` : ''}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">${partyProfileHtml(c)}</div>
        <div class="col-lg-8">
          <div class="row g-3 report-summary">
            <div class="col-6 col-md-3" data-party-stat="current_balance">${UI.stat('AP balance', Number(c.current_balance || 0), 'bi-wallet', 'danger')}</div>
            <div class="col-6 col-md-3" data-party-stat="open_total">${UI.stat('Open bills', Number(c.open_total || 0), 'bi-exclamation-circle', 'warning')}</div>
            <div class="col-6 col-md-3" data-party-stat="billed_total">${UI.stat('Billed', Number(c.billed_total || 0), 'bi-receipt', 'primary')}</div>
            <div class="col-6 col-md-3" data-party-stat="paid_total">${UI.stat('Paid', Number(c.paid_total || 0), 'bi-check2-circle', 'success')}</div>
            <div class="col-6 col-md-3" data-party-stat="returned_total">${UI.stat('Returns', Number(c.returned_total || 0), 'bi-arrow-return-left', 'info')}</div>
            <div class="col-6 col-md-3" data-party-stat="refund_total">${UI.stat('Cash refunds', Number(c.refund_total || 0), 'bi-cash-stack', 'success')}</div>
            <div class="col-6 col-md-3" data-party-stat="opening_balance">${UI.stat('Opening', Number(c.opening_balance || 0), 'bi-door-open', 'secondary')}</div>
            <div class="col-6 col-md-3" data-party-stat="credit_limit">${UI.stat('Credit limit', Number(c.credit_limit || 0), 'bi-shield', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Posted bills', String(postedBillCount), 'bi-receipt-cutoff', 'primary')}</div>
            <div class="col-6 col-md-3">${UI.stat('PO / GRN', `${orders.length} / ${receipts.length}`, 'bi-files', 'secondary')}</div>
          </div>
          ${Number(c.current_balance || 0) < -0.009 ? `<p class="small text-muted mb-0 mt-2">Negative AP balance = supplier credit (they owe you / overpaid).</p>` : ''}
        </div>
      </div>
      <div class="row g-3">
        <div class="col-12">${partySectionCard('supLedger', 'Supplier statement', 'journal-text', [['bill', 'Bill'], ['payment', 'Payment'], ['return', 'Return'], ['refund', 'Refund'], ['opening', 'Opening']], `#/statements/supplier?supplier_id=${c.id}`)}</div>
        <div class="col-lg-6">${partySectionCard('supPayments', 'Payments', 'cash-coin')}</div>
        <div class="col-lg-6">${partySectionCard('supInvoices', 'Purchase invoices', 'receipt', [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('supOrders', 'Purchase orders', 'truck', [['draft', 'Draft'], ['approved', 'Approved'], ['partial', 'Partial'], ['received', 'Received'], ['cancelled', 'Cancelled']])}</div>
        <div class="col-lg-6">${partySectionCard('supReceipts', 'Goods receipts', 'box-arrow-in-down', [['draft', 'Draft'], ['posted', 'Posted']])}</div>
        <div class="col-lg-6">${partySectionCard('supReturns', 'Returns', 'arrow-return-left', [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('supProducts', 'Products from this supplier', 'capsule')}</div>
      </div>`;

    const supLedger = mountPartySection('supLedger', ledger, [
      { title: 'Date', data: 'date', render: (v) => UI.date(v || '') },
      { title: 'Type', data: 'type', render: (v) => UI.esc(v || '') },
      { title: 'Ref', data: 'ref', render: (v, _, r) => (r.href ? UI.idLink(v, { href: r.href }) : UI.idLink(v)) },
      { title: 'Debit', data: 'debit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Credit', data: 'credit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Balance', data: 'balance', className: 'text-end', render: (v) => (v != null && v !== '' ? UI.money(v) : '—') },
    ], { dateKey: 'date', statusKey: 'type', ledger: true, empty: 'No account movements yet.', onPrint: () => printPartyNow('supplier', c, ledger) });

    const supPayments = mountPartySection('supPayments', payments, [
      { title: 'No', data: 'payment_no', render: (v) => UI.idLink(v, { href: '#/accounting/payments' }) },
      { title: 'Date', data: 'payment_date', render: (v) => UI.date(v || '') },
      { title: 'Method', data: 'method_name', render: (v, _, r) => UI.esc(v || r.status || '') },
      { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'payment_date', empty: 'No payments.' });

    const supInvoices = mountPartySection('supInvoices', invoices, [
      { title: 'No', data: 'invoice_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/invoices/' + r.id }) },
      { title: 'Date', data: 'invoice_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v, _, r) => DT.moneyStatus(v, r) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Paid', data: 'paid_amount', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Due', data: null, className: 'text-end', render: (_, __, r) => {
        const isVoid = String(r.status || '').toLowerCase() === 'void';
        return UI.money(isVoid ? 0 : Math.max(0, Number(r.total_amount || 0) - Number(r.paid_amount || 0)));
      } },
    ], { dateKey: 'invoice_date', statusKey: 'status', empty: 'No invoices yet.' });

    const supOrders = mountPartySection('supOrders', orders, [
      { title: 'No', data: 'po_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/orders/' + r.id }) },
      { title: 'Date', data: 'po_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'po_date', empty: 'No orders.' });

    const supReceipts = mountPartySection('supReceipts', receipts, [
      { title: 'No', data: 'grn_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/receipts/' + r.id }) },
      { title: 'Date', data: 'grn_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
    ], { dateKey: 'grn_date', empty: 'No receipts.' });

    const supReturns = mountPartySection('supReturns', returns, [
      { title: 'No', data: 'return_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/returns/' + r.id }) },
      { title: 'Date', data: 'return_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'return_date', empty: 'No returns.' });

    const supProducts = mountPartySection('supProducts', products, [
      { title: 'SKU', data: 'sku', render: (v) => UI.esc(v || '') },
      { title: 'Product', data: 'name', render: (v, _, r) => `<a href="#/products/${r.id}">${UI.esc(v || '')}</a>` },
      { title: 'Preferred', data: 'is_preferred', render: (v) => (Number(v) ? 'Yes' : '—') },
      { title: 'Last cost', data: 'last_cost', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: '', empty: 'No linked products.', order: [[1, 'asc']] });

    partyRegisterDetail('supplier', c.id, null, async () => {
      const fresh = (await AppAPI.get('/suppliers/' + c.id)).data;
      if (!ERP.isActiveRoute('suppliers', routeToken)) return;
      partyUpdateStatCards('supplier', fresh);
      supLedger?.replaceRows(fresh.ledger || []);
      supPayments?.replaceRows(fresh.payments || []);
      supInvoices?.replaceRows(fresh.invoices || []);
      supOrders?.replaceRows(fresh.orders || []);
      supReceipts?.replaceRows(fresh.receipts || []);
      supReturns?.replaceRows(fresh.returns || []);
      supProducts?.replaceRows(fresh.products || []);
    });

    const openBusy = (btn, fn) => UI.withBusy(btn, fn, { busyText: 'Opening...' }).catch(() => {});
    document.getElementById('billUnbilledSup')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, async () => {
        const reviewNote = billReview.length
          ? `\n\n${billReview.length} order(s) with exceptions will be skipped until you fix GRN/PO data.`
          : '';
        const ok = await UI.confirm(
          `Raise supplier bills for ${billEligible.length} eligible order(s) (${UI.money(billableAutoTotal)})?`
          + ' Billing uses received qty minus already invoiced qty — not one PI per GRN.'
          + reviewNote
        );
        if (!ok) return;
        const res = await AppAPI.post('/accounting/integrity/bill-received', {
          supplier_id: c.id,
          po_ids: billEligible.map((r) => r.id),
        });
        const skipped = res.data?.skipped || [];
        let toast = res.message || 'Bills created';
        if (skipped.length) {
          toast += ' Skipped: ' + skipped.map((s) => s.po_no || s.id).join(', ');
        }
        UI.toast(toast);
        if (typeof Router !== 'undefined' && Router.reload) Router.reload();
        else Pages.suppliers([String(c.id)]);
      });
    });
    document.getElementById('printSupStmt')?.addEventListener('click', () => printPartyNow('supplier', c, ledger));
    document.getElementById('editSup')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => crudForm('supplier', '/suppliers', partyFields(), c));
    });
    document.getElementById('paySup')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => {
        if (typeof Pages.recordPayment !== 'function') throw new Error('Payment form is not loaded. Refresh the page.');
        return Pages.recordPayment({
          party_type: 'supplier',
          supplier_id: c.id,
          supplier_name: c.name,
          amount: Number(c.open_total || c.current_balance || 0) > 0 ? Number(c.open_total || c.current_balance) : undefined,
        });
      });
    });
    return;
  }
  const apSummary = await AppAPI.get('/payables/summary').then((r) => r.data).catch(() => null);
  const apSub = apSummary?.summary
    ? `Accounts payable · ${UI.money(apSummary.summary.total_debt)} open · ${(apSummary.rows || []).length} with bills`
    : 'Accounts payable parties';
  await simpleCrud('Suppliers', '/suppliers', partyFields(), [
    ['ID', (r) => `<span class="table-code">${UI.esc(String(r.id ?? ''))}</span>`],
    ['Code', (r) => `<span class="table-code">${UI.esc(r.code || '')}</span>`],
    ['Name', (r) => UI.nameLink('#/suppliers/' + r.id, r.name, 'bi-truck')],
    ['Phone', (r) => UI.esc(r.phone || '')],
    ['Balance', (r) => {
      const bal = Number(r.current_balance || 0);
      const tone = bal > 0.0001 ? 'text-danger fw-semibold' : (bal < -0.0001 ? 'text-success fw-semibold' : 'text-muted');
      return `<span class="${tone}">${UI.money(bal)}</span>`;
    }],
    ['Status', (r) => DT.statusBadge(r.status)],
  ], 'suppliers.manage', {
    subtitle: apSub,
    headActions: '<a class="btn btn-outline-secondary btn-sm me-1" href="#/reports/suppliers/supplier_summary"><i class="bi bi-bar-chart-line me-1"></i>Reports</a>',
    extraHtml: partyPayablePanel(apSummary),
    deletePerm: 'suppliers.delete',
    deleteLabel: (r) => r.name || r.code || 'supplier',
  });
};
