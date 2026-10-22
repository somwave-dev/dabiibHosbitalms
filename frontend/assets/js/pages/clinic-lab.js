/**
 * Clinic part 3: Laboratory — test catalog, orders, sample collection,
 * processing and results. Loaded after clinic-pharmacy.js.
 */

/**
 * Medical pictograms for the catalogue. Categories are free-text, so the icon
 * is matched by keyword and every unknown name still gets a sensible default —
 * a laboratory grid reads much faster with an icon per discipline.
 */
const LAB_CAT_ICONS = [
  [/haem|hemat|blood count|cbc|coagul/i, 'bi-droplet-fill'],
  [/biochem|chemistr|metabol|enzym|electrolyt/i, 'bi-eyedropper'],
  [/micro|culture|bacteri|infect|stain/i, 'bi-virus2'],
  [/molecul|pcr|genet|dna/i, 'bi-dna'],
  [/serolog|immun|antibod|allerg/i, 'bi-shield-plus'],
  [/urine|urinal|renal|kidney/i, 'bi-droplet-half'],
  [/hormon|endocrin|thyroid/i, 'bi-activity'],
  [/cardiac|heart|lipid|cholesterol/i, 'bi-heart-pulse'],
  [/liver|hepat|gastro|stool|parasit|fecal/i, 'bi-bug'],
  [/histo|pathol|cytolog|biops|tissue/i, 'bi-clipboard2-pulse'],
  [/vitamin|mineral|nutrient/i, 'bi-capsule'],
  [/imaging|radiol|x-ray|ultrasound/i, 'bi-radioactive'],
];

/** Icon for a category name ("Haematology" → a blood drop). */
function labCatIcon(name) {
  const hit = LAB_CAT_ICONS.find(([re]) => re.test(String(name || '')));
  return hit ? hit[1] : 'bi-clipboard2-pulse';
}

/** Icon for one test: the specimen wins, the category is the fallback. */
function labTestIcon(test) {
  const specimen = String(test?.specimen || '');
  if (/urine/i.test(specimen)) return 'bi-droplet-half';
  if (/stool|swab|sputum|wound/i.test(specimen)) return 'bi-virus2';
  if (/blood|serum|plasma/i.test(specimen)) return 'bi-droplet-fill';
  if (/tissue|biopsy/i.test(specimen)) return 'bi-clipboard2-pulse';
  return labCatIcon(test?.category_name);
}

function labTestMetaLine(t) {
  return [t.code, t.specimen, t.reference_range ? `N: ${t.reference_range}` : '']
    .filter(Boolean).join(' · ');
}

/** Column cells for catalogue / new-order grid rows. */
function labPickGridCells(t) {
  const refRaw = String(t.reference_range || '').trim();
  let ref = refRaw || '—';
  if (ref !== '—' && !/^n:/i.test(ref)) ref = 'N: ' + refRaw;
  return {
    code: String(t.code || '').trim() || '—',
    specimen: String(t.specimen || '').trim() || '—',
    ref,
    unit: String(t.unit || t.result_unit || '').trim() || '—',
  };
}

function labPickColumnHeadHtml(opts = {}) {
  const last = opts.actions
    ? '<span class="lab-pick-actions-head">Actions</span>'
    : '<span class="lab-pick-check"></span>';
  return `<div class="lab-pick-row lab-pick-row-grid lab-pick-row-head${opts.actions ? ' lab-pick-row-grid--actions' : ''}" aria-hidden="true">
    <span class="lab-pick-ico"></span>
    <span class="lab-pick-name">Test</span>
    <span class="lab-pick-col lab-pick-code">Code</span>
    <span class="lab-pick-col lab-pick-spec">Specimen</span>
    <span class="lab-pick-col">Normal range</span>
    <span class="lab-pick-col lab-pick-unit">Unit</span>
    <span class="lab-pick-price">Price</span>
    ${last}
  </div>`;
}

/** Filter catalogue rows by the search box. */
function labFilterTests(allTests, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return allTests.slice();
  return allTests.filter((t) => [t.name, t.code, t.category_name, t.specimen, t.unit]
    .filter(Boolean).join(' ').toLowerCase().includes(q));
}

/**
 * Every lab category from settings, each with its tests as a row list
 * (same layout as the new-order picker).
 */
function labGroupTestsByCategory(allTests, categories, query) {
  const rows = labFilterTests(allTests, query);
  const buckets = new Map();
  rows.forEach((t) => {
    const key = t.category_id ? String(t.category_id) : '__none__';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(t);
  });
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
  const out = [];
  (categories || []).slice().sort(byName).forEach((c) => {
    const list = buckets.get(String(c.id));
    if (!list?.length) return;
    out.push({ id: c.id, name: c.name, tests: list.sort(byName) });
    buckets.delete(String(c.id));
  });
  buckets.forEach((list, key) => {
    if (!list.length) return;
    const name = key === '__none__' ? 'Uncategorized' : (list[0].category_name || 'Other');
    out.push({ id: key === '__none__' ? null : key, name, tests: list.sort(byName) });
  });
  return out;
}

/**
 * Category sections for the picker.
 *
 * `layout: 'grid'` (default) renders each test as a compact card in a responsive
 * grid — roughly 4–5 across on a desktop modal, 2–3 on a tablet, 1–2 on a phone
 * — while the category header stays its own row. `layout: 'rows'` keeps the
 * aligned table-like row (used where a column head is meaningful).
 */
function labRenderCategorySections(groups, renderRow, sectionOpts = {}) {
  const layout = sectionOpts.layout || 'grid';
  const head = layout === 'rows'
    ? labPickColumnHeadHtml({ actions: !!sectionOpts.actionsHead })
    : '';
  const bodyCls = layout === 'grid' ? 'lab-cat-body lab-test-grid' : 'lab-cat-body lab-pick-list';
  return groups.map((g) => `
      <div class="lab-cat" data-category="${UI.esc(g.name)}" data-category-id="${UI.esc(String(g.id ?? ''))}">
        <div class="lab-cat-head" data-cat-toggle role="button" tabindex="0" aria-expanded="true">
          <span class="lab-pick-ico lab-cat-ico-lg"><i class="bi ${labCatIcon(g.name)}"></i></span>
          <span class="lab-cat-title">${UI.esc(g.name)}</span>
          <span class="lab-cat-sel"></span>
          <span class="lab-cat-count">${g.tests.length} ${g.tests.length === 1 ? 'test' : 'tests'}</span>
          <span class="lab-cat-toggle" aria-hidden="true"><i class="bi bi-chevron-up"></i></span>
        </div>
        <div class="${bodyCls}">${head}${g.tests.map(renderRow).join('')}</div>
      </div>`).join('');
}

/**
 * Units a laboratory reports in. One list for both ends of the flow: the test
 * form and the result form offer the same picklist, so results stay comparable
 * between orders. A unit already saved on a row is always kept selectable.
 */
const LAB_UNITS = [
  'mg/dL', 'mmol/L', 'µmol/L', 'g/dL', 'g/L', 'mg/L', 'ng/mL', 'pg/mL',
  'IU/L', 'U/L', 'mEq/L', 'x10^9/L', '10^3/µL', '10^6/µL', 'cells/µL', '%', 'sec',
];

/** Offline / first-paint fallback; the live list comes from /lab-specimens. */
const LAB_SPECIMENS = [
  'Whole Blood', 'Serum', 'Plasma', 'Urine', 'Stool', 'Swab', 'Sputum', 'CSF', 'Tissue', 'Other',
];

/** Names from API rows (or plain strings), de-duplicated case-insensitively. */
function labCatalogOptionNames(rows) {
  const out = [];
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const name = String(typeof row === 'string' ? row : (row && row.name) || '').trim();
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push(name);
  });
  return out;
}

/**
 * <option> list for a specimen/unit select. The value is the name itself (the
 * lab test stores text, not an id), and the value already on the row is kept
 * selectable even when the catalogue does not know it yet — a historical test
 * never silently changes its specimen just because the form was opened.
 */
function labCatalogOptionsHtml(names, current, emptyLabel) {
  const list = [];
  const seen = new Set();
  (Array.isArray(names) ? names : []).forEach((name) => {
    const n = String(name || '').trim();
    if (!n || seen.has(n.toLowerCase())) return;
    seen.add(n.toLowerCase());
    list.push(n);
  });
  const cur = String(current || '').trim();
  if (cur && !list.includes(cur)) list.push(cur);
  return '<option value="">' + UI.esc(emptyLabel) + '</option>' + list.map((n) => (
    `<option value="${UI.esc(n)}"${n === cur ? ' selected' : ''}>${UI.esc(n)}</option>`
  )).join('');
}

/** <option> list for a unit select — DB options, or the built-in fallback. */
function labUnitOptions(current, units) {
  return labCatalogOptionsHtml(
    Array.isArray(units) && units.length ? units : LAB_UNITS,
    current,
    'Select Unit Type'
  );
}

/** One selectable category card for the lab test form. */
function labCategoryCardHtml(cat, currentId) {
  const id = cat && cat.id != null ? String(cat.id) : '';
  const name = cat ? String(cat.name || '') : 'Uncategorized';
  const on = String(currentId == null ? '' : currentId) === id;
  return `<button type="button" class="lab-cat-card${on ? ' is-on' : ''}"
    data-cat-id="${UI.esc(id)}" role="radio" aria-checked="${on ? 'true' : 'false'}">
    <span class="lab-cat-card-ico"><i class="bi ${cat ? labCatIcon(name) : 'bi-inbox'}"></i></span>
    <span class="lab-cat-card-name">${UI.esc(name)}</span>
    <span class="lab-cat-card-check" aria-hidden="true"><i class="bi bi-check-lg"></i></span>
  </button>`;
}

/** Card grid contents: Uncategorized first, then every real category. */
function labCategoryCardsHtml(categories, currentId) {
  const rows = Array.isArray(categories) ? categories : [];
  return labCategoryCardHtml(null, currentId)
    + rows.map((c) => labCategoryCardHtml(c, currentId)).join('');
}

/** Inline “add a new specimen / unit” panel; it never submits the test form. */
function labOptionAddPanel(kind, label, maxLength) {
  const cap = kind === 'unit' ? 'Unit' : 'Specimen';
  return `<div class="lab-opt-panel" id="lab${cap}AddPanel" hidden>
    <div class="lab-opt-panel-head">
      <span><i class="bi bi-plus-circle"></i> New ${UI.esc(label)}</span>
      <button type="button" class="btn-close btn-close-sm" id="lab${cap}Cancel" aria-label="Cancel"></button>
    </div>
    <div class="input-group input-group-sm">
      <input id="lab${cap}NewName" class="form-control" maxlength="${maxLength}" autocomplete="off"
        placeholder="${UI.esc(label)} name" aria-label="New ${UI.esc(label)} name">
      <button type="button" class="btn btn-primary" id="lab${cap}Save">Save</button>
    </div>
    <div class="lab-form-hint text-danger" id="lab${cap}Error" hidden></div>
  </div>`;
}

/** Numeric reference such as `70 – 110`, `< 5`, `> 40`. */
function labParseNumericRange(ref) {
  const s = String(ref || '').replace(/,/g, '').trim();
  let m = s.match(/([\d.]+)\s*[-–—]\s*([\d.]+)/);
  if (m) return { min: parseFloat(m[1]), max: parseFloat(m[2]) };
  m = s.match(/^<\s*([\d.]+)/);
  if (m) return { max: parseFloat(m[1]) };
  m = s.match(/^>\s*([\d.]+)/);
  if (m) return { min: parseFloat(m[1]) };
  return null;
}

/** Qualitative (pos/neg) vs numeric vs free text — driven by catalogue reference + unit from DB. */
function labResultKind(item) {
  const ref = String(item?.reference_range || '').trim();
  const refLower = ref.toLowerCase();
  const unit = String(item?.result_unit || '').trim().toLowerCase();
  const name = String(item?.test_name || item?.name || '').trim();
  // A CBC is a panel of parameters, not one measured value: give it the
  // free-text report field instead of forcing one number through the single
  // value/unit/reference columns the schema has today.
  if (/\bCBC\b|complete blood count/i.test(name)) return 'freeform';
  if (/^see\s+report$/i.test(ref) || refLower === 'report' || refLower === 'refer to report' || refLower === 'n/a') {
    return 'freeform';
  }
  if (labParseNumericRange(ref)) return 'numeric';
  if (/positive|negative|reactive|non-?reactive|present|absent|detected|normal|abnormal|growth|pathogen|no growth/i.test(ref)) {
    return 'qualitative';
  }
  if ((unit === 'test' || unit === 'panel') && ref && !labParseNumericRange(ref)) return 'freeform';
  if (ref && !/\d/.test(ref)) return 'freeform';
  return 'numeric';
}

function labQualChoices(item) {
  const ref = String(item?.reference_range || '').toLowerCase();
  if (/no growth|no pathogen/i.test(ref)) return ['No growth', 'Growth', 'Contaminated'];
  if (/negative/.test(ref) && /positive/.test(ref)) return ['Negative', 'Positive'];
  if (/negative|no pathogen/i.test(ref)) return ['Negative', 'Positive', 'Invalid'];
  if (/normal/.test(ref) && /abnormal/.test(ref)) return ['Normal', 'Abnormal'];
  if (/normal panel|normal test|normal panel/i.test(ref)) return ['Normal', 'Abnormal'];
  if (/reactive/.test(ref)) return ['Reactive', 'Non-reactive'];
  return ['Negative', 'Positive'];
}

function labValidateResultValue(raw, item) {
  const v = String(raw || '').trim();
  if (!v) throw new Error('Enter the result value');
  if (labResultKind(item) === 'numeric') {
    const n = parseFloat(v.replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(n)) throw new Error('Enter a numeric result');
    // A result outside the reference range is a clinical finding, not an input
    // error: it must be saved and flagged, never rejected by the entry form.
    return String(n);
  }
  return v;
}

function labResultMetaBlock(item) {
  const unit = String(item.result_unit || '').trim() || '—';
  const ref = String(item.reference_range || '').trim() || '—';
  return `<div class="lab-result-meta small text-muted mb-2">
    <span class="me-3"><i class="bi bi-rulers me-1"></i>Unit: <strong class="text-body">${UI.esc(unit)}</strong></span>
    <span><i class="bi bi-bullseye me-1"></i>Reference: <strong class="text-body">${UI.esc(ref)}</strong></span>
  </div>`;
}

function labResultValueFieldHtml(item, prefix = 'labRes') {
  const kind = labResultKind(item);
  if (kind === 'qualitative') {
    const choices = labQualChoices(item);
    return `<div class="lab-qual-section">
      <div class="small text-muted mb-1">Result (select one)</div>
      <div class="lab-qual-pick btn-group flex-wrap" role="group" aria-label="Result value">
        ${choices.map((c, idx) => `
          <input type="radio" class="btn-check" name="${prefix}_${item.id}" id="${prefix}_${item.id}_${idx}" value="${UI.esc(c)}">
          <label class="btn btn-outline-secondary btn-sm" for="${prefix}_${item.id}_${idx}">${UI.esc(c)}</label>`).join('')}
      </div></div>`;
  }
  if (kind === 'freeform') {
    return `<div>
      <label class="form-label">Result / report text</label>
      <textarea class="form-control lab-res-value" rows="3" placeholder="Enter values or summary (e.g. panel results)"></textarea>
    </div>`;
  }
  return `<div>
    <label class="form-label">Result value</label>
    <input type="text" class="form-control lab-res-value" inputmode="decimal" placeholder="Enter measured value" autofocus>
  </div>`;
}

function labReadResultValue(scopeEl, item, prefix = 'labRes') {
  if (labResultKind(item) === 'qualitative') {
    const picked = scopeEl.querySelector(`input[name="${prefix}_${item.id}"]:checked`);
    return picked ? picked.value : '';
  }
  const el = scopeEl.querySelector('.lab-res-value');
  return el ? String(el.value || '').trim() : '';
}

function labResultPayload(scopeEl, item, prefix = 'labRes') {
  return {
    result_value: labValidateResultValue(labReadResultValue(scopeEl, item, prefix), item),
    result_unit: item.result_unit || undefined,
    reference_range: item.reference_range || undefined,
    result_notes: scopeEl.querySelector('.lab-res-notes')?.value?.trim() || '',
  };
}

/** A doctor login may only pick the patients they ordered for / consulted. */
function labDoctorScope() {
  const roles = ERP.session?.roles || [];
  const isDoctor = roles.some((r) => /doctor/i.test(String(r?.code || r?.name || '')));
  return isDoctor && !ERP.can('*');
}

/**
 * New lab order — one large two-column modal: the working area (patient,
 * test catalogue, notes) on the left, a live order summary on the right.
 *
 * Nothing about the data flow changed: tests come from GET /lab-tests, the
 * patient from GET /patients, and the payload is still
 * POST /lab-orders { patient_id, visit_id, doctor_id, branch_id, priority,
 * notes, items: [{ lab_test_id }] }.
 *
 * Entry points:
 *   • Laboratory → Lab orders → "New lab order"   clinicNewLabOrder()
 *   • Visit view → "Lab order"                    clinicNewLabOrder(pid, name, visitId, doctorId)
 */
