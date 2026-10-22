Pages.import = async function (parts) {
  const routeName = 'import';
  // Page identity at mount time: every await below re-checks it before touching the DOM.
  const routeToken = ERP.pageToken();
  let typesRes;
  try {
    typesRes = await AppAPI.get('/import/types');
  } catch (err) {
    if (ERP.isActiveRoute(routeName, routeToken)) throw err;
    return;
  }
  if (!ERP.isActiveRoute(routeName, routeToken)) return;
  const types = typesRes.data.types || [];
  const state = {
    step: 1,
    type: parts[0] || '',
    fileName: '',
    headers: [],
    rawRows: [],
    sheets: [],
    sheet: '',
    workbook: null,
    map: {},
    preview: [],
    partyId: '',
    parties: [],
  };

  const steps = [
    [1, 'Select type'],
    [2, 'Download template'],
    [3, 'Upload file'],
    [4, 'Map columns'],
    [5, 'Preview'],
    [6, 'Confirm'],
  ];

  const currentType = () => types.find((t) => t.key === state.type);
  const needsSupplier = () => state.type === 'ap_ledger' || state.type === 'ap_opening';
  const needsCustomer = () => state.type === 'ar_ledger' || state.type === 'ar_opening';

  const loadParties = async () => {
    state.parties = [];
    try {
      if (needsSupplier()) {
        const res = await AppAPI.get('/lookups/suppliers');
        if (!ERP.isActiveRoute(routeName, routeToken)) return;
        state.parties = res.data?.rows || res.data || [];
      } else if (needsCustomer()) {
        const res = await AppAPI.get('/lookups/customers');
        if (!ERP.isActiveRoute(routeName, routeToken)) return;
        state.parties = res.data?.rows || res.data || [];
      }
      if (!Array.isArray(state.parties)) state.parties = [];
    } catch (_) {
      state.parties = [];
    }
  };

  const partyPicker = () => {
    if (!needsSupplier() && !needsCustomer()) return '';
    const label = needsSupplier() ? 'Supplier' : 'Patient';
    const hint = needsSupplier()
      ? 'Dooro supplier-ka diiwaanka (tusaale Abu-hureyra general bakaraha). Dhammaan Excel rows waxaa lagu xirayaa kan — Memo waa description kaliya.'
      : 'Dooro customer-ka diiwaanka. Dhammaan rows waxaa lagu xirayaa kan.';
    return `<div class="alert alert-info py-3 mb-3">
      <div class="fw-semibold mb-1">Charge to registered ${label.toLowerCase()}</div>
      <p class="small mb-2">${hint}</p>
      <select class="form-select" id="impParty">
        <option value="">— Select ${label.toLowerCase()} —</option>
        ${state.parties.map((p) => `<option value="${p.id}" ${String(state.partyId) === String(p.id) ? 'selected' : ''}>${UI.esc((p.code ? p.code + ' · ' : '') + (p.name || ''))}</option>`).join('')}
      </select>
    </div>`;
  };

  const mapCheat = () => {
    if (state.type !== 'ap_ledger') return '';
    return `<div class="table-shell mb-3"><table class="table table-sm mb-0">
      <thead><tr><th>Excel column</th><th>System field</th></tr></thead>
      <tbody>
        <tr><td><code>supplier</code></td><td>Supplier name (optional) — ama dooro dropdown kore</td></tr>
        <tr><td><code>Type</code></td><td>Type</td></tr>
        <tr><td><code>Date</code></td><td>Date</td></tr>
        <tr><td><code>Num</code></td><td>Number</td></tr>
        <tr><td><code>Memo</code></td><td>Memo (description — ma aha supplier)</td></tr>
        <tr><td><code>Debit</code></td><td>Debit</td></tr>
        <tr><td><code>Credit</code></td><td>Credit</td></tr>
        <tr><td><code>Balance</code></td><td><strong>Skip</strong></td></tr>
      </tbody>
    </table></div>`;
  };

  const render = () => {
    if (!ERP.isActiveRoute(routeName, routeToken)) return;
    const t = currentType();
    const html = `
      ${UI.pageHead({
        title: 'Data import',
        subtitle: 'Upload customers, suppliers, products, or old AR/AP books so reports stay in balance.',
      })}
      <div class="import-steps">
        ${steps.map(([n, label]) => `<div class="import-step ${state.step === n ? 'active' : ''} ${state.step > n ? 'done' : ''}">
          <span class="import-step-n">${state.step > n ? '<i class="bi bi-check-lg"></i>' : n}</span>
          <span>${label}</span>
        </div>`).join('<span class="import-step-line"></span>')}
      </div>
      <div class="card-soft p-4 import-panel">${body()}</div>`;
    if (!ERP.setPageHtml(html, routeName, routeToken)) return;
    bind();
  };

  const body = () => {
    const t = currentType();
    if (state.step === 1) {
      return `<h6 class="mb-3">Choose a data type to import</h6>
        <div class="import-types">${types.map((x) => `
          <button type="button" class="import-type ${state.type === x.key ? 'active' : ''}" data-type="${UI.esc(x.key)}">
            <i class="bi bi-${x.icon}"></i>
            <strong>${UI.esc(x.label)}</strong>
            <span>${UI.esc(x.desc)}</span>
          </button>`).join('')}</div>
        <p class="small text-muted mt-3">Excel-kaaga (Type / Date / Num / Memo / Debit / Credit) → dooro <strong>AP ledger (old book)</strong>, ha dooran AP opening.</p>
        <button class="btn btn-primary mt-2" id="impNext" ${t ? '' : 'disabled'}>Continue</button>`;
    }
    if (state.step === 2) {
      return `<h6>Download the ${UI.esc(t.label)} template</h6>
        <p class="text-muted">${histHelp(t.key)}</p>
        <div class="mb-3"><div class="fw-semibold mb-2">Fields in this template</div>
          <ul class="mb-0">${(t.fields || []).map((f) => `<li>${UI.esc(f.label)}${f.required ? ' <span class="req-star">*</span>' : ''}</li>`).join('')}</ul>
        </div>
        <button class="btn btn-outline-primary" id="dlSample"><i class="bi bi-download me-1"></i>Download template (Excel)</button>
        <button class="btn btn-primary ms-2" id="impNext">I have the file</button>
        <button class="btn btn-light ms-2" id="impBack">Back</button>`;
    }
    if (state.step === 3) {
      return `<h6>Upload your file</h6>
        <p class="text-muted">Excel (.xlsx) or CSV, up to 5 MB.</p>
        <label class="import-drop">
          <i class="bi bi-cloud-arrow-up"></i>
          <div class="fw-semibold">${state.fileName || 'Choose file'}</div>
          <div class="small text-muted">${state.fileName ? 'Click to replace' : 'No file chosen'}</div>
          <input type="file" id="impFile" accept=".xlsx,.xls,.csv" hidden>
        </label>
        ${state.sheets.length > 1 ? `<label class="form-label mt-3">Excel sheet</label>
          <select class="form-select" id="impSheet">${state.sheets.map((s) => `<option ${s === state.sheet ? 'selected' : ''}>${UI.esc(s)}</option>`).join('')}</select>
          <div class="small text-muted mt-1">Your file has Inventory, Account receivable and Account payable — pick the matching sheet.</div>` : ''}
        <button class="btn btn-primary mt-3" id="impNext" ${state.rawRows.length ? '' : 'disabled'}>Upload & continue</button>
        <button class="btn btn-light mt-3 ms-2" id="impBack">Back</button>`;
    }
    if (state.step === 4) {
      const opts = (selected) => `
        <option value="">Skip — do not fill this field</option>
        ${state.headers.map((h) => mapOption(h, selected)).join('')}`;
      return `<h6>Map columns</h6>
        ${partyPicker()}
        ${mapCheat()}
        <p class="text-muted mb-2">These are the column names from your file (header row). Match each system field, or Skip if the file has no such column.</p>
        ${state.headers.length ? `<p class="small text-muted mb-3">File columns: ${state.headers.map((h) => `<code>${UI.esc(h)}</code>`).join(', ')}</p>` : '<p class="text-danger">No column headers found. Put names in the first data row (ITEM NAME, QTY, COST…).</p>'}
        <div class="table-shell mb-3"><table class="table"><thead><tr><th>System field</th><th>File column</th></tr></thead>
        <tbody>${(t.fields || []).map((f) => `<tr>
          <td>${UI.esc(f.label)}${f.required ? ' <span class="req-star">*</span>' : ''}</td>
          <td><select class="form-select form-select-sm imp-map" data-key="${UI.esc(f.key)}">${opts(state.map[f.key] || '')}</select></td></tr>`).join('')}
        </tbody></table></div>
        <button class="btn btn-primary" id="impNext">Preview</button>
        <button class="btn btn-light ms-2" id="impBack">Back</button>`;
    }
    if (state.step === 5) {
      const fields = t.fields || [];
      const partyName = state.parties.find((p) => String(p.id) === String(state.partyId))?.name || '';
      const mapHint = state.type === 'products'
        ? `<p class="small text-muted mb-2">Excel map: Name → <strong>${UI.esc(state.map.name || '—')}</strong>, Qty → <strong>${UI.esc(state.map.quantity || '—')}</strong>, Rate → <strong>${UI.esc(state.map.cost_price || '—')}</strong>, Price → <strong>${UI.esc(state.map.sale_price || '—')}</strong>, Category → <strong>${UI.esc(state.map.category || '—')}</strong>, Batch → <strong>${UI.esc(state.map.batch_no || '—')}</strong>, Expiry → <strong>${UI.esc(state.map.expiry_date || '—')}</strong>.</p>`
        : '';
      return `<h6>Preview ${state.preview.length} row(s)</h6>
        ${mapHint}
        ${partyName ? `<p class="small">All rows → supplier: <strong>${UI.esc(partyName)}</strong></p>` : ''}
        <div class="table-shell mb-3" style="max-height:360px;overflow:auto"><table class="table table-sm">
          <thead><tr>${fields.map((f) => `<th>${UI.esc(f.label)}</th>`).join('')}<th>Status</th></tr></thead>
          <tbody>${state.preview.slice(0, 50).map((r) => `<tr class="${r._ok ? '' : 'table-danger'}">
            ${fields.map((f) => `<td>${UI.esc(r[f.key] || '')}</td>`).join('')}
            <td>${r._ok ? UI.badge('ready') : '<span class="text-danger">' + UI.esc(r._error) + '</span>'}</td>
          </tr>`).join('')}</tbody></table></div>
        ${state.preview.length > 50 ? `<p class="small text-muted">Showing first 50 rows.</p>` : ''}
        <button class="btn btn-primary" id="impNext">Confirm import</button>
        <button class="btn btn-light ms-2" id="impBack">Back</button>`;
    }
    const ok = state.result?.imported || 0;
    const fail = state.result?.failed || 0;
    return `<h6>Import finished</h6>
      <p>${ok} imported${fail ? ', ' + fail + ' skipped' : ''}.</p>
      ${(state.result?.errors || []).slice(0, 10).map((e) => `<div class="small text-danger">Row ${e.row}: ${UI.esc(e.message)}</div>`).join('')}
      <button class="btn btn-primary mt-3" id="impAgain">Import another file</button>
      <a class="btn btn-light mt-3 ms-2" href="#/${finishHref(state.type)}">Open records</a>`;
  };

  const isUntitledHeader = (h) => /^__empty(?:_\d+)?$/i.test(String(h || '').trim()) || String(h || '').trim() === '';

  /** Preserve small costs from Excel (0.003, 0.0002) — do not use formatted "0". */
  const IMPORT_NUM_KEYS = new Set([
    'cost_price', 'sale_price', 'wholesale_price', 'quantity', 'reorder_qty',
    'amount', 'debit', 'credit', 'balance', 'credit_limit',
  ]);

  const parseImportNumber = (v) => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    let s = String(v).trim();
    if (s === '') return null;
    if (/e/i.test(s)) {
      const n = Number(s.replace(/,/g, ''));
      return Number.isFinite(n) ? n : null;
    }
    if (/,/.test(s) && !/\./.test(s)) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
    s = s.replace(/[^\d.\-]/g, '');
    if (s === '' || s === '-' || s === '.') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const importDecimalString = (v, asQty = false) => {
    const n = parseImportNumber(v);
    if (n === null) return typeof v === 'string' ? v.trim() : '';
    const dec = asQty ? (UI.QTY_DECIMALS ?? 5) : (UI.MONEY_DECIMALS ?? 5);
    if (UI.trimDecimalString) {
      return UI.trimDecimalString(n.toFixed(dec), dec);
    }
    return String(n);
  };

  /** Read Excel cell: prefer stored number (cell.v), not display text "0". */
  const sheetCellValue = (sheet, row, col) => {
    if (!sheet || row < 0 || col < 0) return '';
    const ref = XLSX.utils.encode_cell({ r: row, c: col });
    const cell = sheet[ref];
    if (!cell) return '';
    if (cell.t === 'n' && typeof cell.v === 'number' && Number.isFinite(cell.v)) return cell.v;
    if (cell.t === 'd' && cell.v instanceof Date) return cell.v;
    if (cell.t === 'b') return cell.v ? 1 : 0;
    if (cell.t === 's' || cell.t === 'str') {
      const s = String(cell.v ?? '').trim();
      if (s !== '') return s;
    }
    if (cell.w != null && String(cell.w).trim() !== '') {
      const w = String(cell.w).trim();
      const fromW = parseImportNumber(w);
      if (fromW !== null) {
        if (cell.t === 'n' && cell.v === 0 && fromW !== 0) return fromW;
        if (cell.t !== 'n') return fromW;
      }
      return w;
    }
    if (cell.v !== undefined && cell.v !== null && cell.v !== '') return cell.v;
    return '';
  };

  const importCellValue = (v, fieldKey) => {
    if (fieldKey === 'date' || fieldKey === 'expiry_date') {
      if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
      if (typeof v === 'number' && v > 20000 && v < 60000 && window.XLSX?.SSF?.parse_date_code) {
        const d = XLSX.SSF.parse_date_code(v);
        if (d) {
          return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
        }
      }
    }
    if (IMPORT_NUM_KEYS.has(fieldKey)) {
      return importDecimalString(v, fieldKey === 'quantity' || fieldKey === 'reorder_qty');
    }
    if (typeof v === 'number' && Number.isFinite(v)) return importDecimalString(v, false);
    return String(v ?? '').replace(/\s+/g, ' ').trim();
  };

  const mapOption = (h, selected) =>
    `<option value="${UI.esc(h)}" ${selected === h ? 'selected' : ''}>${UI.esc(h)}</option>`;

  const guessMap = () => {
    const t = currentType();
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const aliases = {
      name: ['name', 'nameme', 'itemname', 'item', 'product', 'productname', 'medicine', 'medicinename', 'description', 'customer', 'supplier'],
      quantity: ['qty', 'quantity', 'qnty', 'qtyy', 'stock', 'onhand', 'onhandqty', 'qtyonhand'],
      unit: ['unit', 'uom', 'units', 'unite', 'unent'],
      cost_price: ['cost', 'costprice', 'cost1', 'costst', 'unitcost', 'purchaseprice', 'buyprice', 'buying', 'buy', 'purchase', 'unitcostprice', 'rate'],
      sale_price: ['sale', 'saleprice', 'sale1', 'selling', 'sellprice', 'retail', 'sellingprice', 'sprice', 'sell', 'mrp', 'rsp', 'price'],
      wholesale_price: ['wholesale', 'wholesaleprice'],
      category: ['category', 'cat', 'form'],
      batch_no: ['batch', 'batchno', 'lot', 'lotno', 'batchnumber'],
      expiry_date: ['expiry', 'expire', 'expiredate', 'expiration', 'exp', 'expdate', 'expirydate', 'expiredates'],
      barcode: ['barcode', 'ean', 'upc'],
      reorder_qty: ['reorder', 'reorderqty', 'minstock'],
      amount: ['amount', 'amountt', 'balance', 'opening', 'openingbalance', 'outstanding'],
      phone: ['phone', 'tel', 'mobile', 'number'],
      city: ['city', 'place', 'town', 'location'],
      notes: ['notes', 'note', 'remark', 'remarks'],
      type: ['type', 'typetype', 'trantype', 'doctype'],
      date: ['date', 'datedate', 'invoicedate', 'paymentdate'],
      memo: ['memo', 'memod', 'name', 'payee', 'particulars', 'description'],
      supplier: ['supplier', 'suppliername', 'vendor', 'vendorname', 'paytoname'],
      customer: ['customer', 'customername', 'client'],
      debit: ['debit', 'dr'],
      credit: ['credit', 'cr'],
      ref: ['ref', 'reference', 'number', 'num', 'invoiceno', 'checkno', 'docno'],
    };
    const used = new Set();
    const usable = state.headers.filter((h) => !isUntitledHeader(h) && norm(h) !== '');

    const pickColumn = (fieldKey) => {
      const names = [norm(fieldKey), ...(aliases[fieldKey] || [])];
      const label = (t.fields || []).find((x) => x.key === fieldKey)?.label;
      if (label) names.push(norm(label));
      let hit = usable.find((h) => !used.has(h) && names.includes(norm(h)));
      if (hit) return hit;
      const pool = usable.filter((h) => !used.has(h));
      if (fieldKey === 'cost_price') {
        hit = pool.find((h) => norm(h) === 'rate' || /^rate$/i.test(String(h).trim())
          || /^cost\b/i.test(h) || norm(h).startsWith('cost') || norm(h).includes('unitcost') || norm(h).includes('buyprice'));
      } else if (fieldKey === 'sale_price') {
        hit = pool.find((h) => (norm(h) === 'price' || /^price$/i.test(String(h).trim()))
          || /^sale\b/i.test(h) || norm(h).startsWith('sale') || norm(h).includes('sellprice') || norm(h).includes('retail'));
      } else if (fieldKey === 'name') {
        hit = pool.find((h) => norm(h).includes('itemname') || norm(h) === 'item' || norm(h).includes('medicine'));
      } else if (fieldKey === 'quantity') {
        hit = pool.find((h) => norm(h) === 'qty' || /^qty$/i.test(String(h).trim()));
      } else if (fieldKey === 'expiry_date') {
        hit = pool.find((h) => norm(h).includes('expire') || norm(h).includes('expiry') || norm(h) === 'expdate');
      } else if (fieldKey === 'batch_no') {
        hit = pool.find((h) => norm(h).includes('batch') || norm(h) === 'lot' || norm(h).includes('lotno'));
      } else if (fieldKey === 'category') {
        hit = pool.find((h) => norm(h) === 'category' || norm(h).includes('category'));
      }
      return hit || '';
    };

    (t.fields || []).forEach((f) => {
      const hit = pickColumn(f.key);
      state.map[f.key] = hit;
      if (hit) used.add(hit);
    });
  };

  const buildPreview = () => {
    const t = currentType();
    state.preview = state.rawRows.map((row) => {
      const out = { _ok: true, _error: '' };
      (t.fields || []).forEach((f) => {
        const col = state.map[f.key];
        out[f.key] = col ? importCellValue(row[col], f.key) : '';
        if (f.required && !out[f.key]) {
          out._ok = false;
          out._error = f.label + ' is required';
        }
      });
      return out;
    }).filter((r) => {
      const has = String(r.name || r.first_name || r.memo || r.amount || r.type || '').trim();
      return has !== '' || r._error;
    });
    if ((t.key || '').includes('ledger')) {
      state.preview.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    }
  };

  const applySheet = (name) => {
    if (!state.workbook) return;
    const sheet = state.workbook.Sheets[name];
    if (!sheet) throw new Error('Sheet not found');
    const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: false });
    if (!grid.length) throw new Error('The selected sheet has no data rows');

    const cell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
    const isNum = (v) => v !== '' && !Number.isNaN(Number(String(v).replace(/,/g, ''))) && /^[\d.,-]+$/.test(String(v).trim());

    let headerIdx = 0;
    let best = -1;
    const scan = Math.min(grid.length, 30);
    for (let i = 0; i < scan; i++) {
      const row = grid[i] || [];
      const vals = row.map(cell).filter(Boolean);
      if (vals.length < 2) continue;
      const texty = vals.filter((v) => !isNum(v)).length;
      const unique = new Set(vals.map((v) => v.toLowerCase())).size;
      const score = texty * 3 + unique + (vals.length >= 3 ? 2 : 0);
      if (score > best) {
        best = score;
        headerIdx = i;
      }
    }

    const headerRow = grid[headerIdx] || [];
    const seen = {};
    const headers = [];
    const colIndex = [];
    headerRow.forEach((raw, i) => {
      const h = cell(raw);
      if (!h || isUntitledHeader(h)) return;
      let name = h;
      if (seen[name.toLowerCase()]) {
        seen[name.toLowerCase()] += 1;
        name = h + ' (' + seen[name.toLowerCase()] + ')';
      } else {
        seen[name.toLowerCase()] = 1;
      }
      headers.push(name);
      colIndex.push(i);
    });
    if (!headers.length) throw new Error('No column headers found. Put ITEM NAME, QTY, COST, SALE in the header row.');

    let maxRow = grid.length - 1;
    try {
      const ref = sheet['!ref'];
      if (ref) maxRow = Math.max(maxRow, XLSX.utils.decode_range(ref).e.r);
    } catch { /* ignore */ }

    const rawRows = [];
    for (let r = headerIdx + 1; r <= maxRow; r++) {
      const obj = {};
      let any = false;
      headers.forEach((h, j) => {
        const v = sheetCellValue(sheet, r, colIndex[j]);
        obj[h] = v;
        if (v !== '' && v !== null && v !== undefined) any = true;
      });
      if (any) rawRows.push(obj);
    }
    if (!rawRows.length) throw new Error('The selected sheet has no data rows under the header');

    state.sheet = name;
    state.headers = headers;
    state.rawRows = rawRows;
    guessMap();
  };

  const parseFile = async (file) => {
    if (!window.XLSX) throw new Error('Excel library is not loaded. Hard-refresh the page.');
    if (file.size > 5 * 1024 * 1024) throw new Error('File must be under 5 MB');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: true, cellNF: true, cellText: false });
    state.workbook = wb;
    state.sheets = wb.SheetNames || [];
    if (!state.sheets.length) throw new Error('The file has no sheets');
    const prefer = pickSheet(state.sheets, state.type);
    state.fileName = file.name;
    applySheet(prefer);
  };

  const pickSheet = (names, type) => {
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const want = {
      ar_opening: ['accountreceivable', 'receivable', 'customers', 'ar'],
      ar_ledger: ['accountreceivable', 'receivable', 'ar'],
      ap_opening: ['accountpayable', 'payable', 'suppliers', 'ap'],
      ap_ledger: ['accountpayable', 'payable', 'ap'],
      products: ['inventory', 'stock', 'products'],
    }[type] || [];
    const hit = names.find((n) => want.some((w) => norm(n).includes(w)));
    return hit || names[0];
  };

  const histHelp = (key) => {
    if (key === 'ar_opening' || key === 'ap_opening') {
      return 'Use the customer/supplier list (NAME, Amount). For a full old book with Type/Debit/Credit, use AR/AP ledger instead.';
    }
    if (key === 'ap_ledger') {
      return 'Excel: supplier, Type, Date, Num, Memo, Debit, Credit — skip Balance. Pick supplier on map step. Check+Debit = bill, Payment+Credit = payment. Payments use equity (no wallet). Sorted by date; re-import skips duplicates.';
    }
    if (key === 'ar_ledger') {
      return 'Type, Date, Num, Memo, Debit, Credit — skip Balance. Rows sort by date; invoices before payments. Ledger payments clear AR via equity (not cash/wallet). Re-import skips duplicates.';
    }
    if (key === 'customers') {
      return 'Map Name, phone, etc. Optional column Opening balance (AR) posts an opening invoice + GL (equity), not cash. Re-importing the same row is skipped (duplicate-safe).';
    }
    if (key === 'suppliers') {
      return 'Optional Opening balance (AP) creates an opening supplier bill + GL. Duplicate rows are skipped.';
    }
    if (key === 'products') {
      return 'Quantity sets on-hand for the store in the header. Stock import also posts Dr Inventory / Cr Equity so valuation matches the ledger.';
    }
    return 'Fill it with your existing records. You can delete the example row, then upload the file here. Codes are generated by the system — do not add them.';
  };

  const finishHref = (type) => {
    if (type === 'ar_opening' || type === 'ar_ledger') return 'customers';
    if (type === 'ap_opening' || type === 'ap_ledger') return 'suppliers';
    if (type === 'products') return 'products';
    return type || 'dashboard';
  };

  const bind = () => {
    document.querySelectorAll('[data-type]').forEach((btn) => {
      btn.onclick = async () => {
        state.type = btn.dataset.type;
        state.partyId = '';
        await loadParties();
        render();
      };
    });
    document.getElementById('impParty')?.addEventListener('change', (e) => {
      state.partyId = e.target.value || '';
    });
    document.getElementById('impBack')?.addEventListener('click', () => { state.step -= 1; render(); });
    document.getElementById('impAgain')?.addEventListener('click', () => {
      state.step = 1; state.fileName = ''; state.rawRows = []; state.preview = []; state.result = null;
      state.sheets = []; state.sheet = ''; state.workbook = null; state.partyId = '';
      render();
    });
    document.getElementById('dlSample')?.addEventListener('click', async () => {
      const res = await fetch(AppAPI.base + '/import/sample/' + state.type, { credentials: 'same-origin' });
      if (!res.ok) { UI.toast('Could not download the template', 'danger'); return; }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = state.type + '_import_sample.xlsx';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById('impSheet')?.addEventListener('change', (e) => {
      try {
        applySheet(e.target.value);
        render();
      } catch (err) { UI.error(err); }
    });
    document.getElementById('impFile')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await parseFile(file);
        render();
      } catch (err) { UI.error(err); }
    });
    document.querySelectorAll('.imp-map').forEach((sel) => {
      sel.onchange = () => { state.map[sel.dataset.key] = sel.value; };
    });
    document.getElementById('impNext')?.addEventListener('click', async () => {
      if (state.step === 1 && !state.type) return;
      if (state.step === 1) {
        await loadParties();
      }
      if (state.step === 4) {
        if ((needsSupplier() || needsCustomer()) && !state.partyId) {
          UI.toast(needsSupplier() ? 'Dooro supplier-ka diiwaanka (dropdown)' : 'Dooro customer-ka', 'warning');
          return;
        }
        buildPreview();
      }
      if (state.step === 5) {
        const rows = state.preview.filter((r) => r._ok).map((r) => {
          const copy = { ...r };
          delete copy._ok;
          delete copy._error;
          return copy;
        });
        if (!rows.length) { UI.toast('No valid rows to import', 'warning'); return; }
        try {
          state.result = await runImport(state.type, rows);
          state.step = 6;
          render();
          UI.toast((state.result.imported || 0) + ' records imported');
        } catch (err) { UI.error(err); }
        return;
      }
      state.step += 1;
      render();
    });
  };

  const runImport = async (type, rows) => {
    const total = rows.length;
    const size = total > 80 ? 40 : 15;
    showImportLock(total);
    let imported = 0;
    let failed = 0;
    const errors = [];
    const party_id = state.partyId ? Number(state.partyId) : null;
    try {
      for (let i = 0; i < total; i += size) {
        const chunk = rows.slice(i, i + size);
        const payload = { type, rows: chunk };
        if (party_id) payload.party_id = party_id;
        const res = await AppAPI.post('/import/commit', payload);
        imported += res.data.imported || 0;
        failed += res.data.failed || 0;
        (res.data.errors || []).forEach((e) => {
          errors.push({ ...e, row: (e.row || 0) + i });
        });
        setImportLock(Math.min(99, Math.round(((i + chunk.length) / total) * 100)), `Importing ${Math.min(i + chunk.length, total)} of ${total}…`);
      }
      setImportLock(100, 'Finishing…');
      await new Promise((r) => setTimeout(r, 400));
      return { imported, failed, errors };
    } finally {
      hideImportLock();
    }
  };

  if (state.type) loadParties().then(render); else render();
};

