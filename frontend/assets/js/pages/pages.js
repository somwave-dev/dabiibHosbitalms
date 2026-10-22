/** Stale cached datatables.js may lack variant helpers; product/medicine detail needs these. */
(function ensureDtVariantBadges() {
  if (typeof window.DT === 'undefined' && typeof DT !== 'undefined') window.DT = DT;
  const dt = window.DT;
  if (!dt || typeof dt.sizeBadge === 'function') return;
  dt.sizeBadge = (name) => {
    const label = String(name ?? '').trim();
    if (!label) return '<span class="text-muted">—</span>';
    return `<span class="variant-chip variant-chip-none py-0">${UI.esc(label)}</span>`;
  };
  dt.colorBadge = (name, hex) => {
    const label = String(name ?? '').trim();
    if (!label) return '<span class="text-muted">—</span>';
    const code = String(hex ?? '').trim();
    const safeHex = /^#[0-9A-Fa-f]{3,8}$/.test(code) ? code : '';
    const swatch = safeHex
      ? `<span class="dt-color-swatch" style="background:${safeHex}" aria-hidden="true"></span>`
      : '<span class="dt-color-swatch dt-color-swatch-empty" aria-hidden="true"></span>';
    return `<span class="dt-color-badge">${swatch}${UI.esc(label)}</span>`;
  };
})();

function isoToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function isoMonthStart() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-01';
}
/**
 * Role options grouped the way the product is used. A clinical (HMS) role is
 * any role carrying a patient-side privilege; everything else is an ERP role.
 * Both groups stay selectable — clinic staff often also hold a stock or cash
 * role, and the Users form must be able to grant it either way.
 */
function roleOptGroups(roles, selected = []) {
  const CLINICAL = ['patients.', 'appointments.', 'visits.', 'doctors.', 'laborders.', 'prescriptions.', 'dispensing.'];
  const picked = (selected || []).map(String);
  // Administrators hold every permission, including the clinical ones, but they
  // are still ERP roles: the group is about what the job is, not what it can do.
  const isAdmin = (r) => /^(admin|super_admin|developer)$/i.test(String(r.code || ''));
  const isClinical = (r) => !isAdmin(r) && ((r.permissions || []).some((p) => CLINICAL.some((pre) => String(p).startsWith(pre)))
    || /doctor|nurse|clinic|reception|laborator|pharmac/i.test(`${r.code || ''} ${r.name || ''}`));
  const group = (label, list) => (list.length
    ? `<optgroup label="${UI.esc(label)}">${list.map((r) =>
      `<option value="${UI.esc(String(r.id))}"${picked.includes(String(r.id)) ? ' selected' : ''}>${UI.esc(r.name)}</option>`).join('')}</optgroup>`
    : '');
  const hms = (roles || []).filter(isClinical);
  const erp = (roles || []).filter((r) => !isClinical(r));
  return group('HMS roles', hms) + group('ERP roles', erp);
}

/**
 * The username the staff form proposes for a new login: first.last, lower case,
 * the same rule the Users form uses.
 */
function loginSuggestion(firstName, lastName) {
  return `${firstName || ''} ${lastName || ''}`.trim()
    .toLowerCase().replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '');
}

function partyEnhanceTables(selectors) {
  (selectors || []).forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el || !window.jQuery) return;
    const rows = el.tBodies?.[0]?.rows?.length || 0;
    if (!rows) {
      const tb = el.tBodies?.[0] || el.createTBody();
      const cols = el.tHead?.rows?.[0]?.cells?.length || 1;
      tb.innerHTML = `<tr><td colspan="${cols}" class="text-muted text-center py-3">No records.</td></tr>`;
      return;
    }
    try {
      DT.client(sel, {
        buttons: true,
        pageLength: 10,
        order: [[0, 'desc']],
        searching: true,
      });
    } catch { /* ignore */ }
  });
}