Pages.clinicNewLabOrder = async function (patientId, patientName, visitId, doctorId) {
  let allTests = [];
  let labCategories = [];
  try {
    const [testsRes, catsRes] = await Promise.all([
      AppAPI.get('/lab-tests?active=1&per_page=500'),
      AppAPI.get('/lab-test-categories'),
    ]);
    allTests = UI.rowsFrom(testsRes);
    labCategories = UI.rowsFrom(catsRes);
  } catch (err) { UI.error(err); return; }

  // Referring doctors are optional. A failure only leaves the "Not assigned"
  // choice, so the form still saves an order without a doctor.
  let doctors = [];
  try {
    doctors = UI.rowsFrom(await AppAPI.get('/doctors?per_page=300&status=active'));
  } catch { /* optional picklist */ }

  const state = {
    patientId: patientId ? String(patientId) : '',
    // A visit (and its doctor) belongs to exactly one patient: changing the
    // selection drops the visit link so an order can never point at a foreign visit.
    originalPatientId: patientId ? String(patientId) : '',
    visitId: visitId || null,
    doctorId: doctorId ? String(doctorId) : '',
    doctorName: '',          // resolved from the optional doctor picklist
    patient: null,          // row from GET /patients/{id}
    selected: new Map(),    // lab_test_id → test row; a Map keys by id, so duplicates are impossible
    query: '',
    // Whole-order discount. Typed as an amount or as a percentage of the
    // subtotal, but always sent to the server as an absolute amount.
    discount: { mode: 'amount', value: '' },
    submitting: false,      // guards against a double-click creating two orders
  };
  const selectedDoctor = doctors.find((d) => String(d.id) === String(state.doctorId));
  state.doctorName = selectedDoctor ? String(selectedDoctor.full_name || selectedDoctor.name || '') : '';
  let patientSeq = 0;       // guards against out-of-order patient lookups
  const canDiscount = ERP.can('laborders.discount');
  const scopedToDoctor = labDoctorScope();   // "mine=1" — only this doctor's patients
  const currency = ERP.session?.company?.currency || '';

  const el = await UI.modalForm('New lab order', `
    <div class="lab-order-grid">
      <div class="lab-order-main">
        <div id="labFormError" class="lab-error" role="alert" hidden></div>
        <section class="lab-card">
          <div class="lab-card-head">
            <div class="lab-card-title">
              <span class="lab-card-ico"><i class="bi bi-person-vcard"></i></span>
              <div><h6>Patient</h6><span>Who is this order for?</span></div>
            </div>
            <span class="lab-tag">Required</span>
          </div>
          <div class="lab-card-body">
            <label class="form-label" for="labOrderPatient">Select patient <span class="lab-req">*</span></label>
            <select id="labOrderPatient" name="patient_id" class="form-select lookup-skip"><option value=""></option></select>
            ${scopedToDoctor ? `<div class="lab-scope"><i class="bi bi-shield-lock"></i>
              <span>Only the patients you ordered for or consulted are listed.</span></div>` : ''}
            <div id="labPatientInfo" class="lab-patient"></div>
            <div class="mt-3">
              <label class="form-label" for="labOrderDoctor">Referring doctor <span class="text-muted fw-normal">(optional)</span></label>
              <select id="labOrderDoctor" name="doctor_id" class="form-select lookup-skip">
                <option value="">Not assigned</option>
                ${doctors.map((d) => `<option value="${UI.esc(d.id)}"${String(d.id) === String(state.doctorId) ? ' selected' : ''}>${UI.esc(d.full_name || d.name || ('Doctor #' + d.id))}</option>`).join('')}
              </select>
            </div>
          </div>
        </section>

        <section class="lab-card">
          <div class="lab-card-head">
            <div class="lab-card-title">
              <span class="lab-card-ico"><i class="bi bi-clipboard2-pulse"></i></span>
              <div><h6>Laboratory tests</h6><span id="labTestCount"></span></div>
            </div>
            <div class="lab-tools">
              <div class="lab-search">
                <i class="bi bi-search"></i>
                <input id="labTestSearch" class="form-control" type="search" autocomplete="off" placeholder="Search tests...">
              </div>
              <div class="lab-prio" role="group" aria-label="Priority">
                <button type="button" class="lab-prio-btn is-on" data-priority="routine"><i class="bi bi-clock"></i> Routine</button>
                <button type="button" class="lab-prio-btn" data-priority="urgent"><i class="bi bi-lightning-charge"></i> Urgent</button>
              </div>
              <input type="hidden" name="priority" id="labOrderPriority" value="routine">
            </div>
          </div>
          <div class="lab-card-body">
            <div id="labTestCats" class="lab-tests"></div>
          </div>
        </section>
        <section class="lab-card">
          <div class="lab-card-head">
            <div class="lab-card-title">
              <span class="lab-card-ico"><i class="bi bi-journal-text"></i></span>
              <div><h6>Notes</h6></div>
            </div>
          </div>
          <div class="lab-card-body">
            <textarea id="labOrderNotes" name="notes" class="form-control lab-notes" rows="2"
              placeholder="Additional notes, clinical information..."></textarea>
          </div>
        </section>
      </div>

      <aside class="lab-order-side">
        <div class="lab-summary">
          <div class="lab-summary-head">
            <h6><i class="bi bi-receipt"></i> Order summary</h6>
            <span id="labSummaryCount">0 tests</span>
          </div>
          <div id="labSummaryPatient" class="lab-spatient"></div>
          <div id="labSummaryItems" class="lab-sitems"></div>
          ${canDiscount ? `
          <div class="lab-disc" id="labDiscountBox">
            <div class="lab-disc-head">
              <span class="lab-disc-title"><i class="bi bi-percent"></i> Discount</span>
              <span class="lab-disc-note" id="labDiscountHint"></span>
            </div>
            <div class="lab-disc-row">
              <div class="lab-disc-mode" role="group" aria-label="Discount type">
                <button type="button" class="lab-disc-btn is-on" data-mode="amount">Amount</button>
                <button type="button" class="lab-disc-btn" data-mode="percent">%</button>
              </div>
              <div class="lab-disc-field">
                <span class="lab-disc-unit" id="labDiscountUnit">${UI.esc(currency)}</span>
                <input id="labDiscount" class="form-control" type="number" step="0.01" min="0" inputmode="decimal"
                  placeholder="0.00" aria-label="Discount" autocomplete="off">
              </div>
              <button type="button" class="lab-disc-clear" id="labDiscountClear" title="Remove the discount"
                aria-label="Remove the discount"><i class="bi bi-x-lg"></i></button>
            </div>
          </div>` : ''}
          <div class="lab-stotals">
            <div class="lab-srow"><span>Subtotal</span><strong id="labSubtotal">0.00</strong></div>
            <div class="lab-srow is-disc" id="labDiscountRow"${canDiscount ? '' : ' hidden'}>
              <span>Discount</span><strong id="labDiscountValue">0.00</strong>
            </div>
            <div class="lab-srow"><span>Tax (0%)</span><strong id="labTax">0.00</strong></div>
            <div class="lab-srow is-total"><span>Total</span><strong id="labTotal">0.00</strong></div>
          </div>
          <div class="lab-ready" id="labReadyHint"><i class="bi bi-info-circle" aria-hidden="true"></i>
            Select a patient and at least one test to submit.</div>
          <div class="lab-actions">
            <button type="button" class="btn btn-outline-secondary btn-sm lab-act" id="labPrint">
              <i class="bi bi-printer"></i> Print</button>
            <button type="button" class="btn btn-outline-danger btn-sm lab-act" id="labClearAllForm">
              <i class="bi bi-eraser"></i> Clear</button>
          </div>
        </div>
      </aside>
    </div>`, submitLabOrder, { size: 'erp-modal-xl', submitText: 'Submit request', busyText: 'Submitting request...' });

  // The shared modal shell renders a plain title and footer — dress them up.
  el.querySelector('.modal-body')?.classList.add('lab-order-body');
  const titleEl = el.querySelector('.modal-title');
  if (titleEl) {
    titleEl.innerHTML = `<span class="lab-title-ico"><i class="bi bi-eyedropper"></i></span>
      <span class="lab-title-text"><span class="lab-title-eyebrow">Laboratory</span>New lab order</span>`;
  }
  el.querySelector('form [type=submit]')?.insertAdjacentHTML('afterbegin', '<i class="bi bi-check2-circle"></i> ');

  const patientSel = el.querySelector('#labOrderPatient');
  const testSearch = el.querySelector('#labTestSearch');
  const cats = el.querySelector('#labTestCats');
  const summaryItems = el.querySelector('#labSummaryItems');
  const summaryPatient = el.querySelector('#labSummaryPatient');
  const countEl = el.querySelector('#labTestCount');
  const notesEl = el.querySelector('#labOrderNotes');
  const prioEl = el.querySelector('#labOrderPriority');
  const discountEl = el.querySelector('#labDiscount');
  const doctorSel = el.querySelector('#labOrderDoctor');
  doctorSel?.addEventListener('change', () => {
    state.doctorId = String(doctorSel.value || '');
    const found = doctors.find((d) => String(d.id) === state.doctorId);
    state.doctorName = found ? String(found.full_name || found.name || '') : '';
  });
  if (doctorSel && typeof UI.initSelect2 === 'function') UI.initSelect2(doctorSel);

  // ---- patient -----------------------------------------------------------

  /** Compact patient card: avatar + the fields a laboratory actually needs. */
  function renderPatientInfo() {
    const host = el.querySelector('#labPatientInfo');
    if (!host) return;
    if (!state.patientId) {
      host.innerHTML = `<div class="lab-patient-empty"><i class="bi bi-person-plus"></i> Select a patient to load their details.</div>`;
      return;
    }
    const p = state.patient;
    if (!p) {
      host.innerHTML = `<div class="lab-patient-empty"><span class="spinner-border spinner-border-sm"></span> Loading patient details...</div>`;
      return;
    }
    const gender = cap(p.gender);
    const address = [p.address, p.city].filter(Boolean).join(', ');
    // Every fact the laboratory needs sits in one scanable table. The label is
    // "Medical record" (not "MRN") because the value already carries the prefix,
    // which used to read as "MRN MRN-00011".
    const pair = (label, value) => `<th>${label}</th><td>${value
      ? UI.esc(value) : '<span class="text-muted">—</span>'}</td>`;
    host.innerHTML = `
      <div class="lab-patient-card">
        <span class="lab-avatar">${UI.esc(UI.initials(p.full_name) || '?')}</span>
        <div class="lab-patient-id">
          <div class="lab-patient-name">${UI.esc(p.full_name)}</div>
          <div class="lab-patient-sub">${UI.esc([p.mrn, p.customer_code].filter(Boolean).join(' · ') || 'No medical record no.')}</div>
        </div>
        ${p.status === 'inactive' ? '<span class="lab-tag is-warn">Inactive</span>' : ''}
      </div>
      <div class="table-responsive lab-ptable-wrap">
        <table class="table table-sm lab-ptable mb-0">
          <tbody>
            <tr>${pair('Medical record', p.mrn)}${pair('Age', p.age != null ? p.age + ' yrs' : '')}</tr>
            <tr>${pair('Gender', gender)}${pair('Phone', p.phone)}</tr>
            <tr>${pair('Blood group', p.blood_group)}${pair('Date of birth', p.date_of_birth ? UI.date(p.date_of_birth) : '')}</tr>
            <tr><th>Address</th><td colspan="3">${address
              ? UI.esc(address) : '<span class="text-muted">—</span>'}</td></tr>
          </tbody>
        </table>
      </div>`;
  }

  /** Load (or clear) the selected patient and repaint both patient blocks. */
  async function selectPatient(id, fallbackRow) {
    state.patientId = id ? String(id) : '';
    if (state.visitId && state.patientId !== state.originalPatientId) state.visitId = null;
    state.patient = state.patientId && fallbackRow ? fallbackRow : null;
    clearFormError();
    renderPatientInfo();
    renderOrderSummary();
    if (!state.patientId) return;
    const seq = ++patientSeq;
    try {
      const res = await AppAPI.get('/patients/' + state.patientId);
      if (seq !== patientSeq) return;         // a newer selection won
      state.patient = res.data || state.patient;
    } catch {
      if (seq !== patientSeq) return;
      // The search row already carried name/MRN/phone — keep showing those.
    }
    renderPatientInfo();
    renderOrderSummary();
  }
  // ---- test catalogue ----------------------------------------------------

  function testGroups() {
    return labGroupTestsByCategory(allTests, labCategories, state.query);
  }

  /**
   * Selectable test card — compact enough that a desktop row holds 4–5 tests.
   * Name wraps (never clips into the price), meta lines are one line each, and
   * every column of the old row survives: code · specimen, N: range · unit and
   * the price. Selecting the card is the only action; details live on the test.
   */
  function renderTestCard(t) {
    const key = String(t.id);
    const on = state.selected.has(key);
    const icon = labTestIcon(t);
    const cells = labPickGridCells(t);
    const meta1 = [cells.code, cells.specimen].filter((x) => x && x !== '—').join(' · ');
    const meta2 = [cells.ref, cells.unit].filter((x) => x && x !== '—').join(' · ');
    return `<label class="lab-tcard lab-test-card${on ? ' is-on' : ''}" data-test-id="${UI.esc(key)}" title="${UI.esc(t.name)}">
      <input class="lab-tcard-box" type="checkbox" value="${UI.esc(key)}"${on ? ' checked' : ''} aria-label="${UI.esc(t.name)}">
      <span class="lab-pick-ico" aria-hidden="true"><i class="bi ${icon}"></i></span>
      <span class="lab-test-body">
        <span class="lab-pick-name">${UI.esc(t.name)}</span>
        ${meta1 ? `<span class="lab-test-meta">${UI.esc(meta1)}</span>` : ''}
        ${meta2 ? `<span class="lab-test-meta">${UI.esc(meta2)}</span>` : ''}
      </span>
      <span class="lab-test-tail">
        <span class="lab-pick-price">${UI.money(t.price)}</span>
        <span class="lab-pick-check" aria-hidden="true"><i class="bi bi-check-lg"></i></span>
      </span>
    </label>`;
  }

  /** "22 tests · 3 selected" caption in the tests card header. */
  function updateTestCount(shown) {
    if (!countEl) return;
    const total = shown == null ? allTests.length : shown;
    countEl.textContent = total + (total === 1 ? ' test' : ' tests')
      + (state.selected.size ? ' · ' + state.selected.size + ' selected' : '');
  }

  /** Keeps the "n of m" chip of every category in step with the selection. */
  function refreshCategoryCounts() {
    el.querySelectorAll('.lab-cat').forEach((box) => {
      const chip = box.querySelector('.lab-cat-sel');
      if (!chip) return;
      const ids = [...box.querySelectorAll('.lab-tcard')].map((card) => card.dataset.testId);
      const on = ids.filter((id) => state.selected.has(String(id))).length;
      chip.textContent = on ? on + ' of ' + ids.length : '';
      chip.classList.toggle('is-on', on > 0);
    });
  }

  function renderTestCategories() {
    const host = el.querySelector('#labTestCats');
    if (!host) return;
    const groups = testGroups();
    const shown = groups.reduce((n, g) => n + g.tests.length, 0);
    updateTestCount(shown);
    if (!allTests.length) {
      host.innerHTML = `<div class="lab-tests-empty"><i class="bi bi-eyedropper"></i>
        No tests in the catalog. Add some under Laboratory → Test catalog.</div>`;
      return;
    }
    if (!shown) {
      host.innerHTML = `<div class="lab-tests-empty"><i class="bi bi-search"></i>
        No test matches “${UI.esc(state.query)}”.</div>`;
      return;
    }
    host.innerHTML = labRenderCategorySections(groups, renderTestCard);
    // Each category is a card; its header collapses/expands that card only.
    host.querySelectorAll('.lab-cat').forEach((card) => {
      const head = card.querySelector('.lab-cat-head');
      if (!head) return;
      const toggle = () => {
        const closed = card.classList.toggle('is-collapsed');
        head.setAttribute('aria-expanded', closed ? 'false' : 'true');
        const icon = head.querySelector('.lab-cat-toggle i');
        if (icon) icon.className = 'bi ' + (closed ? 'bi-chevron-down' : 'bi-chevron-up');
      };
      head.addEventListener('click', toggle);
      head.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggle();
        }
      });
    });
    refreshCategoryCounts();
  }
  // ---- selection, summary and totals -------------------------------------

  /** Select/unselect one test: repaints its card, the summary and the footer. */
  function toggleTest(id, on) {
    const key = String(id);
    const test = allTests.find((t) => String(t.id) === key);
    if (!test) return;
    if (on) {
      if (state.selected.has(key)) return;     // already selected — never duplicate
      state.selected.set(key, test);
      clearFormError();
    } else {
      state.selected.delete(key);
    }
    const card = el.querySelector(`.lab-tcard[data-test-id="${key}"]`);
    if (card) {
      card.classList.toggle('is-on', !!on);
      const box = card.querySelector('.lab-tcard-box');
      if (box) box.checked = !!on;
    }
    updateTestCount();
    refreshCategoryCounts();
    renderOrderSummary();
  }

  function removeSelectedTest(id) {
    toggleTest(id, false);
  }

  /** Selected prices only — the server recalcs the same way from lab_tests.price. */
  function calculateTotal() {
    return [...state.selected.values()].reduce((sum, t) => sum + (Number(t.price) || 0), 0);
  }

  /**
   * The discount as an absolute amount. Percent mode converts from the live
   * subtotal; neither mode can take the order below zero, and the cap is what
   * the server enforces too (discount ≤ subtotal).
   */
  function discountAmount(subtotal) {
    const raw = Number(String(state.discount.value).replace(',', '.'));
    if (state.discount.value === '' || isNaN(raw) || raw <= 0) return 0;
    const value = state.discount.mode === 'percent' ? (subtotal * raw) / 100 : raw;
    return Math.min(Math.round(Math.max(0, value) * 100) / 100, Math.max(0, subtotal));
  }

  /** Explanation under the discount field, so nobody guesses what it will do. */
  function renderDiscountHint(subtotal, discount) {
    const hint = el.querySelector('#labDiscountHint');
    if (!hint) return;
    const raw = Number(String(state.discount.value).replace(',', '.'));
    const typed = state.discount.value !== '' && !isNaN(raw) && raw > 0;
    if (!subtotal) {
      hint.textContent = 'Pick tests first';
    } else if (state.discount.mode === 'percent') {
      hint.textContent = typed ? `${raw}% of ${UI.money(subtotal)} = ${UI.money(discount)}` : 'Percent of the subtotal';
    } else {
      hint.textContent = typed && discount < raw
        ? `Capped at the ${UI.money(subtotal)} subtotal`
        : 'Off the whole order';
    }
  }

  function cap(value) {
    return value ? String(value).charAt(0).toUpperCase() + String(value).slice(1) : '';
  }

  /** Right-hand summary: patient, selected tests, subtotal, tax and total. */
  function renderOrderSummary() {
    if (!summaryItems) return;
    const items = [...state.selected.values()];
    const p = state.patient;
    if (summaryPatient) {
      summaryPatient.innerHTML = state.patientId
        ? `<div class="lab-spatient-name">${UI.esc(p ? p.full_name : 'Patient #' + state.patientId)}</div>
           <div class="lab-spatient-row"><span>Medical record</span><strong>${UI.esc((p && p.mrn) || '—')}</strong></div>
           ${p ? `<div class="lab-spatient-row"><span>Patient ID</span><strong>#${UI.esc(String(p.id || state.patientId))}</strong></div>` : ''}
           ${p ? `<div class="lab-spatient-row"><span>Age / Sex</span><strong>${UI.esc([
             p.age != null ? p.age + ' yrs' : '',
             cap(p.gender),
           ].filter(Boolean).join(' / ') || '—')}</strong></div>` : ''}
           ${p && p.phone ? `<div class="lab-spatient-row"><span>Phone</span><strong>${UI.esc(p.phone)}</strong></div>` : ''}`
        : '<div class="lab-spatient-empty"><i class="bi bi-person-dash"></i> No patient selected yet.</div>';
    }
    summaryItems.innerHTML = items.length
      ? items.map((t) => `
        <div class="lab-sitem lab-pick-row is-on" data-test-id="${UI.esc(String(t.id))}">
          <span class="lab-pick-ico" aria-hidden="true"><i class="bi ${labTestIcon(t)}"></i></span>
          <div class="lab-pick-main">
            <div class="lab-pick-name">${UI.esc(t.name)}</div>
            <div class="lab-pick-meta">${UI.esc(labTestMetaLine(t) || t.category_name || 'Uncategorized')}</div>
          </div>
          <div class="lab-pick-price">${UI.money(t.price)}</div>
          <button type="button" class="lab-sitem-remove" data-remove="${UI.esc(String(t.id))}"
            title="Remove ${UI.esc(t.name)}" aria-label="Remove ${UI.esc(t.name)}"><i class="bi bi-x-lg"></i></button>
        </div>`).join('')
      : `<div class="lab-sitem-empty"><i class="bi bi-clipboard2-plus"></i> Pick tests from the catalogue to build this order.</div>`;
    const count = el.querySelector('#labSummaryCount');
    if (count) count.textContent = items.length + (items.length === 1 ? ' test' : ' tests');
    const subtotal = calculateTotal();
    const discount = discountAmount(subtotal);
    const sub = el.querySelector('#labSubtotal');
    const tax = el.querySelector('#labTax');
    const discValue = el.querySelector('#labDiscountValue');
    const discRow = el.querySelector('#labDiscountRow');
    const grand = el.querySelector('#labTotal');
    if (sub) sub.textContent = UI.money(subtotal);
    if (tax) tax.textContent = UI.money(0);
    if (discValue) discValue.textContent = discount > 0 ? '-' + UI.money(discount) : UI.money(0);
    // A discount line only earns its space once something is actually taken off.
    if (discRow) discRow.hidden = !canDiscount || discount <= 0;
    if (grand) grand.textContent = UI.money(Math.max(0, subtotal - discount));
    renderDiscountHint(subtotal, discount);
    syncFooter();
  }

  /** Create order stays disabled until the order is actually submittable. */
  function syncFooter() {
    const btn = el.querySelector('form [type=submit]');
    const ready = !!state.patientId && state.selected.size > 0;
    const hint = el.querySelector('#labReadyHint');
    if (hint) hint.hidden = ready;
    if (!btn || btn.dataset.busy === '1') return;
    btn.disabled = !ready;
    btn.title = ready ? '' : 'Select a patient and at least one test';
  }

  // ---- form feedback, clear and print --------------------------------------

  /** Inline validation: the summary stays visible while the message is shown. */
  function showFormError(msg) {
    const box = el.querySelector('#labFormError');
    if (!box) return;
    box.innerHTML = `<i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i><span>${UI.esc(msg)}</span>`;
    box.hidden = false;
  }

  function clearFormError() {
    const box = el.querySelector('#labFormError');
    if (!box) return;
    box.hidden = true;
    box.innerHTML = '';
  }

  /** Clear resets the whole request: patient, tests, notes, priority, discount. */
  function resetOrder() {
    state.selected.clear();
    state.query = '';
    state.discount = { mode: 'amount', value: '' };
    state.patient = null;
    state.doctorId = '';
    state.doctorName = '';
    if (doctorSel) doctorSel.value = '';
    if (doctorSel && window.jQuery && $(doctorSel).hasClass('select2-hidden-accessible')) {
      $(doctorSel).val('').trigger('change.select2');
    }
    if (testSearch) testSearch.value = '';
    if (notesEl) notesEl.value = '';
    if (discountEl) discountEl.value = '';
    if (prioEl) prioEl.value = 'routine';
    el.querySelectorAll('.lab-prio-btn').forEach((b) => b.classList.toggle('is-on', b.dataset.priority === 'routine'));
    el.querySelectorAll('.lab-disc-btn').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === 'amount'));
    const unit = el.querySelector('#labDiscountUnit');
    if (unit) unit.textContent = currency;
    if (window.jQuery && $(patientSel).hasClass('select2-hidden-accessible')) {
      $(patientSel).val(null).trigger('change.select2');
    } else {
      patientSel.value = '';
    }
    selectPatient('');
    clearFormError();
    renderTestCategories();
    renderOrderSummary();
    patientSel.focus();
  }
  /** Printable A4 laboratory request (logo, QR, itemised totals). */
  async function printRequest() {
    const items = [...state.selected.values()];
    if (!state.patientId || !items.length) {
      showFormError('Pick a patient and at least one test before printing.');
      return;
    }
    clearFormError();
    const p = state.patient || {};
    // Work in cents so the printed bill never shows a 0.1 + 0.2 style total.
    const subtotalCents = items.reduce((sum, t) => sum + Math.round((Number(t.price) || 0) * 100), 0);
    const discountCents = Math.min(
      subtotalCents,
      Math.round(discountAmount(subtotalCents / 100) * 100)
    );
    const taxCents = 0;
    const totalCents = Math.max(0, subtotalCents - discountCents + taxCents);
    const money = (cents) => UI.money(cents / 100);
    const clinic = ERP.session?.company?.name || ERP.brandShort();
    const company = ERP.session?.company || {};
    const contact = [company.phone, company.phone_2, company.email, company.address, company.city, company.country]
      .filter(Boolean).join(' · ');
    const requestedBy = ERP.session?.user?.full_name || ERP.session?.user?.username || '—';
    const doctorName = state.doctorName || '—';
    const priority = String(prioEl?.value || 'routine');
    const notes = String(notesEl?.value || '').trim();
    const patientName = p.full_name || ('Patient #' + state.patientId);
    const ageSex = [
      p.age != null ? p.age + ' yrs' : '',
      p.gender ? cap(p.gender) : '',
    ].filter(Boolean).join(' / ') || '—';

    const rows = items.map((t, i) => {
      const priceCents = Math.round((Number(t.price) || 0) * 100);
      return `<tr>
        <td class="num">${i + 1}</td>
        <td><strong>${UI.esc(t.name)}</strong>${t.specimen ? `<div class="mut">${UI.esc(t.specimen)}</div>` : ''}</td>
        <td>${UI.esc(t.code || '—')}</td>
        <td>${UI.esc(t.reference_range || '—')}</td>
        <td>${UI.esc(t.unit || t.result_unit || '—')}</td>
        <td class="money">${money(priceCents)}</td>
        <td class="money">${money(priceCents)}</td>
      </tr>`;
    }).join('');

    // Do not encode patient identifiers or test names in a QR that is printed
    // before an order exists: the slip itself carries those facts. A saved
    // order gets the authenticated deep link instead.
    const qrPayload = [
      'SEVEN12 LABORATORY REQUEST',
      'Status: Draft (not yet saved)',
      'Date: ' + UI.isoDate(),
      'Tests: ' + items.length,
      'Total: ' + money(totalCents),
    ].join('\n');
    // Open the print window while we still have the click gesture: awaiting the
    // logo/QR first would make browsers treat window.open as a pop-up.
    const win = window.open('', '_blank', 'width=980,height=820');
    if (!win) {
      showFormError('Allow pop-ups to print this request.');
      return;
    }
    win.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Preparing laboratory request…</title></head>'
      + '<body style="font-family:Segoe UI,system-ui,sans-serif;padding:24px;color:#475569">Preparing the laboratory request…</body></html>');
    const logoPromise = typeof UI.resolveDocLogoSrc === 'function'
      ? Promise.resolve(UI.resolveDocLogoSrc('print')).catch(() => '')
      : Promise.resolve(typeof UI.logoUrl === 'function' ? UI.logoUrl('print') : '');
    const qrPromise = typeof UI.qrUrl === 'function'
      ? Promise.resolve(UI.qrUrl(qrPayload)).catch(() => '')
      : Promise.resolve('');
    // Never leave the print window stuck on "Preparing…" if the logo fetch or
    // the QR service is slow/offline.
    const withTimeout = (p, ms = 1500) => Promise.race([
      p,
      new Promise((resolve) => setTimeout(() => resolve(''), ms)),
    ]);
    const [logoSrc, qrSrc] = await Promise.all([withTimeout(logoPromise), withTimeout(qrPromise)]);
    win.document.open?.();
    win.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Laboratory request — ${UI.esc(patientName)}</title>
<style>
  @page{size:A4 portrait;margin:12mm}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff;color:#0f172a}
  body{font-family:"Inter","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
    font-size:12.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .sheet{width:186mm;margin:0 auto}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;
    border-bottom:2px solid #0f172a;padding-bottom:11px}
  .brand{display:flex;align-items:flex-start;gap:12px;min-width:0}
  .logo{width:23mm;height:23mm;object-fit:contain;border:1px solid #cbd5e1;border-radius:8px;
    padding:3px;background:#fff}
  .logo-fallback{width:23mm;height:23mm;display:flex;align-items:center;justify-content:center;
    border-radius:8px;background:#0f172a;color:#fff;font-size:25px;font-weight:800;letter-spacing:.02em}
  .co-name{font-size:20px;font-weight:800;letter-spacing:-.015em;margin:0 0 1px;line-height:1.15}
  .co-sub{font-size:9.5px;color:#64748b;text-transform:uppercase;letter-spacing:.16em;font-weight:700}
  .co-meta{font-size:10.5px;color:#475569;margin-top:5px;max-width:96mm;line-height:1.4}
  .doc-side{text-align:right;flex:0 0 auto}
  .doc-title{font-size:16.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;margin:0}
  .doc-no{font-size:10.5px;color:#475569;margin-top:3px}
  .chips{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:5px;margin-top:6px}
  .chip{border:1px solid #cbd5e1;border-radius:999px;padding:2px 8px;font-size:9px;font-weight:700;
    text-transform:uppercase;letter-spacing:.06em;color:#334155;background:#f8fafc}
  .chip.prio{background:#fff7ed;border-color:#fdba74;color:#9a3412}
  .qr-wrap{margin-top:7px;display:flex;flex-direction:column;align-items:flex-end}
  .qr{width:23mm;height:23mm;object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;
    background:#fff;padding:2px}
  .qr-cap{font-size:8px;color:#64748b;text-transform:uppercase;letter-spacing:.08em;margin-top:2px}
  table.info{width:100%;border-collapse:collapse;border:1px solid #cbd5e1;margin:13px 0 0}
  table.info th,table.info td{border:1px solid #e2e8f0;padding:6px 9px;font-size:11.5px;text-align:left}
  table.info th{background:#f8fafc;color:#475569;font-size:9px;text-transform:uppercase;
    letter-spacing:.07em;width:15%;font-weight:700}
  table.info td{font-weight:600;width:35%}
  table.items{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:10px}
  table.items th,table.items td{border:1px solid #cbd5e1;padding:7px 8px;vertical-align:top}
  table.items thead th{background:#0f172a;color:#fff;font-size:9px;text-transform:uppercase;
    letter-spacing:.07em;font-weight:700;text-align:left}
  table.items tbody tr:nth-child(even){background:#f8fafc}
  table.items tbody tr{page-break-inside:avoid}
  table.items .num{width:8mm;text-align:center;color:#475569}
  table.items .code{width:19mm}
  table.items .range{width:29mm}
  table.items .unit{width:19mm}
  table.items .money{width:19mm;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .mut{color:#64748b;font-size:10.5px;margin-top:1px}
  .totals{width:78mm;margin:10px 0 0 auto;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden}
  .totals .row{display:flex;justify-content:space-between;gap:10px;padding:6px 10px;
    border-bottom:1px solid #e2e8f0;font-size:12px}
  .totals .row:last-child{border-bottom:0}
  .totals .grand{background:#0f172a;color:#fff;font-weight:800;font-size:14px}
  .totals strong{font-variant-numeric:tabular-nums}
  .notes{margin-top:14px;border:1px solid #cbd5e1;border-radius:8px;padding:8px 11px;
    min-height:20mm;page-break-inside:avoid}
  .notes h4{margin:0 0 4px;font-size:9px;text-transform:uppercase;letter-spacing:.07em;color:#475569}
  .notes p{margin:0;white-space:pre-wrap;font-size:11.5px;color:#334155}
  .sign{display:grid;grid-template-columns:1fr 1fr;gap:24mm;margin-top:13mm;font-size:10.5px;
    color:#475569;page-break-inside:avoid}
  .sign div{border-top:1px solid #94a3b8;padding-top:5px}
  .foot{display:flex;justify-content:space-between;gap:12px;margin-top:7mm;border-top:1px solid #e2e8f0;
    padding-top:4px;font-size:8.5px;color:#94a3b8}
  @media print{ body{padding:0} .sheet{width:186mm} }
</style></head><body><div class="sheet">
  <div class="top">
    <div class="brand">
      ${logoSrc
        ? `<img class="logo" src="${UI.esc(logoSrc)}" alt="">`
        : `<div class="logo-fallback">${UI.esc(String(clinic || 'S').charAt(0))}</div>`}
      <div>
        <h1 class="co-name">${UI.esc(clinic)}</h1>
        <div class="co-sub">Laboratory services</div>
        ${contact ? `<div class="co-meta">${UI.esc(contact)}</div>` : ''}
      </div>
    </div>
    <div class="doc-side">
      <h2 class="doc-title">Laboratory test request</h2>
      <div class="doc-no">${UI.esc(UI.isoDate())} · ${items.length} ${items.length === 1 ? 'test' : 'tests'}</div>
      <div class="chips">
        <span class="chip prio">${UI.esc(priority)}</span>
        <span class="chip">Draft request</span>
      </div>
      ${qrSrc ? `<div class="qr-wrap"><img class="qr" src="${UI.esc(qrSrc)}" alt="Scan request">
        <span class="qr-cap">Request summary</span></div>` : ''}
    </div>
  </div>
  <table class="info"><tbody>
    <tr><th>Patient</th><td>${UI.esc(patientName)}</td><th>MRN</th><td>${UI.esc(p.mrn || '—')}</td></tr>
    <tr><th>Age / Sex</th><td>${UI.esc(ageSex)}</td><th>Phone</th><td>${UI.esc(p.phone || '—')}</td></tr>
    <tr><th>Referring doctor</th><td>${UI.esc(doctorName)}</td><th>Requested by</th><td>${UI.esc(requestedBy)}</td></tr>
    <tr><th>Priority</th><td>${UI.esc(cap(priority))}</td><th>Date</th><td>${UI.esc(UI.isoDate())}</td></tr>
  </tbody></table>
  <table class="items">
    <thead><tr>
      <th class="num">#</th><th>Test</th><th class="code">Code</th><th class="range">Normal range</th>
      <th class="unit">Unit</th><th class="money">Price</th><th class="money">Amount</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Subtotal</span><strong>${money(subtotalCents)}</strong></div>
    ${discountCents > 0 ? `<div class="row"><span>Discount</span><strong>−${money(discountCents)}</strong></div>` : ''}
    <div class="row"><span>Tax (0%)</span><strong>${money(taxCents)}</strong></div>
    <div class="row grand"><span>Total</span><strong>${money(totalCents)}</strong></div>
  </div>
  <div class="notes"><h4>Clinical notes</h4><p>${UI.esc(notes || '—')}</p></div>
  <div class="sign"><div>Requested by (signature)</div><div>Laboratory received by (signature / date)</div></div>
  <div class="foot"><span>${UI.esc(clinic)} · Laboratory test request</span><span>${UI.esc(UI.isoDate())}</span></div>
</div></body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch { /* the user can print manually */ } }, 250);
  }

  // ---- save (payload unchanged) ------------------------------------------

  async function submitLabOrder() {
    // A second click while the request is in flight must never create a twin.
    if (state.submitting) return;
    if (!state.patientId) {
      showFormError('Select a patient before submitting the request.');
      throw new Error('Select a patient');
    }
    const items = [...state.selected.keys()].map((id) => ({ lab_test_id: id }));
    if (!items.length) {
      showFormError('Select at least one test before submitting the request.');
      throw new Error('Select at least one test');
    }
    clearFormError();
    const discount = discountAmount(calculateTotal());
    state.submitting = true;
    try {
      await AppAPI.post('/lab-orders', {
        patient_id: state.patientId,
        visit_id: state.visitId || undefined,
        doctor_id: state.doctorId ? Number(state.doctorId) : undefined,
        branch_id: ERP.session?.context?.branch_id,
        priority: prioEl?.value || 'routine',
        notes: notesEl?.value || '',
        // Always an absolute amount: the server never has to know the unit.
        discount_amount: discount > 0 ? discount : undefined,
        items,
      });
    } catch (err) {
      state.submitting = false;
      showFormError(err?.message || 'Could not create the lab order. Try again.');
      throw err;
    }
    UI.toast('Lab order created');
    ERP.route();
  }

  // ---- wiring ------------------------------------------------------------

  const bindPatientSearch = () => {
    if (patientSel.dataset.labS2 === '1') return;
    patientSel.dataset.labS2 = '1';
    // Each result leads with the chart number and carries the phone: two
    // patients with the same name are told apart at a glance.
    const patientSub = (item) => {
      const r = item.row || {};
      return [r.id ? '#' + r.id : '', r.mrn, r.phone].filter(Boolean).join(' · ');
    };
    UI.initSelect2Ajax(patientSel, {
      path: '/patients',
      queryKey: 'search',
      // A doctor searches their own patients only; the API enforces the same rule.
      extra: scopedToDoctor ? { per_page: 200, mine: 1, status: 'active' } : { per_page: 200, status: 'active' },
      minLength: 0,
      parent: el,
      placeholder: 'Select patient — list loads from database…',
      map: (r) => ({ id: r.id, text: r.full_name, row: r }),
      sub: patientSub,
      // The picked patient keeps the phone in the field itself.
      selection: (item) => [item.text, item.row?.phone].filter(Boolean).join(' · '),
    });
    if (window.jQuery) {
      $(patientSel).on('select2:select', (e) => {
        const row = e.params?.data?.row || null;
        selectPatient(row?.id || patientSel.value, row);
      });
      $(patientSel).on('select2:unselect select2:clear', () => selectPatient(''));
    }
  };
  if (el.classList.contains('show')) bindPatientSearch();
  else el.addEventListener('shown.bs.modal', bindPatientSearch, { once: true });

  testSearch?.addEventListener('input', () => {
    state.query = testSearch.value.trim();
    renderTestCategories();
  });
  // Enter must never submit the order while the user is only searching.
  testSearch?.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

  cats?.addEventListener('change', (e) => {
    const box = e.target.closest('.lab-tcard-box');
    if (box) toggleTest(box.value, box.checked);
  });
  summaryItems?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (btn) removeSelectedTest(btn.dataset.remove);
  });
  el.querySelectorAll('.lab-prio-btn').forEach((btn) => btn.addEventListener('click', () => {
    prioEl.value = btn.dataset.priority;
    el.querySelectorAll('.lab-prio-btn').forEach((b) => b.classList.toggle('is-on', b === btn));
  }));

  // ---- discount (money needs its own permission) --------------------------
  el.querySelectorAll('.lab-disc-btn').forEach((btn) => btn.addEventListener('click', () => {
    state.discount.mode = btn.dataset.mode;
    state.discount.value = '';
    if (discountEl) discountEl.value = '';
    el.querySelectorAll('.lab-disc-btn').forEach((b) => b.classList.toggle('is-on', b === btn));
    const unit = el.querySelector('#labDiscountUnit');
    if (unit) unit.textContent = state.discount.mode === 'percent' ? '%' : currency;
    renderOrderSummary();
    discountEl?.focus();
  }));
  discountEl?.addEventListener('input', () => {
    state.discount.value = discountEl.value;
    renderOrderSummary();
  });
  // Enter in the discount box must never submit the order.
  discountEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  el.querySelector('#labDiscountClear')?.addEventListener('click', () => {
    state.discount.value = '';
    if (discountEl) discountEl.value = '';
    renderOrderSummary();
  });
  el.querySelector('#labClearAllForm')?.addEventListener('click', resetOrder);
  el.querySelector('#labPrint')?.addEventListener('click', () => { void printRequest(); });

  // A patient handed in by the caller (visit view) is preselected but stay changeable.
  if (state.patientId) {
    patientSel.appendChild(new Option(patientName || ('Patient #' + state.patientId), state.patientId, true, true));
  }
  await selectPatient(state.patientId, null);
  renderTestCategories();
  renderOrderSummary();
  return el;
};

/** Query parameters carried by the current hash route (`#/route?x=1`). */
function labHashQuery() {
  try {
    const q = String((typeof location !== 'undefined' && location.hash) || '').split('?')[1] || '';
    return new URLSearchParams(q);
  } catch {
    return new URLSearchParams('');
  }
}

/**
 * Deep link encoded in QR payloads.
 *
 * A scan never carries a patient name, MRN or result: it carries the opaque
 * `lab_orders.qr_token` (or a test's slip number), and the API resolves that
 * token for the signed-in user's company only. `#/laboratory/scan/<token>` is
 * the single entry point, so the same code works from a printed request slip, a
 * result report and a 50×25 mm tube label.
 */
function labScanLink(orderId, itemId, token) {
  const scan = String(token || '').trim();
  const route = scan
    ? 'laboratory/scan/' + encodeURIComponent(scan)
    : 'laboratory/orders/' + encodeURIComponent(String(orderId || ''));
  const hash = '#/' + route + (itemId && !scan ? '?item=' + encodeURIComponent(String(itemId)) : '');
  // `frontendAppUrl` is the canonical helper. Keep a fallback so an older build
  // of components.js can never make the QR button throw.
  if (typeof UI.frontendAppUrl === 'function') return UI.frontendAppUrl(hash);
  if (typeof UI.appDeepLink === 'function') return UI.appDeepLink(hash);
  if (typeof location !== 'undefined' && location.origin) {
    const base = String(location.origin + location.pathname).replace(/\/+$/, '');
    return base + '/' + hash;
  }
  return hash;
}

/**
 * H / L / A / '' flag for a released result.
 *
 * The server classifies every result it returns (`result_flag`: low, high or
 * abnormal), so this page, the printed report and any other reader agree. The
 * local fallback below keeps payloads without that field working and covers
 * qualitative answers such as "Positive" against a "Negative" reference.
 */
function labResultFlag(item) {
  const server = String(item?.result_flag || '').toLowerCase();
  if (server === 'low') return 'L';
  if (server === 'high') return 'H';
  if (server) return 'A';
  const raw = String(item?.result_value ?? '').trim();
  if (!raw) return '';
  const range = labParseNumericRange(item?.reference_range);
  if (range) {
    const value = parseFloat(raw.replace(/,/g, ''));
    if (!Number.isFinite(value)) return '';
    if (range.min != null && value < range.min) return 'L';
    if (range.max != null && value > range.max) return 'H';
    return '';
  }
  const ref = String(item?.reference_range || '').toLowerCase();
  const val = raw.toLowerCase();
  if (!/negative|non-?reactive|no growth|not detected|absent|normal/.test(ref)) return '';
  const saysAbnormal = /positive|reactive|detected|growth|present|abnormal|isolated|seen/.test(val);
  const saysNormal = /non-?reactive|negative|no growth|not detected|absent|normal/.test(val);
  return saysAbnormal && !saysNormal ? 'A' : '';
}

/** CSS modifier for a flag letter, so every badge shares the same classes. */
function labFlagClass(flag) {
  if (flag === 'H') return 'high';
  if (flag === 'L') return 'low';
  return 'abnormal';
}

/** What the short badge letter means, spelled out on hover. */
function labFlagTitle(flag) {
  if (flag === 'H') return 'Above the reference range';
  if (flag === 'L') return 'Below the reference range';
  return flag ? 'Abnormal result — the reference expects a negative or normal answer' : '';
}

/** Plain-text status label (the badges are HTML and belong on screen only). */
function labPlainStatus(item) {
  const raw = String(item?.status_label || item?.status || '').trim();
  if (!raw) return '—';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** Tube / container label — 50×25 mm (common vacutainer sticker). */
function labTubeLabelPage(label) {
  const patient = UI.esc(label.patientName || '');
  const test = UI.esc(label.testName || '');
  const slip = UI.esc(label.slip || '');
  const mrn = label.mrn ? UI.esc(label.mrn) : '';
  const qr = label.qr || '';
  return `<section class="lab-tube-label">
    <img src="${qr}" alt="">
    <div class="lab-tube-label-text">
      <div class="lab-tube-patient">${patient}${mrn ? ` · ${mrn}` : ''}</div>
      <div class="lab-tube-test">${test}</div>
      <div class="lab-tube-slip">${slip}</div>
    </div>
  </section>`;
}

/**
 * Final laboratory results report — the saved result, not the request slip.
 *
 * Only stored values are printed. A test without a result is explicitly shown
 * as pending; no normal range, unit, verification or conclusion is invented.
 * The QR is a deep link into the authenticated order, never a patient payload.
 */
async function labPrintResultReport(order) {
  const o = order || {};
  if (!o.id) {
    UI.toast('Open a saved laboratory order before printing its report', 'warning');
    return;
  }
  const items = Array.isArray(o.items) ? o.items : [];
  const c = (typeof UI.companyInfo === 'function' ? UI.companyInfo() : {}) || {};
  const logoSrc = typeof UI.resolveDocLogoSrc === 'function'
    ? await UI.resolveDocLogoSrc('print').catch(() => '')
    : '';
  const qrSrc = typeof UI.qrUrl === 'function'
    ? await UI.qrUrl(labScanLink(o.id, null, o.qr_token)).catch(() => '')
    : '';
  const esc = (v) => UI.esc(v == null ? '' : v);
  const patientAgeSex = [
    o.age != null ? o.age + ' yrs' : '',
    o.gender ? String(o.gender).charAt(0).toUpperCase() + String(o.gender).slice(1) : '',
  ].filter(Boolean).join(' / ') || '—';
  const collected = items.map((i) => i.collected_at).filter(Boolean).sort()[0] || '';
  const specimens = [...new Set(items.map((i) => String(i.specimen || '').trim()).filter(Boolean))];
  const performedBy = [...new Set(items.map((i) => String(i.technician_name || '').trim()).filter(Boolean))];
  const verifiedBy = [...new Set(items.map((i) => String(i.status_by_name || '').trim()).filter(Boolean))];
  const abnormal = items.filter((i) => labResultFlag(i)).length;
  const pending = items.filter((i) => !String(i.result_value || '').trim()).length;

  const rows = items.map((item, index) => {
    const result = String(item.result_value ?? '').trim();
    const flag = labResultFlag(item);
    const note = String(item.result_notes || '').trim();
    const resultCell = result
      ? `<strong>${esc(result)}</strong>${flag ? ` <span class="lab-rep-flag is-${labFlagClass(flag)}">${flag}</span>` : ''}`
        + (note ? `<div class="lab-rep-note">${esc(note)}</div>` : '')
        + (item.result_at ? `<div class="lab-rep-note">${esc(UI.dateTime(item.result_at))}${item.technician_name ? ' · ' + esc(item.technician_name) : ''}</div>` : '')
      : `<span class="lab-rep-pending">Pending</span>${note ? `<div class="lab-rep-note">${esc(note)}</div>` : ''}`;
    return `<tr>
      <td class="lab-rep-num">${index + 1}</td>
      <td><strong>${esc(item.test_name || '—')}</strong></td>
      <td>${esc(item.test_code || '—')}</td>
      <td>${esc(item.specimen || '—')}</td>
      <td class="lab-rep-result">${resultCell}</td>
      <td>${esc(item.result_unit || '—')}</td>
      <td>${esc(item.reference_range || '—')}</td>
      <td>${flag ? `<span class="lab-rep-flag is-${labFlagClass(flag)}">${flag}</span>` : '—'}</td>
      <td>${esc(labPlainStatus(item))}</td>
    </tr>`;
  }).join('');

  const identity = [
    o.mrn ? 'MRN: ' + o.mrn : '',
    patientAgeSex,
    o.patient_phone ? 'Phone: ' + o.patient_phone : '',
    o.blood_group ? 'Blood group: ' + o.blood_group : '',
  ].filter(Boolean).map(esc).join('<br>');
  const request = [
    'Order: ' + (o.order_no || '—'),
    'Order date: ' + (o.created_at ? UI.dateTime(o.created_at) : (o.order_date ? UI.date(o.order_date) : '—')),
    'Referring doctor: ' + (o.doctor_name || 'Not assigned'),
    o.visit_no ? 'Visit: ' + o.visit_no : '',
    'Priority: ' + String(o.priority || 'routine').charAt(0).toUpperCase() + String(o.priority || 'routine').slice(1),
    'Order status: ' + (o.status_label || labPlainStatus({ status: o.status })),
  ].filter(Boolean).map(esc).join('<br>');
  const specimenInfo = [
    specimens.length ? 'Specimen: ' + specimens.join(', ') : '',
    collected ? 'Collected: ' + UI.dateTime(collected) : '',
    pending ? pending + ' test' + (pending === 1 ? '' : 's') + ' pending' : 'All tests resulted',
  ].filter(Boolean).map(esc).join('<br>');

  const customCss = `
    .lab-rep-bar{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin:0 0 12px}
    .lab-rep-qr{width:26mm;height:26mm;border:1px solid #94a3b8;object-fit:contain;padding:2px;background:#fff}
    .lab-rep-qr-cap{font-size:9px;color:#475569;text-align:center;margin-top:2px;font-weight:600}
    .lab-rep-meta{font-size:12px;color:#1e293b;line-height:1.55;font-weight:600}
    .lab-rep-meta strong{color:#0f172a}
    table.lab-rep-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;border:2px solid #1e3a5f;margin-top:12px}
    table.lab-rep-table th{background:#1e3a5f;color:#fff;text-align:left;padding:7px;font-size:10px;letter-spacing:.04em;text-transform:uppercase;border:1px solid #1e3a5f}
    table.lab-rep-table td{padding:7px;border:1px solid #94a3b8;font-weight:600;vertical-align:top;word-wrap:break-word}
    table.lab-rep-table tbody tr:nth-child(even) td{background:#f8fafc}
    table.lab-rep-table tr{page-break-inside:avoid}
    .lab-rep-num{width:7mm;text-align:center;color:#475569}
    .lab-rep-result{width:30mm}
    .lab-rep-note{font-size:10px;color:#475569;margin-top:3px;font-weight:500}
    .lab-rep-pending{display:inline-block;padding:1px 7px;border:1px solid #c2410c;color:#9a3412;background:#fff7ed;border-radius:999px;font-size:10px;text-transform:uppercase;letter-spacing:.05em}
    .lab-rep-flag{display:inline-block;min-width:16px;text-align:center;font-weight:800;font-size:10px;border-radius:3px;padding:1px 4px}
    .lab-rep-flag.is-high{color:#991b1b;background:#fee2e2;border:1px solid #fca5a5}
    .lab-rep-flag.is-low{color:#1d4ed8;background:#dbeafe;border:1px solid #93c5fd}
    .lab-rep-flag.is-abnormal{color:#a21caf;background:#fae8ff;border:1px solid #e879f9}
    .lab-rep-notes{margin-top:12px;border:1px solid #94a3b8;padding:9px 11px;font-size:12px;font-weight:600;page-break-inside:avoid}
    .lab-rep-notes h3{margin:0 0 4px;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#1e3a5f}
    .lab-rep-notes p{margin:0;white-space:pre-wrap;color:#1e293b}
    .lab-rep-legend{margin-top:8px;font-size:10px;color:#475569;font-weight:600}
    @media print{.lab-rep-table thead{display:table-header-group}}
  `;

  const inner = `<div class="sheet">
    <div class="sheet-body">
      ${UI.docHeader('Laboratory results report', o.order_no ? 'Report for ' + o.order_no : '', { logoSrc })}
      <style>${customCss}</style>
      <div class="lab-rep-bar">
        <div class="lab-rep-meta">${request}</div>
        ${qrSrc ? `<div><img class="lab-rep-qr" src="${esc(qrSrc)}" alt="Order verification QR">
          <div class="lab-rep-qr-cap">Scan to open this order<br>(staff login required)</div></div>` : ''}
      </div>
      <div class="stmt-parties">
        <div><h3>Patient</h3><div class="who">${esc(o.patient_name || '—')}</div><div class="meta">${identity || '—'}</div></div>
        <div><h3>Laboratory</h3><div class="who">${esc(c.legal || c.name || 'Laboratory services')}</div><div class="meta">${specimenInfo || '—'}</div></div>
      </div>
      <table class="doc lab-rep-table">
        <thead><tr>
          <th class="lab-rep-num">#</th><th>Test</th><th>Code</th><th>Specimen</th>
          <th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th><th>Status</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="9">No tests on this order.</td></tr>'}</tbody>
      </table>
      ${abnormal ? `<div class="lab-rep-legend">H = above the reference range · L = below the reference range. A flag is shown only where a numeric result and a numeric reference range are both stored.</div>` : ''}
      <div class="lab-rep-notes"><h3>Laboratory / clinical notes</h3><p>${esc(o.notes || '—')}</p></div>
      <div class="stmt-signatures">
        <div><div class="sig-line"></div>Performed by${performedBy.length ? '<br>' + performedBy.map(esc).join(', ') : ''}</div>
        <div><div class="sig-line"></div>Verified / released by${verifiedBy.length ? '<br>' + verifiedBy.map(esc).join(', ') : ''}</div>
        <div><div class="sig-line"></div>Received by</div>
      </div>
    </div>
    ${UI.printDocFooter(c, {
      thankYou: 'Laboratory results report',
      generated: 'Report generated ' + UI.dateTime(new Date()) + (o.order_no ? ' · ' + o.order_no : ''),
    })}
  </div>`;

  const html = typeof UI.wrapPrint === 'function'
    ? UI.wrapPrint(inner, { paper: 'a4', title: 'Laboratory results — ' + (o.order_no || o.id) })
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


/** Request slip for an already-saved order (list / detail print action). */
async function labPrintRequestOrder(order) {
  const o = order || {};
  if (!o.id) {
    UI.toast('Open a saved laboratory order before printing its request', 'warning');
    return;
  }
  const items = Array.isArray(o.items) ? o.items : [];
  const c = (typeof UI.companyInfo === 'function' ? UI.companyInfo() : {}) || {};
  const logoSrc = typeof UI.resolveDocLogoSrc === 'function'
    ? await UI.resolveDocLogoSrc('print').catch(() => '')
    : '';
  const qrSrc = typeof UI.qrUrl === 'function'
    ? await UI.qrUrl(labScanLink(o.id, null, o.qr_token)).catch(() => '')
    : '';
  const esc = (v) => UI.esc(v == null ? '' : v);
  const patientAgeSex = [
    o.age != null ? o.age + ' yrs' : '',
    o.gender ? String(o.gender).charAt(0).toUpperCase() + String(o.gender).slice(1) : '',
  ].filter(Boolean).join(' / ') || '—';
  const subtotal = items.reduce((sum, item) => sum + Math.round(Number(item.price || 0) * 100), 0);
  const discount = Math.max(0, Math.round(Number(o.discount_amount || 0) * 100));
  const total = o.total_amount != null ? Math.round(Number(o.total_amount) * 100) : Math.max(0, subtotal - discount);
  const money = (cents) => UI.money(cents / 100);
  const rows = items.map((item, index) => `<tr>
    <td class="lab-rep-num">${index + 1}</td>
    <td><strong>${esc(item.test_name || item.name || '—')}</strong></td>
    <td>${esc(item.test_code || '—')}</td>
    <td>${esc(item.specimen || '—')}</td>
    <td>${esc(item.reference_range || '—')}</td>
    <td>${esc(item.result_unit || '—')}</td>
    <td class="r">${money(Math.round(Number(item.price || 0) * 100))}</td>
  </tr>`).join('');
  const customCss = `
    .lab-req-meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;font-size:12px;color:#1e293b;font-weight:600;margin:0 0 12px}
    .lab-req-meta strong{color:#0f172a}
    .lab-req-bar{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
    .lab-req-qr{width:25mm;height:25mm;border:1px solid #94a3b8;object-fit:contain;padding:2px;background:#fff}
    .lab-req-qr-cap{font-size:9px;color:#475569;text-align:center;margin-top:2px;font-weight:600}
    table.lab-req-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;border:2px solid #1e3a5f}
    table.lab-req-table th{background:#1e3a5f;color:#fff;text-align:left;padding:7px;font-size:10px;text-transform:uppercase;letter-spacing:.04em;border:1px solid #1e3a5f}
    table.lab-req-table td{padding:7px;border:1px solid #94a3b8;font-weight:600;vertical-align:top}
    table.lab-req-table tbody tr:nth-child(even) td{background:#f8fafc}
    table.lab-req-table tr{page-break-inside:avoid}
    table.lab-req-table .r{text-align:right;font-variant-numeric:tabular-nums}
    .lab-req-note{margin-top:12px;border:1px solid #94a3b8;padding:9px 11px;font-size:12px;font-weight:600;page-break-inside:avoid}
    .lab-req-note h3{margin:0 0 4px;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#1e3a5f}
    .lab-req-note p{margin:0;white-space:pre-wrap}
    @media print{table.lab-req-table thead{display:table-header-group}}
  `;
  const inner = `<div class="sheet">
    <div class="sheet-body">
      ${UI.docHeader('Laboratory test request', o.order_no || '', { logoSrc })}
      <style>${customCss}</style>
      <div class="lab-req-bar">
        <div class="lab-req-meta">
          <div>Patient<br><strong>${esc(o.patient_name || '—')}</strong></div>
          <div>MRN<br><strong>${esc(o.mrn || '—')}</strong></div>
          <div>Age / Sex<br><strong>${esc(patientAgeSex)}</strong></div>
          <div>Phone<br><strong>${esc(o.patient_phone || '—')}</strong></div>
          <div>Referring doctor<br><strong>${esc(o.doctor_name || 'Not assigned')}</strong></div>
          <div>Priority<br><strong>${esc(String(o.priority || 'routine').charAt(0).toUpperCase() + String(o.priority || 'routine').slice(1))}</strong></div>
          <div>Visit<br><strong>${esc(o.visit_no || '—')}</strong></div>
          <div>Order date<br><strong>${esc(o.created_at ? UI.dateTime(o.created_at) : UI.date(o.order_date))}</strong></div>
        </div>
        ${qrSrc ? `<div><img class="lab-req-qr" src="${esc(qrSrc)}" alt="Order QR">
          <div class="lab-req-qr-cap">Scan to open this order<br>(staff login required)</div></div>` : ''}
      </div>
      <table class="doc lab-req-table">
        <thead><tr><th class="lab-rep-num">#</th><th>Test</th><th>Code</th><th>Specimen</th><th>Reference</th><th>Unit</th><th class="r">Price</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7">No tests on this order.</td></tr>'}</tbody>
      </table>
      <table class="inv-sum" style="margin-top:12px">
        <tr><td>Subtotal</td><td class="r">${money(subtotal)}</td></tr>
        ${discount ? `<tr><td>Discount</td><td class="r">−${money(discount)}</td></tr>` : ''}
        <tr class="grand"><td>Total</td><td class="r">${money(total)}</td></tr>
      </table>
      <div class="lab-req-note"><h3>Clinical notes</h3><p>${esc(o.notes || '—')}</p></div>
      <div class="stmt-signatures">
        <div><div class="sig-line"></div>Requested by${o.created_by_name ? '<br>' + esc(o.created_by_name) : ''}</div>
        <div><div class="sig-line"></div>Laboratory received by</div>
      </div>
    </div>
    ${UI.printDocFooter(c, { thankYou: 'Laboratory test request', generated: 'Printed ' + UI.dateTime(new Date()) })}
  </div>`;
  const html = typeof UI.wrapPrint === 'function'
    ? UI.wrapPrint(inner, { paper: 'a4', title: 'Laboratory request — ' + (o.order_no || o.id) })
    : inner;
  if (typeof UI.openA4View === 'function') UI.openA4View(html);
  else if (typeof UI.printFrame === 'function') UI.printFrame(html);
}

/** Fetch one saved order for a list-row print action. */
async function labFetchOrderForPrint(id) {
  try {
    const res = await AppAPI.get('/lab-orders/' + id);
    return res?.data || null;
  } catch (err) {
    UI.error(err);
    return null;
  }
}

function labPrintTubeLabels(labels, title) {
  if (!labels.length) return;
  const w = window.open('', '_blank', 'width=480,height=640');
  if (!w) {
    UI.toast('Allow pop-ups to print labels');
    return;
  }
  const body = labels.map((l) => labTubeLabelPage(l)).join('');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${UI.esc(title || 'Lab labels')}</title>
<style>
  @page { size: 50mm 25mm; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .lab-tube-label {
    width: 50mm; height: 25mm; padding: 1.2mm 2mm;
    display: flex; align-items: center; gap: 1.5mm;
    overflow: hidden; page-break-after: always;
  }
  .lab-tube-label:last-child { page-break-after: auto; }
  .lab-tube-label img { width: 16mm; height: 16mm; flex-shrink: 0; object-fit: contain; }
  .lab-tube-label-text { flex: 1; min-width: 0; line-height: 1.12; }
  .lab-tube-patient { font-size: 6.5pt; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lab-tube-test { font-size: 6pt; font-weight: 600; margin-top: 0.3mm; }
  .lab-tube-slip { font-size: 5.5pt; font-family: Consolas, monospace; margin-top: 0.3mm; }
</style></head><body>${body}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 350);
}

/** Order QR + one QR per assigned test (slip), like DABIIB MS. */
async function labOrderQrModal(orderId, focusItemId) {
  let o;
  try {
    o = (await AppAPI.get('/lab-orders/' + orderId)).data;
  } catch (err) {
    UI.error(err);
    return;
  }
  const items = o.items || [];
  const orderToken = o.qr_token || o.order_no || ('REQ-' + o.id);
  const orderQr = await UI.qrUrl(labScanLink(o.id, null, o.qr_token));
  const itemHtml = await Promise.all(items.map(async (it) => {
    const slip = it.slip_no || ('LAB-' + it.id);
    // A tube label scans to its slip number; the API resolves it back to this
    // order and this exact test, so a label can never open another patient.
    const qr = await UI.qrUrl(labScanLink(o.id, it.id, it.slip_no || ''));
    const hi = focusItemId && String(it.id) === String(focusItemId);
    return `<div class="lab-qr-item card-soft p-3${hi ? ' border border-primary' : ''}">
      <div class="fw-semibold">${UI.esc(it.test_name)}</div>
      <div class="small text-muted mb-2">${UI.esc(slip)}</div>
      <img class="lab-qr-img" src="${qr}" alt="QR ${UI.esc(it.test_name)}">
      <button type="button" class="btn btn-sm btn-outline-secondary mt-2 lab-qr-print-one"
        data-slip="${UI.esc(slip)}" data-qr="${qr}" data-label="${UI.esc(it.test_name)}"
        data-patient="${UI.esc(o.patient_name || '')}" data-mrn="${UI.esc(o.mrn || '')}">
        <i class="bi bi-printer me-1"></i>Print label</button>
    </div>`;
  }));
  const body = `
    <div class="lab-qr-modal text-center">
      <div class="lab-qr-order card-soft p-3 mb-3">
        <img class="lab-qr-img" src="${orderQr}" alt="Order QR">
        <div class="small text-muted mt-2">${UI.esc(orderToken)}</div>
        <div class="mt-1"><strong>${UI.esc(o.order_no)}</strong> · ${UI.esc(o.patient_name || '')}</div>
        <div class="text-muted small">Scan to open this lab request</div>
        <button type="button" class="btn btn-sm btn-primary mt-2" id="labQrPrintOrder"><i class="bi bi-printer me-1"></i>Print QR</button>
      </div>
      ${items.length ? `<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h6 class="text-start mb-0">Test slips (tube labels)</h6>
          <button type="button" class="btn btn-sm btn-primary" id="labQrPrintAllSlips"><i class="bi bi-printer-fill me-1"></i>Print all labels</button>
        </div>
        <p class="small text-muted text-start mb-2">Each label is <strong>50×25&nbsp;mm</strong> — sized for sample tubes and cups.</p>
        <div class="lab-qr-grid">${itemHtml.join('')}</div>` : ''}
    </div>`;
  const el = await UI.viewModal('QR code — laboratory request', body, { size: 'modal-lg' });
  el.querySelector('#labQrPrintOrder')?.addEventListener('click', () => {
    labPrintTubeLabels([{
      patientName: o.patient_name,
      mrn: o.mrn,
      testName: o.order_no + ' · Request',
      slip: orderToken,
      qr: orderQr,
    }], o.order_no + ' request');
  });
  el.querySelector('#labQrPrintAllSlips')?.addEventListener('click', () => {
    const labels = [];
    el.querySelectorAll('.lab-qr-print-one').forEach((btn) => {
      if (!btn.dataset.qr) return;
      labels.push({
        patientName: btn.dataset.patient,
        mrn: btn.dataset.mrn,
        testName: btn.dataset.label,
        slip: btn.dataset.slip,
        qr: btn.dataset.qr,
      });
    });
    labPrintTubeLabels(labels, o.order_no + ' labels');
  });
  el.querySelectorAll('.lab-qr-print-one').forEach((btn) => {
    btn.addEventListener('click', () => {
      labPrintTubeLabels([{
        patientName: btn.dataset.patient,
        mrn: btn.dataset.mrn,
        testName: btn.dataset.label,
        slip: btn.dataset.slip,
        qr: btn.dataset.qr,
      }], btn.dataset.slip || 'Lab label');
    });
  });
}

/** Test catalog tab — same category → row layout as the new lab order modal. */
async function labInitTestCatalogPage() {
  const host = document.getElementById('labCatalogHost');
  const searchEl = document.getElementById('labCatalogSearch');
  if (!host) return;
  let allTests = [];
  let query = '';
  try {
    const testsRes = await AppAPI.get('/lab-tests?per_page=500');
    allTests = UI.rowsFrom(testsRes);
  } catch (err) {
    host.innerHTML = UI.alertHtml(UI.errorHtml(err), 'danger');
    return;
  }
  const byId = new Map(allTests.map((t) => [String(t.id), t]));

  /** One row of the lab items table (category, test, range, unit, price, …). */
  function renderCatalogRow(t) {
    const active = Number(t.is_active) !== 0;
    const edit = ERP.can('labtests.manage')
      ? `<button type="button" class="btn btn-sm btn-outline-primary lab-catalog-edit" data-id="${UI.esc(String(t.id))}" title="Edit test"><i class="bi bi-pencil"></i> Edit</button>`
      : '';
    const sub = [t.code, t.specimen].filter(Boolean).map((x) => UI.esc(x)).join(' · ');
    return `<tr data-test-id="${UI.esc(String(t.id))}"${active ? '' : ' class="lab-item-inactive"'}>
      <td>${UI.esc(t.category_name || '—')}</td>
      <td><div class="fw-semibold">${UI.esc(t.name)}</div>${sub ? `<div class="small text-muted">${sub}</div>` : ''}</td>
      <td>${UI.esc(t.reference_range || '—')}</td>
      <td>${UI.esc(t.unit || '—')}</td>
      <td class="text-end">${UI.money(t.price)}</td>
      <td>${DT.statusBadge(active ? 'active' : 'inactive')}</td>
      <td>${UI.esc(t.created_by_name || '—')}</td>
      <td>${t.created_at ? UI.dateTime(t.created_at) : '—'}</td>
      <td class="text-end">${edit}</td>
    </tr>`;
  }

  function matchesQuery(t, q) {
    if (!q) return true;
    return [t.name, t.code, t.category_name, t.reference_range, t.unit, t.specimen, t.created_by_name]
      .some((v) => String(v || '').toLowerCase().includes(q));
  }

  function paint() {
    const q = query.trim().toLowerCase();
    if (!allTests.length) {
      host.innerHTML = `<div class="lab-tests-empty"><i class="bi bi-eyedropper"></i>
        No tests in the catalog. Add one with <strong>New test</strong>.</div>`;
      return;
    }
    const rows = allTests.filter((t) => matchesQuery(t, q));
    if (!rows.length) {
      host.innerHTML = `<div class="lab-tests-empty"><i class="bi bi-search"></i>
        No test matches “${UI.esc(query)}”.</div>`;
      return;
    }
    host.innerHTML = `<div class="table-responsive">
      <table class="table table-sm table-hover align-middle lab-items-table mb-0">
        <thead><tr>
          <th>Category Name</th><th>Test Name</th><th>Normal Range</th><th>Unit</th>
          <th class="text-end">Price</th><th>Status</th><th>Username</th><th>Created At</th>
          <th class="text-end">Action</th>
        </tr></thead>
        <tbody>${rows.map(renderCatalogRow).join('')}</tbody>
      </table></div>`;
    host.querySelectorAll('.lab-catalog-edit').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const row = byId.get(String(e.currentTarget.dataset.id));
        if (row) await labTestForm(row);
        await labInitTestCatalogPage();
        if (searchEl) searchEl.value = query;
      });
    });
  }

  if (searchEl && !searchEl.dataset.bound) {
    searchEl.dataset.bound = '1';
    let timer;
    searchEl.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        query = searchEl.value.trim();
        paint();
      }, 180);
    });
  }
  paint();
}

