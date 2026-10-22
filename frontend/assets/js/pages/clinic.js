/**
 * Clinic / Pharmacy pages: Patients, Doctors, Appointments, Visits,
 * Prescriptions, Pharmacy queue and Laboratory.
 *
 * These pages sit on top of the existing ERP: patients link to customers,
 * doctors link to users/employees, departments reuse the HR table, and
 * pharmacy dispensing flows through the real inventory/sales pipeline.
 *
 * Clinic status labels live in DT.statuses (core/datatables.js) so a badge never
 * prints a raw value such as `in_consultation`.
 */

function clinicTabs(items, active, hashBase) {
  return UI.pills(items, active, hashBase);
}

const CLINIC_BLOOD_GROUPS = [
  ['', '— Select —'],
  ['A+', 'A+'], ['A-', 'A-'],
  ['B+', 'B+'], ['B-', 'B-'],
  ['AB+', 'AB+'], ['AB-', 'AB-'],
  ['O+', 'O+'], ['O-', 'O-'],
  ['unknown', 'Unknown'],
];

/** Options for one patient-form select (same markup everywhere in the form). */
function clinicPatientSelect(name, options, current) {
  const value = String(current ?? '');
  return `<select name="${name}" class="form-select lookup-skip">${
    options.map(([v, l]) => `<option value="${UI.esc(v)}"${value === String(v) ? ' selected' : ''}>${UI.esc(l)}</option>`).join('')
  }</select>`;
}

/**
 * Register / edit a patient.
 *
 * Reception only needs five things to open a file: name, phone, sex, date of
 * birth and address. Everything else on `patients` (blood group, emergency
 * contact, ID document, status) lives under "More details", so the form opens
 * short without dropping a single column from the API.
 */
async function clinicPatientForm(row = {}) {
  let full = { ...row };
  if (row.id) {
    try {
      full = { ...full, ...((await AppAPI.get('/patients/' + row.id)).data || {}) };
    } catch { /* the row we already have is still editable */ }
  }
  const val = (key) => UI.esc(full[key] ?? '');
  const optionalKeys = ['blood_group', 'city', 'emergency_contact_name', 'emergency_contact_phone', 'document_no'];
  const openDetails = optionalKeys.some((k) => String(full[k] ?? '').trim() !== '');
  await UI.modalForm(row.id ? 'Edit patient' : 'New patient', `
    <div class="clinic-patient-form">
      <div class="row g-3">
        <div class="col-12">
          <label class="form-label">Full name <span class="text-danger">*</span></label>
          <input name="full_name" class="form-control" value="${val('full_name')}"
            placeholder="e.g. Ahmed Mohamed Ali" required autocomplete="off">
        </div>
        <div class="col-md-6">
          <label class="form-label">Phone</label>
          <input name="phone" class="form-control" value="${val('phone')}"
            placeholder="e.g. 0612345678" inputmode="tel" autocomplete="off">
        </div>
        <div class="col-md-6">
          <label class="form-label">Sex</label>
          ${clinicPatientSelect('gender', [['', '— Select —'], ['male', 'Male'], ['female', 'Female'], ['other', 'Other']], full.gender || '')}
        </div>
        <div class="col-md-6">
          <label class="form-label">Date of birth</label>
          <input name="date_of_birth" type="date" class="form-control" value="${val('date_of_birth')}">
        </div>
        <div class="col-md-6">
          <label class="form-label">City</label>
          <input name="city" class="form-control" value="${val('city')}" placeholder="e.g. Mogadishu">
        </div>
        <div class="col-12">
          <label class="form-label">Address</label>
          <textarea name="address" class="form-control" rows="2"
            placeholder="Street, district, building">${UI.esc(full.address || '')}</textarea>
        </div>
      </div>
      <details class="clinic-patient-more mt-3"${openDetails ? ' open' : ''}>
        <summary><i class="bi bi-sliders2 me-1"></i>More details <span class="text-muted fw-normal">optional</span></summary>
        <div class="row g-3 mt-1">
          <div class="col-md-6">
            <label class="form-label">Blood group</label>
            ${clinicPatientSelect('blood_group', CLINIC_BLOOD_GROUPS, full.blood_group || '')}
          </div>
          <div class="col-md-6">
            <label class="form-label">Emergency contact</label>
            <input name="emergency_contact_name" class="form-control" value="${val('emergency_contact_name')}" placeholder="Contact person name">
          </div>
          <div class="col-md-6">
            <label class="form-label">Emergency phone</label>
            <input name="emergency_contact_phone" class="form-control" value="${val('emergency_contact_phone')}" placeholder="Emergency contact phone">
          </div>
          <div class="col-md-6">
            <label class="form-label">ID document</label>
            ${clinicPatientSelect('document_type', [['', '— Select —'], ['passport', 'Passport'], ['national_id', 'National ID']], full.document_type || '')}
          </div>
          <div class="col-md-6">
            <label class="form-label">Document no</label>
            <input name="document_no" class="form-control" value="${val('document_no')}" placeholder="Passport or National ID number">
          </div>
          <div class="col-md-6">
            <label class="form-label">Status</label>
            ${clinicPatientSelect('status', [['active', 'Active'], ['inactive', 'Inactive']], full.status || 'active')}
          </div>
        </div>
      </details>
    </div>`, async (d) => {
    d.full_name = String(d.full_name || '').trim();
    if (!d.full_name) throw new Error("Enter the patient's full name.");
    if (!d.status) d.status = 'active';
    if (row.id) await AppAPI.put('/patients/' + row.id, d);
    else await AppAPI.post('/patients', d);
    UI.toast(row.id ? 'Patient updated' : 'Patient registered');
    ERP.route();
  }, { size: 'modal-lg', model: full, submitText: row.id ? 'Save changes' : 'Register patient' });
}

Pages.patients = async function (parts) {
  if (parts[0]) return Pages.patientView(parts[0]);
  const canCreate = ERP.can('patients.create');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Patients',
      subtitle: 'One register for clinic and billing — includes customers added from Sales invoices',
      actions: canCreate ? '<button class="btn btn-primary btn-sm" id="newPatient"><i class="bi bi-plus-lg"></i> New patient</button>' : '',
    })}
    <div class="table-shell"><table id="patientsTable" class="table table-hover w-100"></table></div>`;
  document.getElementById('newPatient')?.addEventListener('click', (e) => {
    UI.withBusy(e.currentTarget, () => clinicPatientForm()).catch((err) => UI.error(err));
  });
  DT.server('#patientsTable', {
    url: '/patients',
    buttons: true,
    columns: [
      { title: 'MRN', data: 'mrn', render: (v, _, r) => UI.idLink(v, { href: '#/patients/' + r.id }) },
      { title: 'Name', data: 'full_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.id, v, 'bi-person-vcard') },
      { title: 'Phone', data: 'phone', render: (v) => UI.esc(v || '—') },
      { title: 'Sex', data: 'gender', render: (v) => UI.esc(v || '—') },
      { title: 'Age', data: 'age', render: (v) => (v != null ? UI.esc(v) : '—') },
      { title: 'City', data: 'city', render: (v) => UI.esc(v || '—') },
      { title: 'Blood group', data: 'blood_group', render: (v) => UI.esc(v || '—') },
      {
        title: 'Balance',
        data: 'balance',
        className: 'text-end',
        render: (v) => {
          const n = Number(v);
          if (!Number.isFinite(n) || Math.abs(n) < 0.0001) return '<span class="text-muted">0.00</span>';
          return `<span class="fw-semibold">${UI.money(n)}</span>`;
        },
      },
      { title: 'Registered', data: 'registered_at', render: (v) => UI.date(v) },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
    ],
    on: {
      async edit(row) {
        await clinicPatientForm(row);
      },
    },
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open profile', href: '#/patients/' + r.id },
      ERP.can('patients.create') ? { act: 'edit', title: 'Edit' } : null,
      ERP.can('visits.consult') ? { act: 'consult', title: 'Open consultation', icon: 'bi-heart-pulse' } : null,
    ].filter(Boolean)),
  });
  // Wire the actions that are not plain links.
  setTimeout(() => {
    DT.on('#patientsTable', {
      async edit(row) {
        await clinicPatientForm(row);
      },
      async consult(row) {
        await Pages.clinicNewVisit(row.id);
      },
    });
  }, 60);
};

/* ------------------------------------------------------------------ *
 * Patient profile — independent section renderers + scoped live sync
 *
 * The detail page used to be one monolithic loader, so any change anywhere in
 * the clinic forced a full page reload. Each block below is now rendered
 * independently and refreshed only when a Realtime event actually touches this
 * patient (`scope.patient_id`), so two nurses can work on the same patient
 * without either screen flickering, losing scroll position or dropping a modal.
 * ------------------------------------------------------------------ */

/** Event family → the blocks a change to that family invalidates. */
const PATIENT_SECTION_MAP = {
  patient: ['head', 'profile'],
  patient_allergy: ['allergies', 'profile'],
  patient_history: ['history', 'profile'],
  appointment: ['appointments', 'stats'],
  visit: ['visits', 'stats', 'head'],
  visit_vital: ['visits'],
  diagnosis: ['visits'],
  prescription: ['prescriptions', 'stats'],
  prescription_item: ['prescriptions'],
  dispensing: ['prescriptions', 'billing'],
  lab_order: ['labs', 'stats'],
  lab_order_item: ['labs'],
  lab_test: ['labs'],
  sales_invoice: ['billing'],
  payment: ['billing'],
};

function clinicKv(label, value, icon) {
  return `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
}

/**
 * The doctor profile of the session user (doctors.user_id -> users.id). The
 * logged-in user is normally the doctor opening the consultation, so the Doctor
 * field starts on their own profile; every other doctor stays selectable for a
 * receptionist opening a visit on someone's behalf.
 */
function clinicMyDoctorId(rows) {
  const uid = ERP.session?.user?.id;
  const eid = ERP.session?.user?.employee_id;
  const list = rows || [];
  if (uid) {
    const byUser = list.find((d) => d.user_id != null && String(d.user_id) === String(uid));
    if (byUser) return byUser.id;
  }
  if (eid) {
    const byEmp = list.find((d) => d.employee_id != null && String(d.employee_id) === String(eid));
    if (byEmp) return byEmp.id;
  }
  return null;
}

/** Pre-select the logged-in clinician; picker stays editable for reception. */
function clinicBindDefaultDoctor(selectEl, rows, preferredId) {
  if (!selectEl) return;
  const id = preferredId ?? clinicMyDoctorId(rows);
  if (id == null || id === '') return;
  const val = String(id);
  selectEl.value = val;
  if (window.jQuery && $(selectEl).hasClass('select2-hidden-accessible')) {
    $(selectEl).val(val).trigger('change');
  }
}

function ptViewBtn(kind, id) {
  return `<button type="button" class="btn btn-sm btn-outline-primary pt-row-view" data-pt-kind="${UI.esc(kind)}" data-pt-id="${UI.esc(String(id))}" title="View details" aria-label="View details"><i class="bi bi-eye"></i></button>`;
}

function patientCanReverseLedgerLine(r) {
  const st = String(r.status || '').toLowerCase();
  if (r.entity === 'invoice' && Number(r.entity_id) > 0) {
    return ['posted', 'paid', 'partial', 'void'].includes(st)
      && ERP.canTabAction('sales', 'invoices', 'update');
  }
  if (r.entity === 'payment' && Number(r.entity_id) > 0) {
    return st === 'posted'
      && (ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'delete'));
  }
  return false;
}

function patientLedgerReverseLabel(r) {
  if (r.entity === 'invoice') return 'Reverse to draft';
  if (r.entity === 'payment') return 'Void payment';
  return 'Reverse';
}

async function patientReverseLedgerLine(r, stmtRange = {}) {
  const entityId = Number(r.entity_id || 0);
  if (!entityId || !patientCanReverseLedgerLine(r)) return false;
  const isInv = r.entity === 'invoice';
  const ok = await UI.confirmApi({
    title: patientLedgerReverseLabel(r) + '?',
    text: isInv
      ? 'Reverses journal, stock, and cash legs, then returns the invoice to Draft. You can edit or remove it from Sales.'
      : 'Voids this receipt: reverses the journal and wallet movement; invoice balances update.',
    confirmText: patientLedgerReverseLabel(r),
    danger: true,
    success: isInv ? 'Invoice is draft again' : 'Payment voided',
    request: () => (isInv
      ? AppAPI.post('/sales/invoices/' + entityId + '/reverse-draft', {})
      : AppAPI.post('/accounting/payments/' + entityId + '/void', {})),
  });
  if (ok) {
    if (typeof stmtRange.reload === 'function') await stmtRange.reload();
    else ERP.route();
  }
  return !!ok;
}

function ptDetailReport(title, subtitle, badgeHtml, sectionsHtml) {
  return `<div class="pt-detail-report">
    <div class="pt-detail-head card-soft p-3 mb-3">
      <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div>
          <p class="pt-detail-kicker mb-1">Patient record</p>
          <h6 class="mb-0">${UI.esc(title)}</h6>
          ${subtitle ? `<p class="text-muted small mb-0 mt-1">${UI.esc(subtitle)}</p>` : ''}
        </div>
        ${badgeHtml || ''}
      </div>
    </div>
    ${sectionsHtml}
  </div>`;
}

function ptDetailSection(title, icon, innerHtml) {
  return `<div class="card-soft p-3 mb-3"><h6 class="mb-3"><i class="bi ${icon} me-2"></i>${UI.esc(title)}</h6>${innerHtml}</div>`;
}

function ptDetailGrid(pairs) {
  const kv = (label, value, icon, raw) => `<div class="profile-kv"><i class="bi ${icon || 'bi-dot'}"></i><div><span>${UI.esc(label)}</span><strong>${raw ? value : UI.esc(value ?? '—')}</strong></div></div>`;
  return `<div class="profile-grid">${pairs.map((p) => kv(p[0], p[1], p[2], p[3])).join('')}</div>`;
}

