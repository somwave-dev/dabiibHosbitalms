/* =========================================================================
   Statements — ONE canonical statement for every ledger in the system.
   This page is a thin shell over the Statement Engine:
     GET /api/v1/statements            → the statements this user may open
     GET /api/v1/statements/{kind}     → the statement envelope
   The renderer (UI.statementHtml / UI.printStatement / UI.statementSheet)
   draws every kind with the same header, opening balance, running balance,
   period totals and A4 sheet, so a wallet, a cash box, a bank or mobile
   account, a GL book, a customer and a supplier all read identically.
   Routes:
     #/statements                       the statements this user may open
     #/statements/<kind>?from=&to=&…     one statement (#/statement/<kind> also works)
   `kind` is one of money, cash, bank, mobile, wallet, account, customer,
   supplier (see StatementService::KINDS on the server).
   ========================================================================= */
const STATEMENT_KIND_META = {
  money: { label: 'Money', icon: 'bi-safe2', scope: 'wallets', note: 'Every wallet of the company, or one wallet of any type.' },
  cash: { label: 'Cash', icon: 'bi-cash-coin', scope: 'wallets', type: 'cash', note: 'Cash boxes and tills.' },
  bank: { label: 'Bank', icon: 'bi-bank', scope: 'wallets', type: 'bank', note: 'Bank accounts.' },
  mobile: { label: 'Mobile money', icon: 'bi-phone', scope: 'wallets', type: 'mobile', note: 'Mobile money and e-wallet providers.' },
  wallet: { label: 'Wallet', icon: 'bi-wallet2', scope: 'wallets', type: 'wallet', note: 'Stored-value wallets (account type “wallet”).' },
  account: { label: 'GL account', icon: 'bi-journal-text', scope: 'gl', note: 'One GL account, a whole subtype book, or the whole chart as a net position.' },
  customer: { label: 'Customer', icon: 'bi-people', scope: 'customers', note: 'Statement of account: invoices, payments and the running balance.' },
  supplier: { label: 'Supplier', icon: 'bi-truck', scope: 'suppliers', note: 'Statement of account: bills, payments and what is still owed.' },
};

function stmtKindMeta(kind) {
  const key = String(kind || '').toLowerCase();
  return STATEMENT_KIND_META[key] || { label: UI.humanize(key || 'Statement'), icon: 'bi-file-earmark-text', scope: 'none', note: '' };
}

function stmtToday() { return UI.isoDate(new Date()); }

function stmtMonthStart() {
  const d = new Date();
  return UI.isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}

/** The query string of the current hash route, as a URLSearchParams. */
function stmtQuery() {
  return new URLSearchParams((String(location.hash).split('?')[1] || ''));
}

function stmtOption(value, label, selected) {
  const v = String(value === null || value === undefined ? '' : value);
  return `<option value="${UI.esc(v)}"${v === String(selected === null || selected === undefined ? '' : selected) ? ' selected' : ''}>${UI.esc(label)}</option>`;
}

/** The statements this user may open, as filter pills ([] when nothing is allowed). */
async function stmtKindPills(active) {
  try {
    const rows = (await AppAPI.get('/statements')).data.rows || [];
    if (!rows.length) return '';
    return UI.pills(rows.map((r) => [r.kind, stmtKindMeta(r.kind).label]), active, '#/statements/');
  } catch (err) {
    return '';
  }
}


/* --------------------------------------------------------------- index ---- */
Pages.statements = async function (parts) {
  if (!ERP.can('statements.view')) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'Statements permission is required.');
    return;
  }
  // #/statements/<kind> opens one statement; #/statements lists them (one engine, one page).
  if (parts && parts[0]) return Pages.statement(parts);
  const page = document.getElementById('page');
  const res = await AppAPI.get('/statements');
  const rows = res.data.rows || [];
  const cards = rows.map((r) => {
    const m = stmtKindMeta(r.kind);
    return `<div class="col-12 col-md-6 col-xl-4">
      <div class="card-soft p-3 h-100 d-flex flex-column">
        <div class="d-flex align-items-center gap-2 mb-2">
          <i class="bi ${m.icon} fs-4 text-primary"></i>
          <div class="fw-semibold flex-grow-1">${UI.esc(r.label || m.label)}</div>
        </div>
        <p class="small text-muted flex-grow-1 mb-3">${UI.esc(m.note)}</p>
        <div><a class="btn btn-sm btn-primary" href="#/statements/${UI.esc(r.kind)}">
          <i class="bi bi-journal-text me-1"></i>Open statement</a></div>
      </div>
    </div>`;
  }).join('');
  page.innerHTML = `${UI.pageHead({
    title: 'Statements',
    subtitle: 'One bank-style statement for every ledger — opening balance, every movement with a running balance, period totals, print and PDF',
    back: true,
  })}
  ${rows.length
    ? `<div class="row g-3">${cards}</div>
       <p class="small text-muted mt-3 mb-0"><i class="bi bi-info-circle me-1"></i>
       Every statement opens on the current month. Change the dates or the ledger inside the statement itself and press Apply.</p>`
    : `<div class="card-soft p-4">${UI.empty('No statement available', 'Your role does not cover any ledger statement. Ask an administrator for reports.view, accounting.view, money.view, customers.view or suppliers.view.')}</div>`}`;
};