Pages.laboratory = async function (parts) {
  const tab = parts[0] || 'orders';
  const seg = (i) => String(parts[i] || '').split('?')[0];
  const tabs = [['orders', 'Lab orders'], ['pending', 'Pending tests'], ['exceptions', 'Exceptions'], ['results', 'Results'], ['tests', 'Test catalog']];
  // A scanned QR (#/laboratory/scan/<token>) resolves on the server, then opens
  // the order it belongs to. The token is opaque: no patient data is in it.
  if (tab === 'scan' && seg(1)) return Pages.labScan(seg(1));
  if (tab === 'orders' && seg(1)) return Pages.labOrderView(seg(1), labHashQuery().get('item') || '');
  if (tab === 'results-entry' && seg(1)) return Pages.labOrderResults(seg(1));
  // A result deep link opens the results screen of that order.
  if (tab === 'results' && seg(1)) return Pages.labOrderResults(seg(1));
  if (!tabs.some((t) => t[0] === tab)) return Pages.laboratory(['orders']);
  // The Test-catalog tab needs its own create button: the empty catalogue tells
  // the user to add tests here, so without it the catalog can never be filled.
  const actions = tab === 'tests'
    ? (ERP.can('labtests.manage') ? '<button class="btn btn-primary btn-sm" id="newLabTest"><i class="bi bi-plus-lg"></i> New test</button>' : '')
    : (ERP.can('laborders.create') ? '<button class="btn btn-primary btn-sm" id="newLab"><i class="bi bi-plus-lg"></i> New lab order</button>' : '');

  const isOrdersList = tab === 'orders';
  let ordersBanner = '';
  if (isOrdersList) {
    try {
      const s = (await AppAPI.get('/lab-orders/summary')).data || {};
      ordersBanner = UI.summaryCards([
        { label: 'Total requests', value: String(s.total ?? 0), icon: 'bi-clipboard2-pulse', tone: 'primary' },
        { label: 'Pending', value: String(s.pending ?? 0), icon: 'bi-clock', tone: 'warning' },
        { label: 'In progress', value: String(s.in_progress ?? 0), icon: 'bi-hourglass-split', tone: 'info' },
        { label: 'Completed', value: String(s.completed ?? 0), icon: 'bi-check2-circle', tone: 'success' },
      ]);
      ordersBanner += `<div class="card-soft filter-card no-print mb-3">
        <div class="table-filters filter-row-single">
          <select id="labOrdStatus" class="form-select form-select-sm lookup-skip" title="Status" aria-label="Status">
            <option value="">All requests</option>
            <option value="ordered">Pending</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <input type="search" id="labOrdSearch" class="form-control form-control-sm filter-grow" placeholder="Patient name or phone…" autocomplete="off" aria-label="Search patient">
          <input type="date" id="labOrdDate" class="form-control form-control-sm" title="Order date" aria-label="Order date">
          <button type="button" class="btn btn-sm btn-primary flex-shrink-0" id="labOrdApply"><i class="bi bi-funnel me-1"></i>Apply</button>
          <button type="button" class="btn btn-sm btn-outline-secondary flex-shrink-0" id="labOrdReset">Reset</button>
        </div>
      </div>`;
    } catch { /* summary optional */ }
  }

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Laboratory',
      subtitle: 'Test catalog, orders, samples and results',
      actions,
    })}
    ${UI.pills(tabs, tab, '#/laboratory/')}
    ${ordersBanner}
    ${tab === 'tests'
    ? `<div class="card-soft p-3">
        <div class="lab-tools mb-3">
          <div class="lab-search">
            <i class="bi bi-search"></i>
            <input id="labCatalogSearch" class="form-control" type="search" autocomplete="off" placeholder="Search tests by name, code, category…">
          </div>
        </div>
        <div id="labCatalogHost" class="lab-items">${UI.loading()}</div>
      </div>`
    : `<div class="table-shell"><table id="labTable" class="table table-hover w-100"></table></div>`}`;
  document.getElementById('newLab')?.addEventListener('click', () => Pages.clinicNewLabOrder());
  document.getElementById('newLabTest')?.addEventListener('click', (e) => UI.withBusy(e.currentTarget, () => labTestForm({})));

  if (tab === 'tests') {
    labInitTestCatalogPage();
    return;
  }

  const extra = {};
  if (tab === 'pending') extra.range = 'pending';
  // Results: every order that has at least one saved result (a partly resulted
  // order is shown with its real derived status — never mislabelled as pending).
  else if (tab === 'results') extra.has_results = 1;
  // "Exceptions" lists the orders that need a decision at the bench — a lost,
  // rejected or uncollected sample, or a patient who left / refused.
  else if (tab === 'exceptions') extra.exceptions = 1;

  const ordersList = isOrdersList;
  const canProcess = ERP.can('laborders.process');
  const isResults = tab === 'results';
  // One definition per cell keeps the three lists visually identical.
  const doctorCell = (v, _, r) => `<div>${UI.esc(v || 'Not assigned')}</div>`
    + (v && r.doctor_source === 'visit' ? '<div class="small text-muted">from visit</div>' : '');
  const testsCell = (r) => `${Number(r.completed_count || 0)} / ${Number(r.test_count || 0)}`
    + (Number(r.exception_count) ? ` <span class="status-badge status-recollection-required">${Number(r.exception_count)} exception${Number(r.exception_count) === 1 ? '' : 's'}</span>` : '');
  const qrButton = (r) => `<button type="button" class="btn btn-sm btn-outline-primary" data-dt-act="qr" data-id="${UI.esc(r.id)}" title="QR codes / tube labels"><i class="bi bi-qr-code me-1"></i>QR</button>`;
  // The action column is a fixed 32px icon grid: a label printed beside the icon
  // spills out of the button. Every row action therefore shows its icon only and
  // explains itself through its tooltip / aria-label.
  const printAction = { act: 'printRequest', title: 'Print request slip', icon: 'bi-printer', class: 'btn-outline-dark' };
  const reportAction = { act: 'printReport', title: 'Print results report', icon: 'bi-file-earmark-medical', class: 'btn-outline-dark' };

  const listColumns = ordersList ? [
    { title: 'Request', data: 'order_no', render: (v, _, r) => UI.idLink(v, { href: '#/laboratory/orders/' + r.id }) },
    { title: 'Date', data: 'created_at', render: (v, _, r) => UI.dateTime(v || r.order_date) },
    { title: 'Patient', data: 'patient_name', render: (v, _, r) => `<div>${UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard')}</div>${r.patient_phone ? `<div class="small text-muted">${UI.esc(r.patient_phone)}</div>` : ''}` },
    { title: 'Referring doctor', data: 'doctor_name', render: doctorCell },
    { title: 'Total', data: 'total_amount', className: 'text-end', render: (v) => UI.money(v) },
    { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    { title: 'QR', data: null, orderable: false, searchable: false, className: 'text-center no-print', render: (_, __, r) => qrButton(r) },
    DT.actionCol((r) => DT.rowActions(r, [
      { act: 'view', title: 'View order', icon: 'bi-eye', class: 'btn-outline-primary' },
      // A saved result can always be viewed/printed; an in-progress order opens
      // the same screen to enter results.
      canProcess && String(r.status) !== 'cancelled' ? { act: 'results', title: 'View / enter results', icon: 'bi-clipboard2-pulse', class: 'btn-outline-success' } : null,
      canProcess && String(r.status) === 'ordered' ? { act: 'start', title: 'Start (collect samples)', icon: 'bi-play-fill', class: 'btn-warning' } : null,
      // Printing stays one click away in the row's ⋯ menu instead of widening
      // the action column with a second and third button.
      { ...printAction, more: true },
      Number(r.completed_count) > 0 ? { ...reportAction, more: true } : null,
    ].filter(Boolean))),
  ] : isResults ? [
    { title: 'Order', data: 'order_no', render: (v, _, r) => UI.idLink(v, { href: '#/laboratory/orders/' + r.id }) },
    { title: 'Patient', data: 'patient_name', render: (v, _, r) => `${UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard')}${r.mrn ? `<div class="small text-muted">${UI.esc(r.mrn)}</div>` : ''}` },
    { title: 'Referring doctor', data: 'doctor_name', render: doctorCell },
    { title: 'Ordered', data: 'order_date', render: (v) => UI.date(v) },
    { title: 'Results', data: null, className: 'text-end', render: (_, __, r) => testsCell(r) },
    { title: 'Last result', data: 'last_result_at', render: (v) => (v ? UI.dateTime(v) : '<span class="text-muted">—</span>') },
    { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    DT.actionCol((r) => DT.rowActions(r, [
      { act: 'openResult', title: 'View saved results', icon: 'bi-eye', class: 'btn-outline-primary' },
      Number(r.completed_count) > 0 ? { ...reportAction, more: true } : null,
      { act: 'view', title: 'Open order', icon: 'bi-folder2-open', more: true },
      { act: 'qr', title: 'QR codes / tube labels', icon: 'bi-qr-code', more: true },
    ].filter(Boolean))),
  ] : [
    { title: 'Order', data: 'order_no', render: (v, _, r) => UI.idLink(v, { href: '#/laboratory/orders/' + r.id }) },
    { title: 'Patient', data: 'patient_name', render: (v, _, r) => UI.nameLink('#/patients/' + r.patient_id, v, 'bi-person-vcard') },
    { title: 'Referring doctor', data: 'doctor_name', render: doctorCell },
    { title: 'Date', data: 'order_date', render: (v) => UI.date(v) },
    { title: 'Tests', data: null, className: 'text-end', render: (_, __, r) => testsCell(r) },
    { title: 'Priority', data: 'priority', render: (v) => (v === 'urgent' ? '<span class="status-badge status-cancelled">Urgent</span>' : UI.esc(v)) },
    { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
    DT.actionCol((r) => DT.rowActions(r, [
      { act: 'view', title: 'Open order', icon: 'bi-eye', class: 'btn-outline-primary' },
      canProcess && String(r.status) !== 'cancelled' ? { act: 'results', title: 'View / enter results', icon: 'bi-clipboard2-pulse', class: 'btn-outline-success' } : null,
      { ...printAction, more: true },
      Number(r.completed_count) > 0 ? { ...reportAction, more: true } : null,
      { act: 'qr', title: 'QR codes / tube labels', icon: 'bi-qr-code', more: true },
    ].filter(Boolean))),
  ];

  const dt = DT.server('#labTable', {
    url: '/lab-orders',
    buttons: true,
    extra,
    columns: listColumns,
  });

  if (ordersList) {
    const applyFilters = () => {
      const sel = document.getElementById('labOrdStatus')?.value || '';
      const patch = {
        search: document.getElementById('labOrdSearch')?.value?.trim() || '',
        date: document.getElementById('labOrdDate')?.value || '',
        status: '',
        in_progress: '',
      };
      if (sel === 'in_progress') patch.in_progress = '1';
      else if (sel) patch.status = sel;
      dt?.setExtra?.(patch);
    };
    document.getElementById('labOrdApply')?.addEventListener('click', applyFilters);
    document.getElementById('labOrdReset')?.addEventListener('click', () => {
      const st = document.getElementById('labOrdStatus');
      const q = document.getElementById('labOrdSearch');
      const d = document.getElementById('labOrdDate');
      if (st) st.value = '';
      if (q) q.value = '';
      if (d) d.value = '';
      dt?.setExtra?.({ status: '', in_progress: '', date: '', search: '' });
    });
    document.getElementById('labOrdSearch')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyFilters(); }
    });
  }

  // One handler map for every laboratory list (orders / pending / exceptions /
  // results). Each action always uses the row's own id — never the first row.
  setTimeout(() => {
    DT.on('#labTable', {
      view(row) { location.hash = '#/laboratory/orders/' + row.id; },
      openResult(row) { location.hash = '#/laboratory/results-entry/' + row.id; },
      results(row) { location.hash = '#/laboratory/results-entry/' + row.id; },
      async printRequest(row) {
        const order = await labFetchOrderForPrint(row.id);
        if (order) await labPrintRequestOrder(order);
      },
      async printReport(row) {
        const order = await labFetchOrderForPrint(row.id);
        if (order) await labPrintResultReport(order);
      },
      async start(row) {
        const ok = await UI.confirmApi({
          title: 'Start this request?',
          text: 'All pending tests will be marked as sample collected (in progress).',
          confirmText: 'Yes, start it',
          request: () => AppAPI.post('/lab-orders/' + row.id + '/start', {}),
          success: 'Lab order started',
        });
        if (ok) dt.ajax.reload(null, false);
      },
      qr(row) { void labOrderQrModal(row.id); },
    });
  }, 60);
};

