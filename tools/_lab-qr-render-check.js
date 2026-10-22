/* Headless render check for the laboratory QR / scan workflow.
 * Run: node tools/_lab-qr-render-check.js */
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
      hidden: false,
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      querySelector: (s) => fakeEl(sel + ' ' + s),
      querySelectorAll: () => [],
      focus() {},
    });
  }
  return nodes.get(sel);
}

const order = {
  id: 7,
  order_no: 'REQ-00007',
  status: 'partially_completed',
  order_date: '2026-10-04',
  created_at: '2026-10-04 19:29:00',
  patient_name: 'Abdi Hassan Awale',
  mrn: 'MRN-0007',
  patient_id: 42,
  qr_token: 'LAB-20261004-REQ-00007-REQ-00007',
  doctor_name: 'Ahmed Ali',
  items: [
    { id: 11, test_name: 'Blood Glucose', status: 'completed', slip_no: 'LAB-20261004-00011', result_value: '185', result_unit: 'mg/dL', reference_range: '70 - 110', price: 5 },
    { id: 12, test_name: 'Urinalysis', status: 'ordered', slip_no: 'LAB-20261004-00012', price: 4 },
  ],
};

const qrPayloads = [];
const scanned = [];
let replacedWith = '';
let getImpl = async () => ({ data: order });

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  URLSearchParams,
  document: {
    addEventListener() {},
    getElementById: (id) => fakeEl('#' + id),
    querySelector: (s) => fakeEl(s),
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: {
    hash: '#/laboratory/orders/7',
    origin: 'https://clinic.test',
    pathname: '/frontend/',
    replace(h) { replacedWith = h; },
  },
  navigator: {},
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    money: (v) => '$' + Number(v || 0).toFixed(2),
    dateTime: (v) => 'DT(' + String(v || '') + ')',
    date: (v) => String(v || ''),
    toast() {},
    error() {},
    cleanMessage: (m) => String(m || ''),
    pageHead: (o) => `<div class="page-head">${o.title}|${o.subtitle || ''}</div>`,
    qrUrl: async (text) => { qrPayloads.push(String(text)); return 'data:image/png;base64,QR'; },
    frontendAppUrl: (hash) => 'https://clinic.test/frontend/' + hash,
    viewModal: async (title, body) => {
      const el = fakeEl('#qrModal');
      el.innerHTML = body;
      el.title = title;
      return el;
    },
  },
  DT: { statusBadge: (v) => `<span class="status-badge">${v}</span>` },
  ERP: { can: () => true, session: { user: { id: 1 } }, route() {} },
  AppAPI: {
    get: async (url) => {
      scanned.push(String(url));
      return getImpl(String(url));
    },
    post: async () => ({ data: order }),
  },
  Pages: {},
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/clinic-lab.js'), 'utf8'), sandbox);

