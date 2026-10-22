/* Render check: the merged chief complaint + examination tag multi-select.
 * Run: node tools/_clinical-form-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail) => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const nodes = new Map();
function fakeEl(sel) {
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      sel, dataset: {}, style: {}, hidden: true, checked: false, disabled: false,
      value: '', textContent: '', innerHTML: '', children: [], selectedOptions: [], options: [],
      handlers: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      dispatchEvent() {}, appendChild(c) { this.children.push(c); },
      insertAdjacentHTML() {}, focus() {}, closest: () => null,
      querySelector: (s) => fakeEl(s), querySelectorAll: () => [],
    });
  }
  return nodes.get(sel);
}

const modal = { title: '', html: '', submit: null, opts: null };
const viewer = { title: '', html: '', opts: null };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const CATALOGUE = [
  { id: 4, name: 'Chest clear' },
  { id: 5, name: 'Crepitations' },
  { id: 6, name: 'Febrile' },
];

const VISIT = {
  id: 7, visit_no: 'VIS-0007', patient_id: 5, patient_name: 'Sara Ahmed', mrn: 'MRN-5', age: 30,
  doctor_id: 9, doctor_name: 'Dr Ali', status: 'in_consultation', visit_date: '2026-10-21',
  visit_type: 'opd',
  chief_complaint: 'Fever and headache for 3 days; nausea',
  diagnosis: 'Malaria', treatment_plan: 'Rest and fluids',
  clinical_notes: 'Alert and oriented. No focal signs.',
  follow_up_date: '', allergies: [], diagnoses: [], vitals: [], prescriptions: [], lab_orders: [],
  examination_findings: [{ id: 4, name: 'Chest clear' }],
  consultation_fee: 60, charge_consultation: 1, consultation_discount: 15,
};

function makeSandbox() {
  const sb = {
    console, setTimeout, clearTimeout, Event: class { constructor(t) { this.type = t; } },
    Option: class { constructor(t, v, d, s) { this.text = t; this.value = String(v); this.defaultSelected = !!d; this.selected = !!s; } },
    document: {
      addEventListener() {},
      getElementById: (id) => fakeEl('#' + id),
      querySelector: (s) => fakeEl(s),
      querySelectorAll: () => [],
      body: { classList: { add() {}, remove() {} } },
    },
    location: { hash: '#/visits/7' },
    navigator: {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    FormData: class { constructor() {} entries() { return []; } },
    UI: {
      esc,
      money: (v) => '$' + Number(v || 0).toFixed(2),
      moneyInput: (v) => String(Number(v || 0)),
      qty: (v) => String(v ?? 0),
      initials: (v) => String(v || '?').slice(0, 1).toUpperCase(),
      humanize: (v) => String(v || ''),
      badge: (v) => `<span class="badge">${esc(v)}</span>`,
      idLink: (v) => String(v), nameLink: (h, n) => `<a href="${h}">${n}</a>`,
      date: (v) => String(v || ''), dateTime: (v) => String(v || ''), isoDate: () => '2026-10-21',
      dateInputValue: (v) => String(v || ''),
      toast() {}, error() {}, alertHtml: (m) => String(m),
      errorHtml: (e) => String(e && e.message ? e.message : e),
      rowsFrom: (res) => {
        const d = res && res.data;
        if (Array.isArray(d)) return d;
        return (d && d.rows) || [];
      },
      modalForm: async (title, html, submit, opts) => {
        Object.assign(modal, { title, html, submit, opts: opts || {} });
        return fakeEl('#modal');
      },
      viewModal: (title, html, opts) => {
        Object.assign(viewer, { title, html, opts: opts || {} });
        return fakeEl('#view');
      },
      initSelect2() {}, initSelect2Ajax() {}, qrUrl: async () => '',
      pills: () => '', summaryCards: () => '', stat: () => '', iconClass: () => 'bi-dot',
      selectOptions: () => '<option value="9">Dr Ali</option>', formValues: () => ({}),
      confirm: async () => true, confirmApi: async () => true, closeModal() {},
      withBusy: async (b, fn) => fn(),
      pageHead: ({ title, subtitle, actions }) => `<div class="page-head"><h1 class="page-title">${title}</h1><p class="page-sub">${subtitle || ''}</p>${actions || ''}</div>`,
      select2Parent: (el) => el,
      disposeModalEl() {}, sweepModalBackdrops() {},
      loading: (m) => String(m),
    },
    DT: {
      server: () => {}, rowActions: () => '', actionCol: () => ({ title: '', data: null }),
      icon: () => '', confirmDelete: async () => true,
      statusBadge: (s) => `<span class="badge">${s}</span>`,
      moneyStatus: (s) => `<span class="badge">${s}</span>`,
      typeBadge: (t) => `<span class="badge">${t}</span>`,
    },
    ERP: {
      can: () => true,
      isSingleSite: () => true,
      session: { roles: [], branches: [{ id: 1, name: 'Main' }], company: { name: 'seven12' }, context: { branch_id: 1 }, user: { id: 1, username: 'daha' } },
      brandShort: () => 'seven12', route() {},
    },
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  sb.jQuery = sb.$ = () => ({
    on: () => ({ val: () => ({ trigger() {} }) }),
    val: () => ({ trigger() {} }),
    select2: () => {}, hasClass: () => false,
  });
  sb.jQuery.fn = {};
  return sb;
}

function load() {
  const sb = makeSandbox();
  let catalogueFetches = 0;
  sb.Pages = { live() {}, liveReload() {} };
  sb.AppAPI = {
    get: async (url) => {
      const u = String(url);
      if (u.startsWith('/clinical-findings')) {
        catalogueFetches++;
        return { data: { rows: CATALOGUE, total: CATALOGUE.length } };
      }
      if (u.includes('/doctors')) return { data: { rows: [{ id: 9, full_name: 'Dr Ali', consultation_fee: 60 }] } };
      if (u.startsWith('/visits/')) return { data: VISIT };
      if (u.startsWith('/patients/')) return { data: { id: 5, full_name: 'Sara Ahmed' } };
      return { data: {} };
    },
    post: async () => ({ data: { id: 11, name: 'New finding', existing: false } }),
    put: async () => ({ data: {} }), del: async () => ({ data: {} }),
  };
  vm.createContext(sb);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/pages/clinic.js'), 'utf8'),
    sb,
    { filename: 'clinic.js' }
  );
  sb.__pages = vm.runInContext('Pages', sb);
  sb.__syncTag = vm.runInContext('clinicSyncTagField', sb);
  sb.__formFields = vm.runInContext('clinicVisitFormFields', sb);
  sb.__openDetail = vm.runInContext('openPatientTabDetail', sb);
  sb.__catalogueFetches = () => catalogueFetches;
  return sb;
}

(async () => {
  const clinic = load();

  /* 1. The consultation form. */
  await clinic.__pages.visitView(7);
  const visitHtml = nodes.get('#page').innerHTML;
  ok('consultation page renders', visitHtml.includes('Consultation VIS-0007') && visitHtml.includes('visitForm'));
  ok('chief complaint is a single textarea', /<textarea[^>]+name="chief_complaint"/.test(visitHtml));
  ok('the label names the merged field', visitHtml.includes('Chief complaint / presenting symptoms'));
  ok('the merged value reaches the field', visitHtml.includes('Fever and headache for 3 days; nausea'));
  ok('the separate symptoms input is gone', !visitHtml.includes('name="symptoms"'));
  ok('the separate symptoms widget is gone', !visitHtml.includes('visitSymptomsPick'));
  ok('a common complaint can be selected and inserted',
    visitHtml.includes('id="chiefComplaintPick"') && visitHtml.includes('id="chiefComplaintInsert"'));
  ok('the complaint picker allows several selections',
    /<select[^>]+id="chiefComplaintPick"[^>]*multiple/.test(visitHtml));

  ok('examination findings use a multi-select', visitHtml.includes('id="examFindingsPick"'));
  ok('a visible Add new control exists', visitHtml.includes('data-tag-add="1"'));
  ok('the multi-select is really multiple', /<select[^>]+id="examFindingsPick"[^>]*multiple/.test(visitHtml));
  ok('the saved finding is selected', visitHtml.includes('<option value="4" selected>Chest clear</option>'));
  ok('the rest of the catalogue is offered', visitHtml.includes('<option value="5">Crepitations</option>'));
  ok('saved ids are posted as a hidden field', visitHtml.includes('id="examFindingIds" value="4"'));
  ok('unresolved custom names have their own field', visitHtml.includes('name="examination_findings"'));
  ok('free-text examination notes are kept', /<textarea[^>]+name="clinical_notes"/.test(visitHtml));
  ok('the notes textarea keeps its value', visitHtml.includes('Alert and oriented. No focal signs.'));
  ok('notes are no longer a single-value picklist', !visitHtml.includes('data-pick="clinical_notes"'));
  ok('the catalogue is fetched once per page', clinic.__catalogueFetches() === 1,
    clinic.__catalogueFetches() + ' fetches');

  /* 2. The new-consultation modal uses the same controls. */
  await clinic.__pages.clinicNewVisit(5, 'Sara Ahmed', null);
  const newHtml = modal.html;
  ok('new consultation offers the complaint insert', newHtml.includes('id="chiefComplaintInsert"'));
  ok('new consultation has no symptoms field', !newHtml.includes('name="symptoms"'));
  ok('new consultation offers the findings multi-select', newHtml.includes('id="examFindingsPick"'));
  ok('new consultation keeps the notes box', newHtml.includes('name="clinical_notes"'));
  ok('the cached catalogue is reused', clinic.__catalogueFetches() === 1,
    clinic.__catalogueFetches() + ' fetches');

  /* 3. Payload sync: ids vs unresolved custom names. */
  const sync = (values) => {
    const sel = { selectedOptions: values.map((v) => ({ value: v })) };
    const hidden = { ids: { value: '' }, names: { value: '' } };
    const wrap = {
      querySelector(q) {
        if (q === '.clinic-tag-select') return sel;
        if (q === 'input[name="examination_finding_ids"]') return hidden.ids;
        if (q === 'input[name="examination_findings"]') return hidden.names;
        return null;
      },
    };
    clinic.__syncTag(wrap);
    return hidden;
  };
  const plain = sync(['4', '5']);
  ok('selected ids are serialized', plain.ids.value === '4,5', plain.ids.value);
  ok('no pending names when everything is saved', plain.names.value === '');
  const pending = sync(['4', 'new:New finding', 'new:New finding']);
  ok('unresolved custom tags are sent as text',
    pending.names.value === '["New finding"]', pending.names.value);
  ok('ids and pending names are kept apart', pending.ids.value === '4', pending.ids.value);
  const dedupe = sync(['4', '4', '5']);
  ok('duplicate ids are removed', dedupe.ids.value === '4,5', dedupe.ids.value);

  /* 4. Patient record detail shows the same saved data. */
  await clinic.__openDetail('visit', 7, {});
  ok('patient detail shows the merged complaint', viewer.html.includes('Chief complaint / presenting symptoms'));
  ok('patient detail shows the complaint text', viewer.html.includes('Fever and headache for 3 days; nausea'));
  ok('patient detail lists the saved findings', viewer.html.includes('Examination findings')
    && viewer.html.includes('clinic-tag-chip')
    && viewer.html.includes('Chest clear'));
  ok('patient detail keeps the free-text notes', viewer.html.includes('Alert and oriented. No focal signs.'));
  ok('patient detail no longer has a separate symptoms row', !/>Symptoms</.test(viewer.html));

  /* 5. Read-only + escaping. */
  const locked = clinic.__formFields({ chief_complaint: 'Headache', clinical_notes: '' }, false,
    { examinationOptions: CATALOGUE });
  ok('read-only mode disables the complaint field and insert button',
    /id="visitChiefComplaint"[^>]*disabled/.test(locked)
    && /id="chiefComplaintInsert"[^>]*disabled/.test(locked));
  ok('read-only mode disables the findings picker', /id="examFindingsPick"[^>]*disabled/.test(locked));
  ok('read-only mode hides the Add new control', !locked.includes('data-tag-add'));
  const risky = clinic.__formFields({ chief_complaint: '<script>alert(1)</script>', clinical_notes: 'a & b' }, true,
    { examinationOptions: CATALOGUE });
  ok('complaint text is escaped', !risky.includes('<script>') && risky.includes('&lt;script&gt;'));
  ok('notes text is escaped', risky.includes('a &amp; b'));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll clinical form render checks passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