/**
 * QR entry point: `#/laboratory/scan/<token>`.
 *
 * The server resolves the opaque token (order scan id or tube slip number) for
 * the current company and the caller's `laborders.view` permission, so a copied
 * code cannot open another patient's order. A wrong/expired code gets a clear
 * message and a way back instead of a dead screen.
 */
Pages.labScan = async function (token) {
  const page = document.getElementById('page');
  const back = '<a class="btn btn-sm btn-outline-primary" href="#/laboratory"><i class="bi bi-arrow-left me-1"></i>Back to laboratory</a>';
  try {
    const res = await AppAPI.get('/lab-orders/scan/' + encodeURIComponent(String(token || '')));
    const d = res?.data || {};
    if (!d.id) throw new Error('This QR code does not match a laboratory order');
    const focus = d.item_id ? '?item=' + encodeURIComponent(String(d.item_id)) : '';
    const target = '#/laboratory/orders/' + d.id + focus;
    if (typeof location.replace === 'function') location.replace(target);
    else location.hash = target;
  } catch (err) {
    if (page) {
      page.innerHTML = `${UI.pageHead({ title: 'Laboratory scan', subtitle: 'QR / barcode lookup', back: '#/laboratory' })}
        <div class="card-soft p-4 text-center">
          <i class="bi bi-qr-code-scan" style="font-size:42px;color:var(--danger)"></i>
          <h6 class="mt-3 mb-1">This code could not be opened</h6>
          <p class="text-muted mb-3">${UI.esc(UI.cleanMessage ? UI.cleanMessage(err?.message || err) : (err?.message || 'Unknown QR code'))}</p>
          <p class="small text-muted">A laboratory QR belongs to one saved request of this clinic. Ask the laboratory desk for a reprinted label if the code is damaged.</p>
          ${back}
        </div>`;
    }
  }
};