const Pages = {
  /**
   * Page-scoped realtime subscription. Pages call this instead of Realtime.*
   * directly so the router can drop every subscription when the page is left —
   * a navigation can never leave a stale subscriber fetching data (or holding a
   * closed-over DOM node) alive.
   *
   *   const off = Pages.live({ events: 'appointment.*', scope: { patient_id: id } }, (events, meta) => {
   *     if (!events || meta.gap) return loadAppointments();
   *     loadAppointments();
   *   });
   *
   * The returned function also works if called manually (double-unsubscribe is
   * harmless). See frontend/assets/js/core/realtime.js for the full spec.
   */
  live(spec, fn) {
    if (!window.Realtime) return () => {};
    this._rtOffs = this._rtOffs || [];
    const off = Realtime.subscribe(spec, fn);
    const wrapped = () => {
      off();
      this._rtOffs = (this._rtOffs || []).filter((f) => f !== wrapped);
    };
    this._rtOffs.push(wrapped);
    return wrapped;
  },

  /** Drop everything `live()` registered (called by the router on navigation). */
  liveOff() {
    (this._rtOffs || []).forEach((off) => {
      try {
        off();
      } catch (err) {
        console.warn('[realtime] page unsubscribe failed', err);
      }
    });
    this._rtOffs = [];
  },

  /**
   * Re-render a whole detail page in response to live changes. It unsubscribes
   * first (so re-rendering cannot multiply subscriptions), debounces a burst of
   * events into one render, and refuses to touch the DOM if the user has
   * navigated away in the meantime.
   *
   *   Pages.liveReload(() => Pages.visitView(id));
   */
  liveReload(loader) {
    const route = ERP?._current?.hash || location.hash;
    clearTimeout(this._reloadTimer);
    this._reloadTimer = setTimeout(() => {
      if ((ERP?._current?.hash || location.hash) !== route) return;   // route moved on
      this.liveOff();
      Promise.resolve(loader()).catch((err) => console.warn('[realtime] live reload failed', err));
    }, 500);
  },

  async dashboard() {
    const routeToken = ERP.pageToken();
    const res = await AppAPI.get('/dashboard');
    // Dashboard data arrived: only render if the dashboard is still on screen.
    if (!ERP.isActiveRoute('dashboard', routeToken)) return;
    const k = res.data.kpis || {};
    const c = res.data.charts || {};
    const period = res.data.filters || {};
    const ctx = ERP.session?.context || {};
    const company = ERP.session?.company?.name || ERP.brandShort();
    const branch = (ERP.session?.branches || []).find((b) => String(b.id) === String(ctx.branch_id));
    const store = (ERP.session?.locations || []).find((l) => String(l.id) === String(ctx.location_id));
    const allTime = !!period.all_time || (period.from == null && period.to == null);
    const from = period.from || '';
    const to = period.to || '';
    const periodLabel = allTime
      ? 'All time'
      : (from && to ? (from + ' – ' + to) : (from || to || 'All time'));
    // ---- KPI model -------------------------------------------------------
    // Every metric is rendered at most once (`shownKpis`): the same number can
    // be relevant to two sections, so the second copy is dropped instead of
    // repeating the card. Cards are also grouped by domain so money figures
    // and hospital/clinic figures never share a row.
    const canShow = (d) => !!d && (d.codes || [d.code]).some((code) => ERP.canCard(code))
      && !(ERP.isSingleSite?.() && d.singleSiteHide);
    const shownKpis = new Set();
    const hstatDefs = [];
    const kpiCell = (kk) => (d) => {
      if (!canShow(d) || shownKpis.has(d.key)) return '';
      shownKpis.add(d.key);
      hstatDefs.push(d);
      return `<div class="dash-kpi" data-hstat="${UI.esc(d.key)}">${UI.stat(d.label, d.value(kk), UI.iconClass(d.icon), d.tone || 'primary', d.href)}</div>`;
    };
    // KPI groups keep their domain split in the DOM (`data-kpi-group`) but render
    // without headings: the section captions ("Money & finance", …) were removed
    // on request, so the cards follow the hero directly.
    const kpiGroup = (kk, group, defs) => {
      const cells = defs.map(kpiCell(kk)).filter(Boolean);
      if (!cells.length) return '';
      return `<section class="dash-section" data-kpi-group="${group}">
        <div class="dash-kpi-grid dash-kpis">${cells.join('')}</div>
      </section>`;
    };
    // Realtime refresh repaints the same cards in place (no re-layout).
    const paintKpis = (kk) => {
      hstatDefs.forEach((d) => {
        const host = document.querySelector('[data-hstat="' + d.key + '"]');
        if (host) host.innerHTML = UI.stat(d.label, d.value(kk), UI.iconClass(d.icon), d.tone, d.href);
      });
    };

    // 1. Money & finance — period money only (no clinic counters).
    const moneyDefs = [
      { key: 'total_sales', code: 'dashboard.card.sales', label: allTime ? 'Total revenue' : 'Sales (period)', value: (kk) => UI.money(kk.total_sales), icon: 'bi-cash-stack', tone: 'success', href: '#/sales/invoices' },
      { key: 'paid_sales', code: 'dashboard.card.paid_sales', label: 'Paid sales', value: (kk) => UI.money(kk.paid_sales), icon: 'bi-check2-circle', tone: 'success', href: '#/sales/invoices' },
      { key: 'gross_profit', code: 'dashboard.card.profit', label: 'Gross profit', value: (kk) => UI.money(kk.gross_profit), icon: 'bi-graph-up-arrow', tone: 'info', href: '#/reports' },
      { key: 'cogs', code: 'dashboard.card.cogs', label: 'Cost of goods sold', value: (kk) => UI.money(kk.cogs), icon: 'bi-box-seam', tone: 'warning', href: '#/reports' },
      { key: 'total_purchases', code: 'dashboard.card.purchases', label: 'Purchases', value: (kk) => UI.money(kk.total_purchases), icon: 'bi-bag', tone: 'primary', href: '#/purchases/invoices' },
      { key: 'expenses_month', code: 'dashboard.card.expenses_month', label: 'Expenses (' + (k.expenses_month_label || 'month') + ')', value: (kk) => UI.money(kk.expenses_month), icon: 'bi-receipt-cutoff', tone: 'danger', href: '#/purchases/invoices' },
      { key: 'receivables', code: 'dashboard.card.receivables', label: 'Outstanding AR', value: (kk) => UI.money(kk.receivables), icon: 'bi-arrow-down-left', tone: 'danger', href: '#/sales/invoices' },
      { key: 'customer_balances', code: 'dashboard.card.patient_balances', label: 'Patient balances', value: (kk) => UI.money(kk.customer_balances), icon: 'bi-person-lines-fill', tone: 'danger', href: '#/customers' },
      { key: 'payables', code: 'dashboard.card.payables', label: 'Outstanding AP', value: (kk) => UI.money(kk.payables), icon: 'bi-arrow-up-right', tone: 'danger', href: '#/purchases/invoices' },
      { key: 'supplier_balances', code: 'dashboard.card.supplier_balances', label: 'Supplier balances', value: (kk) => UI.money(kk.supplier_balances), icon: 'bi-truck', tone: 'warning', href: '#/suppliers' },
      { key: 'cash_balance', code: 'dashboard.card.cash', label: 'Money accounts', value: (kk) => UI.money(kk.cash_balance), icon: 'bi-wallet2', tone: 'success', href: '#/money' },
      { key: 'sales_returns', code: 'dashboard.card.returns', label: 'Sales returns', value: (kk) => UI.money(kk.sales_returns), icon: 'bi-arrow-return-left', tone: 'danger', href: '#/sales/returns' },
    ];
    // 2. Today & follow-up — cash collected + open/overdue documents.
    const todayDefs = [
      { key: 'revenue_today', code: 'dashboard.card.revenue_today', label: "Today's revenue", value: (kk) => UI.money(kk.revenue_today), icon: 'bi-cash-stack', tone: 'success', href: '#/sales/invoices' },
      { key: 'payments_today', code: 'dashboard.card.payments_today', label: "Today's collections", value: (kk) => UI.money(kk.payments_today), icon: 'bi-credit-card', tone: 'info', href: '#/accounting/payments' },
      { key: 'invoices_count', code: 'dashboard.card.invoices_count', label: 'Invoices (period)', value: (kk) => String(kk.invoices_count || 0), icon: 'bi-receipt', tone: 'primary', href: '#/sales/invoices' },
      { key: 'unpaid_invoices', code: 'dashboard.card.unpaid_invoices', label: 'Unpaid invoices', value: (kk) => String(kk.unpaid_invoices || 0), icon: 'bi-exclamation-circle', tone: 'warning', href: '#/sales/invoices' },
      { key: 'overdue_receivables', code: 'dashboard.card.overdue_ar', label: 'Overdue AR', value: (kk) => UI.money(kk.overdue_receivables), icon: 'bi-clock-history', tone: 'danger', href: '#/sales/invoices' },
      { key: 'overdue_payables', code: 'dashboard.card.overdue_ap', label: 'Overdue AP', value: (kk) => UI.money(kk.overdue_payables), icon: 'bi-hourglass-split', tone: 'warning', href: '#/purchases/invoices' },
      { key: 'pending_approvals', code: 'dashboard.card.pending_approvals', label: 'Pending approvals', value: (kk) => `${String(kk.pending_approvals || 0)}<span class="dash-stat-extra">${UI.money(kk.pending_approvals_value)} open</span>`, icon: 'bi-shield-check', tone: 'warning', href: '#/purchases/orders' },
    ];
    // 3. People & appointments — patients, appointments and the staff behind them.
    const peopleDefs = [
      { key: 'patients_total', code: 'dashboard.card.clinic_patients', label: 'Active patients', value: (kk) => `${String(kk.patients_total || 0)}<span class="dash-stat-extra">+${kk.today_patients || 0} new today</span>`, icon: 'bi-person-vcard', tone: 'primary', href: '#/patients' },
      { key: 'visits_today', codes: ['dashboard.card.visits_today', 'dashboard.card.clinic_visits'], label: "Today's visits", value: (kk) => String(kk.visits_today || 0), icon: 'bi-heart-pulse', tone: 'success', href: '#/visits' },
      { key: 'today_appointments', code: 'dashboard.card.clinic_appointments', label: 'Appointments today', value: (kk) => String(kk.today_appointments || 0), icon: 'bi-calendar-check', tone: 'info', href: '#/appointments' },
      { key: 'appointments_pending', code: 'dashboard.card.clinic_waiting', label: 'Pending appointments', value: (kk) => String(kk.appointments_pending ?? kk.waiting_patients ?? 0), icon: 'bi-hourglass-split', tone: 'warning', href: '#/appointments' },
      { key: 'appointments_completed', code: 'dashboard.card.appointments_completed', label: 'Completed appointments', value: (kk) => String(kk.appointments_completed || 0), icon: 'bi-check2-circle', tone: 'success', href: '#/appointments' },
      { key: 'appointments_total', code: 'dashboard.card.appointments_total', label: 'Appointments (period)', value: (kk) => String(kk.appointments_total || 0), icon: 'bi-calendar3', tone: 'primary', href: '#/appointments' },
      { key: 'doctors_total', code: 'dashboard.card.doctors_total', label: 'Doctors', value: (kk) => String(kk.doctors_total || 0), icon: 'bi-person-badge', tone: 'primary', href: '#/doctors' },
      { key: 'doctors_active_today', code: 'dashboard.card.doctors_active', label: 'Doctors on duty', value: (kk) => String(kk.doctors_active_today || 0), icon: 'bi-person-check', tone: 'info', href: '#/doctors' },
      { key: 'staff_total', code: 'dashboard.card.staff_total', label: 'Staff accounts', value: (kk) => String(kk.staff_total || 0), icon: 'bi-people', tone: 'primary', href: '#/users' },
    ];
    // 4. Stock, lab & supply — inventory, laboratory work and the pharmacy queue.
    const supplyDefs = [
      { key: 'stock_value', code: 'dashboard.card.stock', label: 'Stock value (avg cost)', value: (kk) => UI.money(kk.stock_value), icon: 'bi-boxes', tone: 'warning', href: '#/inventory/stock' },
      { key: 'inventory_qty', code: 'dashboard.card.inventory_qty', label: 'Inventory quantity', value: (kk) => UI.qty(kk.inventory_qty), icon: 'bi-capsule', tone: 'info', href: '#/inventory/stock' },
      { key: 'medicines_on_hand', code: 'dashboard.card.stock_items', label: 'Stock items', value: (kk) => String(kk.medicines_on_hand || kk.stock_items || 0), icon: 'bi-box-seam', tone: 'info', href: '#/inventory/stock' },
      { key: 'low_out', code: 'dashboard.card.low_stock', label: 'Low stock items', value: (kk) => `${String(kk.low_stock || 0)}<span class="dash-stat-extra">${String(kk.out_of_stock || 0)} out of stock</span>`, icon: 'bi-exclamation-triangle', tone: 'warning', href: '#/inventory/low' },
      { key: 'near_expiry', code: 'dashboard.card.near_expiry', label: 'Near expiry', value: (kk) => String(kk.near_expiry || 0), icon: 'bi-calendar-x', tone: 'warning', href: '#/inventory' },
      { key: 'expired_drugs', code: 'dashboard.card.expired_drugs', label: 'Expired stock', value: (kk) => String(kk.expired_drugs ?? kk.expired_stock ?? 0), icon: 'bi-x-octagon', tone: 'danger', href: '#/inventory' },
      { key: 'pending_purchases', code: 'dashboard.card.open_po', label: 'Open purchase orders', value: (kk) => String(kk.pending_purchases || 0), icon: 'bi-clipboard-check', tone: 'primary', href: '#/purchases/orders' },
      { key: 'pending_sales', code: 'dashboard.card.open_so', label: 'Open sales orders', value: (kk) => String(kk.pending_sales || 0), icon: 'bi-receipt', tone: 'info', href: '#/sales/orders' },
      { key: 'pending_transfers', code: 'dashboard.card.pending_transfers', label: 'Pending transfers', value: (kk) => String(kk.pending_transfers || 0), icon: 'bi-arrow-left-right', tone: 'warning', href: '#/inventory/transfers', singleSiteHide: true },
      { key: 'lab_today', code: 'dashboard.card.lab_today', label: 'Lab tests (today)', value: (kk) => String(kk.lab_today || 0), icon: 'bi-thermometer', tone: 'info', href: '#/laboratory/orders' },
      { key: 'pending_lab_orders', code: 'dashboard.card.clinic_lab', label: 'Lab pending', value: (kk) => String(kk.pending_lab_orders || 0), icon: 'bi-hourglass', tone: 'warning', href: '#/laboratory/orders' },
      { key: 'pending_prescriptions', code: 'dashboard.card.clinic_rx', label: 'Rx to dispense', value: (kk) => String(kk.pending_prescriptions || 0), icon: 'bi-prescription', tone: 'info', href: '#/pharmacy' },
      { key: 'products_count', code: 'dashboard.card.products_on_hand', label: 'Products', value: (kk) => String(kk.products_count || 0), icon: 'bi-upc-scan', tone: 'primary', href: '#/products' },
      { key: 'suppliers_count', code: 'dashboard.card.suppliers_count', label: 'Suppliers', value: (kk) => String(kk.active_suppliers ?? kk.suppliers_count ?? 0), icon: 'bi-truck', tone: 'primary', href: '#/suppliers' },
    ];

    // Chart / table panels share one card shell so every row lines up.
    const chartCard = (id, icon, title, href) => `<div class="card-soft dash-panel">
        <div class="dash-panel-head"><h6 class="mb-0"><i class="bi ${icon} me-2"></i>${title}</h6>${href ? `<a class="small" href="${href}">View</a>` : ''}</div>
        <div class="chart-box"><canvas id="${id}"></canvas></div>
        <div class="dash-chart-empty" data-empty="${id}" hidden>No data for this period.</div>
      </div>`;
    const tableCard = (title, href, headHtml, rowsHtml, icon, emptyText) => `<div class="card-soft dash-panel">
        ${dashHead(title, href)}
        ${rowsHtml
    ? `<div class="table-responsive"><table class="table table-sm dash-table mb-0"><thead><tr>${headHtml}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`
    : dashEmpty(icon, emptyText)}
      </div>`;
    // `title` may be '' — a group without a heading is rendered head-less (used by
    // the alerts block, whose title/note captions were removed on request).
    const grid = (title, icon, cells) => {
      const list = (cells || []).filter(Boolean);
      if (!list.length) return '';
      return `<section class="dash-section">
        ${title ? `<div class="dash-section-head">
          <h6><i class="bi ${icon}"></i>${title}</h6>
        </div>` : ''}
        <div class="dash-grid">${list.map((c) => `<div class="dash-cell ${c.span}">${c.html}</div>`).join('')}</div>
      </section>`;
    };

    const quickActions = [
      ERP.canDashAction('dashboard.action.patient') && { href: '#/patients', icon: 'bi-person-plus', label: 'Patient', tone: 'primary' },
      ERP.canDashAction('dashboard.action.appointment') && { href: '#/appointments', icon: 'bi-calendar-plus', label: 'Appointment', tone: 'info' },
      ERP.canDashAction('dashboard.action.pharmacy') && { href: '#/pharmacy', icon: 'bi-capsule', label: 'Pharmacy', tone: 'success' },
      ERP.canDashAction('dashboard.action.invoice') && { href: '#/sales/invoices', icon: 'bi-receipt', label: 'Invoice', tone: 'warning' },
      ERP.canDashAction('dashboard.action.pos') && { href: '#/pos', icon: 'bi-cart-check', label: 'POS', tone: 'danger' },
    ].filter(Boolean);
    const dashEmpty = (icon, text) => `<div class="dash-empty"><i class="bi ${icon}"></i>${text}</div>`;
    const dashHead = (title, href) => `<div class="dash-panel-head"><h6 class="mb-0">${title}</h6>${href ? `<a class="small" href="${href}">View all</a>` : ''}</div>`;
    // Duplicate filter: several feeds can repeat the same row (audit re-saves,
    // payments re-listed per invoice, products in many stores). Keep the first
    // (newest) occurrence per key so every value is printed once.
    const uniqBy = (rows, keyFn) => {
      const seen = new Set();
      return (rows || []).filter((row) => {
        const key = keyFn(row);
        if (key == null || key === '') return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    const invRows = uniqBy(c.recent_invoices, (r) => r.invoice_no || r.id).map((r) => `<tr>
      <td>${UI.entityLink('sales_invoice', r.id, r.invoice_no)}</td>
      <td>${UI.patientPartyLink(r.customer_id, r.customer_name, r.customer_code)}</td>
      <td class="text-nowrap">${UI.date(r.invoice_date || '')}</td>
      <td>${DT.statusBadge(r.status)}</td>
      <td class="text-end">${UI.money(r.total_amount)}</td>
    </tr>`).join('');
    const payRows = uniqBy(c.recent_payments, (r) => r.payment_no || r.id).map((r) => {
      const partyHref = r.party_type === 'supplier' && r.supplier_id
        ? '#/suppliers/' + r.supplier_id
        : (r.customer_id ? '#/customers/' + r.customer_id : '');
      return `<tr>
        <td>${UI.entityLink('payment', r.id, r.payment_no)}</td>
        <td>${r.party_type === 'supplier' && partyHref ? UI.nameLink(partyHref, r.party_name || '—', 'bi-truck') : (r.customer_id || r.party_type === 'customer' ? UI.patientPartyLink(r.customer_id, r.party_name, null) : UI.esc(UI.patientDisplayName({ name: r.party_name, customer_name: r.party_name })))}</td>
        <td>${r.purpose_label ? `<span class="badge text-bg-light border">${UI.esc(r.purpose_label)}</span>` : DT.typeBadge(r.direction === 'out' ? 'out' : 'in')}</td>
        <td class="text-end">${UI.money(r.amount)}</td>
      </tr>`;
    }).join('');
    const lowRows = uniqBy(c.low_stock, (r) => `${r.product_id || r.name}|${r.location_name || ''}`).map((r) => `<tr>
      <td>${r.product_id ? UI.nameLink('#/products/' + r.product_id, r.name || r.sku, DT.icon('products')) : UI.esc(r.name)}</td>
      <td class="text-muted">${UI.esc(r.location_name || '')}</td>
      <td class="text-end">${DT.stockQty(r.available_quantity, r.reorder_qty)}</td>
    </tr>`).join('');
    // Clothing replaced the pharmacy "expiring medicines" panel with the
    // best-selling Size × Colour units.
    const schedRows = uniqBy(c.today_schedule, (r) => r.id).map((r) => `<tr>
      <td class="text-nowrap">${r.appointment_date ? UI.date(r.appointment_date) : '—'}</td>
      <td>${UI.nameLink('#/patients/' + r.patient_id, r.patient_name, 'bi-person-vcard')}</td>
      <td class="text-muted small">${UI.esc(r.mrn || '')}</td>
      <td>${UI.esc(r.doctor_name || '—')}</td>
      <td>${DT.statusBadge(r.status)}</td>
      <td class="text-end"><a class="btn btn-sm btn-outline-primary" href="#/appointments/${r.id}">Open</a></td>
    </tr>`).join('');
    const custRows = uniqBy(c.top_customers, (r) => r.customer_id || r.name).map((r) => `<tr>
      <td>${UI.patientPartyLink(r.customer_id, r.name, r.code)}</td>
      <td class="text-end">${UI.esc(r.invoices)}</td>
      <td class="text-end">${UI.money(r.total)}</td>
    </tr>`).join('');
    // Identical audit entries (same record + action) collapse into one row.
    const auditRows = uniqBy(c.recent_audit, (a) => `${a.entity_type || ''}|${a.entity_id || ''}|${a.action || ''}`).map((a) => `<tr>
      <td class="text-nowrap small">${UI.dateTime(a.created_at || '')}</td>
      <td>${UI.esc(a.user_name || 'System')}</td>
      <td>${DT.statusBadge(a.action)}</td>
      <td>${UI.entityLink(a.entity_type, a.entity_id, a.reference || (a.entity_id ? '#' + a.entity_id : a.entity_label))}</td>
    </tr>`).join('');
    const chargeRows = uniqBy(c.recent_charges, (r) => r.id).map((r) => `<tr>
      <td class="text-nowrap small">${UI.date(r.invoice_date || '')}</td>
      <td>${UI.patientPartyLink(r.customer_id, r.customer_name, null)}</td>
      <td>${UI.esc(r.item_name || '—')}</td>
      <td class="text-end">${UI.money(r.line_total)}</td>
    </tr>`).join('');
    const apptRows = uniqBy(c.recent_appointments, (r) => r.id).map((r) => `<tr>
      <td class="text-nowrap small">${UI.date(r.appointment_date || '')}${r.appointment_time ? ' · ' + UI.esc(String(r.appointment_time).slice(0, 5)) : ''}</td>
      <td>${UI.nameLink('#/patients/' + r.patient_id, r.patient_name, 'bi-person-vcard')}</td>
      <td>${UI.esc(r.doctor_name || '—')}</td>
      <td>${DT.statusBadge(r.status)}</td>
    </tr>`).join('');
    // Charts & tables follow the same domain split. `cell` returns '' when the
    // account lacks the card permission, so a grid never renders empty slots;
    // `balanceHalves` widens a lone half-width card instead of leaving a gap.
    const cell = (code, span, html) => (ERP.canCard(code) ? { span, html } : '');
    const balanceHalves = (cells) => {
      const list = cells.filter(Boolean);
      // A lone panel takes the whole row; otherwise pair half-width cards so the
      // odd one out is widened instead of leaving a hole in the grid.
      if (list.length === 1) { list[0].span = 'dash-span-full'; return list; }
      const halves = list.filter((c) => c.span === 'dash-span-half');
      if (halves.length % 2 === 1) halves[halves.length - 1].span = 'dash-span-full';
      return list;
    };
    const financeCharts = balanceHalves([
      cell('dashboard.card.sales_chart', 'dash-span-two-thirds', chartCard('chSales', 'bi-graph-up', 'Revenue &amp; profit (12 months)', '#/reports')),
      cell('dashboard.card.invoice_status_chart', 'dash-span-third', chartCard('chInvStatus', 'bi-pie-chart', 'Invoice distribution', '#/sales/invoices')),
      cell('dashboard.card.purchases_chart', 'dash-span-half', chartCard('chBuy', 'bi-bag', 'Purchases by month', '#/purchases/invoices')),
      cell('dashboard.card.profit_chart', 'dash-span-half', chartCard('chProfitLoss', 'bi-graph-up-arrow', 'Monthly profit / loss', '#/reports')),
      !ERP.isSingleSite?.() ? cell('dashboard.card.branch_chart', 'dash-span-half', chartCard('chBranch', 'bi-diagram-3', 'Sales by branch', '#/reports')) : '',
    ]);
    const careCharts = balanceHalves([
      cell('dashboard.card.flow_chart', 'dash-span-half', chartCard('chFlow', 'bi-activity', 'Patient flow (14 days)', '#/visits')),
      cell('dashboard.card.demographics_chart', 'dash-span-half', `<div class="card-soft dash-panel">
          <div class="dash-panel-head"><h6 class="mb-0"><i class="bi bi-people me-2"></i>Patient demographics</h6><a class="small" href="#/patients">View</a></div>
          <div class="dash-chart-pair">
            <div class="dash-chart-mini"><div class="chart-box"><canvas id="chGender"></canvas></div><div class="dash-chart-empty" data-empty="chGender" hidden>No data for this period.</div></div>
            <div class="dash-chart-mini"><div class="chart-box"><canvas id="chAge"></canvas></div><div class="dash-chart-empty" data-empty="chAge" hidden>No data for this period.</div></div>
          </div>
        </div>`),
      cell('dashboard.card.top_products', 'dash-span-half', chartCard('chTop', 'bi-capsule', 'Top medicines &amp; items', '#/reports')),
      cell('dashboard.card.category_stock', 'dash-span-half', chartCard('chCat', 'bi-pie-chart', 'Stock value by category', '#/inventory/stock')),
    ]);
    const moneyTables = [
      cell('dashboard.card.recent_invoices', 'dash-span-half', tableCard('Recent invoices', '#/sales/invoices', '<th>Invoice</th><th>Patient</th><th>Date</th><th>Status</th><th class="text-end">Total</th>', invRows, 'bi-receipt', 'No invoices in this period.')),
      cell('dashboard.card.recent_payments', 'dash-span-half', tableCard('Recent payments', '#/accounting/payments', '<th>Payment</th><th>Party</th><th>Paid for</th><th class="text-end">Amount</th>', payRows, 'bi-wallet2', 'No payments yet.')),
      cell('dashboard.card.latest_charges', 'dash-span-half', tableCard('Latest charges', '#/sales/invoices', '<th>Date</th><th>Patient</th><th>Item</th><th class="text-end">Amount</th>', chargeRows, 'bi-lightning-charge', 'No charges posted yet.')),
      cell('dashboard.card.top_customers', 'dash-span-half', tableCard('Top patients (sales)', '#/customers', '<th>Patient</th><th class="text-end">Invoices</th><th class="text-end">Total</th>', custRows, 'bi-people', 'No patient sales in this period.')),
    ];
    const clinicTables = [
      cell('dashboard.card.today_schedule', 'dash-span-half', tableCard("Today's schedule", '#/appointments', '<th>Date</th><th>Patient</th><th>MRN</th><th>Doctor</th><th>Status</th><th></th>', schedRows, 'bi-calendar-check', 'No appointments today.')),
      cell('dashboard.card.recent_appointments', 'dash-span-half', tableCard('Recent appointments', '#/appointments', '<th>When</th><th>Patient</th><th>Doctor</th><th>Status</th>', apptRows, 'bi-calendar-check', 'No appointments yet.')),
    ];
    const stockTables = [
      cell('dashboard.card.low_table', 'dash-span-half', tableCard('Low medicine stock', '#/inventory/low', '<th>Product</th><th>Store</th><th class="text-end">Qty</th>', lowRows, 'bi-capsule', 'Stock levels look healthy.')),
      cell('dashboard.card.audit_log', 'dash-span-half', tableCard('Recent activity log', '#/settings/audit', '<th>When</th><th>Who</th><th>Action</th><th>Record</th>', auditRows, 'bi-clock-history', 'No audit activity yet.')),
    ];
    const pageEl = document.getElementById('page');
    if (!pageEl) return;
    pageEl.classList.add('dash-view');
    pageEl.innerHTML = `<div class="dash-page">
      <div class="dash-hero">
        <div>
          <p class="dash-kicker">Live totals</p>
          <h1 class="page-title mb-1">Dashboard</h1>
          <p class="page-sub mb-0">${UI.esc(company)} · ${UI.esc(periodLabel)}</p>
          <p class="dash-sync mb-0"><i class="bi bi-broadcast me-1" aria-hidden="true"></i>Real-time activity · Financial sync · Patient flow analytics</p>
          ${quickActions.length ? `<div class="dash-quick mt-3 d-flex flex-wrap align-items-stretch gap-3">${quickActions.map((a) =>
    `<a class="dash-quick-btn dash-quick-btn--${UI.esc(a.tone || 'primary')}" href="${UI.esc(a.href)}"><span class="dash-quick-ico" aria-hidden="true"><i class="bi ${UI.esc(a.icon)}"></i></span><span class="dash-quick-label">${UI.esc(a.label)}</span></a>`
  ).join('')}</div>` : ''}
        </div>
        ${ERP.isSingleSite?.() ? '' : `<div class="dash-chips">
          ${branch ? `<span class="dash-chip"><i class="bi bi-diagram-3"></i>${UI.esc(branch.name)}</span>` : ''}
          ${store ? `<span class="dash-chip"><i class="bi bi-shop"></i>${UI.esc(store.name)}</span>` : ''}
        </div>`}
        </div>
      ${kpiGroup(k, 'money', moneyDefs)}
      ${kpiGroup(k, 'today', todayDefs)}
      ${kpiGroup(k, 'people', peopleDefs)}
      ${kpiGroup(k, 'supply', supplyDefs)}
      ${[moneyDefs, todayDefs, peopleDefs, supplyDefs].some((d) => d.some(canShow))
    ? ''
    : '<div class="card-soft p-3 text-muted">No dashboard cards assigned to this account.</div>'}
      ${grid('Money insights', 'bi-graph-up', financeCharts)}
      ${grid('Hospital &amp; stock insights', 'bi-activity', careCharts)}
      ${grid('Money documents', 'bi-receipt', moneyTables)}
      ${grid('Hospital activity', 'bi-calendar2-week', clinicTables)}
      ${grid('', 'bi-shield-exclamation', stockTables)}
      </div>`;

    const css = getComputedStyle(document.documentElement);
    const primary = (css.getPropertyValue('--primary').trim() || '#1d4ed8');
    const success = (css.getPropertyValue('--success').trim() || '#059669');
    const warning = (css.getPropertyValue('--warning').trim() || '#d97706');
    const danger = (css.getPropertyValue('--danger').trim() || '#dc2626');
    const info = (css.getPropertyValue('--info').trim() || '#0284c7');
    const muted = (css.getPropertyValue('--text-muted').trim() || '#64748b');
    const num = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    // `hasData` lets a fixed axis (12 months, 14 days) still show an empty state
    // instead of a chart of zeros when the period has no rows.
    const mk = (id, type, labels, datasets, hasData) => {
      const el = document.getElementById(id);
      if (!el || typeof Chart === 'undefined') return;
      const note = document.querySelector('[data-empty="' + id + '"]');
      const old = Chart.getChart(el);
      if (old) old.destroy();
      const hasLabels = (labels || []).length > 0 && hasData !== false;
      // Hide the whole chart box (not just the canvas) and show the sibling note:
      // both occupy the same fixed height, so switching between a chart and its
      // "no data" note never changes the card height (no downward drift).
      const box = (el.parentElement && el.parentElement.classList) ? el.parentElement : null;
      el.style.display = hasLabels ? '' : 'none';
      if (box) box.style.display = hasLabels ? '' : 'none';
      if (note) note.hidden = hasLabels;
      if (!hasLabels) return;
      const grid = { color: 'rgba(148,163,184,.25)' };
      new Chart(el, {
        type,
        data: {
          labels,
          datasets: datasets.map((d) => ({
            ...d,
            data: (d.data || []).map(num),
            fill: type === 'line' ? (d.fill ?? true) : d.fill,
            backgroundColor: d.backgroundColor || (type === 'line' ? primary + '22' : primary),
            borderWidth: type === 'line' ? 2 : 0,
            pointRadius: type === 'line' ? 3 : 0,
            tension: type === 'line' ? 0.3 : 0,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: type !== 'bar' || datasets.length > 1, labels: { color: muted } },
          },
          scales: type === 'doughnut' ? {} : {
            x: { ticks: { color: muted, maxRotation: 0 }, grid: { display: false } },
            y: {
              beginAtZero: true,
              ticks: {
                color: muted,
                callback: (v) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
              },
              grid,
            },
          },
        },
      });
    };
    const monthsRaw = c.sales_by_month || [];
    const byMonth = {};
    monthsRaw.forEach((x) => { byMonth[String(x.m).slice(0, 7)] = x; });
    const months = [];
    const end = new Date((to || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
    const startM = new Date(end.getFullYear(), end.getMonth() - 11, 1);
    for (let i = 0; i < 12; i++) {
      const d = new Date(startM.getFullYear(), startM.getMonth() + i, 1);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      months.push(byMonth[key] || { m: key, total: 0, profit: 0 });
    }
    const monthHasData = monthsRaw.length > 0;
    mk('chSales', 'line', months.map((x) => x.m), [
      { label: 'Sales', data: months.map((x) => x.total), borderColor: primary, backgroundColor: primary + '33' },
      { label: 'Profit', data: months.map((x) => x.profit), borderColor: success, backgroundColor: success + '22' },
    ], monthHasData);
    if (!ERP.isSingleSite?.()) {
    mk('chBranch', 'doughnut', (c?.sales_by_branch || []).map((x) => x.name), [{
      data: (c?.sales_by_branch || []).map((x) => x.total),
      backgroundColor: [primary, success, warning, danger, info],
    }]);
    }
    mk('chBuy', 'bar', (c?.purchases_by_month || []).map((x) => x.m), [{
      label: 'Purchases', data: (c?.purchases_by_month || []).map((x) => x.total), backgroundColor: warning,
    }]);
    mk('chTop', 'bar', (c?.top_products || []).map((x) => x.name), [{
      label: 'Sales', data: (c?.top_products || []).map((x) => x.total), backgroundColor: primary,
    }]);
    mk('chCat', 'bar', (c?.stock_value_by_category || []).map((x) => x.name), [{
      label: 'Value', data: (c?.stock_value_by_category || []).map((x) => x.value), backgroundColor: info,
    }]);
    // Patient flow: visits (total / completed) and appointments, last 14 days.
    const dayIso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const visitMap = {};
    (c.visits_by_day || []).forEach((x) => { visitMap[String(x.d || '').slice(0, 10)] = x; });
    const apptMap = {};
    (c.appointments_by_day || []).forEach((x) => { apptMap[String(x.d || '').slice(0, 10)] = x; });
    const flowDays = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = dayIso(d);
      flowDays.push({
        label: key.slice(5),
        visits: num(visitMap[key]?.total),
        completed: num(visitMap[key]?.completed),
        appointments: num(apptMap[key]?.total),
      });
    }
    mk('chFlow', 'bar', flowDays.map((x) => x.label), [
      { label: 'Visits', data: flowDays.map((x) => x.visits), backgroundColor: primary },
      { label: 'Completed', data: flowDays.map((x) => x.completed), backgroundColor: success },
      { label: 'Appointments', data: flowDays.map((x) => x.appointments), backgroundColor: info },
    ], (c.visits_by_day || []).length > 0 || (c.appointments_by_day || []).length > 0);
    mk('chProfitLoss', 'bar', months.map((x) => x.m), [{
      label: 'Profit / loss',
      data: months.map((x) => x.profit),
      backgroundColor: months.map((x) => (num(x.profit) < 0 ? danger : success)),
    }], monthHasData);
    const genderLabels = { male: 'Male', female: 'Female', other: 'Other', unknown: 'Unknown' };
    mk('chGender', 'doughnut', (c.gender_mix || []).map((x) => genderLabels[x.label] || x.label), [{
      data: (c.gender_mix || []).map((x) => x.c),
      backgroundColor: [primary, danger, warning, muted],
    }]);
    mk('chAge', 'bar', (c.age_mix || []).map((x) => x.grp), [{
      label: 'Patients', data: (c.age_mix || []).map((x) => x.c), backgroundColor: info,
    }]);
    mk('chInvStatus', 'doughnut', (c.invoice_status || []).map((x) => x.status), [{
      data: (c.invoice_status || []).map((x) => x.c),
      backgroundColor: [success, warning, danger, primary, info],
    }]);
    let refreshTimer = null;
    let refreshing = false;
    const refreshDashboard = () => {
      if (refreshing) return;
      refreshing = true;
      AppAPI.get('/dashboard')
        .then((res2) => {
          const kk = (res2.data && res2.data.kpis) || {};
          paintKpis(kk);
        })
        .catch(() => { /* keep on-screen values */ })
        .then(() => { refreshing = false; });
    };
    const scheduleRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        refreshDashboard();
      }, 400);
    };
    Pages.live(
      {
        events: [
          'sales.changed', 'purchasing.changed', 'inventory.changed', 'accounting.changed',
          'catalog.changed', 'parties.changed', 'stock.updated', 'notification.created',
        ],
      },
      (events, meta) => {
        if (meta?.gap || events === null) {
          refreshDashboard();
          return;
        }
        scheduleRefresh();
      },
    );
  },

  alerts(parts) { return this.notifications(parts); },
  async notifications(parts) {
    const tabs = [
      ['all', 'All'],
      ['stock', 'Stock'],
      ['invoices', 'Invoices'],
      ['system', 'System'],
    ];
    const requested = parts?.[0] || 'all';
    const resolved = ERP.resolveTab('notifications', tabs, requested, '#/notifications/');
    if (resolved.redirected) return;
    if (!resolved.tab) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'No Alerts tabs assigned to this account.');
      return;
    }
    const filter = resolved.tab;
    const routeToken = ERP.pageToken();
    const res = await AppAPI.get('/notifications?limit=200');
    // Alerts fetched: bail if the user left while it was loading.
    if (!ERP.isActiveRoute('notifications', routeToken)) return;
    const items = res.data.items || [];
    const s = res.data.summary || {};
    const groups = {
      all: items,
      stock: items.filter((i) => i.group === 'stock'),
      invoices: items.filter((i) => i.group === 'invoices'),
      system: items.filter((i) => i.group === 'system'),
    };
    const rows = groups[filter] || items;
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: 'Alerts',
        subtitle: 'Low stock, sold-out sizes, unpaid invoices and system notices',
        actions: '<button class="btn btn-outline-secondary btn-sm" id="readAll">Mark all read</button>',
      })}
      <div class="row g-3 mb-3">
        <div class="col-md-3">${UI.stat('Low stock', s.low_stock || 0, 'bi-box-seam')}</div>
        <div class="col-md-3">${UI.stat('Sold-out variants', s.expired || 0, 'bi-grid-3x3-gap')}</div>
        <div class="col-md-3">${UI.stat('Unpaid invoices', s.unpaid_invoices || 0, 'bi-receipt')}</div>
        <div class="col-md-3">${UI.stat('Overdue', (s.overdue_invoices || 0) + (s.overdue_bills || 0), 'bi-exclamation-triangle')}</div>
      </div>
      ${UI.pills(resolved.tabs, filter, '#/notifications/')}
      <div class="alert-list">
        ${rows.length ? rows.map((i) => ERP.notifRow(i)).join('') : '<div class="text-muted py-4">No alerts in this group.</div>'}
      </div>`;
    document.querySelectorAll('.alert-list [data-n]').forEach((a) => {
      a.onclick = async (e) => {
        e.preventDefault();
        try { await AppAPI.post('/notifications/' + a.dataset.n + '/read', {}); } catch { /* ignore */ }
        ERP.refreshNotifs();
        location.hash = a.getAttribute('href');
      };
    });
    document.getElementById('readAll').onclick = async (e) => {
      await UI.withBusy(e.currentTarget, async () => {
        await AppAPI.post('/notifications/read-all', {});
        ERP.refreshNotifs();
        ERP.route();
      });
    };
  },

  async profile() {
    // Token before the profile/activity fetches below: they can outlive this page.
    const routeToken = ERP.pageToken();
    const me = ERP.session?.user || {};
    let summary = {
      last_login_at: me.last_login_at || '',
      last_login_ip: me.last_login_ip || '',
      actions_done: 0,
      actions_on_me: 0,
      week_actions: 0,
      last_action_at: '',
    };
    let activity = [];
    try {
      // Prefer /auth/me so avatar_url is always fresh from disk
      try {
        const meRes = await AppAPI.get('/auth/me');
        if (meRes.data) {
          ERP.session = { ...ERP.session, ...meRes.data, user: meRes.data.user || ERP.session?.user };
          if (meRes.data.csrf) AppAPI.setCsrf(meRes.data.csrf);
          sessionStorage.setItem('erp_session', JSON.stringify({ user: ERP.session.user }));
        }
      } catch { /* fall through to activity */ }
      const res = await AppAPI.get('/auth/activity');
      if (res.data?.user) ERP.session.user = { ...ERP.session.user, ...res.data.user };
      summary = { ...summary, ...(res.data?.summary || {}) };
      activity = res.data?.activity || [];
    } catch { /* keep shell session */ }
    const u = ERP.session?.user || me;
    const ctx = ERP.session?.context || {};
    const company = ERP.session?.company || {};
    const branch = (ERP.session?.branches || []).find((b) => String(b.id) === String(ctx.branch_id));
    const store = (ERP.session?.locations || []).find((l) => String(l.id) === String(ctx.location_id));
    const roles = (ERP.session?.roles || []).map((r) => r.name || r).filter(Boolean);
    const branches = ERP.session?.branches || [];
    const stores = ERP.storesFor(ctx.branch_id);
    const kv = (label, value, icon) => `<div class="profile-kv">
      <i class="bi ${icon}"></i>
      <div><span>${label}</span><strong>${value || '—'}</strong></div>
    </div>`;
    const applySession = (data) => {
      if (!data) return;
      ERP.session = { ...ERP.session, ...data, user: data.user || ERP.session.user };
      if (data.csrf) AppAPI.setCsrf(data.csrf);
    };
    const reload = async () => {
      ERP.renderShell();
      await Pages.profile();
    };
    // Fetches above were awaited: do not paint over a page that replaced this one.
    if (!ERP.isActiveRoute('profile', routeToken)) return;
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({ title: 'Profile', subtitle: 'Your contact details, photo and activity', back: '#/dashboard' })}
      <div class="row g-3 mb-3">
        <div class="col-6 col-lg-3">${UI.stat('Last login', summary.last_login_at ? UI.esc(String(summary.last_login_at).slice(0, 16)) : '—', 'bi-box-arrow-in-right', 'success')}</div>
        <div class="col-6 col-lg-3">${UI.stat('This week', String(summary.week_actions || 0), 'bi-activity', 'info')}</div>
        <div class="col-6 col-lg-3">${UI.stat('My actions', String(summary.actions_done || 0), 'bi-person-check', 'primary')}</div>
        <div class="col-6 col-lg-3">${UI.stat('On my account', String(summary.actions_on_me || 0), 'bi-shield-check', 'warning')}</div>
      </div>
      <div class="row g-3">
        <div class="col-lg-7">
          <div class="card-soft p-4 mb-3">
            <div class="profile-hero">
              <label class="profile-photo" title="Change photo">
                ${UI.userAvatar(u, 'lg')}
                <input type="file" id="profilePhoto" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
                <span class="profile-photo-edit"><i class="bi bi-camera"></i></span>
              </label>
              <div>
                <h2 class="h5 mb-1">${UI.esc(u.full_name || u.username || 'User')}</h2>
                <div class="text-muted">${UI.esc(roles.join(' · ') || u.username || '')}</div>
                <div class="small text-muted mt-1">${UI.esc(u.email || 'No email')} · ${UI.esc(u.phone || 'No phone')}</div>
              </div>
            </div>
            <form id="profileForm" class="mt-4">
              <div class="row g-3">
                <div class="col-md-6"><label class="form-label" for="pfName">Full name</label>
                  <input id="pfName" name="full_name" class="form-control" required value="${UI.esc(u.full_name || '')}"></div>
                <div class="col-md-6"><label class="form-label" for="pfUser">Username</label>
                  <input id="pfUser" class="form-control" value="${UI.esc(u.username || '')}" disabled></div>
                <div class="col-md-6"><label class="form-label" for="pfEmail">Email</label>
                  <input id="pfEmail" name="email" type="email" class="form-control" value="${UI.esc(u.email || '')}" placeholder="name@company.com"></div>
                <div class="col-md-6"><label class="form-label" for="pfPhone">Phone</label>
                  <input id="pfPhone" name="phone" class="form-control" value="${UI.esc(u.phone || '')}" placeholder="252..."></div>
                <div class="col-12"><label class="form-label" for="pfAddress">Address</label>
                  <textarea id="pfAddress" name="address" class="form-control" rows="2" placeholder="Street, city">${UI.esc(u.address || '')}</textarea></div>
              </div>
              <button class="btn btn-primary mt-3" type="submit">Save profile</button>
            </form>
          </div>
          <div class="card-soft p-4">
            <h6 class="mb-3"><i class="bi bi-building me-2"></i>Workplace</h6>
            <div class="profile-grid">
              ${kv('Company', UI.esc(company.name || ERP.brandName()), 'bi-building')}
              ${ERP.isSingleSite?.() ? '' : kv('Branch', UI.esc(branch?.name || 'Not selected'), 'bi-diagram-3')}
              ${ERP.isSingleSite?.() ? '' : kv('Store', UI.esc(store?.name || 'Not selected'), 'bi-shop')}
              ${kv('Role', UI.esc(roles.join(', ') || '—'), 'bi-shield-check')}
              ${kv('Last login IP', UI.esc(summary.last_login_ip || u.last_login_ip || '—'), 'bi-globe')}
              ${kv('Last activity', UI.esc(summary.last_action_at || '—'), 'bi-clock-history')}
            </div>
            ${ERP.isSingleSite?.() ? '' : `<div class="row g-3 mt-2">
              <div class="col-md-6">
                <div class="text-muted small mb-2">Branches you can use</div>
                <div class="d-flex flex-wrap gap-2">${branches.map((b) => `<span class="dash-chip ${String(b.id) === String(ctx.branch_id) ? 'is-active' : ''}">${UI.esc(b.name)}</span>`).join('') || '<span class="text-muted">None assigned</span>'}</div>
              </div>
              <div class="col-md-6">
                <div class="text-muted small mb-2">Stores on this branch</div>
                <div class="d-flex flex-wrap gap-2">${stores.map((l) => `<span class="dash-chip ${String(l.id) === String(ctx.location_id) ? 'is-active' : ''}">${UI.esc(l.name)}</span>`).join('') || '<span class="text-muted">None assigned</span>'}</div>
              </div>
            </div>`}
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card-soft p-4 mb-3">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <h6 class="mb-0"><i class="bi bi-phone me-2"></i>Install on this device</h6>
              ${window.ERP?.Pwa?.profileInstallButtonHtml?.() || ''}
            </div>
            <p class="text-muted small mb-0">Add Seven12 as a shortcut app (PWA) on phone or desktop — same login, works offline for cached pages.</p>
          </div>
          <div class="card-soft p-4 mb-3">
            <h6 class="mb-3"><i class="bi bi-key me-2"></i>Change password</h6>
            <form id="pwForm">
              <div class="mb-2">
                <label class="form-label" for="pwCurrent">Current</label>
                <div class="password-input">
                  <input type="password" class="form-control" id="pwCurrent" name="current_password" required autocomplete="current-password">
                  <button type="button" class="password-eye" data-toggle-pw="pwCurrent" aria-label="Show password"><i class="bi bi-eye"></i></button>
                </div>
              </div>
              <div class="mb-2">
                <label class="form-label" for="pwNew">New</label>
                <div class="password-input">
                  <input type="password" class="form-control" id="pwNew" name="new_password" required minlength="6" placeholder="Min 6 characters" autocomplete="new-password">
                  <button type="button" class="password-eye" data-toggle-pw="pwNew" aria-label="Show password"><i class="bi bi-eye"></i></button>
                </div>
              </div>
              <button class="btn btn-primary" type="submit">Update password</button>
            </form>
          </div>
          <div class="card-soft p-4">
            <h6 class="mb-1"><i class="bi bi-journal-text me-2"></i>Audit log</h6>
            <p class="text-muted small">What you did, and what was done on your account.</p>
            <div class="table-responsive profile-audit">
              <table class="table table-sm dash-table align-middle mb-0">
                <thead><tr><th>When</th><th>Who</th><th>Action</th><th>What</th></tr></thead>
                <tbody>
                  ${activity.length ? activity.map((a) => {
                    const mine = String(a.user_id) === String(u.id);
                    const onMe = /users?$/i.test(String(a.entity_type || '')) && String(a.entity_id) === String(u.id);
                    const who = mine ? 'You' : (a.user_name || a.full_name || a.username || 'Someone');
                    const what = onMe && !mine
                      ? 'Your account'
                      : [a.entity_label || a.entity_type, a.reference || a.description].filter(Boolean).join(' · ');
                    return `<tr>
                      <td class="text-nowrap small">${UI.dateTime(a.created_at || '')}</td>
                      <td>${UI.esc(who)}</td>
                      <td>${UI.badge(a.action)}</td>
                      <td>${UI.entityLink(a.entity_type, a.entity_id, what || ('#' + a.entity_id))}</td>
                    </tr>`;
                  }).join('') : '<tr><td colspan="4" class="text-muted text-center py-3">No activity recorded yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>`;
    document.getElementById('profilePhoto').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      let localPreview = '';
      try {
        if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) {
          throw new Error('Use JPG, PNG, WEBP or GIF only');
        }
        // Instant local preview (profile + header) before upload finishes
        localPreview = URL.createObjectURL(file);
        UI.setAvatarPreview(localPreview, u.full_name || u.username || 'User');
        document.querySelector('.profile-photo')?.classList.add('is-uploading');
        const ready = await UI.prepareAvatarFile(file);
        const fd = new FormData();
        fd.append('image', ready, ready.name || 'avatar.jpg');
        const res = await AppAPI.upload('/auth/profile/avatar', fd);
        applySession(res.data);
        if (ERP.session) sessionStorage.setItem('erp_session', JSON.stringify(ERP.session));
        const saved = res.data?.user || ERP.session?.user || {};
        if (saved.avatar_url || saved.avatar_path) {
          UI.setAvatarPreview(saved.avatar_url || saved.avatar_path, saved.full_name || u.full_name || 'User');
        }
        UI.toast('Photo updated');
        await reload();
      } catch (err) {
        UI.error(err);
        await reload();
      } finally {
        document.querySelector('.profile-photo')?.classList.remove('is-uploading');
        if (localPreview) URL.revokeObjectURL(localPreview);
      }
      e.target.value = '';
    };
    document.getElementById('profileForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          const res = await AppAPI.post('/auth/profile', {
            full_name: fd.get('full_name'),
            email: fd.get('email'),
            phone: fd.get('phone'),
            address: fd.get('address'),
          });
          applySession(res.data);
          UI.toast('Profile saved');
        });
        await reload();
      } catch { /* shown */ }
    };
    document.getElementById('pwForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          await AppAPI.post('/auth/password', { current_password: fd.get('current_password'), new_password: fd.get('new_password') });
          UI.toast('Password updated');
          e.target.reset();
        });
      } catch { /* shown */ }
    };
    UI.bindPasswordEyes(document.getElementById('pwForm'));
  },
};

