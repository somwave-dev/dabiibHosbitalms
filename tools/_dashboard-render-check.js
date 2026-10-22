/* Scratch render check for the rebuilt #/dashboard (no browser, no API).
 * Run: node tools/_dashboard-render-check.js   (delete after use) */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const pageEl = {
  innerHTML: '',
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  querySelector: () => null,
  querySelectorAll: () => [],
};

// Fake canvases and empty-state notes so mk() can be observed: when a series is
// empty the chart box is hidden and the sibling note is shown (same height).
const canvases = {};
const notes = {};
const boxes = {};
const canvasFor = (id) => (canvases[id] = canvases[id] || {
  id,
  style: { display: '' },
  hidden: false,
  parentElement: (boxes[id] = boxes[id] || { style: { display: '' }, classList: { contains: () => true } }),
});
const noteFor = (sel) => {
  const m = /^\[data-empty="(.+)"\]$/.exec(String(sel));
  if (!m) return null;
  if (!notes[m[1]]) notes[m[1]] = { hidden: true };
  return notes[m[1]];
};

const sandbox = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  document: {
    addEventListener() {},
    documentElement: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {} },
    body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, innerHTML: '' },
    getElementById: (id) => (id === 'page' ? pageEl : canvasFor(id)),
    querySelectorAll: () => [],
    querySelector: (sel) => noteFor(sel),
  },
  location: { hash: '#/dashboard', pathname: '/', search: '' },
  navigator: {},
  DT: {
    sizeBadge: () => '',
    colorBadge: () => '',
    statusBadge: (s) => `<span class="badge">${s}</span>`,
    typeBadge: (t) => `<span class="badge">${t}</span>`,
    stockQty: (q) => String(q),
    icon: () => 'bi-box',
  },
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    money: (v) => '$' + Number(v || 0).toFixed(2),
    qty: (v) => String(v ?? 0),
    date: (v) => String(v || ''),
    dateTime: (v) => String(v || ''),
    nameLink: (href, name) => `<a href="${href}">${name}</a>`,
    patientPartyLink: (id, name) => `<a href="#/customers/${id}">${name}</a>`,
    entityLink: (type, id, label) => `<a href="#/${type}/${id}">${label}</a>`,
    iconClass: (i) => i,
    patientDisplayName: (p) => (p && (p.name || p.customer_name)) || '',
    stat: (label, value) => `<div class="stat">${label}|${value}</div>`,
  },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
