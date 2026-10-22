/**
 * Throwaway check for the Laboratory page and the redesigned "New lab order"
 * modal. Loads clinic-lab.js with DOM/API stubs, then drives the modal the way
 * a user would: pick tests, search, remove one, change the patient, submit.
 *
 *   node tools/clinic-lab-newtest-check.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.join(__dirname, '..', 'frontend', 'assets', 'js', 'pages', 'clinic-lab.js');
const code = fs.readFileSync(file, 'utf8');

function makeEl(key) {
  const classes = new Set();
  const el = {
    key,
    handlers: {},
    dataset: {},
    disabled: false,
    checked: false,
    value: '',
    innerHTML: '',
    textContent: '',
    title: '',
    style: {},
    required: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, on) => {
        const want = on === undefined ? !classes.has(c) : !!on;
        if (want) classes.add(c); else classes.delete(c);
        return want;
      },
    },
    addEventListener(ev, fn) { (el.handlers[ev] = el.handlers[ev] || []).push(fn); },
    appendChild() {},
    insertAdjacentHTML() {},
    closest: () => null,
    focus() {},
    querySelectorAll: (sel) => groups[sel] || [],
    querySelector: (sel) => selectorEl(sel),
    fire(ev, payload) { return (el.handlers[ev] || []).map((fn) => fn(payload)); },
  };
  return el;
}

// Each modal gets a fresh element/selector registry, exactly like the real
// modalForm() disposing and rebuilding #erpModal.
let selMap = {};
const selectorEl = (sel) => (selMap[sel] = selMap[sel] || makeEl(sel));
const q = (sel) => selectorEl(sel);

const els = {};
const el = (id) => (els[id] = els[id] || makeEl(id));

let catalog = [];
let labCategories = [];   // GET /lab-test-categories — the group headings of the picker
let patientRow = null;
let orderRow = null;      // GET /lab-orders/{id} — the view under test
let searchRows = [];      // GET /patients?search= — the "Find patient" lookup rows
let denied = new Set();   // permissions ERP.can() must refuse
let superAdmin = false;   // ERP.can('*') — the doctor-scope escape hatch
const calls = { posted: [], selects: [], toasts: [], quickAdds: [], targets: [], prevented: 0, live: [], routes: 0, views: [], gets: [], confirmOpts: null };
const captured = { titles: [], html: '', opts: null, onSubmit: null, dt: [] };
const s2Handlers = {};

// Handlers the page binds through querySelectorAll (priority and discount
// buttons live on the modal element, the result buttons on the page): the stub
// hands out one entry per button found in the rendered markup so a test can
// fire them like a user would.
let groups = {};
const seedButtons = (html, cls, attr) => {
  const re = new RegExp(`<button[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const st = makeEl(cls + ':' + out.length);
    const val = attr && tag.match(new RegExp(attr + '="([^"]*)"'));
    if (val) st.dataset[attr.replace(/^data-/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase())] = val[1];
    if (/\bis-on\b/.test(tag)) st.classList.add('is-on');
    out.push(st);
  }
  groups['.' + cls] = out;
  return out;
};

class Option {
  constructor(text, value, def = false, sel = false) {
    this.text = text;
    this.value = value;
    this.defaultSelected = def;
    this.selected = sel;
  }
}

// Just enough of jQuery for the page: select2 never boots (no $.fn.select2), so
// every select stays a plain <select> and the page takes its fallback branch.
const jQueryStub = () => ({
  on: (ev, fn) => { ev.split(/\s+/).forEach((e) => { s2Handlers[e] = fn; }); },
  hasClass: () => false,
  val: () => ({ trigger: () => {} }),
});
jQueryStub.fn = {};

const context = {
  console,
  setTimeout: (fn) => fn(),
  clearTimeout: () => {},
  Option,
  $: jQueryStub,                       // the app loads jQuery globally
  window: { jQuery: jQueryStub },
  document: {
    getElementById: (id) => el(id),
    querySelectorAll: (sel) => groups[sel] || [],
    querySelector: () => null,
    addEventListener: () => {},
  },
  AppAPI: {
    get: async (url) => {
      calls.gets.push(url);
      if (url.startsWith('/lab-tests?')) return { data: { rows: catalog.filter((t) => t.is_active !== 0) } };
      if (url.startsWith('/lab-tests')) return { data: { rows: catalog } };
      if (url.startsWith('/lab-test-categories')) return { data: { rows: labCategories } };
      if (url.startsWith('/patients/')) return { data: patientRow || null };
      if (url.startsWith('/patients?')) return { data: { rows: searchRows } };
      if (url.startsWith('/lab-orders/')) return { data: orderRow };
      return { data: { rows: [] } };
    },
    post: async (url, body) => { calls.posted.push({ url, body }); return { data: { id: 99 } }; },
    put: async () => ({}),
  },
  ERP: {
    can: (p) => (p === '*' ? superAdmin : !denied.has(p)),
    route: () => { calls.routes += 1; },
    session: { user: { id: 1 }, context: { branch_id: 1 }, company: { currency: 'USD' } },
  },
  UI: {
    esc: (s) => String(s ?? ''),
    money: (v) => Number(v || 0).toFixed(2),
    initials: (n) => String(n || '?').slice(0, 2),
    rowsFrom: (res) => res?.data?.rows || [],
    loading: () => '',
    empty: (t) => String(t || ''),
    date: () => '',
    dateTime: () => '',
    nameLink: (href, text) => `<a href="${href}">${text}</a>`,
    idLink: (text) => `<span>${text}</span>`,
    toast: (m) => calls.toasts.push(m),
    error: (e) => { throw e instanceof Error ? e : new Error(String(e)); },
    pageHead: (o) => `<head actions="${o.actions || ''}">`,
    pills: () => '',
    selectOptions: () => '<option></option>',
    withBusy: (btn, fn) => fn(),
    initSelect2Ajax: (sel, opts) => calls.selects.push(Object.assign({ selKey: sel && sel.key }, opts)),
    quickAdd: async (key, target) => { calls.quickAdds.push(key); calls.targets.push(target); return { id: 7, name: 'Microbiology' }; },
    // A confirmed dialog hands the page the API payload it painted from, which
    // is what lets a self-write mark itself and skip the live refetch.
    confirmApi: async (opts = {}) => { calls.confirmed = (calls.confirmed || 0) + 1; calls.confirmOpts = opts; return { data: orderRow }; },
    viewModal: async (title, body) => { calls.views.push({ title, body }); return makeEl('erpViewModal'); },
    modalForm: async (title, html, onSubmit, opts) => {
      captured.titles.push(title);
      captured.html = html;
      captured.onSubmit = onSubmit;
      captured.opts = opts;
      selMap = {};                                             // fresh modal DOM
      groups = {};                                             // …and fresh buttons
      seedButtons(html, 'lab-disc-btn', 'data-mode');
      seedButtons(html, 'lab-prio-btn', 'data-priority');
      Object.keys(s2Handlers).forEach((k) => delete s2Handlers[k]);
      els.erpModal = makeEl('erpModal');
      return els.erpModal;
    },
  },
  DT: {
    server: (selector, opts) => { captured.dt.push(opts); },
    on: () => {},
    statusBadge: (s) => s,
    rowActions: (row, acts) => acts,
    actionCol: () => ({}),
    icon: () => '',
    refCell: (v) => String(v || ''),
    emptyCell: (v) => String(v || ''),
    pill: (v) => String(v || ''),
    typeBadge: (v) => String(v || ''),
    stockQty: (v) => String(v ?? ''),
    stockStatus: () => '',
    invoiceDocBadge: () => '',
    invoicePayBadge: () => '',
    invoiceOverdueColumn: () => '',
    enhance: () => {},
  },
  // The router's page-scoped realtime subscription (pages.js) — recorded here so
  // a test can drive the live bus the way a second station would.
  Pages: {
    live: (spec, fn) => { calls.live.push({ spec, fn }); return () => {}; },
  },
};

vm.createContext(context);
vm.runInContext(code, context);

// The shared "Find patient" picker lives in clinic.js — load it into the same
// context (no top-level name clashes) so its search rows are covered too.
let clinicLoadError = '';
try {
  const clinicFile = path.join(__dirname, '..', 'frontend', 'assets', 'js', 'pages', 'clinic.js');
  vm.runInContext(fs.readFileSync(clinicFile, 'utf8'), context);
} catch (err) { clinicLoadError = err.message; }

const checks = [];
const check = (name, ok, extra = '') => { checks.push([name, !!ok, extra]); };
const cards = () => ((q('#labTestCats').innerHTML.match(/class="lab-tcard lab-test-card/g) || []).length);
const tick = () => new Promise((resolve) => setImmediate(resolve));

(async () => {
  const pages = context.Pages;
  // Fire a bound click handler the way a user click would.
  const click = (stub, extra = {}) => stub.fire('click', Object.assign(
    { currentTarget: stub, target: stub, preventDefault: () => {} }, extra,
  ));
  // The catalogue the order modal is driven with (same shape as GET /lab-tests).
  const testCatalog = () => ([
    { id: 1, code: 'GLU', name: 'Blood Glucose', category_name: 'Biochemistry', unit: 'mg/dL', reference_range: '70-110', specimen: 'Blood', price: 5 },
    { id: 3, code: 'LFT', name: 'Liver Function Test', category_name: 'Biochemistry', unit: 'U/L', reference_range: '-', specimen: 'Blood', price: 20 },
    { id: 4, code: 'CBC', name: 'Complete Blood Count', category_name: 'Hematology', unit: '', reference_range: '', specimen: 'Blood', price: 6 },
  ]);
  const testPatient = () => ({
    id: 9, full_name: 'Jane Doe', mrn: 'MRN-0009', age: 48, gender: 'female', phone: '555-0100',
    blood_group: 'O+', address: '12 Main St', city: 'Springfield', status: 'active', customer_code: 'C-9',
  });

  // --- Laboratory page tabs (from the earlier "New test" task) ------------
  await pages.laboratory(['tests']);
  await tick();                       // the catalogue is fetched, then painted
  const testsHtml = el('page').innerHTML;
  check('tests tab renders a New test button', testsHtml.includes('id="newLabTest"'));
  check('tests tab has no New lab order button', !testsHtml.includes('id="newLab"'));
  check('New test click handler bound', typeof el('newLabTest').handlers.click?.[0] === 'function');
  check(
    'the empty catalogue tells the user to add a test',
    String(el('labCatalogHost').innerHTML).includes('No tests in the catalog')
    && String(el('labCatalogHost').innerHTML).includes('New test'),
    String(el('labCatalogHost').innerHTML).slice(0, 70)
  );

  await Promise.all(el('newLabTest').fire('click', { currentTarget: el('newLabTest') }));
  check('New test opens the test form', captured.titles.at(-1) === 'Lab items registration', captured.titles.join(' | '));

  await pages.laboratory(['orders']);
  const ordersHtml = el('page').innerHTML;
  check('orders tab keeps New lab order button', ordersHtml.includes('id="newLab"'));
  check('orders tab has no New test button', !ordersHtml.includes('id="newLabTest"'));
  check('New lab order opens the redesigned modal directly', typeof el('newLab').handlers.click?.[0] === 'function');

  // --- New lab order modal -----------------------------------------------
  // The picker groups by category_id and takes the heading from the shared
  // category list (the same two calls the page makes), so the mock owns both.
  labCategories = [{ id: 1, name: 'Biochemistry' }, { id: 2, name: 'Hematology' }];
  catalog = [
    { id: 1, code: 'GLU', name: 'Blood Glucose', category_id: 1, category_name: 'Biochemistry', unit: 'mg/dL', reference_range: '70-110', specimen: 'Blood', price: 5 },
    { id: 2, code: 'LIP', name: 'Lipid Profile', category_id: 1, category_name: 'Biochemistry', unit: 'mg/dL', reference_range: '—', specimen: 'Blood', price: 15 },
    { id: 3, code: 'LFT', name: 'Liver Function Test', category_id: 1, category_name: 'Biochemistry', unit: 'U/L', reference_range: '—', specimen: 'Blood', price: 20 },
    { id: 4, code: 'CBC', name: 'Complete Blood Count', category_id: 2, category_name: 'Hematology', unit: '', reference_range: '', specimen: 'Blood', price: 6 },
    { id: 5, code: 'UA', name: 'Urinalysis', category_name: '', unit: '', reference_range: '', specimen: 'Urine', price: 3 },
  ];
  patientRow = {
    id: 9, full_name: 'Jane Doe', mrn: 'MRN-0009', age: 48, gender: 'female', phone: '555-0100',
    blood_group: 'O+', address: '12 Main St', city: 'Springfield', status: 'active', customer_code: 'C-9',
  };

  await pages.clinicNewLabOrder(9, 'Jane Doe', 55, 3);
  el('erpModal').fire('shown.bs.modal');

  check('large two-column modal shell', captured.opts?.size === 'erp-modal-xl', String(captured.opts?.size));
  check('save button, busy text and payload field names kept',
    captured.opts?.busyText === 'Submitting request...' && captured.opts?.submitText === 'Submit request'
    && captured.html.includes('name="patient_id"')
    && captured.html.includes('name="notes"')
    && captured.html.includes('name="priority"'));
  check('reusable render structure in place',
    captured.html.includes('lab-order-main') && captured.html.includes('lab-order-side')
    && captured.html.includes('labSummaryItems') && captured.html.includes('labPatientInfo'));
  check('patient search is an ajax lookup on /patients',
    calls.selects.at(-1)?.path === '/patients' && calls.selects.at(-1)?.queryKey === 'search',
    JSON.stringify(calls.selects.at(-1) || {}).slice(0, 80));
  check('tests grouped by their real category',
    q('#labTestCats').innerHTML.includes('Biochemistry') && q('#labTestCats').innerHTML.includes('Hematology'));
  check('tests without a category fall into Uncategorized', q('#labTestCats').innerHTML.includes('Uncategorized'));
  check('every catalogue test is rendered as a card', cards() === catalog.length, 'cards=' + cards());
  check('cards show reference range, unit and price',
    q('#labTestCats').innerHTML.includes('N: 70-110') && q('#labTestCats').innerHTML.includes('mg/dL')
    && q('#labTestCats').innerHTML.includes('5.00'));
  check('no hardcoded test data in the markup',
    !captured.html.includes('Blood Glucose') && !captured.html.includes('15.00'));
  check('patient details load into the patient card',
    q('#labPatientInfo').innerHTML.includes('Jane Doe') && q('#labPatientInfo').innerHTML.includes('O+')
    && q('#labPatientInfo').innerHTML.includes('48 yrs') && q('#labPatientInfo').innerHTML.includes('12 Main St, Springfield'));
  check('summary starts empty and the footer is locked',
    q('#labSummaryItems').innerHTML.includes('Pick tests') && q('form [type=submit]').disabled === true);

  // Pick tests through the real delegated change handler.
  const pick = (id, on) => q('#labTestCats').fire('change', { target: { closest: () => ({ value: String(id), checked: on }) } });
  pick(1, true);
  pick(3, true);

  check('selected cards switch to the is-on state (no full repaint)',
    q('.lab-tcard[data-test-id="1"]').classList.contains('is-on')
    && q('.lab-tcard[data-test-id="1"]').querySelector('.lab-tcard-box').checked === true
    && q('.lab-tcard[data-test-id="3"]').classList.contains('is-on'));
  check('summary lists each selected test with its price and meta line',
    q('#labSummaryItems').innerHTML.includes('Blood Glucose') && q('#labSummaryItems').innerHTML.includes('20.00')
    && q('#labSummaryItems').innerHTML.includes('N: 70-110') && q('#labSummaryItems').innerHTML.includes('data-remove="3"')
    && q('#labSummaryCount').textContent === '2 tests', String(q('#labSummaryCount').textContent));
  check('subtotal, tax and total follow the selection',
    q('#labSubtotal').textContent === '25.00' && q('#labTax').textContent === '0.00' && q('#labTotal').textContent === '25.00',
    `sub=${q('#labSubtotal').textContent} total=${q('#labTotal').textContent}`);
  check('counter shows selection progress',
    q('#labTestCount').textContent === '5 tests · 2 selected', q('#labTestCount').textContent);
  check('footer unlocks once the order is submittable', q('form [type=submit]').disabled === false);

  pick(1, true);
  check('re-selecting the same test cannot duplicate it',
    q('#labSubtotal').textContent === '25.00' && (q('#labSummaryItems').innerHTML.match(/lab-pick-main/g) || []).length === 2);

  q('#labSummaryItems').fire('click', { target: { closest: () => ({ dataset: { remove: '3' } }) } });
  check('remove drops the test from summary and card',
    q('#labSubtotal').textContent === '5.00' && !q('#labSummaryItems').innerHTML.includes('Liver Function Test')
    && !q('.lab-tcard[data-test-id="3"]').classList.contains('is-on')
    && q('.lab-tcard[data-test-id="3"]').querySelector('.lab-tcard-box').checked === false);

  q('#labTestSearch').value = 'urine';
  q('#labTestSearch').fire('input', {});
  check('search filters the catalogue',
    q('#labTestCats').innerHTML.includes('Urinalysis') && !q('#labTestCats').innerHTML.includes('Blood Glucose'));
  q('#labTestSearch').value = 'Biochemistry';
  q('#labTestSearch').fire('input', {});
  check('search also matches the category name', cards() === 3, 'cards=' + cards());
  q('#labTestSearch').value = 'zzz';
  q('#labTestSearch').fire('input', {});
  check('no match explains itself', q('#labTestCats').innerHTML.includes('No test matches'));
  q('#labTestSearch').value = '';
  q('#labTestSearch').fire('input', {});
  check('clearing the search restores the catalogue', cards() === catalog.length);

  q('#labOrderPriority').value = 'urgent';
  q('#labOrderNotes').value = 'fasting sample, please rush';
  await captured.onSubmit();
  let sent = calls.posted.at(-1) || { body: {} };
  check('submit posts to the same endpoint', sent.url === '/lab-orders', String(sent.url));
  check('payload keeps patient, visit, doctor and branch',
    sent.body.patient_id === '9' && sent.body.visit_id === 55 && sent.body.doctor_id === 3 && sent.body.branch_id === 1,
    JSON.stringify(sent.body).slice(0, 120));
  check('payload carries each test once',
    sent.body.items.length === 1 && sent.body.items[0].lab_test_id === '1', JSON.stringify(sent.body.items));
  check('payload keeps priority and notes',
    sent.body.priority === 'urgent' && sent.body.notes === 'fasting sample, please rush');
  check('success toast raised', calls.toasts.at(-1) === 'Lab order created');
  check('an untouched discount is left out of the payload', sent.body.discount_amount === undefined);

  // --- changing the patient must drop a foreign visit link ----------------
  patientRow = {
    id: 42, full_name: 'John Roe', mrn: 'MRN-0042', age: 61, gender: 'male', phone: '555-0142',
    blood_group: 'A-', address: '9 Oak Ave', city: 'Shelbyville', status: 'active',
  };
  await pages.clinicNewLabOrder(9, 'Jane Doe', 55, 3);
  el('erpModal').fire('shown.bs.modal');
  s2Handlers['select2:select']({ params: { data: { row: { id: 42, full_name: 'John Roe', mrn: 'MRN-0042', phone: '555-0142' } } } });
  await tick();
  check('patient card refreshes for the newly picked patient',
    q('#labPatientInfo').innerHTML.includes('John Roe') && q('#labPatientInfo').innerHTML.includes('A-')
    && q('#labPatientInfo').innerHTML.includes('61 yrs'));
  check('summary patient block follows along',
    q('#labSummaryPatient').innerHTML.includes('John Roe') && q('#labSummaryPatient').innerHTML.includes('61 yrs / Male'));
  q('#labTestCats').fire('change', { target: { closest: () => ({ value: '4', checked: true }) } });
  await captured.onSubmit();
  sent = calls.posted.at(-1) || { body: {} };
  check('switching patient clears the visit that belongs to the old one',
    sent.body.patient_id === '42' && sent.body.visit_id === undefined, JSON.stringify(sent.body).slice(0, 120));
  check('caller doctor id survives the patient switch', sent.body.doctor_id === 3);

  // --- empty catalogue ----------------------------------------------------
  catalog = [];
  await pages.clinicNewLabOrder();
  check('empty catalogue still explains itself',
    q('#labTestCats').innerHTML.includes('No tests in the catalog'));

  // --- the order form for a doctor: the patient lookup is scoped (mine=1) ---
  context.ERP.session.roles = [{ code: 'doctor' }];
  await pages.clinicNewLabOrder();
  el('erpModal').fire('shown.bs.modal');
  check('a doctor is told why the patient list is short', captured.html.includes('lab-scope'));
  check('and the lookup asks for their own patients only',
    calls.selects.at(-1)?.extra?.mine === 1, JSON.stringify(calls.selects.at(-1)?.extra || {}));
  const s2opts = calls.selects.at(-1) || {};
  check('every patient result shows the id, the name and the phone',
    s2opts.sub?.({ row: { id: 9, mrn: 'MRN-0009', phone: '555-0100' } }) === '#9 · MRN-0009 · 555-0100'
    && s2opts.map?.({ id: 9, full_name: 'Jane Doe' })?.text === 'Jane Doe'
    && s2opts.map?.({ id: 9, full_name: 'Jane Doe' })?.id === 9,
    typeof s2opts.sub === 'function' ? s2opts.sub({ row: { id: 9, mrn: 'MRN-0009', phone: '555-0100' } }) : String(s2opts.sub));
  check('a patient row without a number cannot leak a stray hash', s2opts.sub?.({}) === '');
  check('the picked patient keeps the phone visible in the field',
    s2opts.selection?.({ text: 'Jane Doe', row: { phone: '555-0100' } }) === 'Jane Doe · 555-0100'
    && s2opts.selection?.({ text: '', row: null }) === '',
    String(s2opts.selection?.({ text: 'Jane Doe', row: { phone: '555-0100' } })));
  superAdmin = true;                     // doctor login, but with the escape hatch
  await pages.clinicNewLabOrder();
  el('erpModal').fire('shown.bs.modal');
  check('a super admin is not scoped and sees no note',
    !captured.html.includes('lab-scope') && calls.selects.at(-1)?.extra?.mine === undefined,
    JSON.stringify(calls.selects.at(-1)?.extra || {}));
  context.ERP.session.roles = [];
  superAdmin = false;

  // --- order-level discount -------------------------------------------------
  catalog = testCatalog();
  patientRow = testPatient();
  await pages.clinicNewLabOrder(9, 'Jane Doe', 55, 3);
  el('erpModal').fire('shown.bs.modal');
  pick(1, true);                         // 5.00
  pick(3, true);                         // 20.00
  check('the discount box is offered to a user who may discount',
    captured.html.includes('labDiscountBox') && groups['.lab-disc-btn'].length === 2,
    'buttons=' + groups['.lab-disc-btn'].length);
  check('the amount box carries the company currency',
    captured.html.includes('id="labDiscountUnit">USD<')
    && groups['.lab-disc-btn'][0].classList.contains('is-on'));
  click(groups['.lab-disc-btn'][1]);
  check('percent mode clears the box and relabels it %',
    groups['.lab-disc-btn'][1].classList.contains('is-on') && !groups['.lab-disc-btn'][0].classList.contains('is-on')
    && q('#labDiscount').value === '' && q('#labDiscountUnit').textContent === '%');
  q('#labDiscount').value = '10';
  q('#labDiscount').fire('input', {});
  check('10% of the 25.00 subtotal comes off the total',
    q('#labDiscountValue').textContent === '-2.50' && q('#labTotal').textContent === '22.50',
    `${q('#labDiscountValue').textContent} / ${q('#labTotal').textContent}`);
  check('the hint shows the arithmetic behind the number',
    q('#labDiscountHint').textContent === '10% of 25.00 = 2.50', q('#labDiscountHint').textContent);
  click(groups['.lab-disc-btn'][0]);
  q('#labDiscount').value = '9999';
  q('#labDiscount').fire('input', {});
  check('an amount can never take the total below zero',
    q('#labTotal').textContent === '0.00' && q('#labDiscountHint').textContent === 'Capped at the 25.00 subtotal',
    q('#labTotal').textContent + ' / ' + q('#labDiscountHint').textContent);
  q('#labDiscount').fire('keydown', { key: 'Enter', preventDefault: () => { calls.prevented++; } });
  check('Enter inside the discount box cannot submit the order', calls.prevented === 1);
  click(q('#labDiscountClear'));
  check('the clear button drops the discount again',
    q('#labDiscount').value === '' && q('#labDiscountValue').textContent === '0.00'
    && q('#labTotal').textContent === '25.00' && q('#labDiscountRow').hidden === true);
  q('#labDiscount').value = '2.5';
  q('#labDiscount').fire('input', {});
  check('a live discount gets its own line in the totals',
    q('#labDiscountRow').hidden === false && q('#labDiscountValue').textContent === '-2.50');
  q('#labOrderNotes').value = 'discounted, walk-in';
  await captured.onSubmit();
  sent = calls.posted.at(-1) || { body: {} };
  check('the discount reaches the server as an absolute amount',
    sent.body.discount_amount === 2.5 && sent.body.items.length === 2, JSON.stringify(sent.body).slice(0, 110));

  // --- clear all ------------------------------------------------------------
  check('Clear all is offered while tests are picked', q('#labClearAllForm').hidden !== true);
  click(q('#labClearAllForm'));
  check('Clear all empties the order and locks the footer again',
    q('#labSubtotal').textContent === '0.00' && q('#labTotal').textContent === '0.00'
    && q('#labSummaryItems').innerHTML.includes('Pick tests') && q('#labSummaryCount').textContent === '0 tests'
    && q('#labSummaryPatient').innerHTML.includes('No patient selected')
    && q('form [type=submit]').disabled === true,
    q('#labSummaryCount').textContent);

  // --- without the permission ----------------------------------------------
  denied = new Set(['laborders.discount']);
  await pages.clinicNewLabOrder(9, 'Jane Doe', 55, 3);
  el('erpModal').fire('shown.bs.modal');
  check('no discount box without laborders.discount', !captured.html.includes('labDiscountBox'));
  check('the discount line stays hidden in the totals',
    captured.html.includes('id="labDiscountRow" hidden') && q('#labDiscountRow').hidden === true);
  denied = new Set();

  // --- quick-add a category from the test form ------------------------------
  await pages.laboratory(['tests']);
  await Promise.all(el('newLabTest').fire('click', { currentTarget: el('newLabTest') }));
  check('the test form keeps the category and its shortcut on one row',
    captured.html.includes('lab-cat-row') && captured.html.includes('id="labNewCategory"'));
  check('the category picker is a card grid, not a visible select',
    captured.html.includes('id="labCategoryCards"') && captured.html.includes('class="lab-cat-cards"')
    && captured.html.includes('lab-cat-card') && captured.html.includes('data-cat-id="1"'));
  check('the category select stays in the form for submission but is hidden',
    /<select[^>]*id="labTestCategory"[^>]*name="category_id"[^>]*class="lab-cat-native/.test(captured.html));
  q('#labCategoryCards').fire('click', {
    target: { closest: (sel) => (sel === '.lab-cat-card[data-cat-id]' ? { dataset: { catId: '2' } } : null) },
  });
  check('picking a category card sets the submitted category', q('#labTestCategory').value === '2',
    q('#labTestCategory').value);
  check('the unit is a picklist built from the shared list',
    captured.html.includes('<select id="labTestUnit" name="unit" class="form-select lab-opt-select lookup-skip">')
    && captured.html.includes('<option value="mmol/L">mmol/L</option>')
    && captured.html.includes('<option value="sec">sec</option>')
    && !captured.html.includes('labUnitList'),
    (captured.html.match(/<option value=/g) || []).length + ' options');
  check('specimen is a searchable picklist too',
    /<select[^>]*id="labTestSpecimen"[^>]*name="specimen"/.test(captured.html)
    && captured.html.includes('Select specimen')
    && !captured.html.includes('labSpecimenList'));
  check('both picklists have a compact + Add New panel',
    captured.html.includes('id="labSpecimenAdd"') && captured.html.includes('id="labSpecimenAddPanel"')
    && captured.html.includes('id="labUnitAdd"') && captured.html.includes('id="labUnitAddPanel"'));
  check('the test form heading is not repeated inside the modal body',
    !captured.html.includes('<h6>Lab items registration</h6>'));
  click(q('#labNewCategory'));
  await tick();
  check('the shortcut hands the shared quick-add the category select',
    calls.targets.at(-1) === q('#labTestCategory'), String(calls.targets.at(-1)));
  check('and asks quickAdd for a lab category',
    calls.quickAdds.at(-1) === 'lab_category', String(calls.quickAdds.at(-1)));
  check('the new category is confirmed and the button is usable again',
    calls.toasts.at(-1) === 'Category "Microbiology" added' && q('#labNewCategory').disabled === false,
    calls.toasts.at(-1));
  check('the form keeps every catalogue field the API accepts',
    ['labTestName', 'labTestCode', 'labTestCategory', 'labTestSpecimen', 'labTestUnit', 'labTestPrice']
      .every((id) => captured.html.includes('id="' + id + '"')),
    'name, code, category, specimen, unit, price');
  await context.labTestForm({ unit: 'kU/L', category_name: 'Microbiology' });
  check('a unit saved before the picklist existed stays selectable',
    captured.html.includes('<option value="kU/L" selected>kU/L</option>')
    && captured.html.includes('<option value="mg/dL">mg/dL</option>'));

  // --- result entry: the unit is a picklist, not free text ------------------
  orderRow = {
    id: 7, order_no: 'LAB-0007', status: 'processing', patient_id: 9, patient_name: 'Jane Doe',
    mrn: 'MRN-0009', doctor_name: 'Dr Who', order_date: '2026-01-02', priority: 'routine',
    visit_id: 55, visit_no: 'V-55', total_amount: 25, notes: 'walk-in',
    items: [
      { id: 11, test_name: 'Lipid Profile', test_code: 'LIP', specimen: 'Blood', status: 'sample_collected', result_unit: 'mg/dL', reference_range: '0-200' },
      { id: 12, test_name: 'Urinalysis', test_code: 'UA', specimen: 'Urine', status: 'ordered', result_unit: '', reference_range: '' },
    ],
  };
  const resultBtn = makeEl('lab-result');
  resultBtn.dataset = { id: '11', name: 'Lipid Profile', unit: 'mg/dL', ref: '0-200' };
  groups['.lab-result'] = [resultBtn];
  await pages.labOrderView(7);
  check('the order view lists the tests of the order',
    el('page').innerHTML.includes('Lipid Profile') && el('page').innerHTML.includes('sample_collected')
    && el('page').innerHTML.includes('Enter result') && el('page').innerHTML.includes('>Collect<'));
  check('Enter result is bound to the row it belongs to', resultBtn.handlers.click?.length === 1);
  click(resultBtn);
  check('the result form names the test that was clicked',
    /^Enter result/.test(String(captured.titles.at(-1))) && String(captured.titles.at(-1)).includes('Lipid Profile'),
    captured.titles.at(-1));
  check('the result form shows the unit and the range the test reports in',
    captured.html.includes('Unit:') && captured.html.includes('mg/dL')
    && captured.html.includes('Reference:') && captured.html.includes('0-200'));
  check('a numeric test asks for one measured value, no unit picker',
    captured.html.includes('class="form-control lab-res-value"') && !captured.html.includes('id="labResultUnit"'));
  // The submit handler reads the values back from the modal form (it is the same
  // handler the real modalForm passes `e.target` to), so hand it a scope.
  selMap['.lab-res-value'] = Object.assign(makeEl('lab-res-value'), { value: '185' });
  selMap['.lab-res-notes'] = Object.assign(makeEl('lab-res-notes'), { value: 'fasting' });
  await captured.onSubmit(
    { result_value: '185', result_unit: 'mg/dL', reference_range: '0-200', result_notes: 'fasting' },
    makeEl('labResultForm')
  );
  sent = calls.posted.at(-1) || { body: {} };
  check('the picked unit travels with the result to the item endpoint',
    sent.url === '/lab-orders/7/items/11/result' && sent.body.result_unit === 'mg/dL'
    && sent.body.result_value === '185', String(sent.url));
  check('a saved result is confirmed to the user', calls.toasts.at(-1) === 'Result saved');

  // A qualitative row (reference "Negative") swaps the number box for its choices.
  // The page looks the row up in the order payload, so add it there for this check.
  orderRow.items.push({
    id: 13, test_id: 46, test_name: 'Urine Culture', status: 'sample_collected', can_enter_result: true,
    result_unit: '', reference_range: 'Negative', price: 8,
  });
  const qualBtn = makeEl('lab-result');
  qualBtn.dataset = { id: '13', name: 'Urine Culture', unit: '', ref: 'Negative', status: 'sample_collected' };
  groups['.lab-result'] = [qualBtn];
  await pages.labOrderView(7);
  click(qualBtn);
  check('a qualitative test offers its possible answers instead of a number',
    captured.html.includes('type="radio"') && captured.html.includes('>Negative<')
    && captured.html.includes('>Positive<') && !captured.html.includes('inputmode="decimal"'));
  selMap['input[name="labModalRes_13"]:checked'] = Object.assign(makeEl('picked'), { value: 'Positive' });
  await captured.onSubmit({}, makeEl('labResultForm'));
  sent = calls.posted.at(-1) || { body: {} };
  check('a picked answer is posted as the result value',
    sent.url === '/lab-orders/7/items/13/result' && sent.body.result_value === 'Positive', String(sent.url));
  check('a test with no unit posts no unit key at all', sent.body.result_unit === undefined,
    String(sent.body.result_unit));
  orderRow.items.pop();                   // back to the two-test order for the rest of the run

  // --- result entry needs its own permission --------------------------------
  denied = new Set(['laborders.process']);
  await pages.labOrderView(7);
  check('without laborders.process nothing can be collected or entered',
    !el('page').innerHTML.includes('Enter result') && !el('page').innerHTML.includes('>Collect<')
    && !el('page').innerHTML.includes('>Process<'), el('page').innerHTML.length + ' chars');
  denied = new Set();

  // --- the shared "Find patient" picker (clinic.js) -------------------------
  check('clinic.js loads next to clinic-lab.js', !clinicLoadError, clinicLoadError);
  let picked = '';
  await pages.clinicPickPatient((id, name) => { picked = id + ':' + name; });
  el('erpModal').fire('shown.bs.modal');   // the picker boots when the modal is shown
  check('the picker posts into a patient_id field',
    captured.html.includes('name="patient_id"') && captured.html.includes('id="clinicPatPick"'));
  const pickSel = calls.selects.slice().reverse().find((s) => s.selKey === '#clinicPatPick') || {};
  check('Find patient is an ajax lookup on /patients, not a prefetched list',
    pickSel.path === '/patients' && pickSel.queryKey === 'search'
    && String(pickSel.extra?.per_page) === '200' && pickSel.minLength === 0,
    JSON.stringify({ path: pickSel.path, queryKey: pickSel.queryKey }));
  const pickOpt = pickSel.map ? pickSel.map({ id: 9, full_name: 'Jane Doe', mrn: 'MRN-0009', phone: '555-0100' }) : {};
  check('Find patient results show the id, the name and the phone',
    pickOpt.text === '9 — Jane Doe (555-0100)' && pickOpt.row?.id === 9, String(pickOpt.text));
  check('the option sub-line carries the MRN',
    pickSel.sub ? pickSel.sub(pickOpt).includes('MRN-0009') : false,
    String(pickSel.sub ? pickSel.sub(pickOpt) : '').slice(0, 60));
  const bareOpt = pickSel.map ? pickSel.map({ id: 42, full_name: 'No Contact' }) : {};
  check('a patient without an MRN or phone still shows the id and the name',
    bareOpt.text === '42 — No Contact', String(bareOpt.text));
  check('the picker still only calls back when a row is chosen', picked === '', picked);

  // --- laboratory workflow: exception statuses, context actions, history ----
  // One order in the exact shape the API now returns: a derived order status,
  // per-test capability, allowed transitions and the audit history.
  orderRow = {
    id: 8, order_no: 'LAB-0008', status: 'partially_completed', patient_id: 9, patient_name: 'Jane Doe',
    mrn: 'MRN-0009', doctor_name: 'Dr Who', order_date: '2026-01-03', priority: 'urgent',
    visit_id: 55, visit_no: 'V-55', total_amount: 40, notes: '',
    counts: { tests: 4, pending: 0, in_progress: 1, completed: 1, exceptions: 1, closed: 1 },
    history: [
      { id: 91, at: '2026-01-03 16:10:00', action: 'STATUS', item_id: 22, test_name: 'Urinalysis', from_status: 'processing', from_label: 'Processing', to_status: 'sample_lost', to_label: 'Sample lost', reason: 'Sample lost in laboratory', notes: 'Bench 2', value: null, user_id: 2, user_name: 'Lab Technician', label: 'Processing → Sample lost' },
      { id: 90, at: '2026-01-03 15:30:00', action: 'RECOLLECT', item_id: 21, test_name: 'Blood Glucose', to_status: 'recollection_required', to_label: 'Recollection required', reason: 'Insufficient sample', user_name: 'Lab Technician', label: 'Recollection requested' },
    ],
    items: [
      { id: 20, test_name: 'Lipid Profile', test_code: 'LIP', specimen: 'Blood', status: 'completed', status_label: 'Completed', result_value: '185', result_unit: 'mg/dL', result_at: '2026-01-03 14:00:00', technician_name: 'Tech One', reference_range: '0-200', price: 10, can_enter_result: false, can_request_recollection: false, allowed_transitions: [{ status: 'processing', label: 'Processing', reason_required: false }] },
      { id: 21, test_name: 'Blood Glucose', test_code: 'GLU', specimen: 'Blood', status: 'recollection_required', status_label: 'Recollection required', status_reason: 'Insufficient sample', status_at: '2026-01-03 15:30:00', status_by_name: 'Lab Technician', recollection_count: 1, price: 10, can_enter_result: false, can_request_recollection: false, allowed_transitions: [{ status: 'sample_collected', label: 'Sample collected', reason_required: false }, { status: 'patient_left', label: 'Patient left', reason_required: true }] },
      { id: 22, test_name: 'Urinalysis', test_code: 'UA', specimen: 'Urine', status: 'sample_lost', status_label: 'Sample lost', status_reason: 'Sample lost in laboratory', price: 10, can_enter_result: false, can_request_recollection: true, allowed_transitions: [{ status: 'recollection_required', label: 'Recollection required', reason_required: true }] },
      { id: 23, test_name: 'Urine Culture', test_code: 'UC', specimen: 'Urine', status: 'patient_refused', status_label: 'Patient refused', status_reason: 'Patient refused urine sample', price: 10, can_enter_result: false, can_request_recollection: false, allowed_transitions: [] },
    ],
  };
  calls.posted = [];
  calls.routes = 0;
  calls.live = [];
  groups['.lab-result'] = [];
  await pages.labOrderView(8);
  const wf = el('page').innerHTML;
  check('the bench screen shows the derived order status and what is outstanding',
    wf.includes('partially_completed') && wf.includes('Sample exceptions')
    && wf.includes('Closed without result') && wf.includes('On the bench'));
  check('the details panel carries patient, order, authorship and specimen facts',
    ['Patient ID', 'Age / Sex', 'Phone', 'Order date', 'Created by', 'Last updated', 'Specimen']
      .every((label) => wf.includes(label)));
  check('the tests table has separate code and specimen columns',
    wf.includes('<th>Code</th>') && wf.includes('<th>Specimen</th>')
    && wf.includes('<th>Reference</th>'));
  check('the order offers request and result printing',
    wf.includes('id="labPrintRequest"') && wf.includes('id="labPrintReport"'));
  check('every test keeps its own status and the reason of its exception',
    wf.includes('Sample lost') && wf.includes('Sample lost in laboratory')
    && wf.includes('Patient refused') && wf.includes('Insufficient sample'));
  check('a completed test offers its result, not result entry',
    wf.includes('View result') && !wf.includes('>Enter result<'));
  check('a lost sample offers the recollection request and the status modal',
    wf.includes('>Request recollection</button>') && wf.includes('>Update status</button>'));
  check('a terminal test still offers its details', wf.includes('>View details</button>'));
  check('the recollection attempt is visible on the row', wf.includes('recollection #1'));
  check('the status history is on the page with reason, user and label',
    wf.includes('Status history') && wf.includes('Processing → Sample lost')
    && wf.includes('Reason: <b>Sample lost in laboratory</b>') && wf.includes('by Lab Technician'));

  // --- real-time, without a browser refresh --------------------------------
  check('the detail page subscribes to its own order on the realtime bus',
    calls.live.length > 0 && calls.live.at(-1).spec.scope.lab_order_id === 8
    && calls.live.at(-1).spec.events.includes('lab_order_item.*'),
    JSON.stringify(calls.live.at(-1)?.spec || {}));
  calls.gets = [];
  calls.routes = 0;
  await calls.live.at(-1).fn([{ event: 'lab_order_item.status', family: 'lab_order_item', user_id: 99, scope: { lab_order_id: 8 } }], { gap: false });
  await tick();
  await tick();
  check('another station\'s change refetches and repaints without a page refresh',
    calls.gets.includes('/lab-orders/8') && calls.routes === 0
    && calls.toasts.at(-1) === 'This lab order was just updated',
    JSON.stringify(calls.gets));
  // A gap (tab was too far behind) must repaint from a fresh payload as well.
  calls.gets = [];
  await calls.live.at(-1).fn(null, { gap: true });
  await tick();
  await tick();
  check('a missed batch (gap) repaints from the server too', calls.gets.includes('/lab-orders/8'), JSON.stringify(calls.gets));

  // --- the Update status modal ---------------------------------------------
  const statusBtn = makeEl('lab-status');
  statusBtn.dataset = { id: '21', name: 'Blood Glucose' };
  groups['.lab-status'] = [statusBtn];
  await pages.labOrderView(8);
  click(statusBtn);
  check('Update status opens the status modal for the clicked test',
    captured.titles.at(-1) === 'Update laboratory test' && captured.html.includes('Blood Glucose'),
    String(captured.titles.at(-1)));
  check('the picklist offers only the transitions the backend allows',
    captured.html.includes('>Sample collected</option>') && captured.html.includes('Patient left')
    && !captured.html.includes('>Completed'));
  check('a status that demands a reason is flagged in the picklist',
    /data-reason="1"[^>]*>Patient left \*</.test(captured.html)
    && /data-reason="0"[^>]*>Sample collected</.test(captured.html));
  check('the reason box offers the laboratory reason prompts',
    captured.html.includes('<datalist id="labReasonHints">')
    && captured.html.includes('Patient left before sample collection'));
  check('the modal states that payment is not touched here',
    captured.html.includes('payment is tracked separately'));
  await captured.onSubmit({ status: 'patient_left', reason: 'Patient left before sample collection', notes: 'Reception informed' });
  let wfSent = calls.posted.at(-1) || { body: {} };
  check('saving a status posts status + reason + notes to that test',
    wfSent.url === '/lab-orders/8/items/21/status' && wfSent.body.status === 'patient_left'
    && wfSent.body.reason === 'Patient left before sample collection' && wfSent.body.notes === 'Reception informed',
    String(wfSent.url));
  check('a saved status never reloads the browser page', calls.routes === 0, String(calls.routes));

  // --- Sample lost → request recollection ----------------------------------
  const recollectBtn = makeEl('lab-recollect');
  recollectBtn.dataset = { id: '22' };
  groups['.lab-recollect'] = [recollectBtn];
  await pages.labOrderView(8);
  calls.posted = [];
  click(recollectBtn);
  await tick();
  check('Request recollection asks the user to confirm', (calls.confirmed || 0) > 0);
  const recReq = calls.confirmOpts?.request ? await calls.confirmOpts.request() : null;
  wfSent = calls.posted.at(-1) || { body: {} };
  check('the recollection carries the reason of the failed sample',
    wfSent.url === '/lab-orders/8/items/22/recollect' && wfSent.body.reason === 'Sample lost in laboratory',
    String(wfSent.url));
  check('and it resolves through the API', !!recReq);

  // --- no duplicate submissions -------------------------------------------
  // Collect asks for confirmation first (a modal dialog is itself the
  // double-click guard), so two clicks must post nothing and one confirmation
  // must post exactly once.
  const realPost = context.AppAPI.post;
  context.AppAPI.post = (url, body) => {
    calls.posted.push({ url, body });
    return Promise.resolve({ data: orderRow });
  };
  const collectBtn = makeEl('lab-collect');
  collectBtn.dataset = { id: '21' };
  groups['.lab-collect'] = [collectBtn];
  await pages.labOrderView(8);
  calls.posted = [];
  click(collectBtn);
  click(collectBtn);
  await tick();
  check('clicking Collect asks first instead of posting straight away',
    calls.posted.length === 0 && typeof calls.confirmOpts?.request === 'function', String(calls.posted.length));
  const collected = calls.confirmOpts?.request ? await calls.confirmOpts.request() : null;
  await tick();
  check('one confirmation posts the status change exactly once',
    calls.posted.length === 1 && !!collected, String(calls.posted.length));
  context.AppAPI.post = realPost;

  // --- real-time: our own write needs no second fetch ----------------------
  calls.gets = [];
  await calls.live.at(-1).fn([{ event: 'lab_order_item.status', family: 'lab_order_item', user_id: 1, scope: { lab_order_id: 8 } }], { gap: false });
  await tick();
  check('our own write is not fetched twice (no repaint storm)', calls.gets.length === 0, JSON.stringify(calls.gets));

  // --- cancelling the whole order ------------------------------------------
  click(el('labCancel'));
  check('cancelling an order asks for a reason in a modal, not a bare confirm',
    captured.titles.at(-1) === 'Cancel lab order' && captured.html.includes('name="reason"'), String(captured.titles.at(-1)));
  await captured.onSubmit({ reason: 'Ordered in error', notes: 'Duplicate request' });
  wfSent = calls.posted.at(-1) || { body: {} };
  check('the order cancel carries its reason for the audit trail',
    wfSent.url === '/lab-orders/8/cancel' && wfSent.body.reason === 'Ordered in error', String(wfSent.url));

  // --- result entry stays impossible for a missing sample -------------------
  const lostResult = makeEl('lab-result');
  lostResult.dataset = { id: '22', name: 'Urinalysis', unit: '', ref: '' };
  groups['.lab-result'] = [lostResult];
  await pages.labOrderView(8);
  const titlesBefore = captured.titles.length;
  click(lostResult);
  check('Enter result refuses a test whose sample is gone',
    calls.toasts.at(-1) === 'This test cannot receive a result in its current status'
    && captured.titles.length === titlesBefore, String(calls.toasts.at(-1)));

  // --- bulk "Enter results" + tests-table filter ----------------------------
  orderRow = {
    id: 9, order_no: 'LAB-0009', status: 'partially_completed', patient_id: 9, patient_name: 'Jane Doe',
    mrn: 'MRN-0009', doctor_name: 'Dr Who', order_date: '2026-01-03', priority: 'routine', total_amount: 35,
    items: [
      { id: 20, test_name: 'Haemoglobin', test_code: 'HB', specimen: 'Blood', status: 'completed', result_value: '13.5', result_unit: 'g/dL', reference_range: '12-16', can_enter_result: false, can_amend_result: true },
      { id: 21, test_name: 'Urine Culture', test_code: 'UC', specimen: 'Urine', status: 'sample_collected', reference_range: 'Negative', can_enter_result: true },
      { id: 22, test_name: 'Stool Culture', test_code: 'SC', specimen: 'Stool', status: 'processing', reference_range: 'Negative', can_enter_result: true },
    ],
  };
  const chipCompleted = makeEl('chip-completed');
  chipCompleted.dataset = { testFilter: 'completed' };
  groups['[data-test-filter]'] = [chipCompleted];
  const rowDone = makeEl('row-done');
  rowDone.dataset = { itemId: '20', bucket: 'completed', search: 'haemoglobin hb blood' };
  const rowBench = makeEl('row-bench');
  rowBench.dataset = { itemId: '21', bucket: 'bench', search: 'urine culture uc urine' };
  groups['tr[data-item-id]'] = [rowDone, rowBench];
  await pages.labOrderView(9);
  const bulkHtml = el('page').innerHTML;
  check('the order page offers one "Enter results" button for the tests still waiting',
    bulkHtml.includes('id="labEnterAll"') && bulkHtml.includes('Enter results (2)'));
  check('that button counts only the tests that can still take a result',
    !bulkHtml.includes('Enter results (3)') && !bulkHtml.includes('Enter results (1)'));
  check('every test row carries its filter bucket, including the released one',
    bulkHtml.includes('data-bucket="completed"') && bulkHtml.includes('data-bucket="bench"'));
  check('the filter chips count each bucket',
    /data-test-filter="completed">.*?Completed<span>1<\/span>/.test(bulkHtml)
    && /data-test-filter="bench">.*?On the bench<span>2<\/span>/.test(bulkHtml)
    && /data-test-filter="all">.*?All<span>3<\/span>/.test(bulkHtml));
  click(chipCompleted);
  check('a chip hides the tests of every other bucket',
    rowBench.hidden === true && rowDone.hidden === false && chipCompleted.classList.contains('active'));

  click(el('labEnterAll'));
  check('Enter results opens one sheet titled with the waiting count',
    /^Enter result — all tests \(2\)$/.test(String(captured.titles.at(-1))), captured.titles.at(-1));
  check('the sheet lists only the tests that still need a value',
    captured.html.includes('Urine Culture') && captured.html.includes('Stool Culture')
    && !captured.html.includes('Haemoglobin'));
  check('the sheet says the released result is left untouched',
    captured.html.includes('1 released result is left untouched'), captured.html.slice(0, 160));
  selMap['input[name="labBulk_21"]:checked'] = Object.assign(makeEl('pick-21'), { value: 'Positive' });
  selMap['input[name="labBulk_22"]:checked'] = Object.assign(makeEl('pick-22'), { value: 'Negative' });
  const postsBefore = calls.posted.length;
  await captured.onSubmit({}, makeEl('labBulkForm'));
  const bulkPosts = calls.posted.slice(postsBefore);
  check('saving the sheet posts one result per filled test, in order',
    bulkPosts.length === 2
    && bulkPosts[0].url === '/lab-orders/9/items/21/result' && bulkPosts[0].body.result_value === 'Positive'
    && bulkPosts[1].url === '/lab-orders/9/items/22/result' && bulkPosts[1].body.result_value === 'Negative',
    JSON.stringify(bulkPosts.map((p) => p.url)));
  check('the released test is never posted again', !bulkPosts.some((p) => p.url.includes('/items/20/')));
  check('the bulk save is confirmed once for the whole sheet', calls.toasts.at(-1) === '2 results saved',
    calls.toasts.at(-1));

  // An empty sheet is refused before any request leaves the browser.
  const postsBeforeEmpty = calls.posted.length;
  let emptyErr = null;
  click(el('labEnterAll'));
  try {
    await captured.onSubmit({}, makeEl('labBulkForm'));
  } catch (err) {
    emptyErr = err;
  }
  check('an empty sheet saves nothing and says why',
    calls.posted.length === postsBeforeEmpty && emptyErr?.message === 'Enter at least one result before saving',
    String(emptyErr?.message || ''));

  // --- report -------------------------------------------------------------
  let failed = 0;
  for (const [name, ok, extra] of checks) {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  }
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();