async function openPatientTabDetail(kind, id, patient, stmtRange = {}) {
  const footer = (href, label) => `<a class="btn btn-primary" href="${href}"><i class="bi bi-box-arrow-up-right me-1"></i>${label}</a>
    <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>`;
  UI.viewModal('Loading…', UI.loading('Fetching record…'), { size: 'modal-lg' });
  try {
    let title = 'Record';
    let body = '';
    let foot = '<button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>';
    if (kind === 'ledger') {
      const from = stmtRange.from ?? UI.isoMonthStartLocal();
      const to = stmtRange.to ?? UI.isoDateLocal();
      const filtered = UI.filterPatientLedgerByRange(patient.ledger || [], from, to);
      const r = filtered[Number(id)];
      if (!r) throw new Error('Line not found');
      title = r.ref || r.label || 'Statement line';
      const debit = Number(r.charged) || 0;
      const credit = Number(r.paid) || 0;
      body = ptDetailReport(title, UI.dateTime(r.at), DT.typeBadge(r.type || r.entity || 'entry'), `
        ${ptDetailSection('Transaction', 'bi-journal-text', ptDetailGrid([
          ['Date / time', UI.dateTime(r.at), 'bi-calendar3'],
          ['Type', r.label || r.type || '—', 'bi-tag'],
          ['Reference', r.ref || '—', 'bi-hash'],
          ['Description', r.description || '—', 'bi-card-text'],
          ['Debit', debit ? UI.money(debit) : '—', 'bi-arrow-down-left'],
          ['Credit', credit ? UI.money(credit) : '—', 'bi-arrow-up-right'],
        ]))}`);
      const revBtn = patientCanReverseLedgerLine(r)
        ? `<button type="button" class="btn btn-outline-danger" id="ptStmtReverse"><i class="bi bi-arrow-counterclockwise me-1"></i>${UI.esc(patientLedgerReverseLabel(r))}</button>`
        : '';
      if (r.entity === 'invoice' && r.entity_id) foot = revBtn + footer('#/sales/invoices/' + r.entity_id, 'Open invoice');
      else if (r.entity === 'lab_order' && r.entity_id) foot = footer('#/laboratory/orders/' + r.entity_id, 'Open lab order');
      else if (r.entity === 'payment' && r.entity_id) foot = revBtn + footer('#/accounting/payments/' + r.entity_id, 'Open payment');
    } else if (kind === 'appointment') {
      const a = (await AppAPI.get('/appointments/' + id)).data;
      title = a.appointment_no || 'Appointment';
      body = ptDetailReport(title, a.patient_name || patient.full_name, DT.statusBadge(a.status), `
        ${ptDetailSection('Appointment', 'bi-calendar-check', ptDetailGrid([
          ['Patient', a.patient_name, 'bi-person-vcard'],
          ['MRN', a.mrn, 'bi-hash'],
          ['Phone', a.patient_phone, 'bi-telephone'],
          ['Doctor', a.doctor_name, 'bi-clipboard-pulse'],
          ['Department', a.department_name, 'bi-diagram-3'],
          ['Date', UI.date(a.appointment_date), 'bi-calendar3'],
          ['Time', a.appointment_time ? String(a.appointment_time).slice(0, 5) : '—', 'bi-clock'],
          ['Checked in', a.checked_in_at ? UI.dateTime(a.checked_in_at) : '—', 'bi-box-arrow-in-right'],
        ]) + (a.reason ? `<div class="mt-3"><span class="text-muted small">Reason</span><div class="pt-detail-block">${UI.esc(a.reason)}</div></div>` : '')
          + (a.notes ? `<div class="mt-2"><span class="text-muted small">Notes</span><div class="pt-detail-block">${UI.esc(a.notes)}</div></div>` : '')
        )}${(a.visits || []).length ? ptDetailSection('Linked visits', 'bi-heart-pulse', `<div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Visit</th><th>Date</th><th>Status</th></tr></thead><tbody>${(a.visits || []).map((v) => `<tr><td>${UI.esc(v.visit_no)}</td><td>${UI.date(v.visit_date)}</td><td>${DT.statusBadge(v.status)}</td></tr>`).join('')}</tbody></table></div>`) : ''}`);
      foot = footer('#/appointments/' + id, 'Open appointment');
    } else if (kind === 'visit') {
      const v = (await AppAPI.get('/visits/' + id)).data;
      const findings = v.examination_findings || [];
      title = v.visit_no || 'Visit';
      body = ptDetailReport(title, [v.patient_name, v.doctor_name].filter(Boolean).join(' · '), DT.statusBadge(v.status), `
        ${ptDetailSection('Consultation', 'bi-heart-pulse', ptDetailGrid([
          ['Visit date', UI.date(v.visit_date), 'bi-calendar3'],
          ['Doctor', v.doctor_name, 'bi-clipboard-pulse'],
          ['Type', v.visit_type, 'bi-tag'],
          ['Chief complaint / presenting symptoms', v.chief_complaint, 'bi-chat-left-text'],
          ['Diagnosis', v.diagnosis, 'bi-clipboard2-pulse'],
          ['Treatment plan', v.treatment_plan, 'bi-prescription'],
          ['Follow-up', v.follow_up_date ? UI.date(v.follow_up_date) : '—', 'bi-calendar-event'],
        ]) + (findings.length ? `<div class="mt-3"><span class="text-muted small">Examination findings</span><div class="clinic-tag-view">${findings.map((f) => `<span class="clinic-tag-chip">${UI.esc(f.name)}</span>`).join('')}</div></div>` : '')
          + (v.clinical_notes ? `<div class="mt-3"><span class="text-muted small">Examination / notes</span><div class="pt-detail-block">${UI.esc(v.clinical_notes)}</div></div>` : '')
        )}${(v.vitals || []).length ? ptDetailSection('Latest vitals', 'bi-activity', ptDetailGrid([
          ['BP', v.vitals[0].blood_pressure, 'bi-heart'],
          ['Pulse', v.vitals[0].pulse ? v.vitals[0].pulse + ' bpm' : '—', 'bi-activity'],
          ['Temp', v.vitals[0].temperature ? v.vitals[0].temperature + ' °C' : '—', 'bi-thermometer-half'],
          ['SpO2', v.vitals[0].oxygen_saturation ? v.vitals[0].oxygen_saturation + ' %' : '—', 'bi-droplet'],
        ])) : ''}`);
      foot = footer('#/visits/' + id, 'Open consultation');
    } else if (kind === 'prescription') {
      const rx = (await AppAPI.get('/prescriptions/' + id)).data;
      title = rx.prescription_no || 'Prescription';
      const items = rx.items || [];
      body = ptDetailReport(title, [rx.patient_name, rx.doctor_name].filter(Boolean).join(' · '), DT.statusBadge(rx.status), `
        ${ptDetailSection('Prescription', 'bi-prescription', ptDetailGrid([
          ['Date', UI.date(rx.prescription_date), 'bi-calendar3'],
          ['Doctor', rx.doctor_name, 'bi-clipboard-pulse'],
          ['Visit', rx.visit_no || '—', 'bi-heart-pulse'],
          ['Items', String(items.length), 'bi-capsule'],
        ]) + (rx.notes ? `<div class="mt-3"><span class="text-muted small">Notes</span><div class="pt-detail-block">${UI.esc(rx.notes)}</div></div>` : '')
        )}${ptDetailSection('Medicines', 'bi-capsule', items.length ? `<div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Medicine</th><th class="text-end">Qty</th><th>Dose</th><th>Status</th></tr></thead><tbody>${items.map((i) => `<tr>
          <td>${UI.esc(i.product_name)}<div class="small text-muted">${UI.esc(i.sku || '')}</div></td>
          <td class="text-end">${UI.qty(i.quantity)}</td>
          <td>${UI.esc([i.dose, i.frequency, i.duration].filter(Boolean).join(' · ') || '—')}</td>
          <td>${DT.statusBadge(i.status)}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-muted mb-0">No medicines on this prescription.</p>')}`);
      foot = footer('#/prescriptions/view/' + id, 'Open prescription');
    } else if (kind === 'lab') {
      const o = (await AppAPI.get('/lab-orders/' + id)).data;
      title = o.order_no || 'Lab order';
      const tests = o.items || [];
      body = ptDetailReport(title, o.patient_name || patient.full_name, DT.statusBadge(o.status), `
        ${ptDetailSection('Order', 'bi-thermometer', ptDetailGrid([
          ['Order date', UI.date(o.order_date), 'bi-calendar3'],
          ['Priority', o.priority, 'bi-lightning-charge'],
          ['Tests', String(tests.length), 'bi-clipboard2-pulse'],
          ['Subtotal', UI.money(o.subtotal_amount ?? o.total_amount), 'bi-cash'],
          ['Discount', UI.money(o.discount_amount), 'bi-percent'],
          ['Total', UI.money(o.total_amount), 'bi-receipt'],
        ]) + (o.notes ? `<div class="mt-3"><span class="text-muted small">Notes</span><div class="pt-detail-block">${UI.esc(o.notes)}</div></div>` : '')
        )}${ptDetailSection('Tests', 'bi-eyedropper', tests.length ? `<div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Test</th><th>Specimen</th><th>Result</th><th>Status</th></tr></thead><tbody>${tests.map((t) => `<tr>
          <td>${UI.esc(t.test_name || t.name)}</td>
          <td>${UI.esc(t.specimen || '—')}</td>
          <td>${UI.esc(t.result_value != null && t.result_value !== '' ? t.result_value + (t.result_unit ? ' ' + t.result_unit : '') : '—')}</td>
          <td>${DT.statusBadge(t.status)}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-muted mb-0">No tests on this order.</p>')}`);
      foot = footer('#/laboratory/orders/' + id, 'Open lab order');
    } else {
      throw new Error('Unknown record type');
    }
    UI.disposeModalEl(document.getElementById('erpViewModal'));
    UI.viewModal(title, body, { size: 'modal-lg', footer: foot, htmlTitle: false });
    document.getElementById('ptStmtReverse')?.addEventListener('click', async () => {
      const done = await patientReverseLedgerLine(r, stmtRange);
      if (done) UI.disposeModalEl(document.getElementById('erpViewModal'));
    });
  } catch (err) {
    UI.disposeModalEl(document.getElementById('erpViewModal'));
    UI.error(err);
  }
}

function clinicEmptyRow(cols, msg) {
  return `<tr><td colspan="${cols}" class="text-muted text-center py-3">${msg}</td></tr>`;
}

/** Page head: name, identity line, back link and the action buttons. */
function patientHead(p) {
  return UI.pageHead({
    title: UI.esc(p.full_name),
    subtitle: [p.mrn, p.phone, p.gender, p.age != null ? p.age + ' yrs' : ''].filter(Boolean).join(' · '),
    back: '#/patients',
    actions: [
      ERP.can('visits.consult') ? '<button class="btn btn-sm btn-primary" id="pConsult"><i class="bi bi-heart-pulse"></i> Open consultation</button>' : '',
      ERP.can('appointments.manage') ? '<button class="btn btn-sm btn-outline-primary" id="pAppt"><i class="bi bi-calendar-plus"></i> Book appointment</button>' : '',
      '<button class="btn btn-sm btn-outline-primary" id="pInvoices"><i class="bi bi-receipt"></i> View invoices</button>',
      '<button class="btn btn-sm btn-outline-secondary" id="pClinicReport"><i class="bi bi-file-earmark-medical"></i> Print clinic report</button>',
      ERP.can('patients.create') ? '<button class="btn btn-sm btn-outline-secondary" id="pEdit"><i class="bi bi-pencil"></i> Edit</button>' : '',
    ].filter(Boolean).join(''),
  });
}

function patientStats(p) {
  return `
      <div class="col-6 col-md-3">${UI.stat('Appointments', String((p.appointments || []).length), 'bi-calendar-check', 'primary')}</div>
      <div class="col-6 col-md-3">${UI.stat('Visits', String((p.visits || []).length), 'bi-heart-pulse', 'info')}</div>
      <div class="col-6 col-md-3">${UI.stat('Prescriptions', String((p.prescriptions || []).length), 'bi-prescription', 'warning')}</div>
      <div class="col-6 col-md-3">${UI.stat('Lab orders', String((p.lab_orders || []).length), 'bi-thermometer', 'danger')}</div>`;
}

function patientProfileCard(p) {
  return `
          <div class="profile-hero mb-3">
            <span class="user-avatar user-avatar-fallback">${UI.esc(UI.initials(p.full_name))}</span>
            <div>
              <h2 class="h5 mb-1">${UI.esc(p.full_name)}</h2>
              <div>${UI.badge(p.status)}</div>
            </div>
          </div>
          <div class="profile-grid">
            ${clinicKv('MRN', UI.esc(p.mrn), 'bi-hash')}
            ${clinicKv('Phone', UI.esc(p.phone), 'bi-telephone')}
            ${clinicKv('Sex', UI.esc(p.gender ? UI.humanize(p.gender) : ''), 'bi-gender-ambiguous')}
            ${clinicKv('Date of birth', p.date_of_birth ? UI.date(p.date_of_birth) : '—', 'bi-calendar3')}
            ${clinicKv('Age', p.age != null ? p.age + ' yrs' : '—', 'bi-person')}
            ${clinicKv('Blood group', UI.esc(p.blood_group), 'bi-droplet')}
            ${clinicKv('City', UI.esc(p.city), 'bi-geo')}
            ${clinicKv('Emergency', UI.esc(p.emergency_contact_name), 'bi-telephone-plus')}
            ${clinicKv('Emergency phone', UI.esc(p.emergency_contact_phone), 'bi-phone')}
            ${clinicKv('Registered', p.registered_at ? UI.date(p.registered_at) : '—', 'bi-calendar-plus')}
          </div>
          ${p.address ? `<div class="text-muted small mt-3"><i class="bi bi-geo-alt me-1"></i>${UI.esc(p.address)}</div>` : ''}`;
}

function patientAllergies(p) {
  const allergies = p.allergies || [];
  return allergies.length ? `<ul class="list-unstyled mb-0 small">${allergies.map((a) => `<li class="d-flex justify-content-between border-bottom py-1">
            <span><strong>${UI.esc(a.allergen)}</strong>${a.reaction ? ' · ' + UI.esc(a.reaction) : ''}</span>
            ${UI.badge(a.severity === 'severe' ? 'out_of_stock' : (a.severity === 'moderate' ? 'low_stock' : 'active'))}
          </li>`).join('')}</ul>` : '<div class="text-muted small">No known allergies.</div>';
}

function patientHistory(p) {
  const history = p.history || [];
  return history.length ? `<ul class="list-unstyled mb-0 small">${history.map((h) => `<li class="border-bottom py-1">
            <strong>${UI.esc(h.condition_name)}</strong> ${UI.badge(h.status)}
            ${h.details ? `<div class="text-muted">${UI.esc(h.details)}</div>` : ''}
          </li>`).join('')}</ul>` : '<div class="text-muted small">No recorded history.</div>';
}

function patientVisits(p) {
  const visits = p.visits || [];
  return visits.length ? visits.map((v) => `<tr>
                <td>${UI.idLink(v.visit_no, { href: '#/visits/' + v.id })}</td>
                <td>${UI.date(v.visit_date)}</td>
                <td>${UI.esc(v.doctor_name || '—')}</td>
                <td>${UI.esc(v.diagnosis || '—')}</td>
                <td>${UI.badge(v.status)}</td>
                <td class="text-end">${ptViewBtn('visit', v.id)}</td>
              </tr>`).join('') : clinicEmptyRow(6, 'No visits yet.');
}

function patientAppointments(p) {
  const appointments = p.appointments || [];
  return appointments.length ? appointments.map((a) => `<tr>
                <td>${UI.idLink(a.appointment_no, { href: '#/appointments/' + a.id })}</td>
                <td>${UI.date(a.appointment_date)}</td>
                <td>${UI.esc(a.doctor_name || '—')}</td>
                <td>${UI.esc(a.reason || '—')}</td>
                <td>${DT.statusBadge(a.status)}</td>
                <td class="text-end">${ptViewBtn('appointment', a.id)}</td>
              </tr>`).join('') : clinicEmptyRow(6, 'No appointments yet.');
}

function patientPrescriptions(p) {
  const prescriptions = p.prescriptions || [];
  return prescriptions.length ? prescriptions.map((r) => `<tr>
                <td>${UI.idLink(r.prescription_no, { href: '#/prescriptions/view/' + r.id })}</td>
                <td>${UI.date(r.prescription_date)}</td>
                <td>${UI.esc(r.doctor_name || '—')}</td>
                <td>${UI.esc(r.item_count || 0)}</td>
                <td>${DT.statusBadge(r.status)}</td>
                <td class="text-end">${ptViewBtn('prescription', r.id)}</td>
              </tr>`).join('') : clinicEmptyRow(6, 'No prescriptions yet.');
}

function patientLabs(p) {
  const labOrders = p.lab_orders || [];
  return labOrders.length ? labOrders.map((o) => `<tr>
                <td>${UI.idLink(o.order_no, { href: '#/laboratory/orders/' + o.id })}</td>
                <td>${UI.date(o.order_date)}</td>
                <td>${UI.esc(o.test_count || 0)}</td>
                <td>${DT.statusBadge(o.status)}</td>
              </tr>`).join('') : clinicEmptyRow(4, 'No lab orders yet.');
}

function patientBilling(p) {
  const rows = p.invoices || [];
  return rows.length ? rows.map((i) => `<tr>
                <td>${UI.idLink(i.invoice_no, { href: '#/sales/invoices/' + i.id })}</td>
                <td>${UI.date(i.invoice_date)}</td>
                <td>${DT.moneyStatus(i.status, i)}</td>
                <td class="text-end">${UI.money(i.total_amount)}</td>
                <td class="text-end">${UI.money(i.paid_amount)}</td>
              </tr>`).join('') : clinicEmptyRow(5, 'No invoices linked to this patient yet.');
}

function patientFinanceStats(p) {
  const f = p.financial_summary || {};
  return `
      <div class="col-md-4">${UI.stat('Total billed', UI.money(f.total_billed), 'bi-receipt-cutoff', 'primary', null, f.total_billed)}</div>
      <div class="col-md-4">${UI.stat('Total paid', UI.money(f.total_paid), 'bi-cash-coin', 'success', null, f.total_paid)}</div>
      <div class="col-md-4">${UI.stat('Outstanding', UI.money(f.outstanding), 'bi-wallet2', f.outstanding > 0 ? 'warning' : 'secondary', null, f.outstanding)}</div>`;
}

function patientLedgerRefCell(r) {
  const ref = r.ref || '—';
  const desc = r.description ? `<div class="small text-muted">${UI.esc(r.description)}</div>` : '';
  const id = Number(r.entity_id || 0);
  if (r.entity === 'invoice' && id > 0) {
    return UI.idLink(ref, { href: '#/sales/invoices/' + id }) + desc;
  }
  if (r.entity === 'lab_order' && id > 0) {
    return UI.idLink(ref, { href: '#/laboratory/orders/' + id }) + desc;
  }
  if (r.entity === 'payment' && id > 0) {
    return UI.idLink(ref, { href: '#/accounting/payments/' + id }) + desc;
  }
  return `<strong>${UI.esc(ref)}</strong>${desc}`;
}

function patientLedgerTable(p, from = '', to = '') {
  const all = p.ledger || [];
  const filtered = UI.filterPatientLedgerByRange(all, from, to);
  if (!filtered.length) {
    const msg = all.length && (from || to)
      ? 'No activity in this period.'
      : 'No financial activity recorded for this patient.';
    return clinicEmptyRow(7, msg);
  }
  let running = from ? UI.patientLedgerOpeningBalance(all, from) : 0;
  return filtered.map((r, idx) => {
    const debit = Number(r.charged) || 0;
    const credit = Number(r.paid) || 0;
    running += debit - credit;
    const action = `${patientCanReverseLedgerLine(r)
      ? `<button type="button" class="btn btn-sm btn-outline-danger pt-row-reverse me-1" data-pt-ledger-idx="${idx}" title="${UI.esc(patientLedgerReverseLabel(r))}"><i class="bi bi-arrow-counterclockwise"></i></button>`
      : ''}${ptViewBtn('ledger', idx)}`;
    return `<tr>
      <td>${UI.esc(UI.dateTime(r.at))}</td>
      <td>${UI.esc(r.label || r.type)}${r.status ? ` ${DT.statusBadge(r.status)}` : ''}</td>
      <td>${patientLedgerRefCell(r)}</td>
      <td class="text-end">${debit ? UI.money(debit) : '—'}</td>
      <td class="text-end">${credit ? UI.money(credit) : '—'}</td>
      <td class="text-end fw-semibold">${UI.money(running)}</td>
      <td class="text-end text-nowrap">${action}</td>
    </tr>`;
  }).join('');
}

function patientStmtRangeDates(key) {
  const d = new Date();
  const y = d.getFullYear();
  const p = (n) => String(n).padStart(2, '0');
  const today = y + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  if (key === 'last') {
    const start = new Date(y, d.getMonth() - 1, 1);
    const end = new Date(y, d.getMonth(), 0);
    return [UI.isoDate(start), UI.isoDate(end)];
  }
  if (key === 'year') return [y + '-01-01', today];
  if (key === 'all') return ['', ''];
  return [y + '-' + p(d.getMonth() + 1) + '-01', today];
}

function patientLedgerToolbar(from, to) {
  return `<div class="d-flex justify-content-between align-items-end mb-3 flex-wrap gap-2 pt-stmt-head">
    <h6 class="mb-0 align-self-center"><i class="bi bi-journal-text me-2"></i>Chronological account statement</h6>
    <div class="d-flex flex-wrap align-items-end gap-2 pt-stmt-filters">
      <div>
        <label class="form-label mb-0 small text-muted" for="ptStmtRange">Quick range</label>
        <select class="form-select form-select-sm lookup-skip" id="ptStmtRange">
          <option value="month" selected>This month</option>
          <option value="last">Last month</option>
          <option value="year">This year</option>
          <option value="all">All time</option>
        </select>
      </div>
      <div>
        <label class="form-label mb-0 small text-muted" for="ptStmtFrom">From</label>
        <input type="date" class="form-control form-control-sm" id="ptStmtFrom" value="${UI.esc(from || '')}">
      </div>
      <div>
        <label class="form-label mb-0 small text-muted" for="ptStmtTo">To</label>
        <input type="date" class="form-control form-control-sm" id="ptStmtTo" value="${UI.esc(to || '')}">
      </div>
      <button type="button" class="btn btn-sm btn-primary" id="ptLedgerApply"><i class="bi bi-funnel me-1"></i>Apply</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" id="ptLedgerReset">Reset</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" id="ptLedgerPrint"><i class="bi bi-printer me-1"></i>Print</button>
    </div>
  </div>`;
}

const PATIENT_PROFILE_TABS = [
  ['ledger', 'Account statement'],
  ['appointments', 'Appointments'],
  ['prescriptions', 'Prescriptions'],
  ['labs', 'Laboratory'],
  ['visits', 'Visits'],
];

function patientTabToolbar(title, icon, printId) {
  return `<div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
    <h6 class="mb-0"><i class="bi ${icon} me-2"></i>${title}</h6>
    <button type="button" class="btn btn-sm btn-outline-secondary" id="${printId}"><i class="bi bi-printer me-1"></i>Print report</button>
  </div>`;
}

function patientTabPanel(tab, p, stmtRange = {}) {
  const stmtFrom = stmtRange.from ?? UI.isoMonthStartLocal();
  const stmtTo = stmtRange.to ?? UI.isoDateLocal();
  if (tab === 'ledger') {
    return `
      ${patientLedgerToolbar(stmtFrom, stmtTo)}
      <div class="table-responsive pt-tab-table-wrap">
        <table class="table table-sm table-hover mb-0 pt-tab-table" id="ptLedgerTable">
          <thead><tr><th>Date / time</th><th>Type</th><th>Reference</th><th class="text-end">Debit</th><th class="text-end">Credit</th><th class="text-end">Balance</th><th class="text-end">Action</th></tr></thead>
          <tbody id="ptLedger">${patientLedgerTable(p, stmtFrom, stmtTo)}</tbody>
        </table>
      </div>`;
  }
  if (tab === 'appointments') {
    return `
      ${patientTabToolbar('Appointments (' + (p.appointments || []).length + ')', 'bi-calendar-check', 'ptApptPrint')}
      <div class="table-responsive pt-tab-table-wrap">
        <table class="table table-sm table-hover mb-0 pt-tab-table">
          <thead><tr><th>No</th><th>Date</th><th>Doctor</th><th>Reason</th><th>Status</th><th class="text-end">View</th></tr></thead>
          <tbody id="ptAppointments">${patientAppointments(p)}</tbody>
        </table>
      </div>`;
  }
  if (tab === 'prescriptions') {
    return `
      ${patientTabToolbar('Prescriptions (' + (p.prescriptions || []).length + ')', 'bi-prescription', 'ptRxPrint')}
      <div class="table-responsive pt-tab-table-wrap">
        <table class="table table-sm table-hover mb-0 pt-tab-table">
          <thead><tr><th>No</th><th>Date</th><th>Doctor</th><th>Items</th><th>Status</th><th class="text-end">View</th></tr></thead>
          <tbody id="ptPrescriptions">${patientPrescriptions(p)}</tbody>
        </table>
      </div>`;
  }
  if (tab === 'labs') {
    return `
      ${patientTabToolbar('Laboratory (' + (p.lab_orders || []).length + ')', 'bi-thermometer', 'ptLabPrint')}
      <div class="table-responsive pt-tab-table-wrap">
        <table class="table table-sm table-hover mb-0 pt-tab-table">
          <thead><tr><th>Order</th><th>Date</th><th>Tests</th><th>Total</th><th>Status</th><th class="text-end">View</th></tr></thead>
          <tbody id="ptLabs">${patientLabsRich(p)}</tbody>
        </table>
      </div>`;
  }
  return `
    ${patientTabToolbar('Visits (' + (p.visits || []).length + ')', 'bi-heart-pulse', 'ptVisitPrint')}
    <div class="table-responsive pt-tab-table-wrap">
      <table class="table table-sm table-hover mb-0 pt-tab-table">
        <thead><tr><th>Visit No</th><th>Date</th><th>Doctor</th><th>Diagnosis</th><th>Status</th><th class="text-end">View</th></tr></thead>
        <tbody id="ptVisits">${patientVisits(p)}</tbody>
      </table>
    </div>`;
}

function patientLabsRich(p) {
  const labOrders = p.lab_orders || [];
  return labOrders.length ? labOrders.map((o) => `<tr>
                <td>${UI.idLink(o.order_no, { href: '#/laboratory/orders/' + o.id })}</td>
                <td>${UI.date(o.order_date)}</td>
                <td>${UI.esc(o.test_count || 0)}</td>
                <td class="text-end">${UI.money(o.total_amount)}</td>
                <td>${DT.statusBadge(o.status)}</td>
                <td class="text-end">${ptViewBtn('lab', o.id)}</td>
              </tr>`).join('') : clinicEmptyRow(6, 'No lab orders yet.');
}

function patientTabCount(tab, p) {
  if (tab === 'appointments') return (p.appointments || []).length;
  if (tab === 'prescriptions') return (p.prescriptions || []).length;
  if (tab === 'labs') return (p.lab_orders || []).length;
  if (tab === 'visits') return (p.visits || []).length;
  return (p.ledger || []).length;
}

function openPatientInvoicesModal(p) {
  const rows = p.invoices || [];
  const body = rows.length
    ? `<div class="table-responsive"><table class="table table-sm table-hover mb-0">
        <thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th class="text-end">Total</th><th class="text-end">Paid</th></tr></thead>
        <tbody>${patientBilling(p)}</tbody></table></div>`
    : '<p class="text-muted mb-0">No invoices linked to this patient yet. POS or pharmacy sales will appear here when the patient is linked to a customer account.</p>';
  const footer = rows.length
    ? '<button type="button" class="btn btn-outline-secondary" id="ptInvPrint"><i class="bi bi-printer me-1"></i>Print clinic invoice report</button><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>'
    : undefined;
  UI.viewModal('Invoice history — ' + (p.full_name || ''), body, { size: 'modal-lg', footer });
  document.getElementById('ptInvPrint')?.addEventListener('click', () => {
    const f = p.financial_summary || {};
    UI.printPatientClinicTable(p, {
      docTitle: 'CLINIC INVOICE REPORT',
      docSubtitle: 'Pharmacy & clinic billing',
      sectionTitle: 'Invoice history',
      kpis: [
        { label: 'Total billed', value: UI.money(f.total_billed) },
        { label: 'Total paid', value: UI.money(f.total_paid) },
        { label: 'Outstanding', value: UI.money(f.outstanding) },
      ],
      columns: [
        { key: 'invoice', title: 'Invoice' },
        { key: 'date', title: 'Date' },
        { key: 'status', title: 'Status' },
        { key: 'total', title: 'Total', align: 'right' },
        { key: 'paid', title: 'Paid', align: 'right' },
      ],
      rows: rows.map((i) => ({
        invoice: i.invoice_no || '',
        date: UI.date(i.invoice_date),
        status: i.status || '',
        total: UI.money(i.total_amount),
        paid: UI.money(i.paid_amount),
      })),
      emptyMsg: 'No invoices for this patient.',
    });
  });
}

/** block name → renderer. `patientPaint` looks the container up by convention. */
const PATIENT_RENDERERS = {
  head: patientHead,
  stats: patientStats,
  profile: patientProfileCard,
  allergies: patientAllergies,
  history: patientHistory,
  visits: patientVisits,
  appointments: patientAppointments,
  prescriptions: patientPrescriptions,
  labs: patientLabs,
  billing: patientBilling,
};

/** Repaint one block (`ptVisits`, `ptLabs`, …). Returns false when it is gone. */
function patientPaint(block, p) {
  const id = 'pt' + block.charAt(0).toUpperCase() + block.slice(1);
  const el = document.getElementById(id);
  if (!el || !PATIENT_RENDERERS[block]) return false;
  el.innerHTML = PATIENT_RENDERERS[block](p);
  return true;
}

/** Repaint several blocks at once and report how many were still mounted. */
function patientPaintAll(blocks, p) {
  return blocks.reduce((n, block) => n + (patientPaint(block, p) ? 1 : 0), 0);
}

Pages.patientView = async function (id) {
  let p;
  try {
    p = (await AppAPI.get('/patients/' + id)).data;
  } catch (err) {
    UI.error(err);
    return;
  }

  document.getElementById('page').innerHTML = `
    <div id="ptHead">
      ${patientHead(p)}
      <div class="text-muted small mb-2"><span id="ptLive"></span></div>
    </div>
    <div class="row g-3 mb-3" id="ptStats">${patientStats(p)}</div>
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card-soft p-4 mb-3" id="ptProfile">${patientProfileCard(p)}
        </div>

        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-exclamation-triangle me-2"></i>Allergies</h6>
            ${ERP.can('patients.update') ? '<button class="btn btn-sm btn-outline-primary" id="addAllergy">Add</button>' : ''}
          </div>
          <div id="ptAllergies">${patientAllergies(p)}</div>
        </div>

        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-clipboard-pulse me-2"></i>Medical history</h6>
            ${ERP.can('patients.update') ? '<button class="btn btn-sm btn-outline-primary" id="addHistory">Add</button>' : ''}
          </div>
          <div id="ptHistory">${patientHistory(p)}</div>
        </div>
      </div>

      <div class="col-lg-8">
        <div class="row g-2 mb-3" id="ptFinance">${patientFinanceStats(p)}</div>
        <div id="ptTabBar">${clinicTabs(PATIENT_PROFILE_TABS.map((t) => [t[0], t[1] + ' (' + patientTabCount(t[0], p) + ')']), 'ledger', 'ptab-')}</div>
        <div class="card-soft p-4 mt-2" id="ptTabPanel">${patientTabPanel('ledger', p, { from: UI.isoMonthStartLocal(), to: UI.isoDateLocal() })}</div>
      </div>
    </div>`;

  /** Buttons live inside the (re-paintable) head, so binding must be repeatable. */
  const latest = {
    data: p,
    stmtFrom: UI.isoMonthStartLocal(),
    stmtTo: UI.isoDateLocal(),
  };
  let activePatientTab = 'ledger';
  let inflight = false;
  let queued = null;

  function bindPatientTabs() {
    document.querySelectorAll('#ptTabBar .nav-link').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const key = (a.getAttribute('href') || '').replace(/^ptab-/, '');
        if (!key) return;
        activePatientTab = key;
        document.querySelectorAll('#ptTabBar .nav-link').forEach((l) => l.classList.toggle('active', l === a));
        const panel = document.getElementById('ptTabPanel');
        if (panel) panel.innerHTML = patientTabPanel(activePatientTab, latest.data, { from: latest.stmtFrom, to: latest.stmtTo });
        bindPatientTabActions();
      });
    });
  }

  function readPatientStmtRange() {
    const fromEl = document.getElementById('ptStmtFrom');
    const toEl = document.getElementById('ptStmtTo');
    if (fromEl) latest.stmtFrom = fromEl.value || latest.stmtFrom;
    if (toEl) latest.stmtTo = toEl.value || latest.stmtTo;
  }

  function patientStmtCtx() {
    return {
      from: latest.stmtFrom,
      to: latest.stmtTo,
      reload: () => refresh(['ledger', 'head']),
    };
  }

  function wirePatientLedgerRows(root) {
    if (!root) return;
    const filtered = UI.filterPatientLedgerByRange(latest.data.ledger || [], latest.stmtFrom, latest.stmtTo);
    root.querySelectorAll('.pt-row-view').forEach((btn) => {
      btn.onclick = () => openPatientTabDetail(btn.dataset.ptKind, btn.dataset.ptId, latest.data, patientStmtCtx());
    });
    root.querySelectorAll('.pt-row-reverse').forEach((btn) => {
      btn.onclick = () => {
        const row = filtered[Number(btn.dataset.ptLedgerIdx)];
        if (row) patientReverseLedgerLine(row, patientStmtCtx());
      };
    });
  }

  function bindPatientTabActions() {
    wirePatientLedgerRows(document.getElementById('ptLedger'));
    const applyPatientStmtFilter = () => {
      readPatientStmtRange();
      const el = document.getElementById('ptLedger');
      if (el) {
        el.innerHTML = patientLedgerTable(latest.data, latest.stmtFrom, latest.stmtTo);
        wirePatientLedgerRows(el);
      }
    };
    document.getElementById('ptStmtRange')?.addEventListener('change', (ev) => {
      const [f, t] = patientStmtRangeDates(ev.target.value || 'month');
      const fromEl = document.getElementById('ptStmtFrom');
      const toEl = document.getElementById('ptStmtTo');
      if (fromEl) fromEl.value = f;
      if (toEl) toEl.value = t;
      applyPatientStmtFilter();
    });
    document.getElementById('ptLedgerApply')?.addEventListener('click', applyPatientStmtFilter);
    document.getElementById('ptLedgerReset')?.addEventListener('click', () => {
      const range = document.getElementById('ptStmtRange');
      if (range) range.value = 'month';
      const [f, t] = patientStmtRangeDates('month');
      const fromEl = document.getElementById('ptStmtFrom');
      const toEl = document.getElementById('ptStmtTo');
      if (fromEl) fromEl.value = f;
      if (toEl) toEl.value = t;
      applyPatientStmtFilter();
    });
    document.getElementById('ptLedgerPrint')?.addEventListener('click', async () => {
      readPatientStmtRange();
      await UI.printPatientClinicLedger(latest.data, { from: latest.stmtFrom, to: latest.stmtTo });
    });
    document.getElementById('ptApptPrint')?.addEventListener('click', () => {
      const p = latest.data;
      UI.printPatientClinicTable(p, {
        docTitle: 'APPOINTMENTS REPORT',
        docSubtitle: 'Scheduled clinic visits',
        sectionTitle: 'Appointments',
        columns: [
          { key: 'no', title: 'No' },
          { key: 'date', title: 'Date' },
          { key: 'doctor', title: 'Doctor' },
          { key: 'reason', title: 'Reason' },
          { key: 'status', title: 'Status' },
        ],
        rows: (p.appointments || []).map((a) => ({
          no: a.appointment_no || '',
          date: UI.date(a.appointment_date),
          doctor: a.doctor_name || '—',
          reason: a.reason || '—',
          status: a.status || '',
        })),
        emptyMsg: 'No appointments for this patient.',
      });
    });
    document.getElementById('ptRxPrint')?.addEventListener('click', () => {
      const p = latest.data;
      UI.printPatientClinicTable(p, {
        docTitle: 'PRESCRIPTIONS REPORT',
        docSubtitle: 'Medication orders',
        sectionTitle: 'Prescriptions',
        columns: [
          { key: 'no', title: 'No' },
          { key: 'date', title: 'Date' },
          { key: 'doctor', title: 'Doctor' },
          { key: 'items', title: 'Items', align: 'right' },
          { key: 'status', title: 'Status' },
        ],
        rows: (p.prescriptions || []).map((r) => ({
          no: r.prescription_no || '',
          date: UI.date(r.prescription_date),
          doctor: r.doctor_name || '—',
          items: String(r.item_count || 0),
          status: r.status || '',
        })),
        emptyMsg: 'No prescriptions for this patient.',
      });
    });
    document.getElementById('ptLabPrint')?.addEventListener('click', () => {
      const p = latest.data;
      UI.printPatientClinicTable(p, {
        docTitle: 'LABORATORY REPORT',
        docSubtitle: 'Lab orders & charges',
        sectionTitle: 'Laboratory orders',
        columns: [
          { key: 'order', title: 'Order' },
          { key: 'date', title: 'Date' },
          { key: 'tests', title: 'Tests', align: 'right' },
          { key: 'total', title: 'Total', align: 'right' },
          { key: 'status', title: 'Status' },
        ],
        rows: (p.lab_orders || []).map((o) => ({
          order: o.order_no || '',
          date: UI.date(o.order_date),
          tests: String(o.test_count || 0),
          total: UI.money(o.total_amount),
          status: o.status || '',
        })),
        emptyMsg: 'No lab orders for this patient.',
      });
    });
    document.getElementById('ptVisitPrint')?.addEventListener('click', () => {
      const p = latest.data;
      UI.printPatientClinicTable(p, {
        docTitle: 'VISITS REPORT',
        docSubtitle: 'Consultation history',
        sectionTitle: 'Clinical visits',
        columns: [
          { key: 'no', title: 'Visit no' },
          { key: 'date', title: 'Date' },
          { key: 'doctor', title: 'Doctor' },
          { key: 'diagnosis', title: 'Diagnosis' },
          { key: 'status', title: 'Status' },
        ],
        rows: (p.visits || []).map((v) => ({
          no: v.visit_no || '',
          date: UI.date(v.visit_date),
          doctor: v.doctor_name || '—',
          diagnosis: v.diagnosis || '—',
          status: v.status || '',
        })),
        emptyMsg: 'No visits for this patient.',
      });
    });
  }

  function bindActions() {
    document.getElementById('pEdit')?.addEventListener('click', async (e) => {
      await UI.withBusy(e.currentTarget, () => clinicPatientForm(latest.data));
    });
    document.getElementById('pConsult')?.addEventListener('click', () => Pages.clinicNewVisit(id, latest.data.full_name));
    document.getElementById('pAppt')?.addEventListener('click', () => Pages.clinicNewAppointment(id, latest.data.full_name));
    document.getElementById('pInvoices')?.addEventListener('click', () => openPatientInvoicesModal(latest.data));
    document.getElementById('pClinicReport')?.addEventListener('click', () => UI.printPatientClinicReport(latest.data));
    document.getElementById('addAllergy')?.addEventListener('click', () => {
      UI.modalForm('Add allergy', `
      <div class="row g-2">
        <div class="col-12"><label class="form-label">Allergen</label><input name="allergen" class="form-control" required></div>
        <div class="col-6"><label class="form-label">Severity</label><select name="severity" class="form-select lookup-skip">
          <option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option></select></div>
        <div class="col-12"><label class="form-label">Reaction</label><input name="reaction" class="form-control"></div>
      </div>`, async (d) => {
        await AppAPI.post('/patients/' + id + '/allergies', d);
        UI.toast('Allergy recorded'); ERP.route();
      }, { size: 'modal-md' });
    });
    document.getElementById('addHistory')?.addEventListener('click', () => {
      UI.modalForm('Add medical history', `
      <div class="row g-2">
        <div class="col-12"><label class="form-label">Condition</label><input name="condition_name" class="form-control" required></div>
        <div class="col-6"><label class="form-label">Since</label><input name="since_date" type="date" class="form-control"></div>
        <div class="col-6"><label class="form-label">Status</label><select name="status" class="form-select lookup-skip">
          <option value="active">Active</option><option value="resolved">Resolved</option></select></div>
        <div class="col-12"><label class="form-label">Details</label><textarea name="details" class="form-control" rows="2"></textarea></div>
      </div>`, async (d) => {
        await AppAPI.post('/patients/' + id + '/history', d);
        UI.toast('History recorded'); ERP.route();
      }, { size: 'modal-md' });
    });
  }
  bindActions();
  bindPatientTabs();
  bindPatientTabActions();

  /* ---- live section refresh (see realtime.js) ------------------------- *
   * One subscription, scoped to this patient. A change anywhere else in the
   * hospital is ignored; a change here repaints only the blocks it touches. */
  const headEl = document.getElementById('ptHead');

  const alive = () => !!headEl && document.contains(headEl) && document.getElementById('ptHead') === headEl;

  function stamp() {
    const el = document.getElementById('ptLive');
    if (el) el.textContent = 'Synced ' + new Date().toLocaleTimeString();
  }

  function paint(blocks) {
    patientPaintAll(blocks, latest.data);
    const fin = document.getElementById('ptFinance');
    if (fin) fin.innerHTML = patientFinanceStats(latest.data);
    const bar = document.getElementById('ptTabBar');
    if (bar) {
      bar.innerHTML = clinicTabs(
        PATIENT_PROFILE_TABS.map((t) => [t[0], t[1] + ' (' + patientTabCount(t[0], latest.data) + ')']),
        activePatientTab,
        'ptab-'
      );
      bindPatientTabs();
    }
    const panel = document.getElementById('ptTabPanel');
    if (panel) panel.innerHTML = patientTabPanel(activePatientTab, latest.data, { from: latest.stmtFrom, to: latest.stmtTo });
    bindPatientTabActions();
    if (blocks.indexOf('head') >= 0) bindActions();
    stamp();
  }

  async function refresh(blocks) {
    if (!alive()) return;
    const wanted = blocks.indexOf('all') >= 0 ? Object.keys(PATIENT_RENDERERS) : blocks;
    if (inflight) {
      // Coalesce a burst into one follow-up fetch instead of one request per event.
      queued = Array.from(new Set((queued || []).concat(wanted)));
      return;
    }
    inflight = true;
    try {
      const res = await AppAPI.get('/patients/' + id);
      if (!alive()) return;                     // navigated away while in flight
      latest.data = res.data || latest.data;
      paint(wanted);
    } catch (err) {
      console.warn('[patient] live refresh failed', err);
    } finally {
      inflight = false;
      const next = queued;
      queued = null;
      if (next && next.length) refresh(next);
    }
  }

  Pages.live({ events: ['*'], scope: { patient_id: id } }, (events, meta) => {
    if (!alive()) return;
    if (!events || meta.gap) {
      refresh(['all']);                        // too far behind: repaint everything
      return;
    }
    const blocks = new Set();
    events.forEach((evt) => (PATIENT_SECTION_MAP[evt.family] || ['all']).forEach((b) => blocks.add(b)));
    refresh(blocks.has('all') ? ['all'] : Array.from(blocks));
    const me = ERP.session?.user?.id;
    if (events.some((evt) => evt.user_id && String(evt.user_id) !== String(me))) {
      UI.toast('This patient record was just updated');
    }
  });
};