/* ------------------------------------------------------- one statement ---- */
/** Builds the ledger selector for the current kind; returns { html, apply }. */
async function stmtLedgerSelector(kind, meta, picked, book) {
  const req = new URLSearchParams();
  if (meta.scope === 'wallets') {
    const res = await AppAPI.get('/money-accounts').catch(() => ({ data: { rows: [] } }));
    const rows = (res.data.rows || []).filter((w) => !meta.type || String(w.account_type) === meta.type);
    const html = `<div><label class="form-label">Ledger</label>
      <select class="form-select form-select-sm" name="account_id">
        ${stmtOption('', `All ${meta.label.toLowerCase()} accounts (${rows.length})`, picked)}
        ${rows.map((w) => stmtOption(w.id, `${w.name} — ${w.code}${w.account_type ? ' · ' + w.account_type : ''}`, picked)).join('')}
      </select></div>`;
    if (picked) req.set('account_id', picked);
    return { html, req };
  }
  if (meta.scope === 'gl') {
    const res = await AppAPI.get('/lookups/accounts?per_page=500').catch(() => ({ data: { rows: [] } }));
    const rows = res.data.rows || [];
    const money = rows.filter((a) => ['cash', 'bank', 'mobile', 'card', 'wallet'].includes(String(a.account_subtype)));
    const other = rows.filter((a) => !money.includes(a));
    const chosen = book || 'money';
    const html = `<div><label class="form-label">Book</label>
      <select class="form-select form-select-sm" name="book">
        ${stmtOption('money', 'All money accounts (cash · bank · mobile · card · wallet)', chosen)}
        ${stmtOption('all', 'Whole chart of accounts (net position, Dr − Cr)', chosen)}
        ${['cash', 'bank', 'mobile', 'card', 'wallet'].map((s) => {
          const n = rows.filter((a) => String(a.account_subtype) === s).length;
          return n ? stmtOption(s, `All ${s} accounts (${n})`, chosen) : '';
        }).join('')}
        ${money.length ? `<optgroup label="One money account">${money.map((a) => stmtOption('acc:' + a.id, `${a.code} · ${a.name}`, chosen)).join('')}</optgroup>` : ''}
        ${other.length ? `<optgroup label="One chart account">${other.map((a) => stmtOption('acc:' + a.id, `${a.code} · ${a.name}`, chosen)).join('')}</optgroup>` : ''}
      </select></div>`;
    if (chosen === 'all') req.set('all', '1');
    else if (String(chosen).indexOf('acc:') === 0) req.set('account_id', String(chosen).slice(4));
    else req.set('subtype', chosen);
    return { html, req };
  }
  if (meta.scope === 'customers' || meta.scope === 'suppliers') {
    const key = meta.scope === 'customers' ? 'customer_id' : 'supplier_id';
    const res = await AppAPI.get('/lookups/' + meta.scope + '?per_page=500').catch(() => ({ data: { rows: [] } }));
    const rows = res.data.rows || [];
    const html = `<div><label class="form-label">${UI.esc(meta.label)}</label>
      <select class="form-select form-select-sm" name="${key}">
        ${stmtOption('', `All ${meta.label.toLowerCase()}s (${rows.length})`, picked)}
        ${rows.map((p) => stmtOption(p.id, `${p.name}${p.code ? ' — ' + p.code : ''}`, picked)).join('')}
      </select></div>`;
    if (picked) req.set(key, picked);
    return { html, req };
  }
  return { html: '', req };
}



