/** DD/MM/YYYY for daily report (e.g. 04/09/2026). */
function reportDateSlash(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const m2 = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (m2) return `${m2[1]}/${m2[2]}/${m2[3]}`;
  return s;
}

Pages.reports = async function (parts) {
  // Mount token: several awaits below must not paint into a page the user left.
  const routeToken = ERP.pageToken();
  const clean = (v) => String(v || '').split('?')[0];
  const p0 = clean(parts[0]);
  const p1 = clean(parts[1]);
  const q = new URLSearchParams((location.hash.split('?')[1] || ''));
  const iso = (d) => {
    const x = d instanceof Date ? d : new Date(d);
    const p = (n) => String(n).padStart(2, '0');
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
  };
  const today = iso(new Date());
  const bindRepDateHints = () => {
    const wire = (inputId, hintId) => {
      const inp = document.getElementById(inputId);
      const hint = document.getElementById(hintId);
      if (!inp || !hint) return;
      const paint = () => {
        hint.textContent = reportDateSlash(inp.value) || '—';
      };
      inp.addEventListener('change', paint);
      inp.addEventListener('input', paint);
      paint();
    };
    wire('repFrom', 'repFromDmy');
    wire('repTo', 'repToDmy');
  };
  const legacyKey = p1 ? p1 : p0;
  const isDaily = legacyKey === 'daily_report' || legacyKey === 'daily_closing' || p0 === 'daily_closing';
  const staffDaily = legacyKey === 'daily_closing' || (p0 === 'daily_closing' && !p1);
  const canStaffDaily = ERP.canReport('daily_closing', 'overview') || ERP.can('reports.view') || ERP.can('pos.use');
  const DAILY_REPORT = 'daily_report';
  const repFilterStoreKey = (rep) => 'erp_rep_filter:' + rep;
  const REP_FILTER_KEYS = [
    'from', 'to', 'as_of', 'customer_id', 'supplier_id', 'category_id',
    'user_id', 'source', 'search', 'invoice_id', 'days', 'branch_id', 'location_id', 'invoice_type',
  ];
  const loadRepFilter = (rep) => {
    try {
      return JSON.parse(sessionStorage.getItem(repFilterStoreKey(rep)) || '{}');
    } catch {
      return {};
    }
  };
  const saveRepFilter = (rep, data) => {
    sessionStorage.setItem(repFilterStoreKey(rep), JSON.stringify(data || {}));
  };
  const repFilterFromQuery = (params) => {
    const out = {};
    REP_FILTER_KEYS.forEach((k) => {
      const v = params.get(k);
      if (v !== null && v !== '') out[k] = v;
    });
    return out;
  };
  const monthStart = () => iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  // Ledger statements are owned by the Statement Engine: this page never paints one.
  // A report route that lands on a ledger statement is handed straight to
  // #/statements/<kind> with the same period and filters (book=all is the engine's
  // whole-chart net position), so every ledger prints the one canonical sheet.
  const STATEMENT_HANDOFF = {
    customer_statement: { kind: 'customer', party: 'customer_id', perm: ['customers.view', 'reports.view'] },
    supplier_statement: { kind: 'supplier', party: 'supplier_id', perm: ['suppliers.view', 'reports.view'] },
    money_statement: { kind: 'money', perm: ['money.view', 'reports.view'], search: false },
    account_statement: { kind: 'account', perm: ['accounting.view', 'reports.view'], book: 'all' },
  };
  const handoff = STATEMENT_HANDOFF[legacyKey];
  if (handoff) {
    const n = new URLSearchParams();
    const hf = q.get('from') || today;
    const ht = q.get('to') || hf;
    n.set('from', hf);
    n.set('to', ht);
    if (handoff.book) n.set('book', handoff.book);
    if (handoff.party && q.get(handoff.party)) n.set(handoff.party, q.get(handoff.party));
    // The engine searches GL books, customers and suppliers; a money book ignores it.
    if (handoff.search !== false && q.get('search')) n.set('search', q.get('search'));
    const allowed = (handoff.perm || ['reports.view']).some((p) => ERP.can(p));
    if (allowed) {
      location.replace('#/statements/' + handoff.kind + '?' + n.toString());
      return;
    }
    ERP.setPageHtml(UI.empty(
      'Statements moved',
      'Ledger statements are printed by the Statement Engine now. Ask an administrator for '
      + handoff.perm[0] + ' to open this one.'
    ), 'reports', routeToken);
    return;
  }

  const cat = await AppAPI.get('/reports');
  let groups = (cat.data.groups || []).map((g) => ({
    ...g,
    reports: (g.reports || []).filter((r) => r.key !== 'daily_closing' && ERP.canReport(r.key, g.key)),
  })).filter((g) => g.reports.length);
  // One report, one tab: the catalogue lists a few sheets in more than one group
  // (Batch stock under Inventory and Medicines, profitability under Medicines and
  // Finance, purchase tax under Purchases and Tax). The first permitted group
  // keeps the key, later copies are dropped and emptied groups disappear, so the
  // menu never offers the same report twice. It runs after the permission filter
  // so a report reachable only through a later group is still listed.
  const seenRepKeys = new Set();
  groups = groups.map((g) => ({
    ...g,
    reports: (g.reports || []).filter((r) => {
      if (seenRepKeys.has(r.key)) return false;
      seenRepKeys.add(r.key);
      return true;
    }),
  })).filter((g) => g.reports.length);
  const findRepIn = (gs, key) => {
    for (const g of gs) {
      if ((g.reports || []).some((r) => r.key === key)) return true;
    }
    return false;
  };
  if (staffDaily) {
    if (!canStaffDaily) {
      ERP.setPageHtml(UI.empty('No access', 'Daily report is not assigned to this account.'), 'reports', routeToken);
      return;
    }
    groups = [{
      key: 'staff_daily',
      label: 'Daily report',
      icon: 'calendar-check',
      reports: [{ key: 'daily_closing', label: 'Daily report', dated: true, layout: 'daily' }],
    }];
  } else if (legacyKey === 'daily_report' && !findRepIn(groups, 'daily_report')
    && (ERP.canReport('daily_report', 'overview') || ERP.can('reports.view'))) {
    let ov = groups.find((g) => g.key === 'overview');
    if (!ov) {
      ov = { key: 'overview', label: 'Overview', icon: 'speedometer2', reports: [] };
      groups = [ov, ...groups];
    }
    ov.reports = [{ key: 'daily_report', label: 'Daily operations (admin)', dated: true, layout: 'daily' }, ...(ov.reports || [])];
  }
  if (!groups.length) {
    ERP.setPageHtml(UI.empty('No access', 'No report groups assigned to this account.'), 'reports', routeToken);
    return;
  }
  const groupKeys = new Set(groups.map((g) => g.key));
  const findRep = (key, preferGroup) => {
    if (!key) return null;
    let fallback = null;
    for (const g of groups) {
      const hit = (g.reports || []).find((r) => r.key === key);
      if (!hit) continue;
      const packed = { ...hit, group: g.key, group_label: g.label, icon: g.icon };
      if (preferGroup && g.key === preferGroup) return packed;
      if (!fallback) fallback = packed;
    }
    return fallback;
  };
  const reportPath = (group, key) => {
    if (key === 'daily_closing') return '#/reports/daily_closing';
    return '#/reports/' + group + '/' + key;
  };

  let preferGroup = null;
  let raw = null;
  let menuOnly = false;
  if (staffDaily) {
    preferGroup = 'staff_daily';
    raw = 'daily_closing';
  } else if (p1) {
    preferGroup = p0;
    raw = p1;
  } else if (p0 && groupKeys.has(p0)) {
    preferGroup = p0;
    menuOnly = true;
  } else if (p0) {
    raw = p0;
  } else {
    preferGroup = groups[0].key;
    const first = groups[0].reports?.[0];
    if (first) {
      location.hash = reportPath(groups[0].key, first.key);
      return;
    }
  }

  let current = raw ? findRep(raw, preferGroup) : null;
  if (!current && preferGroup) {
    const g = groups.find((x) => x.key === preferGroup) || groups[0];
    if (menuOnly) {
      current = { key: '', label: g.label, dated: false, layout: 'menu', group: g.key, group_label: g.label, icon: g.icon };
    } else {
      const first = g.reports?.[0];
      if (first) {
        location.hash = reportPath(g.key, first.key);
        return;
      }
    }
  }
  if (!current && raw) {
    const g = groups[0];
    const first = g.reports?.[0];
    if (first) {
      location.hash = reportPath(g.key, first.key);
      return;
    }
  }
  if (!current) {
    ERP.setPageHtml(UI.empty('No access', 'No report assigned to this account.'), 'reports', routeToken);
    return;
  }

  if (current.key) {
    const want = reportPath(current.group, current.key);
    const nowPath = '#' + (location.hash.replace(/^#/, '').split('?')[0]);
    const flatLegacy = !p1 && p0 && !groupKeys.has(p0);
    const wrongGroup = !!p1 && preferGroup && preferGroup !== current.group;
    if ((flatLegacy || wrongGroup) && nowPath !== want) {
      location.hash = want;
      return;
    }
  }

  const type = current.key;
  let from = monthStart();
  let to = today;
  let asOf = to;
  let customerId = '';
  let supplierId = '';
  let categoryId = '';
  let userId = '';
  const branchId = '';
  const locationId = '';
  const invoiceType = '';
  let source = '';
  let search = '';
  let invoiceId = '';
  let days = '90';

  if (type && !menuOnly) {
    if (q.toString()) {
      const incoming = repFilterFromQuery(q);
      if (Object.keys(incoming).length) {
        saveRepFilter(type, { ...loadRepFilter(type), ...incoming });
      }
      location.replace(reportPath(current.group, type));
      return;
    }
    const sf = loadRepFilter(type);
    if (type === DAILY_REPORT || type === 'daily_closing') {
      from = sf.from || today;
      to = sf.to || today;
    } else {
      from = sf.from || monthStart();
      to = sf.to || today;
    }
    asOf = sf.as_of || to;
    customerId = sf.customer_id || '';
    supplierId = sf.supplier_id || '';
    categoryId = sf.category_id || '';
    userId = sf.user_id || '';
    source = sf.source || '';
    search = sf.search || '';
    invoiceId = sf.invoice_id || '';
    days = sf.days || '90';
  }

  const SALES_BY_USER = type === 'sales_by_employee';
  const PERSONAL_DAILY = type === 'sales_daily';
  let salesByUserId = '';
  if (SALES_BY_USER) {
    salesByUserId = userId;
  }
  const group = groups.find((g) => g.key === current.group) || groups[0];
  const dated = current.dated !== false && current.layout !== 'menu';
  const need = current.filters || [];
  const extra = {};
  if (dated) {
    extra.from = from;
    extra.to = to;
  }
  if (current.as_of) extra.as_of = asOf;
  if (SALES_BY_USER) {
    if (salesByUserId) extra.user_id = salesByUserId;
  } else if (!PERSONAL_DAILY) {
  if (customerId) extra.customer_id = customerId;
  if (supplierId) extra.supplier_id = supplierId;
  if (categoryId) extra.category_id = categoryId;
  if (branchId) extra.branch_id = branchId;
  if (locationId) extra.location_id = locationId;
  if (invoiceType) extra.invoice_type = invoiceType;
  if (userId) extra.user_id = userId;
  }
  if (source) extra.source = source;
  if (search) extra.search = search;
  if (invoiceId) extra.invoice_id = invoiceId;
  if (type === 'near_expiry') extra.days = days;
  if (current.group) extra._group = current.group;
  const csvQs = new URLSearchParams({ export: 'csv', ...extra }).toString();
  const period = current.layout === 'menu' ? '' : (current.as_of
    ? ('As of ' + reportDateSlash(asOf))
    : (dated ? (reportDateSlash(from) + ' to ' + reportDateSlash(to)) : 'As of today'));

  const look = { customers: [], suppliers: [], categories: [], users: [], branches: [], locations: [], invoices: [] };
  const needBranch = need.includes('branch') || need.includes('store');
  if (!menuOnly && need.includes('invoice_id')) {
    const invQ = search || invoiceId ? (search || invoiceId) : '';
    const invParams = new URLSearchParams();
    if (invQ) invParams.set('search', invQ);
    if (invoiceId) invParams.set('include_id', invoiceId);
    if (dated && from) invParams.set('from', from);
    if (dated && to) invParams.set('to', to);
    await AppAPI.get('/reports/sales-invoices-lookup?' + invParams.toString())
      .then((r) => { look.invoices = r.data.rows || []; })
      .catch(() => {});
  }
  if (!menuOnly && (need.includes('customer') || need.includes('supplier') || need.includes('category') || need.includes('user') || needBranch || SALES_BY_USER)) {
    const jobs = [];
    jobs.push(need.includes('customer')
      ? AppAPI.get('/lookups/customers').then((r) => { look.customers = r.data.rows || []; }).catch(() => {})
      : Promise.resolve());
    jobs.push(need.includes('supplier')
      ? AppAPI.get('/lookups/suppliers').then((r) => { look.suppliers = r.data.rows || []; }).catch(() => {})
      : Promise.resolve());
    jobs.push(need.includes('category')
      ? AppAPI.get('/lookups/categories').then((r) => { look.categories = r.data.rows || []; }).catch(() => {})
      : Promise.resolve());
    jobs.push(need.includes('user') || SALES_BY_USER
      ? (SALES_BY_USER
        ? AppAPI.get('/reports/sales-users').then((r) => { look.users = r.data.rows || []; }).catch(() => {})
        : (ERP.can('users.manage')
      ? AppAPI.get('/users').then((r) => { look.users = r.data.rows || []; }).catch(() => {})
          : Promise.resolve()))
      : Promise.resolve());
    jobs.push(needBranch
      ? AppAPI.get('/branches?lookup=1').then((r) => { look.branches = r.data.rows || []; }).catch(() => {})
      : Promise.resolve());
    jobs.push(needBranch
      ? AppAPI.get('/locations?lookup=1').then((r) => { look.locations = r.data.rows || []; }).catch(() => {})
      : Promise.resolve());
    await Promise.all(jobs);
  }

  const opt = (rows, val, label) => rows.map((r) =>
    '<option value="' + r.id + '" ' + (String(r.id) === String(val) ? 'selected' : '') + '>' + UI.esc(r[label] || r.name || r.full_name) + '</option>'
  ).join('');
  const repAllOpt = '<option value="">All</option>';
  const repSelectAttrs = 'class="form-select form-select-sm lookup-skip" data-filter-all="1"';
  const partyOpt = (rows, val) => rows.map((r) => {
    const name = r.name || r.full_name || '';
    const phone = r.phone || r.mobile || '';
    const sub = phone || r.code || '';
    return '<option value="' + r.id + '" data-sub="' + UI.esc(sub) + '" '
      + (String(r.id) === String(val) ? 'selected' : '') + '>' + UI.esc(name) + '</option>';
  }).join('');

  const qsKeep = () => '';

  const filterFields = [];
  if (!menuOnly && dated && !current.as_of) {
    if (type === DAILY_REPORT) {
      filterFields.push('<div><label class="form-label">From</label>'
        + '<input type="date" class="form-control form-control-sm" id="repFrom" lang="en-GB" value="' + from + '">'
        + '<div class="form-text fw-semibold rep-dmy-hint" id="repFromDmy">' + reportDateSlash(from) + '</div></div>');
      filterFields.push('<div><label class="form-label">To</label>'
        + '<input type="date" class="form-control form-control-sm" id="repTo" lang="en-GB" value="' + to + '">'
        + '<div class="form-text fw-semibold rep-dmy-hint" id="repToDmy">' + reportDateSlash(to) + '</div></div>');
    } else {
    filterFields.push('<div><label class="form-label">Date range</label><div class="d-flex gap-1">'
      + '<input type="date" class="form-control form-control-sm" id="repFrom" value="' + from + '">'
      + '<input type="date" class="form-control form-control-sm" id="repTo" value="' + to + '">'
      + '</div></div>');
    }
    if (type === DAILY_REPORT) {
      filterFields.push('<div class="report-daily-ranges"><label class="form-label">Quick range</label>'
        + '<div class="d-flex flex-wrap gap-1">'
        + '<button type="button" class="btn btn-sm btn-outline-secondary" data-daily-range="today">Today</button>'
        + '<button type="button" class="btn btn-sm btn-outline-secondary" data-daily-range="yesterday">Yesterday</button>'
        + '<button type="button" class="btn btn-sm btn-outline-secondary" data-daily-range="last7">Last 7 days</button>'
        + '<button type="button" class="btn btn-sm btn-outline-secondary" data-daily-range="month">This month</button>'
        + '</div></div>');
    }
  }
  if (!menuOnly && current.as_of) {
    filterFields.push('<div><label class="form-label">As of date</label><input type="date" class="form-control form-control-sm" id="repAsOf" value="' + asOf + '"></div>');
    filterFields.push('<div><label class="form-label">From (optional)</label><input type="date" class="form-control form-control-sm" id="repFrom" value="' + from + '"></div>');
  }
  if (!menuOnly && need.includes('customer')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Patient</label>'
      + '<select ' + repSelectAttrs + ' id="repCustomer" data-selection-sub="1" placeholder="Search name or phone…">'
      + repAllOpt + partyOpt(look.customers, customerId) + '</select></div>');
  }
  if (!menuOnly && need.includes('supplier')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Supplier</label>'
      + '<select ' + repSelectAttrs + ' id="repSupplier" data-selection-sub="1" placeholder="Search name or phone…">'
      + repAllOpt + partyOpt(look.suppliers, supplierId) + '</select></div>');
  }
  if (!menuOnly && need.includes('category')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Category</label>'
      + '<select ' + repSelectAttrs + ' id="repCategory" placeholder="Search category…">'
      + repAllOpt + opt(look.categories, categoryId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('branch')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Branch</label>'
      + '<select ' + repSelectAttrs + ' id="repBranch" placeholder="Select branch…">'
      + repAllOpt + opt(look.branches, branchId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('store')) {
    const storeRows = branchId
      ? look.locations.filter((l) => String(l.branch_id) === String(branchId))
      : look.locations;
    filterFields.push('<div class="report-filter-party"><label class="form-label">Store</label>'
      + '<select ' + repSelectAttrs + ' id="repStore" placeholder="Select store…">'
      + repAllOpt + opt(storeRows, locationId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('invoice_type')) {
    const types = [['', 'All'], ['standard', 'Standard'], ['pos', 'POS']];
    filterFields.push('<div><label class="form-label">Invoice type</label>'
      + '<select ' + repSelectAttrs + ' id="repInvoiceType">'
      + types.map(([v, l]) => '<option value="' + v + '" ' + (invoiceType === v ? 'selected' : '') + '>' + l + '</option>').join('')
      + '</select></div>');
  }
  if (!menuOnly && need.includes('source')) {
    const sources = [
      ['', 'All'], ['login', 'Login'], ['sales', 'Sales'], ['purchases', 'Purchases'],
      ['inventory', 'Inventory'], ['accounting', 'Accounting'], ['settings', 'Settings'],
      ['payment', 'Payments'],
    ];
    filterFields.push('<div><label class="form-label">Source</label><select ' + repSelectAttrs + ' id="repSource">'
      + sources.map(([v, l]) => '<option value="' + v + '" ' + (source === v ? 'selected' : '') + '>' + l + '</option>').join('')
      + '</select></div>');
  }
  if (!menuOnly && (need.includes('user') || SALES_BY_USER)) {
    filterFields.push('<div><label class="form-label">User</label>'
      + '<select ' + repSelectAttrs + ' id="repUser">' + repAllOpt + opt(look.users, userId, 'full_name') + '</select></div>');
  }
  if (!menuOnly && need.includes('invoice_id')) {
    const invOpt = (look.invoices || []).map((r) => {
      const label = (r.invoice_no || '') + ' · ' + UI.date(r.invoice_date) + ' · ' + UI.esc(r.customer_name || '') + ' · ' + UI.money(r.total_amount);
      return '<option value="' + r.id + '" ' + (String(r.id) === String(invoiceId) ? 'selected' : '') + '>' + label + '</option>';
    }).join('');
    filterFields.push('<div class="report-filter-party"><label class="form-label">Invoice</label>'
      + '<select ' + repSelectAttrs + ' id="repInvoice" placeholder="Search invoice no or customer…">'
      + repAllOpt + invOpt + '</select></div>');
  }
  if (!menuOnly && need.includes('search')) {
    const ph = need.includes('invoice_id') ? 'Invoice no or customer…' : 'Search…';
    filterFields.push('<div><label class="form-label">Search</label><input class="form-control form-control-sm" id="repSearch" value="' + UI.esc(search) + '" placeholder="' + ph + '"></div>');
  }
  if (!menuOnly && type === 'near_expiry') {
    const dayOpts = [30, 60, 90, 180];
    filterFields.push('<div><label class="form-label">Days remaining</label><select class="form-select form-select-sm lookup-skip" id="repDays">'
      + dayOpts.map((d) => '<option value="' + d + '" ' + (String(days) === String(d) ? 'selected' : '') + '>' + d + ' days</option>').join('')
      + '</select></div>');
  }

  const salesByUserLabel = SALES_BY_USER
    ? (salesByUserId
      ? (look.users.find((u) => String(u.id) === String(salesByUserId))?.full_name
        || look.users.find((u) => String(u.id) === String(salesByUserId))?.username
        || 'Selected user')
      : 'All users')
    : '';
  const showChrome = !menuOnly && type && type !== 'overview';
  const showGroups = true;
  const crumbs = '<nav class="report-crumbs no-print" aria-label="breadcrumb">'
      + '<a href="#/reports/' + group.key + '">Reports</a><span>/</span>'
      + '<a href="#/reports/' + group.key + '">' + UI.esc(group.label) + '</a>'
      + (type ? '<span>/</span><span class="active">' + UI.esc(current.label) + '</span>' : '')
      + '</nav>';

  const catNav = showGroups ? ('<aside class="report-nav no-print">'
    + '<div class="report-nav-title">Categories</div>'
    + groups.map((g) => {
      const first = (g.reports || [])[0]?.key || g.key;
      const href = g.reports?.length === 1 ? reportPath(g.key, first) : ('#/reports/' + g.key);
      return '<a class="report-nav-item ' + (g.key === current.group ? 'active' : '') + '" href="' + href + (g.key === current.group ? qsKeep() : '') + '">'
        + '<i class="bi bi-' + (g.icon || 'bar-chart') + '"></i><span>' + UI.esc(g.label) + '</span>'
        + '<span class="report-nav-count">' + (g.reports || []).length + '</span></a>';
    }).join('')
    + '</aside>') : '';

  const subMenu = (group?.reports?.length)
    ? ('<div class="report-submenu no-print">'
      + '<div class="report-submenu-head">'
      + '<div class="fw-semibold"><i class="bi bi-' + (group.icon || 'bar-chart') + ' me-1"></i>' + UI.esc(group.label) + '</div>'
      + '<div class="small text-muted">' + group.reports.length + ' report' + (group.reports.length === 1 ? '' : 's') + '</div>'
      + '</div><div class="report-submenu-list">'
      + group.reports.map((r) => '<a class="report-submenu-item ' + (r.key === type ? 'active' : '') + '" href="' + reportPath(group.key, r.key) + qsKeep() + '">'
        + '<span>' + UI.esc(r.label) + '</span>'
        + (r.key === type ? '<i class="bi bi-check2"></i>' : '<i class="bi bi-chevron-right"></i>')
        + '</a>').join('')
      + '</div></div>')
    : '';

  const subBar = (!menuOnly && showGroups && group?.reports?.length > 1)
    ? ('<div class="report-subbar no-print"><div class="report-subbar-label">' + UI.esc(group.label) + '</div>'
      + '<div class="report-subbar-scroll">'
      + group.reports.map((r) => '<a class="report-pill ' + (r.key === type ? 'active' : '') + '" href="' + reportPath(group.key, r.key) + qsKeep() + '">' + UI.esc(r.label) + '</a>').join('')
      + '</div></div>')
    : '';

  // Lookups above were awaited — only paint when this Reports page is still mounted.
  if (!ERP.isActiveRoute('reports', routeToken)) return;
  document.getElementById('page').innerHTML =
    UI.pageHead({
      title: 'Reports',
      subtitle: (menuOnly ? group.label : (current.label
        + (SALES_BY_USER && salesByUserLabel ? ' · ' + salesByUserLabel : '')
        + (PERSONAL_DAILY && ERP.session?.user?.name ? ' · ' + ERP.session.user.name : '')
        + (type === 'overview' || !period ? '' : ' · ' + period))),
      actions: showChrome
        ? ((type === DAILY_REPORT ? '' : '<button class="btn btn-outline-secondary btn-sm" id="repPrintAll" type="button"><i class="bi bi-printer me-1"></i>Print</button>')
          + '<a class="btn btn-outline-secondary btn-sm" href="' + AppAPI.base + '/reports/' + type + '?' + csvQs + '" target="_blank"><i class="bi bi-download me-1"></i>Export</a>')
        : '',
    })
    + '<div class="report-shell">'
    + catNav
    + '<div class="report-main">'
    + crumbs
    + (menuOnly ? subMenu : subBar)
    + (menuOnly ? '<div class="report-menu-hint text-muted small mb-2">Choose a report to open its dedicated page.</div>' : '')
    + (!menuOnly && filterFields.length
      ? ('<div class="card-soft filter-card no-print"><div class="table-filters report-filters">'
        + filterFields.join('')
        + '<button class="btn btn-sm btn-primary align-self-end" type="button" id="repApply"><i class="bi bi-play-fill me-1"></i>Run report</button>'
        + '<button class="btn btn-sm btn-outline-secondary align-self-end" type="button" id="repReset">Reset</button>'
        + (dated && !current.as_of ? '<button class="btn btn-sm btn-outline-primary align-self-end" type="button" id="repToday">Today</button>' : '')
        + '</div></div>')
      : '')
    + '<div id="repPresets"></div><div id="repSummary"></div><div id="repBody" class="report-body"></div>'
    + '</div></div>';

  const applyHash = (overrides = {}) => {
    const nextType = overrides.type || type;
    const nextGroup = overrides.group || current.group;
    const nextRep = findRep(nextType, nextGroup) || current;
    const nextDated = nextRep.dated !== false && nextRep.layout !== 'menu';
    const nextAsOfReport = !!nextRep.as_of;
    const pack = {
      from: overrides.from ?? document.getElementById('repFrom')?.value ?? from,
      to: overrides.to ?? document.getElementById('repTo')?.value ?? to,
      as_of: document.getElementById('repAsOf')?.value || asOf,
      customer_id: document.getElementById('repCustomer')?.value || '',
      supplier_id: document.getElementById('repSupplier')?.value || '',
      category_id: document.getElementById('repCategory')?.value || '',
      user_id: document.getElementById('repUser')?.value || '',
      source: document.getElementById('repSource')?.value || '',
      search: document.getElementById('repSearch')?.value || '',
      invoice_id: document.getElementById('repInvoice')?.value || '',
      days: document.getElementById('repDays')?.value || days,
      ...overrides,
    };
    delete pack.type;
    delete pack.group;
    if (!nextAsOfReport) delete pack.as_of;
    if (!nextDated) {
      delete pack.from;
      delete pack.to;
    }
    if (nextType !== 'near_expiry') delete pack.days;
    Object.keys(pack).forEach((k) => {
      if (pack[k] === '' || pack[k] == null) delete pack[k];
    });
    saveRepFilter(nextType, { ...loadRepFilter(nextType), ...pack });
    const target = reportPath(nextGroup, nextType);
    if (location.hash.split('?')[0] === target) {
      ERP.route();
      return;
    }
    location.hash = target;
  };
  if (type === DAILY_REPORT) bindRepDateHints();
  document.getElementById('repApply')?.addEventListener('click', () => applyHash());
  document.getElementById('repReset')?.addEventListener('click', () => {
    sessionStorage.removeItem(repFilterStoreKey(type));
    location.hash = reportPath(current.group, type);
    ERP.route();
  });
  document.getElementById('repToday')?.addEventListener('click', () => applyHash({ from: today, to: today }));
  document.querySelectorAll('[data-daily-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.dailyRange;
      let f = today;
      let t = today;
      if (mode === 'yesterday') {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        f = iso(d);
        t = f;
      } else if (mode === 'last7') {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        f = iso(d);
        t = today;
      } else if (mode === 'month') {
        f = iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
        t = today;
      }
      const fromEl = document.getElementById('repFrom');
      const toEl = document.getElementById('repTo');
      if (fromEl) fromEl.value = f;
      if (toEl) toEl.value = t;
      applyHash({ from: f, to: t });
    });
  });
  document.getElementById('repSearch')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyHash(); });

  ['repCustomer', 'repSupplier', 'repCategory', 'repBranch', 'repStore', 'repUser', 'repInvoiceType', 'repInvoice', 'repSource'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    UI.initSelect2(el);
    if (el.dataset.filterAll === '1' && !el.value && window.jQuery) {
      $(el).val('').trigger('change');
    }
  });
  const branchEl = document.getElementById('repBranch');
  const storeEl = document.getElementById('repStore');
  if (branchEl && storeEl && window.jQuery) {
    $(branchEl).on('change', () => {
      const bid = branchEl.value;
      const rows = bid ? look.locations.filter((l) => String(l.branch_id) === String(bid)) : look.locations;
      const cur = storeEl.value;
      storeEl.innerHTML = repAllOpt + opt(rows, cur, 'name');
      if (window.jQuery && $(storeEl).data('select2')) {
        $(storeEl).select2('destroy');
      }
      UI.initSelect2(storeEl);
      if (cur && !rows.some((r) => String(r.id) === String(cur))) {
        $(storeEl).val('').trigger('change');
      }
    });
  }

  if (menuOnly) {
    document.getElementById('repBody').innerHTML = '';
    return;
  }

  const res = await AppAPI.get('/reports/' + type + '?' + new URLSearchParams({
    per_page: (type === 'overview' || type === DAILY_REPORT) ? '1' : '50',
    ...extra,
  }).toString());
  // The report body is painted below: drop the result if the page changed hands.
  if (!ERP.isActiveRoute('reports', routeToken)) return;
  const data = res.data || {};
  const layout = data.layout || current.layout || 'table';

  if (current.group === 'audit' && data.summary) {
    const cards = [
      { key: 'audit_trail', label: 'Audit rows', sub: 'user_activities', n: data.summary.audit_rows, icon: 'journal-text' },
      { key: 'login_history', label: 'Login rows', sub: 'login_history', n: data.summary.login_rows, icon: 'box-arrow-in-right' },
      { key: 'recent_activity', label: 'Recent activity', sub: 'recent_activity', n: data.summary.recent_activity, icon: 'phone' },
      { key: 'audit_trail', label: 'Today · audit', sub: 'since midnight', n: data.summary.today_audit, icon: 'calendar-day', today: true },
      { key: 'login_history', label: 'Today · login', sub: 'sessions started', n: data.summary.today_login, icon: 'sunrise', today: true },
    ];
    document.getElementById('repPresets').innerHTML = '<div class="report-presets no-print">' + cards.map((c) =>
      '<button type="button" class="report-preset ' + ((!c.today && c.key === type) ? 'active' : '') + '" data-rep="' + c.key + '" data-today="' + (c.today ? '1' : '') + '">'
      + '<span class="report-preset-n">' + (c.n ?? '—') + '</span>'
      + '<span class="report-preset-l">' + UI.esc(c.label) + '</span>'
      + '<span class="report-preset-s">' + UI.esc(c.sub) + '</span></button>'
    ).join('') + '</div>';
    document.querySelectorAll('.report-preset').forEach((b) => {
      b.onclick = () => applyHash({
        type: b.dataset.rep,
        group: 'audit',
        from: b.dataset.today === '1' ? today : from,
        to: b.dataset.today === '1' ? today : to,
      });
    });
  }

  if (layout === 'daily') {
    paintDailyReport(data, from, to, period, type);
    registerActiveReportSync();
    return;
  }
  if (layout === 'dashboard') {
    paintDashboard(data, from, to);
    return;
  }
  if (layout === 'invoice_profitability') {
    paintInvoiceProfitability(current.label, data);
    return;
  }
  paintSummary(type, data.summary);
  if (layout === 'statement') {
    paintStatement(current.label, period, data, extra, type);
    registerActiveReportSync();
    return;
  }
  paintTable(type, current.label, period, extra, data);
  registerActiveReportSync();
};