function clinicPatientSelectLabel(r) {
  const id = r.id != null ? String(r.id) : '';
  const name = String(r.full_name || r.name || '').trim();
  const phone = String(r.phone || '').trim();
  if (id && name && phone) return `${id} — ${name} (${phone})`;
  if (id && name) return `${id} — ${name}`;
  return name || (id ? '#' + id : '—');
}

function clinicDoctorSelectLabel(d) {
  const id = d.id != null ? String(d.id) : '';
  const name = String(d.full_name || d.name || '').trim();
  const spec = String(d.specialization || d.department_name || '').trim();
  if (id && name && spec) return `${id} — ${name} (${spec})`;
  if (id && name) return `${id} — ${name}`;
  return name || (id ? '#' + id : '—');
}

function clinicInitAppointmentSelects(el, doctors, prefillPatientId, prefillPatientName) {
  const patientSel = el.querySelector('#apptPatient');
  const doctorSel = el.querySelector('#apptDoctor');
  const wireQuickAdd = (btn, sel) => {
    if (!btn || btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.jQuery) {
        try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
      }
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = btn.dataset.lookup || UI.lookupKey(sel);
      if (!key || !UI.lookups[key]) {
        UI.toast('Cannot add this record here', 'error');
        return;
      }
      UI.quickAdd(key, sel);
    });
  };
  if (patientSel && !patientSel.dataset.apptS2) {
    patientSel.dataset.apptS2 = '1';
    if (prefillPatientId) {
      const text = prefillPatientName
        ? clinicPatientSelectLabel({ id: prefillPatientId, full_name: prefillPatientName })
        : ('#' + prefillPatientId);
      patientSel.appendChild(new Option(text, String(prefillPatientId), true, true));
      if (prefillPatientName) patientSel.disabled = true;
    } else {
      UI.initSelect2Ajax(patientSel, {
        path: '/patients',
        queryKey: 'search',
        extra: { per_page: 200, status: 'active' },
        minLength: 0,
        parent: el,
        placeholder: 'Select patient — list loads from database…',
        map: (r) => ({
          id: r.id,
          text: clinicPatientSelectLabel(r),
          row: r,
        }),
        sub: (item) => [item.row?.mrn && 'MRN ' + item.row.mrn, item.row?.phone].filter(Boolean).join(' · '),
        selection: (item) => item.text || clinicPatientSelectLabel(item.row || {}),
      });
      wireQuickAdd(el.querySelector('#apptPatAdd'), patientSel);
    }
  }
  if (doctorSel && !doctorSel.dataset.apptS2) {
    doctorSel.dataset.apptS2 = '1';
    const rows = doctors.data?.rows || doctors.rows || [];
    doctorSel.innerHTML = '<option value=""></option>' + rows.map((d) => {
      const sub = [d.specialization, d.department_name].filter(Boolean).join(' · ');
      return `<option value="${UI.esc(d.id)}" data-sub="${UI.esc(sub)}">${UI.esc(clinicDoctorSelectLabel(d))}</option>`;
    }).join('');
    UI.initSelect2(doctorSel);
    doctorSel.setAttribute('placeholder', 'Select doctor…');
  }
}

