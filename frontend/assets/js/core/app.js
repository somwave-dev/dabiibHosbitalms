const ERP = {
  session: null,
  branding: null,
  /** One company site — no branch/store pickers or org settings in the UI. */
  singleSiteMode: true,
  theme: localStorage.getItem('erp-theme') || 'system',
  sidebarCollapsed: localStorage.getItem('erp-sidebar') === '1',
  _docBound: false,
  /** Route that owns the page currently on screen. */
  _current: null,
  /**
   * Monotonic id of the mounted page view. Bumped by every navigation, every
   * shell rebuild and logout, so an async handler that started on the previous
   * view can tell it is stale before touching #page.
   */
  _pageSeq: 0,

  isSingleSite() {
    if (this.singleSiteMode) return true;
    const s = this.session?.settings || {};
    return s.single_site_mode === '1' || s.single_site_mode === 1 || s.single_site_mode === true;
  },

  /** Company setting: show external reference on sales/purchase/payment documents. */
  docRefEnabled() {
    const c = this.session?.company || {};
    const v = c.doc_reference_enabled;
    if (v === undefined || v === null || v === '') return true;
    return Number(v) === 1 || v === true || v === '1';
  },

  /** Company setting: reference required before save/post (when enabled). */
  docRefRequired() {
    if (!this.docRefEnabled()) return false;
    const c = this.session?.company || {};
    const v = c.doc_reference_required;
    return Number(v) === 1 || v === true || v === '1';
  },

  canDatabaseWipe() {
    if (this.session?.flags?.database_wipe) return true;
    return this.can('settings.database.delete');
  },

  canDatabaseTab() {
    if (this.canDatabaseWipe()) return true;
    return this.can('settings.tab.database');
  },

  can(perm) {
    const p = this.session?.permissions || [];
    if (p.includes(perm) || p.includes('*')) return true;
    const groups = {
      'customers.manage': ['customers.create', 'customers.update', 'customers.delete'],
      'suppliers.manage': ['suppliers.create', 'suppliers.update', 'suppliers.delete'],
      'employees.manage': ['employees.create', 'employees.update', 'employees.delete'],
      'accounting.manage': ['money.create', 'money.update', 'money.delete'],
    };
    for (const [legacy, parts] of Object.entries(groups)) {
      if (perm === legacy && parts.some((x) => p.includes(x))) return true;
      if (parts.includes(perm) && p.includes(legacy)) return true;
    }
    if (perm === 'money.view' && (p.includes('accounting.view') || p.includes('cash_closing.view'))) return true;
    if (['money.create', 'money.update', 'money.delete'].includes(perm) && p.includes('accounting.manage')) return true;
    if (perm === 'reconciliation.view' && p.includes('accounting.view')) return true;
    if (perm === 'reconciliation.repair' && (p.includes('accounting.post') || p.includes('reconciliation.repair'))) return true;
    if (perm === 'cash_closing.view' && p.includes('money.view')) return true;
    if (perm === 'statements.view' && (
      p.includes('reports.view') || p.includes('accounting.view') || p.includes('money.view')
      || p.includes('customers.view') || p.includes('suppliers.view')
    )) return true;
    if (perm === 'daily_report.view' && (p.includes('reports.view') || p.includes('pos.use'))) return true;
    return false;
  },

  canCard(code) {
    if (this.can('*') || this.can(code)) return true;
    if (!String(code || '').startsWith('dashboard.card.')) return false;
    const any = (this.session?.permissions || []).some((p) => p.startsWith('dashboard.card.'));
    if (any) return false;
    return this.can('dashboard.view');
  },

  /** Hero quick buttons on #/dashboard (Privileges → Dashboard → Button: …). */
  canDashAction(code) {
    if (this.can('*') || this.can(code)) return true;
    if (!String(code || '').startsWith('dashboard.action.')) return false;
    const any = (this.session?.permissions || []).some((p) => p.startsWith('dashboard.action.'));
    if (any) return false;
    const fallback = {
      'dashboard.action.patient': 'patients.create',
      'dashboard.action.appointment': 'appointments.manage',
      'dashboard.action.pharmacy': 'pharmacy.view',
      'dashboard.action.invoice': 'sales.invoice',
      'dashboard.action.pos': 'pos.use',
    };
    return this.can(fallback[code] || 'dashboard.view');
  },

  tabView(module) {
    return ({
      inventory: 'inventory.view',
      purchases: 'purchases.view',
      sales: 'sales.view',
      accounting: 'accounting.view',
      settings: 'settings.manage',
      users: 'users.manage',
      money: 'money.view',
      notifications: 'notifications.view',
      reports: 'reports.view',
    })[module] || (module + '.view');
  },

  canTab(module, key) {
    if (module === 'settings' && key === 'database') return this.canDatabaseTab();
    if (this.isSingleSite() && module === 'settings' && key === 'org') return false;
    if (this.can('*')) return true;
    if (this.can(module + '.tab.' + key)) return true;
    const any = (this.session?.permissions || []).some((p) => p.startsWith(module + '.tab.'));
    if (any) return false;
    return this.can(this.tabView(module));
  },

  canReport(key, groupKey) {
    if (this.can('*')) return true;
    if (this.can('reports.item.' + key)) return true;
    // New closing/ops reports inherit from related grants (matches backend expandNewCatalogReports)
    if (key === 'daily_closing' && (
      this.can('reports.item.overview') || this.can('reports.tab.overview')
      || this.can('reports.item.sales') || this.can('reports.tab.sales')
      || this.can('reports.item.pos_closing') || this.can('reports.item.cashier')
    )) return true;
    if (key === 'daily_report' && (
      this.can('reports.item.overview') || this.can('reports.tab.overview')
      || this.can('reports.item.daily_closing') || this.can('reports.item.daily_cash')
    )) return true;
    const anyItem = (this.session?.permissions || []).some((p) => p.startsWith('reports.item.'));
    if (anyItem) return false;
    if (groupKey && this.can('reports.tab.' + groupKey)) return true;
    const anyGroup = (this.session?.permissions || []).some((p) => p.startsWith('reports.tab.'));
    if (anyGroup) return false;
    return this.can('reports.view');
  },

  canOrgPart(part) {
    if (this.isSingleSite()) return false;
    if (this.can('*')) return true;
    if (this.can('settings.tab.' + part)) return true;
    const split = (this.session?.permissions || []).some((p) => p === 'settings.tab.branches' || p === 'settings.tab.stores');
    if (split) return false;
    if (part === 'branches' && (this.can('branches.view') || this.can('branches.manage'))) return true;
    if (part === 'stores' && (this.can('locations.view') || this.can('locations.manage'))) return true;
    return this.canTab('settings', 'org');
  },

  canTabAction(module, tab, action) {
    if (this.can('*')) return true;
    const verb = action === 'insert' ? 'create' : action;
    if (this.can(module + '.' + tab + '.' + verb)) return true;
    const anySpecific = (this.session?.permissions || []).some((p) => p.startsWith(module + '.' + tab + '.'));
    if (anySpecific) return false;
    const aliases = {
      'inventory.transfers': { insert: 'inventory.transfer', update: 'inventory.transfer', delete: 'inventory.transfer' },
      'inventory.adjustments': { insert: 'inventory.adjust', update: 'inventory.adjust', delete: 'inventory.adjust' },
      'inventory.counts': { insert: 'inventory.count', update: 'inventory.count', delete: 'inventory.count' },
      'purchases.requests': { insert: 'purchases.create', update: 'purchases.create', delete: 'purchases.create' },
      'purchases.orders': { insert: 'purchases.create', update: 'purchases.create', delete: 'purchases.create' },
      'purchases.receipts': { insert: 'purchases.create', update: 'purchases.receive', delete: 'purchases.create' },
      'purchases.invoices': { insert: 'purchases.invoice', update: 'purchases.invoice', delete: 'purchases.invoice' },
      'purchases.returns': { insert: 'purchases.return', update: 'purchases.return', delete: 'purchases.return' },
      'sales.quotations': { insert: 'sales.create', update: 'sales.create', delete: 'sales.create' },
      'sales.orders': { insert: 'sales.create', update: 'sales.create', delete: 'sales.create' },
      'sales.deliveries': { insert: 'sales.create', update: 'sales.deliver', delete: 'sales.create' },
      'sales.invoices': { insert: 'sales.invoice', update: 'sales.invoice', delete: 'sales.invoice' },
      'sales.returns': { insert: 'sales.return', update: 'sales.return', delete: 'sales.return' },
      'accounting.journals': { insert: 'accounting.post', update: 'accounting.post', delete: 'accounting.post' },
      'accounting.payments': { insert: 'payments.manage', update: 'payments.manage', delete: 'payments.manage' },
      'accounting.expenses': { insert: 'expenses.manage', update: 'expenses.manage', delete: 'expenses.manage' },
      'accounting.other_receipts': { insert: 'other_receipts.manage', update: 'other_receipts.manage', delete: 'other_receipts.manage' },
      'money.accounts': { insert: 'money.create', update: 'money.update', delete: 'money.delete' },
      'money.transfers': { insert: 'money.create', update: 'money.update', delete: 'money.delete' },
      'users.users': { insert: 'users.manage', update: 'users.manage', delete: 'users.manage' },
      'settings.catalog': { insert: 'settings.manage', update: 'settings.manage', delete: 'settings.manage' },
      'settings.brand': { update: 'settings.manage' },
      'settings.logos': { update: 'settings.manage' },
      'settings.branches': { insert: 'branches.manage', update: 'branches.manage', delete: 'branches.manage' },
      'settings.stores': { insert: 'locations.manage', update: 'locations.manage', delete: 'locations.manage' },
      'settings.database': { delete: 'settings.database.delete' },
    };
    const legacy = aliases[module + '.' + tab]?.[action];
    return !!(legacy && this.can(legacy));
  },

  filterTabs(module, items) {
    return (items || []).filter((t) => this.canTab(module, t[0]));
  },

  resolveTab(module, items, requested, hashBase) {
    const tabs = this.filterTabs(module, items);
    if (!tabs.length) return { tabs, tab: null };
    if (requested && tabs.some((t) => t[0] === requested)) return { tabs, tab: requested };
    if (requested && hashBase) {
      location.hash = hashBase + tabs[0][0];
      return { tabs, tab: null, redirected: true };
    }
    return { tabs, tab: tabs[0][0] };
  },

  applyTheme() {
    let t = this.theme;
    if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    document.documentElement.setAttribute('data-bs-theme', t);
    const icon = document.getElementById('themeIcon');
    if (icon) icon.className = 'bi ' + (t === 'dark' ? 'bi-moon-stars' : 'bi-sun');
  },

  themeIcon() {
    let t = this.theme;
    if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return t === 'dark' ? 'bi-moon-stars' : 'bi-sun';
  },

  cycleTheme() {
    const order = ['light', 'dark', 'system'];
    this.theme = order[(order.indexOf(this.theme) + 1) % 3];
    localStorage.setItem('erp-theme', this.theme);
    this.applyTheme();
    const label = document.getElementById('themeLabel');
    if (label) label.textContent = 'Theme: ' + this.theme;
  },

  /**
   * Warn when the Bootstrap Icons stylesheet/webfont failed to load — the exact
   * failure that makes every icon blank (no CSS) or a tofu box (no font).
   * Also marks <html class="icons-missing">. Call ERP.checkIcons() in the
   * browser console to inspect the result at any time.
   */
  async checkIcons() {
    const health = await UI.iconHealth();
    if (!health.ok) {
      console.warn('[icons] Bootstrap Icons did not load — icons will be blank or boxes.', health);
    }
    return health;
  },

  async boot() {
    this.applyTheme();
    document.body.classList.toggle('sidebar-collapsed', this.sidebarCollapsed);
    this.checkIcons();
    if (window.UI?.installPrintShortcut) UI.installPrintShortcut();
    if (window.UI?.installNumericFieldBehavior) UI.installNumericFieldBehavior();
    window.addEventListener('hashchange', () => this.route());
    if (!this._docBound) {
      this._docBound = true;
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#globalSearch') && !e.target.closest('#searchResults')) {
          document.getElementById('searchResults')?.classList.add('d-none');
        }
      });
    }
    if (!location.hash) location.hash = '#/dashboard';
    await this.loadBranding();
    window.AcctLang?.init?.();
    try {
      const me = await AppAPI.get('/auth/me');
      this.onAuth(me.data);
    } catch {
      const routeName = (location.hash || '').replace('#/', '').split(/[/?#]/)[0];
      if (routeName === 'v') {
        await this.openPublicDoc();
        return;
      }
      this.renderLogin();
    }
  },

  /** QR / public link: sales invoice without login (#/v/si/{id}?v=token). */
  async openPublicDoc() {
    // Public document replaces the whole body: kill any pending page render.
    this._pageSeq += 1;
    const hash = (location.hash || '#/').replace('#', '');
    const pathPart = hash.split('?')[0];
    const parts = pathPart.split('/').filter(Boolean);
    const routeParts = parts.slice(1);
    DT.destroyAll();
    document.body.className = '';
    document.body.classList.remove('sidebar-collapsed', 'pos-mode', 'modal-open', 'erp-a4-open');
    if (!document.getElementById('page')) {
      document.body.innerHTML = '<main id="page" class="public-doc-page"></main>';
    }
    const page = document.getElementById('page');
    if (!page) return;
    page.innerHTML = UI.loading();
    try {
      if (Pages.v) await Pages.v(routeParts);
      else page.innerHTML = UI.empty('Unavailable', 'Public document view is not loaded.');
    } catch (err) {
      page.innerHTML = UI.alertHtml(UI.errorHtml(err), 'danger');
    }
  },

  isLegacyBrand(name) {
    const v = String(name || '').trim();
    if (!v) return false;
    if (/horizon\s*erp/i.test(v)) return true;
    return /^horizon(\s+trading(\s+co\.?(mpany)?)?)?(\s+ltd)?$/i.test(v);
  },

  brandName() {
    const b = this.branding || this.session?.branding || {};
    const co = this.session?.company || {};
    const picks = [b.system_name, b.system_short_name, b.legal_name, co.name, co.legal_name];
    for (const n of picks) {
      const s = String(n || '').trim();
      if (s && !this.isLegacyBrand(s)) return s;
    }
    return 'Company';
  },

  brandShort() {
    const b = this.branding || this.session?.branding || {};
    const s = String(b.system_short_name || '').trim();
    if (s && !this.isLegacyBrand(s)) return s;
    return this.brandName();
  },

  defaultBranding() {
    return {
      system_name: '',
      system_short_name: '',
      login_subtitle: 'Sign in to access the inventory workspace',
      footer_text: '',
      logo_url: '',
      icon_logo_url: '',
      favicon_url: '',
      invoice_logo_url: '',
      phone_2: '',
    };
  },

  async loadBranding() {
    try {
      const res = await AppAPI.get('/branding');
      this.branding = res.data || this.defaultBranding();
    } catch {
      this.branding = this.defaultBranding();
    }
    this.applyBranding();
    return this.branding;
  },

  applyBranding() {
    document.title = this.brandName();
    this.setFavicon(this.assetUrl('favicon'));
    const wrap = document.querySelector('.sidebar .brand');
    if (wrap) {
      const current = wrap.querySelector('.brand-logo, .brand-mark');
      const next = document.createElement('div');
      next.innerHTML = this.brandMark('sm');
      const node = next.firstElementChild;
      if (current && node) current.replaceWith(node);
      else if (node && !current) wrap.appendChild(node);
    }
    const loginBrand = document.querySelector('.login-brand');
    if (loginBrand) {
      const current = loginBrand.querySelector('.brand-logo, .brand-mark');
      const next = document.createElement('div');
      next.innerHTML = this.brandMark('', 'login');
      const node = next.firstElementChild;
      if (current && node) current.replaceWith(node);
      const nameEl = loginBrand.querySelector('.login-brand-name');
      if (nameEl) nameEl.textContent = this.brandShort();
    }
  },

  assetUrl(kind = 'main') {
    const b = this.branding || this.session?.branding || this.defaultBranding();
    const chain = {
      main: [b.logo_url, b.icon_logo_url, b.invoice_logo_url, b.favicon_url],
      login: [b.icon_logo_url, b.favicon_url, b.logo_url],
      icon: [b.icon_logo_url, b.favicon_url, b.logo_url],
      favicon: [b.favicon_url, b.icon_logo_url, b.logo_url],
      invoice: [b.invoice_logo_url, b.logo_url, b.icon_logo_url],
    };
    const rel = (chain[kind] || chain.main).find(Boolean) || '';
    return rel ? AppAPI.base + rel : '';
  },

  setFavicon(url) {
    let link = document.getElementById('appFavicon');
    if (!link) {
      link = document.createElement('link');
      link.id = 'appFavicon';
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    if (url) link.href = url;
    let touch = document.getElementById('appTouchIcon');
    if (!touch) {
      touch = document.createElement('link');
      touch.id = 'appTouchIcon';
      touch.rel = 'apple-touch-icon';
      document.head.appendChild(touch);
    }
    const icon = this.assetUrl('icon');
    if (icon) touch.href = icon;
    this.initPwa();
  },

  initPwa() {
    if (window.ERP?.Pwa) ERP.Pwa.boot(this);
  },

  isPwaStandalone() {
    return ERP.Pwa?.isStandalone?.() || window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  },

  syncPwaBar(fromPrompt) {
    ERP.Pwa?.syncBar?.(!!fromPrompt);
  },

  showPwaBar(mode) {
    ERP.Pwa?.show?.(mode);
  },

  hidePwaBar() {
    ERP.Pwa?.hide?.();
  },

  brandMark(size = '', prefer = '') {
    const collapsed = document.body.classList.contains('sidebar-collapsed');
    let kind = 'main';
    if (prefer === 'login') kind = 'login';
    else if (prefer === 'icon') kind = 'icon';
    else if (size === 'sm' && collapsed) kind = 'icon';
    const url = this.assetUrl(kind);
    const letter = String(this.brandShort() || 'C').trim().charAt(0).toUpperCase() || 'C';
    if (!url) {
      return `<div class="brand-mark ${size}">${UI.esc(letter)}</div>`;
    }
    return `<img class="brand-logo ${size}" src="${UI.esc(url)}" alt="${UI.esc(this.brandName())}" onerror="ERP.logoFallback(this,'${UI.esc(letter)}','${UI.esc(size)}')">`;
  },

  logoFallback(el, letter, size) {
    if (!el) return;
    const d = document.createElement('div');
    d.className = 'brand-mark ' + (size || '');
    d.textContent = letter || 'C';
    el.replaceWith(d);
  },

  onAuth(data) {
    this.session = data;
    if (data.branding) this.branding = data.branding;
    this.applyBranding();
    AppAPI.setCsrf(data.csrf);
    sessionStorage.setItem('erp_session', JSON.stringify({ user: data.user }));
    this.renderShell();
    this.syncPwaBar(true);
    this.route();
    this.refreshNotifs();
    this.startRealtime();
  },

  /**
   * Start the shared change poller. This replaces the old per-tab 60s
   * notification interval: GET /sync/changes already carries the unread count,
   * so a single poll now drives every page's auto-refresh *and* the alert badge.
   */
  startRealtime() {
    if (!window.Realtime) return;
    // Subscribe once per session — the badge and the dropdown share the handler.
    if (!this._notifOff) {
      this._notifOff = Realtime.on('alerts', () => this.refreshNotifsDebounced());
    }
    // Pages whose body is a single API payload and own no DataTable (see _livePages).
    if (!this._pageOff) this._pageOff = Realtime.on('*', (topics) => this._refreshLivePage(topics));
    Realtime.start();
    console.info(`[realtime] ${Realtime.transport === 'sse' ? 'SSE stream' : 'polling every ' + Realtime.base + 'ms'} — inspect with ERP.realtime()`);
  },

  /**
   * The topbar pill is the user's window into the sync bus: it shows whether the
   * tab is Live (pushed), Polling, Reconnecting or Offline, and clicking it
   * re-establishes the connection (handy after a laptop wakes up).
   */
  bindRealtimeStatus() {
    const dot = document.getElementById('rtStatus');
    if (!dot || !window.Realtime) return;
    if (!this._statusOff) {
      this._statusOff = Realtime.onStatus(() => this.paintRealtimeStatus());
    } else {
      this.paintRealtimeStatus();
    }
  },

  paintRealtimeStatus() {
    const dot = document.getElementById('rtStatus');
    if (!dot || !window.Realtime) return;
    const state = Realtime.state;
    const label = {
      live: 'Live',
      polling: 'Polling',
      connecting: 'Connecting',
      reconnecting: 'Reconnecting',
      offline: 'Offline',
      paused: 'Paused',
      stopped: 'Off',
    }[state] || state;
    dot.dataset.state = state;
    dot.className = 'user-rt-dot rt-' + ({
      live: 'success',
      polling: 'info',
      connecting: 'warning',
      reconnecting: 'warning',
      offline: 'danger',
      paused: 'muted',
      stopped: 'danger',
    }[state] || 'muted');
    dot.title = `Real-time sync: ${label}`
      + (Realtime.cursor !== null ? ` · cursor ${Realtime.cursor}` : '')
      + (Realtime.subs.length ? ` · ${Realtime.subs.length} subscribers` : '');
    dot.setAttribute('aria-label', `Real-time sync: ${label}`);
  },

  /**
   * Routes that rebuild themselves from one API call and so have no DataTable to
   * register (DT-driven lists refresh on their own). Add an entry to make a page
   * live: `{ dashboard: '*' }` means "re-render on anything".
   */
  _livePages: {
    dashboard: 'sales purchasing inventory accounting payment money clinic catalog',
    import: 'catalog inventory',
  },
  _livePageTimer: null,

  /** Re-render the current page when a topic it cares about changed. */
  _refreshLivePage(topics) {
    const cur = this._current;
    const want = cur && this._livePages[cur.name];
    if (!want || this._rerendering || !this.session) return;
    const hit = want === '*' || topics.includes('*')
      || String(want).split(/[\s,]+/).some((t) => topics.includes(t));
    if (!hit) return;
    const pageName = cur.name;
    const parts = cur.parts;
    clearTimeout(this._livePageTimer);
    this._livePageTimer = setTimeout(() => {
      if (this._current?.name !== pageName || this._rerendering) return;
      const loader = Pages[pageName];
      if (typeof loader !== 'function') return;
      this._rerendering = true;
      Promise.resolve(loader(parts))
        .catch(() => { /* keep the previous render on failure */ })
        .finally(() => { this._rerendering = false; });
    }, 1400);
  },

  /** Poller diagnostics (feed + registered tables) — call `ERP.realtime()` in devtools. */
  realtime() {
    return {
      page: this._current?.name || null,
      livePage: this._current ? this._livePages[this._current.name] || null : null,
      feed: window.Realtime?.status?.() || null,
      tables: DT.liveStatus(),
    };
  },

  /**
   * Token for the page currently on screen. Capture it before awaiting, then
   * pass it back to isActiveRoute()/setPageHtml() after the await: if the user
   * navigated (or the shell was rebuilt) in between, the token no longer
   * matches and the stale handler must not touch the DOM.
   */
  pageToken() {
    return this._pageSeq;
  },

  /** Is the token still the mounted page? Internal — also verifies #page exists. */
  _pageMounted(token) {
    if (token !== undefined && token !== null && Number(token) !== this._pageSeq) return false;
    const page = document.getElementById('page');
    return !!page && page.getAttribute('data-page-token') === String(this._pageSeq);
  },

  /** Stamp the live #page with the current token (called by the router). */
  markPageMounted() {
    const page = document.getElementById('page');
    if (!page) return null;
    page.setAttribute('data-page-token', String(this._pageSeq));
    return page;
  },

  /** Route still mounted — use before async handlers touch #page. */
  isActiveRoute(name, token) {
    if (this._current?.name !== name) return false;
    return this._pageMounted(token);
  },

  /** Set #page HTML only if the route is still active (avoids null innerHTML races). */
  setPageHtml(html, routeName, token) {
    if (routeName && this._current?.name !== routeName) return false;
    if (!this._pageMounted(token)) return false;
    document.getElementById('page').innerHTML = html;
    return true;
  },

  clearAuthLocal() {
    this.session = null;
    if (this._notifOff) {
      try { this._notifOff(); } catch { /* ignore */ }
      this._notifOff = null;
    }
    if (this._pageOff) {
      try { this._pageOff(); } catch { /* ignore */ }
      this._pageOff = null;
    }
    if (this._statusOff) {
      try { this._statusOff(); } catch { /* ignore */ }
      this._statusOff = null;
    }
    window.RealtimeSync?.clearContext?.();
    window.Realtime?.stop();
    sessionStorage.removeItem('erp_session');
    sessionStorage.removeItem('csrf');
    AppAPI.setCsrf('');
    try { window.Swal?.close(); } catch { /* ignore */ }
    document.querySelectorAll('.modal-backdrop, .swal2-container').forEach((el) => el.remove());
    document.body.classList.remove('modal-open', 'swal2-shown', 'swal2-height-auto');
    document.body.style.removeProperty('padding-right');
    document.body.style.removeProperty('overflow');
  },

  /** Wipe session and show login; replace history so Back cannot reopen the app. */
  forceLogin() {
    this.clearAuthLocal();
    DT.destroyAll();
    const loginUrl = location.pathname + location.search + '#/login';
    if (location.hash !== '#/login') {
      history.replaceState(null, '', loginUrl);
    }
    this.renderLogin();
  },

  async doLogout() {
    try {
      await AppAPI.post('/auth/logout', {}, { skipAuth: true });
    } catch { /* already signed out on server */ }
    this.forceLogin();
  },

  showLoginAlert(err) {
    const box = document.getElementById('loginAlert');
    if (!box) { UI.error(err); return; }
    box.classList.remove('d-none');
    box.innerHTML = `${UI.alertIcon('danger')}<div>${UI.errorHtml(err)}</div>`;
  },

  showLoginSuccess(message) {
    const box = document.getElementById('loginAlert');
    if (!box) return;
    box.classList.remove('d-none', 'alert-danger');
    box.classList.add('alert-success');
    box.innerHTML = `${UI.alertIcon('success')}<div>${UI.esc(message)}</div>`;
  },

  renderLogin(view = 'login') {
    // No #page in the login screen: anything still loading for the app is stale.
    this._pageSeq += 1;
    DT.destroyAll();
    const resetEmail = sessionStorage.getItem('erp_reset_email') || '';
    const b = this.branding || this.defaultBranding();
    const titles = {
      forgot: ['Forgot password', 'Enter the email registered on your user account'],
      code: ['Enter the code', 'We sent a 6-digit code to ' + resetEmail],
      newpass: ['New password', 'Choose a new password for ' + resetEmail],
    };
    const step = titles[view];
    let body = '';
    if (view === 'forgot') {
      body = `
        <form id="forgotForm">
          <label class="form-label">Email</label>
          <div class="login-input">
            <i class="bi bi-envelope"></i>
            <input class="form-control" name="email" type="email" value="${UI.esc(resetEmail)}" placeholder="Registered email" required autocomplete="email">
          </div>
          <button class="btn btn-primary w-100 login-btn" type="submit">Send reset code</button>
          <button class="btn btn-light w-100 mt-2" type="button" id="backLogin">
            <i class="bi bi-arrow-left me-1"></i>Back to sign in
          </button>
        </form>`;
    } else if (view === 'code') {
      body = `
        <form id="codeForm">
          <label class="form-label">Verification code</label>
          <div class="login-input login-input-code">
            <i class="bi bi-shield-lock"></i>
            <input class="form-control" name="code" inputmode="numeric" maxlength="6" placeholder="000000" required autocomplete="one-time-code">
          </div>
          <button class="btn btn-primary w-100 login-btn" type="submit">Verify code</button>
          <button class="btn btn-light w-100 mt-2" type="button" id="resendCode">Resend code</button>
          <button class="btn btn-light w-100 mt-2" type="button" id="backForgot">
            <i class="bi bi-arrow-left me-1"></i>Use another email
          </button>
        </form>`;
    } else if (view === 'newpass') {
      body = `
        <form id="newPassForm">
          <label class="form-label">New password</label>
          <div class="login-input">
            <i class="bi bi-lock"></i>
            <input class="form-control" name="new_password" type="password" placeholder="Min 6 characters" required minlength="6" autocomplete="new-password">
          </div>
          <label class="form-label">Confirm password</label>
          <div class="login-input">
            <i class="bi bi-shield-lock"></i>
            <input class="form-control" name="confirm_password" type="password" placeholder="Confirm new password" required minlength="6" autocomplete="new-password">
          </div>
          <button class="btn btn-primary w-100 login-btn" type="submit">Save new password</button>
          <button class="btn btn-light w-100 mt-2" type="button" id="backCode">
            <i class="bi bi-arrow-left me-1"></i>Back to code
          </button>
        </form>`;
    } else {
      body = `
        <form id="loginForm">
          <label class="form-label">Username</label>
          <div class="login-input">
            <i class="bi bi-person"></i>
            <input class="form-control" name="username" placeholder="Username" required autocomplete="username">
          </div>
          <label class="form-label">Password</label>
          <div class="login-input login-input-password">
            <i class="bi bi-lock"></i>
            <input class="form-control" id="loginPassword" name="password" type="password" placeholder="Password" required autocomplete="current-password">
            <button class="login-eye" type="button" id="togglePw" aria-label="Show password"><i class="bi bi-eye"></i></button>
          </div>
          <div class="login-forgot-row">
            <a class="login-forgot" href="#" id="forgotLink">Forgot password?</a>
          </div>
          <button class="btn btn-primary w-100 login-btn" type="submit">Login</button>
        </form>`;
    }
    document.getElementById('app').innerHTML = `
      <div class="login-wrap">
        <div class="login-lines" aria-hidden="true"></div>
        <div class="login-card">
          <div class="login-brand">
            ${this.brandMark('', 'login')}
          </div>
          <h1 class="login-title">${step ? UI.esc(step[0]) : 'Welcome back'}</h1>
          <p class="login-sub">${step ? UI.esc(step[1]) : UI.esc(b.login_subtitle || 'Sign in to access the inventory workspace')}</p>
          <div id="loginAlert" class="alert alert-danger d-flex align-items-center d-none login-alert" role="alert"></div>
          ${body}
          <div class="login-foot">${UI.esc(b.footer_text && !this.isLegacyBrand(b.footer_text) ? b.footer_text : '')}</div>
        </div>
      </div>`;
    this.applyTheme();
    this.applyBranding();
    this.syncPwaBar(false);
    document.getElementById('backLogin')?.addEventListener('click', () => this.renderLogin('login'));
    document.getElementById('backForgot')?.addEventListener('click', () => this.renderLogin('forgot'));
    document.getElementById('backCode')?.addEventListener('click', () => this.renderLogin('code'));
    document.getElementById('forgotLink')?.addEventListener('click', (e) => { e.preventDefault(); this.renderLogin('forgot'); });
    document.getElementById('togglePw')?.addEventListener('click', () => {
      const input = document.getElementById('loginPassword');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      document.querySelector('#togglePw i').className = 'bi ' + (show ? 'bi-eye-slash' : 'bi-eye');
    });
    document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          const res = await AppAPI.post('/auth/login', { username: fd.get('username'), password: fd.get('password') });
          this.onAuth(res.data);
          history.replaceState(null, '', location.pathname + location.search + '#/dashboard');
          this.route();
        }, { silent: true });
      } catch (err) { this.showLoginAlert(err); }
    });
    document.getElementById('forgotForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = String(new FormData(e.target).get('email') || '').trim();
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          await AppAPI.post('/auth/forgot-password', { email });
        }, { silent: true });
        sessionStorage.setItem('erp_reset_email', email);
        this.renderLogin('code');
        this.showLoginSuccess('Check your inbox for the 6-digit code.');
      } catch (err) { this.showLoginAlert(err); }
    });
    document.getElementById('resendCode')?.addEventListener('click', async (e) => {
      const email = sessionStorage.getItem('erp_reset_email') || '';
      if (!email) { this.renderLogin('forgot'); return; }
      try {
        await UI.withBusy(e.currentTarget, async () => {
          await AppAPI.post('/auth/forgot-password', { email });
        }, { silent: true });
        this.showLoginSuccess('A new code was sent.');
      } catch (err) { this.showLoginAlert(err); }
    });
    document.getElementById('codeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = String(new FormData(e.target).get('code') || '').replace(/\D+/g, '');
      const email = sessionStorage.getItem('erp_reset_email') || '';
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          await AppAPI.post('/auth/verify-reset', { email, code });
        }, { silent: true });
        sessionStorage.setItem('erp_reset_code', code);
        this.renderLogin('newpass');
      } catch (err) { this.showLoginAlert(err); }
    });
    document.getElementById('newPassForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = e.target.querySelector('[type=submit]');
      try {
        await UI.withBusy(btn, async () => {
          await AppAPI.post('/auth/reset-password', {
            email: sessionStorage.getItem('erp_reset_email') || '',
            code: sessionStorage.getItem('erp_reset_code') || '',
            new_password: fd.get('new_password'),
            confirm_password: fd.get('confirm_password'),
          });
        }, { silent: true });
        sessionStorage.removeItem('erp_reset_email');
        sessionStorage.removeItem('erp_reset_code');
        this.renderLogin('login');
        this.showLoginSuccess('Password updated. You can sign in now.');
      } catch (err) { this.showLoginAlert(err); }
    });
  },

  nav() {
    const items = [
      ['#/dashboard', 'speedometer2', 'Dashboard', 'dashboard.view'],
      ['#/patients', 'person-vcard', 'Patients', 'patients.view'],
      ['#/doctors', 'clipboard-pulse', 'Doctors', 'doctors.view'],
      ['#/appointments', 'calendar-check', 'Appointments', 'appointments.view'],
      ['#/visits', 'heart-pulse', 'Visits', 'visits.view'],
      ['#/prescriptions', 'prescription', 'Prescriptions', 'prescriptions.view'],
      ['#/pharmacy', 'capsule', 'Pharmacy', 'pharmacy.view'],
      ['#/laboratory/orders', 'thermometer', 'Laboratory', 'laborders.view'],
      ['#/products', 'tags', 'Products', 'products.view'],
      ['#/inventory', 'box-seam', 'Inventory', 'inventory.view'],
      ['#/purchases', 'bag-check', 'Purchasing', 'purchases.view'],
      ['#/sales', 'receipt', 'Sales', 'sales.view'],
      ['#/pos', 'shop', 'POS', 'pos.use'],
      ['#/reports/daily_closing', 'calendar-check', 'Daily report', 'daily_report.view'],
      ['#/accounting', 'journal-text', 'Accounting', 'accounting.view'],
      ['#/reconciliation', 'shield-check', 'Reconciliation', 'reconciliation.view'],
      ['#/cashClosing', 'cash-coin', 'Cash closing', 'cash_closing.view'],
      ['#/money', 'safe2', 'Cash & bank', 'money.view'],
      ['#/customers', 'people', 'Customers', 'customers.view'],
      ['#/suppliers', 'truck', 'Suppliers', 'suppliers.view'],
      ['#/employees', 'person-badge', 'Employees', 'employees.view'],
      ['#/users', 'person-gear', 'Users', 'users.manage'],
      ['#/import', 'upload', 'Data import', 'settings.manage'],
      ['#/statements', 'journal-richtext', 'Statements', 'statements.view'],
      ['#/reports', 'graph-up', 'Reports', 'reports.view'],
      ['#/notifications', 'bell', 'Alerts', 'notifications.view'],
      ['#/settings', 'gear', 'Settings', 'settings.manage'],
    ];
    return items.filter((i) => {
      if (i[0] === '#/medicines') return false;
      if (i[0] === '#/reports/daily_closing') {
        return this.can('daily_report.view')
          || this.canReport('daily_closing', 'overview')
          || this.can('reports.view')
          || this.can('pos.use');
      }
      if (i[0] === '#/statements') {
        return this.can('statements.view');
      }
      if (i[0] === '#/reconciliation') {
        return this.can('reconciliation.view');
      }
      if (i[0] === '#/cashClosing') {
        return this.can('cash_closing.view');
      }
      return this.can(i[3]);
    }).map((i) =>
      `<a href="${i[0]}" data-nav="${i[0]}"><i class="bi bi-${i[1]}"></i><span>${i[2]}</span></a>`
    ).join('');
  },

  closeMobileNav() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sbBackdrop')?.classList.remove('show');
    document.body.classList.remove('nav-open');
  },

  bindShell() {
    const toggle = document.getElementById('sbToggle');
    toggle.onclick = () => {
      if (window.innerWidth <= 992) {
        const sidebar = document.getElementById('sidebar');
        sidebar.classList.toggle('open');
        document.getElementById('sbBackdrop').classList.toggle('show');
        document.body.classList.toggle('nav-open', sidebar.classList.contains('open'));
      } else {
        this.sidebarCollapsed = !this.sidebarCollapsed;
        localStorage.setItem('erp-sidebar', this.sidebarCollapsed ? '1' : '0');
        document.body.classList.toggle('sidebar-collapsed', this.sidebarCollapsed);
        this.applyBranding();
      }
    };
    document.getElementById('sbBackdrop').onclick = () => this.closeMobileNav();
    document.getElementById('sidebar').addEventListener('click', (e) => {
      if (e.target.closest('a') && window.innerWidth <= 992) this.closeMobileNav();
    });
    if (!this._navResizeBound) {
      this._navResizeBound = true;
      window.addEventListener('resize', () => {
        if (window.innerWidth > 992) this.closeMobileNav();
      });
    }
    document.getElementById('userCtxPicker')?.addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('logoutBtn').onclick = async (e) => {
      e.preventDefault();
      if (!await UI.confirm('Sign out of ' + this.brandName() + '?', 'Log out', { confirmText: 'Log out', danger: true, icon: 'question' })) return;
      await this.doLogout();
    };
    document.getElementById('themeBtn').onclick = (e) => { e.preventDefault(); this.cycleTheme(); };
    document.getElementById('themeQuick').onclick = () => this.cycleTheme();
    UI.initTooltips(document.querySelector('.topbar'));
    document.getElementById('ctxBranch')?.addEventListener('change', async (e) => {
      const bid = e.target.value;
      const loc = this.defaultStore(bid);
      const lid = loc?.id || this.session.context.location_id;
      try {
        const res = await AppAPI.post('/auth/context', { branch_id: bid, location_id: lid });
        this.session = res.data;
        AppAPI.setCsrf(res.data.csrf);
        this.fillStoreOptions(bid);
        this.refreshNotifs();
        this.route();
      } catch (err) { UI.error(err); }
    });
    document.getElementById('ctxStore')?.addEventListener('change', async (e) => {
      try {
        const res = await AppAPI.post('/auth/context', { location_id: e.target.value });
        this.session = res.data;
        AppAPI.setCsrf(res.data.csrf);
        this.refreshNotifs();
        this.route();
      } catch (err) { UI.error(err); }
    });
    document.getElementById('rtReconnect')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!window.Realtime) return;
      Realtime.reconnect();
      UI.toast('Reconnecting real-time sync…');
      setTimeout(() => this.paintRealtimeStatus(), 900);
    });
    document.getElementById('notifBtn')?.addEventListener('show.bs.dropdown', () => this.refreshNotifs());
    this.bindRealtimeStatus();
    const gs = document.getElementById('globalSearch');
    let t;
    gs.oninput = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const q = gs.value.trim();
        const box = document.getElementById('searchResults');
        if (q.length < 2) { box.classList.add('d-none'); return; }
        try {
          const res = await AppAPI.get('/search?q=' + encodeURIComponent(q));
          const d = res.data;
          const searchLabels = { products: 'products', customers: 'patients', suppliers: 'suppliers', invoices: 'invoices' };
          box.innerHTML = ['products', 'customers', 'suppliers', 'invoices'].map((k) => {
            const rows = d[k] || [];
            if (!rows.length) return '';
            return `<div class="small text-muted mt-1 px-2">${searchLabels[k] || k}</div>` + rows.map((r) =>
              `<a class="d-block" href="#/${k === 'invoices' ? 'sales/invoices/' + r.id : k === 'products' ? 'products/' + r.id : k + '/' + r.id}">${UI.esc(r.name || r.invoice_no || r.code)}</a>`
            ).join('');
          }).join('') || '<div class="text-muted p-2">No matches</div>';
          box.classList.remove('d-none');
        } catch (err) {
          box.innerHTML = `<div class="text-muted p-2">${UI.esc(UI.cleanMessage(err.message))}</div>`;
          box.classList.remove('d-none');
        }
      }, 250);
    };
  },

  isHeadOffice(branchId) {
    const branch = (this.session.branches || []).find((b) => String(b.id) === String(branchId));
    return !!(branch && (branch.is_head_office == 1 || branch.is_head_office === true));
  },
  storesFor(branchId) {
    const locations = this.session.locations || [];
    if (this.isHeadOffice(branchId)) return locations;
    return locations.filter((l) => String(l.branch_id) === String(branchId));
  },
  defaultStore(branchId) {
    const locs = this.storesFor(branchId);
    return locs.find((l) => l.is_default == 1 || l.is_default === true) || locs[0] || null;
  },
  fillStoreOptions(branchId) {
    const store = document.getElementById('ctxStore');
    if (!store) return;
    const ctx = this.session.context || {};
    const lid = ctx.location_id;
    store.innerHTML = this.storesFor(branchId || ctx.branch_id).map((l) =>
      `<option value="${l.id}" ${String(l.id) === String(lid) ? 'selected' : ''}>${UI.esc(l.name)}</option>`
    ).join('');
  },

  renderShell() {
    // The shell owns #page: rebuilding it invalidates every in-flight page load.
    this._pageSeq += 1;
    const u = this.session.user;
    const branches = this.session.branches || [];
    const ctx = this.session.context || {};
    const ctxPickers = (!this.isSingleSite() && branches.length) ? `
              <li class="px-3 py-2 user-ctx-menu">
                <div class="user-ctx-picker" id="userCtxPicker">
                  <label class="form-label mb-1" for="ctxBranch">Branch</label>
                  <select class="form-select form-select-sm mb-2" id="ctxBranch">${
                    branches.map((b) => `<option value="${b.id}" ${String(b.id) === String(ctx.branch_id) ? 'selected' : ''}>${UI.esc(b.name)}</option>`).join('')
                  }</select>
                  <label class="form-label mb-1" for="ctxStore">Store</label>
                  <select class="form-select form-select-sm" id="ctxStore">${
                    this.storesFor(ctx.branch_id).map((l) => `<option value="${l.id}" ${String(l.id) === String(ctx.location_id) ? 'selected' : ''}>${UI.esc(l.name)}</option>`).join('')
                  }</select>
                </div>
              </li>
              <li><hr class="dropdown-divider"></li>` : '';
    document.getElementById('app').innerHTML = `
      <div class="app-shell">
        <div class="sidebar-backdrop" id="sbBackdrop"></div>
        <aside class="sidebar" id="sidebar">
          <a class="brand" href="#/dashboard">${this.brandMark('sm')}</a>
          <div class="nav-section">Menu</div>
          <nav id="sideNav">${this.nav()}</nav>
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="btn-icon topbar-menu-btn" id="sbToggle" type="button" title="Toggle menu" aria-label="Toggle menu"><i class="bi bi-list"></i></button>
            <div class="topbar-search">
              <i class="bi bi-search"></i>
              <input class="form-control search-input" id="globalSearch" placeholder="Search products, patients, invoices…">
              <div id="searchResults" class="search-results d-none"></div>
            </div>
            <div class="topbar-actions">
              <button class="btn-icon" id="themeQuick" type="button" title="Toggle theme"><i id="themeIcon" class="bi ${this.themeIcon()}"></i></button>
              <div class="dropdown">
                <button class="btn-icon notif-btn" id="notifBtn" type="button" data-bs-toggle="dropdown" aria-expanded="false" title="Notifications">
                  <i class="bi bi-bell"></i>
                  <span class="notif-badge d-none" id="notifCount">0</span>
                </button>
                <div class="dropdown-menu dropdown-menu-end notif-menu">
                  <div class="notif-menu-head">
                    <strong>Notifications</strong>
                    <span class="text-muted" id="notifHeadCount">0 new</span>
                  </div>
                  <div id="notifPreview" class="notif-preview"></div>
                  <a class="notif-viewall" href="#/notifications">View all notifications</a>
                </div>
              </div>
              <div class="dropdown">
                <button class="user-chip" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                  <span class="user-avatar-wrap">
                    ${UI.userAvatar(u)}
                    <span class="user-rt-dot rt-muted" id="rtStatus" role="status" aria-live="polite" title="Real-time sync"></span>
                  </span>
                  <span class="user-meta">
                    <span class="uname">${UI.esc(u.full_name)}</span>
                    <span class="urole">${UI.esc(this.session.roles?.[0]?.name || u.username || '')}</span>
                  </span>
                  <i class="bi bi-chevron-down user-caret"></i>
                </button>
                <ul class="dropdown-menu dropdown-menu-end user-menu">
                  <li><h6 class="dropdown-header">${UI.esc(this.session.company?.name || '')}</h6></li>
                  ${ctxPickers}
                  <li><a class="dropdown-item" href="#/profile"><i class="bi bi-person-circle me-2"></i>Profile</a></li>
                  <li><a class="dropdown-item" href="#" id="rtReconnect"><i class="bi bi-arrow-repeat me-2"></i>Reconnect live sync</a></li>
                  <li><a class="dropdown-item" href="#" id="themeBtn"><i class="bi bi-palette me-2"></i><span id="themeLabel">Theme: ${this.theme}</span></a></li>
                  <li><hr class="dropdown-divider"></li>
                  <li><a class="dropdown-item" href="#" id="logoutBtn"><i class="bi bi-box-arrow-right me-2"></i>Logout</a></li>
                </ul>
              </div>
            </div>
          </header>
          <div id="erpAlerts" class="erp-alerts" aria-live="polite" aria-atomic="true"></div>
          <div class="page" id="page">${UI.loading()}</div>
        </div>
      </div>`;
    this.applyTheme();
    this.bindShell();
    // Fresh (empty) #page: stamp it so loads started under an older token bail out.
    this.markPageMounted();
  },

  paintNotifBadge(n) {
    const count = Number(n);
    if (!Number.isFinite(count)) return;
    const el = document.getElementById('notifCount');
    if (el) {
      el.textContent = count > 99 ? '99+' : count;
      el.classList.toggle('d-none', count === 0);
    }
    const head = document.getElementById('notifHeadCount');
    if (head) head.textContent = count + ' new';
  },

  refreshNotifsDebounced() {
    clearTimeout(this._notifDebounce);
    this._notifDebounce = setTimeout(() => this.refreshNotifs(), 800);
  },

  async refreshNotifs() {
    try {
      const res = await AppAPI.get('/notifications?unread=1&limit=8');
      const n = res.data.unread || 0;
      this.paintNotifBadge(n);
      const box = document.getElementById('notifPreview');
      if (box) {
        const items = res.data.items || [];
        box.innerHTML = items.length
          ? items.map((i) => this.notifRow(i, true)).join('')
          : '<div class="text-muted small px-3 py-3">No new alerts</div>';
        box.querySelectorAll('[data-n]').forEach((a) => {
          a.onclick = async (e) => {
            e.preventDefault();
            try { await AppAPI.post('/notifications/' + a.dataset.n + '/read', {}); } catch { /* ignore */ }
            location.hash = a.getAttribute('href');
            this.refreshNotifs();
          };
        });
      }
    } catch { /* ignore */ }
  },

  notifRow(i, compact = false) {
    const tone = i.tone || 'info';
    return `<a class="notif-item ${i.is_read == 1 ? 'is-read' : ''}" href="${UI.esc(i.href || '#/notifications')}" data-n="${i.id}">
      <span class="notif-ico tone-${tone}"><i class="bi bi-${UI.esc(i.icon || 'bell')}"></i></span>
      <span class="notif-body">
        <span class="notif-title">${UI.esc(i.title)}</span>
        <span class="notif-msg">${UI.esc(i.message || '')}</span>
        ${compact ? '' : `<span class="notif-time">${UI.dateTime(i.created_at || '')}</span>`}
      </span>
    </a>`;
  },

  async route() {
    // Anything still loading for the previous view is stale from this point on.
    this._pageSeq += 1;
    const hash = (location.hash || '#/dashboard').replace('#', '');
    const parts = hash.split('/').filter(Boolean);
    let name = parts[0] || 'dashboard';
    let partsRoute = parts.slice(1);
    if (name === 'medicines') {
      const tail = parts.slice(1).join('/');
      location.replace('#/products' + (tail ? '/' + tail : ''));
      return;
    }
    this._current = { name, hash, parts };

    if (name === 'v') {
      await this.openPublicDoc();
      return;
    }

    // Retired expiring-stock screen; pharmacy now has its own module.
    if (hash === '/inventory/expiring') {
      history.replaceState(null, '', location.pathname + location.search + '#/dashboard');
      return this.route();
    }

    // Login route / no session → always the login screen (Back cannot reopen the app shell)
    if (!this.session || name === 'login') {
      if (!this.session) {
        this.forceLogin();
        return;
      }
      history.replaceState(null, '', location.pathname + location.search + '#/dashboard');
      // fall through to dashboard after replace
      return this.route();
    }

    if (!document.getElementById('page')) this.renderShell();
    // renderShell() may have rebuilt the shell (and bumped the token): stamp the
    // page we are about to fill and keep its token for every write below.
    const page = this.markPageMounted();
    const routeToken = this._pageSeq;
    if (!page) return;
    if (window.RealtimeSync?.clearContext) RealtimeSync.clearContext();
    DT.destroyAll();
    // Longest nav match wins (so #/reports/daily_closing does not activate plain Reports)
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.remove('active'));
    let best = null;
    let bestLen = -1;
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const nav = a.getAttribute('data-nav').replace('#', '');
      if (hash === nav || hash.startsWith(nav + '/')) {
        if (nav.length > bestLen) {
          bestLen = nav.length;
          best = a;
        }
      }
    });
    if (best) best.classList.add('active');
    if (Pages._posClock) { clearInterval(Pages._posClock); Pages._posClock = null; }
    // A pending whole-page live reload of the page we are leaving is now pointless.
    if (Pages._reloadTimer) { clearTimeout(Pages._reloadTimer); Pages._reloadTimer = null; }
    // Every page-scoped Realtime subscription dies with the page it belongs to.
    Pages.liveOff();
    // POS keeps its product grid live via Realtime; drop that subscription on the way out.
    if (Pages._posOff) { Pages._posOff(); Pages._posOff = null; }
    // Users holds a presence poll + subscription while its grid is mounted.
    if (Pages._usersPresenceTimer) { clearInterval(Pages._usersPresenceTimer); Pages._usersPresenceTimer = null; }
    if (Pages._usersPresenceOff) { Pages._usersPresenceOff(); Pages._usersPresenceOff = null; }
    if (Pages._usersDirtyHandler) {
      window.removeEventListener('beforeunload', Pages._usersDirtyHandler);
      Pages._usersDirtyHandler = null;
    }
    document.body.classList.toggle('pos-mode', name === 'pos');
    page.innerHTML = UI.loading();
    page.classList.remove('dash-view');
    try {
      let routeName = name;
      let routeParts = partsRoute;
      if (name === 'customers' && routeParts[0] && Pages.patients) {
        try {
          const pr = await AppAPI.get('/patients?customer_id=' + encodeURIComponent(routeParts[0]) + '&per_page=1');
          // Still the same page? A fast second navigation must win.
          if (!this._pageMounted(routeToken)) return;
          const row = (pr.data?.rows || [])[0];
          if (row?.id) {
            location.replace('#/patients/' + row.id);
            return;
          }
        } catch { /* billing-only customer — stay on customer profile */ }
      }
      // Awaited above — bail out instead of painting into a newer page.
      if (!this._pageMounted(routeToken)) return;
      if (Pages[routeName]) await Pages[routeName](routeParts);
      if (!this._pageMounted(routeToken)) return;
      if (!Pages[routeName]) page.innerHTML = `<div class="card-soft p-4">${UI.empty('Unknown page', 'This route is not available.')}</div>`;
      UI.bindPage();
      if (window.Realtime && Realtime.cursor === null) Realtime.touch(900);
    } catch (err) {
      // The page was replaced while loading: never write this into the new view.
      if (!this._pageMounted(routeToken)) {
        console.warn('[route] stale page failed', name, err);
        return;
      }
      page.innerHTML = UI.alertHtml(UI.errorHtml(err), 'danger');
    }
  },
};

window.ERP = ERP;
document.addEventListener('DOMContentLoaded', () => ERP.boot());