function listPage(cfg) {
  return async function (parts) {
    if (parts[0] && parts[0] !== 'new') return cfg.show ? cfg.show(parts[0]) : this;
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: cfg.title,
        subtitle: cfg.subtitle || '',
        actions: `${cfg.filters || ''}${cfg.create ? `<button class="btn btn-primary btn-sm" id="btnCreate">${cfg.createLabel || 'New'}</button>` : ''}`,
      })}
      <div class="table-shell"><table id="listTable" class="table table-hover w-100"></table></div>`;
    if (cfg.create) document.getElementById('btnCreate').onclick = cfg.create;
    DT.server('#listTable', {
      url: cfg.endpoint,
      extra: cfg.extraQuery,
      buttons: true,
      columns: [
        ...cfg.columns.map((c) => ({ title: c[0], data: null, defaultContent: '', render: (_, __, r) => c[1](r) })),
        DT.actionCol((r) => cfg.rowActions ? cfg.rowActions(r) : `<a class="btn btn-sm btn-outline-primary" href="${cfg.hashBase}/${r.id}">Open</a>`),
      ],
      drawCallback: cfg.afterRender,
    });
  };
}

// `Pages.products` (the clothing catalogue list) lives in products.js.
// Kept here only as a safety net if that file fails to load.
if (typeof Pages.products !== 'function') {
  Pages.products = async function (parts) {
    if (parts[0]) return Pages.productView(parts[0]);
    document.getElementById('page').innerHTML = UI.alertHtml(
      'The product catalogue script did not load. Reload the page.',
      'danger'
    );
  };
}

Pages.productView = async function (id) {
  const routeToken = ERP.pageToken();
  let p;
  try {
    p = (await AppAPI.get('/products/' + id)).data;
  } catch (err) {
    UI.error(err);
    return;
  }
  const st = p.stats || {};
  const locs = p.locations || [];
  const moves = p.movements || [];
  const sales = p.recent_sales || [];
  const receipts = p.recent_receipts || [];
  const variants = p.variants || [];
  const images = p.images || [];
  const imgUrl = images.length
    ? `${AppAPI.base}/uploads/${images[0].file_path}`
    : (p.image_path ? `${AppAPI.base}/uploads/${p.image_path}` : '');
  const txnLabel = (t) => ({
    receive: 'Received',
    issue: 'Sold / issued',
    adjust_in: 'Adjust in',
    adjust_out: 'Adjust out',
    transfer_in: 'Transfer in',
    transfer_out: 'Transfer out',
    return_in: 'Patient return',
    return_out: 'Supplier return',
  }[t] || String(t || '').replace(/_/g, ' '));
  // A tile per fact. `tone` only tints the icon bubble (CSS), so callers that
  // do not pass one keep the neutral look.
  const kv = (label, value, icon, tone = '') => `<div class="profile-kv ${tone}">
    <i class="bi ${icon}"></i>
    <div><span>${label}</span><strong>${value || '—'}</strong></div>
  </div>`;
  const emptyRow = (cols, msg) => `<tr><td colspan="${cols}" class="text-muted text-center py-3">${msg}</td></tr>`;

  // Product fetched above: drop it if another page was opened meanwhile.
  if (!ERP.isActiveRoute('products', routeToken)) return;
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: UI.esc(p.name),
      subtitle: [p.sku, p.brand_name, p.category_name].filter(Boolean).map(UI.esc).join(' · ') || 'Product',
      back: '#/products',
      actions: p.archived_at
        ? `<button class="btn btn-outline-success btn-sm" id="unarch"><i class="bi bi-arrow-counterclockwise me-1"></i>Restore</button>
        <a class="btn btn-outline-secondary btn-sm" href="#/products"><i class="bi bi-arrow-left me-1"></i>Back to products</a>
        <a class="btn btn-outline-secondary btn-sm" href="#/inventory/ledger"><i class="bi bi-journal-text me-1"></i>Ledger</a>`
        : `<button class="btn btn-outline-primary btn-sm" id="editP"><i class="bi bi-pencil me-1"></i>Edit</button>
        ${p.variant_mode && p.variant_mode !== 'none' ? `<a class="btn btn-outline-secondary btn-sm" href="#/variants/product/${p.id}"><i class="bi ${DT.icon('variant')} me-1"></i>Size &amp; colour</a>` : ''}
        <button class="btn btn-outline-danger btn-sm" id="arch"><i class="bi bi-archive me-1"></i>Archive</button>
        <a class="btn btn-outline-secondary btn-sm" href="#/inventory/ledger"><i class="bi bi-journal-text me-1"></i>Ledger</a>`,
    })}
    <div class="row g-3 mb-3">
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('On hand', UI.qty(st.on_hand ?? p.stock), 'bi-stack', Number(st.on_hand ?? p.stock) > 0 ? 'success' : 'warning')}</div>
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('Times sold', String(st.times_sold || 0), 'bi-cart-check', 'primary')}</div>
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('Qty sold', UI.qty(st.qty_sold), 'bi-box-arrow-up', 'info')}</div>
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('Sales total', UI.money(st.sales_total), 'bi-currency-dollar', 'success')}</div>
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('Times received', String(st.times_received || 0), 'bi-box-arrow-in-down', 'primary')}</div>
      <div class="col-6 col-md-4 col-xl-2">${UI.stat('Movements', String(st.movement_count || 0), 'bi-arrow-left-right', 'secondary')}</div>
    </div>
    <div class="row g-3">
      <div class="col-lg-8">
        <div class="card-soft p-4 mb-3">
          <div class="prod-detail-hero">
            <div class="prod-detail-photo ${imgUrl ? '' : 'is-empty'}">
              ${imgUrl ? `<img src="${UI.esc(imgUrl)}" alt="">` : `<i class="bi ${DT.icon('products')}"></i>`}
            </div>
            <div class="prod-detail-hero-text">
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h2 class="h5 mb-0">${UI.esc(p.name)}</h2>
                ${UI.badge(p.status || 'active')}
                <span class="badge text-bg-light border">${UI.esc(p.product_type || 'stock')}</span>
              </div>
              <div class="text-muted small">${UI.esc(p.sku || '')}${p.barcode ? ' · ' + UI.esc(p.barcode) : ''}</div>
              ${p.description ? `<p class="mb-0 mt-2 small">${UI.esc(p.description)}</p>` : ''}
              <div class="prod-detail-dates mt-2">
                <span><i class="bi bi-box-seam me-1"></i>First in stock: <strong>${st.first_received_at || st.first_movement_at ? UI.date(st.first_received_at || st.first_movement_at) : '—'}</strong></span>
                <span><i class="bi bi-cart me-1"></i>Last sold: <strong>${st.last_sold_at ? UI.date(st.last_sold_at) : '—'}</strong></span>
                <span><i class="bi bi-clock-history me-1"></i>Last move: <strong>${st.last_movement_at ? UI.dateTime(st.last_movement_at) : '—'}</strong></span>
              </div>
            </div>
          </div>
          <div class="profile-grid mt-4">
            ${kv('Category', UI.esc(p.category_name || '—'), 'bi-tags', 'is-blue')}
            ${kv('Unit', UI.esc(p.unit_name || '—'), 'bi-rulers', 'is-slate')}
            ${kv('Tax', p.tax_rate != null ? UI.esc(String(p.tax_rate)) + '%' : '—', 'bi-percent', 'is-amber')}
            ${kv('Cost', UI.money(p.cost_price), 'bi-cash', 'is-rose')}
            ${kv('Sale price', UI.money(p.sale_price), 'bi-tag', 'is-green')}
            ${kv('Avg cost', UI.money(p.avg_cost), 'bi-graph-up', 'is-indigo')}
            ${kv('Min / Max', `${UI.qty(p.min_qty)} / ${UI.qty(p.max_qty)}`, 'bi-sliders', 'is-slate')}
            ${kv('Reorder', UI.qty(p.reorder_qty), 'bi-arrow-repeat', 'is-orange')}
            ${kv('Variants', `${variants.length} size / colour`, 'bi-grid-3x3-gap', 'is-violet')}
            ${kv('Stock value', UI.money(st.stock_value), 'bi-safe2', 'is-green')}
          </div>
        </div>

        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0"><i class="bi ${DT.icon('variant')} me-2"></i>Size / colour stock</h6>
            ${p.variant_mode && p.variant_mode !== 'none' ? `<a class="small" href="#/variants/product/${p.id}">Open matrix</a>` : ''}
          </div>
          ${variants.length ? `<div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>Size</th><th>Colour</th><th>SKU</th><th class="text-end">Stock</th><th class="text-end">Price</th></tr></thead>
              <tbody>${variants.map((v) => `<tr>
                <td>${DT.sizeBadge(v.size_name)}</td>
                <td>${DT.colorBadge(v.color_name, v.hex_code)}</td>
                <td class="small">${UI.esc(v.sku || '')}</td>
                <td class="text-end">${DT.stockQty(v.stock, p.reorder_qty)}</td>
                <td class="text-end">${UI.money(v.sale_price)}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>` : UI.empty('Simple item', 'This product has no Size / Colour variants.')}
        </div>

        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0"><i class="bi bi-shop me-2"></i>Stock by store</h6>
            <span class="text-muted small">${locs.length} store${locs.length === 1 ? '' : 's'}</span>
          </div>
          <div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>Store</th><th>Branch</th><th>Size</th><th>Colour</th><th class="text-end">Available</th></tr></thead>
              <tbody>${locs.length ? locs.map((r) => `<tr>
                <td class="fw-semibold">${UI.esc(r.location_name)}</td>
                <td>${UI.esc(r.branch_name || '—')}</td>
                <td>${DT.sizeBadge(r.size_name)}</td>
                <td>${DT.colorBadge(r.color_name, r.hex_code)}</td>
                <td class="text-end">${UI.qty(r.available_quantity)}</td>
              </tr>`).join('') : emptyRow(5, 'No stock in any store yet.')}</tbody>
            </table>
          </div>
        </div>

        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0"><i class="bi bi-arrow-left-right me-2"></i>Movement history</h6>
            <a class="small" href="#/inventory/ledger">Open full ledger</a>
          </div>
          <div class="table-responsive prod-detail-scroll">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>When</th><th>Type</th><th>Store</th><th class="text-end">In</th><th class="text-end">Out</th><th class="text-end">Balance</th><th>Ref</th></tr></thead>
              <tbody>${moves.length ? moves.map((t) => `<tr>
                <td class="text-nowrap">${UI.dateTime(t.created_at)}</td>
                <td>${UI.esc(txnLabel(t.txn_type))}</td>
                <td>${UI.esc(t.location_name || '—')}</td>
                <td class="text-end text-success">${Number(t.qty_in) > 0 ? UI.qty(t.qty_in) : '—'}</td>
                <td class="text-end text-danger">${Number(t.qty_out) > 0 ? UI.qty(t.qty_out) : '—'}</td>
                <td class="text-end">${UI.qty(t.qty_after)}</td>
                <td class="small">${UI.esc(t.reference_no || t.notes || '—')}</td>
              </tr>`).join('') : emptyRow(7, 'No inventory movements yet.')}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0"><i class="bi bi-images me-2"></i>Pictures</h6>
            <span class="text-muted small" id="prodImgCount">${images.length} picture${images.length === 1 ? '' : 's'}</span>
          </div>
          ${galleryHtml(p, { tall: true })}
          <div class="small text-muted mt-2 ${images.length > 1 ? '' : 'd-none'}" id="prodImgHint">
            Click a thumbnail to preview · drag the <i class="bi bi-grip-vertical"></i> handle below to reorder — the first picture is the main one.
          </div>

          <form id="imgForm" class="mt-3">
            <label class="form-label small">Add pictures</label>
            <input type="file" name="images" id="prodImgInput" accept="image/png,image/jpeg,image/webp,image/gif" multiple class="form-control form-control-sm mb-2">
            <input type="text" name="alt_text" class="form-control form-control-sm mb-2" placeholder="Caption (optional)">
            <button class="btn btn-sm btn-outline-primary w-100" type="submit">
              <i class="bi bi-upload me-1"></i>Upload
            </button>
            <div class="form-text">JPG, PNG, WEBP or GIF. Pick several files at once.</div>
          </form>

          ${images.length ? `<div class="prod-img-manage mt-3">
            <div class="small text-muted mb-2">Manage order</div>
            <ul class="list-unstyled mb-0 prod-img-list" id="prodImgList">
              ${images.map((img, idx) => `<li data-img="${img.id}" data-order="${idx}" draggable="true">
                <span class="prod-img-grip" title="Drag to reorder"><i class="bi bi-grip-vertical"></i></span>
                <span class="prod-img-no">${idx + 1}</span>
                <button type="button" class="prod-img-pick" data-pick="${img.id}" title="Show this picture">
                  <img src="${UI.esc(productImageUrl(img.file_path))}" alt="" loading="lazy">
                </button>
                <div class="prod-img-meta">
                  <div class="small text-truncate">${UI.esc(img.alt_text || '')}</div>
                  ${Number(img.is_primary) === 1
                    ? '<span class="badge text-bg-success is-main">Main</span>'
                    : `<button type="button" class="btn btn-link btn-sm p-0" data-primary="${img.id}">Make main</button>`}
                </div>
                <button type="button" class="btn btn-sm btn-outline-danger" data-del-img="${img.id}" title="Delete">
                  <i class="bi bi-trash3"></i>
                </button>
              </li>`).join('')}
            </ul>
          </div>` : ''}
        </div>

        <div class="card-soft p-4 mb-3">
          <h6 class="mb-3"><i class="bi bi-cart-check me-2"></i>Recent sales</h6>
          <div class="table-responsive prod-detail-scroll-sm">
            <table class="table table-sm mb-0">
              <thead><tr><th>Date</th><th>Invoice</th><th class="text-end">Qty</th></tr></thead>
              <tbody>${sales.length ? sales.map((s) => `<tr>
                <td>${UI.date(s.invoice_date)}</td>
                <td><a href="#/sales/invoices/${s.id}">${UI.esc(s.invoice_no)}</a>
                  <div class="small text-muted">${UI.esc(s.customer_name || '')}</div></td>
                <td class="text-end">${UI.qty(s.quantity)}</td>
              </tr>`).join('') : emptyRow(3, 'Not sold yet.')}</tbody>
            </table>
          </div>
        </div>

        <div class="card-soft p-4 mb-3">
          <h6 class="mb-3"><i class="bi bi-truck me-2"></i>Recent receipts</h6>
          <div class="table-responsive prod-detail-scroll-sm">
            <table class="table table-sm mb-0">
              <thead><tr><th>Date</th><th>GRN</th><th class="text-end">Qty</th></tr></thead>
              <tbody>${receipts.length ? receipts.map((r) => `<tr>
                <td>${UI.date(r.grn_date)}</td>
                <td><a href="#/purchases/receipts/${r.id}">${UI.esc(r.grn_no)}</a>
                  <div class="small text-muted">${UI.esc(r.supplier_name || r.location_name || '')}</div></td>
                <td class="text-end">${UI.qty(r.quantity)}</td>
              </tr>`).join('') : emptyRow(3, 'No goods receipts yet.')}</tbody>
            </table>
          </div>
        </div>

        ${(p.suppliers || []).length ? `<div class="card-soft p-4 mb-3">
          <h6 class="mb-3"><i class="bi bi-people me-2"></i>Suppliers</h6>
          <ul class="list-unstyled mb-0 prod-detail-list">
            ${(p.suppliers || []).map((s) => `<li>
              <a href="#/suppliers/${s.supplier_id}">${UI.esc(s.supplier_name)}</a>
              ${Number(s.is_preferred) ? '<span class="badge text-bg-success ms-1">Preferred</span>' : ''}
              <span class="text-muted small ms-2">${UI.money(s.last_cost)}</span>
            </li>`).join('')}
          </ul>
        </div>` : ''}
      </div>
    </div>`;

  document.getElementById('editP')?.addEventListener('click', () => {
    const pharmacy = String(location.hash || '').includes('#/medicines');
    Pages.productForm(p.id, { pharmacy });
  });
  document.getElementById('unarch')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({
      title: 'Restore product?',
      text: 'It will show in the catalogue again with its Size × Colour matrix, pictures and stock unchanged.',
      confirmText: 'Restore',
      success: 'Product restored',
      request: () => AppAPI.post('/products/' + id + '/restore', {}),
    });
    if (ok) ERP.route();
  });
  document.getElementById('arch')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({
      title: 'Archive product?',
      text: 'This product will be hidden from the catalog. Nothing is lost — open Products, set Status to Archived, and restore it any time.',
      confirmText: 'Archive',
      danger: true,
      success: 'Archived',
      request: () => AppAPI.del('/products/' + id),
    });
    if (ok) location.hash = '#/products';
  });
  // ---- Gallery: arrows, thumbnails, upload many, set primary, delete ------
  const galleryGo = bindGallery(document.getElementById('page'));

  document.querySelectorAll('[data-pick]').forEach((b) => {
    b.addEventListener('click', () => {
      const idx = images.findIndex((i) => String(i.id) === String(b.dataset.pick));
      if (idx >= 0) galleryGo?.(idx);
    });
  });

  document.querySelectorAll('[data-primary]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        await UI.withBusy(b, () => AppAPI.post('/products/' + id + '/images/' + b.dataset.primary + '/primary', {}));
        UI.toast('Main picture updated');
        ERP.route();
      } catch (error) {
        UI.error(error);
      }
    });
  });

  bindImageReorder(document.getElementById('page'), id);

  document.querySelectorAll('[data-del-img]').forEach((b) => {
    b.addEventListener('click', async () => {
      const ok = await UI.confirm('Delete this picture?', 'Delete picture', { confirmText: 'Delete', danger: true });
      if (!ok) return;
      try {
        await UI.withBusy(b, () => AppAPI.del('/products/' + id + '/images/' + b.dataset.delImg));
        UI.toast('Picture deleted');
        ERP.route();
      } catch (error) {
        UI.error(error);
      }
    });
  });

  document.getElementById('imgForm').onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById('prodImgInput');
    if (!input?.files?.length) {
      UI.toast('Choose at least one picture', 'error');
      return;
    }
    const fd = new FormData();
    [...input.files].forEach((f) => fd.append('images[]', f));
    const caption = e.target.querySelector('[name=alt_text]')?.value || '';
    if (caption) fd.append('alt_text', caption);
    const btn = e.target.querySelector('[type=submit]');
    try {
      await UI.withBusy(btn, async () => {
        await AppAPI.upload('/products/' + id + '/images', fd);
        UI.toast(input.files.length + ' picture' + (input.files.length === 1 ? '' : 's') + ' uploaded');
        ERP.route();
      });
    } catch { /* shown */ }
  };

  try {
    sessionStorage.setItem('erp_ledger_product', String(id));
  } catch { /* ignore */ }
};

Pages.productForm = async function (id, opts = {}) {
  const pharmacy = opts.pharmacy ?? (String(location.hash || '').includes('#/medicines'));
  const lookup = '?lookup=1';
  let cats = { data: { rows: [] } };
  let brands = { data: { rows: [] } };
  let units = { data: { rows: [] } };
  let taxes = { data: { rows: [] } };
  try {
    [cats, brands, units, taxes] = await Promise.all([
      AppAPI.get('/categories' + lookup),
      AppAPI.get('/brands' + lookup),
      AppAPI.get('/units' + lookup),
      AppAPI.get('/taxes' + lookup),
    ]);
  } catch (err) {
    UI.error(err);
    return;
  }
  const p = id ? (await AppAPI.get('/products/' + id)).data : {};
  // Preferred supplier picklist (optional: a missing grant must not block the form).
  let supplierRows = [];
  try {
    supplierRows = UI.rowsFrom(await AppAPI.get('/lookups/suppliers'));
  } catch { /* optional */ }
  const supplierLinks = p.suppliers || [];
  const preferredSupplier = supplierLinks.find((s) => Number(s.is_preferred)) || supplierLinks[0] || null;
  const catRows = cats.data.rows || [];
  if (p.category_id && !catRows.some((c) => String(c.id) === String(p.category_id))) {
    try {
      const one = await AppAPI.get('/categories/' + p.category_id);
      if (one.data) catRows.unshift(one.data);
    } catch { /* keep list */ }
  }
  const title = pharmacy
    ? (id ? 'Edit medicine' : 'New medicine')
    : (id ? 'Edit product' : 'New product');
  const later = 'Optional — fill later';
  const variantCount = (p.variants || []).length;
  const unitRows = units.data.rows || [];
  const pieceUnit = unitRows.find((u) => String(u.code || '').toLowerCase() === 'pcs') || unitRows[0] || null;
  const pharmacyUnit = unitRows.find((u) => /bar|tab|strip|cap|amp/i.test(String(u.name || '') + String(u.code || '')))
    || pieceUnit;
  const unitValue = p.unit_id || (id ? '' : (pharmacy ? (pharmacyUnit?.id || '') : (pieceUnit?.id || '')));
  const trackBatchDefault = pharmacy ? true : (p.track_batch == 1);
  const lotBatchVal = p.batch_number || '';
  const lotExpiryVal = p.expiry_date ? String(p.expiry_date).slice(0, 10) : '';
  const el = await UI.modalForm(title, `
    <div class="prod-form">
      <section class="prod-form-sec">
        <h6>Basic</h6>
        <div class="row g-2">
          <div class="col-md-4"><label class="form-label">Type</label>
            <select name="product_type" class="form-select lookup-skip">${['stock', 'service', 'bundle'].map((t) => `<option value="${t}" ${String(p.product_type || 'stock') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="col-md-4"><label class="form-label">SKU</label>
            <input name="sku" id="pfSku" class="form-control" value="${UI.esc(p.sku || '')}" ${id ? 'readonly' : ''} placeholder="${id ? '' : 'Auto if left empty'}"></div>
          <div class="col-md-4"><label class="form-label">Barcode</label>
            <input name="barcode" id="pfBarcode" class="form-control" value="${UI.esc(p.barcode || '')}" placeholder="${later}">
            <div class="form-text" id="pfBarcodeHint">Left blank → generated from the SKU.</div></div>
          <div class="col-12"><label class="form-label">${pharmacy ? 'Medicine name' : 'Product name'}</label>
            <input name="name" class="form-control" required value="${UI.esc(p.name || '')}" placeholder="${pharmacy ? 'Amoxicillin 500mg' : 'Men T-Shirt'}" autocomplete="off">
            <div id="dupNameWarn" class="alert alert-warning py-2 px-3 mt-2 mb-0 d-none" role="alert"></div></div>
          <div class="col-md-6"><label class="form-label">Category</label>
            <select name="category_id" class="form-select" data-lookup="category">${UI.selectOptions(catRows, 'id', 'name', p.category_id)}</select></div>
          ${pharmacy ? `<div class="col-md-6"><label class="form-label">Brand</label>
            <select name="brand_id" class="form-select" data-lookup="brand">${UI.selectOptions(brands.data.rows || [], 'id', 'name', p.brand_id)}</select></div>` : ''}
          <div class="col-md-6"><label class="form-label">Unit</label>
            <select name="unit_id" class="form-select" required data-lookup="unit">${UI.selectOptions(unitRows, 'id', 'name', unitValue)}</select></div>
          <div class="col-12"><label class="form-label">Description</label>
            <textarea name="description" class="form-control" rows="2" placeholder="${later}">${UI.esc(p.description || '')}</textarea></div>
        </div>
      </section>
      ${pharmacy ? '' : `<section class="prod-form-sec">
        <h6>Clothing</h6>
        <div class="row g-2">
          <div class="col-md-3"><label class="form-label">Item type</label>
            <select name="variant_mode" class="form-select lookup-skip">
              <option value="none" ${String(p.variant_mode || 'none') === 'none' ? 'selected' : ''}>Simple (no variants)</option>
              <option value="size" ${p.variant_mode === 'size' ? 'selected' : ''}>Size only</option>
              <option value="color" ${p.variant_mode === 'color' ? 'selected' : ''}>Colour only</option>
              <option value="size_color" ${p.variant_mode === 'size_color' ? 'selected' : ''}>Size + Colour</option>
            </select>
            <div class="form-text">Drives the Size / Colour matrix.</div></div>
          <div class="col-md-3"><label class="form-label">Gender</label>
            <select name="gender" class="form-select lookup-skip">
              ${['unisex', 'men', 'women', 'boys', 'girls', 'kids', 'baby'].map((g) => `<option value="${g}" ${String(p.gender || 'unisex') === g ? 'selected' : ''}>${g}</option>`).join('')}
            </select></div>
          <div class="col-md-3"><label class="form-label">Season</label>
            <input name="season" class="form-control" value="${UI.esc(p.season || '')}" placeholder="Summer / Winter"></div>
          <div class="col-md-3"><label class="form-label">Material</label>
            <input name="material" class="form-control" value="${UI.esc(p.material || '')}" placeholder="Cotton 100%"></div>
          <div class="col-12">
            <div class="variant-hint">
              <i class="bi ${DT.icon('variant')}"></i>
              <div>
                <strong>${variantCount} size / colour variant${variantCount === 1 ? '' : 's'}</strong>
                <span>Set the axes above, save, then open <em>Size &amp; colour</em> to build the SKU matrix.</span>
              </div>
              ${id ? `<a class="btn btn-outline-secondary btn-sm" href="#/variants/product/${id}">Open matrix</a>` : ''}
            </div>
          </div>
        </div>
      </section>`}
      <section class="prod-form-sec">
        <h6>Pictures</h6>
        <div class="row g-2">
          <div class="col-12">
            <label class="form-label">Add pictures</label>
            <input type="file" name="images" id="pfImages" multiple
              accept="image/png,image/jpeg,image/webp,image/gif" class="form-control">
            <div class="form-text">
              JPG, PNG, WEBP or GIF — pick several at once. They are uploaded when you save.
              ${id ? 'You can also manage them on the product page.' : 'For a new product they are attached right after it is created.'}
            </div>
            <div class="pf-pics" id="pfPicPreview"></div>
          </div>
        </div>
      </section>
      <section class="prod-form-sec">
        <h6>Pricing</h6>
        <div class="row g-2">
          <div class="col-md-4"><label class="form-label">Cost price</label>
            <input name="cost_price" class="form-control" type="number" min="0" step="0.01" value="${p.cost_price || ''}" placeholder="0.00">
            <div class="form-text">${id ? 'Changing cost updates stock average cost across all stores.' : later}${Number(p.avg_cost) > 0 ? ' Stock avg ' + UI.money(p.avg_cost) + '.' : ''}</div></div>
          <div class="col-md-4"><label class="form-label">Sale price</label>
            <input name="sale_price" class="form-control" type="number" min="0" step="0.01" value="${Number(p.sale_price) > 0 ? p.sale_price : ''}" placeholder="0.00">
            <div class="form-text">Leave empty for now. If set, cannot be below cost.</div></div>
          <div class="col-md-6"><label class="form-label">Tax</label>
            <select name="tax_id" class="form-select">${UI.selectOptions(taxes.data.rows, 'id', 'name', p.tax_id)}</select></div>
          <div class="col-md-6"><label class="form-label">Status</label>
            <select name="status" class="form-select lookup-skip">
              <option value="active" ${p.status !== 'inactive' ? 'selected' : ''}>active</option>
              <option value="inactive" ${p.status === 'inactive' ? 'selected' : ''}>inactive</option>
            </select></div>
        </div>
      </section>
      <section class="prod-form-sec">
        <h6>Inventory</h6>
        <div class="row g-2">
          ${id ? '' : `<div class="col-md-4"><label class="form-label">Opening qty</label>
            <input name="opening_qty" id="pfOpeningQty" class="form-control" type="number" min="0" step="any" placeholder="0">
            <div class="form-text">Leave 0 if stock will come from purchase / GRN.</div></div>`}
          ${id && pharmacy ? `<div class="col-md-4"><label class="form-label">Add stock qty</label>
            <input name="receive_qty" id="pfReceiveQty" class="form-control" type="number" min="0" step="any" placeholder="0">
            <div class="form-text">Optional — receive into current store with batch below.</div></div>` : ''}
          <div class="col-md-4"><label class="form-label">Supplier</label>
            <select name="supplier_id" id="pfSupplier" class="form-select lookup-skip">
              <option value="">— None —</option>
              ${supplierRows.map((s) => `<option value="${s.id}" ${preferredSupplier && String(preferredSupplier.supplier_id) === String(s.id) ? 'selected' : ''}>${UI.esc(s.name || '')}</option>`).join('')}
            </select>
            <div class="form-text">Shown in the products list and used when reordering.</div></div>
          <div class="col-md-4"><label class="form-label">Min qty</label>
            <input name="min_qty" class="form-control" type="number" min="0" step="any" value="${p.min_qty || ''}" placeholder="0"></div>
          <div class="col-md-4"><label class="form-label">Max qty</label>
            <input name="max_qty" class="form-control" type="number" min="0" step="any" value="${p.max_qty || ''}" placeholder="0"></div>
          <div class="col-md-4"><label class="form-label">Reorder qty</label>
            <input name="reorder_qty" class="form-control" type="number" min="0" step="any" value="${p.reorder_qty || ''}" placeholder="0"></div>
          ${pharmacy ? `<div class="col-12"><div class="row g-2 pf-lot-fields" id="pfLotFields">
          <div class="col-md-4 d-flex align-items-end"><label class="form-check mb-2">
              <input type="checkbox" class="form-check-input" id="pfTrackBatch" name="track_batch" value="1" ${trackBatchDefault ? 'checked' : ''}> Track batch &amp; expiry</label></div>
            <div class="col-md-4"><label class="form-label">Batch no</label>
              <input name="batch_no" id="pfBatchNo" class="form-control" value="${UI.esc(lotBatchVal)}" placeholder="Optional"></div>
            <div class="col-md-4"><label class="form-label">Expiry date</label>
              <input name="expiry_date" id="pfExpiry" class="form-control" type="date" value="${UI.esc(lotExpiryVal)}">
              <div class="form-text">Shown on Medicines list (FEFO). Required when adding stock.</div></div>
          </div></div>` : `<div class="col-md-4 d-flex align-items-end"><label class="form-check mb-2">
            <input type="checkbox" class="form-check-input" name="track_serial" value="1" ${p.track_serial == 1 ? 'checked' : ''}> Track serial numbers</label></div>`}
        </div>
      </section>
    </div>`, async (data) => {
    // The Pictures field is a file input — never send it as JSON.
    delete data.images;
    data.track_batch = data.track_batch ? 1 : 0;
    data.track_serial = pharmacy ? 0 : (data.track_serial ? 1 : 0);
    data.product_type = data.product_type || 'stock';
    data.variant_mode = pharmacy ? 'none' : (data.variant_mode || 'none');
    data.gender = data.gender || 'unisex';
    const openQty = Number(data.opening_qty || 0);
    const recvQty = Number(data.receive_qty || 0);
    if (pharmacy && data.track_batch && ((openQty > 0 && !id) || recvQty > 0) && !data.expiry_date) {
      throw new Error('Expiry date is required when adding stock for batch-tracked medicines.');
    }
    if (!data.batch_no) data.batch_no = '';
    if (!data.expiry_date) data.expiry_date = '';
    // Preferred supplier: keep every existing link, only move the preferred flag.
    const supplierId = Number(data.supplier_id || 0);
    delete data.supplier_id;
    if (supplierId || supplierLinks.length) {
      const links = supplierLinks.map((s) => ({
        supplier_id: Number(s.supplier_id),
        supplier_sku: s.supplier_sku || null,
        lead_time_days: s.lead_time_days || null,
        last_cost: s.last_cost != null ? Number(s.last_cost) : null,
        is_preferred: Number(s.supplier_id) === supplierId ? 1 : 0,
      }));
      if (supplierId && !links.some((l) => l.supplier_id === supplierId)) {
        links.unshift({ supplier_id: supplierId, is_preferred: 1 });
      }
      data.suppliers = links;
    }
    if (!String(data.name || '').trim()) throw new Error('Product name is required');
    if (!id) {
      const dupBox = el.querySelector('#dupNameWarn');
      if (dupBox && !dupBox.classList.contains('d-none') && dupBox.dataset.duplicate === '1') {
        throw new Error('This product name already exists. Open the existing product or use a different name.');
      }
    }
    if (!data.unit_id) throw new Error('Select a unit');
    if (id && !String(data.sku || '').trim()) data.sku = p.sku;
    if (!id && !String(data.sku || '').trim()) delete data.sku;
    ['category_id', 'brand_id', 'tax_id', 'barcode', 'description', 'season', 'material'].forEach((k) => {
      if (data[k] == null) data[k] = '';
    });
    ['cost_price', 'sale_price', 'wholesale_price', 'min_qty', 'max_qty', 'reorder_qty', 'opening_qty', 'receive_qty'].forEach((k) => {
      if (data[k] === '' || data[k] == null) data[k] = 0;
    });
    const cost = Number(data.cost_price || 0);
    const sale = Number(data.sale_price || 0);
    const floor = Math.max(cost, Number(p.avg_cost || 0), Number(p.min_sell_price || 0));
    if (sale > 0 && sale + 0.0001 < floor) {
      throw new Error('Sale price cannot be below cost (' + UI.money(floor) + ')');
    }
    const oldCost = Number(p.cost_price || 0);
    if (id && Math.abs(cost - oldCost) > 0.00005) {
      const ok = await UI.confirm(
        `Cost will change from ${UI.money(oldCost)} to ${UI.money(cost)}. This also updates stock average cost across all stores.`,
        'Confirm cost price change',
        { confirmText: 'Yes', cancelText: 'No' }
      );
      if (!ok) throw new Error('Cost change cancelled');
    }
    const res = id
      ? await AppAPI.put('/products/' + id, data)
      : await AppAPI.post('/products', data);
    const savedId = id || res.data?.id;
    UI.toast('Saved');
    // Pictures chosen in the form are attached now that we have an id.
    await uploadFormPictures(el, savedId);
    // A garment with axes but no matrix yet goes straight to the matrix editor.
    if (!pharmacy && data.variant_mode !== 'none' && savedId && variantCount === 0) {
      location.hash = '#/variants/product/' + savedId;
      return;
    }
    if (pharmacy && savedId) {
      location.hash = '#/medicines/' + savedId;
      return ERP.route();
    }
    ERP.route();
  }, { size: 'modal-lg', submitText: id ? 'Save' : (pharmacy ? 'Create medicine' : 'Create product'), busyText: 'Saving...' });

  if (pharmacy) {
    const syncLot = () => {
      const on = el.querySelector('#pfTrackBatch')?.checked;
      el.querySelectorAll('#pfLotFields input:not(#pfTrackBatch)').forEach((inp) => {
        if (inp.id === 'pfBatchNo' || inp.id === 'pfExpiry') inp.disabled = !on;
      });
    };
    el.querySelector('#pfTrackBatch')?.addEventListener('change', syncLot);
    syncLot();
  }

  bindDuplicateNameWarn(el, {
    ignoreId: id,
    kind: 'product',
  });
  bindSkuBarcodeHint(el);
  bindPicturePreview(el);
};

/**
 * Drag & drop ordering for the product picture list.
 *
 * Uses the native HTML5 drag events — no library. The rows move live while
 * dragging so the new order is visible immediately, then the order is saved
 * with POST /products/{id}/images/reorder. The server also makes the first
 * picture the main one, so position 1 is always the picture customers see.
 */
function bindImageReorder(scope, productId) {
  const list = scope?.querySelector('#prodImgList');
  if (!list) return;

  let dragEl = null;
  let moved = false;

  const renumber = () => {
    [...list.querySelectorAll('li[data-img]')].forEach((li, i) => {
      li.dataset.order = String(i);
      const no = li.querySelector('.prod-img-no');
      if (no) no.textContent = String(i + 1);
      li.classList.toggle('is-first', i === 0);
    });
  };

  list.addEventListener('dragstart', (e) => {
    const li = e.target.closest('li[data-img]');
    if (!li) return;
    dragEl = li;
    moved = false;
    li.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', li.dataset.img); } catch { /* ignore */ }
  });

  list.addEventListener('dragover', (e) => {
    if (!dragEl) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const over = e.target.closest('li[data-img]');
    if (!over || over === dragEl) return;
    const rect = over.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    list.insertBefore(dragEl, before ? over : over.nextSibling);
    moved = true;
    renumber();
  });

  list.addEventListener('drop', (e) => {
    if (dragEl) e.preventDefault();
  });

  list.addEventListener('dragend', async () => {
    if (!dragEl) return;
    dragEl.classList.remove('is-dragging');
    dragEl = null;
    if (!moved) {
      renumber();
      return;
    }
    const ids = [...list.querySelectorAll('li[data-img]')].map((li) => Number(li.dataset.img));
    try {
      await AppAPI.post('/products/' + productId + '/images/reorder', { ids });
      UI.toast('Picture order saved');
    } catch (error) {
      UI.error(error);
    }
    // Reload so the main badge and the gallery follow the new order.
    ERP.route();
  });

  renumber();
}

/**
 * Live thumbnails for the Pictures field, and the upload that runs once the
 * product exists (so a picture can be chosen before the first save).
 */
function bindPicturePreview(el) {
  const input = el?.querySelector('#pfImages');
  const box = el?.querySelector('#pfPicPreview');
  if (!input || !box) return;
  input.addEventListener('change', () => {
    const files = [...(input.files || [])];
    box.innerHTML = files.length
      ? files.map((f) => `<figure class="pf-pic">
          <img src="${URL.createObjectURL(f)}" alt="">
          <figcaption>${UI.esc(f.name.length > 18 ? f.name.slice(0, 16) + '…' : f.name)}</figcaption>
        </figure>`).join('')
      : '';
    if (files.length) {
      box.insertAdjacentHTML('afterbegin',
        `<div class="pf-pic-note">${files.length} picture${files.length === 1 ? '' : 's'} ready — saved with the product.</div>`);
    }
  });
}

/** Upload the files chosen in the product form. */
async function uploadFormPictures(el, productId) {
  const input = el?.querySelector('#pfImages');
  const files = [...(input?.files || [])];
  if (!productId || !files.length) return;
  const fd = new FormData();
  files.forEach((f) => fd.append('images[]', f));
  try {
    await AppAPI.upload('/products/' + productId + '/images', fd);
    UI.toast(files.length + ' picture' + (files.length === 1 ? '' : 's') + ' added');
  } catch (error) {
    UI.error(error);
  }
}

/**
 * Show which barcode will be stored when the box is left empty — the server
 * derives one from the SKU so every product stays scannable.
 */
function bindSkuBarcodeHint(el) {
  const sku = el?.querySelector('#pfSku');
  const bar = el?.querySelector('#pfBarcode');
  const hint = el?.querySelector('#pfBarcodeHint');
  if (!sku || !bar || !hint) return;

  const paint = () => {
    const typed = String(sku.value || '').trim();
    const code = typed ? typed.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const own = String(bar.value || '').trim();
    if (own) {
      bar.placeholder = 'Optional — fill later';
      hint.textContent = 'Saved exactly as typed.';
      return;
    }
    bar.placeholder = code || 'Auto from SKU';
    hint.textContent = code
      ? `Left blank → ${code} will be used.`
      : 'Left blank → generated from the SKU.';
  };

  sku.addEventListener('input', paint);
  bar.addEventListener('input', paint);
  paint();
}

async function bindDuplicateNameWarn(el, { ignoreId, kind }) {
  const inp = el?.querySelector('[name="name"]');
  const box = el?.querySelector('#dupNameWarn');
  if (!inp || !box) return;
  let timer = 0;
  const check = async () => {
    const name = String(inp.value || '').trim();
    if (name.length < 2) {
      box.classList.add('d-none');
      box.innerHTML = '';
      return;
    }
    try {
      const q = new URLSearchParams({ name_eq: name, per_page: '8' });
      const rows = UI.rowsFrom(await AppAPI.get('/products?' + q.toString()))
        .filter((r) => String(r.id) !== String(ignoreId || ''));
      if (!rows.length) {
        box.classList.add('d-none');
        box.innerHTML = '';
        delete box.dataset.duplicate;
        return;
      }
      const list = rows.slice(0, 4).map((r) => `<strong>${UI.esc(r.name)}</strong>${r.sku ? ' · ' + UI.esc(r.sku) : ''}`).join(', ');
      box.dataset.duplicate = '1';
      box.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-1"></i>
        This ${kind} already exists (${list}). Change the name or open the existing record.`;
      box.classList.remove('d-none');
    } catch {
      box.classList.add('d-none');
    }
  };
  inp.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(check, 350);
  });
  inp.addEventListener('blur', check);
  if (inp.value) check();
}

async function crudForm(title, endpoint, fields, row = {}, opts = {}) {
  if (row.id) {
    try {
      const res = await AppAPI.get(endpoint + '/' + row.id);
      row = { ...row, ...(res.data || {}) };
    } catch (err) {
      console.warn('[crudForm] could not load record', endpoint, row.id, err);
    }
  }
  const cells = [];
  for (const f of fields) {
    const col = f.col || (f.type === 'textarea' ? '12' : '6');
    let control = '';
    let value = row[f.name] ?? '';
    if (f.input === 'number') value = UI.moneyInput(value || 0);
    if (f.type === 'select' && f.optionsFrom) {
      let rows = [];
      try { rows = ((await AppAPI.get(f.optionsFrom)).data.rows) || []; } catch { rows = []; }
      control = `<select name="${f.name}" class="form-select" ${f.required ? 'required' : ''}>${UI.selectOptions(rows, 'id', f.optionLabel || 'name', row[f.name], f.optionSub)}</select>`;
    } else if (f.type === 'select') {
      const optsHtml = (f.options || []).map((o) => {
        const v = Array.isArray(o) ? o[0] : o;
        const l = Array.isArray(o) ? o[1] : o;
        return `<option value="${UI.esc(v)}" ${String(row[f.name] || f.value || '') === String(v) ? 'selected' : ''}>${UI.esc(l)}</option>`;
      }).join('');
      control = `<select name="${f.name}" class="form-select lookup-skip" ${f.required ? 'required' : ''}>${optsHtml}</select>`;
    } else if (f.type === 'textarea') {
      const ph = f.placeholder ? ` placeholder="${UI.esc(f.placeholder)}"` : '';
      control = `<textarea name="${f.name}" class="form-control" rows="2"${ph}>${UI.esc(row[f.name] || '')}</textarea>`;
    } else {
      const ph = f.placeholder ? ` placeholder="${UI.esc(f.placeholder)}"` : '';
      control = `<input name="${f.name}" class="form-control" type="${f.input || 'text'}" ${f.input === 'number' ? 'step="0.01" min="0"' : ''} value="${UI.esc(value)}" ${f.required ? 'required' : ''}${ph}>`;
    }
    cells.push(`<div class="col-${col}"><label class="form-label">${f.label}</label>${control}</div>`);
  }
  const size = opts.size || (fields.length <= 3 ? 'erp-modal-sm' : fields.length <= 6 ? 'modal-md' : 'modal-lg');
  await UI.modalForm((row.id ? 'Edit ' : 'New ') + title, `<div class="row g-2">${cells.join('')}</div>`, async (data) => {
    if (data.credit_limit === '') data.credit_limit = 0;
    if (data.opening_balance === '') data.opening_balance = 0;
    if (!data.status) data.status = 'active';
    if (row.id) await AppAPI.put(endpoint + '/' + row.id, data);
    else await AppAPI.post(endpoint, data);
    UI.toast('Saved'); ERP.route();
  }, { size, model: row });
}

function partyFields() {
  return [
    { name: 'name', label: 'Name', required: true },
    { name: 'phone', label: 'Phone' },
    { name: 'email', label: 'Email', input: 'email' },
    { name: 'city', label: 'City' },
    { name: 'credit_limit', label: 'Credit limit', input: 'number' },
    { name: 'opening_balance', label: 'Opening balance', input: 'number' },
    { name: 'payment_term_id', label: 'Payment term', type: 'select', optionsFrom: '/lookups/payment-terms', optionSub: 'days' },
    { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive']] },
    { name: 'address', label: 'Address', type: 'textarea' },
  ];
}

async function simpleCrud(title, endpoint, fields, cols, perm, opts = {}) {
  const createPerm = opts.createPerm || perm;
  const updatePerm = opts.updatePerm || perm;
  const canCreate = ERP.can(createPerm);
  const canUpdate = ERP.can(updatePerm);
  const openForm = (row = {}) => crudForm(title.replace(/s$/, ''), endpoint, fields, row);
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title,
      subtitle: opts.subtitle || '',
      actions: canCreate ? `<button class="btn btn-primary btn-sm" id="n"><i class="bi bi-plus-lg"></i> New</button>` : '',
    })}
    <div class="table-shell"><table id="crudTable" class="table table-hover w-100"></table></div>`;
  document.getElementById('n')?.addEventListener('click', () => openForm({}));
  DT.server('#crudTable', {
    url: endpoint,
    buttons: true,
    columns: [
      ...cols.map((c) => ({ title: c[0], data: null, defaultContent: '', render: (_, __, r) => c[1](r) })),
      DT.actionCol((r) => DT.rowActions(r, [
        canUpdate ? { act: 'edit', title: 'Edit', icon: DT.icon('edit') } : null,
      ].filter(Boolean))),
    ],
    on: {
      async edit(row) {
        const full = (await AppAPI.get(endpoint + '/' + row.id)).data;
        openForm(full);
      },
    },
  });
}

Pages.customers = async function (parts) {
  const routeToken = ERP.pageToken();
  if (!parts[0]) {
    location.hash = '#/patients';
    return;
  }
  if (parts[0]) {
    const c = (await AppAPI.get('/customers/' + parts[0])).data;
    // Patient account fetched: stop if another page opened meanwhile.
    if (!ERP.isActiveRoute('customers', routeToken)) return;
    const patientTitle = UI.patientDisplayName(c);
    const canUpdate = ERP.can('customers.update') || ERP.can('customers.manage');
    const invoices = c.invoices || [];
    const payments = c.payments || [];
    const orders = c.orders || [];
    const returns = c.returns || [];
    const ledger = c.ledger || [];
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: UI.esc(patientTitle),
        subtitle: [UI.isWalkInParty(c) ? UI.WALK_IN_PATIENT : UI.REGISTERED_PATIENT, c.code, c.city, c.status].filter(Boolean).join(' · '),
        back: '#/patients',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/reports/customer_statement?customer_id=${c.id}&from=${isoMonthStart()}&to=${isoToday()}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'))
            ? `<button type="button" class="btn btn-sm btn-success" id="payCust"><i class="bi bi-cash-coin"></i> Record receipt</button>`
            : '',
          canUpdate && !UI.isWalkInParty(c) ? '<button type="button" class="btn btn-sm btn-primary" id="editCust"><i class="bi bi-pencil"></i> Update patient account</button>' : '',
        ].filter(Boolean).join(''),
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">
          <div class="card-soft p-4 h-100">
            <div class="profile-hero mb-3">
              <span class="user-avatar user-avatar-fallback">${UI.esc(UI.initials(patientTitle))}</span>
              <div>
                <h2 class="h5 mb-1">${UI.esc(patientTitle)}</h2>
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
          </div>
        </div>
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
        <div class="col-lg-7">
          <div class="card-soft p-3 mb-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="mb-0">Account statement</h6>
              <a class="btn btn-sm btn-outline-secondary" href="#/reports/customer_statement?customer_id=${c.id}&from=${isoMonthStart()}&to=${isoToday()}">Open report</a>
            </div>
            <div class="table-shell"><table id="custLedger" class="table table-sm table-hover w-100">
              <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th class="text-end">Debit</th><th class="text-end">Credit</th></tr></thead>
              <tbody>${ledger.length ? ledger.map((l) => `<tr>
                <td data-order="${UI.esc(l.date || '')}">${UI.date(l.date || '')}</td>
                <td>${UI.esc(l.type)}</td>
                <td>${l.href ? UI.idLink(l.ref, { href: l.href }) : UI.idLink(l.ref)}</td>
                <td class="text-end" data-order="${Number(l.debit) || 0}">${Number(l.debit) ? UI.money(l.debit) : '—'}</td>
                <td class="text-end" data-order="${Number(l.credit) || 0}">${Number(l.credit) ? UI.money(l.credit) : '—'}</td>
              </tr>`).join('') : ''}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3">
            <h6 class="mb-2">Sales invoices</h6>
            <div class="table-shell"><table id="custInvoices" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th><th class="text-end">Paid</th><th class="text-end">Due</th><th class="text-end">Action</th></tr></thead>
              <tbody>${invoices.map((i) => {
                const due = Number(i.total_amount || 0) - Number(i.paid_amount || 0);
                const canPay = due > 0.0001 && ['posted', 'partial', 'unpaid'].includes(String(i.status || '').toLowerCase());
                return `<tr>
                <td>${UI.idLink(i.invoice_no, { href: '#/sales/invoices/' + i.id })}</td>
                <td data-order="${UI.esc(i.invoice_date || '')}">${UI.date(i.invoice_date || '')}</td>
                <td>${DT.moneyStatus(i.status, i)}</td>
                <td class="text-end" data-order="${Number(i.total_amount) || 0}">${UI.money(i.total_amount)}</td>
                <td class="text-end" data-order="${Number(i.paid_amount) || 0}">${UI.money(i.paid_amount)}</td>
                <td class="text-end" data-order="${due}">${UI.money(due)}</td>
                <td class="text-end">${canPay ? `<button type="button" class="btn btn-sm btn-outline-success" data-pay-inv="${i.id}" data-due="${UI.esc(due)}">Pay</button>` : '—'}</td>
              </tr>`;
              }).join('')}</tbody>
            </table></div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card-soft p-3 mb-3">
            <h6 class="mb-2">Payments</h6>
            <div class="table-shell"><table id="custPayments" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Method</th><th class="text-end">Amount</th></tr></thead>
              <tbody>${payments.map((p) => `<tr><td>${UI.idLink(p.payment_no, { href: '#/accounting/payments' })}</td><td data-order="${UI.esc(p.payment_date || '')}">${UI.date(p.payment_date || '')}</td><td>${UI.esc(p.method_name || p.status || '')}</td><td class="text-end" data-order="${Number(p.amount) || 0}">${UI.money(p.amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3 mb-3">
            <h6 class="mb-2">Sales orders</h6>
            <div class="table-shell"><table id="custOrders" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th></tr></thead>
              <tbody>${orders.map((o) => `<tr><td>${UI.idLink(o.so_no, { href: '#/sales/orders/' + o.id })}</td><td data-order="${UI.esc(o.so_date || '')}">${UI.date(o.so_date || '')}</td><td>${UI.badge(o.status)}</td><td class="text-end" data-order="${Number(o.total_amount) || 0}">${UI.money(o.total_amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3">
            <h6 class="mb-2">Returns</h6>
            <div class="table-shell"><table id="custReturns" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th></tr></thead>
              <tbody>${returns.map((r) => `<tr><td>${UI.idLink(r.return_no, { href: '#/sales/returns/' + r.id })}</td><td data-order="${UI.esc(r.return_date || '')}">${UI.date(r.return_date || '')}</td><td>${UI.badge(r.status)}</td><td class="text-end" data-order="${Number(r.total_amount) || 0}">${UI.money(r.total_amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
        </div>
      </div>`;
    partyEnhanceTables(['#custLedger', '#custInvoices', '#custPayments', '#custOrders', '#custReturns']);
    const openBusy = (btn, fn) => UI.withBusy(btn, fn, { busyText: 'Opening...' }).catch(() => {});
    document.getElementById('editCust')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => crudForm('Patient account', '/customers', partyFields(), c));
    });
    document.getElementById('payCust')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => {
        if (typeof Pages.recordPayment !== 'function') {
          throw new Error('Payment form is not loaded. Refresh the page.');
        }
        return Pages.recordPayment({
          party_type: 'customer',
          customer_id: c.id,
          customer_name: c.name,
          amount: Number(c.open_total || c.current_balance || 0) > 0 ? Number(c.open_total || c.current_balance) : undefined,
        });
      });
    });
    document.querySelectorAll('[data-pay-inv]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        openBusy(e.currentTarget, () => {
          if (typeof Pages.recordPayment !== 'function') {
            throw new Error('Payment form is not loaded. Refresh the page.');
          }
          return Pages.recordPayment({
            party_type: 'customer',
            customer_id: c.id,
            customer_name: c.name,
            invoice_id: btn.dataset.payInv,
            amount: Number(btn.dataset.due || 0) || undefined,
          });
        });
      });
    });
    return;
  }
  location.hash = '#/patients';
};