Pages.clinicNewAppointment = async function (patientId, patientName) {
  let doctors = { data: { rows: [] } };
  let booking = { consultation_fee: 0, booking_advance: false };
  let wallets = [];
  try {
    doctors = await AppAPI.get('/doctors?status=active&per_page=500');
    // The clinic decides the general fee and whether it is paid at booking.
    booking = (await AppAPI.get('/clinic/booking-settings').catch(() => ({ data: {} })))?.data || {};
    if (booking.booking_advance) {
      const res = await AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } }));
      wallets = res?.data?.rows || res?.data || [];
    }
  } catch (err) { UI.error(err); return; }
  const clinicFee = Math.max(0, Number(booking.consultation_fee || 0));
  const advance = !!booking.booking_advance;
  const locked = patientId && patientName;
  const patientBlock = locked
    ? `<div class="row g-2 mb-1">
        <div class="col-12">
          <label class="form-label" for="apptPatient">Patient</label>
          <input type="hidden" name="patient_id" value="${UI.esc(patientId)}">
          <select id="apptPatient" class="form-select lookup-skip" disabled aria-readonly="true"></select>
        </div>
      </div>`
    : `<div class="row g-2 mb-1">
        <div class="col-12">
          <label class="form-label" for="apptPatient">Patient</label>
          <div class="lookup-row">
            <select id="apptPatient" name="patient_id" class="form-select lookup-skip" data-selection-sub="1" required placeholder="Select patient — scroll or type to filter…"><option value=""></option></select>
            ${ERP.can('patients.create') ? `<button type="button" class="btn btn-outline-primary lookup-add" id="apptPatAdd" data-lookup="patient" title="Add patient"><i class="bi bi-plus-lg"></i></button>` : ''}
          </div>
        </div>
      </div>`;
  const el = await UI.modalForm('New appointment', `
    ${patientBlock}
    <div class="row g-2 mt-2 pt-2 border-top">
      <div class="col-md-6">
        <label class="form-label" for="apptDoctor">Doctor</label>
        <div class="lookup-row">
          <select id="apptDoctor" name="doctor_id" class="form-select lookup-skip" data-selection-sub="1" required placeholder="Select doctor — all active doctors listed…">
            <option value=""></option>
          </select>
          ${ERP.can('doctors.manage') ? `<button type="button" class="btn btn-outline-primary lookup-add" id="apptDocAdd" data-own-handler="1" title="New doctor"><i class="bi bi-plus-lg"></i> New</button>` : ''}
        </div>
      </div>
      <div class="col-md-6">
        <label class="form-label" for="apptDate">Date</label>
        <input id="apptDate" name="appointment_date" type="date" class="form-control" required value="${UI.isoDate()}" placeholder="Appointment date">
      </div>
    </div>
    <div class="row g-2 mt-2 pt-2 border-top">
      <div class="col-12">${clinicConsultFeeStrip({
    consultation_fee: clinicFee,
    charge_consultation: 1,
    consultation_discount: 0,
  }, { canEdit: true, autoCharge: true, alwaysCharge: true })}</div>
    </div>
    ${advance ? `<div class="row g-2 mt-2 pt-2 border-top" id="apptPayNowBlock">
      <div class="col-md-7">
        <label class="form-label" for="apptMoneyAccount">Received in <span class="req-star">*</span></label>
        <select id="apptMoneyAccount" name="money_account_id" class="form-select lookup-skip" required>
          ${wallets.length
    ? wallets.map((w) => `<option value="${UI.esc(w.id)}">${UI.esc(w.name)}${w.balance != null ? ' — ' + UI.money(w.balance) : ''}</option>`).join('')
    : '<option value="">No cash / wallet account — add one under Accounting → Cash &amp; bank</option>'}
        </select>
        <div class="form-text">Advance payment: this fee is collected now and posted with the appointment.</div>
      </div>
      <div class="col-md-5">
        <label class="form-label" for="apptPaidNow">Paid now</label>
        <input id="apptPaidNow" name="pay_now_amount" type="number" step="0.01" min="0" class="form-control" value="${UI.moneyInput(clinicFee)}">
      </div>
    </div>` : ''}`, async (d, form) => {
    if (!d.patient_id) throw new Error('Select a patient.');
    if (!d.doctor_id) throw new Error('Select a doctor.');
    Object.assign(d, clinicConsultFeePayload(form));
    d.branch_id = ERP.session?.context?.branch_id;
    if (advance) {
      const net = Math.max(0, Number(d.consultation_fee || 0) - Number(d.consultation_discount || 0));
      const paid = Number(String(d.pay_now_amount || '').replace(/,/g, ''));
      if (!d.money_account_id) throw new Error('Choose where the consultation fee is received.');
      if (!(paid > 0)) throw new Error('Enter the consultation fee received at booking.');
      if (paid + 0.0001 < net) throw new Error('The consultation fee of ' + UI.money(net) + ' must be paid in full at booking.');
      d.pay_now = 1;
      d.pay_now_amount = paid;
    }
    const saved = (await AppAPI.post('/appointments', d))?.data || {};
    UI.toast(advance && Number(saved.paid_amount) > 0
      ? `Appointment booked — ${UI.money(saved.paid_amount)} collected`
      : 'Appointment booked');
    ERP.route();
  }, { size: 'modal-lg', submitText: 'Save' });
  // Shortcut: a doctor is a member of staff with a clinical profile, so this
  // opens the one staff form instead of a second, separate doctor dialog.
  el.querySelector('#apptDocAdd')?.addEventListener('click', () => {
    window.bootstrap?.Modal.getInstance(el)?.hide();
    location.hash = '#/doctors/new';
  });
  const boot = () => {
    clinicInitAppointmentSelects(el, doctors, patientId, patientName);
    const rows = doctors.data?.rows || [];
    clinicBindConsultFeeStrip(el, rows, '#apptDoctor', clinicFee);
    const feeEl = el.querySelector('#visitConsultFee');
    const discEl = el.querySelector('#visitConsultDisc');
    const paidEl = el.querySelector('#apptPaidNow');
    const syncPaid = () => {
      if (!paidEl || paidEl.dataset.userEdited) return;
      const net = Math.max(0, Number(feeEl?.value || 0) - Number(discEl?.value || 0));
      paidEl.value = UI.moneyInput(net);
    };
    if (feeEl && !el.querySelector('#apptDoctor')?.value) feeEl.value = UI.moneyInput(clinicFee);
    feeEl?.addEventListener('input', syncPaid);
    discEl?.addEventListener('input', syncPaid);
    el.querySelector('#apptDoctor')?.addEventListener('change', () => setTimeout(syncPaid, 0));
    paidEl?.addEventListener('input', () => { paidEl.dataset.userEdited = '1'; });
    syncPaid();
  };
  if (el.classList.contains('show')) boot();
  else el.addEventListener('shown.bs.modal', boot, { once: true });
};

function doctorInitials(name) {
  return UI.initials(String(name || 'Dr').replace(/^dr\.?\s*/i, ''));
}

function doctorListNameCell(v, r) {
  const name = v || '—';
  return `<div class="doctor-list-cell">
    <span class="user-avatar user-avatar-fallback doctor-list-avatar" aria-hidden="true">${UI.esc(doctorInitials(name))}</span>
    <div class="doctor-list-text">${UI.nameLink('#/doctors/' + r.id, name, 'bi-clipboard-pulse')}</div>
  </div>`;
}

function doctorDashboardStats(d) {
  return UI.summaryCards([
    { label: "Today's appointments", value: String(d.today_count || 0), icon: 'bi-calendar-check', tone: 'primary' },
    { label: 'Waiting', value: String(d.waiting || 0), icon: 'bi-hourglass-split', tone: 'warning' },
    { label: 'In consultation', value: String(d.in_consultation || 0), icon: 'bi-heart-pulse', tone: 'info' },
    { label: 'Completed today', value: String(d.completed_visits || 0), icon: 'bi-check2-circle', tone: 'success' },
    { label: 'Pending Rx', value: String(d.pending_prescriptions || 0), icon: 'bi-prescription', tone: 'warning' },
    { label: 'Pending lab', value: String(d.pending_lab_orders || 0), icon: 'bi-thermometer', tone: 'danger' },
  ]);
}

function doctorProfileBanner(doc) {
  const spec = doc.specialization || 'General practice';
  const dept = doc.department_name || '—';
  const status = doc.status || 'active';
  const chips = [
    doc.doctor_no ? `<span class="doctor-chip"><i class="bi bi-hash"></i>${UI.esc(doc.doctor_no)}</span>` : '',
    doc.phone ? `<span class="doctor-chip"><i class="bi bi-telephone"></i>${UI.esc(doc.phone)}</span>` : '',
    doc.email ? `<span class="doctor-chip"><i class="bi bi-envelope"></i>${UI.esc(doc.email)}</span>` : '',
    `<span class="doctor-chip doctor-chip-fee"><i class="bi bi-cash"></i>${UI.money(doc.consultation_fee)} / visit</span>`,
  ].filter(Boolean).join('');
  return `<div class="card-soft doctor-profile-banner p-4 mb-3">
    <div class="profile-hero doctor-profile-hero mb-0">
      <span class="user-avatar user-avatar-fallback doctor-profile-avatar">${UI.esc(doctorInitials(doc.full_name))}</span>
      <div class="doctor-profile-head-main">
        <h2 class="h4 mb-1">${UI.esc(doc.full_name || 'Doctor')}</h2>
        <div class="doctor-profile-sub">${UI.esc(spec)} · ${UI.esc(dept)}</div>
        <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
          ${UI.badge(status)}
          ${doc.license_no ? `<span class="badge text-bg-light border"><i class="bi bi-patch-check me-1"></i>${UI.esc(doc.license_no)}</span>` : ''}
          ${Number(doc.consultation_fee || 0) > 0 ? '<span class="badge text-bg-light border">Fee charged per visit</span>' : ''}
        </div>
        <div class="doctor-profile-chips mt-3">${chips}</div>
      </div>
    </div>
  </div>`;
}

function doctorProfileFacts(doc) {
  const kv = (label, value, icon) => `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
  const empLink = doc.employee_id && doc.employee_no
    ? UI.idLink(doc.employee_no, { href: '#/employees' })
    : '<span class="text-muted">Not linked to staff</span>';
  return `<div class="profile-grid doctor-fact-grid">
    ${kv('Doctor no', UI.esc(doc.doctor_no), 'bi-hash')}
    ${kv('Employee', empLink, 'bi-person-badge')}
    ${kv('Specialization', UI.esc(doc.specialization), 'bi-award')}
    ${kv('Department', UI.esc(doc.department_name), 'bi-diagram-3')}
    ${kv('License', UI.esc(doc.license_no), 'bi-patch-check')}
    ${kv('Phone', UI.esc(doc.phone), 'bi-telephone')}
    ${kv('Email', UI.esc(doc.email), 'bi-envelope')}
    ${kv('Consultation fee', UI.money(doc.consultation_fee), 'bi-cash')}
    ${kv('Status', UI.esc(doc.status), 'bi-circle')}
  </div>`;
}

Pages.doctors = async function (parts) {
  // "#/doctors/new" is the shortcut used by the appointment form: render the
  // directory, then open the same staff form the New doctor button opens.
  const wantNew = parts[0] === 'new';
  if (parts[0] && !wantNew) return Pages.doctorView(parts[0]);
  const canManage = ERP.can('doctors.manage');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Doctors',
      subtitle: 'Clinical staff, consultation fees and today\'s workload',
      actions: canManage ? '<button class="btn btn-primary btn-sm" id="newDoctor"><i class="bi bi-plus-lg"></i> New doctor</button>' : '',
    })}
    <div class="table-shell doctors-table-shell"><table id="doctorsTable" class="table table-hover w-100"></table></div>`;
  const fields = async () => {
    let depts = { data: { rows: [] } };
    try { depts = await AppAPI.get('/departments?lookup=1'); } catch { /* ignore */ }
    return [
      { name: 'full_name', label: 'Full name', required: true },
      { name: 'license_no', label: 'License no' },
      { name: 'department_id', label: 'Department', type: 'select', options: (depts.data.rows || []).map((d) => [d.id, d.name]) },
      { name: 'phone', label: 'Phone' },
      { name: 'email', label: 'Email', input: 'email' },
      { name: 'consultation_fee', label: 'Consultation fee', input: 'number' },
      { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive']] },
    ];
  };
  // One staff form for both sides: a clinical profile is part of the person's
  // record, so it is added and edited under Employees, never entered twice.
  const openStaff = (row) => Pages.employeeForm(row.employee_id
    ? { id: row.employee_id, _doctorFlow: 1 }
    : { is_clinician: 1, _doctorFlow: 1 });
  document.getElementById('newDoctor')?.addEventListener('click', async (e) => {
    if (ERP.can('employees.create')) { openStaff({}); return; }
    // Only the clinical privilege: fall back to the clinical profile alone.
    await UI.withBusy(e.currentTarget, async () => crudForm('Doctor', '/doctors', await fields()));
  });
  DT.server('#doctorsTable', {
    url: '/doctors',
    buttons: true,
    columns: [
      { title: 'No', data: 'doctor_no', render: (v, _, r) => UI.idLink(v, { href: '#/doctors/' + r.id }) },
      { title: 'Name', data: 'full_name', render: (v, _, r) => doctorListNameCell(v, r) },
      { title: 'Specialization', data: 'specialization', render: (v) => UI.esc(v || '—') },
      { title: 'Department', data: 'department_name', render: (v) => UI.esc(v || '—') },
      { title: 'Phone', data: 'phone', render: (v) => UI.esc(v || '—') },
      { title: 'Fee', data: 'consultation_fee', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
    ],
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open', href: '#/doctors/' + r.id },
      canManage ? { act: 'edit', title: 'Edit' } : null,
    ].filter(Boolean)),
  });
  setTimeout(() => {
    DT.on('#doctorsTable', {
      async edit(row) {
        // The clinical profile is edited on the staff record it belongs to;
        // legacy profiles that predate the staff link keep their own form.
        if (row.employee_id) { await Pages.employeeForm({ id: row.employee_id, _doctorFlow: 1 }); return; }
        await crudForm('Doctor', '/doctors', await fields(), row);
      },
    });
    if (wantNew) document.getElementById('newDoctor')?.click();
  }, 60);
};

Pages.doctorView = async function (id) {
  let d;
  try {
    d = (await AppAPI.get('/doctors/' + id + '/dashboard')).data;
  } catch (err) {
    UI.error(err);
    return;
  }
  const doc = d.doctor || {};
  const appts = d.today_appointments || [];
  const todayLabel = UI.date(UI.isoDateLocal());
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Doctor profile',
      subtitle: 'Dr. ' + (doc.full_name || ''),
      back: '#/doctors',
      actions: [
        ERP.can('visits.consult') && appts.some((a) => ['scheduled', 'confirmed', 'waiting', 'in_consultation'].includes(String(a.status)))
          ? '<button class="btn btn-sm btn-primary" id="docFirstConsult"><i class="bi bi-heart-pulse"></i> Start consult</button>' : '',
        ERP.can('doctors.manage') ? '<button class="btn btn-sm btn-outline-secondary" id="editDoc"><i class="bi bi-pencil"></i> Edit profile</button>' : '',
      ].filter(Boolean).join(''),
    })}
    <div class="doctor-profile-view">
      ${doctorProfileBanner(doc)}
      <div class="dash-kpis doctor-dash-kpis mb-3">${doctorDashboardStats(d)}</div>
    <div class="row g-3">
      <div class="col-lg-4">
          <div class="card-soft p-4 h-100">
            <h6 class="mb-3"><i class="bi bi-person-vcard me-2"></i>Profile details</h6>
            ${doctorProfileFacts(doc)}
        </div>
      </div>
      <div class="col-lg-8">
          <div class="card-soft p-4 h-100">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h6 class="mb-0"><i class="bi bi-calendar-check me-2"></i>Today's appointments</h6>
              <span class="badge text-bg-light border">${UI.esc(todayLabel)} · ${appts.length} ${appts.length === 1 ? 'booking' : 'bookings'}</span>
            </div>
            <div class="table-responsive doctor-appt-table">
              <table class="table table-sm table-hover align-middle mb-0">
                <thead><tr><th>Time / date</th><th>Patient</th><th>Reason</th><th>Status</th><th class="text-end">Action</th></tr></thead>
              <tbody>${appts.length ? appts.map((a) => `<tr>
                  <td class="text-nowrap">${a.appointment_date ? UI.date(a.appointment_date) : '—'}${a.appointment_time ? `<div class="small text-muted">${UI.esc(a.appointment_time)}</div>` : ''}</td>
                <td>${UI.nameLink('#/patients/' + a.patient_id, a.patient_name, 'bi-person-vcard')}
                  <div class="small text-muted">${UI.esc(a.mrn || '')}</div></td>
                <td>${UI.esc(a.reason || '—')}</td>
                <td>${DT.statusBadge(a.status)}</td>
                  <td class="text-end">${ERP.can('visits.consult') ? `<button class="btn btn-sm btn-outline-primary docConsult" data-pid="${a.patient_id}" data-aid="${a.id}"><i class="bi bi-heart-pulse me-1"></i>Consult</button>` : ''}</td>
                </tr>`).join('') : `<tr><td colspan="5" class="p-0">${UI.empty('No appointments today', 'Bookings for this doctor will appear here.')}</td></tr>`}</tbody>
            </table>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  document.getElementById('editDoc')?.addEventListener('click', async (e) => {
    // The doctor is the same person as the employee, so their profile — name,
    // specialization, licence, fee, status — is edited where the person lives.
    if (doc.employee_id || ERP.can('employees.update')) {
      await UI.withBusy(e.currentTarget, async () => Pages.employeeForm(doc.employee_id
        ? { id: doc.employee_id, _doctorFlow: 1 }
        : { is_clinician: 1, _doctorFlow: 1 }));
      return;
    }
    await UI.withBusy(e.currentTarget, () => crudForm('Doctor', '/doctors', [
      { name: 'full_name', label: 'Full name', required: true },
      { name: 'license_no', label: 'License no' },
      { name: 'phone', label: 'Phone' },
      { name: 'email', label: 'Email', input: 'email' },
      { name: 'consultation_fee', label: 'Consultation fee', input: 'number' },
      { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive']] },
    ], doc));
  });
  const startConsult = (pid, aid) => Pages.clinicNewVisit(pid, '', aid);
  document.getElementById('docFirstConsult')?.addEventListener('click', () => {
    const row = appts.find((a) => ['scheduled', 'confirmed', 'waiting', 'in_consultation'].includes(String(a.status)));
    if (row) startConsult(row.patient_id, row.id);
  });
  document.querySelectorAll('.docConsult').forEach((b) => {
    b.addEventListener('click', () => startConsult(b.dataset.pid, b.dataset.aid));
  });

  // Live: the day's list, the counters and any appointment booked for this doctor
  // refresh themselves. The scope filter keeps the rest of the hospital out.
  Pages.live({ events: ['*'], scope: { doctor_id: id } }, () => {
    Pages.liveReload(() => Pages.doctorView(id));
  });
};

Pages.clinicNewVisit = async function (patientId, patientName, appointmentId) {
  let doctors = { data: { rows: [] } };
  let appointment = null;
  try {
    if (appointmentId) {
      appointment = (await AppAPI.get('/appointments/' + appointmentId)).data;
      patientId = patientId || appointment?.patient_id;
      patientName = patientName || appointment?.patient_name;
    }
    if (!patientName && patientId) {
      patientName = (await AppAPI.get('/patients/' + patientId)).data?.full_name;
    }
      doctors = await AppAPI.get('/doctors?status=active&per_page=500');
  } catch (err) { UI.error(err); return; }
  const examOptions = await clinicLoadExaminationOptions();

  const lockedDoctor = appointment?.doctor_id ? {
    id: appointment.doctor_id,
    name: appointment.doctor_name || 'Assigned doctor',
  } : null;
  const doctorField = lockedDoctor
    ? `<div class="col-md-6">
        <label class="form-label" for="visitDoctorLocked">Doctor</label>
        <input type="hidden" name="doctor_id" value="${UI.esc(lockedDoctor.id)}">
        <input id="visitDoctorLocked" class="form-control" value="${UI.esc(lockedDoctor.name)}" readonly aria-readonly="true">
      </div>`
    : `<div class="col-md-6">
        <label class="form-label" for="visitDoctorPick">Doctor</label>
        <select id="visitDoctorPick" name="doctor_id" class="form-select lookup-skip" required placeholder="Select doctor…">
          ${UI.selectOptions(doctors.data.rows, 'id', 'full_name', clinicMyDoctorId(doctors.data.rows))}
        </select>
        <div class="form-text">Defaults to you — change if opening on behalf of another doctor.</div>
      </div>`;
  const el = await UI.modalForm('Open consultation', `
    <div class="row g-2">
      <div class="col-12"><label class="form-label">Patient</label>
        <input class="form-control" value="${UI.esc(patientName || '')}" readonly placeholder="Patient name"></div>
      ${doctorField}
      <div class="col-12 consult-form">${clinicVisitFormFields({
        visit_type: 'opd',
        chief_complaint: appointment?.reason || '',
        diagnosis: '',
        treatment_plan: '',
        clinical_notes: appointment?.notes || '',
        follow_up_date: '',
        examination_findings: [],
      }, true, { examinationOptions: examOptions })}</div>
    </div>`, async (d, form) => {
    Object.assign(d, clinicSerializeVisitForm(form));
    d.patient_id = patientId;
    if (appointmentId) d.appointment_id = appointmentId;
    d.branch_id = ERP.session?.context?.branch_id;
    const res = await AppAPI.post('/visits', d);
    UI.toast('Consultation opened');
    const visitId = res.data?.id;
    if (visitId) location.hash = '#/visits/' + visitId;
    else ERP.route();
  }, { size: 'modal-lg' });
  const docPick = el.querySelector('#visitDoctorPick');
  if (docPick) {
    UI.initSelect2(docPick);
    clinicBindDefaultDoctor(docPick, doctors.data?.rows || []);
  }
  clinicSyncPickFields(el);
  return el;
};