function showImportLock(total) {
  hideImportLock();
  document.body.classList.add('import-busy');
  document.body.insertAdjacentHTML('beforeend', `
    <div class="import-lock" id="importLock" role="alertdialog" aria-busy="true" aria-live="polite">
      <div class="import-lock-card">
        <div class="pct" id="importLockPct">0%</div>
        <p id="importLockMsg">Preparing ${total} row(s)…</p>
        <div class="import-lock-bar"><span id="importLockBar"></span></div>
      </div>
    </div>`);
  const el = document.getElementById('importLock');
  const block = (e) => { e.preventDefault(); e.stopPropagation(); };
  ['click', 'mousedown', 'mouseup', 'pointerdown', 'contextmenu', 'keydown'].forEach((ev) => {
    el.addEventListener(ev, block, true);
  });
}

function setImportLock(pct, message) {
  const n = Math.max(0, Math.min(100, pct));
  const bar = document.getElementById('importLockBar');
  const label = document.getElementById('importLockPct');
  const msg = document.getElementById('importLockMsg');
  if (bar) bar.style.width = n + '%';
  if (label) label.textContent = n + '%';
  if (msg && message) msg.textContent = message;
}

function hideImportLock() {
  document.getElementById('importLock')?.remove();
  document.body.classList.remove('import-busy');
}