function registerActiveReportSync() {
  if (!window.RealtimeSync) return;
  RealtimeSync.registerReport(async () => {
    if (!document.getElementById('repBody') || !document.getElementById('repApply')) return;
    document.getElementById('repApply').click();
  });
}

function invProfitStatusLabel(status) {
  const s = String(status || '').toLowerCase();
  if (window.AcctLang?.statusLabel) {
    return AcctLang.statusLabel(s, { moneyInvoice: s === 'posted' });
  }
  if (s === 'posted') return 'Unpaid';
  if (s === 'partial') return 'Partial';
  if (s === 'paid') return 'Paid';
  return status || '—';
}

function invProfitStatusBadge(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PROFIT') return '<span class="badge text-bg-success">PROFIT</span>';
  if (s === 'LOSS') return '<span class="badge text-bg-danger">LOSS</span>';
  return '<span class="badge text-bg-secondary">BREAK-EVEN</span>';
}

function invProfitMoneyCell(v, tone) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const cls = tone === 'diff' ? (n > 0.0001 ? 'text-success' : (n < -0.0001 ? 'text-danger' : '')) : '';
  return '<span class="text-nowrap ' + cls + '">' + UI.money(n) + '</span>';
}

function paintInvoiceProfitability(title, data) {
  const inv = data.invoice;
  const sum = data.summary || {};
  const rows = data.rows || [];
  if (!inv) {
    document.getElementById('repSummary').innerHTML = '';
    document.getElementById('repBody').innerHTML = UI.empty(
      'Choose an invoice',
      data.message || 'Select a posted sales invoice, then Run report.'
    );
    return;
  }
  const cogsWarn = sum.cogs_mismatch
    ? '<div class="alert alert-warning py-2 small mb-3"><strong>COGS mismatch:</strong> Calculated item COGS '
      + UI.money(sum.calculated_cogs) + ' · Stored invoice COGS ' + UI.money(sum.stored_cogs)
      + ' · Variance ' + UI.money(sum.cogs_variance) + ' · Journal COGS ' + UI.money(sum.journal_cogs) + '</div>'
    : '';
  document.getElementById('repSummary').innerHTML = reportSummaryCards([
    { label: 'Total qty', value: UI.qty(sum.total_quantity), icon: 'bi-stack', raw: sum.total_quantity },
    { label: 'Line sales (gross)', value: UI.money(sum.total_sales), icon: 'bi-graph-up', tone: 'success', raw: sum.total_sales },
    { label: 'Calculated COGS', value: UI.money(sum.calculated_cogs ?? sum.total_cost), icon: 'bi-box-seam', raw: sum.calculated_cogs ?? sum.total_cost },
    { label: 'Gross profit', value: UI.money(sum.difference), icon: 'bi-calculator', tone: Number(sum.difference) >= 0 ? 'success' : 'danger', raw: sum.difference },
    { label: 'Gross margin %', value: (sum.margin_pct ?? 0) + '%', icon: 'bi-percent', raw: sum.margin_pct },
    { label: 'Stored COGS', value: UI.money(sum.stored_cogs ?? inv.cogs_amount), icon: 'bi-archive', raw: sum.stored_cogs },
    { label: 'COGS variance', value: UI.money(sum.cogs_variance), icon: 'bi-exclamation-triangle', tone: Math.abs(Number(sum.cogs_variance)) > 0.05 ? 'warning' : 'plain', raw: sum.cogs_variance },
    { label: 'Journal COGS', value: UI.money(sum.journal_cogs ?? inv.journal_cogs), icon: 'bi-journal-text', raw: sum.journal_cogs },
    { label: 'Result', value: sum.status || '—', icon: 'bi-flag', tone: sum.status === 'PROFIT' ? 'success' : (sum.status === 'LOSS' ? 'danger' : 'plain') },
  ]);
  const header = `<div class="card-soft p-3 mb-3 inv-profit-head">
    <div class="row g-2 small">
      <div class="col-md-3"><span class="text-muted">Invoice</span><div class="fw-semibold">${UI.entityLink('sales_invoice', inv.id, inv.invoice_no)}</div></div>
      <div class="col-md-3"><span class="text-muted">Date</span><div>${UI.date(inv.invoice_date)}</div></div>
      <div class="col-md-3"><span class="text-muted">Status</span><div>${UI.esc(invProfitStatusLabel(inv.status))}</div></div>
      <div class="col-md-3"><span class="text-muted">Branch</span><div>${UI.esc(inv.branch_name || '—')}</div></div>
      <div class="col-md-4"><span class="text-muted">Customer</span><div>${UI.esc(UI.patientDisplayName({ customer_name: inv.customer_name, name: inv.customer_name }))}</div></div>
      <div class="col-md-4"><span class="text-muted">User</span><div>${UI.esc(inv.user_name || '—')}</div></div>
      <div class="col-md-4"><span class="text-muted">Subtotal / Discount / Tax</span><div>${UI.money(inv.subtotal)} · ${UI.money(inv.discount_amount)} · ${UI.money(inv.tax_amount)}</div></div>
      <div class="col-md-4"><span class="text-muted">Invoice total</span><div class="fw-semibold">${UI.money(inv.total_amount)}</div></div>
      <div class="col-md-4"><span class="text-muted">Paid / Outstanding</span><div>${UI.money(inv.paid_amount)} · ${UI.money(inv.outstanding ?? Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount)))}</div></div>
      <div class="col-md-4"><span class="text-muted">Stored COGS (header)</span><div>${UI.money(inv.cogs_amount)}</div></div>
    </div>
    <div class="small text-muted mt-2">Cost price = <strong>posted COGS</strong> on each invoice line (<code>unit_cost</code> × qty in base unit), shown in the line’s sales unit. Matches invoice header COGS / journal. If a line has no stored cost, the report falls back to net inventory issues for this invoice. Sales = historical <code>unit_price</code> / <code>line_total</code>. Invoice discount is not split per line.</div>
  </div>`;
  const footRow = '<tr class="fw-semibold table-light">'
    + '<td colspan="4">TOTAL</td>'
    + '<td class="num">' + UI.qty(sum.total_quantity) + '</td>'
    + '<td></td><td></td>'
    + '<td class="num">' + UI.money(sum.total_cost) + '</td>'
    + '<td class="num">' + UI.money(sum.total_sales) + '</td>'
    + '<td class="num">' + UI.money(sum.difference) + '</td>'
    + '<td>' + invProfitStatusBadge(sum.status) + '</td></tr>';
  document.getElementById('repBody').innerHTML = cogsWarn + header + `
    <div class="table-shell">
      <table id="repTable" class="table table-hover align-middle w-100 mb-0">
        <tfoot>${footRow}</tfoot>
      </table>
    </div>`;
  DT.client('#repTable', {
    data: rows,
    buttons: true,
    printTitle: title + ' · ' + inv.invoice_no,
    ordering: false,
    paging: rows.length > 25,
    searching: false,
    info: rows.length > 25,
    pageLength: 50,
    columns: [
      { title: '#', data: 'line_no', className: 'text-muted' },
      { title: 'Product', data: 'product_name', render: (v) => '<div class="fw-semibold">' + UI.esc(v) + '</div>' },
      { title: 'SKU', data: 'sku', className: 'small text-muted', render: (v) => UI.esc(v || '') },
      { title: 'Unit', data: 'unit_name', render: (v) => UI.esc(v || '—') },
      { title: 'Qty', data: 'quantity', className: 'num', render: (v) => UI.qty(v) },
      { title: 'Cost (line unit)', data: 'unit_cost', className: 'num', render: (v, _, r) => invProfitMoneyCell(v) + (r.cost_source === 'inventory_issue' ? ' <span class="text-muted small">(issue)</span>' : '') },
      { title: 'Sales price', data: 'unit_price', className: 'num', render: (v) => invProfitMoneyCell(v) },
      { title: 'Total cost', data: 'total_cost', className: 'num', render: (v) => invProfitMoneyCell(v) },
      { title: 'Total sales', data: 'total_sales', className: 'num', render: (v) => invProfitMoneyCell(v) },
      { title: 'Difference', data: 'difference', className: 'num', render: (v) => invProfitMoneyCell(v, 'diff') },
      { title: 'Status', data: 'status', render: (v) => invProfitStatusBadge(v) },
    ],
  });
  document.getElementById('repPrintAll')?.addEventListener('click', () => {
    const printRows = rows.map((r) => ({
      line_no: r.line_no,
      product: r.product_name,
      sku: r.sku,
      unit: r.unit_name,
      qty: r.quantity,
      unit_cost: r.unit_cost,
      unit_price: r.unit_price,
      total_cost: r.total_cost,
      total_sales: r.total_sales,
      difference: r.difference,
      status: r.status,
    }));
    printRows.push({
      line_no: '',
      product: 'TOTAL',
      sku: '',
      unit: '',
      qty: sum.total_quantity,
      unit_cost: '',
      unit_price: '',
      total_cost: sum.total_cost,
      total_sales: sum.total_sales,
      difference: sum.difference,
      status: sum.status,
    });
    UI.printDoc({
      title: title,
      subtitle: inv.invoice_no + ' · ' + UI.date(inv.invoice_date) + ' · ' + (inv.customer_name || ''),
      columns: ['line_no', 'product', 'sku', 'unit', 'qty', 'unit_cost', 'unit_price', 'total_cost', 'total_sales', 'difference', 'status'],
      rows: printRows,
      blankEmpty: true,
      notes: 'Total cost = posted line COGS (same as invoice cogs_amount). Total sales = line_total. Stored COGS ' + UI.money(inv.cogs_amount) + ', calculated ' + UI.money(sum.calculated_cogs) + '.',
    });
  });
}

