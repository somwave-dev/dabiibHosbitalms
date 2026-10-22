Pages.reports = async function (parts) {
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
  const legacyKey = p1 ? p1 : p0;
  const isDaily = legacyKey === 'daily_report' || legacyKey === 'daily_closing' || p0 === 'daily_closing';
  const from = q.get('from') || (isDaily ? today : iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const to = q.get('to') || (isDaily ? today : iso(new Date()));
  const asOf = q.get('as_of') || to;
  const customerId = q.get('customer_id') || '';
  const supplierId = q.get('supplier_id') || '';
  const categoryId = q.get('category_id') || '';
  const branchId = q.get('branch_id') || '';
  const locationId = q.get('location_id') || q.get('store_id') || '';
  const invoiceType = q.get('invoice_type') || '';
  const userId = q.get('user_id') || '';
  const source = q.get('source') || '';
  const search = q.get('search') || '';
  const days = q.get('days') || '90';
  const staffDaily = legacyKey === 'daily_closing' || (p0 === 'daily_closing' && !p1);
  const canStaffDaily = ERP.canReport('daily_closing', 'overview') || ERP.can('reports.view') || ERP.can('pos.use');
  const cat = await AppAPI.get('/reports');
  let groups = (cat.data.groups || []).map((g) => ({
    ...g,
    reports: (g.reports || []).filter((r) => r.key !== 'daily_closing' && ERP.canReport(r.key, g.key)),
  })).filter((g) => g.reports.length);
  const findRepIn = (gs, key) => {
    for (const g of gs) {
      if ((g.reports || []).some((r) => r.key === key)) return true;
    }
    return false;
  };
  if (staffDaily) {
    if (!canStaffDaily) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'Daily report is not assigned to this account.');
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
    document.getElementById('page').innerHTML = UI.empty('No access', 'No report groups assigned to this account.');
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
        const qs = location.hash.includes('?') ? '?' + (location.hash.split('?')[1] || '') : '';
        location.hash = reportPath(g.key, first.key) + qs;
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
    document.getElementById('page').innerHTML = UI.empty('No access', 'No report assigned to this account.');
    return;
  }

  if (!staffDaily && current.key) {
    const want = reportPath(current.group, current.key);
    const qs = location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '';
    const nowPath = '#' + (location.hash.replace(/^#/, '').split('?')[0]);
    const flatLegacy = !p1 && p0 && !groupKeys.has(p0);
    const wrongGroup = !!p1 && preferGroup && preferGroup !== current.group;
    if ((flatLegacy || wrongGroup) && nowPath !== want) {
      location.hash = want + qs;
      return;
    }
  }

  const type = current.key;
  const group = groups.find((g) => g.key === current.group) || groups[0];
  const dated = current.dated !== false && current.layout !== 'menu';
  const need = current.filters || [];
  const extra = {};
  if (dated) {
    extra.from = from;
    extra.to = to;
  }
  if (current.as_of) extra.as_of = asOf;
  if (customerId) extra.customer_id = customerId;
  if (supplierId) extra.supplier_id = supplierId;
  if (categoryId) extra.category_id = categoryId;
  if (branchId) extra.branch_id = branchId;
  if (locationId) extra.location_id = locationId;
  if (invoiceType) extra.invoice_type = invoiceType;
  if (userId) extra.user_id = userId;
  if (source) extra.source = source;
  if (search) extra.search = search;
  if (current.group) extra._group = current.group;
  const csvQs = new URLSearchParams({ export: 'csv', ...extra }).toString();
  const period = current.layout === 'menu' ? '' : (current.as_of ? ('As of ' + asOf) : (dated ? (from + ' to ' + to) : 'As of today'));

  const look = { customers: [], suppliers: [], categories: [], users: [], branches: [], locations: [] };
  const needBranch = need.includes('branch') || need.includes('store');
  if (!menuOnly && (need.includes('customer') || need.includes('supplier') || need.includes('category') || need.includes('user') || needBranch)) {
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
    jobs.push(need.includes('user') && ERP.can('users.manage')
      ? AppAPI.get('/users').then((r) => { look.users = r.data.rows || []; }).catch(() => {})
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
  const partyOpt = (rows, val) => rows.map((r) => {
    const name = r.name || r.full_name || '';
    const phone = r.phone || r.mobile || '';
    const sub = phone || r.code || '';
    return '<option value="' + r.id + '" data-sub="' + UI.esc(sub) + '" '
      + (String(r.id) === String(val) ? 'selected' : '') + '>' + UI.esc(name) + '</option>';
  }).join('');

  const qsKeep = (overrides = {}) => {
    const n = new URLSearchParams();
    const pack = {
      from, to, as_of: current.as_of ? asOf : '',
      customer_id: customerId, supplier_id: supplierId, category_id: categoryId,
      branch_id: branchId, location_id: locationId, invoice_type: invoiceType,
      user_id: userId, source, search,
      ...overrides,
    };
    Object.entries(pack).forEach(([k, v]) => { if (v) n.set(k, v); });
    const s = n.toString();
    return s ? '?' + s : '';
  };

  const filterFields = [];
  if (!menuOnly && dated && !current.as_of) {
    filterFields.push('<div><label class="form-label">Date range</label><div class="d-flex gap-1">'
      + '<input type="date" class="form-control form-control-sm" id="repFrom" value="' + from + '">'
      + '<input type="date" class="form-control form-control-sm" id="repTo" value="' + to + '">'
      + '</div></div>');
  }
  if (!menuOnly && current.as_of) {
    filterFields.push('<div><label class="form-label">As of date</label><input type="date" class="form-control form-control-sm" id="repAsOf" value="' + asOf + '"></div>');
    filterFields.push('<div><label class="form-label">From (optional)</label><input type="date" class="form-control form-control-sm" id="repFrom" value="' + from + '"></div>');
  }
  if (!menuOnly && need.includes('customer')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Patient</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repCustomer" data-selection-sub="1" placeholder="Search name or phone…">'
      + '<option value="">All patients</option>' + partyOpt(look.customers, customerId) + '</select></div>');
  }
  if (!menuOnly && need.includes('supplier')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Supplier</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repSupplier" data-selection-sub="1" placeholder="Search name or phone…">'
      + '<option value="">All suppliers</option>' + partyOpt(look.suppliers, supplierId) + '</select></div>');
  }
  if (!menuOnly && need.includes('category')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Category</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repCategory" placeholder="Search category…">'
      + '<option value="">All categories</option>' + opt(look.categories, categoryId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('branch')) {
    filterFields.push('<div class="report-filter-party"><label class="form-label">Branch</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repBranch" placeholder="Select branch…">'
      + '<option value="">All branches</option>' + opt(look.branches, branchId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('store')) {
    const storeRows = branchId
      ? look.locations.filter((l) => String(l.branch_id) === String(branchId))
      : look.locations;
    filterFields.push('<div class="report-filter-party"><label class="form-label">Store</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repStore" placeholder="Select store…">'
      + '<option value="">All stores</option>' + opt(storeRows, locationId, 'name') + '</select></div>');
  }
  if (!menuOnly && need.includes('invoice_type')) {
    const types = [['', 'All types'], ['standard', 'Standard'], ['pos', 'POS']];
    filterFields.push('<div><label class="form-label">Invoice type</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repInvoiceType">'
      + types.map(([v, l]) => '<option value="' + v + '" ' + (invoiceType === v ? 'selected' : '') + '>' + l + '</option>').join('')
      + '</select></div>');
  }
  if (!menuOnly && need.includes('source')) {
    const sources = [
      ['', 'All sources'], ['login', 'Login'], ['sales', 'Sales'], ['purchases', 'Purchases'],
      ['inventory', 'Inventory'], ['accounting', 'Accounting'], ['settings', 'Settings'],
      ['payment', 'Payments'],
    ];
    filterFields.push('<div><label class="form-label">Source</label><select class="form-select form-select-sm lookup-skip" id="repSource">'
      + sources.map(([v, l]) => '<option value="' + v + '" ' + (source === v ? 'selected' : '') + '>' + l + '</option>').join('')
      + '</select></div>');
  }
  if (!menuOnly && need.includes('user')) {
    filterFields.push('<div><label class="form-label">User</label>'
      + '<select class="form-select form-select-sm lookup-skip" id="repUser"><option value="">All users</option>' + opt(look.users, userId, 'full_name') + '</select></div>');
  }
  if (!menuOnly && need.includes('search')) {
    filterFields.push('<div><label class="form-label">Search</label><input class="form-control form-control-sm" id="repSearch" value="' + UI.esc(search) + '" placeholder="Search…"></div>');
  }

  const showChrome = !menuOnly && type && type !== 'overview';
  const showGroups = !staffDaily;
  const crumbs = staffDaily
    ? ''
    : '<nav class="report-crumbs no-print" aria-label="breadcrumb">'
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

  const subMenu = (!staffDaily && group?.reports?.length)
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

  document.getElementById('page').innerHTML =
    UI.pageHead({
      title: staffDaily ? 'Daily report' : 'Reports',
      subtitle: staffDaily ? period : (menuOnly ? group.label : (current.label + (type === 'overview' || !period ? '' : ' · ' + period))),
      actions: showChrome
        ? ('<button class="btn btn-outline-secondary btn-sm" id="repPrintAll" type="button"><i class="bi bi-printer me-1"></i>Print</button>'
          + (staffDaily ? '' : '<a class="btn btn-outline-secondary btn-sm" href="' + AppAPI.base + '/reports/' + type + '?' + csvQs + '" target="_blank"><i class="bi bi-download me-1"></i>Export</a>'))
        : '',
    })
    + '<div class="report-shell ' + (staffDaily ? 'report-shell-solo' : '') + '">'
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
    const n = {
      from: document.getElementById('repFrom')?.value || from,
      to: document.getElementById('repTo')?.value || to,
      as_of: document.getElementById('repAsOf')?.value || asOf,
      customer_id: document.getElementById('repCustomer')?.value || '',
      supplier_id: document.getElementById('repSupplier')?.value || '',
      category_id: document.getElementById('repCategory')?.value || '',
      branch_id: document.getElementById('repBranch')?.value || '',
      location_id: document.getElementById('repStore')?.value || '',
      invoice_type: document.getElementById('repInvoiceType')?.value || '',
      user_id: document.getElementById('repUser')?.value || '',
      source: document.getElementById('repSource')?.value || '',
      search: document.getElementById('repSearch')?.value || '',
      days: document.getElementById('repDays')?.value || days,
      ...overrides,
    };
    delete n.type;
    delete n.group;
    if (!current.as_of) delete n.as_of;
    if (!dated) { delete n.from; delete n.to; }
    delete n.days;
    Object.keys(n).forEach((k) => { if (!n[k]) delete n[k]; });
    const s = new URLSearchParams(n).toString();
    location.hash = reportPath(nextGroup, nextType) + (s ? '?' + s : '');
  };
  document.getElementById('repApply')?.addEventListener('click', () => applyHash());
  document.getElementById('repReset')?.addEventListener('click', () => { location.hash = reportPath(current.group, type); });
  document.getElementById('repToday')?.addEventListener('click', () => applyHash({ from: today, to: today }));
  document.getElementById('repSearch')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyHash(); });

  ['repCustomer', 'repSupplier', 'repCategory', 'repBranch', 'repStore', 'repUser', 'repInvoiceType'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) UI.initSelect2(el);
  });
  const branchEl = document.getElementById('repBranch');
  const storeEl = document.getElementById('repStore');
  if (branchEl && storeEl && window.jQuery) {
    $(branchEl).on('change', () => {
      const bid = branchEl.value;
      const rows = bid ? look.locations.filter((l) => String(l.branch_id) === String(bid)) : look.locations;
      const cur = storeEl.value;
      storeEl.innerHTML = '<option value="">All stores</option>' + opt(rows, cur, 'name');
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
    per_page: (type === 'overview' || isDaily) ? '1' : '50',
    ...extra,
  }).toString());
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
    return;
  }
  if (layout === 'dashboard') {
    paintDashboard(data, from, to);
    return;
  }
  paintSummary(type, data.summary);
  if (layout === 'statement') {
    paintStatement(current.label, period, data, extra, type);
    return;
  }
  paintTable(type, current.label, period, extra, data);
};