// Chart.js stand-in: mk() only needs construction + getChart() lookups.
sandbox.Chart = class Chart {
  constructor(canvas) { this.canvas = canvas; this.options = {}; this.data = {}; }

  destroy() {}

  static getChart() { return null; }
};
sandbox.ERP = {
  pageToken: () => 1,
  isActiveRoute: () => true,
  canCard: () => true,
  canDashAction: () => false,
  isSingleSite: () => false,
  brandShort: () => 'seven12',
  session: { context: {}, company: { name: 'Demo Clinic' }, branches: [], locations: [] },
  resolveTab: () => ({ tab: 'all', tabs: [], redirected: false }),
};
sandbox.AppAPI = {
  get: async () => ({ data: {
    filters: { from: null, to: null, all_time: true },
    kpis: {
      patients_total: 525, today_patients: 0, visits_today: 0, appointments_total: 5,
      today_appointments: 0, appointments_pending: 3, appointments_completed: 1,
      doctors_total: 2, doctors_active_today: 0, staff_total: 8, completed_visits: 0,
      pending_prescriptions: 0, pending_lab_orders: 0, near_expiry: 4, expired_drugs: 11,
      lab_today: 0, stock_items: 40, low_stock: 19, out_of_stock: 2, active_suppliers: 4,
      total_sales: 149, total_purchases: 0, gross_profit: 149, stock_value: 1000,
      receivables: 1702.5, payables: 0, cash_balance: 149, invoices_count: 7, paid_sales: 149,
      cogs: 0, sales_returns: 0, customers_count: 4, customer_balances: 1702.5,
      unpaid_invoices: 3, overdue_receivables: 0, suppliers_count: 4, supplier_balances: 0,
      overdue_payables: 0, inventory_qty: 120, revenue_today: 0, payments_today: 0,
      expenses_month: 0, expenses_month_label: 'Oct 2026', pending_approvals: 0,
      pending_approvals_value: 0, total_debt: 1702.5,
    },
    charts: {
      sales_by_month: [{ m: '2026-10', total: 149, profit: 149 }],
      purchases_by_month: [{ m: '2026-10', total: 0 }],
      sales_by_branch: [], top_products: [], stock_value_by_category: [], top_customers: [],
      recent_invoices: [
        { id: 7, invoice_no: 'INV-7', invoice_date: '2026-10-20', status: 'paid', total_amount: 4.5, customer_id: 1, customer_name: 'Asha Said Awale' },
        { id: 7, invoice_no: 'INV-7', invoice_date: '2026-10-20', status: 'paid', total_amount: 4.5, customer_id: 1, customer_name: 'Asha Said Awale' },
      ],
      recent_payments: [], low_stock: [], today_schedule: [],
      recent_audit: [
        { created_at: '2026-10-20 14:44:58', user_name: 'admin', action: 'UPDATE', entity_type: 'users', entity_id: 2, reference: 'USR-2' },
        { created_at: '2026-10-20 13:38:19', user_name: 'admin', action: 'UPDATE', entity_type: 'users', entity_id: 2, reference: 'USR-2' },
      ],
      visits_by_day: [], appointments_by_day: [],
      gender_mix: [{ label: 'female', c: 3 }, { label: 'male', c: 2 }],
      age_mix: [{ grp: '18-34', c: 4 }],
      invoice_status: [{ status: 'paid', c: 7, total: 149 }],
      recent_charges: [{ id: 1, invoice_no: 'INV-7', invoice_date: '2026-10-20', customer_id: 1, customer_name: 'Asha Said Awale', item_name: 'Paracetamol', quantity: 2, line_total: 4.5 }],
      recent_appointments: [{ id: 1, appointment_date: '2026-10-20', appointment_time: '07:58:00', status: 'completed', patient_id: 1, patient_name: 'Asha Said Awale', doctor_name: 'Dr. ali muse' }],
    },
  } }),
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'assets', 'js', 'pages', 'pages.js'), 'utf8'), sandbox);
const Pages = vm.runInContext('Pages', sandbox);

let fails = 0;
const ok = (label, cond) => {
  if (cond) { console.log('  ok   ' + label); return; }
  fails += 1;
  console.log('  FAIL ' + label);
};
const html = () => pageEl.innerHTML;
const count = (needle) => html().split(needle).length - 1;

