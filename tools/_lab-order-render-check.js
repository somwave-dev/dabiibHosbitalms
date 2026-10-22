/* Headless render check for the redesigned New lab order form.
 * Run: node tools/_lab-order-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass) => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name);
};

// ---- minimal DOM: every selector gets a stable fake element -----------------
const nodes = new Map();
function fakeEl(sel) {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel,
      dataset: {},
      style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      children: [],
      handlers: {},
      hidden: true,
      checked: false,
      disabled: false,
      value: '',
      textContent: '',
      innerHTML: '',
      appendChild(child) { this.children.push(child); },
      insertAdjacentHTML() {},
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      dispatch(type, ev) { (this.handlers[type] || []).forEach((fn) => fn(ev)); },
      removeEventListener() {},
      focus() {},
      closest: () => null,
      querySelector: (s) => fakeEl(s),
      querySelectorAll: () => [],
    });
  }
  return nodes.get(sel);
}

const modal = { html: '', submit: null, opts: null };
const patient = {
  id: 41, full_name: 'Ahmed Mohamed Ali', mrn: 'MRN-0041', age: 33,
  gender: 'male', phone: '0612345678', status: 'active',
};
const tests = [
  { id: 1, name: 'Complete blood count', code: 'CBC', specimen: 'Blood', reference_range: '4.0–11.0', result_unit: '10^9/L', price: 12, category_id: 1, is_active: 1 },
  { id: 2, name: 'Fasting glucose', code: 'FBS', specimen: 'Serum', reference_range: '70–99', result_unit: 'mg/dL', price: 6, category_id: 1, is_active: 1 },
];

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document: {
    addEventListener() {},
    getElementById: () => fakeEl('#page'),
    querySelector: (s) => fakeEl(s),
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: { hash: '#/laboratory/orders' },
  navigator: {},
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  Option: class Option { constructor(text, value) { this.text = text; this.value = value; } },
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    money: (v) => '$' + Number(v || 0).toFixed(2),
    qty: (v) => String(v ?? 0),
    initials: (v) => String(v || '?').slice(0, 1).toUpperCase(),
    humanize: (v) => String(v || ''),
    badge: (v) => `<span class="badge">${v}</span>`,
    idLink: (v) => String(v),
    nameLink: (href, name) => `<a href="${href}">${name}</a>`,
    date: (v) => String(v || ''),
    isoDate: () => '2026-10-21',
    toast() {},
    error() {},
    alertHtml: (m) => String(m),
    errorHtml: (e) => String(e && e.message ? e.message : e),
    rowsFrom: (res) => {
      const d = res?.data;
      return Array.isArray(d) ? d : (d?.rows || []);
    },
    modalForm: async (title, html, submit, opts) => {
      modal.html = html;
      modal.submit = submit;
      modal.opts = opts || {};
      return fakeEl('#modal');
    },
    initSelect2Ajax() {},
    viewModal: async () => fakeEl('#view'),
    qrUrl: async () => 'data:image/png;base64,TESTQR',
    resolveDocLogoSrc: async () => 'data:image/png;base64,TESTLOGO',
    pills: () => '',
    pageHead: () => '',
  },
  ERP: {
    can: () => true,
    session: { roles: [], company: { name: 'seven12 Clinic', currency: '$' }, context: { branch_id: 1 }, user: { id: 1, username: 'daha' } },
    brandShort: () => 'seven12',
    route() {},
  },
  AppAPI: {
    get: async (url) => {
      if (String(url).includes('/lab-tests')) return { data: { rows: tests } };
      if (String(url).includes('/lab-test-categories')) return { data: { rows: [{ id: 1, name: 'Haematology' }] } };
      if (String(url).includes('/patients/')) return { data: patient };
      return { data: {} };
    },
    post: async () => ({ data: {} }),
  },
  Pages: {},
};
// Minimal jQuery surface: the patient picker binds its select2 handlers this way.
sandbox.jqHandlers = [];
sandbox.jQuery = sandbox.$ = (el) => ({
  hasClass: () => false,
  on: (evt, fn) => { sandbox.jqHandlers.push({ el, evt, fn }); return { val: () => ({ trigger() {} }) }; },
  val: () => ({ trigger() {} }),
  select2: () => {},
});
sandbox.jQuery.fn = {};
sandbox.printWin = null;
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/clinic-lab.js'), 'utf8'), sandbox);

(async () => {
  await sandbox.Pages.clinicNewLabOrder(null, null, null, null);

  const html = modal.html;
  ok('modal rendered', html.length > 1000);
  ok('two-column request grid', html.includes('class="lab-order-grid"') && html.includes('lab-order-main') && html.includes('lab-order-side'));
  ok('sticky summary panel', html.includes('class="lab-summary"'));
  ok('searchable patient picker', html.includes('id="labOrderPatient"') && html.includes('lab-patient'));
  ok('inline validation slot', html.includes('id="labFormError"'));
  ok('clear + print actions', html.includes('id="labClearAllForm"') && html.includes('id="labPrint"'));
  ok('readiness hint', html.includes('id="labReadyHint"'));
  ok('submit text', modal.opts.submitText === 'Submit request' && /Submitting request/.test(modal.opts.busyText || ''));
  ok('markup balanced', (() => {
    const voids = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
    const re = /<\/?([a-zA-Z0-9]+)\b[^>]*?(\/?)>/g;
    const stack = [];
    let m;
    while ((m = re.exec(html))) {
      const tag = m[1].toLowerCase();
      if (voids.has(tag) || m[2] === '/') continue;
      if (html[m.index + 1] === '/') {
        if (stack.pop() !== tag) return false;
      } else stack.push(tag);
    }
    return stack.length === 0;
  })());

  // The catalogue block is filled after the modal opens.
  const cats = nodes.get('#labTestCats')?.innerHTML || '';
  ok('tests grouped by category', cats.includes('Haematology'));
  ok('each category renders as a collapsible card', cats.includes('data-cat-toggle') && cats.includes('lab-cat-body'));
  ok('checkbox cards', (cats.match(/lab-tcard-box/g) || []).length === tests.length);
  ok('normal range column', cats.includes('N: 4.0–11.0') && cats.includes('N: 70–99'));
  ok('unit column', cats.includes('10^9/L') && cats.includes('mg/dL'));
  ok('price column', cats.includes('$12.00') && cats.includes('$6.00'));

  // Validation: submitting an empty request must explain itself and never POST.
  let posted = 0;
  sandbox.AppAPI.post = async () => { posted++; return { data: {} }; };
  let error = null;
  try {
    await modal.submit();
  } catch (err) {
    error = err;
  }
  ok('empty submit rejected', !!error && /patient/i.test(error.message));
  ok('empty submit shows inline error', (nodes.get('#labFormError')?.innerHTML || '').includes('Select a patient'));
  ok('empty submit makes no API call', posted === 0);

  // ---- selection → totals, duplicate guard and clear -----------------------
  const pick = (id, checked) => nodes.get('#labTestCats').dispatch('change', {
    target: { closest: (sel) => (sel === '.lab-tcard-box' ? { value: String(id), checked } : null) },
  });
  pick(1, true);
  ok('selection updates the summary count', nodes.get('#labSummaryCount').textContent === '1 test');
  ok('selection updates subtotal', nodes.get('#labSubtotal').textContent === '$12.00');
  ok('selection updates tax', nodes.get('#labTax').textContent === '$0.00');
  ok('selection updates total', nodes.get('#labTotal').textContent === '$12.00');
  pick(1, true);   // the same test cannot be added twice
  ok('duplicate selection ignored', nodes.get('#labSummaryCount').textContent === '1 test');
  pick(2, true);
  ok('second test adds up', nodes.get('#labSubtotal').textContent === '$18.00' && nodes.get('#labTotal').textContent === '$18.00');
  pick(2, false);
  ok('unselecting removes the line', nodes.get('#labTotal').textContent === '$12.00');

  // ---- patient selection → printable request ------------------------------
  sandbox.window.open = () => (sandbox.printWin = {
    html: '',
    printed: false,
    document: { write(h) { sandbox.printWin.html = h; }, close() {} },
    focus() {},
    print() { sandbox.printWin.printed = true; },
  });
  nodes.get('#modal').dispatch('shown.bs.modal', {});
  const pickPatient = sandbox.jqHandlers.find((h) => h.evt === 'select2:select');
  ok('patient picker is wired', !!pickPatient);
  if (pickPatient) {
    pickPatient.fn({ params: { data: { row: patient } } });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  nodes.get('#labPrint').dispatch('click', {});
  // printRequest is async (it resolves the logo + QR first).
  await new Promise((resolve) => setTimeout(resolve, 0));
  const printed = sandbox.printWin?.html || '';
  ok('print builds the request slip', printed.includes('Laboratory test request') && printed.includes('Normal range'));
  ok('print embeds the clinic logo', printed.includes('TESTLOGO'));
  ok('print embeds a draft-summary QR', printed.includes('TESTQR') && printed.includes('Request summary'));
  ok('print uses bordered patient and item tables', printed.includes('class="info"') && printed.includes('class="items"'));
  ok('print names the patient', printed.includes('Ahmed Mohamed Ali') && printed.includes('MRN-0041'));
  ok('print lists the selected test', printed.includes('Complete blood count'));
  ok('print shows the total', printed.includes('$12.00'));
  ok('print prints a calculated grand total', /class="row grand"[\s\S]*?\$12\.00/.test(printed));
  await new Promise((resolve) => setTimeout(resolve, 320));
  ok('print sends it to the printer', sandbox.printWin?.printed === true);

  nodes.get('#labClearAllForm').dispatch('click', {});
  ok('clear empties the totals', nodes.get('#labSubtotal').textContent === '$0.00' && nodes.get('#labTotal').textContent === '$0.00');
  ok('clear empties the summary', nodes.get('#labSummaryCount').textContent === '0 tests');
  ok('clear unchecks the cards', !(nodes.get('#labTestCats').innerHTML || '').includes('lab-tcard is-on'));
  ok('clear keeps the readiness hint', nodes.get('#labReadyHint').hidden === false);

  console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll lab order checks passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => {
  console.error('lab order check crashed:', err);
  process.exit(1);
});
