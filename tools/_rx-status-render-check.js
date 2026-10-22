/* Headless check for the money side of the prescriptions list:
 * Paid / Partial / Unpaid badges, the Bill link and the payment filter.
 * Run: node tools/_rx-status-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const nodes = new Map();
function fakeEl(id) {
  if (nodes.has(id)) return nodes.get(id);
  const handlers = {};
  const el = {
    id,
    dataset: {},
    style: {},
    value: '',
    innerHTML: '',
    textContent: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    fire(ev) { return (handlers[ev] || []).map((fn) => fn({ currentTarget: el })); },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    focus() {},
    appendChild() {},
    setAttribute() {},
  };
  nodes.set(id, el);
  return el;
}

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  Date,
  Intl,
  URL,
  URLSearchParams,
  Promise,
  document: {
    addEventListener() {},
    getElementById: (id) => fakeEl(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: { hash: '#/prescriptions', origin: 'http://localhost', pathname: '/seven12/frontend/' },
  navigator: { language: 'en' },
  localStorage: { getItem: () => null, setItem() {} },
  ERP: {
    branding: { system_name: 'idman' },
    session: { context: { branch_id: 4 }, company: {}, user: { id: 1 } },
    can: () => false,
    canTabAction: () => false,
    route() {},
    assetUrl: () => '',
  },
  AppAPI: { get: async () => ({ data: {} }), post: async () => ({ data: {} }) },
  Pages: {},
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
const root = path.join(__dirname, '..', 'frontend/assets/js');
vm.runInContext(fs.readFileSync(path.join(root, 'core/components.js'), 'utf8')
  + '\n;globalThis.__UI = UI;', sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'core/datatables.js'), 'utf8')
  + '\n;globalThis.__DT = DT;', sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'pages/clinic-pharmacy.js'), 'utf8'), sandbox);


// --- badges -----------------------------------------------------------------
const rows = {
  none: { id: 1, sale_invoice_id: null },
  draft: { id: 2, sale_invoice_id: 9, sale_invoice_no: 'INV-9', sale_status: 'draft', sale_total: 10, sale_paid: 0 },
  unpaid: { id: 3, sale_invoice_id: 10, sale_invoice_no: 'INV-10', sale_status: 'posted', sale_total: 10, sale_paid: 0 },
  partial: { id: 4, sale_invoice_id: 11, sale_invoice_no: 'INV-11', sale_status: 'posted', sale_total: 10, sale_paid: 4 },
  paid: { id: 5, sale_invoice_id: 12, sale_invoice_no: 'INV-12', sale_status: 'posted', sale_total: 10, sale_paid: 10 },
  voided: { id: 6, sale_invoice_id: 13, sale_invoice_no: 'INV-13', sale_status: 'void', sale_total: 10, sale_paid: 0 },
  overdue: { id: 7, sale_invoice_id: 14, sale_invoice_no: 'INV-14', sale_status: 'posted', sale_total: 10, sale_paid: 0, sale_due_date: '2020-01-01' },
};

const badge = (key) => sandbox.rxPaymentBadge(rows[key]);
ok('no invoice reads as a dash', badge('none').includes('No sales invoice'), badge('none'));
ok('a draft invoice is labelled Draft', badge('draft').includes('status-draft') && badge('draft').includes('Draft'), badge('draft'));
ok('an unpaid invoice is labelled Unpaid', badge('unpaid').includes('status-unpaid') && badge('unpaid').includes('Unpaid'), badge('unpaid'));
ok('a half-paid invoice is labelled Partial', badge('partial').includes('status-partial') && badge('partial').includes('Partial'), badge('partial'));
ok('a settled invoice is labelled Paid', badge('paid').includes('status-paid') && badge('paid').includes('Paid'), badge('paid'));
ok('a voided invoice says Void', badge('voided').includes('Void'), badge('voided'));
ok('an overdue unpaid invoice still reads Unpaid', badge('overdue').includes('Unpaid'), badge('overdue'));
ok('the badge carries the amount tooltip', badge('partial').includes('Paid ') && badge('partial').includes(' of '), badge('partial'));

ok('the bill cell links the invoice', sandbox.rxBillCell(rows.paid).includes('#/sales/invoices/12'), sandbox.rxBillCell(rows.paid));
ok('the bill cell prints the invoice number', sandbox.rxBillCell(rows.paid).includes('INV-12'), sandbox.rxBillCell(rows.paid));
ok('an unbilled row shows a dash', sandbox.rxBillCell(rows.none) === '<span class="text-muted">—</span>', sandbox.rxBillCell(rows.none));

// --- the page wiring --------------------------------------------------------
let captured = null;
const extraCalls = [];
const DT = sandbox.__DT;
DT.server = (selector, opts) => {
  captured = opts;
  return { setExtra: (patch) => extraCalls.push(patch) };
};

(async () => {
  await sandbox.Pages.prescriptions([]);
  const html = fakeEl('page').innerHTML;
  ok('the list renders', html.includes('Prescriptions'));
  ok('the payment filter is on the page', html.includes('id="rxPayFilter"'));
  ok('the filter offers Paid / Partial / Unpaid', html.includes('>Paid<') && html.includes('>Partial<') && html.includes('>Unpaid<'));
  ok('the table config was built', !!captured && Array.isArray(captured.columns), String(captured && captured.columns.length));

  const titles = (captured?.columns || []).map((c) => c.title);
  ok('the list marks the dispensing status', titles.includes('Dispensing'), titles.join(' | '));
  ok('the list shows the bill', titles.includes('Bill'), titles.join(' | '));
  ok('the list shows the payment status', titles.includes('Payment'), titles.join(' | '));

  const pay = captured?.columns.find((c) => c.title === 'Payment');
  ok('the payment column renders Paid for a settled invoice', String(pay?.render?.(null, null, rows.paid)).includes('Paid'));
  ok('the payment column renders Partial for a part payment', String(pay?.render?.(null, null, rows.partial)).includes('Partial'));
  ok('the payment column renders Unpaid for a posted bill', String(pay?.render?.(null, null, rows.unpaid)).includes('Unpaid'));

  const bill = captured?.columns.find((c) => c.title === 'Bill');
  ok('the bill column links the invoice', String(bill?.render?.(null, null, rows.paid)).includes('INV-12'));

  const filterEl = fakeEl('rxPayFilter');
  ok('the filter binder is wired to the table', typeof sandbox.rxBindPaymentFilter === 'function');
  filterEl.value = 'partial';
  filterEl.fire('change');
  filterEl.value = '';
  filterEl.fire('change');
  ok('choosing a payment status refilters the table', extraCalls.some((p) => p.payment === 'partial'), JSON.stringify(extraCalls));
  ok('choosing "All payments" clears the filter', extraCalls[extraCalls.length - 1]?.payment === '', JSON.stringify(extraCalls));

  const rowsOut = captured?.rowActions?.(rows.unpaid);
  ok('row actions still render', typeof rowsOut === 'string' && rowsOut.includes('dt-act'), String(rowsOut).slice(0, 60));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll prescription payment checks passed');
  process.exit(fails ? 1 : 0);
})();