/**
 * Wire one inline “+ Add New” panel to its select.
 *
 * The POST happens immediately so the option survives a cancelled test, the
 * form is never submitted by Enter inside the panel, and every other field on
 * the test form is left untouched. A duplicate name is simply selected — the
 * server returns the existing row, so two clicks cannot create two options.
 */
function labBindOptionAdd(el, cfg) {
  const sel = el.querySelector(cfg.select);
  const btn = el.querySelector(cfg.button);
  const panel = el.querySelector(cfg.panel);
  const input = el.querySelector(cfg.input);
  const save = el.querySelector(cfg.save);
  const cancel = el.querySelector(cfg.cancel);
  const error = el.querySelector(cfg.error);
  if (!sel || !btn || !panel || !input || !save) return;

  const close = () => {
    panel.hidden = true;
    input.classList.remove('is-invalid');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  };
  const fail = (message) => {
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
    input.classList.add('is-invalid');
    input.focus();
  };
  const selectName = (name) => {
    let opt = Array.from(sel.options).find((o) => o.value === name);
    if (!opt) {
      opt = new Option(name, name, true, true);
      sel.appendChild(opt);
    }
    opt.selected = true;
    if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) {
      // Select2 caches the option list at init, so a row appended after the
      // form opened only becomes selectable after a re-init.
      if (typeof UI.initSelect2 === 'function') UI.initSelect2(sel);
      $(sel).val(name).trigger('change');
    } else {
      sel.value = name;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) {
      try { $(sel).select2('close'); } catch { /* ignore */ }
    }
    input.value = '';
    close();
    panel.hidden = false;
    input.focus();
  });
  cancel?.addEventListener('click', close);

  const submit = async () => {
    if (save.disabled) return;
    const name = String(input.value || '').trim().replace(/\s+/g, ' ');
    if (!name) return fail('Enter a ' + cfg.label.toLowerCase() + ' name');
    if (name.length > cfg.max) return fail('Max ' + cfg.max + ' characters');

    const existing = Array.from(sel.options)
      .find((o) => o.value.toLowerCase() === name.toLowerCase());
    if (existing) {
      selectName(existing.value);
      close();
      UI.toast(cfg.label + ' already exists — selected it');
      return;
    }

    save.disabled = true;
    input.disabled = true;
    const label = save.innerHTML;
    save.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving';
    try {
      const res = await AppAPI.post(cfg.endpoint, { name });
      const row = res?.data || {};
      const savedName = String(row.name || name).trim();
      selectName(savedName);
      close();
      UI.toast(cfg.label + (row.existing ? ' already exists — selected it' : ' added'));
    } catch (err) {
      fail(err?.payload?.errors?.name || err?.message || ('Could not save the ' + cfg.label.toLowerCase()));
    } finally {
      save.disabled = false;
      input.disabled = false;
      save.innerHTML = label;
    }
  };
  save.addEventListener('click', submit);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      ev.stopPropagation();
      submit();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  });
}


