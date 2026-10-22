/**
 * Clinic part 2: Prescriptions list/detail, Pharmacy queue + dispensing,
 * Laboratory orders + results. Loaded after clinic.js.
 */

/**
 * Paid / Partial / Unpaid badge for one prescription row. The API carries the
 * money side as sale_* fields (the posted invoice raised by pharmacy dispensing,
 * or the cashier's draft invoice).
 */
function rxPaymentBadge(r) {
  if (!r || !r.sale_invoice_id) {
    return '<span class="text-muted" title="No sales invoice for these medicines yet">—</span>';
  }
  const status = String(r.sale_status || '').toLowerCase();
  if (status === 'void') return DT.invoicePayStatusBadge('void');
  if (status === 'draft') {
    return `<span title="Draft invoice — post it in Sales to take payment">${DT.invoicePayStatusBadge('draft')}</span>`;
  }
  const total = Number(r.sale_total || 0);
  const paid = Number(r.sale_paid || 0);
  const badge = DT.invoicePayBadge({
    status: status || 'posted',
    total_amount: total,
    paid_amount: paid,
    due_date: r.sale_due_date,
    invoice_date: r.sale_invoice_date,
  });
  const title = total > 0 ? `Paid ${UI.money(paid)} of ${UI.money(total)}` : '';
  return title ? `<span title="${UI.esc(title)}">${badge}</span>` : badge;
}

/** Invoice number that settled the medicines (Bill column). */
function rxBillCell(r) {
  if (!r || !r.sale_invoice_id) return '<span class="text-muted">—</span>';
  return UI.idLink(r.sale_invoice_no || ('#' + r.sale_invoice_id), {
    href: '#/sales/invoices/' + r.sale_invoice_id,
  });
}