Pages.appointments = async function (parts) {
  if (parts[0]) return Pages.appointmentView(parts[0]);
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Appointments',
      subtitle: 'Booking, check-in and the front-desk workflow',
      actions: ERP.can('appointments.manage') ? '<button class="btn btn-primary btn-sm" id="newAppt"><i class="bi bi-plus-lg"></i> New appointment</button>' : '',
    })}
    <div class="table-shell"><table id="appointmentsTable" class="table table-hover w-100"></table></div>`;
  document.getElementById('newAppt')?.addEventListener('click', () => Pages.clinicNewAppointment());
  DT.server('#appointmentsTable', {
    url: '/appointments',
    buttons: true,
    extra: { range: 'upcoming' },
    columns: [
      { title: 'No', data: 'appointment_no', render: (v, _, r) => UI.idLink(v, { href: '#/appointments/' + r.id }) },
      { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
      { title: 'Doctor', data: 'doctor_name', render: (v) => UI.esc(v || '—') },
      { title: 'Date', data: 'appointment_date', render: (v, _, r) => UI.date(v) + (r.appointment_time ? ' ' + UI.esc(String(r.appointment_time).slice(0, 5)) : '') },
      {
        title: 'Fee',
        data: 'consultation_net',
        render: (v, _, r) => {
          if (String(r.payment_state) === 'not_charged' || Number(v || 0) <= 0) {
            return '<span class="text-muted">—</span>';
          }
          if (r.payment_state === 'paid') {
            return `<span class="badge text-bg-success">Paid ${UI.money(r.paid_amount)}</span>`;
          }
          if (r.payment_state === 'partial') {
            return `<span class="badge text-bg-warning">Due ${UI.money(r.balance)}</span>`;
          }
          return `<span class="badge text-bg-light border">Due ${UI.money(r.balance)}</span>`;
        },
      },
      { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    ],
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open', href: '#/appointments/' + r.id },
      ERP.can('appointments.manage') && ['scheduled', 'confirmed'].includes(String(r.status)) ? { act: 'checkin', title: 'Check in', icon: 'bi-box-arrow-in-right' } : null,
      ERP.can('visits.consult') && ['checked_in', 'waiting', 'confirmed', 'scheduled'].includes(String(r.status)) ? { act: 'consult', title: 'Consult', icon: 'bi-heart-pulse' } : null,
    ].filter(Boolean)),
  });
  setTimeout(() => {
    DT.on('#appointmentsTable', {
      async checkin(row) {
        await UI.confirmApi({
          title: 'Check in patient?',
          text: (row.patient_name || 'This patient') + ' is marked as waiting.',
          confirmText: 'Check in',
          request: () => AppAPI.post('/appointments/' + row.id + '/status', { status: 'waiting' }),
          success: 'Patient checked in',
        });
        ERP.route();
      },
      async consult(row) {
        await Pages.clinicNewVisit(row.patient_id, row.patient_name, row.id);
      },
    });
  }, 60);
};

function clinicInitPatientPickSelect(hostEl, selectEl, opts = {}) {
  if (!selectEl || selectEl.dataset.clinicPickS2) return;
  selectEl.dataset.clinicPickS2 = '1';
  const parent = opts.parent || hostEl;
  UI.initSelect2Ajax(selectEl, {
    path: '/patients',
    queryKey: 'search',
    extra: { per_page: 200, status: 'active' },
    minLength: 0,
    parent,
    placeholder: opts.placeholder || 'Search name, MRN or phone…',
    map: (r) => ({
      id: r.id,
      text: clinicPatientSelectLabel(r),
      row: r,
    }),
    sub: (item) => [item.row?.mrn && 'MRN ' + item.row.mrn, item.row?.phone].filter(Boolean).join(' · '),
    selection: (item) => item.text || clinicPatientSelectLabel(item.row || {}),
  });
  const scope = hostEl || parent || document;
  scope.querySelectorAll('[data-lookup="patient"].lookup-add').forEach((addBtn) => {
    if (addBtn.dataset.bound === '1') return;
    addBtn.dataset.bound = '1';
    addBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.jQuery) {
        try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
      }
    });
    addBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      UI.quickAdd('patient', selectEl);
    });
  });
  const autoOpen = opts.autoOpen !== false;
  if (autoOpen) {
    setTimeout(() => {
      if (!window.jQuery || !$.fn.select2) return;
      try { $(selectEl).select2('open'); } catch { selectEl.focus(); }
    }, 120);
  }
}
Pages.clinicInitPatientPickSelect = clinicInitPatientPickSelect;

Pages.clinicPickPatient = async function (onPick) {
  const el = await UI.modalForm('Select patient', `
    <div class="mb-0">
      <label class="form-label" for="clinicPatPick">Patient</label>
      <div class="lookup-row">
        <select id="clinicPatPick" name="patient_id" class="form-select lookup-skip" data-selection-sub="1" required>
          <option value=""></option>
        </select>
        ${ERP.can('patients.create') ? `<button type="button" class="btn btn-outline-primary lookup-add" id="clinicPatAdd" data-lookup="patient" title="Register patient"><i class="bi bi-plus-lg"></i> New</button>` : ''}
      </div>
      <p class="small text-muted mt-2 mb-0">Scroll the list or type to search — same picker as appointments.</p>
    </div>`, async (d) => {
    const pid = d.patient_id;
    if (!pid) throw new Error('Select a patient.');
    const sel = el.querySelector('#clinicPatPick');
    const opt = sel?.selectedOptions?.[0];
    const name = opt ? String(opt.textContent || '').replace(/\s*·.*$/, '').trim() : '';
    onPick(pid, name);
  }, { size: 'modal-md', submitText: 'Continue' });
  const boot = () => clinicInitPatientPickSelect(el, el.querySelector('#clinicPatPick'));
  if (el.classList.contains('show')) boot();
  else el.addEventListener('shown.bs.modal', boot, { once: true });
};

Pages.appointmentView = async function (id) {
  let a;
  try {
    a = (await AppAPI.get('/appointments/' + id)).data;
  } catch (err) { UI.error(err); return; }
  const visits = a.visits || [];
  const openVisit = visits.find((v) => String(v.status) === 'in_consultation') || visits[0];
  const hasOpenConsult = openVisit && String(openVisit.status) === 'in_consultation';
  const kv = (label, value, icon) => `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
  // The booking is the one place the consultation fee is decided, so it is
  // shown here read-only: what the patient pays when the visit completes.
  const feeNet = Math.max(0, Number(a.consultation_fee || 0) - Number(a.consultation_discount || 0));
  // A booking from before the switch existed has no value: it is charged.
  const feeChargeOff = a.charge_consultation != null && Number(a.charge_consultation) === 0;
  // Money side: the fee's invoice, what has been paid and what is still due.
  const invoice = a.invoice || null;
  const paidAmt = Number(a.paid_amount || 0);
  const dueAmt = Number(a.balance || 0);
  const refundDue = Number(a.refund_due || 0);
  const refundedAmt = Number(a.refunded_amount || 0);
  const payBadge = refundedAmt > 0 && refundDue <= 0.0001
    ? `<span class="badge text-bg-secondary">Refunded ${UI.money(refundedAmt)}</span>`
    : (paidAmt > 0 && dueAmt <= 0.0001
      ? '<span class="badge text-bg-success">Paid</span>'
      : (paidAmt > 0 ? '<span class="badge text-bg-warning">Part paid</span>' : '<span class="badge text-bg-light border">Unpaid</span>'));

  const feeLabel = feeNet > 0
    ? UI.money(feeNet) + (feeChargeOff ? ' · not charged' : '')
    : '—';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Appointment ' + UI.esc(a.appointment_no),
      subtitle: [a.patient_name, a.doctor_name].filter(Boolean).join(' · '),
      back: '#/appointments',
      actions: [
        ERP.can('appointments.manage') && ['scheduled', 'confirmed'].includes(String(a.status)) ? '<button class="btn btn-sm btn-success" id="aCheckin"><i class="bi bi-box-arrow-in-right"></i> Check in</button>' : '',
        hasOpenConsult ? `<a class="btn btn-sm btn-primary" href="#/visits/${openVisit.id}"><i class="bi bi-heart-pulse"></i> Open consultation</a>` : '',
        ERP.can('visits.consult') && !['completed', 'cancelled'].includes(String(a.status)) && !hasOpenConsult
          ? '<button class="btn btn-sm btn-primary" id="aConsult"><i class="bi bi-heart-pulse"></i> Start consultation</button>' : '',
        ERP.can('prescriptions.create') && openVisit
          ? `<a class="btn btn-sm btn-outline-primary" href="#/prescriptions/new?patient=${a.patient_id}&visit=${openVisit.id}"><i class="bi bi-prescription"></i> Prescription</a>` : '',
        ERP.can('appointments.manage') && a.can_collect
          ? '<button class="btn btn-sm btn-success" id="aPay"><i class="bi bi-cash-coin"></i> Take payment</button>' : '',
        ERP.can('appointments.manage') && a.can_refund
          ? '<button class="btn btn-sm btn-outline-warning" id="aRefund"><i class="bi bi-arrow-counterclockwise"></i> Refund</button>' : '',
        ERP.can('appointments.manage') ? '<button class="btn btn-sm btn-outline-danger" id="aCancel"><i class="bi bi-x-circle"></i> Cancel</button>' : '',
      ].filter(Boolean).join(''),
    })}
    <div class="row g-3">
      <div class="col-lg-5">
        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0">Details</h6>${DT.statusBadge(a.status)}
          </div>
          <div class="profile-grid">
            ${kv('Patient', UI.nameLink('#/patients/' + a.patient_id, a.patient_name, 'bi-person-vcard'), '')}
            ${kv('MRN', UI.esc(a.mrn), 'bi-hash')}
            ${kv('Phone', UI.esc(a.patient_phone), 'bi-telephone')}
            ${kv('Doctor', UI.esc(a.doctor_name), 'bi-clipboard-pulse')}
            ${kv('Department', UI.esc(a.department_name), 'bi-diagram-3')}
            ${kv('Date', UI.date(a.appointment_date), 'bi-calendar3')}
            ${kv('Time', a.appointment_time ? String(a.appointment_time).slice(0, 5) : '—', 'bi-clock')}
            ${kv('Consultation fee', feeLabel, 'bi-cash-coin')}
            ${kv('Payment', `${payBadge} <span class="ms-1">Paid ${UI.money(paidAmt)} · Due ${UI.money(dueAmt)}</span>`, 'bi-wallet2')}
            ${kv('Invoice', invoice
    ? UI.idLink(invoice.invoice_no, { href: '#/sales/invoices/' + invoice.id }) + ` <span class="small text-muted">${UI.esc(invoice.status)}</span>`
    : (feeChargeOff ? '—' : 'Raised when the fee is collected'), 'bi-receipt')}
            ${kv('Checked in', a.checked_in_at ? UI.dateTime(a.checked_in_at) : '—', 'bi-box-arrow-in-right')}
          </div>
          ${a.reason ? `<div class="mt-3"><span class="text-muted small">Reason</span><div>${UI.esc(a.reason)}</div></div>` : ''}
          ${a.notes ? `<div class="mt-2"><span class="text-muted small">Notes</span><div>${UI.esc(a.notes)}</div></div>` : ''}
        </div>
        ${(a.payments || []).length || refundedAmt > 0 ? `<div class="card-soft p-4 mt-3">
          <h6 class="mb-3"><i class="bi bi-receipt me-2"></i>Money received</h6>
          ${(a.payments || []).map((p) => `<div class="d-flex justify-content-between align-items-center small py-1">
            <span>${UI.esc(p.payment_no)} <span class="text-muted">· ${UI.date(p.payment_date)}</span></span>
            <strong>${UI.money(p.allocated != null ? p.allocated : p.amount)}</strong>
          </div>`).join('')}
          ${refundedAmt > 0 ? `<div class="d-flex justify-content-between align-items-center small py-1 text-danger">
            <span>Refunded to patient</span><strong>− ${UI.money(refundedAmt)}</strong>
          </div>` : ''}
          ${refundDue > 0 ? `<div class="d-flex justify-content-between align-items-center small py-1 fw-semibold">
            <span>Still to refund</span><strong>${UI.money(refundDue)}</strong>
          </div>` : ''}
        </div>` : ''}
      </div>
      <div class="col-lg-7">
        <div class="card-soft p-4">
          <h6 class="mb-3"><i class="bi bi-heart-pulse me-2"></i>Linked visits</h6>
          <div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>Visit No</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>${visits.length ? visits.map((v) => `<tr class="appt-visit-row" style="cursor:pointer" data-href="#/visits/${v.id}">
                <td>${UI.idLink(v.visit_no, { href: '#/visits/' + v.id })}</td>
                <td>${UI.date(v.visit_date)}</td>
                <td>${UI.badge(v.status)}</td>
              </tr>`).join('') : `<tr><td colspan="3" class="text-muted text-center py-4">
                <div class="mb-2">No consultation opened yet.</div>
                ${ERP.can('visits.consult') && !['completed', 'cancelled'].includes(String(a.status))
    ? '<button type="button" class="btn btn-sm btn-primary" id="aConsultInline"><i class="bi bi-heart-pulse"></i> Start consultation</button>' : ''}
              </td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`;
  document.getElementById('aCheckin')?.addEventListener('click', async (e) => {
    await UI.withBusy(e.currentTarget, () => AppAPI.post('/appointments/' + id + '/status', { status: 'waiting' }));
    UI.toast('Patient checked in'); ERP.route();
  });
  const startConsult = () => Pages.clinicNewVisit(a.patient_id, a.patient_name, a.id);
  document.getElementById('aConsult')?.addEventListener('click', startConsult);
  document.getElementById('aConsultInline')?.addEventListener('click', startConsult);
  document.getElementById('aPay')?.addEventListener('click', () => {
    // The receipt names the appointment; its invoice is raised on save, so the
    // money lands on this booking instead of floating as customer credit.
    Pages.recordPayment({
      party_type: 'customer',
      customer_id: a.customer_id,
      customer_name: a.patient_name,
      appointment_id: a.id,
      amount: dueAmt,
      purpose: 'consultation',
      notes: 'Consultation ' + a.appointment_no,
    });
  });
  document.getElementById('aRefund')?.addEventListener('click', async () => {
    const res = await UI.confirmApi({
      title: 'Refund the consultation fee?',
      text: `${UI.money(refundDue)} goes back to ${a.patient_name} from the account it was received in.`,
      confirmText: 'Refund',
      danger: true,
      request: () => AppAPI.post('/appointments/' + id + '/refund'),
      success: 'Refund recorded',
    });
    const release = res?.data?.release;
    if (release?.note) UI.toast(release.note, 'warning');
    ERP.route();
  });
  document.querySelectorAll('.appt-visit-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const href = row.dataset.href;
      if (href) location.hash = href;
    });
  });
  document.getElementById('aCancel')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({
      title: 'Cancel appointment?',
      text: refundDue > 0
        ? `The slot will be freed and ${UI.money(refundDue)} will be refunded to ${a.patient_name}.`
        : 'The slot will be freed.',
      confirmText: 'Cancel it',
      danger: true,
      request: () => AppAPI.post('/appointments/' + id + '/status', { status: 'cancelled' }),
      success: 'Appointment cancelled',
    });
    const release = ok?.data?.release;
    if (release?.refunded > 0) {
      UI.toast(`${UI.money(release.refunded)} refunded${release.return_no ? ' · ' + release.return_no : ''}`, 'success');
    } else if (release?.note) {
      UI.toast(release.note, 'warning');
    }
    if (ok) ERP.route();
  });

  // Live: this appointment's own updates, and any visit opened from it, refresh
  // the page. Nothing else in the clinic reaches it (scope: appointment_id).
  Pages.live({ events: ['*'], scope: { appointment_id: id } }, () => {
    Pages.liveReload(() => Pages.appointmentView(id));
  });
};

