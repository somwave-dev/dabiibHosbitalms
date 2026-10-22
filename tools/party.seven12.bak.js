/**
 * Patient & supplier detail pages: card sections + date/status filters + DataTables.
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

function partySectionCard(id, title, icon, statuses = [], reportHref = '') {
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
  const printBtn = (id === 'custLedger' || id === 'supLedger')
    ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-pf="print-stmt"><i class="bi bi-printer me-1"></i>Print filtered</button>`
    : '';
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
      <div><label class="form-label">From</label>
        <input type="date" class="form-control form-control-sm" data-pf="from"></div>
      <div><label class="form-label">To</label>
        <input type="date" class="form-control form-control-sm" data-pf="to"></div>
      ${statusHtml}
      <button type="button" class="btn btn-sm btn-primary" data-pf="apply"><i class="bi bi-funnel me-1"></i>Apply</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" data-pf="reset">Reset</button>
    </div>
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

  const apply = () => {
    const from = root.querySelector('[data-pf="from"]')?.value || '';
    const to = root.querySelector('[data-pf="to"]')?.value || '';
    const st = (root.querySelector('[data-pf="status"]')?.value || '').toLowerCase();
    const filtered = all.filter((r) => {
      const d = rowDate(r);
      if (from && d && d < from) return false;
      if (to && d && d > to) return false;
      if (!statusMatch(st, r)) return false;
      return true;
    });
    dt.clear();
    dt.rows.add(filtered);
    dt.draw();
    if (countEl) countEl.textContent = String(filtered.length);
  };

  root.querySelector('[data-pf="apply"]')?.addEventListener('click', apply);
  root.querySelector('[data-pf="reset"]')?.addEventListener('click', () => {
    root.querySelectorAll('[data-pf="from"], [data-pf="to"]').forEach((el) => { el.value = ''; });
    const sel = root.querySelector('[data-pf="status"]');
    if (sel) sel.value = '';
    apply();
  });
  root.querySelector('[data-pf="status"]')?.addEventListener('change', apply);
  if (typeof opts.onPrint === 'function') {
    root.querySelector('[data-pf="print-stmt"]')?.addEventListener('click', () => opts.onPrint());
  }
  apply();
  return dt;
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

function printPartyNow(kind, party, ledger) {
  const sectionId = kind === 'supplier' ? 'supLedger' : 'custLedger';
  const { rows, from, to, status } = partyLedgerForPrint(sectionId, ledger);
  const all = Array.isArray(ledger) ? ledger : [];
  let opening = Number(party.opening_balance || 0);
  if (from) {
    opening = all.reduce((bal, r) => {
      const d = String(r.date || '').slice(0, 10);
      if (d && d < from) return bal + (Number(r.debit) || 0) - (Number(r.credit) || 0);
      return bal;
    }, Number(party.opening_balance || 0));
  }
  const debit = rows.reduce((s, r) => s + (Number(r.debit) || 0), 0);
  const credit = rows.reduce((s, r) => s + (Number(r.credit) || 0), 0);
  UI.printPartyStatement({
    kind,
    party,
    ledger: rows,
    from,
    to,
    status,
    opening,
    billed: debit,
    paid: credit,
    returned: party.returned_total,
    balance: opening + debit - credit,
  });
}

Pages.customers = async function (parts) {
  if (parts[0]) {
    const c = (await AppAPI.get('/customers/' + parts[0])).data;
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
        back: '#/patients',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/reports/customers/customer_statement?customer_id=${c.id}&from=${partyIsoMonthStart()}&to=${partyIsoToday()}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          `<button type="button" class="btn btn-sm btn-outline-secondary" id="printCustStmt"><i class="bi bi-printer"></i> Print</button>`,
          canPay ? `<button type="button" class="btn btn-sm btn-success" id="payCust"><i class="bi bi-cash-coin"></i> Receive payment</button>` : '',
          canUpdate && !UI.isWalkInParty(c) ? '<button type="button" class="btn btn-sm btn-primary" id="editCust"><i class="bi bi-pencil"></i> Update patient account</button>' : '',
        ].filter(Boolean).join(''),
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">${partyProfileHtml(c)}</div>
        <div class="col-lg-8">
          <div class="row g-3">
            <div class="col-6 col-md-3">${UI.stat('AR balance', Number(c.current_balance || 0), 'bi-wallet', 'warning')}</div>
            <div class="col-6 col-md-3">${UI.stat('Open invoices', Number(c.open_total || 0), 'bi-exclamation-circle', 'warning')}</div>
            <div class="col-6 col-md-3">${UI.stat('Billed', Number(c.billed_total || 0), 'bi-receipt', 'primary')}</div>
            <div class="col-6 col-md-3">${UI.stat('Paid', Number(c.paid_total || 0), 'bi-check2-circle', 'success')}</div>
            <div class="col-6 col-md-3">${UI.stat('Returns', Number(c.returned_total || 0), 'bi-arrow-return-left', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Opening', Number(c.opening_balance || 0), 'bi-door-open', 'secondary')}</div>
            <div class="col-6 col-md-3">${UI.stat('Credit limit', Number(c.credit_limit || 0), 'bi-shield', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Documents', String(invoices.length + orders.length + payments.length), 'bi-files', 'primary')}</div>
          </div>
        </div>
      </div>
      <div class="row g-3">
        <div class="col-12">${partySectionCard('custLedger', 'Patient statement', 'journal-text', [['bill', 'Bill'], ['payment', 'Payment'], ['return', 'Return'], ['opening', 'Opening']], `#/reports/customers/customer_statement?customer_id=${c.id}&from=${partyIsoMonthStart()}&to=${partyIsoToday()}`)}</div>
        <div class="col-lg-6">${partySectionCard('custPayments', 'Payments', 'cash-coin')}</div>
        <div class="col-lg-6">${partySectionCard('custInvoices', 'Sales invoices', 'receipt', [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('custOrders', 'Sales orders', 'bag-check', [['draft', 'Draft'], ['confirmed', 'Confirmed'], ['fulfilled', 'Fulfilled'], ['cancelled', 'Cancelled']])}</div>
        <div class="col-lg-6">${partySectionCard('custReturns', 'Returns', 'arrow-return-left', [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']])}</div>
      </div>`;

    mountPartySection('custLedger', ledger, [
      { title: 'Date', data: 'date', render: (v) => UI.date(v || '') },
      { title: 'Type', data: 'type', render: (v) => UI.esc(v || '') },
      { title: 'Ref', data: 'ref', render: (v, _, r) => (r.href ? UI.idLink(v, { href: r.href }) : UI.idLink(v)) },
      { title: 'Debit', data: 'debit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Credit', data: 'credit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
    ], { dateKey: 'date', statusKey: 'type', empty: 'No account movements yet.', onPrint: () => printPartyNow('customer', c, ledger) });

    mountPartySection('custPayments', payments, [
      { title: 'No', data: 'payment_no', render: (v) => UI.idLink(v, { href: '#/accounting/payments' }) },
      { title: 'Date', data: 'payment_date', render: (v) => UI.date(v || '') },
      { title: 'Method', data: 'method_name', render: (v, _, r) => UI.esc(v || r.status || '') },
      { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'payment_date', empty: 'No payments.' });

    mountPartySection('custInvoices', invoices, [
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

    mountPartySection('custOrders', orders, [
      { title: 'No', data: 'so_no', render: (v, _, r) => UI.idLink(v, { href: '#/sales/orders/' + r.id }) },
      { title: 'Date', data: 'so_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'so_date', empty: 'No orders.' });

    mountPartySection('custReturns', returns, [
      { title: 'No', data: 'return_no', render: (v, _, r) => UI.idLink(v, { href: '#/sales/returns/' + r.id }) },
      { title: 'Date', data: 'return_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'return_date', empty: 'No returns.' });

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
  await simpleCrud('Patient accounts', '/customers', partyFields(), [
    ['Code', (r) => `<span class="table-code">${UI.esc(r.code || '')}</span>`],
    ['Name', (r) => UI.patientPartyLink(r.id, r.name, r.code)],
    ['Phone', (r) => UI.esc(r.phone || '')],
    ['Balance', (r) => UI.money(r.current_balance)],
    ['Status', (r) => UI.badge(r.status)],
  ], 'customers.manage', { subtitle: 'Walk-in patient and registered patient billing accounts' });
};

Pages.suppliers = async function (parts) {
  if (parts[0]) {
    const c = (await AppAPI.get('/suppliers/' + parts[0])).data;
    const canUpdate = ERP.can('suppliers.update') || ERP.can('suppliers.manage');
    const invoices = c.invoices || [];
    const payments = c.payments || [];
    const orders = c.orders || [];
    const receipts = c.receipts || [];
    const returns = c.returns || [];
    const products = c.products || [];
    const ledger = c.ledger || [];
    const canPay = ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert');
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: UI.esc(c.name),
        subtitle: [c.code, c.city, c.status].filter(Boolean).join(' · '),
        back: '#/suppliers',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/reports/suppliers/supplier_statement?supplier_id=${c.id}&from=${partyIsoMonthStart()}&to=${partyIsoToday()}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          `<button type="button" class="btn btn-sm btn-outline-secondary" id="printSupStmt"><i class="bi bi-printer"></i> Print</button>`,
          canPay ? `<button type="button" class="btn btn-sm btn-success" id="paySup"><i class="bi bi-cash-coin"></i> Pay supplier</button>` : '',
          canUpdate ? '<button type="button" class="btn btn-sm btn-primary" id="editSup"><i class="bi bi-pencil"></i> Update supplier</button>' : '',
        ].filter(Boolean).join(''),
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">${partyProfileHtml(c)}</div>
        <div class="col-lg-8">
          <div class="row g-3">
            <div class="col-6 col-md-3">${UI.stat('AP balance', Number(c.current_balance || 0), 'bi-wallet', 'danger')}</div>
            <div class="col-6 col-md-3">${UI.stat('Open bills', Number(c.open_total || 0), 'bi-exclamation-circle', 'warning')}</div>
            <div class="col-6 col-md-3">${UI.stat('Billed', Number(c.billed_total || 0), 'bi-receipt', 'primary')}</div>
            <div class="col-6 col-md-3">${UI.stat('Paid', Number(c.paid_total || 0), 'bi-check2-circle', 'success')}</div>
            <div class="col-6 col-md-3">${UI.stat('Returns', Number(c.returned_total || 0), 'bi-arrow-return-left', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Opening', Number(c.opening_balance || 0), 'bi-door-open', 'secondary')}</div>
            <div class="col-6 col-md-3">${UI.stat('Credit limit', Number(c.credit_limit || 0), 'bi-shield', 'info')}</div>
            <div class="col-6 col-md-3">${UI.stat('Documents', String(invoices.length + orders.length + receipts.length), 'bi-files', 'primary')}</div>
          </div>
        </div>
      </div>
      <div class="row g-3">
        <div class="col-12">${partySectionCard('supLedger', 'Supplier statement', 'journal-text', [['bill', 'Bill'], ['payment', 'Payment'], ['return', 'Return'], ['opening', 'Opening']], `#/reports/suppliers/supplier_statement?supplier_id=${c.id}&from=${partyIsoMonthStart()}&to=${partyIsoToday()}`)}</div>
        <div class="col-lg-6">${partySectionCard('supPayments', 'Payments', 'cash-coin')}</div>
        <div class="col-lg-6">${partySectionCard('supInvoices', 'Purchase invoices', 'receipt', [['draft', 'Draft'], ['unpaid', 'Unpaid'], ['partial', 'Partial'], ['paid', 'Paid'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('supOrders', 'Purchase orders', 'truck', [['draft', 'Draft'], ['approved', 'Approved'], ['partial', 'Partial'], ['received', 'Received'], ['cancelled', 'Cancelled']])}</div>
        <div class="col-lg-6">${partySectionCard('supReceipts', 'Goods receipts', 'box-arrow-in-down', [['draft', 'Draft'], ['posted', 'Posted']])}</div>
        <div class="col-lg-6">${partySectionCard('supReturns', 'Returns', 'arrow-return-left', [['draft', 'Draft'], ['posted', 'Posted'], ['void', 'Void']])}</div>
        <div class="col-lg-6">${partySectionCard('supProducts', 'Products from this supplier', 'capsule')}</div>
      </div>`;

    mountPartySection('supLedger', ledger, [
      { title: 'Date', data: 'date', render: (v) => UI.date(v || '') },
      { title: 'Type', data: 'type', render: (v) => UI.esc(v || '') },
      { title: 'Ref', data: 'ref', render: (v, _, r) => (r.href ? UI.idLink(v, { href: r.href }) : UI.idLink(v)) },
      { title: 'Debit', data: 'debit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
      { title: 'Credit', data: 'credit', className: 'text-end', render: (v) => (Number(v) ? UI.money(v) : '—') },
    ], { dateKey: 'date', statusKey: 'type', empty: 'No account movements yet.', onPrint: () => printPartyNow('supplier', c, ledger) });

    mountPartySection('supPayments', payments, [
      { title: 'No', data: 'payment_no', render: (v) => UI.idLink(v, { href: '#/accounting/payments' }) },
      { title: 'Date', data: 'payment_date', render: (v) => UI.date(v || '') },
      { title: 'Method', data: 'method_name', render: (v, _, r) => UI.esc(v || r.status || '') },
      { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'payment_date', empty: 'No payments.' });

    mountPartySection('supInvoices', invoices, [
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

    mountPartySection('supOrders', orders, [
      { title: 'No', data: 'po_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/orders/' + r.id }) },
      { title: 'Date', data: 'po_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'po_date', empty: 'No orders.' });

    mountPartySection('supReceipts', receipts, [
      { title: 'No', data: 'grn_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/receipts/' + r.id }) },
      { title: 'Date', data: 'grn_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
    ], { dateKey: 'grn_date', empty: 'No receipts.' });

    mountPartySection('supReturns', returns, [
      { title: 'No', data: 'return_no', render: (v, _, r) => UI.idLink(v, { href: '#/purchases/returns/' + r.id }) },
      { title: 'Date', data: 'return_date', render: (v) => UI.date(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: 'return_date', empty: 'No returns.' });

    mountPartySection('supProducts', products, [
      { title: 'SKU', data: 'sku', render: (v) => UI.esc(v || '') },
      { title: 'Product', data: 'name', render: (v, _, r) => `<a href="#/products/${r.id}">${UI.esc(v || '')}</a>` },
      { title: 'Preferred', data: 'is_preferred', render: (v) => (Number(v) ? 'Yes' : '—') },
      { title: 'Last cost', data: 'last_cost', className: 'text-end', render: (v) => UI.money(v) },
    ], { dateKey: '', empty: 'No linked products.', order: [[1, 'asc']] });

    const openBusy = (btn, fn) => UI.withBusy(btn, fn, { busyText: 'Opening...' }).catch(() => {});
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
  await simpleCrud('Suppliers', '/suppliers', partyFields(), [
    ['Code', (r) => `<span class="table-code">${UI.esc(r.code || '')}</span>`],
    ['Name', (r) => UI.nameLink('#/suppliers/' + r.id, r.name, 'bi-truck')],
    ['Phone', (r) => UI.esc(r.phone || '')],
    ['Balance', (r) => UI.money(r.current_balance)],
    ['Status', (r) => UI.badge(r.status)],
  ], 'suppliers.manage', { subtitle: 'Accounts payable parties' });
};