/* -------------------------------------------------------- one statement --- */
/** Quick date presets offered next to the From / To boxes. */
function stmtRangePresets() {
  const d = new Date();
  const y = d.getFullYear();
  return [
    ['month', 'This month', UI.isoDate(new Date(y, d.getMonth(), 1)), UI.isoDate(d)],
    ['last', 'Last month', UI.isoDate(new Date(y, d.getMonth() - 1, 1)), UI.isoDate(new Date(y, d.getMonth(), 0))],
    ['quarter', 'This quarter', UI.isoDate(new Date(y, Math.floor(d.getMonth() / 3) * 3, 1)), UI.isoDate(d)],
    ['year', 'This year', UI.isoDate(new Date(y, 0, 1)), UI.isoDate(d)],
    ['all', 'All time', '', ''],
  ];
}

function stmtSelectedRange(dates) {
  if (dates.all) return 'all';
  for (const p of stmtRangePresets()) {
    if (p[0] === 'all') continue;
    if (String(p[2]) === String(dates.from) && String(p[3]) === String(dates.to)) return p[0];
  }
  return '';
}

/** Where the ledger behind this statement is managed, for the "open module" button. */
const STATEMENT_MODULE = {
  money: ['#/money', 'Money accounts', 'money.view'],
  cash: ['#/money', 'Money accounts', 'money.view'],
  bank: ['#/money', 'Money accounts', 'money.view'],
  mobile: ['#/money', 'Money accounts', 'money.view'],
  wallet: ['#/money', 'Money accounts', 'money.view'],
  account: ['#/accounting', 'Accounting', 'accounting.view'],
  customer: ['#/customers', 'Customer accounts', 'customers.view'],
  supplier: ['#/suppliers', 'Suppliers', 'suppliers.view'],
};

function stmtResolveDates(q, meta, picked) {
  const party = picked && (meta.scope === 'customers' || meta.scope === 'suppliers');
  const hasFrom = q.has('from');
  const hasTo = q.has('to');
  const all = q.get('all') === '1';
  const fromRaw = hasFrom ? (q.get('from') || '') : '';
  if (party && (all || fromRaw === '1970-01-01')) {
    const td = q.get('to') || stmtToday();
    return { from: '', to: '', all: true, apiTo: td };
  }
  if (!hasFrom && !hasTo) {
    if (party) {
      return { from: '', to: '', all: true, apiTo: stmtToday() };
    }
    const ms = stmtMonthStart();
    const td = stmtToday();
    return { from: ms, to: td, all: false, apiFrom: ms, apiTo: td };
  }
  const from = hasFrom ? (q.get('from') || '') : '';
  const to = hasTo ? (q.get('to') || '') : '';
  return {
    from,
    to,
    all: false,
    apiFrom: from || stmtMonthStart(),
    apiTo: to || stmtToday(),
  };
}

function stmtApplyApiDates(req, dates) {
  if (dates.all) {
    req.set('all', '1');
    req.set('to', dates.apiTo || stmtToday());
    req.delete('from');
  } else {
    req.set('from', dates.apiFrom);
    req.set('to', dates.apiTo);
    req.delete('all');
  }
}