Pages.visits = async function (parts) {
  if (parts[0]) return Pages.visitView(parts[0]);
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Visits & Consultations',
      subtitle: 'Clinical encounters, diagnoses and treatment plans',
      actions: ERP.can('visits.consult')
        ? '<button class="btn btn-primary btn-sm" id="newVisit"><i class="bi bi-plus-lg"></i> New consultation</button>'
        : '',
    })}
    <div class="table-shell"><table id="visitsTable" class="table table-hover w-100"></table></div>`;
  document.getElementById('newVisit')?.addEventListener('click', () => {
    Pages.clinicPickPatient((pid, name) => Pages.clinicNewVisit(pid, name));
  });
  DT.server('#visitsTable', {
    url: '/visits',
    buttons: true,
    columns: [
      { title: 'Visit No', data: 'visit_no', render: (v, _, r) => UI.idLink(v, { href: '#/visits/' + r.id }) },
      { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
      { title: 'Doctor', data: 'doctor_name', render: (v) => UI.esc(v || '—') },
      { title: 'Date', data: 'visit_date', render: (v) => UI.date(v) },
      { title: 'Diagnosis', data: 'diagnosis', render: (v) => UI.esc((v || '').slice(0, 40) || '—') },
      { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    ],
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open', href: '#/visits/' + r.id },
      ERP.can('prescriptions.create') && String(r.status) === 'in_consultation'
        ? { act: 'rx', title: 'Prescription', icon: 'bi-prescription', href: '#/prescriptions/new?patient=' + r.patient_id + '&visit=' + r.id }
        : null,
    ].filter(Boolean)),
  });
};

/* ------------------------------------------------------------------ *
 * Consultation pickers
 *
 * Chief complaint, Diagnosis and Treatment plan are stored as free text (TEXT
 * columns), but the same answers come back visit after visit. The form offers a
 * type-or-pick control so the common entries take one click, while anything
 * that is not listed can still be typed. Examination findings are different:
 * they are real catalogue rows, saved per company and linked to the visit, so
 * they can be reused and reported on. The lists below
 * are hints only — nothing is validated against them, so extend freely.
 * ------------------------------------------------------------------ */

const CLINIC_VISIT_TYPES = [
  ['opd', 'OPD — outpatient'],
  ['emergency', 'Emergency'],
  ['follow_up', 'Follow-up visit'],
  ['inpatient', 'Inpatient'],
];

const CLINIC_CHIEF_COMPLAINTS = [
  'General check-up', 'Follow-up review', 'Fever', 'Cough and cold', 'Sore throat',
  'Headache', 'Chest pain', 'Shortness of breath', 'Abdominal pain', 'Vomiting / nausea',
  'Diarrhoea', 'Body pain', 'Joint pain', 'Skin rash', 'Ear pain', 'Eye problem',
  'Urinary symptoms', 'Pregnancy check', 'Child wellness', 'Wound / injury',
  'Hypertension review', 'Diabetes review', 'Malaria suspected', 'Typhoid suspected',
];

const CLINIC_CLINICAL_NOTE_TEMPLATES = [
  'No acute distress', 'Alert and oriented', 'Stable on examination',
  'Advised rest and fluids', 'Counselled on diet and lifestyle',
  'Referred for laboratory tests', 'Referred for imaging', 'Patient educated on medication use',
  'Guardian present during consultation', 'Requires close follow-up',
];

const CLINIC_FOLLOW_UP_PRESETS = [
  ['', 'No follow-up scheduled'],
  ['3', 'Review in 3 days'],
  ['7', 'Review in 1 week'],
  ['14', 'Review in 2 weeks'],
  ['30', 'Review in 1 month'],
];

const CLINIC_NOTES_OPTIONS = {
  diagnosis: [
    'Malaria', 'Typhoid fever', 'Urinary tract infection', 'Upper respiratory tract infection',
    'Pneumonia', 'Bronchitis', 'Asthma', 'Gastroenteritis', 'Acute gastritis',
    'Peptic ulcer disease', 'Intestinal worms', 'Hypertension', 'Type 2 diabetes mellitus',
    'Anaemia', 'Migraine', 'Arthritis', 'Skin infection / cellulitis', 'Conjunctivitis',
    'Otitis media', 'Dental caries', 'Vaginal candidiasis', 'Malnutrition',
    'Tuberculosis (suspected)', 'Pregnancy confirmed',
  ],
  treatment_plan: [
    'Rest and plenty of fluids', 'Take the medicine as prescribed',
    'Finish the full course of antibiotics', 'Paracetamol 500 mg, 1 tab three times a day for 3 days',
    'Amoxicillin 500 mg, 1 cap three times a day for 5 days',
    'Artemether/Lumefantrine, 1 tab twice a day for 3 days',
    'Metronidazole 400 mg, 1 tab three times a day for 5 days', 'ORS sachet after each loose stool',
    'Blood test at the laboratory', 'Wound dressing every 2 days', 'Blood pressure check at home',
    'Healthy diet and exercise advice', 'Avoid oily and spicy food', 'Family planning counselling',
    'Review in 3 days', 'Review in 1 week', 'Review in 2 weeks', 'Refer to hospital',
    'Admit for observation',
  ],
};

/** The `<datalist>` behind one consultation picker (type or pick from the list). */
function clinicNotesOptionsHtml(key) {
  return (CLINIC_NOTES_OPTIONS[key] || []).map((o) => `<option value="${UI.esc(o)}"></option>`).join('');
}

/** Single-value picklist → hidden field (stored value) + optional “Other”. */
function clinicPickField(name, label, options, value, disabled = false, opts = {}) {
  const cur = String(value || '').trim();
  const dis = disabled ? ' disabled' : '';
  const compact = !!opts.compact;
  const optHtml = options.map((o) =>
    `<option value="${UI.esc(o)}"${cur === o ? ' selected' : ''}>${UI.esc(o)}</option>`).join('');
  const extra = cur && !options.includes(cur)
    ? `<option value="${UI.esc(cur)}" selected>${UI.esc(cur)}</option>` : '';
  const optTag = compact ? ' <span class="text-muted fw-normal">(optional)</span>' : '';
  const hint = compact ? '' : '<div class="form-text">Choose from the list or type your own text.</div>';
  return `<div class="${compact ? 'mb-0' : 'mb-3'} clinic-pick-wrap" data-pick="${UI.esc(name)}">
    <label class="form-label" for="pick_${UI.esc(name)}">${label}${optTag}</label>
    <select id="pick_${UI.esc(name)}" class="form-select lookup-skip clinic-pick-select clinic-s2-tags"${dis}
      data-field="${UI.esc(name)}" data-placeholder="Select or type…">
      <option value=""></option>${optHtml}${extra}
    </select>
    <input type="hidden" name="${UI.esc(name)}" value="${UI.esc(cur)}">
    ${hint}</div>`;
}

/**
 * Chief complaint / presenting symptoms — one field.
 *
 * The old form asked for a complaint and a separate multi-select of symptoms.
 * A consultation reads better as one sentence, so both live here: the doctor
 * can type “Fever and headache for 3 days” (or pick a common complaint, which
 * appends to the text). Historical `symptoms` rows are merged into this value by
 * the API, which is also what makes old consultations show up unchanged.
 */
function clinicChiefComplaintField(value, disabled = false, opts = {}) {
  const dis = disabled ? ' disabled' : '';
  return `<div class="mb-0 clinic-complaint">
    <div class="clinic-complaint-head">
      <label class="form-label mb-1" for="visitChiefComplaint">Chief complaint / presenting symptoms</label>
    </div>
    <div class="clinic-complaint-insert">
      <select id="chiefComplaintPick" multiple class="form-select form-select-sm lookup-skip clinic-complaint-pick"
        aria-label="Select common complaints to insert" data-placeholder="Search common complaints…"${dis}>
        ${CLINIC_CHIEF_COMPLAINTS.map((o) => `<option value="${UI.esc(o)}">${UI.esc(o)}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-sm btn-outline-primary clinic-complaint-insert-btn" id="chiefComplaintInsert"${dis}>
        <i class="bi bi-box-arrow-in-down"></i> Insert
      </button>
    </div>
    <textarea id="visitChiefComplaint" name="chief_complaint" rows="2" class="form-control"${dis}
      placeholder="Main complaint, associated symptoms and duration — e.g. Fever and headache for 3 days">${UI.esc(value || '')}</textarea>
    <div class="form-text">Type, or pick and press Insert.</div>
  </div>`;
}

/** Searchable, removable multi-select backed by the company's catalogue. */
function clinicExaminationField(selected, options, disabled = false, opts = {}) {
  const dis = disabled ? ' disabled' : '';
  const chosen = (Array.isArray(selected) ? selected : [])
    .map((f) => ({ id: Number(f && f.id), name: String((f && f.name) || '').trim() }))
    .filter((f) => f.id > 0 && f.name !== '');
  const chosenIds = new Set(chosen.map((f) => f.id));
  const dict = (Array.isArray(options) ? options : [])
    .map((o) => ({ id: Number(o && o.id), name: String((o && o.name) || '').trim() }))
    .filter((o) => o.id > 0 && o.name !== '');
  const known = new Set(dict.map((o) => o.id));
  const optHtml = dict.map((o) =>
    `<option value="${o.id}"${chosenIds.has(o.id) ? ' selected' : ''}>${UI.esc(o.name)}</option>`).join('');
  const extraHtml = chosen.filter((f) => !known.has(f.id)).map((f) =>
    `<option value="${f.id}" selected>${UI.esc(f.name)}</option>`).join('');
  return `<div class="mb-0 clinic-tag-field" data-tag-field="examination_findings"
    data-category="examination" data-field="examination_findings">
    <div class="clinic-tag-head">
      <label class="form-label" for="examFindingsPick">Examination findings <span class="text-muted fw-normal">(optional)</span></label>
      ${disabled ? '' : '<button type="button" class="btn btn-sm btn-outline-primary clinic-tag-add" data-tag-add="1"><i class="bi bi-plus-lg"></i> Add new</button>'}
    </div>
    <select id="examFindingsPick" class="form-select lookup-skip clinic-tag-select"
      multiple data-placeholder="Search or type a new finding…"${dis}>${optHtml}${extraHtml}</select>
    <input type="hidden" name="examination_finding_ids" id="examFindingIds" value="${chosen.map((f) => f.id).join(',')}">
    <input type="hidden" name="examination_findings" id="examFindingNames" value="">
    <div class="clinic-tag-status" role="status" aria-live="polite"></div>
    <div class="form-text">Pick or type a finding and press Enter.</div>
  </div>`;
}

/** Free-text detail that sits beside the structured findings. */
function clinicExaminationNotesField(value, disabled = false) {
  const dis = disabled ? ' disabled' : '';
  return `<div class="clinic-exam-notes">
    <label class="form-label small mb-1" for="visitClinicalNotes">Examination detail / other notes</label>
    <textarea id="visitClinicalNotes" name="clinical_notes" rows="2" class="form-control"${dis}
      placeholder="Detailed examination notes, negative findings, counselling…">${UI.esc(value || '')}</textarea>
  </div>`;
}

function clinicVisitTypeSelect(current, disabled = false, opts = {}) {
  const dis = disabled ? ' disabled' : '';
  const compact = !!opts.compact;
  const typeOpts = CLINIC_VISIT_TYPES.map(([v, l]) =>
    `<option value="${UI.esc(v)}"${String(current || 'opd') === v ? ' selected' : ''}>${UI.esc(l)}</option>`).join('');
  return `<div class="${compact ? 'mb-0' : 'mb-3'}"><label class="form-label" for="visitTypePick">Visit type</label>
    <select id="visitTypePick" name="visit_type" class="form-select lookup-skip"${dis}>${typeOpts}</select></div>`;
}

function clinicFollowUpRow(value, disabled = false, opts = {}) {
  const dis = disabled ? ' disabled' : '';
  const compact = !!opts.compact;
  return `<div class="${compact ? 'mb-0' : 'mb-3'}">
    <label class="form-label" for="followUpPreset">Follow-up</label>
    <div class="row g-2">
      <div class="col-md-6">
        <select id="followUpPreset" class="form-select lookup-skip"${dis}>
          ${CLINIC_FOLLOW_UP_PRESETS.map(([d, l]) => `<option value="${UI.esc(d)}">${UI.esc(l)}</option>`).join('')}
        </select></div>
      <div class="col-md-6">
        <input id="followUpDate" name="follow_up_date" type="date" class="form-control" value="${UI.esc(value || '')}" placeholder="Follow-up date"${dis}></div>
    </div></div>`;
}

function clinicDoctorBillingMeta(doctors, doctorId, fallbackFee = 0) {
  const row = (doctors || []).find((d) => String(d.id) === String(doctorId));
  const own = row ? Number(row.consultation_fee || 0) : 0;
  // A doctor's own fee wins; a doctor without one is billed the clinic's
  // general consultation fee (Settings → Clinic), so a booking never charges 0.
  const fee = own > 0 ? own : Math.max(0, Number(fallbackFee || 0));
  return { fee, autoCharge: fee > 0, fromClinic: !(own > 0) };
}

/**
 * Consultation fee decided at booking: amount, discount, patient pays.
 *
 * A booking always carries the fee — the switch is only rendered where a
 * caller explicitly allows it to be turned off, so a new appointment can never
 * be saved uncharged by accident. The net line is printed only when a discount
 * makes it differ from the amount, so the same money is never shown twice.
 */
function clinicConsultFeeStrip(v, opts = {}) {
  const canEdit = opts.canEdit !== false;
  const canDiscount = ERP.can('visits.discount');
  const alwaysCharge = opts.alwaysCharge === true;
  const fee = Number(v.consultation_fee ?? 0);
  const disc = Number(v.consultation_discount ?? 0);
  const net = Math.max(0, fee - disc);
  const chargeDefault = alwaysCharge || (v.charge_consultation != null
    ? Number(v.charge_consultation) !== 0
    : (opts.autoCharge !== false && fee > 0));
  const dis = canEdit ? '' : ' disabled';
  const toggle = alwaysCharge ? '' : `<div class="form-check form-switch mb-0">
        <input class="form-check-input" type="checkbox" id="visitChargeConsult" name="charge_consultation" value="1"
          ${chargeDefault ? 'checked' : ''}${dis}>
        <label class="form-check-label small" for="visitChargeConsult">Charge patient</label>
      </div>`;
  return `<div class="consult-fee-strip" data-consult-fee="1" data-always-charge="${alwaysCharge ? '1' : '0'}">
    <div class="consult-fee-head">
      <span><i class="bi bi-cash-coin"></i> Consultation fee</span>
      ${alwaysCharge
    ? '<span class="consult-fee-note">Charged to the patient on every appointment</span>'
    : toggle}
    </div>
    <div class="row g-2 consult-fee-fields${chargeDefault ? '' : ' is-off'}">
      <div class="col-6">
        <label class="form-label small mb-1" for="visitConsultFee">Amount</label>
        <input id="visitConsultFee" name="consultation_fee" type="number" step="0.01" min="0"
          class="form-control form-control-sm" value="${UI.moneyInput(fee)}"${dis}>
      </div>
      <div class="col-6">
        <label class="form-label small mb-1" for="visitConsultDisc">Discount</label>
        <input id="visitConsultDisc" name="consultation_discount" type="number" step="0.01" min="0"
          class="form-control form-control-sm" value="${UI.moneyInput(disc)}" placeholder="0.00"
          ${canDiscount ? '' : 'readonly title="Needs visits.discount privilege"'}${dis}>
      </div>
      <div class="col-12">
        <div class="consult-fee-net${disc > 0 ? '' : ' d-none'}"><span>Patient pays</span><strong id="visitConsultNet">${UI.money(net)}</strong></div>
      </div>
    </div>
    <div class="consult-fee-status small" role="status" aria-live="polite"></div>
  </div>`;
}

function clinicBindConsultFeeStrip(root, doctors, doctorSel, fallbackFee = 0) {
  const scope = root || document;
  const strip = scope.querySelector('[data-consult-fee]');
  if (!strip || strip.dataset.bound) return;
  strip.dataset.bound = '1';
  const alwaysCharge = strip.dataset.alwaysCharge === '1';
  const toggle = strip.querySelector('#visitChargeConsult');
  const fields = strip.querySelector('.consult-fee-fields');
  const feeEl = strip.querySelector('#visitConsultFee');
  const discEl = strip.querySelector('#visitConsultDisc');
  const netEl = strip.querySelector('#visitConsultNet');
  const netRow = netEl?.closest('.consult-fee-net');
  const statusEl = strip.querySelector('.consult-fee-status');
  const syncNet = () => {
    const fee = Number(feeEl?.value || 0);
    const disc = Number(discEl?.value || 0);
    const net = Math.max(0, fee - disc);
    if (netEl) netEl.textContent = UI.money(net);
    // One amount is enough: "Patient pays" only appears once a discount makes
    // it different from the fee itself.
    netRow?.classList.toggle('d-none', !(disc > 0));
  };
  const syncToggle = () => {
    const on = alwaysCharge || !!toggle?.checked;
    if (fields) fields.classList.toggle('is-off', !on);
    syncNet();
  };
  // An amount typed by hand is money owed, so it switches "Charge patient" on
  // — unless the user has deliberately switched charging off first.
  toggle?.addEventListener('change', () => {
    toggle.dataset.userEdited = '1';
    syncToggle();
  });
  feeEl?.addEventListener('input', () => {
    feeEl.dataset.userEdited = '1';
    if (toggle && !toggle.dataset.userEdited && Number(feeEl.value || 0) > 0) toggle.checked = true;
    syncToggle();
  });
  discEl?.addEventListener('input', syncNet);
  syncToggle();

  const doctorPick = scope.querySelector(doctorSel || '#visitDoctorPick');
  if (doctorPick && doctors?.length) {
    const onDoc = () => {
      const meta = clinicDoctorBillingMeta(doctors, doctorPick.value, fallbackFee);
      if (feeEl && !feeEl.dataset.userEdited) feeEl.value = UI.moneyInput(meta.fee);
      if (toggle && !toggle.dataset.userEdited) {
        toggle.checked = meta.autoCharge && meta.fee > 0;
        syncToggle();
      }
      // The fee comes from the doctor record, so say where it comes from (and
      // what to fix when the booking would collect nothing).
      if (statusEl) {
        const warn = !!doctorPick.value && meta.fee <= 0;
        statusEl.textContent = doctorPick.value
          ? (warn
            ? 'This doctor has no consultation fee — set it on the doctor record so the patient is charged.'
            : (meta.fromClinic
              ? 'Billed at the clinic general consultation fee.'
              : 'Billed when the consultation is completed.'))
          : '';
        statusEl.classList.toggle('text-warning', warn);
      }
      syncNet();
    };
    doctorPick.addEventListener('change', onDoc);
    if (window.jQuery && $(doctorPick).hasClass('select2-hidden-accessible')) {
      $(doctorPick).on('change select2:select', onDoc);
    }
    // Seed the strip from the doctor already in the select.
    onDoc();
  }
}

function clinicConsultFeePayload(form) {
  const root = form?.closest('#page') || form || document;
  const strip = root.querySelector('[data-consult-fee]');
  if (!strip) return {};
  // An always-charged booking has no switch to read.
  const charge = strip.dataset.alwaysCharge === '1' || !!strip.querySelector('#visitChargeConsult')?.checked;
  const fee = strip.querySelector('#visitConsultFee')?.value;
  const disc = strip.querySelector('#visitConsultDisc')?.value;
  const out = {
    charge_consultation: charge ? 1 : 0,
    consultation_fee: fee,
    consultation_discount: disc !== undefined && disc !== '' ? disc : 0,
  };
  return out;
}

function clinicVisitFormFields(v, canConsult, opts = {}) {
  const dis = !canConsult;
  const compact = { compact: true };
  const col = (html) => `<div class="col-md-6">${html}</div>`;
  const full = (html) => `<div class="col-12">${html}</div>`;
  // Four short blocks: where the visit stands (type + follow-up), what the
  // patient reports, what the doctor found, then the conclusion
  // (diagnosis + plan side by side). Everything is still saved.
  return `
    <div class="row g-2 consult-form-grid">
      ${col(clinicVisitTypeSelect(v.visit_type, dis, compact))}
      ${col(clinicFollowUpRow(v.follow_up_date, dis, compact))}
      ${full(clinicChiefComplaintField(v.chief_complaint, dis))}
      ${full(`<div class="clinic-exam-group">
        ${clinicExaminationField(v.examination_findings || [], opts.examinationOptions || [], dis)}
        ${clinicExaminationNotesField(v.clinical_notes, dis)}
      </div>`)}
      ${col(clinicPickField('diagnosis', 'Working diagnosis', CLINIC_NOTES_OPTIONS.diagnosis, v.diagnosis, dis, compact))}
      ${col(clinicPickField('treatment_plan', 'Treatment plan', CLINIC_NOTES_OPTIONS.treatment_plan, v.treatment_plan, dis, compact))}
    </div>`;
}

/**
 * The examination catalogue is fetched once per page and kept in memory, so
 * opening the consultation twice does not double the requests. A failed read
 * leaves the field usable: the doctor can still type a finding, and the save
 * path resolves it server-side.
 */
let clinicExamOptionsCache = null;
let clinicExamOptionsPromise = null;
let clinicExamOptionsKey = '';

async function clinicLoadExaminationOptions(force = false) {
  const key = String(ERP.session?.context?.company_id || '');
  if (clinicExamOptionsKey !== key) {
    clinicExamOptionsCache = null;
    clinicExamOptionsPromise = null;
    clinicExamOptionsKey = key;
  }
  if (clinicExamOptionsCache && !force) return clinicExamOptionsCache;
  if (clinicExamOptionsPromise && !force) return clinicExamOptionsPromise;
  clinicExamOptionsPromise = (async () => {
    try {
      const res = await AppAPI.get('/clinical-findings?category=examination&per_page=500');
      clinicExamOptionsCache = (UI.rowsFrom(res) || [])
        .map((r) => ({ id: Number(r.id), name: String(r.name || '').trim() }))
        .filter((r) => r.id > 0 && r.name !== '');
    } catch (err) {
      clinicExamOptionsCache = clinicExamOptionsCache || [];
      UI.error(err);
    } finally {
      clinicExamOptionsPromise = null;
    }
    return clinicExamOptionsCache;
  })();
  return clinicExamOptionsPromise;
}

/** Keep the in-memory catalogue in step with a finding saved from the form. */
function clinicRememberExaminationOption(row) {
  if (!row || !Number(row.id)) return;
  const list = clinicExamOptionsCache || [];
  if (!list.some((o) => Number(o.id) === Number(row.id))) {
    list.push({ id: Number(row.id), name: String(row.name || '').trim() });
    list.sort((a, b) => a.name.localeCompare(b.name));
  }
  clinicExamOptionsCache = list;
}

/** Values selected in a tag multi-select (select2 or native). */
function clinicTagVals(sel) {
  if (!sel) return [];
  if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) {
    return ($(sel).val() || []).map((v) => String(v));
  }
  return [...(sel.selectedOptions || [])].map((o) => String(o.value));
}

function clinicTagParts(wrap) {
  return {
    wrap,
    sel: wrap.querySelector('.clinic-tag-select'),
    ids: wrap.querySelector('input[name="examination_finding_ids"]'),
    names: wrap.querySelector('input[name="examination_findings"]'),
    status: wrap.querySelector('.clinic-tag-status'),
  };
}

/**
 * Mirror the widget into the form payload: saved catalogue ids go into
 * `examination_finding_ids`, while a tag that could not be saved yet is sent as
 * its text in `examination_findings` so the server can resolve it — never a
 * silent loss.
 */
function clinicSyncTagField(wrap) {
  const { sel, ids, names } = clinicTagParts(wrap);
  if (!sel) return;
  const real = [];
  const pending = [];
  clinicTagVals(sel).forEach((v) => {
    if (/^\d+$/.test(v) && Number(v) > 0) real.push(v);
    else if (v.startsWith('new:') && v.length > 4) pending.push(v.slice(4));
  });
  if (ids) ids.value = [...new Set(real)].join(',');
  if (names) names.value = pending.length ? JSON.stringify([...new Set(pending)]) : '';
}

function clinicSyncTagFields(root) {
  (root || document).querySelectorAll('.clinic-tag-field').forEach((wrap) => clinicSyncTagField(wrap));
}

function clinicPickVal(sel) {
  if (!sel) return '';
  if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) {
    return String($(sel).val() || '').trim();
  }
  return String(sel.value || '').trim();
}

/**
 * Initialize every tag multi-select once. A custom entry is POSTed immediately,
 * the temporary tag is replaced by the real catalogue id, and a failure removes
 * the temporary tag and reports the error — the rest of the form stays intact.
 */