(async () => {
  await Pages.dashboard();

  ok('dashboard rendered', html().length > 1000);
  ok('sync tagline present', html().includes('Real-time activity · Financial sync · Patient flow analytics'));

  // ---- KPI groups: domain split stays, captions are gone ------------------
  // The section captions ("Money & finance", "Stock, lab & supply", …) were
  // removed on request; the split lives in data-kpi-group for these checks.
  const GROUPS = ['money', 'today', 'people', 'supply'];
  GROUPS.forEach((g) => ok('kpi group: ' + g, count('data-kpi-group="' + g + '"') === 1));
  ok('kpi grid class used', count('class="dash-kpi-grid dash-kpis"') === 4);
  ok('kpi section captions removed',
    !html().includes('Money &amp; finance') && !html().includes("Today's money &amp; approvals")
    && !html().includes('People &amp; appointments') && !html().includes('Stock, lab &amp; supply'));

  // Slice a group's markup so money and clinic cards can be checked apart.
  const between = (startTitle, endTitle) => {
    const a = html().indexOf(startTitle);
    const b = endTitle ? html().indexOf(endTitle) : html().length;
    return a < 0 ? '' : html().slice(a, b < 0 ? html().length : b);
  };
  const moneySec = between('data-kpi-group="money"', 'data-kpi-group="today"');
  const peopleSec = between('data-kpi-group="people"', 'data-kpi-group="supply"');
  const supplySec = between('data-kpi-group="supply"');
  const secKeys = (markup) => [...markup.matchAll(/data-hstat="([^"]+)"/g)].map((m) => m[1]);
  const moneyKeys = secKeys(moneySec);
  const peopleKeys = secKeys(peopleSec);
  const CLINIC_KEYS = /patients|appointments|visits|doctors|staff|lab|rx/;
  const MONEY_KEYS = /sales|profit|cogs|purchases|expenses|receivables|payables|balances|cash|invoices|overdue/;
  ok('money section has money cards', moneySec.includes('Total revenue') && moneySec.includes('$'));
  ok('money section is money-only' + (moneyKeys.some((x) => CLINIC_KEYS.test(x)) ? ' (' + moneyKeys.filter((x) => CLINIC_KEYS.test(x)).join(', ') + ')' : ''),
    moneyKeys.length > 0 && !moneyKeys.some((x) => CLINIC_KEYS.test(x)));
  ok('people section is people-only' + (peopleKeys.some((x) => MONEY_KEYS.test(x)) ? ' (' + peopleKeys.filter((x) => MONEY_KEYS.test(x)).join(', ') + ')' : ''),
    peopleKeys.length > 0 && !peopleKeys.some((x) => MONEY_KEYS.test(x)));
  ok('people section has clinic counters', peopleSec.includes('Active patients') && peopleSec.includes('Appointments today'));
  ok('people section has no money figures', !peopleSec.includes('$'));
  ok('supply section carries stock, lab and pharmacy',
    supplySec.includes('Stock value') && supplySec.includes('Lab pending') && supplySec.includes('Rx to dispense'));

  // ---- Every metric rendered at most once --------------------------------
  const keys = [...html().matchAll(/data-hstat="([^"]+)"/g)].map((m) => m[1]);
  ok('kpi keys present', keys.length > 20);
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  ok('no duplicated kpi key' + (dupes.length ? ' (dup: ' + dupes.join(', ') + ')' : ''), dupes.length === 0);
  ok('no duplicated kpi label', html().split('Total revenue').length - 1 === 1);

  ['Total revenue', 'Paid sales', 'Gross profit', 'Cost of goods sold', 'Purchases',
    'Expenses (Oct 2026)', 'Outstanding AR', 'Outstanding AP', 'Money accounts',
    "Today's revenue", "Today's collections", 'Invoices (period)', 'Unpaid invoices', 'Overdue AR',
    'Active patients', 'Appointments today', 'Pending appointments', 'Completed appointments',
    'Doctors', 'Doctors on duty', 'Staff accounts', 'Lab tests (today)', 'Lab pending', 'Rx to dispense',
    'Stock value (avg cost)', 'Inventory quantity', 'Stock items', 'Low stock items', 'Near expiry',
    'Expired stock', 'Pending approvals', 'Suppliers',
  ].forEach((label) => ok('card: ' + label, html().includes(label)));

  // ---- Panels, charts and tables -----------------------------------------
  // The alerts block ("Alerts & activity" + "Low stock and the audit trail") is
  // rendered head-less on purpose, so it is not part of this title list.
  ['Money insights', 'Hospital &amp; stock insights', 'Money documents', 'Hospital activity']
    .forEach((title) => ok('grid: ' + title, html().includes(title)));
  ok('alerts captions removed',
    !html().includes('Alerts &amp; activity') && !html().includes('Low stock and the audit trail'));
  ok('section sub-notes removed', !html().includes('dash-section-note'));

  ['Revenue &amp; profit (12 months)', 'Invoice distribution', 'Purchases by month', 'Monthly profit / loss',
    'Sales by branch', 'Patient flow (14 days)', 'Patient demographics', 'Top medicines &amp; items',
    'Stock value by category',
  ].forEach((title) => ok('chart panel: ' + title, html().includes(title)));

  ['chSales', 'chInvStatus', 'chBuy', 'chProfitLoss', 'chBranch', 'chFlow', 'chGender', 'chAge', 'chTop', 'chCat']
    .forEach((id) => ok('canvas ' + id, html().includes('id="' + id + '"')));

  ['Recent invoices', 'Recent payments', 'Latest charges', 'Top patients (sales)',
    "Today's schedule", 'Recent appointments', 'Low medicine stock', 'Recent activity log',
  ].forEach((title) => ok('table panel: ' + title, html().includes(title)));

  ok('latest charges row rendered', html().includes('Paracetamol'));
  ok('recent appointments row rendered', html().includes('Dr. ali muse'));
  ok('duplicate invoice filtered', count('INV-7') === 1);
  ok('duplicate audit row filtered', count('USR-2') === 1);
  ok('extra stat line rendered', html().includes('out of stock') && html().includes('new today'));
  // With data present the canvas stays visible and the note stays hidden.
  ok('data chart keeps the canvas + hides the note',
    canvases.chSales.style.display === '' && notes.chSales.hidden === true
    && boxes.chSales.style.display === '');
  // Empty series (visits_by_day / appointments_by_day are []) hide the whole box
  // and show the note, so the card keeps one fixed height instead of growing.
  ok('empty chart hides the box + shows the note',
    notes.chFlow.hidden === false && canvases.chFlow.style.display === 'none'
    && boxes.chFlow.style.display === 'none');

  // ---- Markup sanity: every opened element is closed in order ------------
  const balance = (markup) => {
    const voids = new Set(['br', 'img', 'input', 'hr', 'meta', 'link', 'canvas', 'col']);
    const re = /<\/?([a-zA-Z0-9]+)\b[^>]*?(\/?)>/g;
    const stack = [];
    let m;
    while ((m = re.exec(markup))) {
      const tag = m[1].toLowerCase();
      if (voids.has(tag) || m[2] === '/') continue;
      if (markup[m.index + 1] === '/') {
        if (stack.pop() !== tag) return 'unexpected </' + tag + '>';
      } else stack.push(tag);
    }
    return stack.length ? 'unclosed <' + stack.join('>, <') + '>' : '';
  };
  const bad = balance(html());
  ok('markup balanced' + (bad ? ' (' + bad + ')' : ''), !bad);

  // ---- Second pass: single site + partial card permissions ---------------
  pageEl.innerHTML = '';
  sandbox.ERP.isSingleSite = () => true;
  const granted = new Set([
    'dashboard.card.profit', 'dashboard.card.clinic_patients', 'dashboard.card.sales_chart',
  ]);
  sandbox.ERP.canCard = (code) => granted.has(code);
  await Pages.dashboard();
  ok('single site hides branch chart', !html().includes('chBranch'));
  ok('single site hides branch/store chips', !html().includes('dash-chip'));
  ok('single site hides transfers card', !html().includes('Pending transfers'));
  ok('permission shows granted cards', html().includes('Gross profit') && html().includes('Active patients'));
  ok('permission hides other cards', !html().includes('Total revenue') && !html().includes('Appointments today'));
  ok('sections with no cards are dropped', count('class="dash-kpi-grid dash-kpis"') === 2);
  ok('lone panel spans the row', count('dash-cell dash-span-full') >= 1);
  ok('re-rendered markup balanced', !balance(html()));

  // ---- Privilege wiring: every card code the page consults is grantable ---
  // Privileges → Dashboard lists the codes from PrivilegeService; a code the
  // page reads but the board never offers can never be granted, so the card
  // would stay hidden for every restricted user.
  const pagesSrc = fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/pages.js'), 'utf8');
  const privSrc = fs.readFileSync(path.join(__dirname, '../backend/services/PrivilegeService.php'), 'utf8');
  const reCode = /dashboard\.card\.[a-z0-9_]+/g;
  const declared = new Set(privSrc.match(reCode) || []);
  const referenced = new Set(pagesSrc.match(reCode) || []);
  const orphans = [...referenced].filter((code) => !declared.has(code));
  ok('every card code is grantable' + (orphans.length ? ' (' + orphans.join(', ') + ')' : ''), !orphans.length);

  // ---- Third pass: an empty period keeps every chart slot, shows notes ----
  const dataGet = sandbox.AppAPI.get;
  sandbox.AppAPI.get = async () => ({
    data: { filters: { from: null, to: null, all_time: true }, kpis: {}, charts: {} },
  });
  sandbox.ERP.isSingleSite = () => false;
  sandbox.ERP.canCard = () => true;
  pageEl.innerHTML = '';
  await Pages.dashboard();
  ok('empty period still renders every chart panel',
    ['chSales', 'chBuy', 'chProfitLoss', 'chBranch', 'chFlow', 'chGender', 'chTop', 'chCat']
      .every((id) => html().includes('id="' + id + '"')));
  ok('empty fixed-window chart swaps in the note',
    notes.chSales.hidden === false && canvases.chSales.style.display === 'none');
  ok('empty series chart swaps in the note',
    notes.chBuy.hidden === false && notes.chTop.hidden === false);
  ok('empty chart panels keep their markup balanced', !balance(html()));
  sandbox.AppAPI.get = dataGet;

  console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll dashboard render checks passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => {
  console.error('render check crashed:', err);
  process.exit(1);
});

