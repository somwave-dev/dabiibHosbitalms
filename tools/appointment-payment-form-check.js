/* Headless check for the receipt form when a booked consultation is unpaid:
 * the appointment is listed next to the invoices, the fee is allocated, and the
 * payload names the appointment so the server raises its invoice on save.
 * Run: node tools/appointment-payment-form-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const ctrls = new Map();
function ctrl(sel) {
  if (ctrls.has(sel)) return ctrls.get(sel);
  const handlers = {};
  const el = {
    sel,
    value: sel === '[name="party_type"]' ? 'customer' : '',
    innerHTML: '',
    textContent: '',
    className: '',
    required: false,
    checked: false,
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    fire(ev) { return (handlers[ev] || []).map((fn) => fn({ currentTarget: el })); },
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    focus() {},
  };
  ctrls.set(sel, el);
  return el;
}

const modalRoot = {
  classList: { contains: (c) => c === 'show', add() {}, remove() {}, toggle() {} },
  querySelector: (sel) => ctrl(sel),
  querySelectorAll: () => [],
  addEventListener() {},
};

let outstanding = [];
let fees = [];
const posts = [];
const toasts = [];

const sandbox = {
  console, setTimeout, clearTimeout, Date, Intl, URL, URLSearchParams, Promise,
  navigator: { language: 'en' },
  localStorage: { getItem: () => null, setItem() {} },
  location: { hash: '#/accounting/payments', origin: 'http://localhost' },
  document: {
    addEventListener() {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  ERP: {
    branding: { system_name: 'idman' },
    session: { context: { branch_id: 4 }, company: {}, user: { id: 1 } },
    can: () => true,
    canTabAction: () => true,
    docRefEnabled: () => false,
    docRefRequired: () => false,
    route() {},
    assetUrl: () => '',
  },
  AppAPI: {
    async get(url) {
      if (url.startsWith('/accounting/payment-methods')) return { data: { rows: [{ id: 1, name: 'Cash', code: 'CASH' }] } };
      if (url.startsWith('/customers')) return { data: { rows: [{ id: 5, name: 'ismail' }] } };
      if (url.startsWith('/suppliers')) return { data: { rows: [{ id: 7, name: 'Hormuud Pharma' }] } };
      if (url.startsWith('/money-accounts')) return { data: { rows: [{ id: 9, name: 'Cash', balance: 21.25 }] } };
      if (url.startsWith('/accounting/payments/outstanding')) return { data: { rows: outstanding } };
      if (url.startsWith('/clinic/appointment-fees')) return { data: { rows: fees } };
      if (url.startsWith('/accounting/payment-purpose')) return { data: { purpose: 'consultation' } };
      return { data: {} };
    },
    async post(url, body) { posts.push({ url, body }); return { data: { id: 1 } }; },
  },
  Pages: {},
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
const root = path.join(__dirname, '..', 'frontend/assets/js');
vm.runInContext(fs.readFileSync(path.join(root, 'core/components.js'), 'utf8')
  + '\n;globalThis.__UI = UI;', sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'pages/more.js'), 'utf8'), sandbox);

const UI = sandbox.__UI;
let submitted = null;
UI.modalForm = async (title, html, onSubmit) => {
  submitted = { title, html, onSubmit };
  return modalRoot;
};
UI.toast = (msg) => toasts.push(String(msg));

const tick = () => new Promise((r) => setTimeout(r, 5));

const APPT = {
  kind: 'appointment', id: 3, appointment_id: 3, invoice_no: 'APPT-00003',
  invoice_date: '2026-10-22', total_amount: 13, paid_amount: 0, balance: 13,
  consultation_fee: 15, consultation_discount: 2, doctor_name: 'Dr Ali',
  patient_name: 'ismail', patient_id: 5,
};
const INV = {
  kind: 'invoice', id: 21, invoice_no: 'INV-00021', invoice_date: '2026-10-20',
  status: 'posted', total_amount: 40, paid_amount: 30, balance: 10, customer_id: 5,
};

const open = async (prefill) => {
  ctrls.clear();
  posts.length = 0;
  ctrl('[name="party_type"]').value = prefill.party_type === 'supplier' ? 'supplier' : 'customer';
  await sandbox.Pages.recordPayment(prefill);
  await tick();
  await tick();
  const submit = (over = {}) => submitted.onSubmit({
    party_type: 'customer',
    customer_id: '5',
    supplier_id: '7',
    money_account_id: '9',
    payment_date: '2026-10-22',
    purpose: ctrl('#payPurpose').value,
    notes: '',
    doc_reference: '',
    amount: '13',
    ...over,
  });
  return { submit, purpose: ctrl('#payPurpose'), hint: ctrl('#payPurposeHint') };
};

(async () => {
  /* 1. A patient with only an unpaid booking: the fee is on the list. */
  outstanding = [];
  fees = [APPT];
  let form = await open({ party_type: 'customer', customer_id: 5, amount: 13 });
  const list = ctrl('#payInvList').innerHTML;
  ok('the booking is listed for the cashier', list.includes('APPT-00003'), list.slice(0, 200));
  ok('the row is marked as an appointment', list.includes('Appointment'));
  ok('the row names the doctor and the fee',
    list.includes('Dr Ali') && list.includes('15.00') && list.includes('2.00'), list.slice(0, 300));
  ok('the due is the discounted fee', list.includes('13.00'));
  ok('the form no longer says "No outstanding invoices"',
    !/No outstanding invoices/.test(ctrl('#payDueHint').textContent), ctrl('#payDueHint').textContent);
  ok('"Will allocate" shows the fee', ctrl('#payTotalLabel').textContent.includes('13'), ctrl('#payTotalLabel').textContent);
  ok('the purpose is filled as Consultation', form.purpose.value === 'consultation', form.purpose.value);
  ok('the hint explains the invoice is raised on save',
    form.hint.innerHTML.includes('APPT-00003') && /raised when this receipt is saved/.test(form.hint.innerHTML), form.hint.innerHTML);

  await form.submit();
  const alloc = posts[0]?.body?.allocations?.[0] || {};
  ok('the payload allocates the appointment', String(alloc.appointment_id) === '3', JSON.stringify(alloc));
  ok('no fake invoice id is sent for it', !alloc.invoice_id, JSON.stringify(alloc));
  ok('the amount reaches the API', Number(posts[0]?.body?.amount) === 13, String(posts[0]?.body?.amount));
  ok('the purpose is a consultation', posts[0]?.body?.purpose === 'consultation', JSON.stringify(posts[0]?.body?.purpose));

  /* 2. Invoices and a booking together: oldest first, real ids where they exist. */
  outstanding = [INV];
  fees = [APPT];
  form = await open({ party_type: 'customer', customer_id: 5, amount: 20 });
  await form.submit({ amount: '20' });
  const allocs = posts[0]?.body?.allocations || [];
  ok('two documents are allocated', allocs.length === 2, JSON.stringify(allocs));
  ok('the invoice is settled first', String(allocs[0]?.invoice_id) === '21', JSON.stringify(allocs[0]));
  ok('the booking gets the rest', String(allocs[1]?.appointment_id) === '3' && Number(allocs[1]?.amount) === 10,
    JSON.stringify(allocs[1]));

  /* 3. "Take payment" on the appointment page prefills the fee. */
  outstanding = [];
  form = await open({ party_type: 'customer', customer_id: 5, appointment_id: 3 });
  ok('the lump sum is the booking fee', String(ctrl('#payLump').value) === '13', String(ctrl('#payLump').value));
  ok('the appointment row is highlighted', /is-on/.test(ctrl('#payInvList').innerHTML));

  /* 4. Supplier money never picks up a patient fee. */
  fees = [APPT];
  form = await open({ party_type: 'supplier', supplier_id: 7, amount: 50 });
  ok('supplier payments ignore consultation fees', !ctrl('#payInvList').innerHTML.includes('APPT-00003'),
    ctrl('#payInvList').innerHTML.slice(0, 160));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll appointment payment form checks passed');
  process.exit(fails ? 1 : 0);
})();