async function labTestForm(row = {}) {
  const isEdit = !!row.id;
  let cats = [];
  try { cats = UI.rowsFrom(await AppAPI.get('/lab-test-categories')); } catch { /* ignore */ }

  // Specimen types and units are company catalogues. A failed read falls back
  // to the built-in starter lists, so the form still works offline; a value
  // already on the row is always selectable (see labCatalogOptionsHtml).
  let specimenNames = LAB_SPECIMENS.slice();
  let unitNames = LAB_UNITS.slice();
  try {
    const [specRes, unitRes] = await Promise.all([
      AppAPI.get('/lab-specimens?per_page=500'),
      AppAPI.get('/lab-units?per_page=500'),
    ]);
    const specRows = UI.rowsFrom(specRes);
    const unitRows = UI.rowsFrom(unitRes);
    if (specRows.length) specimenNames = labCatalogOptionNames(specRows);
    if (unitRows.length) unitNames = labCatalogOptionNames(unitRows);
  } catch { /* built-in lists are enough to open the form */ }

  const isAvailable = Number(row.is_active) !== 0;
  const priceValue = row.price != null && row.price !== '' ? UI.moneyInput(row.price) : '';
  const el = await UI.modalForm(isEdit ? 'Edit lab item' : 'Lab items registration', `
    <div class="lab-form">
      <div class="lab-form-head">
        <div>
          <span>Name, normal range, unit and price are reused by every new lab order.</span>
        </div>
      </div>
      <div class="lab-form-grid">
        <div class="lab-form-item lab-col-12">
          <label class="form-label" id="labCategoryLabel">Category</label>
          <div class="lab-cat-cards" id="labCategoryCards" role="radiogroup" aria-labelledby="labCategoryLabel">
            ${labCategoryCardsHtml(cats, row.category_id)}
            <button type="button" class="lab-cat-card lab-cat-card-add" id="labNewCategory">
              <span class="lab-cat-card-ico"><i class="bi bi-plus-lg"></i></span>
              <span class="lab-cat-card-name">New category</span>
            </button>
          </div>
          <select id="labTestCategory" name="category_id" class="lab-cat-native lookup-skip" tabindex="-1" aria-hidden="true">
            <option value="">Uncategorized</option>
            ${cats.map((c) => `<option value="${UI.esc(c.id)}"${String(c.id) === String(row.category_id) ? ' selected' : ''}>${UI.esc(c.name)}</option>`).join('')}
          </select>
          <div class="lab-form-hint lab-cat-row">
            <span>Pick a card — the same group is used on the order screen.</span>
          </div>
        </div>
        <div class="lab-form-item lab-col-6">
          <label class="form-label" for="labTestName">Test Name <span class="req-star">*</span></label>
          <div class="input-group">
            <span class="input-group-text"><i class="bi bi-clipboard2-pulse"></i></span>
            <input id="labTestName" name="name" class="form-control" required autocomplete="off" value="${UI.esc(row.name || '')}" placeholder="e.g. Complete Blood Count">
          </div>
          <div class="lab-form-hint">Printed on the order slip, the worklist and the report.</div>
        </div>
        <div class="lab-form-item lab-col-4">
          <label class="form-label" for="labTestRange">Normal Range</label>
          <div class="input-group">
            <span class="input-group-text"><i class="bi bi-bullseye"></i></span>
            <input id="labTestRange" name="reference_range" class="form-control" autocomplete="off" value="${UI.esc(row.reference_range || '')}" placeholder="70 – 110">
          </div>
          <div class="lab-form-hint">A range (70 – 110), &lt; 5, &gt; 40 or “See report”.</div>
        </div>
        <div class="lab-form-item lab-col-4">
          <label class="form-label" for="labTestUnit">Test Unit</label>
          <div class="lab-opt-row">
            <select id="labTestUnit" name="unit" class="form-select lab-opt-select lookup-skip">${labUnitOptions(row.unit, unitNames)}</select>
            <button type="button" class="btn btn-outline-primary lab-opt-add lab-opt-add-icon" id="labUnitAdd" title="Add a new test unit" aria-label="Add a new test unit">
              <i class="bi bi-plus-lg"></i>
            </button>
          </div>
          ${labOptionAddPanel('unit', 'Test unit', 40)}
          <div class="lab-form-hint">Printed next to every result value.</div>
        </div>
        <div class="lab-form-item lab-col-4">
          <label class="form-label" for="labTestSpecimen">Specimen</label>
          <div class="lab-opt-row">
            <select id="labTestSpecimen" name="specimen" class="form-select lab-opt-select lookup-skip">${labCatalogOptionsHtml(specimenNames, row.specimen, 'Select specimen')}</select>
            <button type="button" class="btn btn-outline-primary lab-opt-add lab-opt-add-icon" id="labSpecimenAdd" title="Add a new specimen" aria-label="Add a new specimen">
              <i class="bi bi-plus-lg"></i>
            </button>
          </div>
          ${labOptionAddPanel('specimen', 'Specimen', 80)}
          <div class="lab-form-hint">Blood, serum, plasma, urine, stool, swab…</div>
        </div>
        <div class="lab-form-item lab-col-4">
          <label class="form-label" for="labTestPrice">Price</label>
          <div class="input-group">
            <span class="input-group-text"><i class="bi bi-cash-coin"></i></span>
            <input id="labTestPrice" name="price" type="number" step="0.01" min="0" class="form-control" value="${UI.esc(priceValue)}" placeholder="0.00">
          </div>
          <div class="lab-form-hint">Charged per test on every new order.</div>
        </div>
        <div class="lab-form-item lab-col-4">
          <label class="form-label" for="labTestActive">Status</label>
          <select id="labTestActive" name="is_active" class="form-select">
            <option value="1"${isAvailable ? ' selected' : ''}>Active</option>
            <option value="0"${isAvailable ? '' : ' selected'}>Inactive</option>
          </select>
          <div class="lab-form-hint">Inactive items stay on old orders but leave the picker.</div>
        </div>
        <details class="lab-extra lab-col-12"${isEdit && row.code ? ' open' : ''}>
          <summary><i class="bi bi-sliders2"></i> Optional details</summary>
          <div class="lab-form-grid">
            <div class="lab-form-item lab-col-4">
              <label class="form-label" for="labTestCode">Code</label>
              <input id="labTestCode" name="code" class="form-control" autocomplete="off" value="${UI.esc(row.code || '')}" placeholder="Auto if empty">
              <div class="lab-form-hint">Left blank, a code is made from the name.</div>
            </div>
          </div>
        </details>
      </div>
    </div>`, async (d) => {
    // The Status picklist posts "1" (Active) or "0" (Inactive); anything the
    // service does not recognise falls back to active (see labFlag()).
    const inactive = Number(d.is_active) === 0 || d.is_active === false;
    d.is_active = inactive ? 0 : 1;
    // The server is the only thing that confirms the insert: the success toast
    // and the modal close both wait for it (see UI.modalForm).
    const res = isEdit
      ? await AppAPI.put('/lab-tests/' + row.id, d)
      : await AppAPI.post('/lab-tests', d);
    const saved = res?.data || {};
    UI.toast(isEdit
      ? 'Test updated'
      : (saved.code
        ? `Test added as ${saved.code}${inactive ? ' — inactive, hidden from new orders' : ''}`
        : 'Test added'));
    // SPA refresh: the catalogue is re-read and an active test is immediately in
    // the New lab order picker (it queries /lab-tests?active=1 on open).
    ERP.route();
  }, { size: 'modal-lg', submitText: isEdit ? 'Save changes' : 'Create test', busyText: 'Saving test...' });

  el.querySelector('.modal-title')?.insertAdjacentHTML('afterbegin', '<i class="bi bi-eyedropper me-2"></i>');

  // ---- specimen / test-unit catalogues: searchable + inline add ------------
  // Both selects are tagged lookup-skip so the shared lookup binder leaves them
  // alone; their "+ Add New" panels post to the dedicated endpoints and select
  // the returned row without closing or resetting the test form.
  labBindOptionAdd(el, {
    select: '#labTestSpecimen',
    button: '#labSpecimenAdd',
    panel: '#labSpecimenAddPanel',
    input: '#labSpecimenNewName',
    save: '#labSpecimenSave',
    cancel: '#labSpecimenCancel',
    error: '#labSpecimenError',
    endpoint: '/lab-specimens',
    label: 'Specimen',
    max: 80,
  });
  labBindOptionAdd(el, {
    select: '#labTestUnit',
    button: '#labUnitAdd',
    panel: '#labUnitAddPanel',
    input: '#labUnitNewName',
    save: '#labUnitSave',
    cancel: '#labUnitCancel',
    error: '#labUnitError',
    endpoint: '/lab-units',
    label: 'Test unit',
    max: 40,
  });
  [el.querySelector('#labTestSpecimen'), el.querySelector('#labTestUnit')].forEach((sel) => {
    if (sel && typeof UI.initSelect2 === 'function') UI.initSelect2(sel);
  });



  // ---- category cards + quick-add ------------------------------------------
  const catSel = el.querySelector('#labTestCategory');
  const catCards = el.querySelector('#labCategoryCards');
  const syncCategoryCards = () => {
    const current = String(catSel?.value ?? '');
    catCards?.querySelectorAll('.lab-cat-card[data-cat-id]').forEach((card) => {
      const on = String(card.dataset.catId ?? '') === current;
      card.classList.toggle('is-on', on);
      card.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  };
  const pickCategory = (id) => {
    if (!catSel) return;
    catSel.value = String(id ?? '');
    syncCategoryCards();
    if (window.jQuery) {
      try { window.jQuery(catSel).trigger('change'); } catch { /* native select */ }
    }
  };
  catCards?.addEventListener('click', (ev) => {
    const card = ev.target?.closest?.('.lab-cat-card[data-cat-id]');
    if (!card) return;
    pickCategory(card.dataset.catId);
  });
  catSel?.addEventListener('change', syncCategoryCards);
  syncCategoryCards();

  el.querySelector('#labNewCategory')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      // The shared quick-add posts to /lab-test-categories (UI.lookups.lab_category),
      // buries this modal, saves, and reloads the select with the new category
      // already selected. Without that lookup it used to answer
      // "Cannot add this record here".
      const added = await UI.quickAdd?.('lab_category', catSel);
      if (added?.id) {
        // Belt and braces: the shared reload already selected it, but if the
        // option list was rebuilt elsewhere, make sure the new row is chosen.
        try {
          const opts = catSel?.options ? Array.from(catSel.options) : [];
          if (!opts.some((o) => String(o.value) === String(added.id))) {
            catSel.appendChild(new Option(added.name || 'Category', String(added.id)));
          }
          const exists = catCards
            ? [...catCards.querySelectorAll('.lab-cat-card[data-cat-id]')]
              .some((card) => String(card.dataset.catId) === String(added.id))
            : true;
          if (catCards && !exists) {
            const addBtn = catCards.querySelector('#labNewCategory');
            const cardHtml = labCategoryCardHtml({ id: added.id, name: added.name || 'Category' }, added.id);
            if (addBtn) addBtn.insertAdjacentHTML('beforebegin', cardHtml);
            else catCards.insertAdjacentHTML('beforeend', cardHtml);
          }
          pickCategory(added.id);
        } catch { /* the shared reload already handled the select */ }
        UI.toast('Category "' + (added.name || '') + '" added');
      }
    } finally {
      btn.disabled = false;
    }
  });
}

/**
 * Reason prompts the laboratory actually writes down. Offered as a datalist in
 * the status modal so a reason is typed once, not invented every time — free
 * text is always allowed as well.
 */
const LAB_REASON_HINTS = {
  sample_not_collected: ['Patient not available', 'Difficult collection', 'Equipment unavailable', 'Other'],
  sample_lost: ['Sample lost in laboratory', 'Sample mislabeled', 'Sample misplaced', 'Transport issue', 'Other'],
  sample_rejected: ['Insufficient sample', 'Wrong container', 'Hemolysis', 'Contamination', 'Incorrect labeling', 'Expired sample', 'Damaged container', 'Other'],
  recollection_required: ['New sample required', 'Previous sample unsuitable', 'Patient asked to return', 'Other'],
  patient_refused: ['Patient refused blood sample collection', 'Patient refused urine sample', 'Patient declined after consent', 'Other'],
  patient_left: ['Patient left before sample collection', 'Patient left without informing staff', 'Other'],
  patient_did_not_return: ['Patient did not return for recollection', 'Patient unreachable for recollection', 'Other'],
  cancelled: ['Ordered in error', 'Test no longer required', 'Duplicate order', 'Other'],
};

/**
 * Laboratory order detail — the bench working screen.
 *
 * Everything the lab needs about one order and nothing else:
 *
 *   • Details: patient, MRN, doctor, visit, priority, total — and the *derived*
 *     order status, which is never set by hand but computed from the tests.
 *   • Tests & results: one row per test with its own status badge, the reason of
 *     any exception and only the actions that status allows — Collect, Process,
 *     Enter result, Update status, Request recollection, View details.
 *   • Status history: every transition with reason, notes, user and time, read
 *     from the shared audit trail (there is no second history table).
 *
 * Every mutation returns the whole order and repaints from that payload. Changes
 * made at another station arrive through the existing realtime bus scoped to this
 * order and repaint the same payload in place: no browser refresh, ever.
 */
