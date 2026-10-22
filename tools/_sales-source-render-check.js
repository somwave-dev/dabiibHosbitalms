/* Headless check for the invoice Source badge + sales list wiring.
 * Run: node tools/_sales-source-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const sandbox = {
  console,
  UI: {
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  },
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
  location: { href: 'https://clinic.test/frontend/' },
  navigator: {},
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/core/datatables.js'), 'utf8'), sandbox);
const DT = sandbox.DT;

// ---- badge per source code ----------------------------------------------
const cases = [
  ['prescription', 'Doctor Prescription', 'bi-capsule', 'Rx RX-00012'],
  ['visit', 'Hospital Visit', 'bi-heart-pulse', 'VIS-00007'],
  ['pos', 'Pharmacy POS', 'bi-shop', ''],
  ['walk_in', 'Walk-in Sale', 'bi-person-walking', ''],
  ['sales_order', 'Sales Order', 'bi-receipt', 'SO #4'],
  ['customer', 'Customer Sale', 'bi-person-badge', ''],
  ['unknown', 'Unknown / Legacy Source', 'bi-question-circle', ''],
];
cases.forEach(([code, label, icon, ref]) => {
  const html = DT.invoiceSourceBadge({ source_code: code, source_label: label, source_ref: ref });
  ok(`badge ${code}: label`, html.includes(label), html.slice(0, 90));
  ok(`badge ${code}: icon`, html.includes(`bi ${icon}`));
  if (ref) ok(`badge ${code}: reference`, html.includes(ref));
});

// A row from the API (flat fields) and a detail payload (nested source).
ok('flat API row is understood', DT.invoiceSourceBadge({ source_code: 'prescription', source_label: 'Doctor Prescription', source_ref: 'RX-1' }).includes('Doctor Prescription'));
ok('nested detail source is understood', DT.invoiceSourceBadge({ source: { code: 'visit', label: 'Hospital Visit', ref: 'VIS-2' } }).includes('Hospital Visit'));
ok('a missing source never renders empty', DT.invoiceSourceBadge({}).includes('Unknown / Legacy Source'));

// ---- sales list wiring ---------------------------------------------------
const ops = fs.readFileSync(path.join(__dirname, '../frontend/assets/js/pages/ops.js'), 'utf8');
ok('the invoice list has a Source column', /headers: \['No', 'Customer', 'Source'/.test(ops));
ok('the Source cell is rendered by the shared badge', ops.includes('DT.invoiceSourceBadge(r)'));
ok('invoice details read the source payload', ops.includes("const src = (kind === 'invoices' && d.source"));
ok('details show the source label and reference', ops.includes('<span>Source</span>') && ops.includes('srcRef'));

const comps = fs.readFileSync(path.join(__dirname, '../frontend/assets/js/core/components.js'), 'utf8');
ok('the printed invoice shows the source', comps.includes('<span>Source:</span>'));

console.log(fails === 0 ? '\nAll sales source checks passed' : `\n${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