(async () => {
  // ---- 1. QR modal: order + one QR per tube ------------------------------
  await sandbox.labOrderQrModal(7);
  const modal = fakeEl('#qrModal').innerHTML;
  ok('QR modal rendered for the order', modal.includes('REQ-00007'));
  ok('an order QR + two label QRs were generated', qrPayloads.length === 3, qrPayloads.length + ' QRs');
  ok('the order QR is a scan link, not raw patient data',
    qrPayloads[0] === 'https://clinic.test/frontend/#/laboratory/scan/LAB-20261004-REQ-00007-REQ-00007', qrPayloads[0]);
  ok('each test QR scans its own slip number',
    qrPayloads[1].endsWith('/#/laboratory/scan/LAB-20261004-00011')
    && qrPayloads[2].endsWith('/#/laboratory/scan/LAB-20261004-00012'));
  ok('no QR payload contains the patient name or MRN',
    qrPayloads.every((p) => !p.includes('Abdi') && !p.includes('MRN-0007')));
  ok('the modal shows the scan id and order number', modal.includes('LAB-20261004-REQ-00007-REQ-00007') && modal.includes('REQ-00007'));
  ok('the modal offers Print QR', modal.includes('id="labQrPrintOrder"'));
  ok('the modal offers Print all labels', modal.includes('id="labQrPrintAllSlips"'));
  ok('each label has its own print action', (modal.match(/lab-qr-print-one/g) || []).length === 2);

  // ---- 2. Scan route resolves the token on the server --------------------
  replacedWith = '';
  getImpl = async () => ({ data: { id: 7, item_id: 11, order_no: 'REQ-00007', slip_no: 'LAB-20261004-00011' } });
  await sandbox.Pages.labScan('LAB-20261004-00011');
  ok('scan calls the resolution endpoint', scanned.includes('/lab-orders/scan/LAB-20261004-00011'), scanned.join(', '));
  ok('a tube scan opens the order with the test focused',
    replacedWith === '#/laboratory/orders/7?item=11', replacedWith);

  // ---- 3. A bad code fails gracefully ------------------------------------
  getImpl = async () => { throw new Error('This QR code does not match a laboratory order'); };
  fakeEl('#page').innerHTML = '';
  await sandbox.Pages.labScan('NOPE');
  const failed = fakeEl('#page').innerHTML;
  ok('a bad code shows a clear error page', failed.includes('could not be opened'));
  ok('the error page offers a way back', failed.includes('#/laboratory') && failed.includes('Back to laboratory'));
  ok('the error page repeats the server message', failed.includes('does not match a laboratory order'));

  // ---- 4. Router parsing: query strings never become the order id --------
  let viewArgs = null;
  let scanArg = null;
  const origView = sandbox.Pages.labOrderView;
  const origScan = sandbox.Pages.labScan;
  sandbox.Pages.labOrderView = async (id, focus) => { viewArgs = { id, focus }; };
  sandbox.Pages.labScan = async (token) => { scanArg = token; };
  sandbox.location.hash = '#/laboratory/orders/5?item=11';
  await sandbox.Pages.laboratory(['orders', '5?item=11']);
  ok('order id is parsed without the query string', viewArgs && viewArgs.id === '5', JSON.stringify(viewArgs));
  ok('the scanned item is passed to the order view', viewArgs && viewArgs.focus === '11', JSON.stringify(viewArgs));
  await sandbox.Pages.laboratory(['scan', 'LAB-20261004-REQ-00007-REQ-00007']);
  ok('the scan route is reached with the token', scanArg === 'LAB-20261004-REQ-00007-REQ-00007', String(scanArg));
  sandbox.Pages.labOrderView = origView;
  sandbox.Pages.labScan = origScan;

  // ---- 5. Test picker cards ---------------------------------------------
  const groups = [{ id: 1, name: 'Haematology', tests: [
    { id: 11, name: 'Complete blood count with a long descriptive name', code: 'CBC', specimen: 'Blood', reference_range: '4.0-11.0', unit: '10^9/L', price: 12 },
    { id: 12, name: 'ESR', code: 'ESR', specimen: 'Blood', reference_range: '0-15', unit: 'mm/hr', price: 6 },
  ] }];
  const grid = sandbox.labRenderCategorySections(groups, (t) => `<div class="lab-tcard" data-test-id="${t.id}">${t.name}</div>`);
  ok('category sections use the card grid', grid.includes('lab-cat-body lab-test-grid'), grid.slice(0, 120));
  ok('no column head is printed over the grid', !grid.includes('lab-pick-row-head'));
  ok('category headers stay separate from the cards', grid.includes('lab-cat-head') && grid.includes('lab-cat-title'));
  const rows = sandbox.labRenderCategorySections(groups, (t) => `<div>${t.name}</div>`, { layout: 'rows' });
  ok('rows layout still offers the column head', rows.includes('lab-pick-row-head'));

  console.log(fails === 0 ? '\nAll laboratory QR checks passed' : `\n${fails} check(s) failed`);
  process.exit(fails === 0 ? 0 : 1);
})();