function clinicInitTagFields(scope) {
  const root = scope || document;
  if (!window.jQuery || !$.fn.select2) {
    root.querySelectorAll('.clinic-tag-field').forEach((wrap) => {
      const { sel } = clinicTagParts(wrap);
      if (!sel || sel.dataset.bound) return;
      sel.dataset.bound = '1';
      sel.addEventListener('change', () => clinicSyncTagField(wrap));
    });
    return;
  }
  root.querySelectorAll('.clinic-tag-field').forEach((wrap) => {
    const { sel, status } = clinicTagParts(wrap);
    if (!sel || $(sel).hasClass('select2-hidden-accessible')) return;
    const disabled = !!sel.disabled;
    const sync = () => clinicSyncTagField(wrap);
    const say = (text, opts = {}) => {
      if (!status) return;
      status.textContent = text;
      status.classList.toggle('is-busy', !!opts.busy);
      status.classList.toggle('is-error', !!opts.error);
    };
    let failed = false;
    const persist = async (data) => {
      const name = String(data.text || '').trim();
      if (!name) return;
      failed = false;
      say('Saving "' + name + '"...', { busy: true });
      try {
        const res = await AppAPI.post('/clinical-findings', {
          category: wrap.dataset.category || 'examination',
          name,
        });
        const row = (res && res.data) || {};
        if (!row.id) throw new Error('The new finding was not saved');
        clinicRememberExaminationOption(row);
        const tmp = [...sel.options].find((o) => String(o.value) === String(data.id));
        if (tmp) tmp.remove();
        let opt = [...sel.options].find((o) => String(o.value) === String(row.id));
        if (!opt) {
          opt = new Option(String(row.name || name), String(row.id), true, true);
          sel.add(opt);
        }
        const next = clinicTagVals(sel).filter((v) => v !== String(data.id) && v !== String(row.id));
        next.push(String(row.id));
        $(sel).val(next).trigger('change');
        say(row.existing ? 'Already in the list — selected.' : 'Saved to the catalogue.');
        UI.toast(row.existing ? 'Finding already existed — selected' : 'Examination finding saved');
      } catch (err) {
        failed = true;
        // Keep the typed finding as a tag: the consultation save posts it in
        // `examination_findings`, where the server resolves it. The doctor's
        // text is never dropped just because the quick catalogue call failed.
        say('Not saved to the catalogue yet - it will be saved with the consultation.', { error: true });
        sync();
        UI.error(err);
      } finally {
        sync();
        if (!failed && status && status.textContent) {
          setTimeout(() => {
            if (!status.classList.contains('is-busy') && !status.classList.contains('is-error')) {
              status.textContent = '';
            }
          }, 4000);
        }
      }
    };
    $(sel).select2({
      width: '100%',
      tags: !disabled,
      multiple: true,
      allowClear: !disabled,
      closeOnSelect: false,
      placeholder: sel.dataset.placeholder || 'Search or add a finding…',
      dropdownParent: $(UI.select2Parent(sel)),
      createTag: (params) => {
        const term = String(params.term || '').replace(/\s+/g, ' ').trim();
        if (!term || term.length > 160) return null;
        const existing = [...sel.options].find((o) =>
          String(o.text || '').toLowerCase() === term.toLowerCase() && !String(o.value).startsWith('new:'));
        if (existing) return { id: existing.value, text: existing.text, existing: true };
        return { id: 'new:' + term, text: term, newTag: true };
      },
    }).on('change select2:select select2:unselect select2:clear', sync)
      .on('select2:select', (e) => {
        const data = e.params && e.params.data;
        if (!disabled && data && String(data.id).startsWith('new:')) persist(data);
      });
    const addBtn = wrap.querySelector('[data-tag-add]');
    if (addBtn && !addBtn.dataset.bound) {
      addBtn.dataset.bound = '1';
      addBtn.addEventListener('click', () => {
        try {
          $(sel).select2('open');
        } catch {
          sel.focus();
        }
        setTimeout(() => {
          const field = document.querySelector('.select2-container--open .select2-search__field');
          if (field) field.focus();
        }, 0);
      });
    }
    sync();
  });
}

function clinicInitConsultSelect2(scope) {
  if (!window.jQuery || !$.fn.select2) return;
  scope.querySelectorAll('.clinic-s2-tags').forEach((sel) => {
    if ($(sel).hasClass('select2-hidden-accessible')) return;
    const wrap = sel.closest('.clinic-pick-wrap');
    const hidden = wrap?.querySelector(`input[type="hidden"][name="${wrap?.dataset?.pick || ''}"]`);
    const sync = () => {
      if (hidden) hidden.value = clinicPickVal(sel);
    };
    $(sel).select2({
      width: '100%',
      tags: true,
      allowClear: true,
      placeholder: sel.dataset.placeholder || 'Select or type…',
      dropdownParent: $(UI.select2Parent(sel)),
      createTag: (params) => {
        const term = String(params.term || '').trim();
        if (!term) return null;
        return { id: term, text: term, newTag: true };
      },
    }).on('change select2:select select2:unselect select2:clear', sync);
    sync();
  });
}

function clinicSyncPickFields(root) {
  const scope = root || document;
  scope.querySelectorAll('.clinic-pick-wrap').forEach((wrap) => {
    const name = wrap.dataset.pick;
    const sel = wrap.querySelector('.clinic-pick-select');
    const hidden = wrap.querySelector(`input[type="hidden"][name="${name}"]`);
    if (!sel || !hidden) return;
    const sync = () => { hidden.value = clinicPickVal(sel); };
    const s2 = window.jQuery && $(sel).hasClass('select2-hidden-accessible');
    if (!s2) sel.addEventListener('change', sync);
    sync();
  });
  const complaint = scope.querySelector('#visitChiefComplaint');
  const complaintPick = scope.querySelector('#chiefComplaintPick');
  const complaintInsert = scope.querySelector('#chiefComplaintInsert');
  if (complaint && complaintPick && !complaintPick.dataset.bound) {
    complaintPick.dataset.bound = '1';
    const select2On = () => window.jQuery && $(complaintPick).hasClass('select2-hidden-accessible');
    if (window.jQuery && $.fn.select2 && !select2On()) {
      $(complaintPick).select2({
        width: '100%',
        placeholder: complaintPick.dataset.placeholder || 'Search common complaints…',
        dropdownParent: $(UI.select2Parent(complaintPick)),
        // Keep the panel open so several complaints can be picked at once.
        closeOnSelect: false,
      });
    }
    const picked = () => {
      if (select2On()) return ($(complaintPick).val() || []).map((v) => String(v));
      return Array.from(complaintPick.selectedOptions || []).map((o) => String(o.value));
    };
    const clearPicked = () => {
      if (select2On()) {
        $(complaintPick).val(null).trigger('change');
        return;
      }
      Array.from(complaintPick.options || []).forEach((o) => { o.selected = false; });
      complaintPick.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // Selection is an input method, not the stored value: the chosen complaints
    // are appended to the one text field (deduplicated by whole phrase), then
    // the picker clears so the next choice starts fresh.
    const insert = () => {
      const values = picked().map((v) => v.trim()).filter(Boolean);
      if (!values.length) {
        UI.toast('Select a complaint to insert', 'error');
        return;
      }
      let text = String(complaint.value || '');
      const existing = new Set(text.split(/[;,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean));
      const add = [];
      values.forEach((v) => {
        const key = v.toLowerCase();
        if (existing.has(key) || add.some((a) => a.toLowerCase() === key)) return;
        add.push(v);
      });
      if (add.length) {
        text = text.replace(/[.;,\s]+$/, '');
        complaint.value = text ? `${text}; ${add.join('; ')}` : add.join('; ');
        complaint.dispatchEvent(new Event('input', { bubbles: true }));
        complaint.focus();
        const end = complaint.value.length;
        complaint.setSelectionRange?.(end, end);
      }
      clearPicked();
    };
    complaintInsert?.addEventListener('click', (e) => {
      e.preventDefault();
      insert();
    });
    // Keyboard path for a fast consultation: Ctrl/Cmd+Enter in the picker.
    complaintPick.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        insert();
      }
    });
  }
  const preset = scope.querySelector('#followUpPreset');
  const dateEl = scope.querySelector('#followUpDate');
  if (preset && dateEl && !preset.dataset.bound) {
    preset.dataset.bound = '1';
    preset.addEventListener('change', () => {
      const days = parseInt(preset.value, 10);
      if (!days) return;
      const d = new Date();
      d.setDate(d.getDate() + days);
      dateEl.value = d.toISOString().slice(0, 10);
    });
  }
  clinicInitConsultSelect2(scope);
  clinicInitTagFields(scope);
}

function clinicSerializeVisitForm(form) {
  clinicSyncPickFields(form);
  clinicSyncTagFields(form);
  form.querySelectorAll('.clinic-pick-wrap').forEach((wrap) => {
    const name = wrap.dataset.pick;
    const sel = wrap.querySelector('.clinic-pick-select');
    const hidden = wrap.querySelector(`input[type="hidden"][name="${name}"]`);
    if (!hidden || !sel) return;
    hidden.value = clinicPickVal(sel);
  });
  return Object.fromEntries(new FormData(form).entries());
}

/**
 * A compact read of the whole patient, above the consultation form.
 *
 * The visit payload carries the encounter; this adds what the patient brings
 * with them — allergies, recorded history and the last few visits, so the
 * doctor does not have to leave the consultation to check them.
 */
function visitPatientCard(v, patient) {
  const allergies = (v.allergies || []).length ? v.allergies : (patient?.allergies || []);
  const history = patient?.history || [];
  const earlier = (patient?.visits || [])
    .filter((x) => String(x.id) !== String(v.id))
    .slice(0, 3);
  const chip = (icon, text, cls = '') => `<span class="visit-chip${cls ? ' ' + cls : ''}"><i class="bi ${icon}"></i>${text}</span>`;
  const ageSex = [
    v.age != null ? v.age + ' yrs' : '',
    v.gender ? String(v.gender).charAt(0).toUpperCase() + String(v.gender).slice(1) : '',
  ].filter(Boolean).join(' / ');
  const allergyChips = allergies.length
    ? allergies.map((a) => chip(
      'bi-exclamation-triangle-fill',
      UI.esc(a.allergen) + (a.severity ? ' · ' + UI.esc(a.severity) : ''),
      'is-alert',
    )).join('')
    : chip('bi-check2-circle', 'No known allergies', 'is-muted');
  const historyChips = history
    .map((h) => chip('bi-clipboard-pulse', UI.esc(h.condition_name)))
    .join('');
  const priorVisits = earlier.map((x) => `<a class="visit-chip is-link" href="#/visits/${x.id}"
      title="${UI.esc(x.diagnosis || '')}">${UI.esc(x.visit_no)} · ${UI.date(x.visit_date)}${x.diagnosis ? ' · ' + UI.esc(String(x.diagnosis).slice(0, 28)) : ''}</a>`).join('');
  const due = Number(patient?.financial_summary?.outstanding || 0);
  return `<div class="card-soft p-3 mb-3 visit-patient-card">
    <div class="d-flex flex-wrap align-items-center gap-2">
      <a class="fw-semibold text-decoration-none" href="#/patients/${v.patient_id}"><i class="bi bi-person-vcard me-1"></i>${UI.esc(v.patient_name || 'Patient')}</a>
      ${v.mrn ? chip('bi-hash', 'MRN ' + UI.esc(v.mrn), 'is-muted') : ''}
      ${ageSex ? chip('bi-cake2', UI.esc(ageSex), 'is-muted') : ''}
      ${v.patient_phone ? chip('bi-telephone', UI.esc(v.patient_phone), 'is-muted') : ''}
      ${v.blood_group ? chip('bi-droplet-half', UI.esc(v.blood_group), 'is-muted') : ''}
      ${due > 0 ? chip('bi-wallet2', 'Due ' + UI.money(due), 'is-warn') : ''}
      <a class="ms-auto small" href="#/patients/${v.patient_id}">Full record <i class="bi bi-box-arrow-up-right"></i></a>
    </div>
    <div class="visit-patient-line"><span class="visit-patient-label">Allergies</span><div class="visit-chip-row">${allergyChips}</div></div>
    ${historyChips ? `<div class="visit-patient-line"><span class="visit-patient-label">History</span><div class="visit-chip-row">${historyChips}</div></div>` : ''}
    ${priorVisits ? `<div class="visit-patient-line"><span class="visit-patient-label">Earlier visits</span><div class="visit-chip-row">${priorVisits}</div></div>` : ''}
  </div>`;
}