Pages.labOrderView = async function (id, focusItemId) {
  let o;
  try {
    o = (await AppAPI.get('/lab-orders/' + id)).data;
  } catch (err) { UI.error(err); return; }
  if (!o) { UI.error(new Error('Lab order not found')); return; }

  const canProcess = ERP.can('laborders.process');
  let busy = false;      // one mutation at a time — no duplicate submissions
  let selfWrite = 0;     // our own audit event must not repaint the page twice
  let fetching = false;
  // Which slice of the tests table is on screen. Kept outside paint() so a
  // result saved on the bench does not throw the bench user back to "All".
  let testFilter = 'all';
  let testSearch = '';

  const kv = (label, value, icon) => `<div class="profile-kv"><i class="bi ${icon}"></i><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
  const items = () => o.items || [];
  const findItem = (itemId) => items().find((row) => String(row.id) === String(itemId)) || null;

  /**
   * A test can take a result only while it is waiting for one. The backend says
   * so per row (`can_enter_result`); the status list is the fallback for an
   * older payload. A released result is corrected through Amend instead.
   */
  const canEnterResult = (item) => (item.can_enter_result !== undefined
    ? !!item.can_enter_result
    : ['ordered', 'sample_collected', 'processing'].includes(String(item.status)));
  /** Tests still waiting for a result — the ones "Enter results" fills in. */
  const enterableItems = () => items().filter(canEnterResult);

  /** Sample trouble: a human has to decide before this test can move on. */
  const LAB_EXCEPTION_ITEM_STATUSES = [
    'sample_not_collected', 'sample_rejected', 'sample_lost',
    'recollection_required', 'patient_refused', 'patient_left', 'patient_did_not_return',
  ];
  /** Where a test row belongs in the table filter above the tests. */
  function itemBucket(item) {
    const status = String(item.status || '');
    if (status === 'completed') return 'completed';
    if (status === 'cancelled') return 'closed';
    if (LAB_EXCEPTION_ITEM_STATUSES.includes(status)) return 'exceptions';
    if (['sample_collected', 'processing'].includes(status)) return 'bench';
    return 'pending';
  }

  const canCancel = ERP.can('laborders.create');

  /** Counters above the table: what the bench has to keep an eye on. */
  function flowChips() {
    const c = o.counts || {};
    const chip = (icon, label, value, tone) => `<span class="lab-flow-chip${tone ? ' is-' + tone : ''}"><i class="bi ${icon}"></i>${label} <strong>${UI.esc(String(value || 0))}</strong></span>`;
    return `<div class="lab-flow">${[
      chip('bi-clipboard2-pulse', 'Tests', c.tests, ''),
      chip('bi-check2-circle', 'Completed', c.completed, 'ok'),
      chip('bi-gear', 'On the bench', c.in_progress, ''),
      chip('bi-hourglass', 'Not started', c.pending, ''),
      c.exceptions ? chip('bi-exclamation-octagon', 'Sample exceptions', c.exceptions, 'warn') : '',
      c.closed ? chip('bi-slash-circle', 'Closed without result', c.closed, 'danger') : '',
    ].filter(Boolean).join('')}</div>`;
  }

  /** The reason / notes line printed under a status badge. */
  function reasonLine(item) {
    if (!item.status_reason && !item.status_notes) return '';
    return '<span class="lab-test-reason">' + [item.status_reason, item.status_notes]
      .filter(Boolean).map((t) => UI.esc(t)).join(' · ') + '</span>';
  }

  /**
   * Context-aware actions for one test. A cancelled / refused / lost test offers
   * no result entry; a completed one offers its result instead; a lost, rejected
   * or uncollectable sample offers the recollection request.
   */
  function itemActions(item) {
    const status = String(item.status || '');
    const canResult = canEnterResult(item);
    const out = [];
    if (canProcess) {
      if (['ordered', 'recollection_required', 'sample_not_collected'].includes(status)) {
        out.push(`<button type="button" class="btn btn-sm btn-outline-warning lab-collect" data-id="${item.id}">${status === 'ordered' ? 'Collect' : 'Collect new sample'}</button>`);
      }
      if (status === 'sample_collected') {
        out.push(`<button type="button" class="btn btn-sm btn-warning lab-process" data-id="${item.id}">Process</button>`);
      }
      if (canResult) {
        out.push(`<button type="button" class="btn btn-sm btn-success lab-result" data-id="${item.id}" data-name="${UI.esc(item.test_name)}" data-unit="${UI.esc(item.result_unit || '')}" data-ref="${UI.esc(item.reference_range || '')}">Enter result</button>`);
      }
      // A released result is corrected through the audited Amend action — never
      // through Enter result, which the backend refuses for a completed test.
      if (item.can_amend_result) {
        out.push(`<button type="button" class="btn btn-sm btn-outline-info lab-amend" data-id="${item.id}"><i class="bi bi-pencil-square me-1"></i>Amend result</button>`);
      }
      if (item.can_request_recollection) {
        out.push(`<button type="button" class="btn btn-sm btn-outline-secondary lab-recollect" data-id="${item.id}">Request recollection</button>`);
      }
      if ((item.allowed_transitions || []).length) {
        out.push(`<button type="button" class="btn btn-sm btn-outline-secondary lab-status" data-id="${item.id}" data-name="${UI.esc(item.test_name)}">Update status</button>`);
      }
    }
    out.push(`<button type="button" class="btn btn-sm btn-outline-primary lab-view" data-id="${item.id}" data-name="${UI.esc(item.test_name)}">${status === 'completed' ? 'View result' : 'View details'}</button>`);
    return out.join('');
  }

  /** The audit trail of this order: newest first, reason and user included. */
  function historyPanel() {
    const rows = o.history || [];
    const icon = (h) => {
      if (h.action === 'CREATE') return 'bi-clipboard-plus';
      if (h.action === 'RESULT') return 'bi-clipboard2-check';
      if (h.action === 'RECOLLECT') return 'bi-arrow-repeat';
      if (h.action === 'CANCEL') return 'bi-x-octagon';
      return h.to_status === 'completed' ? 'bi-check2-circle' : 'bi-arrow-right-circle';
    };
    const tone = (h) => {
      if (h.to_status === 'completed') return 'is-ok';
      if (h.action === 'RESULT') return 'is-ok';
      return LAB_REASON_HINTS[h.to_status] ? 'is-danger' : '';
    };
    return `<div class="card-soft p-4 mt-3">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h6 class="mb-0"><i class="bi bi-clock-history me-2"></i>Status history</h6>
        <span class="text-muted small">${UI.esc(rows.length + (rows.length === 1 ? ' event' : ' events'))}</span>
      </div>
      ${rows.length ? `<ul class="lab-timeline mb-0">${rows.map((h) => `<li class="lab-th">
        <span class="lab-th-ico ${tone(h)}"><i class="bi ${icon(h)}"></i></span>
        <div class="lab-th-body">
          <div class="lab-th-head"><strong>${UI.esc(h.label)}</strong><span>${UI.esc(UI.dateTime(h.at))}</span></div>
          ${h.test_name ? `<div class="lab-th-line">Test: <b>${UI.esc(h.test_name)}</b></div>` : ''}
          ${h.reason ? `<div class="lab-th-line">Reason: <b>${UI.esc(h.reason)}</b></div>` : ''}
          ${h.notes ? `<div class="lab-th-line">Notes: ${UI.esc(h.notes)}</div>` : ''}
          ${h.value ? `<div class="lab-th-line">Result: <b>${UI.esc(h.value)}</b></div>` : ''}
          <div class="lab-th-who">by ${UI.esc(h.user_name || 'System')}</div>
        </div></li>`).join('')}</ul>`
      : '<div class="text-muted small">No activity recorded yet.</div>'}
    </div>`;
  }

  /**
   * Filter chips + search above the tests table. Filtering happens in the
   * browser, so the bench can hide the tests whose result is already released
   * without a round trip and without losing the row actions.
   */
  function testsToolbar() {
    const counts = { all: items().length, pending: 0, bench: 0, completed: 0, exceptions: 0, closed: 0 };
    items().forEach((i) => { counts[itemBucket(i)] = (counts[itemBucket(i)] || 0) + 1; });
    const chip = (key, label, icon) => `<button type="button" class="lab-filter-chip${testFilter === key ? ' active' : ''}" data-test-filter="${key}"><i class="bi ${icon}"></i>${label}<span>${counts[key] || 0}</span></button>`;
    return `<div class="lab-tests-toolbar">
      <div class="lab-tests-filters" role="group" aria-label="Filter tests">
        ${chip('all', 'All', 'bi-grid')}
        ${chip('pending', 'Awaiting sample', 'bi-hourglass')}
        ${chip('bench', 'On the bench', 'bi-gear')}
        ${chip('completed', 'Completed', 'bi-check2-circle')}
        ${chip('exceptions', 'Exceptions', 'bi-exclamation-octagon')}
        ${counts.closed ? chip('closed', 'Closed', 'bi-slash-circle') : ''}
      </div>
      <div class="lab-tests-search">
        <i class="bi bi-search"></i>
        <input type="search" id="labTestSearch" class="form-control form-control-sm" placeholder="Test name or code…" value="${UI.esc(testSearch)}" aria-label="Search tests">
      </div>
    </div>`;
  }

  /** Paint the current chip + search over the rows already in the table. */
  function applyTestFilter() {
    const body = document.getElementById('labTestsBody');
    if (!body) return;
    const query = String(testSearch || '').trim().toLowerCase();
    let shown = 0;
    body.querySelectorAll('tr[data-item-id]').forEach((tr) => {
      const bucket = tr.dataset.bucket || 'pending';
      const text = String(tr.dataset.search || '');
      const visible = (testFilter === 'all' || bucket === testFilter) && (!query || text.includes(query));
      tr.hidden = !visible;
      if (visible) shown += 1;
    });
    const empty = document.getElementById('labTestsEmpty');
    if (empty) empty.hidden = shown > 0 || !items().length;
    const count = document.getElementById('labTestsCount');
    if (count) count.textContent = shown + (shown === 1 ? ' test shown' : ' tests shown');
    document.querySelectorAll('[data-test-filter]').forEach((chipBtn) => {
      chipBtn.classList.toggle('active', chipBtn.dataset.testFilter === testFilter);
    });
  }

  /** Repaint the page from the current order payload and rebind its actions. */
  function paint() {
    const doneCount = items().filter((i) => String(i.status) === 'completed').length;
    // A bucket that no longer has a row (a test completed elsewhere) must not
    // leave the table on an empty filter with no chip to leave it.
    if (testFilter !== 'all' && !items().some((i) => itemBucket(i) === testFilter)) testFilter = 'all';
    const pendingTests = enterableItems();
    const enterable = pendingTests.length > 0;
    document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Lab order ' + UI.esc(o.order_no),
      subtitle: [o.patient_name, o.mrn, o.doctor_name].filter(Boolean).join(' · '),
      back: '#/laboratory',
      actions: [
        canProcess && enterable ? `<button class="btn btn-sm btn-success" id="labEnterAll" title="Enter a result for every test that is still waiting"><i class="bi bi-clipboard2-plus"></i> Enter results (${pendingTests.length})</button>` : '',
        canProcess ? `<a class="btn btn-sm btn-outline-primary" href="#/laboratory/results-entry/${o.id}" title="${enterable ? 'Open the full results entry screen' : 'Read the released results'}"><i class="bi bi-columns-gap"></i> ${enterable ? 'Results entry' : 'View results'}</a>` : '',
        canProcess && String(o.status) === 'ordered' ? '<button class="btn btn-sm btn-warning" id="labStartOrder"><i class="bi bi-play-fill"></i> Start</button>' : '',
        `<div class="dropdown d-inline-block">
          <button class="btn btn-sm btn-outline-secondary" type="button" data-bs-toggle="dropdown" aria-expanded="false" title="More actions" aria-label="More actions"><i class="bi bi-three-dots"></i></button>
          <ul class="dropdown-menu dropdown-menu-end">
            <li><button class="dropdown-item" type="button" id="labShowQr"><i class="bi bi-qr-code me-2"></i>QR codes &amp; labels</button></li>
            <li><button class="dropdown-item" type="button" id="labPrintRequest"><i class="bi bi-printer me-2"></i>Print request</button></li>
            ${doneCount > 0 ? '<li><button class="dropdown-item" type="button" id="labPrintReport"><i class="bi bi-file-earmark-medical me-2"></i>Print report</button></li>' : ''}
            ${canCancel && !['completed', 'cancelled'].includes(String(o.status))
    ? '<li><hr class="dropdown-divider"></li><li><button class="dropdown-item text-danger" type="button" id="labCancel"><i class="bi bi-x-circle me-2"></i>Cancel order</button></li>' : ''}
          </ul>
        </div>`,
      ].filter(Boolean).join(''),
    })}
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h6 class="mb-0">Details</h6>${DT.statusBadge(o.status)}
          </div>
          <div class="profile-grid">
            ${kv('Patient', UI.nameLink('#/patients/' + o.patient_id, o.patient_name, 'bi-person-vcard'), '')}
            ${kv('Patient ID', o.patient_id ? '#' + o.patient_id : '', 'bi-person-badge')}
            ${kv('MRN', UI.esc(o.mrn), 'bi-hash')}
            ${kv('Age / Sex', [o.age != null ? o.age + ' yrs' : '', o.gender ? String(o.gender).charAt(0).toUpperCase() + String(o.gender).slice(1) : ''].filter(Boolean).join(' / '), 'bi-gender-ambiguous')}
            ${kv('Phone', UI.esc(o.patient_phone), 'bi-telephone')}
            ${kv('Referring doctor', UI.esc(o.doctor_name || 'Not assigned'), 'bi-clipboard-pulse')}
            ${kv('Order date', o.created_at ? UI.dateTime(o.created_at) : UI.date(o.order_date), 'bi-calendar3')}
            ${kv('Priority', UI.esc(o.priority), 'bi-flag')}
            ${kv('Visit', o.visit_no ? UI.idLink(o.visit_no, { href: '#/visits/' + o.visit_id }) : '—', 'bi-heart-pulse')}
            ${kv('Total', UI.money(o.total_amount), 'bi-cash')}
            ${kv('Created by', [o.created_by_name, o.created_at ? UI.dateTime(o.created_at) : ''].filter(Boolean).join(' · '), 'bi-person-check')}
            ${kv('Last updated', [o.last_activity_at ? UI.dateTime(o.last_activity_at) : (o.updated_at ? UI.dateTime(o.updated_at) : ''), o.last_activity_by || o.status_by_name].filter(Boolean).join(' · '), 'bi-clock-history')}
            ${kv('Specimen', [...new Set(items().map((i) => String(i.specimen || '').trim()).filter(Boolean))].join(', '), 'bi-eyedropper')}
            ${o.qr_token ? kv('Scan ID', `<span class="font-monospace small">${UI.esc(o.qr_token)}</span>`, 'bi-qr-code') : ''}
          </div>
          ${o.notes ? `<div class="mt-3"><span class="text-muted small">Notes</span><div>${UI.esc(o.notes)}</div></div>` : ''}
          ${o.status_reason ? `<div class="mt-3"><span class="text-muted small">Order status reason</span><div>${UI.esc(o.status_reason)}</div></div>` : ''}
          ${o.status_at ? `<div class="mt-1 small text-muted">Changed ${UI.esc(UI.dateTime(o.status_at))}${o.status_by_name ? ' by ' + UI.esc(o.status_by_name) : ''}</div>` : ''}
        </div>
      </div>
      <div class="col-lg-8">
        <div class="card-soft p-4">
          <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
            <h6 class="mb-0"><i class="bi bi-thermometer me-2"></i>Tests &amp; results</h6>
            <span class="text-muted small">Order status is derived from the tests below</span>
          </div>
          ${flowChips()}
          ${testsToolbar()}
          <div class="table-responsive lab-tests-wrap">
            <table class="table table-sm align-middle mb-0 lab-tests-table">
              <thead><tr><th>Test</th><th>Code</th><th>Specimen</th><th>Status</th><th>Result</th><th>Unit</th><th>Reference</th><th class="text-end">Actions</th></tr></thead>
              <tbody id="labTestsBody">${items().length ? items().map((i) => `<tr data-item-id="${i.id}" data-bucket="${itemBucket(i)}" data-search="${UI.esc([i.test_name, i.test_code, i.specimen].filter(Boolean).join(' ').toLowerCase())}">
                <td><span class="lab-test-name">${UI.esc(i.test_name)}</span>${Number(i.recollection_count) ? `<div class="small text-muted">recollection #${Number(i.recollection_count)}</div>` : ''}
                  ${i.slip_no ? `<div class="small mt-1">Slip ID: <span class="font-monospace">${UI.esc(i.slip_no)}</span>
                    <button type="button" class="btn btn-link btn-sm p-0 align-baseline lab-item-qr" data-id="${i.id}">QR</button></div>` : ''}</td>
                <td>${UI.esc(i.test_code || '—')}</td>
                <td>${UI.esc(i.specimen || '—')}</td>
                <td>${DT.statusBadge(i.status)}${reasonLine(i)}</td>
                <td>${i.result_value ? `<span class="lab-result-value">${UI.esc(i.result_value)}</span>${labResultFlag(i) ? ` <span class="lab-result-flag is-${labFlagClass(labResultFlag(i))}" title="${UI.esc(labFlagTitle(labResultFlag(i)))}">${labResultFlag(i)}</span>` : ''}${i.result_at ? `<div class="small text-muted">${UI.esc(UI.dateTime(i.result_at))}</div>` : ''}${Number(i.result_amendments) > 0 ? `<div class="small text-muted"><i class="bi bi-pencil-square me-1"></i>amended ${Number(i.result_amendments)}×</div>` : ''}` : `<span class="lab-pending">${i.status === 'completed' ? '—' : 'Pending'}</span>`}</td>
                <td>${UI.esc(i.result_unit || '—')}</td>
                <td>${UI.esc(i.reference_range || '—')}</td>
                <td class="text-end">
                  <div class="lab-test-actions">${itemActions(i)}</div>
                  ${i.technician_name ? `<div class="lab-test-meta">result by ${UI.esc(i.technician_name)}</div>` : ''}
                  ${i.status_at ? `<div class="lab-test-meta">${UI.esc(i.status_label || i.status)} ${UI.esc(UI.dateTime(i.status_at))}${i.status_by_name ? ' · ' + UI.esc(i.status_by_name) : ''}</div>` : ''}
                </td>
              </tr>`).join('') : '<tr><td colspan="8" class="text-muted text-center py-3">No tests.</td></tr>'}</tbody>
            </table>
            <div class="lab-tests-empty" id="labTestsEmpty" hidden>
              <i class="bi bi-funnel"></i>
              <div class="fw-semibold">No test matches this filter</div>
              <div class="small text-muted">Choose “All” or clear the search.</div>
            </div>
          </div>
          <div class="lab-tests-foot">
            <span id="labTestsCount"></span>
            <span>${items().length} test${items().length === 1 ? '' : 's'} · ${UI.money(o.total_amount)}</span>
          </div>
        </div>
        ${historyPanel()}
      </div>
    </div>`;
    bind();
    applyTestFilter();
  }

  /* ---------------------------------------------------------------- *
   * Mutations: every one returns the whole order, so the page repaints
   * from one payload and never needs a browser refresh.
   * ---------------------------------------------------------------- */

  async function mutate(request, success) {
    if (busy) return null;                 // no duplicate submissions
    busy = true;
    try {
      const res = await request();
      if (res && res.data && res.data.items) {
        o = res.data;
        selfWrite = Date.now();
      }
      UI.toast(success);
      paint();
      return o;
    } finally {
      busy = false;
    }
  }

  /** Re-read the order (used when another station changed it). */
  async function reload(silent = true) {
    if (fetching) return;
    fetching = true;
    try {
      const res = await AppAPI.get('/lab-orders/' + id);
      if (res && res.data) {
        o = res.data;
        paint();
      }
    } catch (err) {
      if (!silent) UI.error(err);
    } finally {
      fetching = false;
    }
  }

  /** Update-status modal: only the transitions the backend allows are listed. */
  async function openStatusModal(item) {
    const targets = item.allowed_transitions || [];
    if (!targets.length) {
      UI.toast('No further status is available for this test');
      return;
    }
    const options = targets.map((t) => `<option value="${UI.esc(t.status)}" data-reason="${t.reason_required ? '1' : '0'}"${t.status === targets[0].status ? ' selected' : ''}>${UI.esc(t.label)}${t.reason_required ? ' *' : ''}</option>`).join('');
    // Hints for every target, so switching the picklist never loses the prompts.
    const hints = [...new Set(targets.flatMap((t) => LAB_REASON_HINTS[t.status] || []))];
    const el = await UI.modalForm('Update laboratory test', `
      <div class="row g-3">
        <div class="col-md-6"><label class="form-label">Test</label>
          <input class="form-control" value="${UI.esc(item.test_name)}" readonly></div>
        <div class="col-md-6"><label class="form-label">Current status</label>
          <div class="form-control-plaintext lab-status-current">${DT.statusBadge(item.status)}</div></div>
        <div class="col-12"><label class="form-label" for="labNewStatus">New status <span class="lab-req">*</span></label>
          <select id="labNewStatus" name="status" class="form-select">${options}</select>
          <div class="form-text" id="labStatusHint"></div></div>
        <div class="col-12"><label class="form-label" for="labStatusReason">Reason <span class="lab-req" id="labReasonStar">*</span></label>
          <input id="labStatusReason" name="reason" class="form-control" list="labReasonHints" placeholder="Why is this test changing state?">
          <datalist id="labReasonHints">${hints.map((r) => `<option value="${UI.esc(r)}"></option>`).join('')}</datalist>
          <div class="form-text" id="labReasonHint"></div></div>
        <div class="col-12"><label class="form-label" for="labStatusNotes">Notes</label>
          <textarea id="labStatusNotes" name="notes" class="form-control" rows="2" placeholder="Optional detail kept in the laboratory record"></textarea></div>
        <div class="col-12"><div class="lab-status-note"><i class="bi bi-info-circle"></i>
          <span>The test keeps its full history, and no laboratory charge is refunded, reversed or rewritten here — payment is tracked separately.</span></div></div>
      </div>`, async (d) => {
      const target = targets.find((t) => t.status === d.status) || {};
      const payload = { status: d.status, reason: d.reason || '', notes: d.notes || '' };
      await mutate(
        () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/status', payload),
        'Test moved to ' + (target.label || d.status)
      );
      // A failed sample is exactly when the lab asks for a new one.
      if (['sample_lost', 'sample_rejected', 'sample_not_collected'].includes(String(d.status))) {
        await askRecollection(item, payload);
      }
    }, { size: 'modal-md', submitText: 'Save status', busyText: 'Saving status…' });
    const sel = el.querySelector('#labNewStatus');
    const reason = el.querySelector('#labStatusReason');
    const star = el.querySelector('#labReasonStar');
    const hint = el.querySelector('#labStatusHint');
    const reasonHint = el.querySelector('#labReasonHint');
    if (!sel || !reason) return;
    const sync = () => {
      const opt = sel.options?.[sel.selectedIndex];
      const needed = opt && opt.dataset ? opt.dataset.reason === '1' : false;
      reason.required = needed;
      if (star) star.style.display = needed ? '' : 'none';
      if (hint) hint.textContent = needed
        ? 'This status has to be justified — the reason is stored with the change.'
        : 'Optional: the change is recorded either way.';
      if (reasonHint) reasonHint.textContent = needed
        ? 'A reason is required before this can be saved.'
        : 'Pick a common reason or type your own.';
    };
    sel.addEventListener('change', sync);
    sync();
  }
  /** Request a new sample after a lost / rejected / uncollectable one. */
  async function askRecollection(item, seed = {}) {
    const res = await UI.confirmApi({
      title: 'Request a new sample?',
      text: 'The failed sample stays in this order and in its history. The test moves to "Recollection required" so the laboratory can collect again.',
      confirmText: 'Request recollection',
      request: () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/recollect', {
        reason: seed.reason || item.status_reason || '',
        notes: seed.notes || item.status_notes || '',
      }),
      success: 'Recollection requested',
    });
    if (res && res.data) {
      o = res.data;
      selfWrite = Date.now();
      paint();
    }
  }

  /**
   * Amend a released result. The old value is kept by the server in the audit
   * trail; this form only collects the corrected value and the reason.
   */
  async function openAmendModal(item) {
    if (!item.can_amend_result) {
      UI.toast('You are not allowed to amend a released result', 'warning');
      return;
    }
    UI.modalForm('Amend result — ' + (item.test_name || ''), `
      <div class="alert alert-warning d-flex gap-2 small mb-3">
        ${UI.alertIcon ? UI.alertIcon('warning') : '<i class="bi bi-exclamation-triangle"></i>'}
        <div>This result is already released. The amendment is recorded with your name, the old value and the time; the report shows the corrected value.</div>
      </div>
      <div class="row g-3">
        <div class="col-12"><label class="form-label">Current result</label>
          <input class="form-control" value="${UI.esc(item.result_value || '—')}" readonly></div>
        <div class="col-md-6"><label class="form-label" for="labAmendValue">Corrected result <span class="req-star">*</span></label>
          <input id="labAmendValue" name="result_value" class="form-control" value="${UI.esc(item.result_value || '')}" required autocomplete="off"></div>
        <div class="col-md-6"><label class="form-label" for="labAmendUnit">Unit</label>
          <input id="labAmendUnit" name="result_unit" class="form-control" value="${UI.esc(item.result_unit || '')}"></div>
        <div class="col-md-6"><label class="form-label" for="labAmendRange">Reference range</label>
          <input id="labAmendRange" name="reference_range" class="form-control" value="${UI.esc(item.reference_range || '')}"></div>
        <div class="col-md-6"><label class="form-label" for="labAmendNotes">Remarks / notes</label>
          <input id="labAmendNotes" name="result_notes" class="form-control" value="${UI.esc(item.result_notes || '')}"></div>
        <div class="col-12"><label class="form-label" for="labAmendReason">Reason for the amendment</label>
          <input id="labAmendReason" name="reason" class="form-control" placeholder="e.g., Transcription error, repeat sample, clinician request"></div>
      </div>`, async (d) => {
      await mutate(
        () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/result/amend', {
          result_value: d.result_value,
          result_unit: d.result_unit || '',
          reference_range: d.reference_range || '',
          result_notes: d.result_notes || '',
          reason: d.reason || '',
        }),
        'Result amended'
      );
    }, { size: 'modal-md', submitText: 'Save amendment', busyText: 'Saving amendment…' });
  }

  /** Details / result viewer: what happened to this test, and who recorded it. */
  async function openItemDetails(item) {
    const row = (label, value) => `<div class="profile-kv"><div><span>${label}</span><strong>${value || '—'}</strong></div></div>`;
    const itemHistory = (o.history || []).filter((h) => String(h.item_id || '') === String(item.id));
    const body = `
      <div class="profile-grid">
        ${row('Test', UI.esc(item.test_name))}
        ${row('Test code', UI.esc(item.test_code || ''))}
        ${row('Specimen', UI.esc(item.specimen || ''))}
        ${row('Current status', DT.statusBadge(item.status))}
        ${row('Result', item.result_value
    ? '<strong>' + UI.esc(item.result_value) + '</strong>' + (labResultFlag(item) ? ` <span class="lab-result-flag is-${labFlagClass(labResultFlag(item))}" title="${UI.esc(labFlagTitle(labResultFlag(item)))}">${labResultFlag(item)}</span>` : '')
    : '<span class="lab-pending">Pending</span>')}
        ${row('Unit', UI.esc(item.result_unit || ''))}
        ${row('Reference range', UI.esc(item.reference_range || ''))}
        ${row('Reason', UI.esc(item.status_reason || ''))}
        ${row('Status notes', UI.esc(item.status_notes || ''))}
        ${row('Result comments', UI.esc(item.result_notes || ''))}
        ${row('Last change', item.status_at ? UI.esc(UI.dateTime(item.status_at)) + (item.status_by_name ? ' by ' + UI.esc(item.status_by_name) : '') : '')}
        ${item.result_at ? row('Result released', UI.esc(UI.dateTime(item.result_at)) + (item.technician_name ? ' by ' + UI.esc(item.technician_name) : '')) : ''}
        ${Number(item.result_amendments) > 0 ? row('Amendments', Number(item.result_amendments) + '×' + (item.result_amended_at ? ' · last ' + UI.esc(UI.dateTime(item.result_amended_at)) : '')) : ''}
        ${item.recollection_requested_at ? row('Recollection', 'requested ' + UI.esc(UI.dateTime(item.recollection_requested_at)) + ' · attempt ' + Number(item.recollection_count || 0)) : ''}
        ${row('Charge', UI.money(item.price))}
      </div>
      ${itemHistory.length ? `<div class="mt-3"><span class="text-muted small">Status history for this test</span>
        <ul class="lab-timeline mt-2 mb-0">${itemHistory.map((h) => `<li class="lab-th">
          <span class="lab-th-ico"><i class="bi bi-clock-history"></i></span>
          <div class="lab-th-body">
            <div><strong>${UI.esc(h.label || h.to_label || h.action || '')}</strong></div>
            ${h.reason ? `<div class="lab-th-line">Reason: <b>${UI.esc(h.reason)}</b></div>` : ''}
            ${h.notes ? `<div class="lab-th-line">Notes: ${UI.esc(h.notes)}</div>` : ''}
            <div class="lab-th-who">${UI.esc(UI.dateTime(h.at))} · by ${UI.esc(h.user_name || 'System')}</div>
          </div></li>`).join('')}</ul></div>` : ''}
      <div class="lab-status-note mt-3"><i class="bi bi-wallet2"></i>
        <span>Test status and payment status are separate: this test is <strong>${UI.esc(item.status_label || item.status)}</strong> and its charge is unchanged.</span></div>
      <div class="mt-3"><button type="button" class="btn btn-sm btn-outline-secondary" id="labItemReport"><i class="bi bi-file-earmark-medical me-1"></i>Print full results report</button></div>`;
    if (UI.viewModal) {
      // The first row already names the test (with its code), so the modal
      // title does not repeat it — the old title printed the name twice.
      const el = await UI.viewModal(item.status === 'completed' ? 'Result details' : 'Test details', body, { size: 'modal-lg' });
      el?.querySelector('#labItemReport')?.addEventListener('click', () => { void labPrintResultReport(o); });
    }
  }

  /**
   * "Enter result — all": one sheet for every test that can still take a
   * result. Released results are not listed and never overwritten, so the bench
   * only sees what is actually waiting for a value.
   */
  function openBulkResultModal() {
    const pending = enterableItems();
    if (!pending.length) {
      UI.toast('Every test on this order already has a released result', 'warning');
      return;
    }
    const released = items().filter((i) => String(i.status) === 'completed').length;
    const rowHtml = (item, idx) => {
      const ref = [String(item.reference_range || '').trim(), String(item.result_unit || '').trim()]
        .filter(Boolean).join(' ');
      const meta = [item.test_code, item.specimen, ref ? 'Ref ' + ref : '']
        .filter(Boolean).map((x) => UI.esc(x)).join(' · ');
      return `<div class="lab-bulk-row" data-item="${item.id}">
        <div class="lab-bulk-head">
          <span class="lab-bulk-no">${idx + 1}</span>
          <div class="lab-bulk-name"><strong>${UI.esc(item.test_name)}</strong>${meta ? `<span>${meta}</span>` : ''}</div>
          ${DT.statusBadge(item.status)}
        </div>
        ${labResultValueFieldHtml(item, 'labBulk')}
        <input type="text" class="form-control form-control-sm lab-res-notes mt-2" maxlength="255" placeholder="Remarks / notes (optional)">
      </div>`;
    };
    UI.modalForm('Enter result — all tests (' + pending.length + ')', `
      <div class="lab-bulk-form">
        <div class="lab-bulk-note"><i class="bi bi-info-circle"></i>
          <span>Only the ${pending.length} test${pending.length === 1 ? '' : 's'} that still need a result are listed.`
          + `${released ? ' ' + released + ' released result' + (released === 1 ? ' is' : 's are') + ' left untouched.' : ''}`
          + ` Empty rows are skipped.</span>
        </div>
        ${pending.map(rowHtml).join('')}
      </div>`, async (_d, form) => {
      const filled = [];
      for (const item of pending) {
        const row = form.querySelector(`.lab-bulk-row[data-item="${item.id}"]`);
        if (!row) continue;
        if (!String(labReadResultValue(row, item, 'labBulk') || '').trim()) continue;
        filled.push({ item, row });
      }
      if (!filled.length) throw new Error('Enter at least one result before saving');
      // Validate the whole sheet first: a bad value must not leave half of it saved.
      const payloads = filled.map(({ item, row }) => {
        try {
          return { item, payload: labResultPayload(row, item, 'labBulk') };
        } catch (err) {
          row.querySelector('.lab-res-value')?.focus();
          throw err;
        }
      });
      let saved = 0;
      let failure = null;
      for (const { item, payload } of payloads) {
        try {
          const res = await AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/result', payload);
          if (res?.data?.items) {
            o = res.data;
            selfWrite = Date.now();
          }
          saved += 1;
        } catch (err) {
          failure = err;
          break;
        }
      }
      if (!saved) throw (failure || new Error('No result was saved'));
      paint();
      if (saved < payloads.length) {
        UI.toast(saved + ' of ' + payloads.length + ' results saved — ' + (failure?.message || 'the rest failed'), 'warning');
        return;
      }
      UI.toast(saved === 1 ? '1 result saved' : saved + ' results saved');
    }, { size: 'modal-lg', submitText: 'Save all results', busyText: 'Saving results…' });
  }

  /** Cancel the whole order with a reason; individual tests keep their outcome. */
  function openCancelOrder() {
    UI.modalForm('Cancel lab order', `
      <div class="row g-3">
        <div class="col-12"><label class="form-label">Reason <span class="lab-req">*</span></label>
          <input name="reason" class="form-control" required placeholder="Why is this order cancelled?"></div>
        <div class="col-12"><label class="form-label">Notes</label>
          <textarea name="notes" class="form-control" rows="2"></textarea></div>
        <div class="col-12"><div class="lab-status-note"><i class="bi bi-info-circle"></i>
          <span>Tests that are still open are cancelled with this reason and keep their rows. Results already released are not removed, and no charge is refunded here.</span></div></div>
      </div>`, async (d) => {
      await mutate(
        () => AppAPI.post('/lab-orders/' + id + '/cancel', { reason: d.reason || '', notes: d.notes || '' }),
        'Lab order cancelled'
      );
    }, { size: 'modal-md', submitText: 'Cancel order', danger: true, busyText: 'Cancelling…' });
  }

  /** Rebind the page after every repaint — the markup is rebuilt each time. */
  function bind() {
    document.getElementById('labCancel')?.addEventListener('click', openCancelOrder);
    document.getElementById('labEnterAll')?.addEventListener('click', openBulkResultModal);
    document.querySelectorAll('[data-test-filter]').forEach((btn) => btn.addEventListener('click', () => {
      testFilter = btn.dataset.testFilter || 'all';
      applyTestFilter();
    }));
    const search = document.getElementById('labTestSearch');
    if (search) {
      search.addEventListener('input', () => {
        testSearch = String(search.value || '');
        applyTestFilter();
      });
    }
    document.getElementById('labShowQr')?.addEventListener('click', () => { void labOrderQrModal(id); });
    document.getElementById('labPrintRequest')?.addEventListener('click', () => { void labPrintRequestOrder(o); });
    document.getElementById('labPrintReport')?.addEventListener('click', () => { void labPrintResultReport(o); });
    document.getElementById('labStartOrder')?.addEventListener('click', async () => {
      const ok = await UI.confirmApi({
        title: 'Start this request?',
        text: 'All pending tests will be marked as sample collected (in progress).',
        confirmText: 'Yes, start it',
        request: () => AppAPI.post('/lab-orders/' + id + '/start', {}),
        success: 'Lab order started',
      });
      if (ok?.data) {
        o = ok.data;
        selfWrite = Date.now();
        paint();
      }
    });
    document.querySelectorAll('.lab-item-qr').forEach((b) => b.addEventListener('click', () => {
      void labOrderQrModal(id, b.dataset.id);
    }));
    document.querySelectorAll('.lab-collect').forEach((b) => b.addEventListener('click', async () => {
      const item = findItem(b.dataset.id);
      if (!item) return;
      const ok = await UI.confirmApi({
        title: 'Mark sample collected?',
        text: `"${item.test_name}" will move to sample collected.`,
        confirmText: 'Yes, collect',
        request: () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/status', { status: 'sample_collected' }),
        success: 'Sample collected',
      });
      if (ok?.data) {
        o = ok.data;
        selfWrite = Date.now();
        paint();
      }
    }));
    document.querySelectorAll('.lab-process').forEach((b) => b.addEventListener('click', async () => {
      const item = findItem(b.dataset.id);
      if (!item) return;
      const ok = await UI.confirmApi({
        title: 'Start processing this test?',
        text: `"${item.test_name}" will move to processing on the bench.`,
        confirmText: 'Yes, process',
        request: () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/status', { status: 'processing' }),
        success: 'Processing',
      });
      if (ok?.data) {
        o = ok.data;
        selfWrite = Date.now();
        paint();
      }
    }));
    document.querySelectorAll('.lab-amend').forEach((b) => b.addEventListener('click', () => {
      const item = findItem(b.dataset.id);
      if (item) void openAmendModal(item);
    }));
    document.querySelectorAll('.lab-recollect').forEach((b) => b.addEventListener('click', () => {
      const item = findItem(b.dataset.id);
      if (item) askRecollection(item);
    }));
    document.querySelectorAll('.lab-status').forEach((b) => b.addEventListener('click', () => {
      const item = findItem(b.dataset.id);
      if (item) void openStatusModal(item);
    }));
    document.querySelectorAll('.lab-view').forEach((b) => b.addEventListener('click', () => {
      const item = findItem(b.dataset.id);
      if (item) void openItemDetails(item);
    }));
    document.querySelectorAll('.lab-result').forEach((b) => b.addEventListener('click', () => {
      const item = findItem(b.dataset.id) || {
        id: b.dataset.id,
        test_name: b.dataset.name,
        result_unit: b.dataset.unit,
        reference_range: b.dataset.ref,
      };
      const live = item.can_enter_result !== undefined
        ? !!item.can_enter_result
        : ['ordered', 'sample_collected', 'processing'].includes(String(item.status));
      if (!live) {
        UI.toast('This test cannot receive a result in its current status');
        return;
      }
      UI.modalForm('Enter result — ' + (item.test_name || b.dataset.name), `
        <div class="lab-result-modal">
          ${labResultMetaBlock(item)}
          ${labResultValueFieldHtml(item, 'labModalRes')}
          <div class="mt-2"><label class="form-label">Remarks / notes <span class="text-muted fw-normal">(optional)</span></label>
            <input type="text" class="form-control lab-res-notes" name="result_notes" placeholder="Optional"></div>
        </div>`, async (_d, form) => {
        const payload = labResultPayload(form, item, 'labModalRes');
        await mutate(
          () => AppAPI.post('/lab-orders/' + id + '/items/' + item.id + '/result', payload),
          'Result saved'
        );
      }, { size: 'modal-md', submitText: 'Save result' });
    }));
  }

  paint();

  // A scanned tube label carries `?item=<id>`: highlight that exact test row so
  // the bench sees which specimen was scanned (the order itself stays the page).
  try {
    const focus = String(focusItemId || labHashQuery().get('item') || '').trim();
    if (focus) {
      const row = document.querySelector(`tr[data-item-id="${focus.replace(/"/g, '')}"]`);
      const item = items().find((i) => String(i.id) === focus);
      if (row) {
        row.classList.add('table-active', 'lab-scan-focus');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (item) {
        UI.toast('Scanned: ' + (item.test_name || 'test') + (item.slip_no ? ' · ' + item.slip_no : ''));
      }
    }
  } catch { /* highlight is cosmetic */ }

  // Live: a sample collected, a result entered or a sample rejected at another
  // station repaints this page in place — no browser refresh, no lost scroll.
  // Scoped to this order, so nothing else on the page is touched.
  Pages.live?.({ events: ['lab_order.*', 'lab_order_item.*'], scope: { lab_order_id: id } }, (events, meta) => {
    if (!events || (meta && meta.gap)) { reload(); return; }
    if (Date.now() - selfWrite < 2500) return;      // our own write already painted
    const me = ERP.session?.user?.id;
    const fromOthers = !me || events.some((e) => String(e.user_id || '') !== String(me));
    if (fromOthers) UI.toast('This lab order was just updated');
    reload();
  });
};

