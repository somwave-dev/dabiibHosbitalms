/* Throwaway render check: the consultation fee is decided once, on the
 * appointment (booking) form — the open-consultation modal and the
 * consultation/visit page must not offer fee inputs again.
 * Run: node tools/_clinic-fee-placement-check.js */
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
      value: '', textContent: '', innerHTML: '', children: [], selectedOptions: [], options: [],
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
    location: { hash: '#/appointments' },
    navigator: {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    FormData: class { constructor() {} entries() { return []; } },
    UI: {
      esc, money: (v) => '$' + Number(v || 0).toFixed(2), moneyInput: (v) => String(Number(v || 0)),
      qty: (v) => String(v ?? 0), initials: (v) => String(v || '?').slice(0, 1).toUpperCase(),
      humanize: (v) => String(v || ''), badge: (v) => `<span class="badge">${v}</span>`,
      idLink: (v) => String(v), nameLink: (h, n) => `<a href="${h}">${n}</a>`,
      date: (v) => String(v || ''), dateTime: (v) => String(v || ''), isoDate: () => '2026-10-21',
      dateInputValue: (v) => String(v || ''),
      toast() {}, error() {}, alertHtml: (m) => String(m), errorHtml: (e) => String(e && e.message ? e.message : e),
      rowsFrom: (res) => { const d = res?.data; return Array.isArray(d) ? d : (d?.rows || []); },
      modalForm: async (title, html, submit, opts) => {
        Object.assign(modal, { title, html, submit, opts: opts || {} });
        return fakeEl('#modal');
      },
      initSelect2() {}, initSelect2Ajax() {}, viewModal: async () => fakeEl('#view'), qrUrl: async () => '',
      pills: () => '', summaryCards: () => '', stat: () => '', iconClass: () => 'bi-dot',
      selectOptions: () => '<option value="1">Dr Ali</option>', formValues: () => ({}),
      confirm: async () => true, confirmApi: async () => true, closeModal() {}, withBusy: async (b, fn) => fn(),
      pageHead: ({ title, subtitle, actions }) => `<div class="page-head"><div class="page-head-left"><div><h1 class="page-title">${title}</h1><p class="page-sub">${subtitle || ''}</p></div></div><div class="page-head-actions">${actions || ''}</div></div>`,
    },
    DT: {
      server: () => {}, rowActions: () => '', actionCol: () => ({ title: '', data: null }),
      icon: () => '', confirmDelete: async () => true,
      statusBadge: (s) => `<span class="badge">${s}</span>`, moneyStatus: (s) => `<span class="badge">${s}</span>`,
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


const DOCTOR = { id: 9, full_name: 'Dr Ali', specialization: 'GP', consultation_fee: 60 };
const APPT = {
  id: 3, appointment_no: 'APPT-0003', patient_id: 5, patient_name: 'Sara Ahmed', mrn: 'MRN-5',
  doctor_id: 9, doctor_name: 'Dr Ali', department_name: 'General', appointment_date: '2026-10-21',
  appointment_time: '10:30:00', status: 'confirmed', checked_in_at: null, reason: 'Headache',
  notes: '', consultation_fee: 60, charge_consultation: 1, consultation_discount: 15, visits: [],
};
const VISIT = {
  id: 7, visit_no: 'VIS-0007', patient_id: 5, patient_name: 'Sara Ahmed', mrn: 'MRN-5', age: 30,
  doctor_id: 9, doctor_name: 'Dr Ali', status: 'in_consultation', visit_date: '2026-10-21',
  visit_type: 'opd', chief_complaint: 'Headache', symptoms: '', diagnosis: '', treatment_plan: '',
  clinical_notes: '', follow_up_date: '', allergies: [], diagnoses: [], vitals: [], prescriptions: [],
  lab_orders: [], consultation_fee: 60, charge_consultation: 1, consultation_discount: 15,
};

const load = () => {
  const sb = makeSandbox();
  sb.Pages = { live() {}, liveReload() {} };
  sb.AppAPI = {
    get: async (url) => {
      const u = String(url);
      if (u.includes('/doctors')) return { data: { rows: [DOCTOR] } };
      if (u.startsWith('/appointments/')) return { data: APPT };
      if (u.startsWith('/visits/')) return { data: VISIT };
      if (u.startsWith('/patients/')) return { data: { id: 5, full_name: 'Sara Ahmed' } };
      return { data: {} };
    },
    post: async () => ({ data: {} }), put: async () => ({ data: {} }), del: async () => ({ data: {} }),
  };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/pages/clinic.js'), 'utf8'), sb, { filename: 'clinic.js' });
  sb.__pages = vm.runInContext('Pages', sb);
  sb.__feePayload = vm.runInContext('clinicConsultFeePayload', sb);
  sb.__bindFee = vm.runInContext('clinicBindConsultFeeStrip', sb);
  return sb;
};

(async () => {
  const clinic = load();

  // 1. Booking: the fee is decided here.
  await clinic.__pages.clinicNewAppointment(5, 'Sara Ahmed');
  const bookHtml = modal.html;
  ok('booking form renders the fee strip', /data-consult-fee="1"/.test(bookHtml));
  // The booking always records the fee, so there is no "charge patient" switch to
  // turn off — the advance setting decides when the money is taken instead.
  ok('booking form has no "Charge patient" switch', !bookHtml.includes('id="visitChargeConsult"'));
  ok('booking form marks the strip always-charged', bookHtml.includes('data-always-charge="1"'));
  ok('booking form keeps the amount + discount inputs',
    bookHtml.includes('id="visitConsultFee"') && bookHtml.includes('id="visitConsultDisc"'));
  ok('booking form shows "Patient pays"', bookHtml.includes('id="visitConsultNet"'));
  ok('booking form no longer asks for a payment method', !bookHtml.includes('visitPayMethod'));

  // 2. Opening the consultation from that appointment: clinical work only.
  await clinic.__pages.clinicNewVisit(5, 'Sara Ahmed', 3);
  const consultHtml = modal.html;
  ok('open-consultation modal drops the fee strip', !consultHtml.includes('data-consult-fee'));
  ok('open-consultation modal drops the fee inputs',
    !consultHtml.includes('visitConsultFee') && !consultHtml.includes('visitChargeConsult'));
  ok('open-consultation modal still takes the clinical fields', consultHtml.includes('name="chief_complaint"'));

  // 3. The consultation page: read-only, no fee card/inputs.
  await clinic.__pages.visitView(7);
  const visitHtml = nodes.get('#page').innerHTML;
  ok('consultation page renders', /Consultation VIS-0007/.test(visitHtml) && visitHtml.includes('visitForm'));
  ok('consultation page has no fee strip', !visitHtml.includes('data-consult-fee'));
  ok('consultation page has no fee inputs',
    !visitHtml.includes('visitConsultFee') && !visitHtml.includes('visitChargeConsult'));
  ok('consultation page has no fee card', !/Consultation fee<\/h6>/.test(visitHtml));

  // 4. The appointment details page shows the booked fee read-only.
  await clinic.__pages.appointmentView(3);
  const apptHtml = nodes.get('#page').innerHTML;
  ok('appointment page shows the booked fee', /Consultation fee<\/span><strong>\$45\.00/.test(apptHtml));
  ok('appointment page has no fee inputs',
    !apptHtml.includes('visitConsultFee') && !apptHtml.includes('visitChargeConsult'));

  APPT.charge_consultation = 0;
  await clinic.__pages.appointmentView(3);
  ok('a "not charged" booking says so', /not charged/.test(nodes.get('#page').innerHTML));
  APPT.charge_consultation = null;
  await clinic.__pages.appointmentView(3);
  ok('a legacy booking without the switch reads as charged', !/not charged/.test(nodes.get('#page').innerHTML));
  APPT.charge_consultation = 1;

  // 5. The booking payload carries the fee decision, nothing else.
  const strip = (charge, fee, disc) => ({
    // A real strip node carries the flag the payload reads for switch-less forms.
    dataset: {},
    querySelector(sel) {
      if (sel === '[data-consult-fee]') return this;
      if (sel === '#visitChargeConsult') return { checked: charge };
      if (sel === '#visitConsultFee') return { value: String(fee) };
      if (sel === '#visitConsultDisc') return { value: String(disc) };
      return null;
    },
  });
  const asForm = (s) => ({ closest: () => null, querySelector: (sel) => s.querySelector(sel) });
  const on = clinic.__feePayload(asForm(strip(true, 60, 15)));
  ok('booking payload sends the fee', on.consultation_fee === '60' || on.consultation_fee === 60);
  ok('booking payload sends the discount', on.consultation_discount === '15' || on.consultation_discount === 15);
  ok('booking payload sends "charge" as 1', on.charge_consultation === 1);
  ok('booking payload has no payment fields', !('payment_method_id' in on) && !('payment_amount' in on));
  const off = clinic.__feePayload(asForm(strip(false, 60, 0)));
  ok('booking payload can send "do not charge"', off.charge_consultation === 0);
  ok('no strip -> no fee payload',
    Object.keys(clinic.__feePayload({ closest: () => null, querySelector: () => null })).length === 0);

  // 6. Typing an amount is enough to charge it; an explicit "off" still wins.
  const page = fakeEl('#feeRoot');
  page.querySelector = (sel) => fakeEl(sel);
  clinic.__bindFee(page, [], '#apptDoctor');
  const toggle = fakeEl('#visitChargeConsult');
  const feeInput = fakeEl('#visitConsultFee');
  const fire = (el, type) => (el.handlers[type] || []).forEach((fn) => fn());
  toggle.checked = false;
  feeInput.value = '40';
  fire(feeInput, 'input');
  ok('typing an amount switches charging on', toggle.checked === true);
  toggle.checked = false;
  fire(toggle, 'change');           // the user says "do not charge"
  feeInput.value = '50';
  fire(feeInput, 'input');
  ok('an explicit "do not charge" survives a typed amount', toggle.checked === false);

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll consultation fee placement checks passed');
  process.exit(fails ? 1 : 0);
})();
