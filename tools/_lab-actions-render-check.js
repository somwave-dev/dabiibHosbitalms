/* Headless render check for the laboratory list action column.
 * Run: node tools/_lab-actions-render-check.js
 *
 * The action column is a fixed 32px icon grid (app.css → .table-actions .btn),
 * so every row action must render as an icon-only button that explains itself
 * through its tooltip; the secondary print actions live in the row's ⋯ menu.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, extra = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (extra ? '  — ' + extra : ''));
};

// ---- minimal DOM: one stable fake element per selector --------------------
const nodes = new Map();
function fakeEl(sel) {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel,
      dataset: {},
      style: {},
      innerHTML: '',
      textContent: '',
      value: '',
      hidden: true,
      children: [],
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener() {},
      removeEventListener() {},
      insertAdjacentHTML() {},
      appendChild(child) { this.children.push(child); },
      querySelector: (s) => fakeEl(sel + ' ' + s),
      querySelectorAll: () => [],
      closest: () => null,
      focus() {},
    });
  }
  return nodes.get(sel);
}

// ---- sample rows ---------------------------------------------------------
const ROWS = {
  ordered: {
    id: 11, order_no: 'LAB-00011', patient_id: 5, patient_name: 'Amina Yusuf', doctor_name: 'Dr. Ali',
    created_at: '2026-10-21 09:00:00', order_date: '2026-10-21', total_amount: 18,
    status: 'ordered', priority: 'routine', test_count: 2, completed_count: 0, exception_count: 0,
  },
  completed: {
    id: 12, order_no: 'LAB-00012', patient_id: 6, patient_name: 'Bashir Aden', doctor_name: 'Dr. Ali',
    created_at: '2026-10-21 11:00:00', order_date: '2026-10-21', total_amount: 24,
    status: 'completed', priority: 'urgent', test_count: 3, completed_count: 3, exception_count: 0,
  },
  cancelled: {
    id: 13, order_no: 'LAB-00013', patient_id: 7, patient_name: 'Hodan Farah', doctor_name: 'Dr. Ali',
    created_at: '2026-10-21 12:00:00', order_date: '2026-10-21', total_amount: 10,
    status: 'cancelled', priority: 'routine', test_count: 1, completed_count: 0, exception_count: 0,
  },
};

let captured = null;
const handlers = {};

const context = {
  console,
  setTimeout: (fn) => { try { fn(); } catch { /* the page's own guard */ } },
  clearTimeout() {},
  location: { hash: '#/laboratory/orders' },
  document: {
    addEventListener() {},
    getElementById: (id) => fakeEl('#' + id),
    querySelector: (s) => fakeEl(s),
    querySelectorAll: () => [],
    body: { appendChild() {}, classList: { add() {}, remove() {} } },
  },
  AppAPI: {
    get: async (url) => {
      if (url === '/lab-orders/summary') return { data: { total: 3, pending: 1, in_progress: 0, completed: 1 } };
      return { data: { rows: [] } };
    },
    post: async () => ({ data: {} }),
  },
  ERP: { can: () => true, session: { user: { id: 1 }, context: { branch_id: 1 } } },
  Pages: {},
  UI: {
    esc: (v) => String(v ?? '').replace(/"/g, '&quot;'),
    money: (v) => '$' + Number(v || 0).toFixed(2),
    date: (v) => String(v || ''),
    dateTime: (v) => String(v || ''),
    idLink: (v) => `<a class="table-id-link">${v}</a>`,
    nameLink: (href, v) => `<a href="${href}">${v}</a>`,
    pageHead: () => '<div class="page-head"></div>',
    pills: () => '',
    summaryCards: () => '',
    loading: () => '',
    toast() {},
    error() {},
  },
};
context.window = context;
vm.createContext(context);

const root = path.join(__dirname, '..');
// The real table manager renders the cells in production, so use it here.
vm.runInContext(fs.readFileSync(path.join(root, 'frontend', 'assets', 'js', 'core', 'datatables.js'), 'utf8'), context);
const DT = context.DT;
DT.server = (sel, opts) => { captured = opts; return { ajax: { reload() {} }, setExtra() {} }; };
DT.on = (sel, map) => { Object.assign(handlers, map); };

vm.runInContext(fs.readFileSync(path.join(root, 'frontend', 'assets', 'js', 'pages', 'clinic-lab.js'), 'utf8'), context);