/**
 * Laboratory results entry — the bench form for one request.
 *
 * One card per test: the catalogue reference ("Normal: …"), the price, the
 * measured value with its unit and the remarks the laboratory writes down. All
 * filled values are saved in one submit. A test whose sample is gone (lost,
 * rejected, cancelled) is shown read-only with its status badge, so the form
 * never offers an entry the backend would refuse.
 */
Pages.labOrderResults = async function (id) {
  let o;
  try {
    o = (await AppAPI.get('/lab-orders/' + id)).data;
  } catch (err) { UI.error(err); return; }
  if (!o) { UI.error(new Error('Lab order not found')); return; }

  const canProcess = ERP.can('laborders.process');
  // The bench can hide the cards whose result is already released: they stay on
  // the request (and in the report) but out of the way while typing new values.
  let hideReleased = false;
  const items = () => o.items || [];
  const canEnter = (item) => (item.can_enter_result !== undefined
    ? !!item.can_enter_result
    : ['ordered', 'sample_collected', 'processing'].includes(String(item.status)));
  const genderAge = [
    o.gender ? String(o.gender).charAt(0).toUpperCase() + String(o.gender).slice(1) : '',
    o.age ? o.age + ' yrs' : '',
  ].filter(Boolean).join(' / ');

  const info = [
    ['Patient', o.patient_name, 'bi-person'],
    ['MRN', o.mrn, 'bi-hash'],
    ['Gender / Age', genderAge, 'bi-gender-ambiguous'],
    ['Phone', o.patient_phone, 'bi-telephone'],
    ['Referring doctor', o.doctor_name || 'Not assigned', 'bi-person-badge'],
    ['Visit', o.visit_no, 'bi-heart-pulse'],
    ['Priority', o.priority, 'bi-flag'],
    ['Address', o.patient_address, 'bi-geo-alt'],
  ];

  /** Result field: numeric/free text gets the unit suffix, qualitative gets buttons. */
  function fieldHtml(item) {
    if (labResultKind(item) === 'qualitative') {
      return `<div class="lab-entry-field">${labResultValueFieldHtml(item, 'labEntry')}</div>`;
    }
    const unit = String(item.result_unit || '').trim();
    const numeric = labResultKind(item) === 'numeric';
    const unitSuffix = unit && unit !== 'test' && unit !== 'panel'
      ? `<span class="input-group-text lab-entry-unit">${UI.esc(unit)}</span>` : '';
    if (!numeric) {
      return `<label class="form-label" for="labResVal${item.id}">Result Value <span class="req-star">*</span></label>
        <textarea id="labResVal${item.id}" class="form-control lab-res-value" rows="2" placeholder="Enter result..."></textarea>`;
    }
    return `<label class="form-label" for="labResVal${item.id}">Result Value <span class="req-star">*</span></label>
      <div class="input-group">
        <input id="labResVal${item.id}" class="form-control lab-res-value" inputmode="decimal" autocomplete="off" placeholder="Enter result...">
        ${unitSuffix}
      </div>`;
  }

  function cardHtml(item, idx) {
    const editable = canEnter(item);
    const ref = String(item.reference_range || '').trim();
    const unit = String(item.result_unit || '').trim();
    const normal = `Normal: ${[ref || '—', unit].filter(Boolean).join(' ')}`;
    const sub = [item.test_code, item.specimen].filter(Boolean).map((x) => UI.esc(x)).join(' · ');
    return `<div class="card-soft p-3 lab-entry-card${editable ? '' : ' is-readonly'}" data-item="${item.id}" data-released="${editable ? '0' : '1'}">
      <div class="lab-entry-card-head">
        <span class="lab-entry-no">${idx + 1}</span>
        <div class="lab-entry-title">
          <strong>${UI.esc(item.test_name)}</strong>
          ${sub ? `<span class="lab-entry-sub">${sub}</span>` : ''}
        </div>
        <div class="lab-entry-meta">
          <span class="lab-entry-normal">${UI.esc(normal)}</span>
          <span class="lab-entry-price">${UI.money(item.price)}</span>
        </div>
      </div>
      ${editable ? `${fieldHtml(item)}
        <label class="form-label mt-2" for="labResNote${item.id}">Remarks / Notes</label>
        <textarea id="labResNote${item.id}" class="form-control lab-res-notes" rows="2" maxlength="255" placeholder="e.g., Abnormal, Repeat test, Flag notes..."></textarea>`
      : `<div class="lab-entry-done">${DT.statusBadge(item.status)}
          <span>${item.result_value
    ? `Result: <strong>${UI.esc(item.result_value)}</strong> ${UI.esc(item.result_unit || '')}`
    : 'No result can be entered while the test is in this status.'}</span></div>
          ${Number(item.result_amendments) > 0 ? `<div class="small text-muted mt-1"><i class="bi bi-pencil-square me-1"></i>Amended ${Number(item.result_amendments)}×${item.result_amended_at ? ' · last ' + UI.esc(UI.dateTime(item.result_amended_at)) : ''}</div>` : ''}`}
    </div>`;
  }


  function paint() {
    const canEnterAny = items().some(canEnter);
    const awaiting = items().filter(canEnter).length;
    const released = items().filter((i) => !canEnter(i) && String(i.status) === 'completed').length;
    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
    title: canEnterAny ? 'Laboratory results entry' : 'Laboratory results',
    subtitle: [o.order_no, o.patient_name, o.mrn].filter(Boolean).join(' · '),
    back: '#/laboratory/orders/' + o.id,
    actions: [
      '<button class="btn btn-sm btn-outline-dark" id="labEntryPrint"><i class="bi bi-file-earmark-medical"></i> Print report</button>',
      canProcess && String(o.status) === 'ordered' ? '<button class="btn btn-sm btn-warning" id="labEntryProcess"><i class="bi bi-play-fill"></i> Process</button>' : '',
      canProcess && canEnterAny ? '<button class="btn btn-sm btn-primary" id="labEntrySave"><i class="bi bi-check2-circle"></i> Save results</button>' : '',
    ].filter(Boolean).join(''),
  })}
      <div class="card-soft p-3 lab-entry-bar mb-3">
        <div class="lab-entry-req">
          <span class="lab-entry-reqno">${UI.esc(o.order_no)}</span>
          <span class="lab-entry-date">${UI.esc(UI.dateTime(o.order_date || o.created_at))}</span>
        </div>
        ${DT.statusBadge(o.status)}
      </div>
      <div class="card-soft p-4 mb-3">
        <div class="lab-entry-info">
          ${info.map(([label, value, icon]) => `<div class="lab-entry-info-item">
            <i class="bi ${icon}"></i>
            <div><span>${label}</span><strong>${UI.esc(value || '—')}</strong></div>
          </div>`).join('')}
        </div>
      </div>
      <div class="lab-entry-toolbar">
        <span class="lab-entry-count"><i class="bi bi-list-check"></i>
          ${items().length} test${items().length === 1 ? '' : 's'} · ${awaiting} awaiting a result${released ? ` · ${released} released` : ''}</span>
        ${released ? `<label class="lab-entry-toggle"><input type="checkbox" id="labEntryHideDone"${hideReleased ? ' checked' : ''}> Hide released results</label>` : ''}
      </div>
      <div class="lab-entry-list">
        ${items().length ? items().map(cardHtml).join('') : '<div class="card-soft p-4 text-muted">No tests on this request.</div>'}
      </div>`;
    bind();
    applyEntryFilter();
  }

  /** Show or hide the released (read-only) cards without repainting the form. */
  function applyEntryFilter() {
    document.querySelectorAll('.lab-entry-card[data-released="1"]').forEach((card) => {
      card.hidden = hideReleased;
    });
  }

  function bind() {
    document.getElementById('labEntryProcess')?.addEventListener('click', async () => {
      const ok = await UI.confirmApi({
        title: 'Process this request?',
        text: 'All pending tests will be marked as sample collected (in progress).',
        confirmText: 'Yes, process it',
        request: () => AppAPI.post('/lab-orders/' + o.id + '/start', {}),
        success: 'Lab order started',
      });
      if (ok?.data) { o = ok.data; paint(); }
    });
    document.getElementById('labEntrySave')?.addEventListener('click', saveAll);
    document.getElementById('labEntryPrint')?.addEventListener('click', () => { void labPrintResultReport(o); });
    document.getElementById('labEntryHideDone')?.addEventListener('change', (e) => {
      hideReleased = !!e.target.checked;
      applyEntryFilter();
    });
  }

  /** Save every filled card in one pass; empty cards are skipped, not errors. */
  async function saveAll() {
    if (!canProcess) return;
    const pending = [];
    for (const item of items()) {
      const card = document.querySelector(`.lab-entry-card[data-item="${item.id}"]`);
      if (!card || !canEnter(item)) continue;
      const raw = labReadResultValue(card, item, 'labEntry');
      if (!String(raw || '').trim()) continue;
      let payload;
      try {
        payload = labResultPayload(card, item, 'labEntry');
      } catch (err) {
        UI.error(err);
        card.querySelector('.lab-res-value')?.focus();
        return;
      }
      pending.push({ item, payload });
    }
    if (!pending.length) {
      UI.toast('Enter at least one result first', 'warning');
      return;
    }
    const btn = document.getElementById('labEntrySave');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving…';
    }
    let saved = 0;
    let failure = null;
    for (const row of pending) {
      try {
        const res = await AppAPI.post('/lab-orders/' + o.id + '/items/' + row.item.id + '/result', row.payload);
        if (res?.data) o = res.data;
        saved += 1;
      } catch (err) {
        failure = err;
        break;
      }
    }
    if (failure) {
      UI.error(failure);
      UI.toast(saved ? saved + ' of ' + pending.length + ' results saved' : 'No result was saved', 'warning');
    } else {
      UI.toast(saved === 1 ? '1 result saved' : saved + ' results saved');
    }
    paint();
  }

  /** Re-read the request when another station changes it, never over typed input. */
  async function reloadOrder() {
    const dirty = [...document.querySelectorAll('.lab-entry-card .lab-res-value')]
      .some((el) => String(el.value || '').trim() !== '');
    if (dirty) return;
    try {
      const res = await AppAPI.get('/lab-orders/' + id);
      if (res?.data) { o = res.data; paint(); }
    } catch { /* keep the current view */ }
  }

  paint();

  Pages.live?.({ events: ['lab_order.*', 'lab_order_item.*'], scope: { lab_order_id: id } }, () => {
    void reloadOrder();
  });
};