function reportSummaryCards(items) {
  const list = (items || []).filter(Boolean);
  if (!list.length) return '';
  return UI.summaryCards(list.map((s) => ({
    label: s.label,
    value: s.value,
    icon: s.icon || 'bi-dot',
    tone: 'plain',
    href: s.href,
    raw: s.raw,
  })));
}

function paintSummary(type, sum) {
  if (!sum || ['audit_trail', 'login_history', 'recent_activity'].includes(type)) return;
  const money = (k, label, icon, _tone, opts = {}) => {
    if (sum[k] == null) return null;
    let n = Number(sum[k]);
    if (opts.abs) n = Math.abs(n);
    return { label, value: UI.money(n), icon: icon || 'bi-dot', tone: 'plain', raw: n };
  };
  const hypMarginCard = () => {
    if (sum.current_hypothetical_margin == null && sum.expected_profit == null) return null;
    const n = Number(sum.current_hypothetical_margin ?? sum.expected_profit);
    return { label: 'Current hypothetical margin', value: UI.money(n), icon: 'bi-graph-up-arrow', tone: 'success', raw: n };
  };
  const pickMoney = (keys, label, icon, tone) => {
    for (let i = 0; i < keys.length; i++) {
      const card = money(keys[i], label, icon, tone);
      if (card) return card;
    }
    return null;
  };
  const map = {
    sales: [
      money('total', 'Total Sales', 'bi-cash-stack'),
      money('paid', 'Paid', 'bi-check-circle', 'success'),
      money('outstanding', 'Outstanding', 'bi-hourglass', 'warning'),
      money('discount', 'Discount', 'bi-percent'),
      money('tax', 'Tax', 'bi-receipt'),
      money('cogs', 'Historical COGS', 'bi-box-seam'),
      money('gross_profit', 'Historical Gross Profit', 'bi-graph-up-arrow', 'success'),
    ],
    sales_analysis: null,
    sales_summary: null,
    sales_vs_cost: [
      { label: 'Invoices', value: UI.qty(sum.invoices), icon: 'bi-receipt' },
      money('item_sales', 'Item sales', 'bi-cart-check'),
      money('item_cost', 'Item cost', 'bi-box-seam', null, { abs: true }),
      money('profit', 'Sales − cost', 'bi-graph-up-arrow'),
    ],
    sales_by_employee: [
      ...(sum.users != null ? [{ label: 'Users', value: UI.qty(sum.users), icon: 'bi-people' }] : []),
      { label: 'Invoices', value: UI.qty(sum.invoices), icon: 'bi-receipt' },
      money('total', 'Sales', 'bi-cart-check'),
      money('cogs', 'Cost', 'bi-box-seam', null, { abs: true }),
      money('gross_profit', 'Sales − cost', 'bi-graph-up-arrow'),
    ],
    sales_daily: [
      { label: 'Days', value: UI.qty(sum.days), icon: 'bi-calendar3' },
      money('sales', 'Sales', 'bi-cart-check'),
      money('cogs', 'Cost', 'bi-box-seam', null, { abs: true }),
      money('gross_profit', 'Sales − cost', 'bi-graph-up-arrow'),
    ],
    sales_returns: [
      { label: 'Returns', value: UI.qty(sum.returns_count), icon: 'bi-arrow-counterclockwise' },
      money('total', 'Return value', 'bi-cash-stack', 'warning'),
    ],
    sales_return_summary: [
      { label: 'Returns', value: UI.qty(sum.returns_count), icon: 'bi-arrow-counterclockwise' },
      money('total', 'Return value', 'bi-cash-stack', 'warning'),
    ],
    purchases: [
      money('total', 'Total Purchases', 'bi-bag'),
      money('paid', 'Paid', 'bi-check-circle', 'success'),
      money('outstanding', 'Outstanding', 'bi-hourglass', 'warning'),
      money('tax', 'Tax', 'bi-receipt'),
      money('discount', 'Discount', 'bi-percent'),
    ],
    inventory: [
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-capsule' },
      { label: 'Total Stock', value: UI.qty(sum.stock || sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock Value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      hypMarginCard(),
    ],
    current_stock: [
      { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-capsule' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock Value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      hypMarginCard(),
    ],
    stock_valuation: [
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock Value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      hypMarginCard(),
      money('stock_vs_gl', 'Stock vs GL', 'bi-balance-scale', 'warning'),
    ],
    batch_stock: [
      { label: 'Batches', value: UI.qty(sum.batches), icon: 'bi-upc' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    out_of_stock: [
      { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-exclamation-triangle', tone: 'danger' },
    ],
    low_stock: [
      { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-exclamation-circle', tone: 'warning' },
    ],
    expired: [
      { label: 'Batches', value: UI.qty(sum.batches), icon: 'bi-calendar-x', tone: 'danger' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      pickMoney(['stock_value_at_cost', 'purchase_value'], 'Stock Value at cost', 'bi-currency-dollar', 'danger'),
    ],
    near_expiry: [
      { label: 'Batches', value: UI.qty(sum.batches), icon: 'bi-calendar-event', tone: 'warning' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      pickMoney(['stock_value_at_cost', 'purchase_value'], 'Stock Value at cost', 'bi-currency-dollar', 'warning'),
      { label: 'Window (days)', value: UI.qty(sum.days), icon: 'bi-hourglass' },
    ],
    stock_movement: [
      { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-list-ul' },
      { label: 'Qty in', value: UI.qty(sum.qty_in), icon: 'bi-box-arrow-in-down', tone: 'success' },
      { label: 'Qty out', value: UI.qty(sum.qty_out), icon: 'bi-box-arrow-up', tone: 'danger' },
      money('total_cost', 'Total cost', 'bi-currency-dollar'),
    ],
    stock_movement_summary: [
      { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-capsule' },
      { label: 'Opening', value: UI.qty(sum.opening), icon: 'bi-door-open' },
      { label: 'Purchases', value: UI.qty(sum.purchases), icon: 'bi-bag', tone: 'success' },
      { label: 'Sales', value: UI.qty(sum.sales), icon: 'bi-cart', tone: 'danger' },
      { label: 'Closing', value: UI.qty(sum.closing), icon: 'bi-box-seam', tone: 'primary' },
    ],
    inventory_profit: [
      money('revenue', 'Revenue', 'bi-graph-up', 'success'),
      pickMoney(['historical_cogs', 'cost'], 'Historical COGS', 'bi-box-seam'),
      pickMoney(['historical_gross_profit', 'profit'], 'Historical Gross Profit', 'bi-trophy', 'success'),
    ],
    invoice_profitability: [
      money('total_sales', 'Total sales', 'bi-graph-up', 'success'),
      money('total_cost', 'Total cost', 'bi-box-seam'),
      money('difference', 'Difference', 'bi-calculator'),
    ],
    pnl: [
      money('revenue', 'Revenue (GL)', 'bi-graph-up'),
      money('cogs', 'COGS', 'bi-box-seam', null, { abs: true }),
      money('gross_profit', 'Gross Profit', 'bi-graph-up-arrow'),
      money('expenses', 'Expenses', 'bi-wallet2', null, { abs: true }),
      money('net_profit', 'Net Profit', 'bi-trophy'),
    ],
    balance_sheet: [
      money('assets', 'Assets', 'bi-building'),
      money('liabilities', 'Liabilities', 'bi-clipboard'),
      money('equity', 'Equity', 'bi-bank'),
    ],
    cash_flow: [
      money('opening', 'Opening cash', 'bi-door-open'),
      money('net', 'Net movement', 'bi-arrow-left-right'),
      money('closing', 'Closing cash', 'bi-cash-stack', 'success'),
    ],
    trial_balance: [
      money('period_debit', 'Period debit', 'bi-plus-circle'),
      money('period_credit', 'Period credit', 'bi-dash-circle'),
      money('closing_debit', 'Closing debit', 'bi-journal-check'),
      money('closing_credit', 'Closing credit', 'bi-journal-x'),
      { label: 'Balanced', value: (sum.balanced ? 'Yes' : 'No'), icon: 'bi-check2-square', tone: sum.balanced ? 'success' : 'danger', raw: sum.balanced },
    ],
    tax_summary: [
      money('output_tax', 'Output tax (sales)', 'bi-receipt', 'success'),
      money('input_tax', 'Input tax (purchases)', 'bi-receipt-cutoff'),
      money('tax_payable', 'Net tax payable', 'bi-cash-coin', 'warning'),
    ],
    expenses: [money('total', 'Total expenses', 'bi-wallet2', 'warning')],
    money_balances: [
      money('total', 'All balances', 'bi-safe2', 'success'),
      money('mobile', 'Mobile money', 'bi-phone', 'primary'),
      money('cash', 'Cash', 'bi-cash-stack'),
      money('bank', 'Bank', 'bi-bank'),
    ],
    daily_cash: [
      { label: 'Sessions', value: UI.qty(sum.sessions), icon: 'bi-cash-coin' },
      money('expected', 'Expected', 'bi-calculator', 'primary'),
      money('actual', 'Actual', 'bi-safe2', 'success'),
      money('variance', 'Variance', 'bi-slash-circle', 'warning'),
    ],
    money_statement: [
      money('opening', 'Opening', 'bi-door-open'),
      money('in_total', 'Money in', 'bi-arrow-down-left', 'success'),
      money('out_total', 'Money out', 'bi-arrow-up-right', 'danger'),
      money('closing', 'Closing', 'bi-safe2', 'primary'),
    ],
    money_transfers: [
      { label: 'Transfers', value: UI.qty(sum.count), icon: 'bi-arrow-left-right' },
      money('total', 'Amount moved', 'bi-cash-stack'),
    ],
    money_activity: null,
    customer_statement: [
      { label: 'Parties', value: UI.qty(sum.parties), icon: 'bi-people' },
      { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-list-ul' },
      money('debit', 'Debit', 'bi-plus-circle', 'warning'),
      money('credit', 'Credit', 'bi-dash-circle', 'success'),
      money('net', 'Net balance', 'bi-wallet2', 'primary'),
    ],
    supplier_statement: [
      { label: 'Parties', value: UI.qty(sum.parties), icon: 'bi-truck' },
      { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-list-ul' },
      money('debit', 'Debit (bills)', 'bi-plus-circle', 'warning'),
      money('credit', 'Credit (paid)', 'bi-dash-circle', 'success'),
      money('net', 'Net payable', 'bi-wallet2', 'danger'),
    ],
  };
  map.sales_analysis = map.sales;
  map.sales_summary = map.sales;
  map.sales_detail = map.sales;
  map.cogs = map.inventory_profit;
  map.ar = map.customer_balance;
  map.ap = map.supplier_balance;
  map.medicine_list = [{ label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-capsule' }];
  map.expiry_analysis = [{ label: 'Expired batches', value: UI.qty(sum.expired_batches || sum.batches), icon: 'bi-calendar-x', tone: 'danger' }];
  map.negative_stock = [
    { label: 'Lines', value: UI.qty(sum.lines || sum.medicines), icon: 'bi-exclamation-octagon', tone: 'danger' },
    { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
  ];
  map.stock_adjustments = [
    { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-sliders' },
    { label: 'Qty diff', value: UI.qty(sum.qty_diff || sum.difference), icon: 'bi-plus-slash-minus' },
  ];
  map.stock_transfers = [{ label: 'Transfers', value: UI.qty(sum.transfers || sum.lines), icon: 'bi-arrow-left-right' }];
  map.stock_variance = [
    { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-clipboard-data' },
    money('variance_value', 'Variance value', 'bi-currency-dollar', 'warning'),
  ];
  map.fast_moving = [
    { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-lightning', tone: 'success' },
    { label: 'Qty sold', value: UI.qty(sum.quantity || sum.qty), icon: 'bi-stack' },
  ];
  map.slow_moving = [{ label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-hourglass', tone: 'warning' }];
  map.dead_stock = [
    { label: 'Medicines', value: UI.qty(sum.medicines), icon: 'bi-archive', tone: 'secondary' },
    money('stock_value', 'Stock value', 'bi-currency-dollar'),
  ];
  map.gross_profit = [
    money('revenue', 'Revenue', 'bi-graph-up', 'success'),
    money('cogs', 'COGS', 'bi-box-seam'),
    money('gross_profit', 'Gross profit', 'bi-graph-up-arrow', 'success'),
  ];
  map.pnl = map.gross_profit;
  map.today_profit = map.pnl;
  map.monthly_summary = map.pnl;
  map.accounting_health = [
    { label: 'Issues', value: UI.qty(sum.issues), icon: 'bi-heart-pulse', tone: sum.issues ? 'danger' : 'success' },
    money('difference', 'Trial balance diff', 'bi-exclamation-triangle', 'warning'),
    money('revenue_ops_gap', 'GL vs net sales gap', 'bi-arrow-left-right', 'secondary'),
  ];
  map.payments_all = [
    { label: 'Payments', value: UI.qty(sum.count || sum.payments), icon: 'bi-cash-coin' },
    money('total', 'Total', 'bi-cash-stack'),
  ];
  map.customer_summary = [
    { label: 'Patients', value: UI.qty(sum.parties || sum.customers), icon: 'bi-people' },
    money('sales', 'Sales', 'bi-cart', 'success'),
    money('balance', 'Balance', 'bi-wallet2', 'warning'),
  ];
  map.customer_balance = [
    { label: 'Patients', value: UI.qty(sum.parties || sum.customers), icon: 'bi-people' },
    money('total', 'Receivable', 'bi-wallet', 'warning'),
  ];
  map.supplier_summary = [
    { label: 'Suppliers', value: UI.qty(sum.parties || sum.suppliers), icon: 'bi-truck' },
    money('purchases', 'Purchases', 'bi-bag'),
    money('balance', 'Balance', 'bi-wallet2', 'danger'),
  ];
  map.supplier_balance = [
    { label: 'Suppliers', value: UI.qty(sum.parties || sum.suppliers), icon: 'bi-truck' },
    money('total', 'Payable', 'bi-wallet2', 'danger'),
  ];
  map.supplier_list = [{ label: 'Suppliers', value: UI.qty(sum.suppliers || sum.parties), icon: 'bi-truck' }];
  // Clinic & laboratory — one card per count, money only for money.
  map.clinic_visits = [
    { label: 'Visits', value: UI.qty(sum.visits), icon: 'bi-heart-pulse' },
    { label: 'Patients', value: UI.qty(sum.patients), icon: 'bi-people' },
    money('consultation_fees', 'Consultation fees', 'bi-cash-stack'),
  ];
  map.clinic_diagnoses = [
    { label: 'Diagnoses', value: UI.qty(sum.diagnoses), icon: 'bi-clipboard-pulse' },
    { label: 'Patients', value: UI.qty(sum.patients), icon: 'bi-people' },
  ];
  map.prescriptions = [
    { label: 'Prescriptions', value: UI.qty(sum.prescriptions), icon: 'bi-prescription2' },
    { label: 'Medicine lines', value: UI.qty(sum.line_count), icon: 'bi-list-check' },
    { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
    { label: 'Dispensed', value: UI.qty(sum.dispensed), icon: 'bi-check2-circle', tone: 'success' },
  ];
  map.lab_orders = [
    { label: 'Orders', value: UI.qty(sum.orders), icon: 'bi-clipboard2-pulse' },
    { label: 'Tests', value: UI.qty(sum.tests), icon: 'bi-thermometer' },
    { label: 'Completed', value: UI.qty(sum.completed), icon: 'bi-check2-circle', tone: 'success' },
    money('revenue', 'Billed', 'bi-cash-stack', 'success'),
  ];
  map.lab_results = [
    { label: 'Results', value: UI.qty(sum.results), icon: 'bi-clipboard2-check' },
    { label: 'Orders', value: UI.qty(sum.orders), icon: 'bi-clipboard2-pulse' },
    { label: 'Patients', value: UI.qty(sum.patients), icon: 'bi-people' },
  ];
  map.lab_pending = [
    { label: 'Pending tests', value: UI.qty(sum.pending), icon: 'bi-hourglass-split', tone: 'warning' },
    { label: 'Orders', value: UI.qty(sum.orders), icon: 'bi-clipboard2-pulse' },
    { label: 'Urgent', value: UI.qty(sum.urgent), icon: 'bi-flag', tone: 'danger' },
  ];
  map.lab_exceptions = [
    { label: 'Exceptions', value: UI.qty(sum.exceptions), icon: 'bi-exclamation-octagon', tone: 'danger' },
    { label: 'Orders', value: UI.qty(sum.orders), icon: 'bi-clipboard2-pulse' },
    { label: 'Patients', value: UI.qty(sum.patients), icon: 'bi-people' },
  ];
  map.lab_tat = [
    { label: 'Tests', value: UI.qty(sum.tests), icon: 'bi-thermometer' },
    { label: 'Completed', value: UI.qty(sum.completed), icon: 'bi-check2-circle', tone: 'success' },
    { label: 'Avg hours', value: sum.avg_hours == null ? '—' : Number(sum.avg_hours).toFixed(2) + ' h', icon: 'bi-stopwatch' },
  ];
  map.lab_revenue = [
    { label: 'Tests', value: UI.qty(sum.tests), icon: 'bi-thermometer' },
    { label: 'Completed', value: UI.qty(sum.completed), icon: 'bi-check2-circle', tone: 'success' },
    money('revenue', 'Revenue', 'bi-cash-stack', 'success'),
  ];
  map.lab_test_list = [
    { label: 'Tests', value: UI.qty(sum.tests), icon: 'bi-thermometer' },
    { label: 'Active', value: UI.qty(sum.active), icon: 'bi-check2-circle', tone: 'success' },
    money('avg_price', 'Average price', 'bi-cash-stack'),
  ];

  const cards = (map[type] || Object.keys(sum).filter((k) => typeof sum[k] === 'number' || (sum[k] && !Number.isNaN(Number(sum[k])))).map((k) => money(k, UI.humanize(k), 'bi-dot'))).filter(Boolean);
  if (cards.length) document.getElementById('repSummary').innerHTML = reportSummaryCards(cards);
}

function agingColumns() {
  const money = (k) => ({
    title: k[1],
    data: k[0],
    className: 'num',
    render: (v) => UI.moneyCell(v, k[0]),
  });
  return [
    { title: 'Name', data: 'party_name', render: (v) => UI.esc(v || '') },
    money(['current_amt', 'Current']),
    money(['d1_30', '1–30']),
    money(['d31_60', '31–60']),
    money(['d61_90', '61–90']),
    money(['d91_120', '91–120']),
    money(['d120_plus', '120+']),
    money(['total', 'Total']),
  ];
}

function paintAgingTable(selector, rows, title) {
  DT.client(selector, {
    data: rows || [],
    columns: agingColumns(),
    buttons: true,
    reportFooter: true,
    printTitle: title,
    order: [[7, 'desc']],
    pageLength: 25,
    empty: `<div class="dt-empty"><i class="bi bi-wallet2"></i><div class="fw-semibold">No outstanding balances</div><div>Open invoices in this period will appear here.</div></div>`,
  });
}

function paintDashboard(data, from, to) {
  const k = data.kpis || {};
  const card = (label, n, icon, opts = {}) => {
    let raw = Number(n) || 0;
    if (opts.abs) raw = Math.abs(raw);
    return {
    label,
      value: UI.money(raw),
    icon,
      tone: 'plain',
      raw,
    };
  };
  document.getElementById('repSummary').innerHTML = reportSummaryCards([
    card('Revenue', k.revenue, 'bi-graph-up'),
    card('COGS', k.cogs, 'bi-box-seam', { abs: true }),
    card('Expenses', k.expenses, 'bi-wallet2', { abs: true }),
    card('Gross Profit', k.gross_profit, 'bi-graph-up-arrow'),
    card('Net Profit', k.net_profit, 'bi-trophy'),
    card('Receivable', k.receivable, 'bi-wallet'),
    card('Payable', k.payable, 'bi-receipt'),
    card('Cash', k.cash, 'bi-cash-stack'),
    card('Bank', k.bank, 'bi-bank'),
    card('Inventory', k.inventory, 'bi-box-seam'),
  ]);
  document.getElementById('repBody').innerHTML = `
    <div class="report-flow-note mb-3">
      <div class="fw-semibold mb-1"><i class="bi bi-arrow-left-right me-1"></i>Where money comes from &amp; goes</div>
      <div class="small text-muted"><strong>COGS</strong> = cost of goods sold from sales (not expense vouchers). <strong>Expenses</strong> = operating expenses only. Summary cards show plain amounts; detail tables may use +/- styling. Figures from posted journals (${UI.esc(from)} to ${UI.esc(to)}). Aging uses open invoices. Voided documents are excluded.</div>
      <div class="d-flex flex-wrap gap-2 mt-2 no-print">
        <a class="btn btn-sm btn-outline-success" href="#/reports/finance/cash_flow?from=${from}&to=${to}">Cash flow</a>
        <a class="btn btn-sm btn-outline-primary" href="#/reports/cash/money_activity?from=${from}&to=${to}">Money activity</a>
        <a class="btn btn-sm btn-outline-primary" href="#/reports/cash/money_transfers?from=${from}&to=${to}">Account transfers</a>
        <a class="btn btn-sm btn-outline-warning" href="#/reports/tax/tax_summary?from=${from}&to=${to}">Tax summary</a>
      </div>
    </div>
    <div class="table-shell mb-3">
      <div class="fw-semibold px-3 pt-3">Receivable aging</div>
      <table id="repAgingAr" class="table table-hover align-middle w-100"></table>
    </div>
    <div class="table-shell mb-3">
      <div class="fw-semibold px-3 pt-3">Payable aging</div>
      <table id="repAgingAp" class="table table-hover align-middle w-100"></table>
    </div>
    <div class="d-flex flex-wrap gap-2 mt-3 no-print">
      <a class="btn btn-sm btn-outline-primary" href="#/reports/finance/pnl?from=${from}&to=${to}">Profit & Loss</a>
      <a class="btn btn-sm btn-outline-primary" href="#/reports/finance/balance_sheet?as_of=${to}">Balance sheet</a>
      <a class="btn btn-sm btn-outline-primary" href="#/reports/finance/cash_flow?from=${from}&to=${to}">Cash flow</a>
      <a class="btn btn-sm btn-outline-primary" href="#/reports/sales/sales?from=${from}&to=${to}">Sales reports</a>
      <a class="btn btn-sm btn-outline-primary" href="#/reports/audit/audit_trail?from=${from}&to=${to}">Activity log</a>
    </div>`;
  paintAgingTable('#repAgingAr', data.aging_ar, 'Receivable aging');
  paintAgingTable('#repAgingAp', data.aging_ap, 'Payable aging');
}

const DAILY_MONEY_COLS = /^(amount|paid|balance|total|unit_cost|credit|due|sales_ex_vat|tax_vat|collected|total_invoice)$/;
const DAILY_QTY_COLS = /^(qty_in|qty_out|invoices|payments|qty)$/;
const DAILY_HIDDEN_COLS = new Set(['doc_id', 'party_id', 'party_type', 'product_id', 'entity_id', 'entity_type', 'activity_date', 'customer']);

const DAILY_COL_LABELS = {
  sales_ex_vat: 'Sales (excl. tax)',
  tax_vat: 'Tax (VAT)',
  collected: 'Collected',
  total_invoice: 'Total (invoice)',
  credit: 'On account',
  due: 'Due',
};

const DAILY_SALES_COL_ORDER = [
  'doc_no', 'doc_date', 'party', 'status', 'sales_ex_vat', 'tax_vat', 'collected', 'total_invoice', 'balance', 'credit',
];

function dailyOrderedHead(secKey, head) {
  const visible = head.filter((h) => !DAILY_HIDDEN_COLS.has(h));
  if (secKey !== 'sales') return visible;
  const order = DAILY_SALES_COL_ORDER;
  const sorted = order.filter((h) => visible.includes(h));
  visible.forEach((h) => {
    if (!sorted.includes(h)) sorted.push(h);
  });
  return sorted;
}

const DAILY_SECTION_DOC = {
  sales: { api: (id) => '/sales/invoices/' + id, hash: (id) => '#/sales/invoices/' + id, entity: 'sales_invoice' },
  sales_returns: { api: (id) => '/sales/returns/' + id, hash: (id) => '#/sales/returns/' + id, entity: 'sales_return' },
  purchases: { api: (id) => '/purchases/invoices/' + id, hash: (id) => '#/purchases/invoices/' + id, entity: 'purchase_invoice' },
  purchase_returns: { api: (id) => '/purchases/returns/' + id, hash: (id) => '#/purchases/returns/' + id, entity: 'purchase_return' },
  po_approved: { api: (id) => '/purchases/orders/' + id, hash: (id) => '#/purchases/orders/' + id, entity: 'purchase_order' },
  grn: { api: (id) => '/purchases/receipts/' + id, hash: (id) => '#/purchases/receipts/' + id, entity: 'purchase_receipt' },
  customer_payments: { api: (id) => '/accounting/payments/' + id, hash: () => '#/accounting/payments', entity: 'payment' },
  supplier_payments: { api: (id) => '/accounting/payments/' + id, hash: () => '#/accounting/payments', entity: 'payment' },
  expenses: { api: (id) => '/accounting/expenses/' + id, hash: () => '#/accounting/expenses', entity: 'expense' },
};

function dailyDocHref(secKey, row) {
  const id = row?.doc_id ?? row?.id;
  if (!id) return '';
  if (secKey === 'activity' && row.entity_type && row.entity_id) {
    const href = UI.entityHref(row.entity_type, row.entity_id);
    if (href) return href;
    if (row.entity_type === 'goods_receipt') return '#/purchases/receipts/' + row.entity_id;
    if (row.entity_type === 'sales_invoice') return '#/sales/invoices/' + row.entity_id;
    if (row.entity_type === 'purchase_invoice') return '#/purchases/invoices/' + row.entity_id;
    return '';
  }
  const meta = DAILY_SECTION_DOC[secKey];
  if (meta?.hash) {
    const h = meta.hash(id);
    return h || '';
  }
  return '';
}

function dailyPartyCell(row) {
  const name = row?.party ?? '';
  if (row?.party_id && row.party_type === 'customer') {
    return UI.nameLink('#/customers/' + row.party_id, name || '—', 'bi-person');
  }
  if (row?.party_id && row.party_type === 'supplier') {
    return UI.nameLink('#/suppliers/' + row.party_id, name || '—', 'bi-truck');
  }
  return UI.esc(name == null ? '' : String(name));
}

function dailyFormatCell(h, v, row) {
  if (h === 'status') {
    return DT.moneyStatus(v, {
      status: v,
      paid_amount: row?.collected ?? row?.paid ?? row?.paid_amount,
      total_amount: row?.total_invoice ?? row?.amount ?? row?.total_amount,
    });
  }
  if (h === 'tax_vat' && v !== null && v !== '' && Number(v) === 0) {
    return '<span class="text-muted">—</span>';
  }
  if (/date|doc_date|posted_at|created_at|invoice_date|payment_date|po_date|grn_date/i.test(h) && v) {
    const raw = String(v).trim();
    const slash = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
      ? `${raw.slice(8, 10)}/${raw.slice(5, 7)}/${raw.slice(0, 4)}`
      : UI.date(raw).replace(/-/g, '/');
    return UI.esc(slash);
  }
  if (DAILY_MONEY_COLS.test(h) && v !== null && v !== '' && !Number.isNaN(Number(v))) {
    return UI.moneyCell(v);
  }
  if (DAILY_QTY_COLS.test(h) && v !== null && v !== '') {
    return UI.esc(String(Number(v)));
  }
  return UI.esc(v == null ? '' : String(v));
}

function dailySectionColumns(secKey, head) {
  const cols = dailyOrderedHead(secKey, head).map((h) => ({
    title: DAILY_COL_LABELS[h] || (UI.humanize ? UI.humanize(h) : h.replace(/_/g, ' ')),
    data: h,
    defaultContent: '',
    className: (DAILY_MONEY_COLS.test(h) || DAILY_QTY_COLS.test(h)) ? 'num' : '',
    render: (v, type, row) => {
      if (type !== 'display') return v;
      if (h === 'doc_no' && v) {
        const href = dailyDocHref(secKey, row);
        return href ? UI.idLink(v, { href }) : UI.esc(String(v));
      }
      if (h === 'party') return dailyPartyCell(row);
      if (h === 'product' && row?.product_id) {
        return UI.nameLink('#/medicines/' + row.product_id, v || row.product || '—', 'bi-capsule');
      }
      return dailyFormatCell(h, v, row);
    },
  }));
  cols.push(DT.actionCol((row) => DT.rowActions(
    { ...row, id: row.doc_id ?? row.id },
    [
      { act: 'view', title: 'View details' },
      { act: 'print', title: 'Print row' },
    ],
  )));
  return cols;
}

function dailyRowPrintFields(row, secKey) {
  const skip = DAILY_HIDDEN_COLS;
  return Object.keys(row || {})
    .filter((k) => !skip.has(k))
    .map((k) => {
      const label = UI.humanize ? UI.humanize(k) : k.replace(/_/g, ' ');
      if (k === 'party') return [label, row.party ?? '—'];
      if (DAILY_MONEY_COLS.test(k)) return [label, UI.money(row[k])];
      return [label, String(row[k] ?? '—')];
    });
}

function dailyDocLinesHtml(items) {
  const lines = items || [];
  if (!lines.length) {
    return '<p class="text-muted small mb-0">No line items on this document.</p>';
  }
  const isPurchase = lines.some((i) => i.unit_cost != null && i.unit_price == null);
  return `<div class="table-responsive">
    <table class="table table-sm table-bordered align-middle mb-0">
      <thead class="table-light">
        <tr>
          <th>#</th><th>Product</th><th class="text-end">Qty</th>
          <th class="text-end">${isPurchase ? 'Unit cost' : 'Unit price'}</th>
          <th class="text-end">Line total</th>
        </tr>
      </thead>
      <tbody>${lines.map((i, n) => `<tr>
        <td>${n + 1}</td>
        <td>${i.product_id ? UI.nameLink('#/medicines/' + i.product_id, i.product_name || i.name || '—', 'bi-capsule') : UI.esc(i.product_name || i.name || '—')}</td>
        <td class="text-end">${UI.qty(i.quantity ?? i.qty ?? 0)}</td>
        <td class="text-end">${UI.money(isPurchase ? (i.unit_cost ?? 0) : (i.unit_price ?? i.unit_cost ?? 0))}</td>
        <td class="text-end fw-semibold">${UI.money(i.line_total ?? i.total ?? 0)}</td>
      </tr>`).join('')}</tbody>
    </table>
  </div>`;
}

async function openDailyRowView(secKey, row, sectionTitle) {
  const docId = row?.doc_id ?? row?.id;
  const meta = DAILY_SECTION_DOC[secKey];
  const docNo = row?.doc_no || row?.payment_no || row?.expense_no || 'Details';
  const openHref = dailyDocHref(secKey, row);
  const footerBits = [
    '<button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>',
  ];
  if (openHref) {
    footerBits.unshift(`<a class="btn btn-primary" href="${UI.esc(openHref)}"><i class="bi bi-box-arrow-up-right me-1"></i>Open document</a>`);
  }

  if (meta?.api && docId) {
    try {
      const d = (await AppAPI.get(meta.api(docId))).data || {};
      const title = d.invoice_no || d.return_no || d.po_no || d.grn_no || d.payment_no || d.expense_no || docNo;
      const subtitle = sectionTitle + (row.doc_date ? ' · ' + reportDateSlash(row.doc_date) : '');
      const summary = [
        ['Document', UI.esc(title)],
        ['Date', UI.esc(reportDateSlash(row.doc_date || d.invoice_date || d.return_date || d.po_date || d.grn_date || d.payment_date || d.expense_date || ''))],
        ['Party', dailyPartyCell({ party: d.customer_name || d.supplier_name || row.party, party_id: row.party_id || d.customer_id || d.supplier_id, party_type: row.party_type || (d.customer_id ? 'customer' : (d.supplier_id ? 'supplier' : '')) })],
        ['Status', d.status ? DT.statusBadge(d.status) : (row.status ? DT.statusBadge(row.status) : '—')],
        ['Total', UI.moneyCell(d.total_amount ?? row.amount ?? 0)],
      ];
      if (d.paid_amount != null || row.paid != null) {
        summary.push(['Paid', UI.moneyCell(d.paid_amount ?? row.paid ?? 0)]);
      }
      if (d.reference || d.notes || row.note) {
        summary.push(['Note', UI.esc(d.reference || d.notes || row.note || '')]);
      }
      const body = `<dl class="view-kv mb-3">${summary.map((f) => `<dt>${f[0]}</dt><dd>${f[1]}</dd>`).join('')}</dl>
        <h6 class="fw-semibold mb-2">Line items</h6>${dailyDocLinesHtml(d.items)}`;
      await UI.viewModal(title, body, { size: 'modal-xl', footer: footerBits.join(''), htmlTitle: false });
      return;
    } catch (e) {
      UI.toast?.(e?.message || 'Could not load document details', 'danger');
    }
  }

  const fields = dailyRowPrintFields(row, secKey).map(([k, v]) => [k, UI.esc(String(v))]);
  if (secKey === 'activity' && row.entity_type) {
    fields.unshift(['Entity', UI.entityLink(row.entity_type, row.entity_id, row.entity_type + ' #' + row.entity_id)]);
  }
  await DT.viewPanel({
    title: docNo,
    subtitle: sectionTitle,
    icon: 'bi-eye',
    fields,
    footer: openHref ? `<a class="btn btn-sm btn-primary" href="${UI.esc(openHref)}">Open</a>` : '',
  });
}

function paintDailyReport(data, from, to, period, type) {
  const k = data.kpis || {};
  const cash = data.cash || {};
  const closing = !!(data.closing || data.staff_simple || type === 'daily_closing');
  const card = (label, n, icon, opts = {}) => {
    const qty = !!opts.qty;
    let raw = Number(n) || 0;
    if (opts.abs) raw = Math.abs(raw);
    return {
    label,
      value: qty ? UI.qty(raw) : UI.money(raw),
    icon,
      tone: 'plain',
      raw,
    };
  };
  const cards = closing
    ? [
      card('Collected (cash in)', k.sales_collected ?? k.sales_paid, 'bi-cash-coin'),
      card('Tax (VAT)', k.sales_tax ?? 0, 'bi-percent'),
      card('Invoice total', k.sales, 'bi-cart-check'),
      card('Sales paid', k.sales_paid, 'bi-check-circle'),
      card('Sales credit', k.sales_credit, 'bi-hourglass'),
      card('Patient collections', k.customer_collections, 'bi-box-arrow-in-down'),
      card('Revenue (GL)', k.revenue_gl, 'bi-journal-text'),
      card('Net profit (GL)', k.net_profit_gl, 'bi-trophy'),
      card('Sales bills', k.sales_count, 'bi-receipt', { qty: true }),
      card('Purchases', k.purchases, 'bi-bag', { abs: true }),
      card('Purchases paid', k.purchases_paid, 'bi-check2-circle'),
      card('Purchases due', k.purchases_due, 'bi-exclamation-circle'),
      card('Purchase bills', k.purchases_count, 'bi-file-earmark', { qty: true }),
    ]
    : [
      card('Collected (cash in)', k.sales_collected ?? k.sales_paid ?? k.sales, 'bi-cash-coin'),
      card('Tax (VAT)', k.sales_tax ?? 0, 'bi-percent'),
      card('Invoice total', k.sales, 'bi-cart-check'),
      card('Net sales (excl. tax)', k.net_sales, 'bi-graph-up'),
      card('Gross profit (invoices)', k.gross_profit_invoice, 'bi-graph-up-arrow'),
      card('Net profit (GL)', k.net_profit_gl, 'bi-trophy'),
      card('Purchases', k.purchases, 'bi-bag', { abs: true }),
      card('Patient receipts', k.customer_receipts, 'bi-box-arrow-in-down'),
      card('Supplier payments', k.supplier_payments, 'bi-box-arrow-up', { abs: true }),
      card('Expenses', k.expenses, 'bi-wallet2', { abs: true }),
      card('Cash / bank in', k.cash_in, 'bi-cash-stack'),
      card('Cash / bank out', k.cash_out, 'bi-cash', { abs: true }),
      card('Stock in (qty)', k.stock_in, 'bi-box-arrow-in-down', { qty: true }),
      card('Stock out (qty)', k.stock_out, 'bi-box-arrow-up', { qty: true }),
    ];
  document.getElementById('repSummary').innerHTML = reportSummaryCards(cards);

  const sections = data.sections || [];
  const sectionHtml = sections.map((sec, idx) => {
    const rows = sec.rows || [];
    const secKey = sec.key || ('sec' + idx);
    const tableId = 'dailySec_' + secKey;
    const totalLbl = sec.total_label ? UI.esc(sec.total_label) + ' ' : '';
    const totalBit = sec.total != null
      ? `<span class="text-muted small fw-normal ms-2">${sec.count || 0} · ${totalLbl}${UI.moneyCell(sec.total)}</span>`
      : `<span class="text-muted small fw-normal ms-2">${sec.count || 0}</span>`;
    if (!rows.length) {
      return `<div class="card-soft daily-sec mb-3">
        <div class="daily-sec-head px-3 py-2 border-bottom">
          <span class="fw-semibold">${UI.esc(sec.title)}${totalBit}</span>
        </div>
        <div class="px-3 py-3 text-muted small">No activity in this period.</div>
      </div>`;
    }
    return `<div class="card-soft daily-sec mb-3 p-0 overflow-hidden">
      <div class="daily-sec-head px-3 py-2 border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
        <span class="fw-semibold">${UI.esc(sec.title)}${totalBit}</span>
        <button type="button" class="btn btn-sm btn-outline-secondary daily-sec-print no-print"
          data-daily-print="${UI.esc(secKey)}" title="Print this section only">
          <i class="bi bi-printer me-1"></i>Print
        </button>
      </div>
      <table id="${tableId}" class="table table-hover align-middle w-100 mb-0"></table>
    </div>`;
  }).join('');

  const note = closing
    ? `<div class="report-flow-note mb-3">
        <div class="fw-semibold mb-1"><i class="bi bi-calendar-check me-1"></i>Daily report — sales &amp; purchases</div>
        <div class="small text-muted">Day sheet: <strong>${UI.esc(period)}</strong> — sales/purchases <em>posted</em> in this range (includes back-dated bills). Use <strong>Today</strong>, then Print.</div>
        <div class="small text-muted mt-1">${UI.esc(data.note || 'Collected = cash received; Tax (VAT) is part of the invoice total.')}</div>
        <div class="d-flex flex-wrap gap-2 mt-2 no-print">
          <a class="btn btn-sm btn-outline-secondary" href="#/pos">Back to POS</a>
        </div>
      </div>`
    : `<div class="report-flow-note mb-3">
        <div class="fw-semibold mb-1"><i class="bi bi-calendar-day me-1"></i>Daily operations (admin)</div>
        <div class="small text-muted">Full day: sales, purchases, stock, cash, payments, activity — <strong>${UI.esc(period)}</strong>.</div>
        <div class="small text-muted mt-1">${UI.esc(data.note || 'Sales table: Collected = money received at counter. Tax (VAT) is shown separately; Total (invoice) = sales excl. tax + tax (not tax on top again).')}</div>
        <div class="d-flex flex-wrap gap-3 mt-2 small">
          <span>Cash in ${UI.moneyCell(cash.cash_in)} / out ${UI.moneyCell(cash.cash_out)}</span>
          <span>Bank in ${UI.moneyCell(cash.bank_in)} / out ${UI.moneyCell(cash.bank_out)}</span>
          <span>Mobile in ${UI.moneyCell(cash.mobile_in)} / out ${UI.moneyCell(cash.mobile_out)}</span>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-2 no-print">
          <a class="btn btn-sm btn-outline-primary" href="#/reports/sales/sales?from=${from}&to=${to}">Sales detail</a>
          <a class="btn btn-sm btn-outline-primary" href="#/reports/inventory/stock_movement?from=${from}&to=${to}">Stock movement</a>
        </div>
      </div>`;

  document.getElementById('repBody').innerHTML = `${note}${sectionHtml}`;

  const dailyPrintTables = {};
  const dailyReportTitle = closing ? 'Daily report — sales & purchases' : 'Daily operations';
  sections.forEach((sec, idx) => {
    const rows = (sec.rows || []).map((r) => ({ ...r, id: r.doc_id ?? r.id }));
    if (!rows.length) return;
    const secKey = sec.key || ('sec' + idx);
    const head = Object.keys(rows[0]);
    const visibleHead = dailyOrderedHead(secKey, head);
    const dateCol = visibleHead.indexOf('doc_date') >= 0 ? visibleHead.indexOf('doc_date') : 0;
    const sectionTitle = sec.title + ' — ' + period;
    const tableSel = '#dailySec_' + secKey;
    const dt = DT.client(tableSel, {
      data: rows,
      columns: dailySectionColumns(secKey, head),
      buttons: true,
      reportFooter: true,
      printTitle: sec.title,
      order: [[dateCol, 'desc']],
      pageLength: 10,
      lengthMenu: [10, 25, 50, 100],
      empty: `<div class="dt-empty"><i class="bi bi-inbox"></i><div class="fw-semibold">No rows</div></div>`,
      on: {
        view: (row) => openDailyRowView(secKey, row, sec.title),
        print: (row) => DT.printRecord(row.doc_no || sec.title, dailyRowPrintFields(row, secKey)),
      },
    });
    if (dt) dailyPrintTables[secKey] = { dt, title: sectionTitle, reportTitle: dailyReportTitle };
  });

  document.querySelectorAll('.daily-sec-print[data-daily-print]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.dailyPrint;
      const pack = dailyPrintTables[key];
      if (!pack?.dt) return;
      DT.printView(pack.dt, pack.title, pack.reportTitle + ' · ' + period);
    });
  });
}

function stmtSectionHead(row) {
  const line = String(row.line || '');
  if (row.bold && /^(ASSETS|LIABILITIES|EQUITY|REVENUE|EXPENSES)$/i.test(line)) {
    const d = Number(row.debit ?? row.amount ?? 0);
    const c = Number(row.credit ?? 0);
    if (Math.abs(d) < 0.0001 && Math.abs(c) < 0.0001 && Math.abs(Number(row.amount)) < 0.0001) {
      return true;
    }
  }
  return !!(row.bold && Number(row.amount) === 0 && /^(ASSETS|LIABILITIES|EQUITY)$/i.test(line));
}
function stmtPlainMoney(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) < 0.0001) return '';
  return UI.money(n);
}
function stmtDetailAmount(row) {
  if (stmtSectionHead(row)) return '';
  if (row.bold) return '';
  return stmtPlainMoney(row.amount);
}
function stmtTotalAmount(row) {
  if (stmtSectionHead(row)) return '';
  if (row.bold && Number(row.amount) !== 0) return stmtPlainMoney(row.amount);
  return '';
}
function stmtTBDebit(row) {
  if (stmtSectionHead(row)) return '';
  const d = Number(row.debit ?? 0);
  if (row.bold || row.indent) return stmtPlainMoney(d);
  return stmtPlainMoney(d);
}
function stmtTBCredit(row) {
  if (stmtSectionHead(row)) return '';
  const c = Number(row.credit ?? 0);
  if (row.bold || row.indent) return stmtPlainMoney(c);
  return stmtPlainMoney(c);
}

function paintStatement(title, period, data, _extra, type) {
  const rows = data.rows || [];
  const finSheet = type === 'balance_sheet';
  const finTB = type === 'trial_balance';
  const finSheetLayout = finSheet || finTB;
  const finStyle = finSheetLayout || ['pnl', 'gross_profit', 'cash_flow'].includes(type);
  const taxHint = type === 'tax_summary'
    ? ' · Output tax = from sales. Input tax = from purchases. Net payable = output − input.'
    : '';
  const cashHint = type === 'cash_flow' && !finStyle
    ? ' · Green lines increase cash. Red lines decrease cash.'
    : '';
  const note = finTB
    ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Trial balance</strong> — closing balances as of period end (<strong>${UI.esc(period)}</strong>). Posted journals only; reversals excluded. <strong>Debit</strong> and <strong>Credit</strong> columns must tie on the TOTAL row.</div></div>`
    : (finStyle
      ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted">Accounting layout — amounts in company currency. Section totals appear in the <strong>Total</strong> column.</div></div>`
      : `<div class="report-flow-note mb-3 no-print">
      <div class="fw-semibold mb-1"><i class="bi bi-arrow-left-right me-1"></i>Money in / out</div>
      <div class="small text-muted"><span class="amt-pill amt-pos me-1">+</span> in / positive · <span class="amt-pill amt-neg me-1">−</span> out / negative${taxHint}${cashHint}</div>
    </div>`);
  document.getElementById('repBody').innerHTML = `
    ${note}
    <div class="report-statement-shell table-shell">
      <table id="repTable" class="table report-fin-table align-middle w-100 mb-0"></table>
    </div>`;
  const printTitle = finSheet ? 'Balance Sheet' : (finTB ? 'Trial Balance' : title);
  const columns = finSheetLayout
    ? [
      { title: finTB ? 'Account' : 'Line', data: 'line', render: (v) => UI.esc(v || '') },
      {
        title: finTB ? 'Debit' : 'Detail',
        data: null,
        className: 'num',
        defaultContent: '',
        render: (_, __, r) => (finTB ? stmtTBDebit(r) : stmtDetailAmount(r)) || '',
      },
      {
        title: finTB ? 'Credit' : 'Total',
        data: null,
        className: 'num',
        defaultContent: '',
        render: (_, __, r) => (finTB ? stmtTBCredit(r) : stmtTotalAmount(r)) || '',
      },
    ]
    : [
      { title: 'Line', data: 'line', render: (v) => UI.esc(v || '') },
      {
        title: 'Amount',
        data: 'amount',
        className: 'num',
        render: (v, _, r) => {
          if (Number(v) === 0 && stmtSectionHead(r)) return '';
          return finStyle ? stmtPlainMoney(v) : UI.moneyCell(v, 'amount');
        },
      },
    ];
  DT.client('#repTable', {
    data: rows,
    buttons: true,
    printTitle,
    ordering: false,
    paging: false,
    searching: false,
    info: false,
    pageLength: 500,
    empty: `<div class="dt-empty"><i class="bi bi-bar-chart"></i><div class="fw-semibold">No rows for this report</div><div>Try another date range.</div></div>`,
    columns,
    createdRow: (tr, row) => {
      if (stmtSectionHead(row)) tr.classList.add('report-fin-section');
      else if (row.bold) tr.classList.add('report-fin-total');
      if (row.indent) tr.classList.add('report-indent');
      const label = String(row.line || '');
      if (/^(Liabilities \+ Equity|Total Assets|Total Liabilities|Total Equity|TOTAL)$/i.test(label)) {
        tr.classList.add('report-fin-grand');
      }
    },
  });
  document.getElementById('repPrintAll')?.addEventListener('click', () => {
    const printCols = finSheetLayout ? ['line', 'detail', 'total'] : ['line', 'amount'];
    const printRows = rows.map((r) => (finSheetLayout
      ? {
        line: r.line,
        detail: (finTB ? stmtTBDebit(r) : stmtDetailAmount(r)).replace(/,/g, ''),
        total: (finTB ? stmtTBCredit(r) : stmtTotalAmount(r)).replace(/,/g, ''),
        amount: r.amount,
      }
      : r));
    UI.printDoc({
      title: printTitle,
      subtitle: period,
      columns: printCols,
      rows: printRows,
      blankEmpty: finSheetLayout,
      financial: finSheetLayout,
      minimalFooter: finSheetLayout,
      columnLabels: finTB
        ? { line: 'Account', detail: 'Debit', total: 'Credit' }
        : (finSheet ? { line: 'Line', detail: 'Detail', total: 'Total' } : {}),
    });
  });
}

function reportColTitle(type, k) {
  if (type === 'sales_detail') {
    if (k === 'unit_price') return 'Sales price';
    if (k === 'unit_cost') return 'COGS (at sale)';
    if (k === 'line_total') return 'Line sales';
    if (k === 'product_name') return 'Product';
  }
  if (k === 'report_date') return 'Date';
  // Clinic & laboratory column labels
  if (k === 'patient_name') return 'Patient';
  if (k === 'patient_phone') return 'Phone';
  if (k === 'mrn') return 'MRN';
  if (k === 'doctor_name') return 'Doctor';
  if (k === 'visit_no') return 'Visit';
  if (k === 'visit_date') return 'Visit date';
  if (k === 'visit_type') return 'Visit type';
  if (k === 'consultation_fees' || k === 'consultation_fee') return 'Consultation fee';
  if (k === 'diagnosis_date') return 'Date';
  if (k === 'diagnosis_type') return 'Type';
  if (k === 'prescription_no') return 'Prescription';
  if (k === 'prescription_date') return 'Date';
  if (k === 'line_count') return 'Medicine lines';
  if (k === 'order_no') return 'Lab order';
  if (k === 'order_date') return 'Order date';
  if (k === 'test_code') return 'Code';
  if (k === 'test_name') return 'Test';
  if (k === 'result_date') return 'Result date';
  if (k === 'result_value') return 'Result';
  if (k === 'result_unit') return 'Unit';
  if (k === 'reference_range') return 'Reference';
  if (k === 'result_notes') return 'Remarks';
  if (k === 'released_by') return 'Released by';
  if (k === 'recorded_by') return 'Recorded by';
  if (k === 'recorded_at') return 'Recorded at';
  if (k === 'status_reason') return 'Reason';
  if (k === 'waiting_hours') return 'Waiting (hours)';
  if (k === 'avg_hours') return 'Average (hours)';
  if (k === 'max_hours') return 'Slowest (hours)';
  if (k === 'avg_price') return 'Average price';
  if (k === 'times_ordered') return 'Times ordered';
  if (k === 'recollections') return 'Recollections';
  if (k === 'specialization') return 'Specialisation';
  if (k === 'category_name') return 'Category';
  if (k === 'ordered_on') return 'Ordered on';
  if (k === 'invoice_no') return 'Invoice';
  if (k === 'customer_name') return 'Customer';
  if (k === 'group_name') {
    if (type === 'sales_by_branch') return 'Branch';
    if (type === 'sales_by_store') return 'Store';
  }
  if (k === 'employee_name') return 'User';
  if (k === 'catalog_cost') return 'Catalog Cost';
  if (k === 'current_wac') return 'Current WAC';
  if (k === 'stock_value_at_cost') return 'Stock Value at cost';
  if (k === 'historical_cogs') return 'Historical COGS';
  if (k === 'historical_gross_profit') return 'Historical Gross Profit';
  if (k === 'current_hypothetical_margin') return 'Current Hypothetical Margin';
  if (k === 'purchase_price' || k === 'purchase_cost') return 'Catalog Cost';
  if (k === 'avg_cost') return 'Current WAC';
  if (k === 'gross_profit' || k === 'profit') return 'Historical Gross Profit';
  if (k === 'item_sales') return 'Sales (invoice)';
  if (k === 'item_cost') return 'Cost (items)';
  return UI.humanize(k);
}

function reportSummaryFooterTotals(type, summary, extra = {}) {
  const sum = summary || {};
  if (type === 'sales_vs_cost') {
    return {
      item_sales: Number(sum.item_sales ?? 0),
      item_cost: Number(sum.item_cost ?? 0),
      profit: Number(sum.profit ?? 0),
    };
  }
  if (type === 'sales_by_employee' && sum.invoices != null && extraHasUser(extra)) {
    return {
      sales: Number(sum.total ?? 0),
      cogs: Number(sum.cogs ?? 0),
      gross_profit: Number(sum.gross_profit ?? 0),
      paid: Number(sum.paid ?? 0),
    };
  }
  if (type === 'sales_daily') {
    return {
      sales: Number(sum.sales ?? 0),
      cogs: Number(sum.cogs ?? 0),
      gross_profit: Number(sum.gross_profit ?? 0),
    };
  }
  return null;
}

function extraHasUser(extra) {
  return extra && Number(extra.user_id || 0) > 0;
}

function syncReportTableFooter(payload, type, extra) {
  const table = document.getElementById('repTable');
  if (!table || !window.jQuery || !$.fn.DataTable.isDataTable(table)) return;
  const totals = reportSummaryFooterTotals(type, payload?.summary, extra);
  if (!totals) return;
  const dt = $(table).DataTable();
  const settings = dt.settings()[0];
  settings._reportGrandTotals = totals;
  if (window.DT?.updateReportFooter) DT.updateReportFooter(dt);
}

function paintTable(type, title, period, extra, first) {
  const sample = (first.rows || [])[0] || {};
  let keys = Object.keys(sample).filter((k) => !['id', 'invoice_id', 'bold', 'indent'].includes(k));
  if (type === 'sales' || type === 'sales_analysis') {
    keys = keys.filter((k) => k !== 'branch_name');
  }
  if (type === 'sales_detail') {
    keys = keys.filter((k) => !['sku', 'discount_amount', 'tax_rate'].includes(k));
  }
  if (type === 'sales_vs_cost' && !keys.length) {
    keys = ['invoice_no', 'invoice_date', 'customer_name', 'status', 'item_sales', 'item_cost', 'profit'];
  }
  if (type === 'sales_by_employee' && !keys.length) {
    keys = extra.user_id
      ? ['invoice_no', 'invoice_date', 'customer_name', 'status', 'sales', 'cogs', 'gross_profit', 'paid']
      : ['employee_name', 'invoices', 'sales', 'cogs', 'gross_profit', 'paid'];
  }
  if (type === 'sales_by_employee' && keys.includes('user_id')) {
    keys = keys.filter((k) => k !== 'user_id');
  }
  if (type === 'sales_daily' && !keys.length) {
    keys = ['report_date', 'invoices', 'sales', 'cogs', 'gross_profit'];
  }
  // Clearer money path: From → To as one column for transfers
  if (type === 'money_transfers' && keys.includes('from_account') && keys.includes('to_account')) {
    keys = keys.filter((k) => k !== 'from_account' && k !== 'to_account');
    const amtIdx = keys.indexOf('amount');
    keys.splice(amtIdx >= 0 ? amtIdx : keys.length, 0, 'flow');
  }
  if (type === 'daily_cash') {
    const prefer = ['entry_date', 'session_no', 'cashier', 'branch_name', 'opening_amount', 'cash_in_total', 'cash_out_total', 'expected_amount', 'actual_amount', 'variance_amount', 'status', 'variance_reason'];
    keys = prefer.filter((k) => keys.includes(k)).concat(keys.filter((k) => !prefer.includes(k)));
  }
  const flowNote = ['money_transfers', 'money_activity', 'cash_in_out', 'cash_flow', 'tax_summary', 'expenses'].includes(type)
    ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted">
        <span class="amt-pill amt-pos me-1">In / +</span>
        <span class="amt-pill amt-neg me-1">Out / −</span>
        ${type === 'money_transfers' ? ' · Each row shows <strong>From → To</strong> where cash moved.' : ''}
        ${type === 'tax_summary' ? ' · Output tax from sales, input tax from purchases, net = payable.' : ''}
      </div></div>`
    : '';
  const dailyCashNote = type === 'daily_cash'
    ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted">Cash closing sessions for the selected dates. Open sessions show live expected cash; closed rows use counted actual and variance.</div></div>`
    : '';
  let personalSalesNote = '';
  if (type === 'sales_vs_cost') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Sales vs cost</strong> — invoice kasta: wadarta iibka − qiimaha alaabta (unit conversion). Khidmada hoose waa <strong>negative</strong> haddii cost &gt; sales.</div></div>`;
  } else if (type === 'sales_detail') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>COGS (at sale)</strong> = weighted stock cost markii invoice-ka la post-gareeyay (ma aha catalog cost ee Medicines). <strong>Sales price</strong> = qiimaha taariikhda ee line-ka. Hore loo postay ma beddelaan ilaa correction accounting.</div></div>`;
  } else if (type === 'sales_by_employee') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Sales by user</strong> — choose <strong>All users</strong> for totals per person, or pick one user to see their invoices. Posted · paid · partial only.</div></div>`;
  } else if (type === 'sales_daily') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Daily report</strong> — your sales minus cost (COGS) per day: <strong>Sales − cost = gross profit</strong>.</div></div>`;
  } else if (type === 'lab_pending') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Pending lab work</strong> — every test that is not completed or cancelled, urgent first. <strong>Waiting (hours)</strong> runs from the order line to now, so the oldest sample is on top.</div></div>`;
  } else if (type === 'lab_exceptions') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Sample exceptions</strong> — lost, rejected or uncollected samples and patients who left, refused or never returned. The test row keeps its reason, its notes and its recollection count.</div></div>`;
  } else if (type === 'lab_tat') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Turnaround</strong> — from sample collection to result release, per test. A test still on the bench has no release time yet, so it is not averaged.</div></div>`;
  } else if (type === 'lab_revenue') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Lab revenue</strong> — the billed price of every ordered test. Cancelled orders are excluded; <strong>Completed</strong> is the number of released results.</div></div>`;
  } else if (type === 'lab_results') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Laboratory results</strong> — released results only, one row per test, with its unit, reference range, remarks and who released it.</div></div>`;
  } else if (type === 'lab_orders') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Laboratory orders</strong> — requests for the selected dates, with their priority, derived status and how many of their tests already have a released result.</div></div>`;
  } else if (type === 'clinic_visits' || type === 'clinic_diagnoses' || type === 'prescriptions' || type === 'doctor_workload') {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Clinic</strong> — visits, diagnoses and prescriptions of the selected dates. Doctor workload counts each doctor's visits, patients and laboratory requests.</div></div>`;
  } else if (['current_stock', 'stock_valuation', 'batch_stock', 'variant_stock', 'medicine_list', 'expiry_report', 'expiry_30', 'expiry_60', 'expiry_90'].includes(type)) {
    personalSalesNote = `<div class="report-flow-note mb-3 no-print"><div class="small text-muted"><strong>Qiimaha kaydka (WAC)</strong> — <strong>Current WAC</strong> waa celceliska miisaan leh ee stock_balances (ka dib GRN). Inventory → Overview iyo warbixintani waxay isticmaalaan isla qaanuunkaas; <strong>Catalog cost</strong> waa qiimaha Products → Cost oo keliya faahfaahin. Haddii WAC uu ka duwan yahay taariikhda dhabta ah, orod <code>POST /api/v1/accounting/integrity/repair-stock-wac</code> (apply=1).</div></div>`;
  }
  const tableShell = '<div class="table-shell"><table id="repTable" class="table table-hover align-middle w-100"></table></div>';
  document.getElementById('repBody').innerHTML = `${flowNote}${dailyCashNote}${personalSalesNote}${tableShell}`;
  const moneyKeys = /amount|balance|debit|credit|price|cost|value|limit|outstanding|subtotal|tax|discount|paid|cogs|total|profit|inflow|outflow|d1_|d31_|d61_|d91_|d120_|current_amt|net|sales|purchases|payments|opening|closing|variance|invoices|returns|^in$|^out$|cash_in|cash_out|bank_in|bank_out|in_amount|out_amount|in_total|out_total|difference|consultation_fee|revenue/i;
  const qtyKeys = /^(qty|quantity|stock|qty_in|qty_out|qty_before|qty_after|available_quantity|reserved_quantity)$/i;
  const invoiceDocReports = ['sales_vs_cost', 'sales_by_employee'];
  let cols = keys.length
    ? keys.map((k) => ({
      title: k === 'flow' ? 'From → To' : reportColTitle(type, k),
      data: k === 'flow' ? null : k,
      className: moneyKeys.test(k) || qtyKeys.test(k) ? 'num' : '',
      render: (v, _, row) => {
        if (k === 'flow') {
          const from = row.from_account || row.from_name || '—';
          const to = row.to_account || row.to_name || '—';
          return `<span class="money-flow"><span class="money-flow-from">${UI.esc(from)}</span><i class="bi bi-arrow-right"></i><span class="money-flow-to">${UI.esc(to)}</span></span>`;
        }
        if (qtyKeys.test(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) return UI.qty(v);
        if (moneyKeys.test(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) {
          const mk = (k === 'gross_profit' || k === 'profit') ? k : k;
          return UI.moneyCell(v, mk);
        }
        if (k === 'status') return UI.badge(v);
        if (k === 'invoice_no' && row?.invoice_id) {
          return UI.entityLink('sales_invoice', row.invoice_id, v);
        }
        return UI.cell(k, v);
      },
    }))
    : [{ title: 'Result', data: null, defaultContent: '' }];
  if (invoiceDocReports.includes(type) && keys.includes('invoice_no')) {
    cols.push({
      title: 'Details',
      data: null,
      orderable: false,
      searchable: false,
      className: 'text-end no-print text-nowrap',
      render: (_, __, row) => {
        const id = row?.invoice_id;
        if (!id) return '—';
        return `<a class="btn btn-sm btn-outline-primary" href="#/sales/invoices/${id}" title="View invoice"><i class="bi bi-eye me-1"></i>Invoice</a>`
          + ` <button type="button" class="btn btn-sm btn-outline-secondary" data-rep-open-profit="${id}" title="Cost &amp; profit"><i class="bi bi-graph-up"></i></button>`;
      },
    });
  }
  cols = cols.concat([DT.printCol()]);

  const printRow = (row) => {
    UI.printDoc({
      title,
      subtitle: period,
      fields: keys.map((k) => {
        if (k === 'flow') return ['From → To', `${row.from_account || ''} → ${row.to_account || ''}`];
        return [UI.humanize(k), UI.cell(k, row[k])];
      }),
    });
  };
  const emptyHtml = type === 'sales_by_employee'
    ? `<div class="dt-empty"><i class="bi bi-person-badge"></i><div class="fw-semibold">No sales for this selection</div><div class="small text-muted">Try another user or widen the date range.</div></div>`
    : (type === 'sales_daily'
      ? `<div class="dt-empty"><i class="bi bi-calendar3"></i><div class="fw-semibold">No daily totals for you in this period</div><div class="small text-muted">Pick a wider date range.</div></div>`
      : `<div class="dt-empty"><i class="bi bi-bar-chart"></i><div class="fw-semibold">No rows for this report</div><div>Try another date range or open a different report in this group.</div></div>`);
  DT.server('#repTable', {
    url: '/reports/' + type,
    extra,
    buttons: true,
    reportFooter: true,
    printTitle: title,
    empty: emptyHtml,
    columns: cols,
    onPayload: (payload) => syncReportTableFooter(payload, type, extra),
    on: { print: printRow },
  });
  document.getElementById('repBody')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rep-open-profit]');
    if (!btn) return;
    e.preventDefault();
    const id = Number(btn.getAttribute('data-rep-open-profit') || 0);
    if (!id) return;
    if (typeof Pages.openReport === 'function') {
      Pages.openReport('sales', 'invoice_profitability', { invoice_id: id });
    } else {
      location.hash = '#/reports/sales/invoice_profitability';
    }
  });
  document.getElementById('repPrintAll')?.addEventListener('click', async () => {
    const res = await AppAPI.get('/reports/' + type + '?' + new URLSearchParams({ per_page: '5000', ...extra }).toString());
    const rows = res.data.rows || [];
    const totals = DT.computeGrandTotals(rows, keys);
    if (totals) rows.push(DT.buildTotalLabelRow(keys, totals));
    UI.printDoc({ title, subtitle: period, columns: keys, rows, financial: true });
  });
}

/** Open a report with filters stored in session (clean URL, no query string). */
Pages.openReport = function (group, key, filters = {}) {
  const storeKey = 'erp_rep_filter:' + key;
  try {
    const prev = JSON.parse(sessionStorage.getItem(storeKey) || '{}');
    sessionStorage.setItem(storeKey, JSON.stringify({ ...prev, ...(filters || {}) }));
  } catch (_) {
    sessionStorage.setItem(storeKey, JSON.stringify(filters || {}));
  }
  location.hash = '#/reports/' + group + '/' + key;
};
