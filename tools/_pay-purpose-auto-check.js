/* Headless check for the receipt form's automatic "Paid for":
 * the invoice decides the purpose (medicine / consultation / …), the cashier can
 * override it, and the value that reaches the API is never empty by accident.
 * Run: node tools/_pay-purpose-auto-check.js */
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
let purposeFor = () => 'medicine';
const posts = [];
const toasts = [];

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  Date,
  Intl,
  URL,
  URLSearchParams,
  Promise,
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
      if (url.startsWith('/customers')) return { data: { rows: [{ id: 5, name: 'Asha Said' }] } };
      if (url.startsWith('/suppliers')) return { data: { rows: [{ id: 7, name: 'Hormuud Pharma' }] } };
      if (url.startsWith('/money-accounts')) return { data: { rows: [{ id: 9, name: 'Cashier One', balance: 500 }] } };
      if (url.startsWith('/accounting/payments/outstanding')) return { data: { rows: outstanding } };
      if (url.startsWith('/accounting/payment-purpose')) {
        const id = Number(new URLSearchParams(url.split('?')[1] || '').get('invoice_id'));
        return { data: { purpose: purposeFor(id), label: purposeFor(id) === 'medicine' ? 'Medicine' : '' } };
      }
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
    payment_date: '2026-10-21',
    purpose: ctrl('#payPurpose').value,
    notes: '',
    doc_reference: '',
    amount: '10',
    ...over,
  });
  return { submit, purpose: ctrl('#payPurpose'), hint: ctrl('#payPurposeHint') };
};

(async () => {
  /* 1. A prescription-style invoice settles medicine money. */
  outstanding = [{
    id: 21, invoice_no: 'INV-00021', invoice_date: '2026-10-20', due_date: '2026-11-20',
    status: 'posted', total_amount: 40, paid_amount: 0, balance: 40, customer_id: 5,
  }];
  purposeFor = () => 'medicine';
  let form = await open({ party_type: 'customer', customer_id: 5, amount: 10 });
  ok('the form opens with the auto option', submitted.html.includes('Auto — detect from the invoice'));
  ok('the purpose is filled from the invoice', form.purpose.value === 'medicine', form.purpose.value);
  ok('the hint says where it came from', form.hint.innerHTML.includes('INV-00021') && form.hint.innerHTML.includes('Medicine'), form.hint.innerHTML);

  await form.submit();
  ok('the payment posts with the detected purpose', posts[0]?.body?.purpose === 'medicine', JSON.stringify(posts[0]?.body?.purpose));
  ok('the receipt still allocates the invoice', String(posts[0]?.body?.allocations?.[0]?.invoice_id) === '21', JSON.stringify(posts[0]?.body?.allocations));

  /* 2. A manual choice wins over the guess. */
  form = await open({ party_type: 'customer', customer_id: 5, amount: 10 });
  form.purpose.value = 'refund';
  form.purpose.fire('change');
  ok('a manual choice stays put', form.purpose.value === 'refund', form.purpose.value);
  await form.submit();
  ok('the manual purpose is the one saved', posts[0]?.body?.purpose === 'refund', JSON.stringify(posts[0]?.body?.purpose));

  /* 3. A consultation invoice is not called medicine. */
  purposeFor = () => 'consultation';
  form = await open({ party_type: 'customer', customer_id: 5, amount: 10 });
  ok('a consultation invoice fills Consultation', form.purpose.value === 'consultation', form.purpose.value);

  /* 4. Nothing outstanding: the cashier must say what the money is for. */
  outstanding = [];
  purposeFor = () => null;
  form = await open({ party_type: 'customer', customer_id: 5, amount: 10 });
  ok('no invoice leaves the purpose blank', form.purpose.value === '', form.purpose.value);
  let err = '';
  try { await form.submit(); } catch (e) { err = e.message; }
  ok('an unallocated receipt without a purpose is refused', err.includes('Choose what the payment is for'), err);

  /* 5. Supplier money-out is recorded as Other. */
  outstanding = [];
  form = await open({ party_type: 'supplier', supplier_id: 7, amount: 50 });
  await tick();
  ok('a supplier payment defaults to Other', form.purpose.value === 'other', form.purpose.value);
  ok('the supplier hint explains the default', form.hint.innerHTML.includes('Supplier payment'), form.hint.innerHTML);

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll auto-purpose checks passed');
  process.exit(fails ? 1 : 0);
})();

