/**
 * Throwaway check for the "New prescription" modal (clinic.js). The medicine
 * picker reads the live catalog: GET /products/lookup answers with a plain list
 * inside `data`, so the page has to normalise it (UI.rowsFrom) and paint the
 * options with UI.productSelectOptions — the old `meds.data.rows` read left the
 * picker empty, which is what this file keeps an eye on.
 *
 *   node tools/clinic-rx-check.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const calls = { gets: [], posts: [], toasts: [], clears: 0, select2: [], routes: 0 };
const captured = { modals: 0, onSubmit: null, opts: null };
let failLookup = null;      // message AppAPI.get('/products/lookup') should throw
let catalogOverride = null; // replace the product rows the catalog returns
let view = {};              // the elements of the modal currently under test

// --- a DOM small enough to reason about -------------------------------------
const parseOptions = (el) => {
  const out = [];
  const re = /<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g;
  let m;
  while ((m = re.exec(el.innerHTML))) {
    const attrs = {};
    const are = /([a-z-]+)="([^"]*)"/g;
    let a;
    while ((a = are.exec(m[2]))) attrs[a[1]] = a[2];
    out.push({
      value: m[1],
      textContent: m[3],
      selected: /\bselected\b/.test(m[2]),
      getAttribute: (name) => (name in attrs ? attrs[name] : null),
    });
  }
  el.options = out;
  el.selectedIndex = out.findIndex((o) => o.selected);
};

function makeEl(key, opts = {}) {
  const classes = new Set();
  const el = {
    key,
    handlers: {},
    dataset: {},
    attrs: opts.attrs || {},
    value: '',
    textContent: '',
    title: '',
    options: [],
    selectedIndex: -1,
    _html: opts.html || '',
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, on) => (on === undefined ? !classes.has(c) : !!on),
    },
    addEventListener(ev, fn) { (el.handlers[ev] = el.handlers[ev] || []).push(fn); },
    appendChild() {},
    insertAdjacentHTML(_pos, html) { el.innerHTML = el._html + html; },
    closest: () => null,
    focus() {},
    getAttribute: (name) => (name in el.attrs ? el.attrs[name] : null),
    querySelector: opts.querySelector || (() => null),
    querySelectorAll: opts.querySelectorAll || (() => []),
    parentElement: { remove: () => {} },
    fire(ev, payload) { return (el.handlers[ev] || []).map((fn) => fn(payload)); },
  };
  Object.defineProperty(el, 'innerHTML', {
    get: () => el._html,
    set: (html) => { el._html = String(html); if (opts.options) parseOptions(el); },
  });
  if (opts.options) parseOptions(el);
  return el;
}

// `<tr data-pid="623">…</tr>` lines currently in the prescription table.
const rxRows = (html) => {
  const out = [];
  const re = /<tr data-pid="(\d+)">([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(html))) out.push({ pid: m[1], html: m[0] });
  return out;
};

// What the browser would read out of a rendered line's four inputs.
const rowStub = (row) => ({
  dataset: { pid: row.pid },
  querySelector: (sel) => ({
    '[data-qty]': { value: '1' },
    '[data-dose]': { value: '1 tab' },
    '[data-freq]': { value: '3x/day' },
    '[data-dur]': { value: '7 days' },
  }[sel] || null),
});

// Each modalForm() gets a fresh modal DOM, like the real one rebuilding #erpModal.
const buildModal = () => {
  const removeBtns = new Map();   // data-pid → the .rx-remove button the page wires up
  const removeButton = (row) => {
    if (!removeBtns.has(row.pid)) {
      removeBtns.set(row.pid, {
        onclick: null,
        closest: () => ({ remove: () => { body.innerHTML = body.innerHTML.replace(row.html, ''); removeBtns.delete(row.pid); } }),
      });
    }
    return removeBtns.get(row.pid);
  };
  const body = makeEl('rxBody', {
    html: '<tr><td colspan="6" class="text-muted text-center py-3">No medicines added yet.</td></tr>',
    querySelectorAll: (sel) => (sel === '.rx-remove' ? rxRows(body.innerHTML).map(removeButton) : []),
    querySelector: (sel) => {
      const dup = /^tr\[data-pid="(\d+)"\]$/.exec(sel);
      if (dup) {
        return rxRows(body.innerHTML).some((r) => r.pid === dup[1]) ? { dataset: { pid: dup[1] } } : null;
      }
      if (sel !== 'td[colspan]') return null;
      if (!body.innerHTML.includes('colspan')) return null;
      return { parentElement: { remove: () => { body.innerHTML = body.innerHTML.replace(/<tr><td colspan[\s\S]*?<\/tr>/, ''); } } };
    },
  });
  const pick = makeEl('rxMedPick', { attrs: { placeholder: 'Search a medicine\u2026' }, options: true });
  const note = makeEl('rxMedNote');
  note.textContent = 'Loading the medicines catalog\u2026';
  const add = makeEl('rxAdd');
  const notes = makeEl('rxNotes');
  const modal = makeEl('erpModal', {
    querySelector: (sel) => ({
      '#rxMedPick': pick, '#rxMedNote': note, '#rxBody': body, '#rxAdd': add, '[name=notes]': notes,
    }[sel] || null),
    querySelectorAll: (sel) => (sel === '#rxBody tr[data-pid]' ? rxRows(body.innerHTML).map(rowStub) : []),
  });
  view = { modal, pick, note, body, add, notes };
  return modal;
};

// --- the app globals clinic.js expects --------------------------------------
const chain = () => {
  const self = {
    hasClass: () => false,
    select2: (opt) => { if (opt && typeof opt === 'object') calls.select2.push(opt); return self; },
    val: (v) => { if (v === '') calls.clears++; return self; },
    trigger: () => self,
    on: () => self,
    find: () => self,
    text: () => self,
    data: (k) => (k === 'select2' ? { select2: true } : null),
  };
  return self;
};
const jq = () => chain();
jq.fn = { select2: () => {} };
jq.trim = (s) => String(s ?? '').trim();

const productRows = [
  { id: 623, name: 'Conex -40mg injection', sku: 'SKU-00001', barcode: '', sale_price: 12, cost_price: 9, unit_id: 3, product_type: 'stock' },
  { id: 624, name: 'Metronidazole infution 100ml', sku: 'SKU-00002', barcode: '', sale_price: 0, cost_price: 0, unit_id: 3, product_type: 'stock' },
  { id: 900, name: 'Consultation fee', sku: '', barcode: '', sale_price: 20, cost_price: 0, product_type: 'service' },
];

const context = {
  console,
  setTimeout: (fn) => fn(),
  clearTimeout: () => {},
  $: jq,
  window: { jQuery: jq },
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    body: makeEl('body'),
  },
  AppAPI: {
    get: async (url) => {
      calls.gets.push(url);
      if (url.startsWith('/products/lookup')) {
        if (failLookup) throw new Error(failLookup);
        return { success: true, message: 'OK', data: catalogOverride || productRows };
      }
      return { success: true, data: [] };
    },
    post: async (url, body) => { calls.posts.push({ url, body }); return { data: { id: 5 } }; },
  },
  ERP: {
    can: () => true,
    route: () => { calls.routes++; },
    session: { user: { id: 1 }, context: { branch_id: 4 } },
  },
  DT: {},
  Pages: {},
};

vm.createContext(context);
vm.runInContext(read(path.join('frontend', 'assets', 'js', 'core', 'components.js')), context);

// Keep the real UI helpers (esc / money / rowsFrom / productSelectOptions /
// initSelect2) and only stand in for the parts that paint the whole app shell.
// components.js publishes the object it built on window.UI.
const UI = context.window.UI;
UI.modalForm = async (title, html, onSubmit, opts) => {
  captured.modals++;
  captured.html = html;
  captured.onSubmit = onSubmit;
  captured.opts = opts;
  return buildModal();
};
UI.toast = (msg) => calls.toasts.push(msg);
UI.error = (err) => { throw (err instanceof Error ? err : new Error(String(err))); };

vm.runInContext(read(path.join('frontend', 'assets', 'js', 'pages', 'clinic.js')), context);

const checks = [];
const check = (name, ok, extra = '') => { checks.push([name, !!ok, extra]); };

(async () => {
  const pages = context.Pages;
  const click = (stub) => stub.fire('click', { currentTarget: stub, preventDefault() {} });
  const pick = (id) => {
    view.pick.value = String(id);
    view.pick.selectedIndex = view.pick.options.findIndex((o) => o.value === String(id));
    return view.pick.selectedIndex >= 0;
  };

  // --- the picker is filled from the live catalog ---------------------------
  await pages.clinicNewPrescription(42, 'ahmed mohamed ali');
  check('the modal reads /products/lookup', calls.gets.length === 1 && calls.gets[0] === '/products/lookup', calls.gets.join(', '));
  check('the modal opens large with a "Create prescription" action',
    captured.opts?.size === 'modal-lg' && captured.opts?.submitText === 'Create prescription');
  check('only stock medicines are offered', view.pick.options.length === 3, String(view.pick.options.length) + ' options');
  check('an option keeps the medicine name', view.pick.innerHTML.includes('>Conex -40mg injection</option>'));
  check('an option keeps the SKU select2 searches on',
    view.pick.innerHTML.includes('value="623"') && view.pick.innerHTML.includes('data-sku="SKU-00001"'));
  check('an option keeps the selling price', view.pick.innerHTML.includes('data-sub="SKU-00001 \u00b7 12.00"'));
  check('a service line is not offered as a medicine', !view.pick.innerHTML.includes('value="900"'));
  check('the note counts the medicines', view.note.textContent.startsWith('2 medicines in the catalog'), view.note.textContent);
  check('select2 always offers its search box', calls.select2.length === 1 && calls.select2[0].minimumResultsForSearch === 0);
  check('the search placeholder reaches select2', calls.select2[0]?.placeholder === 'Search a medicine\u2026', String(calls.select2[0]?.placeholder));

  // --- adding lines ---------------------------------------------------------
  click(view.add);
  check('adding with nothing picked warns the user', calls.toasts.includes('Pick a medicine first'));
  check('nothing is added without a pick',
    rxRows(view.body.innerHTML).length === 0 && view.body.innerHTML.includes('No medicines added yet.'));
  check('the picker is not cleared when nothing was picked', calls.clears === 0);

  check('the medicine can be picked', pick(623));
  click(view.add);
  const first = rxRows(view.body.innerHTML)[0] || { pid: '', html: '' };
  check('a line appears for the picked medicine', first.pid === '623', first.html.slice(0, 90));
  check('the line names the medicine and its SKU', first.html.includes('Conex -40mg injection') && first.html.includes('SKU-00001'));
  check('the empty-state row makes way for the line', !view.body.innerHTML.includes('No medicines added yet.'));
  check('the line takes a qty, dose, frequency and duration',
    ['data-qty', 'data-dose', 'data-freq', 'data-dur'].every((attr) => first.html.includes(attr)));
  check('the line can be taken off again', first.html.includes('rx-remove'));
  check('the picker is cleared for the next medicine', calls.clears === 1);

  pick(623);
  click(view.add);
  check('the same medicine cannot be added twice',
    calls.toasts.includes('Already added') && rxRows(view.body.innerHTML).length === 1);

  pick(624);
  click(view.add);
  const rows = rxRows(view.body.innerHTML);
  check('a second medicine adds a second line', rows.length === 2 && rows[1].html.includes('Metronidazole infution 100ml'));
  check('a medicine without a SKU leaves no stray separator', !/text-muted small">\s*<\/span>/.test(rows[1].html));
  check('a second add clears the picker once more', calls.clears === 2);

  // --- taking a line off ----------------------------------------------------
  const removeBtn = view.body.querySelectorAll('.rx-remove')[1];
  check('every line offers a remove button', typeof removeBtn?.onclick === 'function');
  removeBtn.onclick();
  check('removing a line drops just that line',
    rxRows(view.body.innerHTML).map((r) => r.pid).join(',') === '623',
    rxRows(view.body.innerHTML).map((r) => r.pid).join(','));

  pick(624);
  click(view.add);
  check('a medicine can be added back after it was removed', rxRows(view.body.innerHTML).length === 2);
  check('the picker is cleared after every add', calls.clears === 3);

  // --- submitting -----------------------------------------------------------
  await captured.onSubmit();
  const posted = calls.posts[0] || { url: '', body: {} };
  check('prescribing posts to /prescriptions', posted.url === '/prescriptions', posted.url);
  check('the prescription keeps the patient and the branch', posted.body.patient_id === 42 && posted.body.branch_id === 4);
  check('every added line is sent', Array.isArray(posted.body.items) && posted.body.items.length === 2);
  check('a line points at the product that was picked',
    posted.body.items?.[0]?.product_id === '623' && posted.body.items?.[1]?.product_id === '624');
  const keys = Object.keys(posted.body.items?.[0] || {}).join(',');
  check('each line is keyed in the order PrescriptionService::create reads',
    keys === 'product_id,quantity,dose,frequency,duration', keys);
  check('the modal confirms and moves on',
    calls.toasts.includes('Prescription created') && calls.routes === 1);

  // --- an empty prescription is refused -------------------------------------
  await pages.clinicNewPrescription(7, 'no medicines at all');
  let emptyErr = '';
  try { await captured.onSubmit(); } catch (err) { emptyErr = err.message; }
  check('submitting an empty prescription is refused', emptyErr === 'Add at least one medicine', emptyErr);

  // --- a catalog with nothing in it -----------------------------------------
  catalogOverride = [];
  await pages.clinicNewPrescription(8, 'empty catalog');
  check('an empty catalog says where medicines come from',
    view.note.textContent === 'No medicines in the catalog yet. Add them under Medicines first.', view.note.textContent);
  check('an empty picker still opens the modal',
    view.pick.options.length === 1 && view.pick.options[0].value === '' && !!view.add);

  // --- a refused catalog read ------------------------------------------------
  catalogOverride = null;
  failLookup = 'You do not have permission to do this';
  const before = calls.select2.length;
  await pages.clinicNewPrescription(9, 'blocked user');
  check('a refused catalog read explains itself',
    view.note.textContent.startsWith('Could not load the medicines catalog \u2014 You do not have permission'), view.note.textContent);
  check('a failed catalog read does not leave a half-built picker',
    view.pick.options.length === 0 && calls.select2.length === before);

  // --- report ----------------------------------------------------------------
  let failed = 0;
  for (const [name, ok, extra] of checks) {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  }
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();