// ---- helpers -------------------------------------------------------------
const actionColumn = async (tab) => {
  captured = null;
  await context.Pages.laboratory([tab]);
  const cols = captured?.columns || [];
  return cols.find((c) => String(c.className || '').includes('dt-actions')) || null;
};
const cell = (col, row) => (col ? String(col.render(null, null, row)) : '');

/** Every visible <button> in the cell — the ⋯ trigger is flagged, not counted. */
const buttons = (html) => [...html.matchAll(/<button[\s\S]*?<\/button>/g)].map((m) => {
  const tag = m[0];
  const inner = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('</button>'));
  return {
    act: (tag.match(/data-dt-act="([^"]+)"/) || [])[1] || '',
    title: (tag.match(/title="([^"]*)"/) || [])[1] || '',
    tooltip: /data-bs-toggle="tooltip"/.test(tag),
    label: inner.replace(/<i[\s\S]*?<\/i>/, '').trim(),
    more: /table-more-btn/.test(tag),
  };
}).filter((b) => !b.more);

/** The ⋯ menu items: act + the text the user reads. */
const menu = (html) => [...html.matchAll(/<a class="dropdown-item[\s\S]*?<\/a>/g)].map((m) => {
  const tag = m[0];
  const body = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('</a>'));
  return {
    act: (tag.match(/data-dt-act="([^"]+)"/) || [])[1] || '',
    text: body.replace(/<[^>]*>/g, '').trim(),
  };
});
const acts = (list) => list.map((b) => b.act).join(',') || '(none)';

(async () => {
  // ---- Orders list ------------------------------------------------------
  const orders = await actionColumn('orders');
  ok('the orders list has an action column', !!orders);

  const pending = cell(orders, ROWS.ordered);
  const pendingBtns = buttons(pending);
  ok('a pending order shows only View, Results and Start', acts(pendingBtns) === 'view,results,start', acts(pendingBtns));
  ok('no button prints text beside its icon', pendingBtns.every((b) => !b.label),
    pendingBtns.map((b) => `[${b.label}]`).join(''));
  ok('every icon-only button keeps a tooltip and a title', pendingBtns.every((b) => b.tooltip && b.title),
    pendingBtns.map((b) => b.title).join(' | '));
  ok('the print request slip moved into the row menu',
    menu(pending).some((m) => m.act === 'printRequest'), JSON.stringify(menu(pending)));
  ok('an unresulted order offers no report print', !menu(pending).some((m) => m.act === 'printReport'));

  const done = cell(orders, ROWS.completed);
  const doneBtns = buttons(done);
  ok('a completed order shows View and Results only', acts(doneBtns) === 'view,results', acts(doneBtns));
  ok('a resulted order offers its report in the row menu',
    menu(done).some((m) => m.act === 'printReport' && /Print results/.test(m.text)), JSON.stringify(menu(done)));

  const cancelled = cell(orders, ROWS.cancelled);
  ok('a cancelled order only offers View', acts(buttons(cancelled)) === 'view', acts(buttons(cancelled)));

  // ---- Results list -----------------------------------------------------
  const results = await actionColumn('results');
  const resultCell = cell(results, ROWS.completed);
  const resultBtns = buttons(resultCell);
  ok('the results list shows one icon-only View button',
    acts(resultBtns) === 'openResult' && !resultBtns[0].label, acts(resultBtns));
  ok('the results list keeps Print results in the row menu',
    menu(resultCell).some((m) => m.act === 'printReport' && /Print results/.test(m.text)), JSON.stringify(menu(resultCell)));

  // ---- Pending / exceptions lists --------------------------------------
  const pendingTab = await actionColumn('pending');
  const pendingCell = cell(pendingTab, ROWS.ordered);
  const pendingTabBtns = buttons(pendingCell);
  ok('the pending list shows View and Results without labels',
    acts(pendingTabBtns) === 'view,results' && pendingTabBtns.every((b) => !b.label), acts(pendingTabBtns));
  ok('the pending list keeps printing and the QR sheet in the row menu',
    menu(pendingCell).some((m) => m.act === 'printRequest') && menu(pendingCell).some((m) => m.act === 'qr'),
    JSON.stringify(menu(pendingCell)));

  // ---- Every action still has its click handler -------------------------
  ['view', 'results', 'openResult', 'start', 'printRequest', 'printReport', 'qr']
    .forEach((act) => ok(`the "${act}" action is still wired`, typeof handlers[act] === 'function'));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll laboratory action-column checks passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => {
  console.error('laboratory action check crashed:', err);
  process.exit(1);
});
