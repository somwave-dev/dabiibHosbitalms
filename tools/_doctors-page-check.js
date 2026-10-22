/* Throwaway render check: doctors page + staff/doctor form no longer print the
 * removed captions. Run: node tools/_doctors-page-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass) => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name);
};

const nodes = new Map();
function fakeEl(sel) {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel, dataset: {}, style: {}, hidden: true, checked: false, disabled: false,
      value: '', textContent: '', innerHTML: '', children: [],
      handlers: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      appendChild(c) { this.children.push(c); },
      insertAdjacentHTML() {}, focus() {}, closest: () => null,
      querySelector: (s) => fakeEl(s), querySelectorAll: () => [],
    });
  }
  return nodes.get(sel);
}

const modal = { title: '', html: '', submit: null, opts: null };
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function makeSandbox() {
  const sb = {
    console, setTimeout, clearTimeout, Option: class { constructor(t, v) { this.text = t; this.value = v; } },
    document: {
      addEventListener() {},
      getElementById: (id) => fakeEl('#' + id),
      querySelector: (s) => fakeEl(s),
      querySelectorAll: () => [],
      body: { classList: { add() {}, remove() {} } },
    },
    location: { hash: '#/doctors' },
    navigator: {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    UI: {
      esc, money: (v) => '$' + Number(v || 0).toFixed(2), moneyInput: (v) => String(Number(v || 0)),
      qty: (v) => String(v ?? 0), initials: (v) => String(v || '?').slice(0, 1).toUpperCase(),
      humanize: (v) => String(v || ''), badge: (v) => `<span class="badge">${v}</span>`,
      idLink: (v) => String(v), nameLink: (h, n) => `<a href="${h}">${n}</a>`,
      date: (v) => String(v || ''), isoDate: () => '2026-10-21', dateInputValue: (v) => String(v || ''),
      toast() {}, error() {}, alertHtml: (m) => String(m), errorHtml: (e) => String(e && e.message ? e.message : e),
      rowsFrom: (res) => { const d = res?.data; return Array.isArray(d) ? d : (d?.rows || []); },
      modalForm: async (title, html, submit, opts) => {
        Object.assign(modal, { title, html, submit, opts: opts || {} });
        return fakeEl('#modal');
      },
      initSelect2Ajax() {}, viewModal: async () => fakeEl('#view'), qrUrl: async () => '', pills: () => '',
      pageHead: ({ title, subtitle, actions }) => `<div class="page-head"><div class="page-head-left"><div><h1 class="page-title">${title}</h1><p class="page-sub">${subtitle || ''}</p></div></div><div class="page-head-actions">${actions || ''}</div></div>`,
      stat: () => '', iconClass: () => 'bi-dot', selectOptions: () => '<option>1</option>',
      confirm: async () => true, closeModal() {}, formValues: () => ({}),
    },
    ERP: {
      can: () => true,
      isSingleSite: () => true,
      session: { roles: [], branches: [{ id: 1, name: 'Main' }], company: { name: 'seven12' }, context: { branch_id: 1 }, user: { id: 1, username: 'daha' } },
      brandShort: () => 'seven12', route() {},
    },
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  sb.jQuery = sb.$ = () => ({ on: () => ({ val: () => ({ trigger() {} }) }), val: () => ({ trigger() {} }), select2: () => {}, hasClass: () => false });
  sb.jQuery.fn = {};
  return sb;
}


const load = (file, sb) => {
  sb.AppAPI = {
    get: async (url) => {
      const u = String(url);
      if (u.includes('/departments')) return { data: { rows: [{ id: 1, name: 'General' }] } };
      if (u.includes('/branches')) return { data: { rows: [{ id: 1, name: 'Main' }] } };
      if (u.includes('/specializations')) return { data: { rows: [{ id: 1, name: 'General practice' }] } };
      if (u.includes('/roles')) return { data: { roles: [{ id: 1, name: 'Doctor', group: 'Clinic' }] } };
      if (u.includes('/employees/')) return { data: { id: 7, user_id: 3, username: 'ahmed.ali', user_status: 'active', first_name: 'Ahmed', last_name: 'Ali', roles: [] } };
      return { data: {} };
    },
    post: async () => ({ data: {} }), put: async () => ({ data: {} }), del: async () => ({ data: {} }),
  };
  sb.DT = {
    server: () => {}, rowActions: () => '', actionCol: () => ({ title: '', data: null }),
    icon: () => '', confirmDelete: async () => true,
  };
  sb.Pages = {};
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), sb, { filename: file });
  // pages.js declares `const Pages = {…}`, which lives in the context's lexical
  // scope instead of on the sandbox object — read it back by evaluating it.
  sb.__pages = vm.runInContext('Pages', sb);
  return sb;
};

(async () => {
  // ---- doctors directory ---------------------------------------------------
  const clinic = load('frontend/assets/js/pages/clinic.js', makeSandbox());
  await clinic.__pages.doctors([]);
  const pageHtml = nodes.get('#page').innerHTML;
  ok('doctors page renders', pageHtml.includes('doctorsTable') && pageHtml.includes('page-head'));
  ok('no "Clinical directory" caption', !/Clinical directory/i.test(pageHtml));
  ok('no intro note about staff/clinical profile', !/Each doctor is a staff member/i.test(pageHtml));
  ok('no leftover intro card wrapper', !/doctor-list-intro/.test(pageHtml));
  ok('page head is followed by the table', /<\/div>\s*<div class="table-shell doctors-table-shell">/.test(pageHtml));
  ok('New doctor action kept', pageHtml.includes('id="newDoctor"'));

  // ---- staff form (also the New/Edit doctor modal) --------------------------
  const pages = load('frontend/assets/js/pages/pages.js', makeSandbox());
  await pages.__pages.employeeForm({});
  const formHtml = modal.html;
  ok('staff form renders', formHtml.length > 1000 && formHtml.includes('name="login_username"'));
  ok('no first-login-password hint', !/First login password/i.test(formHtml) && !/password is/i.test(formHtml));
  ok('no "clear the username" hint', !/Clear the username/i.test(formHtml));
  ok('no clinical-profile tail on the checkbox', !/clinical profile — appointments/i.test(formHtml));
  ok('"Sees patients" checkbox still there', /for="empClinician">Sees patients<\/label>/.test(formHtml));

  // Editing a person that already has a login keeps the status line.
  await pages.__pages.employeeForm({ id: 7 });
  ok('login status line kept for an existing login', /Login status:/.test(modal.html));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll doctors page checks passed');
  process.exit(fails ? 1 : 0);
})();