Pages.visitView = async function (id) {
  let v;
  try {
    v = (await AppAPI.get('/visits/' + id)).data;
  } catch (err) { UI.error(err); return; }
  // The doctor treats the whole person, not just this encounter: the patient
  // record (allergies, history, earlier visits) loads alongside the catalogue.
  const [options, patient] = await Promise.all([
    clinicLoadExaminationOptions().catch(() => []),
    ERP.can('patients.view')
      ? AppAPI.get('/patients/' + v.patient_id).then((r) => r.data).catch(() => null)
      : Promise.resolve(null),
  ]);
  const examOptions = options || [];
  const canConsult = ERP.can('visits.consult');
  const canRx = ERP.can('prescriptions.create');
  const canLab = ERP.can('laborders.create');
  const diagnoses = v.diagnoses || [];
  const vitals = v.vitals || [];
  const kv = (label, value, icon) => `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
  const latestVitals = vitals[0] || {};
  // The medicines on this visit's prescriptions, grouped for the side panel.
  const rxItems = {};
  (v.prescription_items || []).forEach((it) => {
    const key = String(it.prescription_id);
    if (!rxItems[key]) rxItems[key] = [];
    rxItems[key].push(it);
  });
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Consultation ' + UI.esc(v.visit_no),
      subtitle: [v.patient_name, v.mrn, v.age != null ? v.age + ' yrs' : '', v.doctor_name].filter(Boolean).join(' · '),
      back: '#/visits',
      actions: [
        canConsult && v.status === 'in_consultation' ? '<button class="btn btn-sm btn-success" id="vComplete"><i class="bi bi-check2-circle"></i> Complete</button>' : '',
        canRx ? '<button class="btn btn-sm btn-primary" id="vRx"><i class="bi bi-prescription"></i> Prescription</button>' : '',
        canLab ? '<button class="btn btn-sm btn-outline-primary" id="vLab"><i class="bi bi-thermometer"></i> Lab order</button>' : '',
        '<button class="btn btn-sm btn-outline-secondary" id="vPrint"><i class="bi bi-printer"></i> Print report</button>',
      ].filter(Boolean).join(''),
    })}
    ${visitPatientCard(v, patient)}
    <div class="row g-3">
      <div class="col-lg-7">
        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0"><i class="bi bi-clipboard-pulse me-2"></i>Clinical notes</h6>
            ${DT.statusBadge(v.status)}
          </div>
          <form id="visitForm" class="consult-form">
            ${clinicVisitFormFields(v, canConsult, { examinationOptions: examOptions })}
            ${canConsult ? '<button class="btn btn-primary mt-1" type="submit"><i class="bi bi-check2 me-1"></i>Save consultation</button>' : ''}
          </form>
        </div>

        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-list-check me-2"></i>Diagnoses</h6>
            ${canConsult ? '<button class="btn btn-sm btn-outline-primary" id="addDiag">Add</button>' : ''}
          </div>
          <div class="table-responsive">
            <table class="table table-sm mb-0">
              <thead><tr><th>ICD</th><th>Description</th><th>Type</th>${canConsult ? '<th></th>' : ''}</tr></thead>
              <tbody>${diagnoses.length ? diagnoses.map((d) => `<tr>
                <td>${UI.esc(d.icd_code || '—')}</td>
                <td>${UI.esc(d.description)}</td>
                <td>${UI.esc(d.diagnosis_type)}</td>
                ${canConsult ? `<td class="text-end"><button class="btn btn-sm btn-outline-danger del-diag" data-id="${d.id}"><i class="bi bi-trash3"></i></button></td>` : ''}
              </tr>`).join('') : `<tr><td colspan="${canConsult ? 4 : 3}" class="text-muted text-center py-3">No diagnoses recorded.</td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-activity me-2"></i>Vitals</h6>
            ${canConsult ? '<button class="btn btn-sm btn-outline-primary" id="addVitals">Record</button>' : ''}
          </div>
          <div class="profile-grid">
            ${kv('Temperature', latestVitals.temperature ? latestVitals.temperature + ' °C' : '—', 'bi-thermometer-half')}
            ${kv('Blood pressure', UI.esc(latestVitals.blood_pressure), 'bi-heart')}
            ${kv('Pulse', latestVitals.pulse ? latestVitals.pulse + ' bpm' : '—', 'bi-activity')}
            ${kv('Resp. rate', latestVitals.respiratory_rate, 'bi-lungs')}
            ${kv('SpO2', latestVitals.oxygen_saturation ? latestVitals.oxygen_saturation + ' %' : '—', 'bi-droplet')}
            ${kv('Weight', latestVitals.weight ? latestVitals.weight + ' kg' : '—', 'bi-basket')}
          </div>
        </div>

        <div class="card-soft p-4 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-thermometer me-2"></i>Lab orders</h6>
            ${canLab && v.status === 'in_consultation' ? '<button class="btn btn-sm btn-outline-primary" id="vLab2">Order</button>' : ''}
          </div>
          <ul class="list-unstyled mb-0 small">
            ${(v.lab_orders || []).length ? v.lab_orders.map((o) => `<li class="border-bottom py-1 d-flex justify-content-between">
              <span>${UI.idLink(o.order_no, { href: '#/laboratory/orders/' + o.id })} · ${UI.esc(o.test_count || 0)} tests</span>
              ${DT.statusBadge(o.status)}</li>`).join('') : '<li class="text-muted">None yet.</li>'}
          </ul>
        </div>

        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="mb-0"><i class="bi bi-prescription me-2"></i>Prescriptions</h6>
            ${canRx && v.status === 'in_consultation' ? '<button class="btn btn-sm btn-outline-primary" id="vRx2">Prescribe</button>' : ''}
          </div>
          <ul class="list-unstyled mb-0 small">
            ${(v.prescriptions || []).length ? v.prescriptions.map((r) => `<li class="border-bottom py-1">
              <div class="d-flex justify-content-between gap-2">
                <span>${UI.idLink(r.prescription_no, { href: '#/prescriptions/view/' + r.id })} · ${UI.esc(r.item_count || 0)} items</span>
                ${DT.statusBadge(r.status)}
              </div>
              ${(rxItems[String(r.id)] || []).length ? `<div class="visit-rx-items">${rxItems[String(r.id)].map((i) => `<span>${UI.esc(i.product_name)}${i.dose ? ' · ' + UI.esc(i.dose) : ''}${i.frequency ? ' · ' + UI.esc(i.frequency) : ''}</span>`).join('')}</div>` : ''}
            </li>`).join('') : '<li class="text-muted">None yet.</li>'}
          </ul>
        </div>
      </div>
    </div>`;

  clinicSyncPickFields(document.getElementById('visitForm'));
  document.getElementById('visitForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('[type=submit]');
    try {
      await UI.withBusy(btn, async () => {
        await AppAPI.put('/visits/' + id, clinicSerializeVisitForm(e.target));
        UI.toast('Consultation saved');
      });
    } catch (err) {
      // Keep the form open and put server validation next to the field it names
      // (withBusy has already shown the summary toast).
      UI.paintFieldErrors(e.target, err);
      e.target.querySelector('.is-invalid')?.focus?.();
    }
  });
  document.getElementById('vComplete')?.addEventListener('click', async () => {
    const form = document.getElementById('visitForm');
    const payload = form ? clinicSerializeVisitForm(form) : {};
    // The fee is decided on the appointment, so this page only saves the
    // clinical work — the visit already carries the booked charge.
    const charge = Number(v.charge_consultation) !== 0;
    const net = Math.max(0, Number(v.consultation_fee || 0) - Number(v.consultation_discount || 0));
    let text = 'The appointment will be closed too.';
    if (charge && net > 0) {
      text = `A sales invoice for ${UI.money(net)} will be posted. The appointment will be closed.`;
    } else if (charge) {
      text = 'Charging is on but the amount is zero — no invoice. The appointment will be closed.';
    }
    const ok = await UI.confirmApi({
      title: 'Complete consultation?',
      text,
      confirmText: 'Complete',
      request: () => AppAPI.post('/visits/' + id + '/complete', payload),
      success: 'Consultation completed',
    });
    if (ok) ERP.route();
  });
  document.getElementById('vRx')?.addEventListener('click', () => Pages.clinicNewPrescription(v.patient_id, v.patient_name, id, v.doctor_id));
  document.getElementById('vLab')?.addEventListener('click', () => Pages.clinicNewLabOrder(v.patient_id, v.patient_name, id, v.doctor_id));
  document.getElementById('vPrint')?.addEventListener('click', () => { void clinicPrintVisitReport(v); });
  document.getElementById('vRx2')?.addEventListener('click', () => Pages.clinicNewPrescription(v.patient_id, v.patient_name, id, v.doctor_id));
  document.getElementById('vLab2')?.addEventListener('click', () => Pages.clinicNewLabOrder(v.patient_id, v.patient_name, id, v.doctor_id));
  document.getElementById('addDiag')?.addEventListener('click', () => {
    UI.modalForm('Add diagnosis', `
      <div class="row g-2">
        <div class="col-md-6"><label class="form-label">ICD code</label><input name="icd_code" class="form-control" placeholder="e.g. B50.9"></div>
        <div class="col-md-6"><label class="form-label">Type</label><select name="diagnosis_type" class="form-select lookup-skip">
          <option value="primary">Primary</option><option value="secondary">Secondary</option><option value="differential">Differential</option></select></div>
        <div class="col-12 consult-form">${clinicPickField('description', 'Description', CLINIC_NOTES_OPTIONS.diagnosis, '', false)}</div>
      </div>`, async (d, form) => {
      Object.assign(d, clinicSerializeVisitForm(form));
      if (!d.description) throw new Error('Select or enter a diagnosis description.');
      await AppAPI.post('/visits/' + id + '/diagnoses', d);
      UI.toast('Diagnosis added'); ERP.route();
    }, { size: 'modal-md' }).then((el) => clinicSyncPickFields(el));
  });
  document.querySelectorAll('.del-diag').forEach((b) => b.addEventListener('click', async () => {
    const ok = await UI.confirmApi({ title: 'Remove diagnosis?', confirmText: 'Remove', danger: true, request: () => AppAPI.del('/visits/' + id + '/diagnoses/' + b.dataset.id), success: 'Removed' });
    if (ok) ERP.route();
  }));
  document.getElementById('addVitals')?.addEventListener('click', () => {
    UI.modalForm('Record vitals', `
      <div class="row g-2 consult-form">
        <div class="col-md-4"><label class="form-label">Temperature °C</label>
          <select name="temperature" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${['35.0', '36.0', '36.5', '37.0', '37.5', '38.0', '38.5', '39.0', '39.5', '40.0'].map((t) => `<option value="${t}">${t}</option>`).join('')}
          </select></div>
        <div class="col-md-4"><label class="form-label">Blood pressure</label>
          <select name="blood_pressure" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${['90/60', '100/70', '110/70', '120/80', '130/85', '140/90', '150/95', '160/100'].map((b) => `<option value="${b}">${b}</option>`).join('')}
          </select></div>
        <div class="col-md-4"><label class="form-label">Pulse (bpm)</label>
          <select name="pulse" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${['60', '72', '80', '90', '100', '110', '120'].map((p) => `<option value="${p}">${p}</option>`).join('')}
          </select></div>
        <div class="col-md-4"><label class="form-label">Resp. rate</label>
          <select name="respiratory_rate" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${['12', '16', '18', '20', '24', '28'].map((r) => `<option value="${r}">${r}</option>`).join('')}
          </select></div>
        <div class="col-md-4"><label class="form-label">SpO2 %</label>
          <select name="oxygen_saturation" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${['94', '95', '96', '97', '98', '99', '100'].map((s) => `<option value="${s}">${s}</option>`).join('')}
          </select></div>
        <div class="col-md-4"><label class="form-label">Weight kg</label><input name="weight" type="number" step="0.1" class="form-control" placeholder="e.g. 65"></div>
        <div class="col-md-4"><label class="form-label">Height cm</label><input name="height" type="number" step="0.1" class="form-control" placeholder="e.g. 170"></div>
        <div class="col-12"><label class="form-label">Notes</label>
          <select name="notes" class="form-select lookup-skip">
            <option value="">— Select —</option>
            ${CLINIC_CLINICAL_NOTE_TEMPLATES.map((n) => `<option value="${UI.esc(n)}">${UI.esc(n)}</option>`).join('')}
          </select></div>
      </div>`, async (d) => {
      await AppAPI.post('/visits/' + id + '/vitals', d);
      UI.toast('Vitals recorded'); ERP.route();
    }, { size: 'modal-lg' });
  });

  // Live consultation: vitals, diagnoses, prescriptions and lab orders written by
  // another station (nurse taking vitals, pharmacy dispensing) show up here as
  // they are saved — scoped to this visit, so nothing else repaints.
  Pages.live({ events: ['*'], scope: { visit_id: id } }, () => {
    Pages.liveReload(() => Pages.visitView(id));
  });
};

/**
 * Printable consultation report — exactly what was written on the form.
 *
 * Working diagnosis and treatment plan are printed as their own blocks (they
 * are the answers the patient leaves with), next to the complaint, the
 * examination, the vitals and the medicines prescribed on this visit.
 */
async function clinicPrintVisitReport(v) {
  if (!v || !v.id) {
    UI.toast('Open a saved consultation before printing its report', 'warning');
    return;
  }
  const esc = (x) => UI.esc(x == null ? '' : x);
  const c = (typeof UI.companyInfo === 'function' ? UI.companyInfo() : {}) || {};
  const logoSrc = typeof UI.resolveDocLogoSrc === 'function'
    ? await UI.resolveDocLogoSrc('print').catch(() => '')
    : '';
  const findings = (v.examination_findings || [])
    .map((f) => String(f.name || '').trim())
    .filter(Boolean);
  const medicines = v.prescription_items || [];
  const vitals = (v.vitals || [])[0] || {};
  const ageSex = [
    v.age != null ? v.age + ' yrs' : '',
    v.gender ? String(v.gender).charAt(0).toUpperCase() + String(v.gender).slice(1) : '',
  ].filter(Boolean).join(' / ') || '—';
  const identity = [
    'MRN: ' + (v.mrn || '—'),
    ageSex,
    v.patient_phone ? 'Phone: ' + v.patient_phone : '',
    v.blood_group ? 'Blood group: ' + v.blood_group : '',
  ].filter(Boolean).map(esc).join('<br>');
  const visitMeta = [
    'Visit: ' + (v.visit_no || '—'),
    'Date: ' + UI.date(v.visit_date),
    'Doctor: ' + (v.doctor_name || 'Not assigned'),
    'Type: ' + (v.visit_type || 'opd'),
    v.follow_up_date ? 'Follow-up: ' + UI.date(v.follow_up_date) : '',
  ].filter(Boolean).map(esc).join('<br>');
  const allergies = (v.allergies || []).length
    ? v.allergies.map((a) => esc(a.allergen) + (a.severity ? ' (' + esc(a.severity) + ')' : '')).join(', ')
    : 'None recorded';
  const vitalLine = [
    vitals.temperature ? 'Temp ' + vitals.temperature + ' °C' : '',
    vitals.blood_pressure ? 'BP ' + vitals.blood_pressure : '',
    vitals.pulse ? 'Pulse ' + vitals.pulse + ' bpm' : '',
    vitals.respiratory_rate ? 'RR ' + vitals.respiratory_rate : '',
    vitals.oxygen_saturation ? 'SpO2 ' + vitals.oxygen_saturation + ' %' : '',
    vitals.weight ? 'Weight ' + vitals.weight + ' kg' : '',
  ].filter(Boolean).join(' · ') || 'Not recorded';
  const block = (title, text, cls = '') => `<div class="clinic-rep-block${cls ? ' ' + cls : ''}"><h3>${esc(title)}</h3><p>${text ? esc(text) : '—'}</p></div>`;
  const medRows = medicines.length ? medicines.map((m, i) => `<tr>
      <td>${i + 1}</td>
      <td><strong>${esc(m.product_name)}</strong></td>
      <td class="r">${esc(m.quantity)}</td>
      <td>${esc([m.dose, m.frequency, m.duration].filter(Boolean).join(' · ') || '—')}</td>
    </tr>`).join('') : '<tr><td colspan="4" class="text-muted">No medicines prescribed.</td></tr>';
  const customCss = `
    .clinic-rep-block{border:1px solid #94a3b8;padding:9px 11px;margin-top:10px;font-size:12px;page-break-inside:avoid}
    .clinic-rep-block h3{margin:0 0 4px;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#1e3a5f}
    .clinic-rep-block p{margin:0;white-space:pre-wrap;color:#1e293b;font-weight:600}
    .clinic-rep-block.is-key{border-color:#1e3a5f;background:#f8fafc}
    .clinic-rep-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .clinic-rep-allergy{margin-top:12px;border:1px solid #f59e0b;background:#fffbeb;padding:7px 10px;font-size:11.5px;font-weight:700;color:#92400e;page-break-inside:avoid}
    .clinic-rep-title{margin:14px 0 4px;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#1e3a5f}
    .clinic-rep-table{margin-top:6px}
    .clinic-rep-table th{font-size:10px;text-transform:uppercase;letter-spacing:.05em}
    .clinic-rep-table td{font-size:11.5px}
  `;
  const inner = `<div class="sheet">
    <div class="sheet-body">
      ${UI.docHeader('Consultation report', v.visit_no ? 'Report for ' + v.visit_no : '', { logoSrc })}
      <style>${customCss}</style>
      <div class="stmt-parties">
        <div><h3>Patient</h3><div class="who">${esc(v.patient_name || '—')}</div><div class="meta">${identity}</div></div>
        <div><h3>Consultation</h3><div class="who">${esc(v.doctor_name || '—')}</div><div class="meta">${visitMeta}</div></div>
      </div>
      <div class="clinic-rep-allergy">Allergies: ${allergies}</div>
      ${block('Chief complaint / presenting symptoms', v.chief_complaint)}
      ${block('Examination findings', findings.join(', '))}
      ${block('Examination detail / notes', v.clinical_notes)}
      <div class="clinic-rep-grid">
        ${block('Working diagnosis', v.diagnosis, 'is-key')}
        ${block('Treatment plan', v.treatment_plan, 'is-key')}
      </div>
      ${block('Vitals', vitalLine)}
      <div class="clinic-rep-title">Medicines prescribed</div>
      <table class="doc clinic-rep-table">
        <thead><tr><th>#</th><th>Medicine</th><th class="r">Qty</th><th>Dose / frequency / duration</th></tr></thead>
        <tbody>${medRows}</tbody>
      </table>
      <div class="stmt-signatures">
        <div><div class="sig-line"></div>Doctor</div>
        <div><div class="sig-line"></div>Patient / guardian</div>
      </div>
    </div>
    ${UI.printDocFooter(c, {
    thankYou: 'Consultation report',
    generated: 'Generated ' + UI.dateTime(new Date()) + (v.visit_no ? ' · ' + v.visit_no : ''),
  })}
  </div>`;
  const html = typeof UI.wrapPrint === 'function'
    ? UI.wrapPrint(inner, { paper: 'a4', title: 'Consultation report — ' + (v.visit_no || v.id) })
    : inner;
  if (typeof UI.openA4View === 'function') UI.openA4View(html);
  else if (typeof UI.printFrame === 'function') UI.printFrame(html);
  else {
    const win = window.open('', '_blank', 'width=980,height=820');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      win.print();
    }
  }
}

function rxBindSimpleLine(tr, body, onRemove) {
  tr.querySelector('.rx-remove')?.addEventListener('click', () => {
    tr.remove();
    if (body && !body.querySelector('tr[data-pid]')) {
      body.innerHTML = '<tr class="rx-empty"><td colspan="3" class="text-muted text-center py-4">No medicines yet — search above and click Add.</td></tr>';
    }
    onRemove?.();
  });
}

function rxStockBadge(stock) {
  const n = Number(stock);
  if (Number.isNaN(n)) return '<span class="text-muted small">—</span>';
  if (n <= 0) return '<span class="badge text-bg-danger">Out of stock</span>';
  if (n <= 5) return `<span class="badge text-bg-warning text-dark">Low · ${UI.qty(n)}</span>`;
  return `<span class="badge text-bg-success">${UI.qty(n)} in stock</span>`;
}

Pages.clinicNewPrescription = async function (patientId, patientName, visitId, doctorId) {
  // The consultation already holds the diagnosis and the plan: read it so the
  // prescription starts filled in instead of making the doctor retype it.
  let visit = null;
  if (visitId) {
    try { visit = (await AppAPI.get('/visits/' + visitId)).data; } catch { visit = null; }
  }
  if (visit) {
    patientId = patientId || visit.patient_id;
    patientName = patientName || visit.patient_name;
    doctorId = doctorId || visit.doctor_id;
  }
  const dx = String(visit?.diagnosis || '').trim();
  const plan = String(visit?.treatment_plan || '').trim();
  const autoNotes = [
    dx ? 'Diagnosis: ' + dx : '',
    plan ? 'Treatment plan: ' + plan : '',
  ].filter(Boolean).join('\n');
  const ageSex = [
    visit?.age != null ? visit.age + ' yrs' : '',
    visit?.gender ? String(visit.gender).charAt(0).toUpperCase() + String(visit.gender).slice(1) : '',
  ].filter(Boolean).join(' / ');
  const allergyList = (visit?.allergies || [])
    .map((a) => String(a.allergen || '').trim())
    .filter(Boolean);
  const patientLine = [
    visit?.mrn ? 'MRN ' + UI.esc(visit.mrn) : '',
    ageSex ? UI.esc(ageSex) : '',
    visit?.patient_phone ? UI.esc(visit.patient_phone) : '',
  ].filter(Boolean).join(' · ');
  const el = await UI.modalForm('New prescription', `
    <div class="rx-compose">
      <div class="rx-compose-patient card-soft p-2 mb-3 d-flex align-items-start gap-2">
        <span class="rx-compose-patient-ico"><i class="bi bi-person-vcard"></i></span>
        <div class="flex-grow-1">
          <div class="small text-muted mb-0">Patient</div>
          <div class="fw-semibold">${UI.esc(patientName || '—')}</div>
          ${patientLine ? `<div class="small text-muted">${patientLine}</div>` : ''}
          ${allergyList.length ? `<div class="small text-danger"><i class="bi bi-exclamation-triangle-fill me-1"></i>Allergies: ${allergyList.map((a) => UI.esc(a)).join(', ')}</div>` : ''}
        </div>
      </div>
      ${(dx || plan) ? `<div class="rx-compose-context card-soft p-2 mb-3 small">
        ${dx ? `<div><span class="text-muted">Diagnosis</span> <strong>${UI.esc(dx)}</strong></div>` : ''}
        ${plan ? `<div class="mt-1"><span class="text-muted">Treatment plan</span> ${UI.esc(plan)}</div>` : ''}
      </div>` : ''}
      <label class="form-label fw-semibold">Add medicines</label>
      <div class="rx-compose-toolbar d-flex flex-wrap gap-2 mb-2">
        <select id="rxMedPick" class="form-select lookup-skip flex-grow-1" placeholder="Search a medicine…"></select>
        <button type="button" class="btn btn-primary" id="rxAdd"><i class="bi bi-plus-lg"></i> Add</button>
        </div>
        <div class="form-text mb-2" id="rxMedNote">Loading the medicines catalog…</div>
      <div id="rxStockAlert" class="alert alert-warning d-none py-2 small mb-2" role="alert"></div>
      <div class="table-responsive card-soft rx-compose-table-wrap">
        <table class="table table-sm mb-0 rx-compose-table rx-compose-table-simple">
          <thead><tr>
            <th>Medicine</th>
            <th class="rx-col-stock">Stock</th>
            <th class="text-end" style="width:52px"></th>
          </tr></thead>
          <tbody id="rxBody"><tr class="rx-empty"><td colspan="3" class="text-muted text-center py-4">No medicines yet — search above and click Add.</td></tr></tbody>
        </table>
      </div>
      <p class="small text-muted mt-2 mb-3">Pharmacy will set quantities when dispensing. You can save even if stock is empty — they cannot sell without stock.</p>
      <label class="form-label">Notes</label>
      <textarea name="notes" class="form-control" rows="3" placeholder="Short instructions for pharmacy or patient…">${UI.esc(autoNotes)}</textarea>
      ${autoNotes ? '<div class="form-text">Diagnosis and treatment plan are copied from the consultation — edit freely.</div>' : ''}
    </div>`, async () => {
    const lines = [...el.querySelectorAll('#rxBody tr[data-pid]')].map((tr) => ({
      product_id: tr.dataset.pid,
      quantity: 0,
      dose: '',
      frequency: '',
      duration: '',
    }));
    if (!lines.length) throw new Error('Add at least one medicine');
    const res = await AppAPI.post('/prescriptions', {
      patient_id: patientId,
      visit_id: visitId || undefined,
      doctor_id: doctorId || undefined,
      branch_id: ERP.session?.context?.branch_id,
      notes: el.querySelector('[name=notes]')?.value || '',
      items: lines,
    });
    UI.toast('Prescription created');
    const rxId = res.data?.id;
    if (rxId && ERP.can('sales.invoice')) {
      const goSales = await UI.confirm(
        'Create a draft sales invoice from these medicines? Open quantities start at 1 — set the real quantity in Sales → Invoices before posting.',
        'Prescription saved',
        { confirmText: 'Create draft invoice', cancelText: 'Not now', icon: 'question' },
      );
      if (goSales) {
        try {
          const inv = await AppAPI.post('/prescriptions/' + rxId + '/sales-draft', {});
          const invId = inv.data?.invoice_id;
          if (invId) {
            UI.toast(inv.data?.reused ? 'Opening existing draft invoice' : 'Draft invoice created');
            location.hash = '#/sales/invoices/' + invId;
            return;
          }
        } catch (err) {
          UI.error(err);
        }
      }
    }
    if (rxId && ERP.can('pharmacy.dispense')) location.hash = '#/pharmacy/dispensing/' + rxId;
    else if (rxId) location.hash = '#/prescriptions/view/' + rxId;
    else ERP.route();
  }, { size: 'modal-xl', submitText: 'Create prescription', modalClass: 'erp-modal-rx' });

  const pick = el.querySelector('#rxMedPick');
  const medNote = el.querySelector('#rxMedNote');
  const stockAlert = el.querySelector('#rxStockAlert');
  const body = el.querySelector('#rxBody');
  let stockById = {};

  const syncStockAlert = () => {
    if (!stockAlert) return;
    const oos = [...body.querySelectorAll('tr[data-pid]')].filter((tr) => Number(tr.dataset.stock || 0) <= 0);
    if (!oos.length) {
      stockAlert.classList.add('d-none');
      stockAlert.textContent = '';
      return;
    }
    stockAlert.classList.remove('d-none');
    stockAlert.textContent = oos.length === 1
      ? 'Warning: one medicine is out of stock — you can still save; pharmacy cannot dispense until stock arrives.'
      : `Warning: ${oos.length} medicines are out of stock — you can still save; pharmacy cannot dispense until stock arrives.`;
  };

  try {
    const rows = UI.rowsFrom(await AppAPI.get('/products/lookup'))
      .filter((p) => (p.product_type || 'stock') === 'stock');
    stockById = Object.fromEntries(rows.map((p) => [String(p.id), Number(p.stock || 0)]));
    pick.innerHTML = UI.productSelectOptions(rows, 'sale');
    if (window.jQuery && $.fn.select2) UI.initSelect2(pick);
    medNote.textContent = rows.length
      ? `${rows.length} medicines — search by name, SKU or barcode.`
      : 'No medicines in the catalog yet. Add them under Medicines first.';
  } catch (err) {
    medNote.textContent = 'Could not load the medicines catalog — ' + (err?.message || 'please try again');
  }

  const resetPick = () => {
    if (window.jQuery && $(pick).data('select2')) $(pick).val('').trigger('change');
    else pick.value = '';
  };

  const selectedOpt = () => {
    if (window.jQuery && $(pick).data('select2')) {
      const d = $(pick).select2('data')?.[0];
      const elOpt = d?.element;
      return elOpt || pick.options[pick.selectedIndex];
    }
    return pick.options[pick.selectedIndex];
  };

  const addLine = () => {
    if (!pick.value) { UI.toast('Pick a medicine first', 'warning'); return; }
    const opt = selectedOpt();
    if (!opt?.value && !pick.value) return;
    const pid = pick.value;
    const pname = (opt.textContent || '').trim();
    const psku = opt.getAttribute?.('data-sku') || '';
    const stockRaw = opt.getAttribute?.('data-stock');
    const stock = stockRaw !== '' && stockRaw != null
      ? Number(stockRaw)
      : (stockById[String(pid)] ?? NaN);
    if (body.querySelector(`tr[data-pid="${pid}"]`)) { UI.toast('Already on this prescription', 'warning'); return; }
    if (Number(stock) <= 0 && !Number.isNaN(stock)) {
      UI.toast(`${pname || 'Medicine'} is out of stock — added anyway; pharmacy cannot dispense until restocked.`, 'warning');
    }
    body.querySelector('.rx-empty')?.remove();
    const tr = document.createElement('tr');
    tr.dataset.pid = pid;
    tr.dataset.stock = Number.isNaN(stock) ? '' : String(stock);
    tr.innerHTML = `
      <td class="rx-med-cell"><div class="fw-semibold">${UI.esc(pname)}</div>${psku ? `<div class="small text-muted">${UI.esc(psku)}</div>` : ''}</td>
      <td class="rx-stock-cell">${rxStockBadge(stock)}</td>
      <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger rx-remove" title="Remove"><i class="bi bi-trash3"></i></button></td>`;
    body.appendChild(tr);
    rxBindSimpleLine(tr, body, syncStockAlert);
    syncStockAlert();
    resetPick();
  };
  el.querySelector('#rxAdd').addEventListener('click', addLine);
  pick.addEventListener('dblclick', addLine);
  if (window.jQuery && $(pick).data('select2')) {
    $(pick).on('select2:select', () => { /* optional auto-add: leave manual */ });
  }
  return el;
};
