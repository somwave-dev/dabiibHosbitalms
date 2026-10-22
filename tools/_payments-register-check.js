/* Headless check for the Receipts & payments register columns.
 * Run: node tools/_payments-register-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const nodes = new Map();
const fakeEl = (sel) => {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel, dataset: {}, innerHTML: '', textContent: '', value: '', style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      handlers: {},
      addEventListener(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); },
      querySelector: () => null,
      querySelectorAll: () => [],
      insertAdjacentHTML() {},
    });
  }
  return nodes.get(sel);
};

let captured = null;
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document: {
    addEventListener() {},
    getElementById: (id) => fakeEl('#' + id),
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: { hash: '#/accounting/payments' },
  navigator: {},
  window: null,
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    money: (v) => Number(v || 0).toFixed(2),
    moneyCell: (v, dir) => `<span class="amt">${dir}:${Number(v || 0).toFixed(2)}</span>`,
    dateTime: (v) => 'DT(' + String(v || '') + ')',
    date: (v) => String(v || ''),
    idLink: (v, o) => `<a class="id-link"${o?.data?.p ? ` data-p="${o.data.p}"` : ''}${o?.href ? ` href="${o.href}"` : ''}>${v}</a>`,
    nameLink: (href, name) => `<a href="${href}">${name}</a>`,
    pageHead: (o) => `<div class="page-head">${o.title}</div>`,
    pills: () => '',
    loading: () => '',
    toast() {}, error() {},
    alertHtml: (m) => String(m),
    errorHtml: (e) => String(e),
    rowsFrom: (r) => r?.data?.rows || [],
    viewModal: async () => fakeEl('#view'),
    confirmApi: async () => true,
  },
  DT: {
    statusBadge: (v) => `<span class="status-badge">${v}</span>`,
    typeBadge: (v) => `<span class="type-badge">${v}</span>`,
    rowActions: (row, items) => `<div class="table-actions">${items.map((i) => `<button data-dt-act="${i.act}">${i.title || ''}</button>`).join('')}</div>`,
    actionCol: (render) => ({ title: 'Action', data: null, render: (_v, _t, row) => render(row) }),
    server: (sel, opts) => { captured = opts; return { ajax: { reload() {} }, setExtra() {} }; },
    on() {},
  },
  ERP: {
    can: () => false,
    canTabAction: () => false,
    isActiveRoute: () => true,
    resolveTab: (ns, tabs) => ({ tabs, tab: 'payments', redirected: false }),
    session: { user: { id: 1, username: 'admin' }, company: {} },
    route() {},
  },
  AppAPI: { get: async () => ({ data: {} }), post: async () => ({ data: {} }) },
  Pages: {},
  RealtimeSync: { registerMoney() {}, registerDetail() {}, registerClientTable() {} },
  AcctLang: {},
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/more.js'), 'utf8'), sandbox);

(async () => {
  await sandbox.Pages.accounting(['payments']);
  ok('register table was built', !!captured && Array.isArray(captured.columns));
  const titles = (captured?.columns || []).map((c) => c.title);
  ok('exact column order requested', JSON.stringify(titles) === JSON.stringify([
    'Receipt No', 'Patient Name', 'Discount ($)', 'Amount ($)', 'Account Name',
    'Description', 'Payment Status', 'Username', 'Created At', 'Action',
  ]), JSON.stringify(titles));

  const row = {
    id: 5, row_kind: 'cash_sale', sales_invoice_id: 321, payment_no: 'INV-00321',
    party_name: 'Asha Said Awale', customer_id: 9, discount_amount: 0.01, amount: 4.5,
    tax_amount: 0, direction: 'in', money_account_name: 'Dabiib Hospital(Cashier One)',
    description: 'Payment for: #INV-00321 (Sale ID: 321) | Account: Cash | Received by: admin',
    status: 'partial', username: 'admin', created_at: '2026-10-17 08:17:00',
  };
  const cell = (i) => captured.columns[i].render(row[captured.columns[i].data], null, row);
  ok('row prints the receipt number', String(cell(0)).includes('INV-00321'));
  ok('row prints the patient name', String(cell(1)).includes('Asha Said Awale'));
  ok('discount column prints 0.01', String(cell(2)).includes('0.01'));
  ok('amount column prints 4.50', String(cell(3)).includes('4.50'));
  ok('account name column', String(cell(4)).includes('Dabiib Hospital(Cashier One)'));
  ok('description says what the money was for', String(cell(5)).includes('Payment for: #INV-00321') && String(cell(5)).includes('Received by: admin'));
  ok('status badge', String(cell(6)).includes('status-badge'));
  ok('username column', String(cell(7)).includes('admin'));
  ok('created-at column', String(cell(8)).includes('DT(2026-10-17 08:17:00)'));

  const actions = String(captured.columns[9].render(null, row, row));
  ok('actions include view and print', actions.includes('data-dt-act="view"') && actions.includes('data-dt-act="print"'));
  ok('print handler is wired', typeof captured.on?.print === 'function');

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll payments register checks passed');
  process.exit(fails ? 1 : 0);
})();
