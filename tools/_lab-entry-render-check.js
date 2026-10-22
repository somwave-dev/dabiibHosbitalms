/* Headless render check for the laboratory results-entry screen.
 * Run: node tools/_lab-entry-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const nodes = new Map();
function fakeEl(sel) {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel,
      dataset: {},
      style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      handlers: {},
      value: '',
      innerHTML: '',
      textContent: '',
      disabled: false,
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      insertAdjacentHTML() {},
      querySelector: (s) => fakeEl(sel + ' ' + s),
      querySelectorAll: () => [],
      focus() {},
    });
  }
  return nodes.get(sel);
}

const order = {
  id: 7,
  order_no: 'REQ-00006',
  status: 'ordered',
  order_date: '2026-10-04 19:29:00',
  patient_name: 'Abdi Hassan Awale',
  mrn: 'MRN-0006',
  gender: 'male',
  age: 37,
  patient_phone: '0616749610',
  patient_address: 'Dayniile',
  doctor_name: 'Ahmed Ali',
  items: [
    { id: 11, test_name: 'Blood Glucose', status: 'processing', price: 5, result_unit: 'mg/dL', reference_range: '70 - 110', can_enter_result: true },
    { id: 12, test_name: 'Urinalysis', status: 'ordered', price: 4, result_unit: '', reference_range: 'Negative', can_enter_result: true },
    { id: 13, test_name: 'Tissue Biopsy', status: 'sample_rejected', price: 50, result_unit: 'test', reference_range: 'Normal', can_enter_result: false },
    { id: 14, test_name: 'Lipid Profile', status: 'processing', price: 15, result_unit: 'mmol/L', reference_range: '1 - 5', can_enter_result: true },
  ],
};

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document: {
    addEventListener() {},
    getElementById: (id) => fakeEl('#' + id),
    querySelector: (s) => fakeEl(s),
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: { hash: '#/laboratory/results-entry/7' },
  navigator: {},
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    money: (v) => '$' + Number(v || 0).toFixed(2),
    dateTime: (v) => 'DT(' + String(v || '') + ')',
    date: (v) => String(v || ''),
    toast() {},
    error() {},
    pageHead: (o) => `<div class="page-head">${o.title}|${o.subtitle || ''}|${o.actions || ''}</div>`,
    rowsFrom: (res) => {
      const d = res?.data;
      return Array.isArray(d) ? d : (d?.rows || []);
    },
    errorHtml: (e) => String(e && e.message ? e.message : e),
    alertHtml: (m) => String(m),
  },
  DT: { statusBadge: (v) => `<span class="status-badge">${v}</span>` },
  ERP: { can: () => true, session: { user: { id: 1 } }, route() {} },
  AppAPI: {
    get: async (url) => (String(url).includes('/lab-orders/7') ? { data: order } : { data: {} }),
    post: async (url, body) => {
      sandbox.posted.push({ url, body });
      return { data: order };
    },
  },
  Pages: {},
};
sandbox.posted = [];
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/clinic-lab.js'), 'utf8'), sandbox);


(async () => {
  await sandbox.Pages.labOrderResults(7);
  const html = nodes.get('#page').innerHTML;

  ok('results page rendered', html.length > 1500, html.length + ' chars');
  ok('page is named for results entry', html.includes('Laboratory results entry'));
  ok('request no and date in the header', html.includes('REQ-00006') && html.includes('DT(2026-10-04 19:29:00)'));
  ok('Process action offered while pending', html.includes('id="labEntryProcess"'));
  ok('Save results action offered', html.includes('id="labEntrySave"'));
  ok('patient / gender-age / phone / referring doctor / address', ['Patient', 'Gender / Age', 'Phone', 'Referring doctor', 'Address']
    .every((l) => html.includes(`<span>${l}</span>`)));
  ok('patient values printed', html.includes('Abdi Hassan Awale') && html.includes('Male / 37 yrs')
    && html.includes('0616749610') && html.includes('Dayniile') && html.includes('Ahmed Ali'));
  ok('one numbered card per test', (html.match(/lab-entry-card/g) || []).length >= 4);
  ok('result cards sit in the responsive grid', html.includes('class="lab-entry-list"'));
  ok('normal range + unit per card', html.includes('Normal: 70 - 110 mg/dL') && html.includes('Normal: Normal test'));
  ok('price per card', html.includes('$5.00') && html.includes('$50.00'));
  ok('numeric field carries the unit suffix', html.includes('lab-entry-unit') && html.includes('mg/dL</span>'));
  ok('qualitative field is a picklist', html.includes('btn-check') && html.includes('Negative'));
  ok('remarks box with the lab hint', html.includes('Remarks / Notes')
    && html.includes('e.g., Abnormal, Repeat test, Flag notes...'));
  ok('rejected sample is read-only', html.includes('No result can be entered while the test is in this status.'));
  ok('the results toolbar counts the tests still waiting',
    html.includes('lab-entry-toolbar') && html.includes('4 tests · 3 awaiting a result'),
    html.includes('lab-entry-toolbar') ? '' : 'no toolbar');
  ok('no "hide released" toggle when nothing is released', !html.includes('labEntryHideDone'));
  const apiOrder = (await sandbox.AppAPI.get('/lab-orders/7')).data;
  apiOrder.items.push({
    id: 15, test_name: 'Haemoglobin', status: 'completed', price: 6, result_unit: 'g/dL',
    reference_range: '12 - 16', result_value: '13.4', can_enter_result: false,
  });
  await sandbox.Pages.labOrderResults(7);
  const htmlDone = nodes.get('#page').innerHTML;
  const toolbarText = (htmlDone.match(/lab-entry-count[\s\S]{0,240}/) || [''])[0].replace(/\s+/g, ' ').trim();
  ok('a released result is counted on the toolbar',
    toolbarText.includes('3 awaiting a result · 1 released'), toolbarText);
  ok('the released result can be filtered out of the form', htmlDone.includes('id="labEntryHideDone"')
    && htmlDone.includes('Hide released results'));

  // ---- save: only filled, editable cards are posted -----------------------
  const values = {
    '.lab-entry-card[data-item="11"] .lab-res-value': '95',
    '.lab-entry-card[data-item="14"] .lab-res-value': '2.2',
  };
  const origQ = sandbox.document.querySelector;
  const cardEl = (sel) => {
    if (values[sel] !== undefined) {
      const el = fakeEl(sel);
      el.value = values[sel];
      return el;
    }
    return fakeEl(sel);
  };
  sandbox.document.querySelector = (sel) => {
    if (sel.startsWith('.lab-entry-card[data-item=')) {
      const card = fakeEl(sel);
      card.dataset.item = sel.replace(/.*data-item="?(\d+)"?.*/, '$1');
      card.classList.contains = () => false;
      card.querySelector = (s) => cardEl(sel + ' ' + s);
      return card;
    }
    return fakeEl(sel);
  };
  const saveBtn = nodes.get('#labEntrySave');
  await saveBtn.handlers.click[0]();
  sandbox.document.querySelector = origQ;

  ok('two results posted', sandbox.posted.length === 2, JSON.stringify(sandbox.posted.map((p) => p.url)));
  ok('posted to each item result endpoint',
    sandbox.posted[0]?.url === '/lab-orders/7/items/11/result'
    && sandbox.posted[1]?.url === '/lab-orders/7/items/14/result',
    JSON.stringify(sandbox.posted.map((p) => p.url)));
  ok('numeric value travels with unit and range',
    sandbox.posted[0]?.body.result_value === '95'
    && sandbox.posted[0]?.body.result_unit === 'mg/dL'
    && sandbox.posted[0]?.body.reference_range === '70 - 110');
  ok('read-only card is never posted', !sandbox.posted.some((p) => p.url.includes('/items/13/')));

  // ---- QR deep link + final report ----------------------------------------
  sandbox.UI.frontendAppUrl = (hash) => 'https://clinic.test/frontend/' + hash;
  ok('a QR deep link uses the canonical app URL helper',
    sandbox.labScanLink(7) === 'https://clinic.test/frontend/#/laboratory/orders/7',
    sandbox.labScanLink(7));
  ok('an order QR carries only the opaque scan token',
    sandbox.labScanLink(7, null, 'LAB-20261004-REQ-00007-LAB-00007')
      === 'https://clinic.test/frontend/#/laboratory/scan/LAB-20261004-REQ-00007-LAB-00007',
    sandbox.labScanLink(7, null, 'LAB-20261004-REQ-00007-LAB-00007'));
  ok('a tube label QR scans its slip number',
    sandbox.labScanLink(7, 11, 'LAB-20261004-00011')
      === 'https://clinic.test/frontend/#/laboratory/scan/LAB-20261004-00011');
  ok('a test-row QR keeps the item focus',
    sandbox.labScanLink(7, 11).endsWith('#/laboratory/orders/7?item=11'));

  const abnormal = (() => {
    try { return sandbox.labValidateResultValue('185', { reference_range: '70 - 110', result_unit: 'mg/dL' }); }
    catch (err) { return 'THREW'; }
  })();
  ok('an abnormal numeric result is accepted, not rejected', abnormal === '185', abnormal);

  const reportOrder = {
    id: 7,
    order_no: 'REQ-00006',
    status: 'partially_completed',
    status_label: 'Partially completed',
    order_date: '2026-10-04',
    created_at: '2026-10-04 19:29:00',
    patient_name: 'Abdi Hassan Awale',
    mrn: 'MRN-0006',
    age: 37,
    gender: 'male',
    doctor_name: '',
    patient_phone: '0616749610',
    visit_no: 'V-0009',
    priority: 'urgent',
    notes: 'Fasting specimen received at 08:10.',
    items: [
      { test_name: 'Blood Glucose', test_code: 'GLU', specimen: 'Serum', result_value: '185', result_unit: 'mg/dL', reference_range: '70 - 110', status: 'completed', status_label: 'Completed', result_at: '2026-10-05 09:00:00', technician_name: 'Tech One', result_notes: 'Fasting', collected_at: '2026-10-04 20:00:00', price: 5 },
      { test_name: 'Urinalysis', test_code: 'UA', specimen: 'Urine', result_value: '', result_unit: '', reference_range: 'Negative', status: 'sample_collected', status_label: 'Sample collected', price: 4 },
    ],
  };
  sandbox.UI.companyInfo = () => ({ name: 'Clinic', legal: 'Clinic Ltd', address: 'Street', city: 'City', phones: '123', email: 'a@b.c', tax: 'T1' });
  sandbox.UI.docHeader = (title, sub) => `<header>${title}|${sub || ''}</header>`;
  sandbox.UI.printDocFooter = () => '<footer>footer</footer>';
  sandbox.UI.wrapPrint = (inner) => inner;
  sandbox.UI.qrUrl = async () => 'data:image/png;base64,TESTQR';
  sandbox.UI.openA4View = (html) => { sandbox.a4 = html; };
  sandbox.a4 = '';
  await sandbox.labPrintResultReport(reportOrder);
  const report = sandbox.a4 || '';
  ok('the final report is a results report, not a request slip',
    report.includes('Laboratory results report') && !report.includes('Laboratory test request'));
  ok('the report prints the saved result and an explicit pending marker',
    report.includes('185') && report.includes('Pending'));
  ok('an out-of-range result is flagged H', report.includes('is-high') && report.includes('>H<'));
  ok('the report shows units and reference ranges', report.includes('mg/dL') && report.includes('70 - 110'));
  ok('the report does not print prices', !report.includes('$5.00') && !report.includes('$4.00'));
  ok('an unassigned doctor reads Not assigned', report.includes('Not assigned'));
  ok('the report carries the order QR link and patient identifiers',
    report.includes('TESTQR') && report.includes('MRN-0006') && report.includes('Abdi Hassan Awale'));
  ok('the report shows collection and verification facts',
    report.includes('Tech One') && report.includes('DT(2026-10-04 20:00:00)'));
  ok('the report shows the clinical notes', report.includes('Fasting specimen received at 08:10.'));


  // ---- lab items registration table (Test catalog tab) --------------------
  sandbox.AppAPI.get = async (url) => {
    if (String(url).includes('/lab-tests')) {
      return {
        data: {
          rows: [
            { id: 21, name: 'Hemoglobin', code: 'HEM', specimen: 'Blood', category_name: 'Hematology', reference_range: '12 - 16 g/dL', unit: '', price: 8, is_active: 1, created_by_name: 'daha', created_at: '2026-02-27 11:35:12' },
            { id: 22, name: 'Platelet Count', code: 'PLT', specimen: 'Blood', category_name: 'Hematology', reference_range: '150 - 450 x10^9/L', unit: '10^3/µL', price: 7, is_active: 0, created_by_name: 'daha', created_at: '2026-02-27 11:35:12' },
          ],
        },
      };
    }
    return { data: {} };
  };
  sandbox.UI.loading = () => '<div class="loading"></div>';
  sandbox.UI.pills = () => '';
  await sandbox.Pages.laboratory(['tests']);
  await new Promise((r) => setTimeout(r, 30));
  const items = nodes.get('#labCatalogHost')?.innerHTML || '';
  ok('lab items table rendered', items.includes('lab-items-table'), items.length + ' chars');
  ok('every requested column is present', ['Category Name', 'Test Name', 'Normal Range', 'Unit', 'Price', 'Status', 'Username', 'Created At', 'Action']
    .every((h) => items.includes(`<th>${h}</th>`) || items.includes(`<th class="text-end">${h}</th>`)));
  ok('rows carry category, range, price, author and date',
    items.includes('Hematology') && items.includes('12 - 16 g/dL') && items.includes('$8.00')
    && items.includes('daha') && items.includes('DT(2026-02-27 11:35:12)'));
  ok('inactive item is marked, not hidden', items.includes('status-badge') && items.includes('inactive'));
  ok('each row has an edit action', (items.match(/lab-catalog-edit/g) || []).length === 2);

  // ---- lab items registration form ----------------------------------------
  let formHtml = '';
  let formTitle = '';
  sandbox.UI.withBusy = (_el, fn) => fn();
  sandbox.UI.modalForm = async (title, html) => {
    formTitle = title;
    formHtml = html;
    return fakeEl('#form');
  };
  const newBtn = nodes.get('#newLabTest');
  await newBtn.handlers.click[0]({ currentTarget: newBtn });
  const order = ['Category', 'Test Name', 'Normal Range', 'Test Unit', 'Price', 'Status'];
  const positions = order.map((l) => formHtml.indexOf(`>${l}`));
  ok('lab item form headings in the requested order',
    positions.every((p) => p > -1) && positions.every((p, i) => i === 0 || p > positions[i - 1]),
    JSON.stringify(positions));
  ok('form is titled Lab items registration exactly once', formTitle === 'Lab items registration'
    && !formHtml.includes('<h6>Lab items registration</h6>'), formTitle);
  ok('all requested inputs exist', ['labTestCategory', 'labTestName', 'labTestRange', 'labTestUnit', 'labTestPrice', 'labTestActive']
    .every((id) => formHtml.includes(`id="${id}"`)));
  ok('unit select says Select Unit Type', formHtml.includes('Select Unit Type'));
  ok('status is a select with Active / Inactive', formHtml.includes('<option value="1"') && formHtml.includes('<option value="0"') && formHtml.includes('>Inactive<'));
  ok('specimen is a searchable select, not a free-text input',
    /<select[^>]*id="labTestSpecimen"[^>]*name="specimen"/.test(formHtml)
    && formHtml.includes('Select specimen') && !formHtml.includes('labSpecimenList'));
  ok('both specimen and unit offer a compact + Add New panel',
    formHtml.includes('id="labSpecimenAdd"') && formHtml.includes('id="labSpecimenAddPanel"')
    && formHtml.includes('id="labUnitAdd"') && formHtml.includes('id="labUnitAddPanel"'));
  ok('code stays in the optional details block', formHtml.includes('lab-extra')
    && formHtml.includes('id="labTestCode"'));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll lab page checks passed');
  process.exit(fails ? 1 : 0);
})();