Pages.statement = async function (parts) {
  const page = document.getElementById('page');
  const kind = String(parts[0] || 'money').split('?')[0].toLowerCase();
  const meta = stmtKindMeta(kind);
  const q = stmtQuery();
  const picked = q.get('account_id') || q.get('customer_id') || q.get('supplier_id') || '';
  const dates = stmtResolveDates(q, meta, picked);
  const from = dates.from;
  const to = dates.to;
  // A link may carry only account_id (an "open statement" link from another screen, a
  // bookmark). In that case the book select must open on that account instead of falling
  // back to the default money book, otherwise the id would be silently ignored.
  const book = q.get('book') || (meta.scope === 'gl' && picked ? 'acc:' + picked : '');
  const sel = await stmtLedgerSelector(kind, meta, picked, book);
  const req = sel.req;
  if (q.get('search')) req.set('search', q.get('search'));
  stmtApplyApiDates(req, dates);

  const presets = stmtRangePresets();
  const rangePick = stmtSelectedRange(dates);
  const filterForm = `<form class="card-soft p-3 mb-3 table-filters report-filters" id="stmtFilter">
    <div><label class="form-label">Quick range</label>
      <select class="form-select form-select-sm" id="stmtRange">
        <option value=""${rangePick === '' && !dates.all ? ' selected' : ''}>Custom…</option>
        ${presets.map((p) => `<option value="${p[0]}"${rangePick === p[0] ? ' selected' : ''}>${p[1]}</option>`).join('')}
      </select></div>
    <div><label class="form-label">From</label>
      <input type="date" class="form-control form-control-sm" name="from" value="${UI.esc(from)}"></div>
    <div><label class="form-label">To</label>
      <input type="date" class="form-control form-control-sm" name="to" value="${UI.esc(to)}"></div>
    ${sel.html}
    <div class="d-flex flex-column gap-1 align-self-end">
      <button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-funnel me-1"></i>Apply</button>
      <a class="btn btn-sm btn-outline-secondary" href="#/statements/${UI.esc(kind)}" title="Reset to this month">
        <i class="bi bi-arrow-counterclockwise"></i> Reset</a>
    </div>
  </form>`;

  const pills = await stmtKindPills(kind);
  const mod = STATEMENT_MODULE[kind];
  const actions = [];
  if (mod && ERP.can(mod[2])) {
    actions.push(`<a class="btn btn-outline-secondary btn-sm" href="${mod[0]}"><i class="bi bi-arrow-up-right-square me-1"></i>${mod[1]}</a>`);
  }
  if (meta.scope === 'wallets' && picked) {
    actions.push(`<a class="btn btn-outline-secondary btn-sm" href="#/money/view/${UI.esc(picked)}"><i class="bi bi-wallet2 me-1"></i>Open wallet</a>`);
  }
  if (meta.scope === 'customers' && picked) {
    actions.push(`<a class="btn btn-outline-secondary btn-sm" href="#/customers/${UI.esc(picked)}"><i class="bi bi-person me-1"></i>Open customer</a>`);
  }
  if (meta.scope === 'suppliers' && picked) {
    actions.push(`<a class="btn btn-outline-secondary btn-sm" href="#/suppliers/${UI.esc(picked)}"><i class="bi bi-truck me-1"></i>Open supplier</a>`);
  }

  let data = null;
  let failure = '';
  try {
    data = (await AppAPI.get('/statements/' + kind + '?' + req.toString())).data;
  } catch (err) {
    failure = (err && err.message) || 'Could not build this statement.';
  }

  const head = UI.pageHead({
    title: meta.label + ' statement',
    subtitle: 'Opening balance → every movement with a running balance → period totals',
    back: true,
  });
  if (failure) {
    page.innerHTML = `${head}${pills}${filterForm}
      ${UI.alertHtml(UI.esc(failure), 'danger')}
      <p class="small text-muted">The <a href="#/statements">Statements</a> page lists the ledgers your role can read.</p>`;
  } else {
    page.innerHTML = UI.statementHtml(data, {
      back: false,
      pills,
      filters: filterForm,
      actions: actions.join(''),
      subtitle: 'opening → closing',
    });
  }

  const form = document.getElementById('stmtFilter');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new URLSearchParams(new FormData(form));
    const partyKey = meta.scope === 'customers' ? 'customer_id' : (meta.scope === 'suppliers' ? 'supplier_id' : '');
    const partyPicked = partyKey && String(fd.get(partyKey) || picked || '').trim() !== '';
    const rangeVal = String(document.getElementById('stmtRange')?.value || '');
    const fromEmpty = !String(fd.get('from') || '').trim();
    const toEmpty = !String(fd.get('to') || '').trim();
    [...fd.keys()].forEach((k) => { if (String(fd.get(k)).trim() === '') fd.delete(k); });
    if (rangeVal === 'all' || (partyPicked && fromEmpty && toEmpty)) {
      fd.set('all', '1');
      fd.delete('from');
      if (!fd.get('to')) fd.set('to', stmtToday());
    } else {
      fd.delete('all');
    }
    const qs = fd.toString();
    location.hash = `#/statements/${kind}${qs ? '?' + qs : ''}`;
  });
  document.getElementById('stmtRange')?.addEventListener('change', (e) => {
    if (!form) return;
    if (!e.target.value) {
      form.querySelector('[name="from"]').value = '';
      form.querySelector('[name="to"]').value = '';
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      return;
    }
    const p = presets.find((x) => x[0] === e.target.value);
    if (!p) return;
    form.querySelector('[name="from"]').value = p[2] || '';
    form.querySelector('[name="to"]').value = p[3] || '';
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  document.getElementById('stmtEnginePrint')?.addEventListener('click', () => {
    if (data) UI.printStatement(data);
  });
};