function paintSummary(type, sum) {
  if (!sum || ['audit_trail', 'login_history', 'recent_activity'].includes(type)) return;
  const money = (k, label, icon, tone) => {
    if (sum[k] == null) return null;
    const n = Number(sum[k]);
    return { label, value: UI.moneyCell(n), icon, tone: tone || 'primary', raw: n };
  };
  const map = {
    sales: [
      money('total', 'Total Sales', 'bi-cash-stack'),
      money('paid', 'Paid', 'bi-check-circle', 'success'),
      money('outstanding', 'Outstanding', 'bi-hourglass', 'warning'),
      money('discount', 'Discount', 'bi-percent'),
      money('tax', 'Tax', 'bi-receipt'),
      money('cogs', 'COGS', 'bi-box-seam'),
      money('gross_profit', 'Gross Profit', 'bi-graph-up-arrow', 'success'),
    ],
    sales_analysis: null,
    sales_summary: null,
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
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-tags' },
      { label: 'Total Stock', value: UI.qty(sum.stock || sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock Value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      money('expected_profit', 'Expected profit', 'bi-graph-up-arrow', 'success'),
    ],
    current_stock: [
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-tags' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      money('expected_profit', 'Expected profit', 'bi-graph-up-arrow', 'success'),
    ],
    stock_valuation: [
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Purchase / cost value', 'bi-currency-dollar'),
      money('potential_sales', 'Potential sales', 'bi-cart', 'success'),
      money('expected_profit', 'Expected gross profit', 'bi-graph-up-arrow', 'success'),
      money('stock_vs_gl', 'Stock vs GL', 'bi-balance-scale', 'warning'),
    ],
    batch_stock: [
      { label: 'Stock lots', value: UI.qty(sum.batches || sum.lines), icon: 'bi-layers' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    out_of_stock: [
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-exclamation-triangle', tone: 'danger' },
    ],
    low_stock: [
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-exclamation-circle', tone: 'warning' },
    ],
    // ---- Clothing reports -------------------------------------------------
    variant_stock: [
      { label: 'Variants', value: UI.qty(sum.variants || sum.lines), icon: 'bi-grid-3x3-gap' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    product_by_category: [
      { label: 'Products', value: UI.qty(sum.products), icon: 'bi-tags' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    product_by_brand: [
      { label: 'Products', value: UI.qty(sum.products), icon: 'bi-award' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    product_by_size: [
      { label: 'Products', value: UI.qty(sum.products), icon: 'bi-rulers' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    product_by_color: [
      { label: 'Products', value: UI.qty(sum.products), icon: 'bi-palette' },
      { label: 'Quantity', value: UI.qty(sum.quantity), icon: 'bi-stack' },
      money('stock_value', 'Stock value', 'bi-currency-dollar'),
    ],
    sales_by_size: [
      { label: 'Qty sold', value: UI.qty(sum.qty_sold), icon: 'bi-rulers', tone: 'success' },
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    sales_by_color: [
      { label: 'Qty sold', value: UI.qty(sum.qty_sold), icon: 'bi-palette', tone: 'success' },
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    sales_by_brand: [
      { label: 'Qty sold', value: UI.qty(sum.qty_sold), icon: 'bi-award', tone: 'success' },
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    profit_by_size: [
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('cost', 'Cost', 'bi-box-seam'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    profit_by_color: [
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('cost', 'Cost', 'bi-box-seam'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    profit_by_brand: [
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('cost', 'Cost', 'bi-box-seam'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    profit_by_category: [
      money('revenue', 'Revenue', 'bi-cart', 'success'),
      money('cost', 'Cost', 'bi-box-seam'),
      money('profit', 'Profit', 'bi-graph-up-arrow', 'success'),
    ],
    stock_movement: [
      { label: 'Lines', value: UI.qty(sum.lines), icon: 'bi-list-ul' },
      { label: 'Qty in', value: UI.qty(sum.qty_in), icon: 'bi-box-arrow-in-down', tone: 'success' },
      { label: 'Qty out', value: UI.qty(sum.qty_out), icon: 'bi-box-arrow-up', tone: 'danger' },
      money('total_cost', 'Total cost', 'bi-currency-dollar'),
    ],
    stock_movement_summary: [
      { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-tags' },
      { label: 'Opening', value: UI.qty(sum.opening), icon: 'bi-door-open' },
      { label: 'Purchases', value: UI.qty(sum.purchases), icon: 'bi-bag', tone: 'success' },
      { label: 'Sales', value: UI.qty(sum.sales), icon: 'bi-cart', tone: 'danger' },
      { label: 'Closing', value: UI.qty(sum.closing), icon: 'bi-box-seam', tone: 'primary' },
    ],
    inventory_profit: [
      money('revenue', 'Revenue', 'bi-graph-up', 'success'),
      money('cost', 'Cost', 'bi-box-seam'),
      money('profit', 'Gross profit', 'bi-trophy', 'success'),
    ],
    pnl: [
      money('revenue', 'Revenue (GL)', 'bi-graph-up', 'success'),
      money('cogs', 'COGS', 'bi-box-seam'),
      money('gross_profit', 'Gross Profit', 'bi-graph-up-arrow', 'success'),
      money('expenses', 'Expenses', 'bi-wallet2', 'warning'),
      money('net_profit', 'Net Profit', 'bi-trophy', 'success'),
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
  map.product_list = [
    { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-tags' },
    { label: 'With variants', value: UI.qty(sum.variant_products), icon: 'bi-grid-3x3-gap' },
    { label: 'Variants', value: UI.qty(sum.variants), icon: 'bi-grid-1x2' },
  ];
  map.medicine_list = map.product_list;
  map.variant_stock = map.variant_stock || [
    { label: 'Variants', value: UI.qty(sum.variants), icon: 'bi-grid-3x3-gap' },
  ];
  map.negative_stock = [
    { label: 'Lines', value: UI.qty(sum.lines || sum.products || sum.medicines), icon: 'bi-exclamation-octagon', tone: 'danger' },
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
    { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-lightning', tone: 'success' },
    { label: 'Qty sold', value: UI.qty(sum.quantity || sum.qty), icon: 'bi-stack' },
  ];
  map.slow_moving = [{ label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-hourglass', tone: 'warning' }];
  map.dead_stock = [
    { label: 'Products', value: UI.qty(sum.products || sum.medicines), icon: 'bi-archive', tone: 'secondary' },
    money('stock_value', 'Stock value', 'bi-currency-dollar'),
  ];
  map.gross_profit = [
    money('revenue', 'Revenue', 'bi-graph-up', 'success'),
    money('cogs', 'COGS', 'bi-box-seam'),
    money('gross_profit', 'Gross profit', 'bi-graph-up-arrow', 'success'),
  ];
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
  const cards = (map[type] || Object.keys(sum).filter((k) => typeof sum[k] === 'number' || (sum[k] && !Number.isNaN(Number(sum[k])))).map((k) => money(k, UI.humanize(k), 'bi-dot'))).filter(Boolean);
  if (cards.length) document.getElementById('repSummary').innerHTML = UI.summaryCards(cards);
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
    printTitle: title,
    order: [[7, 'desc']],
    pageLength: 25,
    empty: `<div class="dt-empty"><i class="bi bi-wallet2"></i><div class="fw-semibold">No outstanding balances</div><div>Open invoices in this period will appear here.</div></div>`,
  });
}

function paintDashboard(data, from, to) {
  const k = data.kpis || {};
  const card = (label, n, icon, tone) => ({
    label,
    value: UI.moneyCell(n),
    icon,
    tone: Number(n) < -0.0001 ? 'danger' : (Number(n) > 0.0001 ? (tone || 'success') : 'secondary'),
    raw: Number(n) || 0,
  });
  document.getElementById('repSummary').innerHTML = UI.summaryCards([
    card('Revenue', k.revenue, 'bi-graph-up', 'success'),
    card('COGS', k.cogs, 'bi-box-seam', 'warning'),
    card('Expenses', k.expenses, 'bi-wallet2', 'warning'),
    card('Gross Profit', k.gross_profit, 'bi-graph-up-arrow', 'success'),
    card('Net Profit', k.net_profit, 'bi-trophy', 'primary'),
    card('Net sales (invoices)', k.net_sales_ops, 'bi-cart-check', 'success'),
    card('Collections (not sales)', k.customer_collections, 'bi-box-arrow-in-down', 'success'),
    card('Receivable', k.receivable, 'bi-wallet', 'warning'),
    card('Payable', k.payable, 'bi-receipt'),
    card('Cash', k.cash, 'bi-cash-stack'),
    card('Bank', k.bank, 'bi-bank'),
    card('Inventory', k.inventory, 'bi-box-seam'),
  ]);
  document.getElementById('repBody').innerHTML = `
    <div class="report-flow-note mb-3">
      <div class="fw-semibold mb-1"><i class="bi bi-arrow-left-right me-1"></i>Where money comes from &amp; goes</div>
      <div class="small text-muted">Green = money in / positive. Red = money out / negative. <strong>COGS</strong> = cost of goods sold from sales (not expense vouchers). <strong>Expenses</strong> = operating expenses only. Figures from posted journals (${UI.esc(from)} to ${UI.esc(to)}). Aging uses open invoices. Voided documents are excluded.</div>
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

function paintDailyReport(data, from, to, period, type) {
  const k = data.kpis || {};
  const cash = data.cash || {};
  const closing = !!(data.closing || type === 'daily_closing');
  const card = (label, n, icon, tone, qty) => ({
    label,
    value: qty ? UI.esc(String(Number(n || 0))) : UI.moneyCell(n),
    icon,
    tone: Number(n) < -0.0001 ? 'danger' : (Number(n) > 0.0001 ? (tone || 'success') : 'secondary'),
    raw: Number(n) || 0,
  });
  const cards = closing
    ? [
      card('Sales (activity day)', k.sales, 'bi-cart-check', 'success'),
      card('Sales paid', k.sales_paid, 'bi-check-circle', 'success'),
      card('Sales credit', k.sales_credit, 'bi-hourglass', 'warning'),
      card('Patient collections', k.customer_collections, 'bi-box-arrow-in-down', 'success'),
      card('Revenue (GL)', k.revenue_gl, 'bi-journal-text', 'primary'),
      card('Net profit (GL)', k.net_profit_gl, 'bi-trophy', 'primary'),
      card('Sales bills', k.sales_count, 'bi-receipt', 'secondary', true),
      card('Purchases', k.purchases, 'bi-bag', 'warning'),
      card('Purchases paid', k.purchases_paid, 'bi-check2-circle', 'success'),
      card('Purchases due', k.purchases_due, 'bi-exclamation-circle', 'danger'),
      card('Purchase bills', k.purchases_count, 'bi-file-earmark', 'secondary', true),
    ]
    : [
      card('Sales', k.sales, 'bi-cart-check', 'success'),
      card('Net sales', k.net_sales, 'bi-graph-up', 'success'),
      card('Gross profit (invoices)', k.gross_profit_invoice, 'bi-graph-up-arrow', 'secondary'),
      card('Net profit (GL)', k.net_profit_gl, 'bi-trophy', 'primary'),
      card('Purchases', k.purchases, 'bi-bag', 'warning'),
      card('Patient receipts', k.customer_receipts, 'bi-box-arrow-in-down', 'success'),
      card('Supplier payments', k.supplier_payments, 'bi-box-arrow-up', 'danger'),
      card('Expenses', k.expenses, 'bi-wallet2', 'warning'),
      card('Cash / bank in', k.cash_in, 'bi-cash-stack', 'success'),
      card('Cash / bank out', k.cash_out, 'bi-cash', 'danger'),
      card('Stock in (qty)', k.stock_in, 'bi-box-arrow-in-down', 'success', true),
      card('Stock out (qty)', k.stock_out, 'bi-box-arrow-up', 'danger', true),
    ];
  document.getElementById('repSummary').innerHTML = UI.summaryCards(cards);

  const moneyKeys = /^(amount|paid|balance|total|unit_cost|credit|due)$/;
  const qtyKeys = /^(qty_in|qty_out|invoices|payments)$/;
  const sectionHtml = (data.sections || []).map((sec) => {
    const rows = sec.rows || [];
    const head = rows[0] ? Object.keys(rows[0]) : [];
    const totalBit = sec.total != null
      ? `<span class="text-muted small ms-2">${sec.count || 0} · ${UI.moneyCell(sec.total)}</span>`
      : `<span class="text-muted small ms-2">${sec.count || 0}</span>`;
    if (!rows.length) {
      return `<div class="daily-sec table-shell mb-3">
        <div class="fw-semibold px-3 pt-3 pb-2">${UI.esc(sec.title)}${totalBit}</div>
        <div class="px-3 pb-3 text-muted small">No activity in this period.</div>
      </div>`;
    }
    const thead = head.map((h) => `<th>${UI.esc(h.replace(/_/g, ' '))}</th>`).join('');
    const body = rows.map((r) => `<tr>${head.map((h) => {
      const v = r[h];
      if (moneyKeys.test(h) && v !== null && v !== '' && !Number.isNaN(Number(v))) {
        return `<td class="num">${UI.moneyCell(v)}</td>`;
      }
      if (qtyKeys.test(h) && v !== null && v !== '') {
        return `<td class="num">${UI.esc(String(Number(v)))}</td>`;
      }
      return `<td>${UI.esc(v == null ? '' : String(v))}</td>`;
    }).join('')}</tr>`).join('');
    return `<div class="daily-sec table-shell mb-3">
      <div class="fw-semibold px-3 pt-3 pb-2 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <span>${UI.esc(sec.title)}${totalBit}</span>
      </div>
      <div class="table-responsive"><table class="table table-sm table-hover align-middle mb-0">
        <thead><tr>${thead}</tr></thead><tbody>${body}</tbody>
      </table></div>
    </div>`;
  }).join('');

  const note = closing
    ? `<div class="report-flow-note mb-3">
        <div class="fw-semibold mb-1"><i class="bi bi-calendar-check me-1"></i>Daily report — sales &amp; purchases</div>
        <div class="small text-muted">Day sheet: <strong>${UI.esc(period)}</strong> — sales/purchases <em>posted</em> in this range (includes back-dated bills). Use <strong>Today</strong>, then Print.</div>
        <div class="d-flex flex-wrap gap-2 mt-2 no-print">
          <a class="btn btn-sm btn-outline-secondary" href="#/pos">Back to POS</a>
        </div>
      </div>`
    : `<div class="report-flow-note mb-3">
        <div class="fw-semibold mb-1"><i class="bi bi-calendar-day me-1"></i>Daily operations (admin)</div>
        <div class="small text-muted">Full day: sales, purchases, stock, cash, payments, activity — <strong>${UI.esc(period)}</strong>.</div>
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

  document.getElementById('repPrintAll')?.addEventListener('click', () => {
    const printRows = [];
    if (closing) {
      printRows.push({ line: 'Sales', amount: k.sales });
      printRows.push({ line: 'Sales paid', amount: k.sales_paid });
      printRows.push({ line: 'Sales credit', amount: k.sales_credit });
      printRows.push({ line: 'Purchases', amount: k.purchases });
      printRows.push({ line: 'Purchases due', amount: k.purchases_due });
    }
    (data.sections || []).forEach((sec) => {
      printRows.push({ line: sec.title, amount: sec.total != null ? sec.total : (sec.count || 0) });
      (sec.rows || []).slice(0, 50).forEach((r) => {
        const label = [r.doc_no, r.customer || r.supplier || r.party, r.doc_date]
          .filter(Boolean).join(' · ');
        printRows.push({
          line: '  ' + label,
          amount: r.amount != null ? r.amount : '',
        });
      });
    });
    UI.printDoc({
      title: closing ? 'Daily report — sales & purchases' : 'Daily operations',
      subtitle: period,
      columns: ['line', 'amount'],
      rows: printRows,
    });
  });
}

function paintStatement(title, period, data, _extra, type) {
  const rows = data.rows || [];
  const taxHint = type === 'tax_summary'
    ? ' · Output tax = from sales. Input tax = from purchases. Net payable = output − input.'
    : '';
  const cashHint = type === 'cash_flow'
    ? ' · Inflows and outflows are shown as amounts only.'
    : '';
  document.getElementById('repBody').innerHTML = `
    <div class="report-flow-note mb-3 no-print">
      <div class="fw-semibold mb-1"><i class="bi bi-arrow-left-right me-1"></i>Money in / out</div>
      <div class="small text-muted">Amounts use neutral styling — compare labels (debit/credit, in/out).${taxHint}${cashHint}</div>
    </div>
    <div class="table-shell"><table id="repTable" class="table table-hover align-middle w-100"></table></div>`;
  DT.client('#repTable', {
    data: rows,
    buttons: true,
    printTitle: title,
    ordering: false,
    pageLength: 50,
    empty: `<div class="dt-empty"><i class="bi bi-bar-chart"></i><div class="fw-semibold">No rows for this report</div><div>Try another date range.</div></div>`,
    columns: [
      { title: 'Line', data: 'line', render: (v) => UI.esc(v || '') },
      {
        title: 'Amount',
        data: 'amount',
        className: 'num',
        render: (v, _, r) => (Number(v) === 0 && /^(ASSETS|LIABILITIES|EQUITY)$/i.test(r.line || '') ? '' : UI.moneyCell(v)),
      },
    ],
    createdRow: (tr, row) => {
      if (row.bold) tr.classList.add('fw-semibold');
      if (row.indent) tr.classList.add('report-indent');
    },
  });
  document.getElementById('repPrintAll')?.addEventListener('click', () => {
    UI.printDoc({ title, subtitle: period, columns: ['line', 'amount'], rows });
  });
}

function paintTable(type, title, period, extra, first) {
  const sample = (first.rows || [])[0] || {};
  let keys = Object.keys(sample).filter((k) => !['id', 'bold', 'indent'].includes(k));
  const isPartyStmt = ['customer_statement', 'supplier_statement'].includes(type);
  // Statement print/design: no Status column
  if (isPartyStmt) {
    const prefer = ['party', 'code', 'date', 'type', 'ref', 'debit', 'credit', 'balance'];
    keys = prefer.filter((k) => keys.includes(k)).concat(keys.filter((k) => !prefer.includes(k) && k !== 'status'));
  }
  // Clearer money path: From → To as one column for transfers
  if (type === 'money_transfers' && keys.includes('from_account') && keys.includes('to_account')) {
    keys = keys.filter((k) => k !== 'from_account' && k !== 'to_account');
    const amtIdx = keys.indexOf('amount');
    keys.splice(amtIdx >= 0 ? amtIdx : keys.length, 0, 'flow');
  }
  const flowNote = ['money_transfers', 'money_activity', 'cash_in_out', 'cash_flow', 'tax_summary', 'expenses'].includes(type)
    ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted">
        <span class="amt-pill amt-neutral me-1">In</span>
        <span class="amt-pill amt-neutral me-1">Out</span>
        ${type === 'money_transfers' ? ' · Each row shows <strong>From → To</strong> where cash moved.' : ''}
        ${type === 'tax_summary' ? ' · Output tax from sales, input tax from purchases, net = payable.' : ''}
      </div></div>`
    : '';
  const partyNote = isPartyStmt
    ? `<div class="report-flow-note mb-3 no-print"><div class="small text-muted">
        Statement design: party letterhead + period + running balance. Filter by ${type === 'customer_statement' ? 'patient' : 'supplier'} and dates, then Print (uses Invoice / document logo).
      </div></div>`
    : '';
  document.getElementById('repBody').innerHTML = `${flowNote}${partyNote}<div class="table-shell"><table id="repTable" class="table table-hover align-middle w-100"></table></div>`;
  const moneyKeys = /amount|balance|debit|credit|price|cost|value|limit|outstanding|subtotal|tax|discount|paid|cogs|total|profit|inflow|outflow|d1_|d31_|d61_|d91_|d120_|current_amt|net|sales|purchases|payments|opening|closing|variance|invoices|returns|^in$|^out$|cash_in|cash_out|bank_in|bank_out|in_amount|out_amount|in_total|out_total|difference/i;
  const qtyKeys = /^(qty|quantity|stock|qty_in|qty_out|qty_before|qty_after|available_quantity|reserved_quantity)$/i;
  const cols = keys.length
    ? keys.map((k) => ({
      title: k === 'flow' ? 'From → To' : UI.humanize(k),
      data: k === 'flow' ? null : k,
      className: moneyKeys.test(k) || qtyKeys.test(k) ? 'num' : '',
      render: (v, _, row) => {
        if (k === 'flow') {
          const from = row.from_account || row.from_name || '—';
          const to = row.to_account || row.to_name || '—';
          return `<span class="money-flow"><span class="money-flow-from">${UI.esc(from)}</span><i class="bi bi-arrow-right"></i><span class="money-flow-to">${UI.esc(to)}</span></span>`;
        }
        if (qtyKeys.test(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) return UI.qty(v);
        if (moneyKeys.test(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) return UI.moneyCell(v, k);
        return UI.cell(k, v);
      },
    })).concat([DT.printCol()])
    : [{ title: 'Result', data: null, defaultContent: '' }, DT.printCol()];

  const printStatementRows = (rows) => {
    const isSup = type === 'supplier_statement';
    const parties = {};
    (rows || []).forEach((r) => {
      const key = String(r.code || r.party || 'party');
      if (!parties[key]) parties[key] = { name: r.party || '—', code: r.code || '', rows: [] };
      parties[key].rows.push(r);
    });
    const list = Object.values(parties);
    if (list.length === 1) {
      const p = list[0];
      UI.printPartyStatement({
        kind: isSup ? 'supplier' : 'customer',
        party: { name: p.name, code: p.code },
        ledger: p.rows.map((r) => ({
          date: r.date, type: r.type, ref: r.ref,
          debit: r.debit, credit: r.credit,
        })),
        from: extra.from || '',
        to: extra.to || '',
        opening: 0,
        balance: p.rows.length ? Number(p.rows[p.rows.length - 1].balance) || 0 : 0,
      });
      return;
    }
    UI.printDoc({
      title,
      subtitle: period,
      columns: keys.filter((k) => k !== 'status'),
      rows: rows || [],
    });
  };

  const printRow = (row) => {
    if (isPartyStmt) {
      printStatementRows([row]);
      return;
    }
    UI.printDoc({
      title,
      subtitle: period,
      fields: keys.map((k) => {
        if (k === 'flow') return ['From → To', `${row.from_account || ''} → ${row.to_account || ''}`];
        return [UI.humanize(k), UI.cell(k, row[k])];
      }),
    });
  };
  DT.server('#repTable', {
    url: '/reports/' + type,
    extra,
    buttons: true,
    printTitle: title,
    empty: `<div class="dt-empty"><i class="bi bi-bar-chart"></i><div class="fw-semibold">No rows for this report</div><div>Try another date range or open a different report in this group.</div></div>`,
    columns: cols,
    on: { print: printRow },
  });
  document.getElementById('repPrintAll')?.addEventListener('click', async () => {
    const res = await AppAPI.get('/reports/' + type + '?' + new URLSearchParams({ per_page: '5000', ...extra }).toString());
    const rows = res.data.rows || [];
    if (isPartyStmt) {
      printStatementRows(rows);
      return;
    }
    UI.printDoc({ title, subtitle: period, columns: keys, rows });
  });
}