Pages.prescriptions = async function (parts) {
  const seg = (i) => String(parts[i] || '').split('?')[0];
  const rxQuery = () => {
    const fromSeg = String(parts[0] || '').split('?')[1] || String(parts[1] || '').split('?')[1];
    return new URLSearchParams(fromSeg || String(location.hash.split('?')[1] || ''));
  };
  if (seg(0) === 'view') return Pages.prescriptionView(seg(1));
  if (seg(0) === 'new') {
    const q = rxQuery();
    const pid = q.get('patient');
    const vid = q.get('visit');
    const did = q.get('doctor');
    if (pid) {
      let name = '';
      try {
        const pr = await AppAPI.get('/patients/' + encodeURIComponent(pid));
        name = pr.data?.full_name || pr.data?.name || '';
      } catch { /* open form anyway */ }
      return Pages.clinicNewPrescription(pid, name, vid || undefined, did || undefined);
    }
    return Pages.clinicPickPatient((p, n) => Pages.clinicNewPrescription(p, n));
  }
  const tabs = [['all', 'All'], ['active', 'Active'], ['pending', 'Pending'], ['partially_dispensed', 'Partial'], ['completed', 'Completed']];
  let requested = seg(0) || 'all';
  if (!tabs.some((t) => t[0] === requested)) requested = 'all';
  const canCreate = ERP.can('prescriptions.create');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Prescriptions',
      subtitle: 'Doctor orders and their dispensing status',
      actions: canCreate ? '<button class="btn btn-primary btn-sm" id="newRx"><i class="bi bi-plus-lg"></i> New prescription</button>' : '',
    })}
    ${canCreate ? `<div class="card-soft p-3 mb-3" id="rxQuickCard">
      <div class="row g-2 align-items-end">
        <div class="col-md-8">
          <label class="form-label mb-1" for="rxQuickPatient">Quick start — pick patient</label>
          <div class="lookup-row">
            <select id="rxQuickPatient" class="form-select lookup-skip" data-selection-sub="1"><option value=""></option></select>
            ${ERP.can('patients.create') ? `<button type="button" class="btn btn-outline-primary lookup-add" id="rxQuickPatAdd" data-lookup="patient" title="Register patient"><i class="bi bi-plus-lg"></i> New</button>` : ''}
          </div>
          <p class="small text-muted mb-0 mt-1">Same search as appointments — then add medicines in one step.</p>
        </div>
        <div class="col-md-4 d-flex gap-2">
          <button type="button" class="btn btn-primary flex-grow-1" id="rxQuickGo"><i class="bi bi-prescription"></i> Create prescription</button>
        </div>
      </div>
    </div>` : ''}
    ${UI.pills(tabs, requested, '#/prescriptions/')}
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <label class="form-label mb-0 small text-muted" for="rxPayFilter"><i class="bi bi-wallet2 me-1"></i>Payment</label>
      <select id="rxPayFilter" class="form-select form-select-sm lookup-skip" style="max-width:14rem">
        <option value="">All payments</option>
        <option value="paid">Paid</option>
        <option value="partial">Partial</option>
        <option value="unpaid">Unpaid</option>
        <option value="unbilled">No invoice yet</option>
      </select>
      <span class="small text-muted">Paid / Partial / Unpaid come from the sales invoice that carried the medicine</span>
    </div>
    <div class="table-shell"><table id="rxTable" class="table table-hover w-100"></table></div>`;
  const startRx = (pid, name) => Pages.clinicNewPrescription(pid, name);
  document.getElementById('newRx')?.addEventListener('click', () => Pages.clinicPickPatient(startRx));
  const quickSel = document.getElementById('rxQuickPatient');
  const quickGo = document.getElementById('rxQuickGo');
  const quickCard = document.getElementById('rxQuickCard');
  const initQuick = typeof Pages.clinicInitPatientPickSelect === 'function'
    ? Pages.clinicInitPatientPickSelect
    : (typeof clinicInitPatientPickSelect === 'function' ? clinicInitPatientPickSelect : null);
  const rxQuickPatientName = () => {
    if (window.jQuery && $(quickSel).data('select2')) {
      const d = $(quickSel).select2('data')?.[0];
      if (d?.text) return String(d.text).replace(/\s*·.*$/, '').trim();
    }
    const opt = quickSel?.selectedOptions?.[0];
    return opt ? String(opt.textContent || '').replace(/\s*·.*$/, '').trim() : '';
  };
  if (quickSel && quickGo && initQuick) {
    setTimeout(() => {
      initQuick(quickCard || quickSel.closest('.card-soft'), quickSel, { autoOpen: false, parent: quickCard || document.getElementById('page') });
      const syncGo = () => {
        quickGo.classList.toggle('btn-primary', !!quickSel.value);
        quickGo.classList.toggle('btn-outline-primary', !quickSel.value);
      };
      syncGo();
      quickSel.addEventListener('change', syncGo);
      if (window.jQuery) {
        $(quickSel).on('select2:select select2:clear', syncGo);
      }
      quickGo.addEventListener('click', () => {
        if (!quickSel.value) {
          Pages.clinicPickPatient(startRx);
          return;
        }
        startRx(quickSel.value, rxQuickPatientName());
      });
    }, 0);
  } else if (quickGo) {
    quickGo.addEventListener('click', () => Pages.clinicPickPatient(startRx));
  }
  const extra = {};
  if (requested === 'active') extra.range = 'active';
  else if (requested !== 'all') extra.status = requested;
  const rxTable = DT.server('#rxTable', {
    url: '/prescriptions',
    buttons: true,
    extra,
    columns: [
      { title: 'No', data: 'prescription_no', render: (v, _, r) => UI.idLink(v, { href: '#/prescriptions/view/' + r.id }) },
      { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
      { title: 'Doctor', data: 'doctor_name', render: (v) => UI.esc(v || '—') },
      { title: 'Date', data: 'prescription_date', render: (v) => UI.date(v) },
      { title: 'Items', data: 'item_count', className: 'text-end', render: (v) => UI.esc(v || 0) },
      { title: 'Dispensed', data: null, className: 'text-end', render: (_, __, r) => UI.qty(r.dispensed_qty) + ' / ' + UI.qty(r.total_qty) },
      { title: 'Dispensing', data: 'status', render: (v) => DT.statusBadge(v) },
      { title: 'Bill', data: 'sale_invoice_no', render: (v, _, r) => rxBillCell(r) },
      { title: 'Payment', data: 'sale_status', render: (v, _, r) => rxPaymentBadge(r) },
    ],
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open', href: '#/prescriptions/view/' + r.id },
      ERP.can('pharmacy.dispense') && ['pending', 'partially_dispensed'].includes(String(r.status)) ? { act: 'dispense', title: 'Dispense', href: '#/pharmacy/dispensing/' + r.id } : null,
    ].filter(Boolean)),
  });
  rxBindPaymentFilter(rxTable);
};

/** Filter the list by the money side of the sale (server-side ?payment=…). */
function rxBindPaymentFilter(table) {
  const sel = document.getElementById('rxPayFilter');
  if (!sel || !table || typeof table.setExtra !== 'function') return;
  sel.addEventListener('change', () => table.setExtra({ payment: sel.value || '' }));
}

async function clinicOpenRxSalesDraft(rxId, btn) {
  await UI.withBusy(btn, async () => {
    const res = await AppAPI.post('/prescriptions/' + rxId + '/sales-draft', {});
    const invId = res.data?.invoice_id;
    if (!invId) throw new Error('Invoice was not created');
    const openNote = String(res.data?.invoice?.notes || '').includes('open quantities start at 1');
    UI.toast(res.data?.reused
      ? 'Opening existing draft invoice'
      : (openNote
        ? 'Draft invoice ready — open quantities start at 1; set the real quantity in Sales'
        : 'Draft invoice ready — edit and post in Sales'));
    location.hash = '#/sales/invoices/' + invId;
  }, { busyText: 'Preparing invoice…' });
}

Pages.prescriptionView = async function (id) {
  let rx;
  try {
    rx = (await AppAPI.get('/prescriptions/' + id)).data;
  } catch (err) { UI.error(err); return; }
  const items = rx.items || [];
  const open = ['pending', 'partially_dispensed'].includes(String(rx.status));
  const bill = rx.billing || null;
  const billPaid = bill ? Number(bill.paid_amount || 0) : 0;
  const billTotal = bill ? Number(bill.total_amount || 0) : 0;
  const billBadge = !bill
    ? '<span class="text-muted">Not billed yet</span>'
    : (String(bill.status) === 'draft'
      ? DT.invoicePayStatusBadge('draft')
      : DT.invoicePayBadge({
        status: bill.status,
        total_amount: billTotal,
        paid_amount: billPaid,
        due_date: bill.due_date,
        invoice_date: bill.invoice_date,
      }));
  const kv = (label, value, icon) => `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Prescription ' + UI.esc(rx.prescription_no),
      subtitle: [rx.patient_name, rx.mrn, rx.doctor_name].filter(Boolean).join(' · '),
      back: '#/prescriptions',
      actions: [
        ERP.can('sales.invoice') && open ? '<button type="button" class="btn btn-sm btn-primary" id="rxSalesDraft"><i class="bi bi-receipt"></i> Sales draft invoice</button>' : '',
        ERP.can('pharmacy.dispense') && open ? `<a class="btn btn-sm btn-success" href="#/pharmacy/dispensing/${rx.id}"><i class="bi bi-capsule"></i> Pharmacy dispense</a>` : '',
        rx.draft_sales_invoice_id && ERP.can('sales.view')
          ? `<a class="btn btn-sm btn-outline-primary" href="#/sales/invoices/${rx.draft_sales_invoice_id}"><i class="bi bi-pencil-square"></i> Open draft invoice</a>` : '',
        ERP.can('prescriptions.create') && open ? '<button class="btn btn-sm btn-outline-danger" id="rxCancel"><i class="bi bi-x-circle"></i> Cancel</button>' : '',
      ].filter(Boolean).join(''),
    })}
    ${(rx.allergies || []).length ? `<div class="alert alert-warning d-flex align-items-center"><i class="bi bi-exclamation-triangle-fill me-2"></i>
      <div><strong>Allergies:</strong> ${(rx.allergies || []).map((a) => UI.esc(a.allergen) + ' (' + UI.esc(a.severity) + ')').join(', ')}</div></div>` : ''}
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0">Details</h6>${DT.statusBadge(rx.status)}
          </div>
          <div class="profile-grid">
            ${kv('Patient', UI.nameLink('#/patients/' + rx.patient_id, rx.patient_name, 'bi-person-vcard'), '')}
            ${kv('MRN', UI.esc(rx.mrn), 'bi-hash')}
            ${kv('Doctor', UI.esc(rx.doctor_name), 'bi-clipboard-pulse')}
            ${kv('Date', UI.date(rx.prescription_date), 'bi-calendar3')}
            ${kv('Visit', rx.visit_no ? UI.idLink(rx.visit_no, { href: '#/visits/' + rx.visit_id }) : '—', 'bi-heart-pulse')}
            ${kv('Payment', bill
    ? `${billBadge}<div class="small text-muted">${UI.idLink(bill.invoice_no, { href: '#/sales/invoices/' + bill.id })} · ${UI.money(billPaid)} of ${UI.money(billTotal)}</div>`
    : billBadge, 'bi-wallet2')}
            ${rx.draft_sales_invoice_id && ERP.can('sales.view')
    ? kv('Sales draft', UI.idLink('Open invoice', { href: '#/sales/invoices/' + rx.draft_sales_invoice_id }), 'bi-receipt') : ''}
          </div>
          ${ERP.can('sales.invoice') && open ? `<p class="small text-muted mt-3 mb-0">Use <strong>Sales draft invoice</strong> to copy the remaining medicines into a draft in Sales → Invoices (edit, then post). Open quantities start at 1 — set the real quantity before posting.</p>` : ''}
          ${rx.diagnosis || rx.visit_treatment_plan ? `<div class="rx-from-visit mt-3">
            ${rx.diagnosis ? `<div><span class="text-muted small">Working diagnosis</span><div>${UI.esc(rx.diagnosis)}</div></div>` : ''}
            ${rx.visit_treatment_plan ? `<div class="mt-2"><span class="text-muted small">Treatment plan</span><div>${UI.esc(rx.visit_treatment_plan)}</div></div>` : ''}
          </div>` : ''}
          ${rx.notes ? `<div class="mt-3"><span class="text-muted small">Notes</span><div>${UI.esc(rx.notes)}</div></div>` : ''}
        </div>
      </div>
      <div class="col-lg-8">
        <div class="card-soft p-4 mb-3">
          <h6 class="mb-3"><i class="bi bi-capsule me-2"></i>Medicines</h6>
          <div class="table-responsive">
            <table class="table table-sm mb-0">
              <thead><tr><th>Medicine</th><th class="text-end">Qty</th><th class="text-end">Dispensed</th><th>Dose</th><th>Route</th><th>Status</th></tr></thead>
              <tbody>${items.length ? items.map((i) => `<tr>
                <td>${UI.esc(i.product_name)}<div class="small text-muted">${UI.esc(i.sku || '')}</div></td>
                <td class="text-end">${UI.qty(i.quantity)}</td>
                <td class="text-end">${UI.qty(i.dispensed_quantity)}</td>
                <td>${UI.esc([i.dose, i.frequency, i.duration].filter(Boolean).join(' · ') || '—')}</td>
                <td>${UI.esc(i.route || '—')}</td>
                <td>${DT.statusBadge(i.status)}</td>
              </tr>`).join('') : '<tr><td colspan="6" class="text-muted text-center py-3">No items.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
        ${(rx.dispensings || []).length ? `<div class="card-soft p-4">
          <h6 class="mb-3"><i class="bi bi-clock-history me-2"></i>Dispensing history</h6>
          <div class="table-responsive">
            <table class="table table-sm mb-0">
              <thead><tr><th>No</th><th>Date</th><th class="text-end">Total</th><th>Status</th></tr></thead>
              <tbody>${rx.dispensings.map((d) => `<tr>
                <td>${UI.idLink(d.dispensing_no, { href: '#/pharmacy/bills/' + d.id })}</td>
                <td>${UI.date(d.dispensing_date)}</td>
                <td class="text-end">${UI.money(d.total_amount)}</td>
                <td>${DT.statusBadge(d.status)}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>` : ''}
      </div>
    </div>`;
  document.getElementById('rxSalesDraft')?.addEventListener('click', (e) => {
    clinicOpenRxSalesDraft(id, e.currentTarget).catch((err) => UI.error(err));
  });
  document.getElementById('rxCancel')?.addEventListener('click', async () => {
    const ok = await UI.confirmApi({ title: 'Cancel prescription?', text: 'It can only be cancelled before dispensing.', confirmText: 'Cancel it', danger: true, request: () => AppAPI.post('/prescriptions/' + id + '/cancel', {}), success: 'Prescription cancelled' });
    if (ok) ERP.route();
  });

  Pages.live({ events: ['*'], scope: { prescription_id: id } }, () => {
    Pages.liveReload(() => Pages.prescriptionView(id));
  });
};

// ================= PHARMACY (one module: queue → dispense → sales invoice) =================

function pharmacyFlowBanner(active) {
  const steps = [
    { key: 'rx', label: 'Prescriptions', href: '#/prescriptions' },
    { key: 'queue', label: 'Pharmacy queue', href: '#/pharmacy' },
    { key: 'dispense', label: 'Dispense', href: '#/pharmacy' },
    { key: 'sales', label: 'Sales invoices', href: '#/sales/invoices' },
  ];
  return `<div class="d-flex flex-wrap align-items-center gap-2 mb-3 small">
    <span class="text-muted me-1">Flow:</span>
    ${steps.map((s, i) => {
      const on = s.key === active;
      const sep = i ? '<i class="bi bi-chevron-right text-muted mx-1"></i>' : '';
      return `${sep}<a class="badge rounded-pill text-decoration-none ${on ? 'text-bg-primary' : 'text-bg-light border'}" href="${s.href}">${s.label}</a>`;
    }).join('')}
  </div>`;
}

function pharmacyTabs(active, rxId) {
  const tabs = [
    { key: 'queue', label: 'Queue', href: '#/pharmacy' },
    { key: 'dispense', label: rxId ? 'Dispense' : 'Dispense', href: rxId ? '#/pharmacy/dispensing/' + rxId : '#/pharmacy' },
    { key: 'bills', label: 'Bills & invoices', href: '#/pharmacy/bills' },
  ];
  return `<div class="page-tabs-wrap"><ul class="nav nav-tabs page-tabs" role="tablist">${tabs.map((t) =>
    `<li class="nav-item" role="presentation"><a class="nav-link ${active === t.key ? 'active' : ''}" href="${t.href}">${UI.esc(t.label)}</a></li>`
  ).join('')}</ul></div>`;
}

Pages.pharmacy = async function (parts) {
  if (parts[0] === 'dispensings') {
    const rest = parts[1] ? '/bills/' + parts[1] : '/bills';
    history.replaceState(null, '', location.pathname + location.search + '#/pharmacy' + rest);
    return Pages.pharmacy(parts[1] ? ['bills', parts[1]] : ['bills']);
  }
  if (parts[0] === 'dispensing' && parts[1]) return Pages.pharmacyHub('dispense', parts[1]);
  if (parts[0] === 'bills' && parts[1] && parts[2] === 'edit') return Pages.pharmacyHub('bills', null, parts[1], 'edit');
  if (parts[0] === 'bills' && parts[1]) return Pages.pharmacyHub('bills', null, parts[1]);
  if (parts[0] === 'bills') return Pages.pharmacyHub('bills');
  return Pages.pharmacyHub('queue');
};

Pages.pharmacyHub = async function (tab, rxId = null, billId = null, mode = null) {
  if (!ERP.can('pharmacy.view')) {
    document.getElementById('page').innerHTML = UI.alertHtml('You do not have access to the pharmacy.', 'danger');
    return;
  }
  const flowStep = tab === 'dispense' ? 'dispense' : (tab === 'bills' ? 'sales' : 'queue');
  const headActions = [
    ERP.can('prescriptions.view') ? '<a class="btn btn-sm btn-outline-secondary" href="#/prescriptions"><i class="bi bi-prescription"></i> Prescriptions</a>' : '',
    ERP.can('sales.view') ? '<a class="btn btn-sm btn-outline-primary" href="#/sales/invoices"><i class="bi bi-receipt"></i> All sales invoices</a>' : '',
  ].filter(Boolean).join(' ');
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Pharmacy',
      subtitle: 'Doctor prescription → dispense from stock → sales invoice (one pipeline)',
      actions: headActions,
    })}
    ${pharmacyFlowBanner(flowStep)}
    ${pharmacyTabs(tab, rxId)}
    <div id="pharmacyBody"></div>`;

  if (tab === 'dispense' && rxId) await Pages.pharmacyRenderDispense(rxId);
  else if (tab === 'bills' && billId && mode === 'edit') await Pages.pharmacyRenderBillEdit(billId);
  else if (tab === 'bills' && billId) await Pages.pharmacyRenderBill(billId);
  else if (tab === 'bills') Pages.pharmacyRenderBillsList();
  else Pages.pharmacyRenderQueue();
};

Pages.pharmacyRenderQueue = function () {
  const body = document.getElementById('pharmacyBody');
  if (!body) return;
  body.innerHTML = `<div class="table-shell"><table id="pharmQueue" class="table table-hover w-100"></table></div>`;
  DT.server('#pharmQueue', {
    url: '/pharmacy/queue',
    buttons: true,
    columns: [
      { title: 'Rx No', data: 'prescription_no', render: (v, _, r) => UI.idLink(v, { href: '#/pharmacy/dispensing/' + r.id }) },
      { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
      { title: 'MRN', data: 'mrn', render: (v) => UI.esc(v || '—') },
      { title: 'Doctor', data: 'doctor_name', render: (v) => UI.esc(v || '—') },
      { title: 'Date', data: 'prescription_date', render: (v) => UI.date(v) },
      { title: 'Open items', data: 'open_items', className: 'text-end', render: (v) => UI.esc(v || 0) },
      { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    ],
    rowActions: (r) => {
      const acts = [];
      if (ERP.can('pharmacy.dispense')) acts.push({ act: 'dispense', title: 'Dispense', label: 'Dispense', class: 'btn-success', icon: 'bi-capsule' });
      acts.push({ act: 'view', title: 'Rx detail', href: '#/prescriptions/view/' + r.id });
      return DT.rowActions(r, acts);
    },
  });
  setTimeout(() => {
    DT.on('#pharmQueue', {
      dispense(row) { location.hash = '#/pharmacy/dispensing/' + row.id; },
    });
  }, 60);
};

const RX_OPEN_QTY = 999999;

function rxDisplayQty(qty) {
  const n = Number(qty);
  if (n >= RX_OPEN_QTY - 1) return 'Open';
  return UI.qty(qty);
}

Pages.pharmacyRenderDispense = async function (rxId) {
  const body = document.getElementById('pharmacyBody');
  if (!body) return;
  let rx;
  try {
    rx = (await AppAPI.get('/pharmacy/prepare/' + rxId)).data;
  } catch (err) { body.innerHTML = UI.errorHtml(err); return; }
  const stores = ERP.storesFor(ERP.session?.context?.branch_id) || [];
  const storeId = ERP.session?.context?.location_id || (stores[0] && stores[0].id);
  const open = (rx.items || []).filter((i) => Number(i.remaining_quantity) > 0.0001);
  body.innerHTML = `
    <div class="card-soft p-3 mb-3">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <div class="fw-semibold">${UI.esc(rx.prescription_no)} · ${UI.esc(rx.patient_name || '')}</div>
          <div class="small text-muted">${UI.esc([rx.mrn, rx.doctor_name].filter(Boolean).join(' · '))}</div>
        </div>
        <a class="btn btn-sm btn-outline-secondary" href="#/prescriptions/view/${rx.id}"><i class="bi bi-file-earmark-text"></i> Rx detail</a>
      </div>
    </div>
    ${(rx.allergies || []).length ? `<div class="alert alert-warning d-flex align-items-center"><i class="bi bi-exclamation-triangle-fill me-2"></i>
      <div><strong>Allergies:</strong> ${(rx.allergies || []).map((a) => UI.esc(a.allergen)).join(', ')}</div></div>` : ''}
    <div class="row g-3 mb-3">
      <div class="col-md-6"><label class="form-label">Pharmacy store</label>
        <select id="dispStore" class="form-select lookup-skip">${stores.map((s) => `<option value="${s.id}" ${String(s.id) === String(storeId) ? 'selected' : ''}>${UI.esc(s.name)}</option>`).join('')}</select></div>
      <div class="col-md-6 d-flex align-items-end"><div class="form-text">Stock leaves the store here; payment is recorded on <strong>Sales → Invoices</strong> after posting.</div></div>
    </div>
    <div class="card-soft p-0">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0" id="dispTable">
          <thead><tr><th>Medicine</th><th class="text-end">Rx qty</th><th class="text-end">Given</th><th class="text-end">Left</th><th class="text-end">In stock</th><th style="width:130px">Give now</th><th>Batch (FEFO)</th></tr></thead>
          <tbody>
            ${open.length ? open.map((i) => {
              const batches = i.batches || [];
              const avail = Number(i.available_quantity || 0);
              const rxQty = Number(i.quantity || 0);
              const openLine = rxQty >= RX_OPEN_QTY - 1;
              const rem = openLine ? avail : Number(i.remaining_quantity || 0);
              const low = !openLine && avail < rem;
              const noStock = avail <= 0.0001;
              const maxGive = noStock ? 0 : (openLine ? avail : Math.min(rem, avail));
              const giveVal = noStock ? 0 : maxGive;
              return `<tr data-item="${i.id}" data-avail="${avail}" data-open="${openLine ? '1' : ''}">
                <td>${UI.esc(i.product_name)}<div class="small text-muted">${UI.esc(i.sku || '')}</div></td>
                <td class="text-end">${rxDisplayQty(i.quantity)}</td>
                <td class="text-end">${UI.qty(i.dispensed_quantity)}</td>
                <td class="text-end fw-semibold">${openLine ? rxDisplayQty(i.remaining_quantity) : UI.qty(i.remaining_quantity)}</td>
                <td class="text-end ${low || noStock ? 'text-danger fw-semibold' : 'text-success fw-semibold'}">${UI.qty(i.available_quantity)}</td>
                <td><input data-give class="form-control form-control-sm text-end" type="number" min="0" step="any" max="${maxGive}" value="${giveVal}" ${noStock ? 'disabled title="Out of stock — cannot dispense"' : ''}></td>
                <td>${batches.length ? `<select data-batch class="form-select form-select-sm lookup-skip">
                  <option value="">FEFO (auto)</option>
                  ${batches.map((b) => `<option value="${b.batch_id || ''}">${UI.esc(b.batch_no || 'No batch')} · exp ${b.expiry_date ? UI.date(b.expiry_date) : '—'} · ${UI.qty(b.available_quantity)}</option>`).join('')}
                </select>` : '<span class="text-muted small">No stock</span>'}</td>
              </tr>`;
            }).join('') : '<tr><td colspan="7" class="text-muted text-center py-3">All items on this Rx are already dispensed.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div class="d-flex justify-content-end gap-2 mt-3">
      <a class="btn btn-outline-secondary" href="#/pharmacy">Queue</a>
      <button class="btn btn-success" id="doDispense" ${open.length ? '' : 'disabled'}><i class="bi bi-capsule me-1"></i>Dispense & create invoice</button>
    </div>`;
  UI.bindLookups(body);

  document.getElementById('doDispense')?.addEventListener('click', async (e) => {
    const lines = [];
    let stockBlock = null;
    document.querySelectorAll('#dispTable tr[data-item]').forEach((tr) => {
      const avail = Number(tr.dataset.avail || 0);
      const qty = UI.readInputNumber(tr.querySelector('[data-give]'), 0);
      if (qty <= 0) return;
      if (qty > avail + 0.0001) {
        stockBlock = stockBlock || 'Dispense quantity exceeds available stock on one or more lines.';
        return;
      }
      if (avail <= 0.0001) {
        stockBlock = stockBlock || 'Cannot dispense medicines that are out of stock.';
        return;
      }
      const batchSel = tr.querySelector('[data-batch]');
      lines.push({
        prescription_item_id: tr.dataset.item,
        quantity: qty,
        batch_id: batchSel && batchSel.value ? batchSel.value : undefined,
      });
    });
    if (stockBlock) { UI.toast(stockBlock, 'danger'); return; }
    if (!lines.length) { UI.toast('Enter a quantity to dispense (in-stock lines only)', 'warning'); return; }
    await UI.withBusy(e.currentTarget, async () => {
      const res = await AppAPI.post('/pharmacy/dispense/' + rxId, {
        location_id: document.getElementById('dispStore').value,
        items: lines,
      });
      const bill = res.data || {};
      const inv = bill.sales_invoice_id;
      UI.toast('Dispensed' + (inv ? ' — invoice created' : ''));
      if (inv && window.Swal) {
        await Swal.fire({
          ...UI.swalBase(),
          icon: 'success',
          title: 'Medicines dispensed',
          html: `<p class="mb-2">Prescription ${UI.esc(rx.prescription_no)} updated.</p>
            ${inv ? `<p class="mb-0"><a href="#/sales/invoices/${inv}">Open sales invoice</a> · <a href="#/pharmacy/bills/${bill.id}">Pharmacy bill</a></p>` : ''}`,
        });
      }
      location.hash = bill.id ? '#/pharmacy/bills/' + bill.id : '#/pharmacy/bills';
      ERP.route();
    });
  });
};

Pages.pharmacyRenderBillsList = function () {
  const body = document.getElementById('pharmacyBody');
  if (!body) return;
  body.innerHTML = `<p class="small text-muted mb-2">Each row is a dispense event; paid amounts appear on <a href="#/sales/invoices">Sales → Invoices</a>.</p>
    <div class="table-shell"><table id="dispHistory" class="table table-hover w-100"></table></div>`;
  DT.server('#dispHistory', {
    url: '/pharmacy/dispensings',
    buttons: true,
    columns: [
      { title: 'No', data: 'dispensing_no', render: (v, _, r) => UI.idLink(v, { href: '#/pharmacy/bills/' + r.id }) },
      { title: 'Date', data: 'dispensing_date', render: (v) => UI.date(v) },
      { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
      { title: 'Rx', data: 'prescription_no', render: (v, _, r) => UI.idLink(v, { href: '#/pharmacy/dispensing/' + r.prescription_id }) },
      { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
      { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    ],
    rowActions: (r) => DT.rowActions(r, [
      { act: 'view', title: 'Open', href: '#/pharmacy/bills/' + r.id },
      { act: 'dispense', title: 'Continue Rx', href: '#/pharmacy/dispensing/' + r.prescription_id, icon: 'bi-capsule' },
    ]),
  });
};

Pages.pharmacyRenderBill = async function (id) {
  const body = document.getElementById('pharmacyBody');
  if (!body) return;
  let d;
  try {
    d = (await AppAPI.get('/pharmacy/dispensings/' + id)).data;
  } catch (err) { body.innerHTML = UI.errorHtml(err); return; }
  const kv = (label, value) => `<div class="col-6 col-md-4"><span class="text-muted small d-block">${label}</span><strong>${value || '—'}</strong></div>`;
  body.innerHTML = `
    <div class="d-flex flex-wrap gap-2 mb-3">
      <a class="btn btn-sm btn-outline-secondary" href="#/pharmacy/bills"><i class="bi bi-arrow-left"></i> All bills</a>
      ${d.sales_invoice_id ? `<a class="btn btn-sm btn-primary" href="#/sales/invoices/${d.sales_invoice_id}"><i class="bi bi-receipt"></i> Sales invoice</a>` : ''}
      ${d.can_edit
        ? `<a class="btn btn-sm btn-outline-primary" href="#/pharmacy/bills/${d.id}/edit"><i class="bi bi-pencil-square"></i> Correct this bill</a>`
        : `<span class="btn btn-sm btn-outline-secondary disabled" title="${UI.esc(d.edit_blocked_reason || 'This bill cannot be edited')}"><i class="bi bi-lock"></i> ${UI.esc(d.edit_blocked_reason || 'Locked')}</span>`}
      <a class="btn btn-sm btn-outline-success" href="#/pharmacy/dispensing/${d.prescription_id}"><i class="bi bi-capsule"></i> Dispense more</a>
    </div>
    <div class="card-soft p-4 mb-3">
      <div class="row g-3">
        ${kv('Bill no', UI.esc(d.dispensing_no))}
        ${kv('Date', UI.date(d.dispensing_date))}
        ${kv('Total', UI.money(d.total_amount))}
        ${kv('Patient', UI.nameLink('#/patients/' + d.patient_id, d.patient_name, 'bi-person-vcard'))}
        ${kv('Prescription', UI.idLink(d.prescription_no, { href: '#/pharmacy/dispensing/' + d.prescription_id }))}
        ${kv('By', UI.esc(d.dispensed_by_name))}
      </div>
    </div>
    <div class="card-soft p-0">
      <div class="table-responsive">
        <table class="table table-sm mb-0">
          <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th class="text-end">Qty</th><th class="text-end">Price</th><th class="text-end">Line</th></tr></thead>
          <tbody>${(d.items || []).length ? d.items.map((i) => `<tr>
            <td>${UI.esc(i.product_name)}</td>
            <td>${UI.esc(i.batch_no || '—')}</td>
            <td>${i.expiry_date ? UI.date(i.expiry_date) : '—'}</td>
            <td class="text-end">${UI.qty(i.quantity)}</td>
            <td class="text-end">${UI.money(i.unit_price)}</td>
            <td class="text-end">${UI.money(i.line_total)}</td>
          </tr>`).join('') : '<tr><td colspan="6" class="text-muted text-center py-3">No items.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
};

/**
 * Correct an existing pharmacy bill.
 *
 * The bill and its sales invoice are reused: the stock this bill took is put
 * back, the corrected quantity is issued again, and the same invoice is
 * re-priced. Correcting must never leave two bills for one dispense.
 */
Pages.pharmacyRenderBillEdit = async function (id) {
  const body = document.getElementById('pharmacyBody');
  if (!body) return;
  let data;
  try {
    data = (await AppAPI.get('/pharmacy/dispensings/' + id + '/edit')).data;
  } catch (err) { body.innerHTML = UI.errorHtml(err); return; }
  const bill = data.dispensing || {};
  const rx = data.prescription || {};
  if (!data.can_edit) {
    body.innerHTML = `
      <div class="d-flex flex-wrap gap-2 mb-3">
        <a class="btn btn-sm btn-outline-secondary" href="#/pharmacy/bills/${bill.id}"><i class="bi bi-arrow-left"></i> Back to bill</a>
      </div>
      ${UI.alertHtml(UI.esc(data.edit_blocked_reason || 'This bill can no longer be corrected.'), 'warning')}
      <p class="small text-muted mb-0">Paid bills are corrected in <a href="#/sales/invoices/${bill.sales_invoice_id || ''}">Sales → Invoices</a> (reverse the payment first). To take the medicines back entirely, use a sales return.</p>`;
    return;
  }
  const stores = ERP.storesFor(ERP.session?.context?.branch_id) || [];
  const storeId = data.location_id || bill.location_id;
  const items = data.items || [];
  body.innerHTML = `
    <div class="card-soft p-3 mb-3">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <div class="fw-semibold">${UI.esc(bill.dispensing_no)} · ${UI.esc(rx.patient_name || '')}</div>
          <div class="small text-muted">${UI.esc([rx.prescription_no, rx.mrn, rx.doctor_name].filter(Boolean).join(' · '))}</div>
        </div>
        <a class="btn btn-sm btn-outline-secondary" href="#/pharmacy/bills/${bill.id}"><i class="bi bi-arrow-left"></i> Back to bill</a>
      </div>
    </div>
    <div class="alert alert-info d-flex align-items-start">
      <i class="bi bi-info-circle-fill me-2 mt-1"></i>
      <div class="small">This keeps <strong>${UI.esc(bill.dispensing_no)}</strong>${bill.invoice_no ? ` and sales invoice <strong>${UI.esc(bill.invoice_no)}</strong>` : ''} — the stock is put back first, then the corrected quantity is issued and the same invoice is re-priced. No second bill is created.</div>
    </div>
    <div class="row g-3 mb-3">
      <div class="col-md-6"><label class="form-label" for="editDispStore">Pharmacy store</label>
        <select id="editDispStore" class="form-select lookup-skip">${stores.map((s) => `<option value="${s.id}" ${String(s.id) === String(storeId) ? 'selected' : ''}>${UI.esc(s.name)}</option>`).join('')}</select></div>
      <div class="col-md-6"><label class="form-label" for="editDispNotes">Notes</label>
        <input id="editDispNotes" class="form-control" maxlength="255" value="${UI.esc(bill.notes || '')}" placeholder="Reason for the correction"></div>
    </div>`;

  body.insertAdjacentHTML('beforeend', `
    <div class="card-soft p-0">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0" id="editDispTable">
          <thead><tr><th>Medicine</th><th class="text-end">Rx qty</th><th class="text-end">On this bill</th><th class="text-end">Other bills</th><th class="text-end">Max now</th><th class="text-end">In stock</th><th style="width:130px">Give</th><th>Batch</th></tr></thead>
          <tbody>
            ${items.length ? items.map((i) => {
              const avail = Number(i.available_quantity || 0);
              const maxNow = Math.min(Number(i.max_quantity || 0), avail);
              const noStock = avail <= 0.0001;
              const given = Number(i.given_quantity || 0);
              const val = noStock ? 0 : Math.min(given, maxNow);
              const batches = i.batches || [];
              return `<tr data-item="${i.prescription_item_id}" data-avail="${avail}" data-max="${i.max_quantity || 0}">
                <td>${UI.esc(i.product_name)}<div class="small text-muted">${UI.esc(i.sku || '')}</div></td>
                <td class="text-end">${UI.qty(i.prescribed_quantity)}</td>
                <td class="text-end fw-semibold">${UI.qty(given)}</td>
                <td class="text-end">${UI.qty(i.other_bills_quantity)}</td>
                <td class="text-end">${UI.qty(maxNow)}</td>
                <td class="text-end ${noStock ? 'text-danger fw-semibold' : 'text-success fw-semibold'}">${UI.qty(avail)}</td>
                <td><input data-give class="form-control form-control-sm text-end" type="number" min="0" step="any" max="${maxNow}" value="${val}" ${noStock && given <= 0.0001 ? 'disabled title="Out of stock — cannot issue"' : ''}></td>
                <td>${batches.length ? `<select data-batch class="form-select form-select-sm lookup-skip">
                  <option value="">FEFO (auto)</option>
                  ${batches.map((b) => `<option value="${b.batch_id || ''}">${UI.esc(b.batch_no || 'No batch')} · exp ${b.expiry_date ? UI.date(b.expiry_date) : '—'} · ${UI.qty(b.available_quantity)}</option>`).join('')}
                </select>` : '<span class="text-muted small">No stock</span>'}</td>
              </tr>`;
            }).join('') : '<tr><td colspan="8" class="text-muted text-center py-3">This bill has no lines.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div class="d-flex justify-content-end gap-2 mt-3">
      <a class="btn btn-outline-secondary" href="#/pharmacy/bills/${bill.id}">Cancel</a>
      <button class="btn btn-primary" id="saveDispense" ${items.length ? '' : 'disabled'}><i class="bi bi-check2-circle me-1"></i>Save correction</button>
    </div>`);
  UI.bindLookups(body);


  document.getElementById('saveDispense')?.addEventListener('click', async (e) => {
    const lines = [];
    let problem = null;
    document.querySelectorAll('#editDispTable tr[data-item]').forEach((tr) => {
      const avail = Number(tr.dataset.avail || 0);
      const maxNow = Number(tr.dataset.max || 0);
      const qty = UI.readInputNumber(tr.querySelector('[data-give]'), 0);
      if (qty <= 0) return;
      if (qty > avail + 0.0001) { problem = problem || 'A line is more than the stock available.'; return; }
      if (qty > maxNow + 0.0001) { problem = problem || 'A line is more than the prescription still allows.'; return; }
      const batchSel = tr.querySelector('[data-batch]');
      lines.push({
        prescription_item_id: tr.dataset.item,
        quantity: qty,
        batch_id: batchSel && batchSel.value ? batchSel.value : undefined,
      });
    });
    if (problem) { UI.toast(problem, 'danger'); return; }
    if (!lines.length) { UI.toast('Enter the corrected quantity — to take the bill away entirely, reverse it in Sales.', 'warning'); return; }
    await UI.withBusy(e.currentTarget, async () => {
      const res = await AppAPI.put('/pharmacy/dispensings/' + id, {
        location_id: document.getElementById('editDispStore').value,
        notes: document.getElementById('editDispNotes').value,
        items: lines,
      });
      const out = res.data || {};
      UI.toast(res.message || 'Dispensing updated');
      if (window.Swal) {
        await Swal.fire({
          ...UI.swalBase(),
          icon: 'success',
          title: 'Bill corrected',
          html: `<p class="mb-2">${UI.esc(out.dispensing_no || bill.dispensing_no)} now totals <strong>${UI.money(out.total_amount)}</strong>.</p>
            ${out.sales_invoice_id ? `<p class="mb-0"><a href="#/sales/invoices/${out.sales_invoice_id}">Open the same sales invoice</a></p>` : ''}`,
        });
      }
      location.hash = '#/pharmacy/bills/' + id;
      ERP.route();
    });
  });
};