Pages.suppliers = async function (parts) {
  const routeToken = ERP.pageToken();
  if (parts[0]) {
    const c = (await AppAPI.get('/suppliers/' + parts[0])).data;
    // Supplier account fetched: stop if another page opened meanwhile.
    if (!ERP.isActiveRoute('suppliers', routeToken)) return;
    const canUpdate = ERP.can('suppliers.update') || ERP.can('suppliers.manage');
    const invoices = c.invoices || [];
    const payments = c.payments || [];
    const orders = c.orders || [];
    const receipts = c.receipts || [];
    const returns = c.returns || [];
    const products = c.products || [];
    const ledger = c.ledger || [];
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: UI.esc(c.name),
        subtitle: [c.code, c.city, c.status].filter(Boolean).join(' · '),
        back: '#/suppliers',
        actions: [
          `<a class="btn btn-sm btn-outline-primary" href="#/reports/supplier_statement?supplier_id=${c.id}&from=${isoMonthStart()}&to=${isoToday()}"><i class="bi bi-file-earmark-text"></i> Full statement</a>`,
          (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'))
            ? `<button type="button" class="btn btn-sm btn-success" id="paySup"><i class="bi bi-cash-coin"></i> Pay supplier</button>`
            : '',
          canUpdate ? '<button type="button" class="btn btn-sm btn-primary" id="editSup"><i class="bi bi-pencil"></i> Update supplier</button>' : '',
        ].filter(Boolean).join(''),
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-4">
          <div class="card-soft p-4 h-100">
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
          </div>
        </div>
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
        <div class="col-lg-7">
          <div class="card-soft p-3 mb-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="mb-0">Account statement</h6>
              <a class="btn btn-sm btn-outline-secondary" href="#/reports/supplier_statement?supplier_id=${c.id}&from=${isoMonthStart()}&to=${isoToday()}">Open report</a>
            </div>
            <div class="table-shell"><table id="supLedger" class="table table-sm table-hover w-100">
              <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th class="text-end">Debit</th><th class="text-end">Credit</th></tr></thead>
              <tbody>${ledger.length ? ledger.map((l) => `<tr>
                <td data-order="${UI.esc(l.date || '')}">${UI.date(l.date || '')}</td>
                <td>${UI.esc(l.type)}</td>
                <td>${l.href ? UI.idLink(l.ref, { href: l.href }) : UI.idLink(l.ref)}</td>
                <td class="text-end" data-order="${Number(l.debit) || 0}">${Number(l.debit) ? UI.money(l.debit) : '—'}</td>
                <td class="text-end" data-order="${Number(l.credit) || 0}">${Number(l.credit) ? UI.money(l.credit) : '—'}</td>
              </tr>`).join('') : ''}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3">
            <h6 class="mb-2">Purchase invoices</h6>
            <div class="table-shell"><table id="supInvoices" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th><th class="text-end">Paid</th><th class="text-end">Due</th></tr></thead>
              <tbody>${invoices.map((i) => {
                const isVoid = String(i.status || '').toLowerCase() === 'void';
                const due = isVoid ? 0 : Math.max(0, Number(i.total_amount || 0) - Number(i.paid_amount || 0));
                return `<tr>
                <td>${UI.idLink(i.invoice_no, { href: '#/purchases/invoices/' + i.id })}</td>
                <td data-order="${UI.esc(i.invoice_date || '')}">${UI.date(i.invoice_date || '')}</td>
                <td>${DT.moneyStatus(i.status, i)}</td>
                <td class="text-end" data-order="${Number(i.total_amount) || 0}">${UI.money(i.total_amount)}</td>
                <td class="text-end" data-order="${Number(i.paid_amount) || 0}">${UI.money(i.paid_amount)}</td>
                <td class="text-end" data-order="${due}">${UI.money(due)}</td>
              </tr>`;
              }).join('')}</tbody>
            </table></div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card-soft p-3 mb-3">
            <h6 class="mb-2">Payments</h6>
            <div class="table-shell"><table id="supPayments" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Method</th><th class="text-end">Amount</th></tr></thead>
              <tbody>${payments.map((p) => `<tr><td>${UI.idLink(p.payment_no, { href: '#/accounting/payments' })}</td><td data-order="${UI.esc(p.payment_date || '')}">${UI.date(p.payment_date || '')}</td><td>${UI.esc(p.method_name || p.status || '')}</td><td class="text-end" data-order="${Number(p.amount) || 0}">${UI.money(p.amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3 mb-3">
            <h6 class="mb-2">Purchase orders</h6>
            <div class="table-shell"><table id="supOrders" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th></tr></thead>
              <tbody>${orders.map((o) => `<tr><td>${UI.idLink(o.po_no, { href: '#/purchases/orders/' + o.id })}</td><td data-order="${UI.esc(o.po_date || '')}">${UI.date(o.po_date || '')}</td><td>${UI.badge(o.status)}</td><td class="text-end" data-order="${Number(o.total_amount) || 0}">${UI.money(o.total_amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3 mb-3">
            <h6 class="mb-2">Goods receipts</h6>
            <div class="table-shell"><table id="supReceipts" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>${receipts.map((r) => `<tr><td>${UI.idLink(r.grn_no, { href: '#/purchases/receipts/' + r.id })}</td><td data-order="${UI.esc(r.grn_date || '')}">${UI.date(r.grn_date || '')}</td><td>${UI.badge(r.status)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          <div class="card-soft p-3">
            <h6 class="mb-2">Returns</h6>
            <div class="table-shell"><table id="supReturns" class="table table-sm table-hover w-100">
              <thead><tr><th>No</th><th>Date</th><th>Status</th><th class="text-end">Total</th></tr></thead>
              <tbody>${returns.map((r) => `<tr><td>${UI.idLink(r.return_no, { href: '#/purchases/returns/' + r.id })}</td><td data-order="${UI.esc(r.return_date || '')}">${UI.date(r.return_date || '')}</td><td>${UI.badge(r.status)}</td><td class="text-end" data-order="${Number(r.total_amount) || 0}">${UI.money(r.total_amount)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
        </div>
        <div class="col-12">
          <div class="card-soft p-3">
            <h6 class="mb-2">Products from this supplier</h6>
            <div class="table-shell"><table id="supProducts" class="table table-sm table-hover w-100">
              <thead><tr><th>SKU</th><th>Product</th><th>Preferred</th><th class="text-end">Last cost</th></tr></thead>
              <tbody>${products.map((p) => `<tr><td>${UI.esc(p.sku || '')}</td><td><a href="#/products/${p.id}">${UI.esc(p.name)}</a></td><td>${Number(p.is_preferred) ? 'Yes' : '—'}</td><td class="text-end" data-order="${Number(p.last_cost) || 0}">${UI.money(p.last_cost)}</td></tr>`).join('')}</tbody>
            </table></div>
          </div>
        </div>
      </div>`;
    partyEnhanceTables(['#supLedger', '#supInvoices', '#supPayments', '#supOrders', '#supReceipts', '#supReturns', '#supProducts']);
    const openBusy = (btn, fn) => UI.withBusy(btn, fn, { busyText: 'Opening...' }).catch(() => {});
    document.getElementById('editSup')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => crudForm('supplier', '/suppliers', partyFields(), c));
    });
    document.getElementById('paySup')?.addEventListener('click', (e) => {
      openBusy(e.currentTarget, () => {
        if (typeof Pages.recordPayment !== 'function') {
          throw new Error('Payment form is not loaded. Refresh the page.');
        }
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

Pages.employees = async function () {
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Employees',
      subtitle: 'One register for every member of staff — what they practise, plus the login and role behind them',
      actions: ERP.can('employees.create') ? '<button type="button" class="btn btn-primary btn-sm" id="empNewBtn"><i class="bi bi-plus-lg"></i> New employee</button>' : '',
    })}
    <div class="table-shell"><table id="empTable" class="table table-hover w-100"></table></div>`;
  DT.server('#empTable', {
    url: '/employees',
    buttons: true,
    columns: [
      { title: 'No', data: 'employee_no', render: (v) => UI.idLink(v) },
      { title: 'Name', data: null, render: (_, __, e) => `${UI.esc(((e.first_name || '') + ' ' + (e.last_name || '')).trim())}${Number(e.is_clinician) ? '<i class="bi bi-clipboard-pulse text-primary ms-1" title="Clinical profile — sees patients"></i>' : ''}` },
      { title: 'Specialization', data: 'specialization_name', render: (v) => UI.esc(v || '—') },
      { title: 'Role', data: 'role_names', render: (v, _, e) => (v ? UI.esc(v) : `<span class="text-muted">${e.user_id ? 'No role' : 'No login'}</span>`) },
      { title: 'Email', data: 'email', render: (v) => UI.esc(v || '') },
      { title: 'Phone', data: 'phone', render: (v) => UI.esc(v || '') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      DT.actionCol((e) => DT.rowActions(e, [
        { act: 'edit', title: 'Edit', icon: DT.icon('edit'), class: 'btn-outline-secondary' },
        { act: 'delete', title: 'Archive', icon: DT.icon('delete'), class: 'btn-outline-danger' },
      ])),
    ],
    on: {
      edit: async (row) => { await Pages.employeeForm(row); },
      delete: async (row) => {
        const ok = await UI.confirm('Archive ' + ((row.first_name || '') + ' ' + (row.last_name || '')).trim() + '?', 'Archive employee', { confirmText: 'Archive', danger: true });
        if (!ok) return;
        await AppAPI.del('/employees/' + row.id);
        UI.toast('Employee archived');
        ERP.route();
      },
    },
  });
  setTimeout(() => {
    document.getElementById('empNewBtn')?.addEventListener('click', async (e) => {
      try {
        await UI.withBusy(e.currentTarget, () => Pages.employeeForm());
      } catch (err) {
        UI.error(err);
      }
    });
  }, 0);
};

Pages.employeeForm = async function (row = {}) {
  const canUsers = ERP.can('users.manage');
  const canRoles = ERP.can('roles.manage');
  const canDoctors = ERP.can('doctors.manage');
  const doctorFlow = !!row._doctorFlow;
  delete row._doctorFlow;
  const empId = row.id ?? row.employee_id;
  let full = { ...row };
  if (empId) {
    const res = await AppAPI.get('/employees/' + empId);
    full = { ...full, ...(res.data || {}), id: Number(empId) };
  }
  full.hire_date = UI.dateInputValue(full.hire_date);
  const lookupRows = (res) => {
    const d = res?.data;
    if (Array.isArray(d)) return d;
    return d?.rows || [];
  };
  const isEdit = !!full.id;
  const fetchLookup = (path, fallbackRows = []) => AppAPI.get(path)
    .catch(() => ({ data: { rows: fallbackRows } }));
  const [br, specs] = await Promise.all([
    fetchLookup('/branches?lookup=1', ERP.session?.branches || []),
    fetchLookup('/specializations?lookup=1'),
  ]);
  const branchRows = lookupRows(br).length ? lookupRows(br) : (ERP.session?.branches || []);
  const specRows = lookupRows(specs);
  let roles = [];
  if (canRoles) {
    try { roles = (await AppAPI.get('/roles')).data.roles || []; } catch { roles = []; }
  }
  const userRoles = (full.roles || []).map((r) => String(r.id));
  const defaultBranchId = full.branch_id || ERP.session?.context?.branch_id || branchRows[0]?.id || '';
  const branchField = ERP.isSingleSite?.()
    ? `<input type="hidden" name="branch_id" value="${UI.esc(String(defaultBranchId))}">`
    : `<div class="col-md-6"><label class="form-label">Branch</label><select name="branch_id" class="form-select">${UI.selectOptions(branchRows, 'id', 'name', defaultBranchId)}</select></div>`;
  const clinician = Number(full.is_clinician) === 1 || (doctorFlow && !full.id);
  if (doctorFlow && !full.id) full.is_clinician = 1;
  // Same username rule as the Users form: first.last, lower case.
  const suggested = loginSuggestion(full.first_name, full.last_name);
  const loginBlock = !canUsers ? `
    <div class="alert alert-light border small mb-0">
      ${full.user_id ? `Login: <code>${UI.esc(full.username || '')}</code>.` : 'No login behind this person yet.'}
      Creating logins, roles and privileges needs the <strong>Users</strong> privilege — ask an administrator.
    </div>` : `
    <div class="row g-2">
      <div class="col-md-6"><label class="form-label">Username</label>
        <input name="login_username" class="form-control" autocomplete="off" value="${UI.esc(full.username || suggested)}" placeholder="e.g. a.mohamed"></div>
      <div class="col-md-6"><label class="form-label">Role</label>
        ${canRoles && roles.length
          ? `<select name="login_role_id" class="form-select">${roleOptGroups(roles, userRoles)}</select>`
          : `<input class="form-control" value="${UI.esc(full.role_names || 'Manage roles to change this')}" readonly>`}
      </div>
      ${full.user_id ? `<div class="col-12"><div class="small text-muted">
        Login status: ${UI.badge(full.user_status || 'active')} · <a href="#/users">Open Users</a> to reset the password, see activity or edit privileges.
      </div></div>` : ''}
    </div>`;
  const clinicalBlock = canDoctors ? `
    <div class="doctor-form-section card-soft p-3">
      <div class="row g-3">
      <div class="col-12">
        <div class="form-check">
          <input class="form-check-input" type="checkbox" name="is_clinician" id="empClinician" value="1" ${clinician ? 'checked' : ''}>
            <label class="form-check-label" for="empClinician">Sees patients</label>
        </div>
      </div>
        <div class="col-md-6"><label class="form-label">License no</label><input name="license_no" class="form-control" value="${UI.esc(full.license_no || '')}" placeholder="Medical licence number"></div>
        <div class="col-md-6"><label class="form-label">Consultation fee</label><input name="consultation_fee" class="form-control" type="number" step="0.01" min="0" value="${UI.moneyInput(full.consultation_fee ?? 0)}" placeholder="0.00"></div>
        <div class="col-md-6"><label class="form-label">Monthly salary</label><input name="salary" class="form-control" type="number" step="0.01" min="0" value="${UI.moneyInput(full.salary ?? 0)}" placeholder="0.00"></div>
        <div class="col-md-6"><label class="form-label">Doctor no</label><input class="form-control" value="${UI.esc(full.doctor_no || 'Assigned on save')}" readonly></div>
      </div>
    </div>` : `
    <div class="alert alert-light border small mb-0">
      ${full.is_clinician ? 'This person has a clinical profile. ' : ''}
      Clinical details (licence, consultation fee, "sees patients") need the <strong>doctors.manage</strong> privilege.
    </div>`;
  const formTitle = doctorFlow && !full.id
    ? 'New doctor'
    : (doctorFlow && full.id ? 'Edit doctor' : (full.id ? 'Edit employee' : 'New employee'));
  const formIntro = doctorFlow
    ? ''
    : `<div class="alert alert-light border small mb-3">One record per person. <strong>Specialization</strong> is what they practise and the role on their login decides what they may do — a doctor is simply a member of staff with a clinical profile and clinical privileges.</div>`;
  const modalEl = await UI.modalForm(formTitle, `
    ${formIntro}
    <div class="doctor-form-section card-soft p-3 mb-3">
    <h6 class="doctor-form-section-title"><i class="bi bi-person me-1"></i> Personal &amp; HR</h6>
    <div class="row g-3">
      ${full.id ? `<div class="col-md-6"><label class="form-label">Employee no</label><input name="employee_no" class="form-control" value="${UI.esc(full.employee_no || '')}" readonly></div>` : ''}
      <div class="col-md-6"><label class="form-label">First name</label><input name="first_name" class="form-control" value="${UI.esc(full.first_name || '')}" placeholder="e.g. Ahmed" required autocomplete="off"></div>
      <div class="col-md-6"><label class="form-label">Last name</label><input name="last_name" class="form-control" value="${UI.esc(full.last_name || '')}" placeholder="e.g. Mohamed" autocomplete="off"></div>
      <div id="dupEmployeeWarn" class="col-12 alert alert-warning py-2 px-3 mb-0 d-none" role="alert"></div>
      <div class="col-md-6"><label class="form-label">Email</label><input name="email" type="email" class="form-control" value="${UI.esc(full.email || '')}" placeholder="name@clinic.com" autocomplete="off"></div>
      <div class="col-md-6"><label class="form-label">Phone</label><input name="phone" class="form-control" value="${UI.esc(full.phone || '')}" placeholder="e.g. 0612345678" autocomplete="off"></div>
      ${branchField}
      <div class="col-md-6"><label class="form-label">Hire date</label><input name="hire_date" type="date" class="form-control" value="${UI.esc(full.hire_date || '')}" placeholder="dd/mm/yyyy"></div>
      <div class="col-md-6"><label class="form-label">Specialization</label>
        <div class="lookup-row">
          <select name="specialization_id" class="form-select" data-lookup="specialization">${UI.selectOptions(specRows, 'id', 'name', full.specialization_id, null, full.specialization_name)}</select>
          <button type="button" class="btn btn-outline-primary lookup-add lookup-add-icon" data-lookup="specialization" title="Add specialization"><i class="bi bi-plus-lg"></i></button>
        </div>
      </div>
      <div class="col-md-6"><label class="form-label">Status</label>
        <select name="status" class="form-select lookup-skip">
          ${[['active', 'Active'], ['inactive', 'Inactive'], ['terminated', 'Terminated']].map(([v, l]) =>
            `<option value="${v}" ${String(full.status || 'active') === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
    </div>
    </div>
    <h6 class="doctor-form-section-title mt-1 mb-2"><i class="bi bi-clipboard-pulse me-1"></i> Clinical profile</h6>
    ${clinicalBlock}
    <h6 class="doctor-form-section-title mt-3 mb-2"><i class="bi bi-person-badge me-1"></i> Login &amp; role</h6>
    <div class="doctor-form-section card-soft p-3">${loginBlock}</div>`, async (d, formEl) => {
    if (!d.first_name && !d.last_name) throw new Error('Enter a first or last name.');
    const dupBox = formEl?.querySelector('#dupEmployeeWarn') || document.getElementById('dupEmployeeWarn');
    if (dupBox) {
      // The probe is debounced: ask once more so the answer is about what is in
      // the form now, not about what was there half a second ago. On an edit it
      // ignores the row being edited, so a hit here is a different person.
      if (typeof modalEl?.dupCheck === 'function') {
        try { await modalEl.dupCheck(); } catch { /* the probe is best effort */ }
      }
      if (dupBox.dataset.duplicate === '1') {
        // The register already holds this person. Show who it is, keep the box on
        // screen and offer that record instead of letting Save do nothing visible.
        dupBox.classList.remove('d-none');
        dupBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
        formEl?.querySelector('[name="phone"]')?.focus?.();
        throw new Error(dupBox.dataset.duplicateMessage
          || 'This person is already in the staff register. Open that employee or change the name, email, or phone.');
      }
    }
    if (!d.branch_id) d.branch_id = ERP.session.context.branch_id;
    delete d.department_id;
    delete d.position_id;
    if (!d.status) d.status = 'active';
    if (!d.employee_no) delete d.employee_no;
    const username = String(d.login_username || '').trim();
    const roleId = String(d.login_role_id || '');
    delete d.login_username;
    delete d.login_role_id;
    // The login is a second write. Everything it needs is checked before the
    // person is saved: once the staff row exists, pressing Save again only hits
    // the duplicate guard.
    const roleIds = roleId ? (userRoles.includes(roleId) ? userRoles : [roleId]) : [];
    const creatingLogin = canUsers && username !== '' && !full.user_id;
    if (creatingLogin && canRoles && roles.length && !roleIds.length) {
      throw new Error('Pick a role for the new login, or clear the username to save this person without a login.');
    }
    // Clinical details only travel when this user may write them; the licence and
    // the fee stay on the profile when someone stops seeing patients.
    if (canDoctors) {
      const seesPatients = !!d.is_clinician;
      d.is_clinician = seesPatients ? 1 : 0;
      if (!seesPatients || d.consultation_fee === '') delete d.consultation_fee;
      if (!seesPatients) delete d.license_no;
    } else {
      delete d.is_clinician;
      delete d.license_no;
      delete d.consultation_fee;
      delete d.salary;
    }

    const saved = isEdit
      ? (await AppAPI.put('/employees/' + full.id, d)).data
      : (await AppAPI.post('/employees', d)).data;
    const savedId = Number(saved?.id || full.id || 0);
    if (savedId) {
      // The person is on file from here on. The duplicate probe has to ignore
      // this very row, otherwise it reports the record it just created with the
      // number that was just issued.
      full.id = savedId;
      if (typeof modalEl?.setDupIgnore === 'function') modalEl.setDupIgnore(savedId);
    }

    let newPassword = '';
    let loginIssue = '';
    if (canUsers && username) {
      // Keeping a role the person already has leaves their other roles alone;
      // picking a different one replaces them, exactly like the Users form.
      try {
        if (full.user_id) {
          const payload = {};
          if (username !== full.username) payload.username = username;
          if (roleIds.length && roleIds.join(',') !== userRoles.join(',')) payload.role_ids = roleIds;
          if (Object.keys(payload).length) await AppAPI.put('/users/' + full.user_id, payload);
        } else {
          const res = await AppAPI.post('/users', {
            employee_id: savedId || full.id,
            username,
            role_ids: roleIds,
            branch_ids: ERP.session.branch_ids || [ERP.session.context.branch_id],
            location_ids: ERP.session.location_ids || [ERP.session.context.location_id],
          });
          newPassword = res.data?.default_password || '123456';
        }
      } catch (err) {
        // The person is saved. A login that could not be created is a message,
        // never a reason to leave the form open on an existing row.
        loginIssue = UI.cleanMessage(err?.message || err) || 'The login could not be created.';
      }
    }

    UI.toast(isEdit ? 'Employee updated' : 'Employee saved');
    if (newPassword && window.Swal) {
      await Swal.fire({
        ...UI.swalBase(),
        icon: 'success',
        title: 'Login created',
        html: `<p class="mb-2">Username: <code>${UI.esc(username)}</code></p><p class="mb-0">Password: <code>${UI.esc(newPassword)}</code></p>`,
      });
    }
    if (loginIssue) {
      const personName = [saved?.first_name ?? d.first_name, saved?.last_name ?? d.last_name]
        .filter(Boolean).join(' ') || 'this person';
      if (window.Swal) {
        await Swal.fire({
          ...UI.swalBase(),
          icon: 'warning',
          title: 'Saved — no login yet',
          html: `<p class="mb-2">${UI.esc(loginIssue)}</p>
            <p class="mb-0 small text-muted">The staff record is saved. Open <a href="#/users">Users</a>
            to give ${UI.esc(personName)} a login.</p>`,
        });
      } else {
        UI.toast(loginIssue, 'warning', { timer: 9000 });
      }
    }
    if (doctorFlow && saved?.doctor_id) {
      location.hash = '#/doctors/' + saved.doctor_id;
    } else {
    ERP.route();
    }
  }, {
    size: 'modal-lg',
    submitText: doctorFlow ? 'Save doctor' : 'Save employee',
    model: full,
  });
  bindDuplicateEmployeeWarn(modalEl, { ignoreId: full.id });
};

/**
 * Warn before a second staff row is written for a person who is already on file.
 *
 * The box is not just a hint: Save reads `data-duplicate` and stops, so the box
 * has to say who is on file and offer that record — otherwise pressing Save looks
 * like it did nothing. `el.setDupIgnore(id)` points the probe at the row that was
 * just saved (the staff form saves first and writes the login after), and
 * `el.dupCheck()` lets the submit handler refresh the answer instead of trusting
 * a debounce that may still be in flight.
 */
async function bindDuplicateEmployeeWarn(el, { ignoreId } = {}) {
  if (!el) return null;
  const first = el.querySelector('[name="first_name"]');
  const last = el.querySelector('[name="last_name"]');
  const email = el.querySelector('[name="email"]');
  const phone = el.querySelector('[name="phone"]');
  const box = el.querySelector('#dupEmployeeWarn');
  if (!box) return null;
  if (ignoreId) box.dataset.ignoreId = String(ignoreId);
  let timer = 0;
  const clear = () => {
    box.classList.add('d-none');
    box.innerHTML = '';
    delete box.dataset.duplicate;
    delete box.dataset.duplicateMessage;
    delete box.dataset.employeeId;
  };
  const check = async () => {
    const fn = String(first?.value || '').trim();
    const ln = String(last?.value || '').trim();
    const em = String(email?.value || '').trim();
    const ph = String(phone?.value || '').trim();
    if (!fn && !ln && !em && ph.length < 6) {
      clear();
      return;
    }
    try {
      const q = new URLSearchParams({ per_page: '5', dup_probe: '1' });
      if (fn || ln) q.set('name_key', `${fn}|${ln}`);
      if (em) q.set('email_eq', em);
      if (ph) q.set('phone_eq', ph);
      const ignore = String(box.dataset.ignoreId || '');
      const rows = UI.rowsFrom(await AppAPI.get('/employees?' + q.toString()))
        .filter((r) => !ignore || String(r.id) !== ignore);
      if (!rows.length) {
        clear();
        return;
      }
      const hit = rows[0];
      const label = [hit.first_name, hit.last_name].filter(Boolean).join(' ') || hit.employee_no || ('#' + hit.id);
      const ref = hit.employee_no ? ' · ' + hit.employee_no : '';
      box.dataset.duplicate = '1';
      box.dataset.employeeId = String(hit.id);
      box.dataset.duplicateMessage =
        `Already on file: ${label}${ref}. Change the name, email or phone, or open that employee instead of adding a second row.`;
      box.innerHTML = `<div class="d-flex flex-wrap align-items-center gap-2">
        <span class="flex-grow-1"><i class="bi bi-exclamation-triangle-fill me-1"></i>
        Already on file: <strong>${UI.esc(label)}</strong>${UI.esc(ref)}. Change details or open that employee.</span>
        <button type="button" class="btn btn-sm btn-outline-dark" data-dup-open="${UI.esc(String(hit.id))}">
          <i class="bi bi-box-arrow-up-right me-1"></i>Open ${UI.esc(label)}
        </button>
      </div>`;
      box.classList.remove('d-none');
    } catch {
      clear();
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(check, 350);
  };
  [first, last, email, phone].forEach((inp) => {
    inp?.addEventListener('input', schedule);
    inp?.addEventListener('blur', check);
  });
  // "Open that employee" replaces this form with the existing record. Opening the
  // form disposes this modal and sweeps stale backdrops, exactly like the form it
  // was opened from.
  box.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dup-open]');
    if (!btn) return;
    e.preventDefault();
    clear();
    Pages.employeeForm({ id: btn.getAttribute('data-dup-open') })
      .catch((err) => UI.error(err));
  });
  el.dupCheck = check;
  el.setDupIgnore = (id) => {
    box.dataset.ignoreId = String(id);
    clear();
  };
  schedule();
  return check;
}
