const UI = {
  /** Max decimal places for money/qty inputs (trade precision). */
  MONEY_DECIMALS: 5,
  QTY_DECIMALS: 5,
  WALK_IN_PATIENT: 'Walk-in customer',
  REGISTERED_PATIENT: 'Registered customer',
  isWalkInParty(row) {
    if (!row) return false;
    const code = String(row.code ?? row.customer_code ?? '').trim().toUpperCase();
    const name = String(row.name ?? row.customer_name ?? row.full_name ?? '').trim().toLowerCase();
    return code === 'WALK' || /^walk[\s-]?in\b/.test(name) || name === 'walk-in' || name === 'walk in';
  },
  /** Default billing account for counter sales (code WALK or name walk-in). */
  walkInCustomerId(rows) {
    const list = rows || [];
    const hit = list.find((r) => this.isWalkInParty(r));
    return hit?.id ?? hit?.customer_id ?? list[0]?.id ?? '';
  },
  patientDisplayName(row) {
    if (this.isWalkInParty(row)) return this.WALK_IN_PATIENT;
    const n = String(row?.full_name ?? row?.name ?? row?.customer_name ?? row?.party_name ?? '').trim();
    return n || this.REGISTERED_PATIENT;
  },
  patientPartyLink(customerId, name, code) {
    const row = { id: customerId, customer_id: customerId, name, code, customer_name: name };
    const label = this.patientDisplayName(row);
    if (!customerId) return this.esc(label);
    return this.nameLink('#/customers/' + customerId, label, 'bi-person-vcard');
  },
  money(n) {
    const x = Number(n);
    return (Number.isFinite(x) ? x : 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: this.MONEY_DECIMALS,
    });
  },
  parseNum(v, fallback = 0) {
    if (v == null || v === '') return Number.isFinite(Number(fallback)) ? Number(fallback) : 0;
    const x = Number(String(v).replace(/,/g, '').trim());
    return Number.isFinite(x) ? x : (Number.isFinite(Number(fallback)) ? Number(fallback) : 0);
  },
  /** Read a field for calculations (empty → sentinel/default, not zero unless intended). */
  readInputNumber(el, fallback = 0) {
    if (!el) return this.parseNum(fallback, 0);
    const raw = el.value;
    if (raw === '' || raw == null) {
      if (el.dataset.erpRestoreSentinel != null) return this.parseNum(el.dataset.erpRestoreSentinel, fallback);
      if (el.dataset.erpSentinel != null) return this.parseNum(el.dataset.erpSentinel, fallback);
      return this.parseNum(fallback, 0);
    }
    return this.parseNum(raw, fallback);
  },
  trimDecimalString(s, maxDec) {
    let t = String(s);
    if (!t.includes('.')) return t;
    t = t.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
    const parts = t.split('.');
    if (parts[1] && parts[1].length > maxDec) t = `${parts[0]}.${parts[1].slice(0, maxDec)}`;
    return t;
  },
  /** Money cell with subtle green (+) / red (−) background. Optional column key for in/out force. */
  moneyCell(n, key = '') {
    const x = Number(n);
    const num = Number.isFinite(x) ? x : 0;
    const k = String(key || '');
    const profitKey = /^(gross_profit|net_profit|profit|margin)$/i.test(k);
    const forceIn = !profitKey && /^(in|in_amount|cash_in|bank_in|in_total|inflow|qty_in|paid_sales|revenue)$/i.test(k);
    const forceOut = /^(out|out_amount|cash_out|bank_out|out_total|outflow|expense|expenses|cogs|item_cost|qty_out|returns|sales_returns)$/i.test(k);
    let cls = 'amt-zero';
    if (profitKey) {
      if (num > 0.0001) cls = 'amt-pos';
      else if (num < -0.0001) cls = 'amt-neg';
    } else if (forceOut && Math.abs(num) > 0.0001) cls = 'amt-neg';
    else if (forceIn && Math.abs(num) > 0.0001) cls = 'amt-pos';
    else if (num > 0.0001) cls = 'amt-pos';
    else if (num < -0.0001) cls = 'amt-neg';
    return `<span class="amt-pill ${cls}">${this.money(num)}</span>`;
  },
  moneyInput(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return '';
    return this.trimDecimalString(x.toFixed(this.MONEY_DECIMALS), this.MONEY_DECIMALS);
  },
  docRefValue(data = {}) {
    const raw = data.doc_reference ?? data.supplier_reference ?? '';
    return String(raw ?? '').trim();
  },
  docRefRequiredHere() {
    return typeof ERP !== 'undefined' && ERP.docRefRequired && ERP.docRefRequired();
  },
  docRefMissing(data = {}) {
    return this.docRefRequiredHere() && this.docRefValue(data) === '';
  },
  refCell(value) {
    const v = String(value ?? '').trim();
    if (!v) return '<span class="ref-chip is-muted">—</span>';
    return `<span class="ref-chip"><i class="bi bi-hash"></i>${this.esc(v)}</span>`;
  },
  docRefFieldHtml(value = '', opts = {}) {
    if (typeof ERP !== 'undefined' && ERP.docRefEnabled && !ERP.docRefEnabled()) return '';
    const req = typeof ERP !== 'undefined' && ERP.docRefRequired && ERP.docRefRequired();
    const label = opts.label || 'Reference';
    const ph = opts.placeholder || (req ? 'e.g. supplier invoice or cheque no.' : 'Optional — supplier PO, cheque no., etc.');
    return `<div class="${opts.colClass || 'col-md-4'}">
      <label class="form-label">${this.esc(label)}${req ? ' <span class="req-star">*</span>' : ''}</label>
      <input name="doc_reference" class="form-control" maxlength="80" placeholder="${this.esc(ph)}" value="${this.esc(value || '')}"${req ? ' required' : ''}>
    </div>`;
  },
  bindPasswordEyes(root = document) {
    (root || document).querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      if (btn.dataset.bound === '1') return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-toggle-pw'));
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        const icon = btn.querySelector('i');
        if (icon) icon.className = 'bi ' + (show ? 'bi-eye-slash' : 'bi-eye');
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
    });
  },
  /** Shrink large photos before avatar upload (max ~1200px / ~1.2MB JPEG). */
  async prepareAvatarFile(file, maxSide = 1200, maxBytes = 1200 * 1024) {
    if (!(file instanceof Blob)) return file;
    if (file.size <= maxBytes) return file;
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type || '')) return file;
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) return file;
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    let quality = 0.88;
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    while (blob && blob.size > maxBytes && quality > 0.5) {
      quality -= 0.08;
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    }
    if (!blob) return file;
    return new File([blob], (file.name || 'avatar').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  },
  isoDate(d = new Date()) {
    const x = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(x.getTime())) return '';
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  },
  isoDateLocal(d = new Date()) {
    return this.isoDate(d);
  },
  isoMonthStartLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  },
  /**
   * Bootstrap Icons health probe used by ERP.checkIcons(). A missing stylesheet
   * leaves the `bi-` prefix without a font family (blank icons); a missing font
   * keeps the family but renders a zero-width glyph (tofu boxes).
   */
  async iconHealth() {
    const probe = document.createElement('i');
    probe.className = 'bi bi-check-lg';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:-9999px;top:-9999px;font-size:32px;';
    document.body.appendChild(probe);
    const family = getComputedStyle(probe, '::before').fontFamily || '';
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    const ok = /bootstrap-icons/i.test(family) && width > 0;
    document.documentElement.classList.toggle('icons-missing', !ok);
    return { ok, family, width };
  },
  filterPatientLedgerByRange(ledger, from, to) {
    const list = Array.isArray(ledger) ? [...ledger] : [];
    list.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    return list.filter((r) => {
      const day = String(r.at || '').slice(0, 10);
      if (!day) return true;
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  },
  patientLedgerOpeningBalance(ledger, from) {
    if (!from) return 0;
    let last = 0;
    for (const r of ledger || []) {
      const day = String(r.at || '').slice(0, 10);
      if (day && day < from) last = Number(r.balance) || last;
    }
    return last;
  },
  /** Normalize API/display dates for `<input type="date">` (yyyy-mm-dd). */
  dateInputValue(v) {
    if (v == null || v === '') return '';
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    const x = new Date(s);
    return Number.isNaN(x.getTime()) ? '' : this.isoDate(x);
  },
  /**
   * Display dates as dd-mm-yyyy (system-wide).
   * Storage/API and <input type="date"> stay yyyy-mm-dd.
   * Pass { time: true } for dd-mm-yyyy HH:mm.
   */
  date(v, opts = {}) {
    if (v == null || v === '' || v === '—' || v === '-') return '—';
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?)?/);
    if (m) {
      const out = `${m[3]}-${m[2]}-${m[1]}`;
      return opts.time && m[4] ? `${out} ${m[4]}:${m[5]}` : out;
    }
    m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}):(\d{2})(?::\d{2})?)?/);
    if (m) {
      const out = `${m[1]}-${m[2]}-${m[3]}`;
      return opts.time && m[4] ? `${out} ${m[4]}:${m[5]}` : out;
    }
    const x = new Date(s);
    if (Number.isNaN(x.getTime())) return this.esc(s);
    const out = String(x.getDate()).padStart(2, '0') + '-'
      + String(x.getMonth() + 1).padStart(2, '0') + '-'
      + x.getFullYear();
    if (!opts.time) return out;
    return out + ' ' + String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
  },
  dateTime(v) {
    return this.date(v, { time: true });
  },
  ensureDateHelpers() {
    if (typeof this.date === 'function') return this;
    this.date = function date(v, opts = {}) {
      if (v == null || v === '' || v === '—' || v === '-') return '—';
      const s = String(v).trim();
      let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?)?/);
      if (m) {
        const out = `${m[3]}-${m[2]}-${m[1]}`;
        return opts.time && m[4] ? `${out} ${m[4]}:${m[5]}` : out;
      }
      m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}):(\d{2})(?::\d{2})?)?/);
      if (m) {
        const out = `${m[1]}-${m[2]}-${m[3]}`;
        return opts.time && m[4] ? `${out} ${m[4]}:${m[5]}` : out;
      }
      return String(v);
    };
    this.dateTime = function dateTime(v) { return this.date(v, { time: true }); };
    return this;
  },
  plusDays(n, from = new Date()) {
    const x = from instanceof Date ? new Date(from.getTime()) : new Date(from);
    x.setDate(x.getDate() + Number(n || 0));
    return this.isoDate(x);
  },
  _looksQtyField(inp) {
    const id = String(inp.id || inp.name || '').toLowerCase();
    return /qty|quantity|recv_|ret_|short_|give|opening_qty|min_qty|max_qty|reorder/.test(id);
  },
  _looksMoneyField(inp) {
    const id = String(inp.id || inp.name || '').toLowerCase();
    return /price|amount|disc|cost|paid|total|fee|coupon|ship|payment|opening|consultation|wac|rate/.test(id)
      || inp.classList.contains('erp-money');
  },
  _assignNumericSentinel(inp) {
    if (inp.dataset.erpSentinel != null) return;
    const v = String(inp.value ?? '').trim();
    if (this._looksQtyField(inp) && (v === '1' || /^0+$/.test(v))) inp.dataset.erpSentinel = v === '1' ? '1' : '0';
    else if (this._looksMoneyField(inp) && /^0+(\.0*)?$/.test(v)) inp.dataset.erpSentinel = v.includes('.') ? v : '0';
  },
  enhanceNumericInputs(root) {
    const scope = root || document;
    scope.querySelectorAll('input[type=number], input[inputmode=decimal].form-control, input.erp-money, input.erp-qty').forEach((inp) => {
      if (inp.type === 'number' && inp.dataset.noErpNum === '1') return;
      if (inp.type === 'checkbox' || inp.type === 'radio' || inp.type === 'hidden') return;
      const qty = this._looksQtyField(inp) || inp.classList.contains('erp-qty');
      const money = this._looksMoneyField(inp) || inp.classList.contains('erp-money');
      if (qty || money || inp.type === 'number') {
        if (qty) {
          inp.setAttribute('step', 'any');
          if (!inp.getAttribute('min') || inp.getAttribute('min') === '0.0001') inp.setAttribute('min', '0');
        }
        if (money && inp.type === 'number') {
          inp.setAttribute('step', 'any');
          if (!inp.getAttribute('min') || inp.getAttribute('min') === '0.01') inp.setAttribute('min', '0');
        }
        this._assignNumericSentinel(inp);
      }
      if (!inp.dataset.erpNumEnhanced) {
        inp.dataset.erpNumEnhanced = '1';
        if (money) inp.dataset.erpFormatMoney = '1';
      }
    });
  },
  installNumericFieldBehavior() {
    if (this._numericFieldBehavior) return;
    this._numericFieldBehavior = true;
    document.addEventListener('focusin', (e) => {
      const inp = e.target;
      if (!inp || inp.tagName !== 'INPUT') return;
      if (inp.type !== 'number' && !(inp.getAttribute('inputmode') === 'decimal' && inp.classList.contains('form-control'))) return;
      if (inp.dataset.noErpNum === '1') return;
      this._assignNumericSentinel(inp);
      const sent = inp.getAttribute('data-erp-sentinel');
      if (sent != null) {
        const cur = String(inp.value).trim();
        const same = cur === String(sent).trim()
          || (cur !== '' && this.parseNum(cur, NaN) === this.parseNum(sent, NaN) && /^0+\.?0*$/.test(cur));
        if (same) {
          inp.dataset.erpRestoreSentinel = sent;
          inp.value = '';
        }
      }
      try { inp.select(); } catch { /* ignore */ }
    }, true);
    document.addEventListener('focusout', (e) => {
      const inp = e.target;
      if (!inp || inp.tagName !== 'INPUT') return;
      if (inp.type !== 'number' && !(inp.getAttribute('inputmode') === 'decimal' && inp.classList.contains('form-control'))) return;
      if (inp.dataset.noErpNum === '1') return;
      if (String(inp.value).trim() === '' && inp.dataset.erpRestoreSentinel != null) {
        inp.value = inp.dataset.erpRestoreSentinel;
        delete inp.dataset.erpRestoreSentinel;
      } else if (inp.dataset.erpFormatMoney === '1' && String(inp.value).trim() !== '') {
        inp.value = this.moneyInput(inp.value);
      }
    }, true);
  },
  bindMoneyInputs(root) {
    this.enhanceNumericInputs(root);
    (root || document).querySelectorAll('input[type=number][data-erp-format-money="1"], input[inputmode=decimal].form-control').forEach((inp) => {
      const fmt = () => {
        if (inp.value === '' || inp.value == null) return;
        if (inp.dataset.erpRestoreSentinel != null) return;
        inp.value = this.moneyInput(inp.value);
      };
      if (!inp.dataset.moneyBound) {
        inp.dataset.moneyBound = '1';
        inp.addEventListener('change', fmt);
      }
    });
  },
  qty(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return '0';
    return x.toLocaleString(undefined, { maximumFractionDigits: this.QTY_DECIMALS });
  },
  esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  },
  absoluteAssetUrl(raw) {
    const u = String(raw || '').trim();
    if (!u) return '';
    if (u.startsWith('data:') || /^https?:\/\//i.test(u)) return u;
    if (u.startsWith('/')) return window.location.origin + u;
    const base = String(window.AppAPI?.base || '/api/v1').replace(/\/+$/, '');
    return window.location.origin + base + (u.startsWith('/') ? u : '/' + u.replace(/^\//, ''));
  },
  /** Safe `src` for print/PDF `<img>` (data-URI + absolute URLs; iframe preview has no app base). */
  printImgSrc(raw) {
    const u = this.absoluteAssetUrl(raw);
    if (!u) return '';
    if (u.startsWith('data:')) return u.replace(/"/g, '%22');
    return this.esc(u);
  },
  printDocFooter(c, { thankYou = '', generated = '', powered = '' } = {}) {
    const thanks = thankYou || c.thankYou || 'Thank you for your business';
    const pwr = powered || c.short || c.name || '';
    return `<div class="inv-foot sheet-foot">
      <div class="sheet-foot-inner">
        <div class="sheet-foot-thanks">${this.esc(thanks)}</div>
        ${generated ? `<div class="pwr sheet-foot-meta">${this.esc(generated)}</div>` : ''}
        ${pwr ? `<div class="pwr sheet-foot-meta">Powered by ${this.esc(pwr)}</div>` : ''}
      </div>
    </div>`;
  },
  badge(status) {
    if (window.DT?.statusBadge) return DT.statusBadge(status);
    return `<span class="status-badge status-inactive">${this.esc(status || '')}</span>`;
  },
  icon(name) {
    return window.DT?.icon(name) || 'bi-dot';
  },
  /** Bootstrap Icons class for `<i class="bi …">` (accepts `bi-people` or legacy keys). */
  iconClass(name) {
    const n = String(name || '').trim();
    if (!n) return 'bi-dot';
    if (n.startsWith('bi-')) return n;
    if (n.startsWith('bi ')) return n.slice(3).trim() || 'bi-dot';
    return this.icon(n);
  },
  nameLink(href, name, icon = 'bi-person') {
    return `<a class="table-name-link" href="${this.esc(href)}"><i class="bi ${this.esc(icon)}"></i><span>${this.esc(name || '—')}</span></a>`;
  },
  /** Bold clickable document / record IDs (PAY-00007, INV-00051, …). */
  idLink(label, opts = {}) {
    const text = label == null || label === '' ? '' : String(label);
    if (!text) return '<span class="text-muted">—</span>';
    const title = opts.title ? ` title="${this.esc(opts.title)}"` : '';
    if (opts.href) {
      return `<a class="table-id-link" href="${this.esc(opts.href)}"${title}>${this.esc(text)}</a>`;
    }
    if (opts.data && typeof opts.data === 'object') {
      const attrs = Object.entries(opts.data)
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => `data-${this.esc(k)}="${this.esc(v)}"`)
        .join(' ');
      return `<a class="table-id-link" href="#" ${attrs}${title}>${this.esc(text)}</a>`;
    }
    if (opts.onClick) {
      return `<a class="table-id-link" href="#" role="button"${title}>${this.esc(text)}</a>`;
    }
    return `<span class="table-id-link is-static"${title}>${this.esc(text)}</span>`;
  },
  entityHref(type, id) {
    if (id == null || id === '') return '';
    const key = String(type || '').toLowerCase();
    const map = {
      quotation: '#/sales/quotations/', quotations: '#/sales/quotations/',
      sales_invoice: '#/sales/invoices/', invoice: '#/sales/invoices/', invoices: '#/sales/invoices/',
      sales_order: '#/sales/orders/', sales_return: '#/sales/returns/',
      purchase_order: '#/purchases/orders/', purchase_invoice: '#/purchases/invoices/',
      purchase_receipt: '#/purchases/receipts/', grn: '#/purchases/receipts/',
      product: '#/medicines/', products: '#/medicines/',
      customer: '#/customers/', customers: '#/customers/',
      supplier: '#/suppliers/', suppliers: '#/suppliers/',
      employee: '#/employees/', employees: '#/employees/',
      transfer: '#/inventory/transfers/',
      adjustment: '#/inventory/adjustments/',
      payment: '#/accounting/payments', payments: '#/accounting/payments',
      expense: '#/accounting/expenses', expenses: '#/accounting/expenses',
      journal_entry: '#/accounting', journal: '#/accounting',
      user: '#/users', users: '#/users',
      money_account: '#/money/view/',
    };
    const base = map[key] || '';
    if (!base) return '';
    return base.endsWith('/') ? base + id : base;
  },
  entityLink(type, id, label) {
    const text = label || (id ? '#' + id : '—');
    const href = this.entityHref(type, id);
    if (!href) return this.idLink(text);
    return this.idLink(text, { href });
  },
  initials(name) {
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    const letters = (parts[0]?.[0] || 'U') + (parts[1]?.[0] || '');
    return letters.toUpperCase();
  },
  /** Resolve /uploads/... and avatar paths to a full API URL. */
  mediaUrl(path) {
    let src = String(path || '').trim();
    if (!src) return '';
    if (/^(https?:|data:|blob:)/i.test(src)) return src;
    const root = window.AppAPI?.root || '';
    const base = window.AppAPI?.base || (root + '/api/v1');
    if (src.startsWith('/api/')) return root + src;
    const [filePath, query] = src.split('?');
    let joined;
    if (filePath.startsWith('/uploads/')) joined = base + filePath;
    else if (!filePath.startsWith('/')) joined = base + '/uploads/' + filePath.replace(/^\/+/, '');
    else joined = base + filePath;
    return query ? joined + '?' + query : joined;
  },
  userAvatar(user = {}, size = '') {
    const name = user.full_name || user.username || 'User';
    const src = this.mediaUrl(user.avatar_url || user.avatar || user.avatar_path || user.image_path || user.photo || '');
    const cls = 'user-avatar' + (size ? ' ' + size : '');
    const initials = this.esc(this.initials(name));
    if (src) {
      return `<img class="${cls}" src="${this.esc(src)}" alt="${this.esc(name)}" onerror="this.onerror=null;this.replaceWith(Object.assign(document.createElement('span'),{className:this.className+' user-avatar-fallback',textContent:'${initials}'}))">`;
    }
    return `<span class="${cls} user-avatar-fallback" aria-hidden="true">${initials}</span>`;
  },
  /** Swap profile/header avatar nodes to a local or remote image (instant preview). */
  setAvatarPreview(src, name = 'User') {
    const url = this.mediaUrl(src);
    if (!url) return;
    document.querySelectorAll('.profile-photo .user-avatar, .profile-photo .user-avatar-fallback, .user-chip .user-avatar, .user-chip .user-avatar-fallback').forEach((el) => {
      if (el.tagName === 'IMG') {
        el.src = url;
        el.onerror = null;
        return;
      }
      const img = document.createElement('img');
      img.className = (el.className || 'user-avatar').replace(/\buser-avatar-fallback\b/g, '').trim() || 'user-avatar';
      img.alt = name;
      img.src = url;
      img.onerror = () => {
        const span = document.createElement('span');
        span.className = img.className + ' user-avatar-fallback';
        span.textContent = this.initials(name);
        img.replaceWith(span);
      };
      el.replaceWith(img);
    });
  },
  cleanMessage(raw) {
    let msg = String(raw || '').trim();
    if (!msg) return 'Request failed';
    if ((msg.startsWith('{') && msg.endsWith('}')) || (msg.startsWith('[') && msg.endsWith(']'))) {
      try {
        const parsed = JSON.parse(msg);
        if (parsed && typeof parsed === 'object') {
          msg = parsed.message || parsed.error || 'Request failed';
        }
      } catch { /* keep original if not JSON */ }
    }
    if (msg.length > 400 && /<\?php|stack trace|fatal error/i.test(msg)) {
      return 'A server error occurred. Please try again.';
    }
    return msg;
  },
  fieldErrors(err) {
    const errors = err?.payload?.errors || {};
    return Object.entries(errors).map(([key, val]) => {
      const text = Array.isArray(val) ? val.join(', ') : String(val);
      return { key, text };
    });
  },
  formatError(err) {
    const msg = this.cleanMessage(err?.message || err);
    const fields = this.fieldErrors(err);
    if (!fields.length) return msg;
    return msg + '\n' + fields.map((f) => `${f.key}: ${f.text}`).join('\n');
  },
  errorHtml(err) {
    const msg = this.esc(this.cleanMessage(err?.message || err));
    const fields = this.fieldErrors(err);
    const list = fields.length
      ? `<ul class="mb-0 mt-2 ps-3">${fields.map((f) => `<li><strong>${this.esc(f.key)}</strong>: ${this.esc(f.text)}</li>`).join('')}</ul>`
      : '';
    return `<div class="text-start">${msg}${list}</div>`;
  },
  swalBase() {
    return {
      customClass: {
        popup: 'erp-swal',
        confirmButton: 'btn btn-sm btn-primary',
        cancelButton: 'btn btn-sm btn-outline-secondary',
        actions: 'erp-swal-actions',
      },
      buttonsStyling: false,
    };
  },
  alertMeta(type = 'info') {
    const map = {
      success: { symbol: 'check-circle-fill', cls: 'alert-success', label: 'Success' },
      error: { symbol: 'exclamation-triangle-fill', cls: 'alert-danger', label: 'Danger' },
      danger: { symbol: 'exclamation-triangle-fill', cls: 'alert-danger', label: 'Danger' },
      warning: { symbol: 'exclamation-triangle-fill', cls: 'alert-warning', label: 'Warning' },
      info: { symbol: 'info-fill', cls: 'alert-primary', label: 'Info' },
      primary: { symbol: 'info-fill', cls: 'alert-primary', label: 'Info' },
    };
    return map[type] || map.info;
  },
  alertIcon(type = 'info') {
    const m = this.alertMeta(type);
    return `<svg class="bi flex-shrink-0 me-2" width="24" height="24" role="img" aria-label="${m.label}:"><use href="#${m.symbol}"></use></svg>`;
  },
  alertHtml(message, type = 'info') {
    const m = this.alertMeta(type);
    return `<div class="alert ${m.cls} d-flex align-items-center" role="alert">${this.alertIcon(type)}<div>${message}</div></div>`;
  },
  toast(message, icon = 'success', opts = {}) {
    let host = document.getElementById('erpAlerts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'erpAlerts';
      host.className = 'erp-alerts';
      host.setAttribute('aria-live', 'polite');
    }
    // Always on body so alerts sit above Bootstrap modals (not under #page)
    if (host.parentElement !== document.body) {
      document.body.appendChild(host);
    }
    host.querySelectorAll('.erp-alert-toast').forEach((a) => a.remove());
    const m = this.alertMeta(icon);
    const body = opts.html ? message : this.esc(this.cleanMessage(message));
    const el = document.createElement('div');
    el.className = `alert ${m.cls} alert-dismissible fade show d-flex align-items-center erp-alert-toast`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `${this.alertIcon(icon)}<div class="flex-grow-1">${body}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>`;
    host.appendChild(el);
    window.bootstrap?.Alert.getOrCreateInstance(el);
    const timer = opts.timer ?? 4200;
    if (timer) {
      setTimeout(() => {
        const inst = window.bootstrap?.Alert.getInstance(el);
        if (inst) inst.close();
        else el.remove();
      }, timer);
    }
  },
  error(err) {
    this.toast(this.errorHtml(err), 'danger', { html: true, timer: 5000 });
  },
  async confirm(text, title = 'Are you sure?', opts = {}) {
    const r = await Swal.fire({
      ...this.swalBase(),
      title,
      text,
      icon: opts.icon || 'warning',
      showCancelButton: true,
      confirmButtonText: opts.confirmText || 'Confirm',
      cancelButtonText: opts.cancelText || 'Cancel',
      reverseButtons: true,
      focusCancel: true,
      customClass: {
        popup: 'erp-swal',
        confirmButton: 'btn btn-sm ' + (opts.danger ? 'btn-danger' : 'btn-primary'),
        cancelButton: 'btn btn-sm btn-outline-secondary',
        actions: 'erp-swal-actions',
      },
    });
    return r.isConfirmed;
  },
  async confirmPassword(opts = {}) {
    const title = opts.title || 'Confirm with your password';
    const text = opts.text || 'Enter your password to continue.';
    const needDesc = opts.requireDescription !== false;
    const r = await Swal.fire({
      ...this.swalBase(),
      title,
      html: `<p class="small text-muted text-start mb-2">${this.esc(text)}</p>
        <label class="form-label text-start d-block">Password</label>
        <input id="erpAuthPass" type="password" class="form-control mb-2" autocomplete="current-password">
        ${needDesc ? `<label class="form-label text-start d-block">Description</label>
        <textarea id="erpAuthDesc" class="form-control" rows="3" placeholder="${this.esc(opts.descPlaceholder || 'Why are you making this change?')}"></textarea>` : ''}`,
      showCancelButton: true,
      confirmButtonText: opts.confirmText || 'Confirm',
      focusConfirm: false,
      preConfirm: () => {
        const password = document.getElementById('erpAuthPass')?.value || '';
        const description = document.getElementById('erpAuthDesc')?.value?.trim() || '';
        if (!password) {
          Swal.showValidationMessage('Enter your password');
          return false;
        }
        if (needDesc && !description) {
          Swal.showValidationMessage('Description is required');
          return false;
        }
        return { password, description };
      },
    });
    return r.isConfirmed ? r.value : null;
  },
  async confirmApi({ title, text, confirmText, danger, request, success = 'Done', onFail = null }) {
    const r = await Swal.fire({
      ...this.swalBase(),
      title: title || 'Are you sure?',
      text,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: confirmText || 'Confirm',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      customClass: {
        popup: 'erp-swal',
        confirmButton: 'btn btn-sm ' + (danger ? 'btn-danger' : 'btn-primary'),
        cancelButton: 'btn btn-sm btn-outline-secondary',
        actions: 'erp-swal-actions',
      },
      preConfirm: async () => {
        try {
          return await request();
        } catch (err) {
          try { onFail?.(err); } catch { /* ignore highlight errors */ }
          Swal.showValidationMessage(this.formatError(err));
        }
      },
    });
    if (r.isConfirmed) {
      if (success) this.toast(success);
      return r.value;
    }
    return null;
  },
  async withBusy(btn, fn, opts = {}) {
    if (!btn) return fn();
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    const html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> ${opts.busyText || 'Please wait'}`;
    try {
      return await fn();
    } catch (err) {
      if (!opts.silent) this.error(err);
      throw err;
    } finally {
      btn.dataset.busy = '0';
      btn.disabled = false;
      btn.innerHTML = html;
    }
  },
  pageHead({ title, subtitle = '', back = '', actions = '' }) {
    const backHtml = back
      ? `<a class="btn btn-sm btn-outline-secondary page-back" href="${back === true ? '#' : this.esc(back)}" ${back === true ? 'data-back="1"' : ''}><i class="bi bi-arrow-left"></i><span>Back</span></a>`
      : '';
    return `<div class="page-head">
      <div class="page-head-left">
        ${backHtml}
        <div>
          <h1 class="page-title">${title}</h1>
          ${subtitle ? `<p class="page-sub">${subtitle}</p>` : ''}
        </div>
      </div>
      <div class="page-head-actions">${actions}</div>
    </div>`;
  },
  disposeTooltips(root) {
    if (!window.bootstrap?.Tooltip) {
      document.querySelectorAll('body > .tooltip').forEach((el) => el.remove());
      return;
    }
    const scope = root || document;
    scope.querySelectorAll('[data-bs-toggle="tooltip"], .table-actions [title], [aria-describedby]').forEach((el) => {
      try { bootstrap.Tooltip.getInstance(el)?.dispose(); } catch { /* gone */ }
    });
    document.querySelectorAll('body > .tooltip').forEach((el) => el.remove());
  },
  /** Page print buttons tried in order when the user presses Ctrl+P (system-wide). */
  PAGE_PRINT_SELECTORS: [
    '#docPrint',
    '#printInv',
    '#stmtEnginePrint',
    '#printCustStmt',
    '#printSupStmt',
    '#invPrint',
    '#posPrint',
    '#stmtPrint',
    '#repPrintAll',
    '#ccPrint',
    '#viewPrintMed',
    '#trPrint',
    '#adjPrint',
    '[data-page-print]',
  ],

  _printBtnVisible(el) {
    return el && !el.disabled && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null;
  },

  /** Click the current page's primary Print control, if any. */
  triggerPagePrint() {
    if (document.getElementById('erpA4View')) {
      document.getElementById('erpA4Print')?.click();
      return true;
    }
    const roots = [document.getElementById('page'), document.body];
    for (const sel of this.PAGE_PRINT_SELECTORS) {
      for (const root of roots) {
        if (!root) continue;
        const el = root.querySelector(sel);
        if (this._printBtnVisible(el)) {
          el.click();
          return true;
        }
      }
    }
    for (const root of roots) {
      if (!root) continue;
      const headPrint = root.querySelector('.page-head-actions button:has(.bi-printer)');
      if (this._printBtnVisible(headPrint)) {
        headPrint.click();
        return true;
      }
    }
    for (const root of roots) {
      if (!root) continue;
      const dtPrint = root.querySelector('.dt-buttons .buttons-print, .dt-buttons button[data-page-print]');
      if (this._printBtnVisible(dtPrint)) {
        dtPrint.click();
        return true;
      }
    }
    return false;
  },

  installPrintShortcut() {
    if (this._printShortcutInstalled) return;
    this._printShortcutInstalled = true;
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== 'p') return;
      const t = e.target;
      const tag = t && t.tagName ? t.tagName.toUpperCase() : '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (t?.isContentEditable) return;
      if (document.querySelector('.swal2-container, .modal.show')) return;
      if (this.triggerPagePrint()) e.preventDefault();
    }, true);
  },

  bindPage() {
    this.disposeTooltips(document.getElementById('page'));
    document.getElementById('erpQuickOverlay')?.remove();
    this.sweepModalBackdrops();
    document.querySelectorAll('[data-back]').forEach((a) => {
      a.onclick = (e) => { e.preventDefault(); history.back(); };
    });
    document.querySelectorAll('a.page-back').forEach((a) => {
      a.onclick = (e) => {
        const href = a.getAttribute('href') || '';
        if (!href.startsWith('#') || a.hasAttribute('data-back')) return;
        if (location.hash === href) {
          e.preventDefault();
          window.ERP?.route?.();
        }
      };
    });
    this.markRequired(document.getElementById('page'));
    this.bindLookups(document.getElementById('page'));
    this.bindMoneyInputs(document.getElementById('page'));
    this.initTooltips(document.getElementById('page'));
    DT.enhance(document.getElementById('page'));
  },
  markRequired(root) {
    const scope = root || document;
    scope.querySelectorAll('input[required], select[required], textarea[required]').forEach((field) => {
      if (field.type === 'checkbox' || field.type === 'radio' || field.type === 'hidden') return;
      let label = field.id ? scope.querySelector(`label[for="${field.id}"]`) : null;
      if (!label) {
        const wrap = field.closest('.mb-2, .mb-3, [class*="col-"], .form-group');
        label = wrap?.querySelector('label.form-label, .form-label');
      }
      if (label) {
        // Some forms already print their own asterisk (e.g. "Full name *"
        // with a .text-danger span). Marking those again produced "* *".
        const marked = !!label.querySelector('.req-star')
          || /\*$/.test((label.textContent || '').trim());
        if (!marked) {
          label.insertAdjacentHTML('beforeend', ' <span class="req-star">*</span>');
        }
        return;
      }
      if (field.placeholder && !field.placeholder.includes('*')) {
        field.placeholder += ' *';
      }
    });
  },
  tabsHtml(items, active, hrefBase) {
    return `<ul class="nav nav-tabs page-tabs" role="tablist">${(items || []).map((t) =>
      `<li class="nav-item" role="presentation"><a class="nav-link ${active === t[0] ? 'active' : ''}" href="${hrefBase}${t[0]}">${t[1]}</a></li>`
    ).join('')}</ul>`;
  },
  pills(items, active, hrefBase) {
    return `<div class="page-tabs-wrap">${this.tabsHtml(items, active, hrefBase)}</div>`;
  },
  /**
   * Repaint an already rendered tab strip in place (live privilege/session
   * refresh) so newly discovered tabs appear without re-rendering the page.
   */
  pillsInto(wrap, items, active, hrefBase) {
    const target = typeof wrap === 'string' ? document.querySelector(wrap) : wrap;
    if (!target) return false;
    target.innerHTML = this.tabsHtml(items, active, hrefBase);
    return true;
  },
  initTooltips(root) {
    if (!window.bootstrap?.Tooltip) return;
    const scope = root || document;
    scope.querySelectorAll('[data-bs-toggle="tooltip"], .table-actions [title]').forEach((el) => {
      if (el.getAttribute('data-bs-toggle') === 'dropdown') return;
      bootstrap.Tooltip.getOrCreateInstance(el, { container: 'body', trigger: 'hover' });
    });
  },
  humanize(key) {
    return String(key || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  },
  isMoneyKey(key) {
    const s = String(key || '');
    if (/amount|balance|debit|credit|price|cost|value|outstanding|subtotal|tax|discount|paid|cogs|profit|sales|purchases|payment|receipt|inflow|outflow|variance|opening|closing|net|revenue|expense|gross|margin|wac|current_amt|d1_30|d31_60|d61_90|d91_120|d120_plus|credit_limit|current_balance|cash_in|cash_out|bank_in|bank_out|item_sales|item_cost|historical|stock_value|potential|expected|actual|difference|limit|catalog_cost|avg_cost|unit_price|unit_cost|line_total|total_amount|paid_amount|total_cost|total_sales|flow_amount/i.test(s)) return true;
    if (/^d\d/i.test(s)) return true;
    if (/\btotal\b/i.test(s) && !/invoice_no|count|lines|parties|medicines|transfers|issues|payments_count/i.test(s)) return true;
    return false;
  },
  isQtyTotalKey(key) {
    return /^(qty|quantity|invoices|payments|returns|lines|parties|medicines|stock|qty_in|qty_out|qty_before|qty_after|available_quantity|reserved_quantity|transfers|count|issues|items|orders|receipts)$/i.test(String(key || ''));
  },
  cell(key, value, opts = {}) {
    const blank = opts.blankEmpty === true;
    if (value === null || value === undefined || value === '') {
      return blank ? '' : '<span class="text-muted">—</span>';
    }
    if (/status|txn_type|action/i.test(String(key)) && window.DT) return DT.statusBadge(value);
    if (String(value) === 'TOTAL') return this.esc(value);
    if (this.isMoneyKey(key) && !Number.isNaN(Number(value))) return this.money(value);
    if (this.isQtyTotalKey(key) && !Number.isNaN(Number(value))) return this.qty(value);
    return this.esc(value);
  },
  brand() {
    const erp = (typeof ERP !== 'undefined' && ERP) || window.ERP;
    return (erp && (erp.branding || erp.session?.branding)) || { system_name: 'Company' };
  },
  logoUrl(kind = 'print') {
    const b = this.brand();
    if (window.ERP && typeof ERP.assetUrl === 'function') {
      const u = ERP.assetUrl(kind === 'screen' ? 'main' : 'invoice');
      if (u) return u;
    }
    const base = window.AppAPI?.base || '';
    let rel = '';
    if (kind === 'screen') {
      rel = b.logo_url || b.icon_logo_url || b.invoice_logo_url || '';
    } else {
      rel = b.invoice_logo_url || b.logo_url || b.icon_logo_url || '';
    }
    if (!rel && b.invoice_logo_path) {
      const file = String(b.invoice_logo_path).split('/').pop();
      if (file) rel = `/uploads/branding/${file}`;
    }
    return rel ? base + rel : '';
  },
  _docLogoDataUriCache: '',
  _docLogoDataUriUrl: '',
  /** Embed invoice logo as data-URI so print/PDF works when absolute URLs break. */
  async resolveDocLogoSrc(kind = 'print') {
    if (window.ERP && typeof ERP.loadBranding === 'function') {
      try { await ERP.loadBranding(); } catch { /* session branding */ }
    }
    let url = this.logoUrl(kind);
    if (!url) return '';
    url = this.absoluteAssetUrl(url);
    if (this._docLogoDataUriUrl === url && this._docLogoDataUriCache) return this._docLogoDataUriCache;
    try {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return url;
      const blob = await res.blob();
      const dataUri = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
      if (dataUri.startsWith('data:')) {
        this._docLogoDataUriUrl = url;
        this._docLogoDataUriCache = dataUri;
        return dataUri;
      }
    } catch { /* fall back to URL */ }
    return url;
  },
  /** Left column: logo + company (invoice print). */
  invPrintBrandBlock(c, logoSrc, opts = {}) {
    const mark = this.esc(String(c.short || c.name || 'C').charAt(0));
    const srcRaw = logoSrc || c.logoPrint || c.logo || this.logoUrl('print');
    const src = this.printImgSrc(srcRaw);
    const logo = src
      ? `<img class="inv-logo${opts.stmt ? ' stmt-logo' : ''}" src="${src}" alt=""
          onerror="this.style.display='none';this.nextElementSibling?.classList.remove('inv-logo-fallback-hidden')">`
        + `<div class="inv-logo-fallback inv-logo-fallback-hidden">${mark}</div>`
      : `<div class="inv-logo-fallback">${mark}</div>`;
    if (opts.logoOnly) return `<div class="inv-brand-block stmt-brand-logo">${logo}</div>`;
    return `<div class="inv-brand-block">${logo}<div class="inv-brand-text">
      <div class="inv-co">${this.esc(c.legal || c.name || '')}</div>
      <div class="inv-meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div>
    </div></div>`;
  },
  /** Right column: title + invoice no + one row (date · due · QR). */
  invPrintHeadRight({ title, invNo, date, due, qr, extraHtml = '' }) {
    const dateChip = date ? `<span class="inv-meta-chip">Date: <strong>${this.date(date)}</strong></span>` : '';
    const dueChip = due ? `<span class="inv-meta-chip">Due: <strong>${this.date(due)}</strong></span>` : '';
    const qrChip = qr
      ? `<span class="inv-meta-chip inv-qr-chip"><img class="inv-qr inv-qr-row" src="${this.esc(qr)}" alt="Scan invoice online" title="Scan to open this invoice in the system"></span>`
      : '';
    const metaRow = (dateChip || dueChip || qrChip)
      ? `<div class="inv-meta-row">${dateChip}${dueChip}${qrChip}</div>`
      : '';
    return `<div class="inv-head-right">
      <div class="inv-title">
        <h1>${this.esc(title)}</h1>
        ${invNo ? `<p class="inv-no-line"><strong>${this.esc(invNo)}</strong></p>` : ''}
      </div>
      ${metaRow}
      ${extraHtml}
    </div>`;
  },
  /** Rubber-stamp style status for printed invoices (PAID, POSTED, etc.). */
  invPrintStatusStamp(inv = {}) {
    const stamp = (window.AcctLang && typeof AcctLang.invoiceStamp === 'function')
      ? AcctLang.invoiceStamp(inv)
      : { label: 'POSTED', variant: 'posted' };
    const cls = String(stamp.variant || 'posted').replace(/[^a-z0-9_-]/gi, '') || 'posted';
    return `<div class="inv-status-stamp inv-stamp-${cls}" aria-hidden="true">${this.esc(stamp.label)}</div>`;
  },
  /** POS / till receipt — counter sales are paid at checkout (not “posted” AR). */
  posInvoicePrintStamp(sale = {}) {
    const credit = String(sale.payment_type || '').toLowerCase() === 'credit';
    const total = Number(sale.total_amount || 0);
    let paid = Number(sale.paid_amount);
    if (!Number.isFinite(paid) || paid <= 0) {
      paid = credit ? 0 : total;
    }
    const inv = { ...sale, paid_amount: paid, total_amount: total };
    if (!credit && total > 0.0001 && paid >= total - 0.0001) {
      return `<div class="inv-status-stamp inv-stamp-paid" aria-hidden="true">PAID</div>`;
    }
    return this.invPrintStatusStamp(inv);
  },
  /** City + country for print, skipping parts already in the street address. */
  formatLocation(city, country, address = '') {
    const c = String(city || '').trim();
    const co = String(country || '').trim();
    const addr = String(address || '').toLowerCase();
    const chunkInAddr = (part) => {
      const p = String(part || '').trim().toLowerCase();
      return p.length > 1 && addr.includes(p);
    };
    const out = [];
    if (c && !chunkInAddr(c)) out.push(c);
    if (co && !chunkInAddr(co) && !c.toLowerCase().includes(co.toLowerCase())) out.push(co);
    return out.join(', ');
  },
  companyInfo() {
    const b = this.brand();
    const co = (window.ERP && ERP.session && ERP.session.company) || {};
    const address = String(b.address || co.address || '').trim();
    const cityName = String(b.city || co.city || '').trim();
    const country = String(b.country || co.country || '').trim();
    const city = this.formatLocation(cityName, country, address);
    return {
      name: b.system_name || co.name || 'Company',
      short: b.system_short_name || b.system_name || co.name || '',
      legal: b.legal_name || co.legal_name || '',
      address,
      cityName,
      country,
      city,
      phones: [b.phone || co.phone, b.phone_2].filter(Boolean).join(' / '),
      email: b.email || co.email || '',
      tax: b.tax_number || co.tax_number || '',
      thankYou: b.invoice_footer || 'Thank you',
      powered: b.footer_text || ('Powered by ' + (b.system_short_name || b.system_name || '')),
      logo: this.logoUrl('print'),
      logoPrint: this.logoUrl('print'),
      logoScreen: this.logoUrl('screen'),
    };
  },
  /** Full app URL for a hash route (used in QR codes so scans open the live document). */
  frontendAppUrl(hashRoute) {
    const route = String(hashRoute || '').replace(/^#\/?/, '').replace(/^\//, '');
    if (!route) return '';
    let base = '';
    const baseEl = document.querySelector('base[href]');
    if (baseEl) {
      try {
        base = new URL(baseEl.getAttribute('href'), location.href).href;
      } catch {
        base = location.href;
      }
    } else {
      const p = location.pathname.replace(/\\/g, '/');
      const i = p.indexOf('/frontend/');
      base = i >= 0
        ? location.origin + p.slice(0, i + '/frontend/'.length)
        : location.origin + p;
    }
    return String(base).replace(/\/+$/, '') + '/#/' + route;
  },

  /** Prefer a deep link into the ERP; fall back to legacy pipe text if no id/route. */
  resolveDocumentQrUrl(data = {}) {
    const inv = data.invoice || data;
    const id = Number(inv.id || data.id || 0);
    const token = data.view_token || inv.view_token;
    const salesDoc = data.customer != null || inv.customer_id != null
      || String(data.docRoute || '').includes('sales/invoices');
    if (token && id && salesDoc) {
      return this.frontendAppUrl('v/si/' + id + '?v=' + encodeURIComponent(token));
    }
    if (data.docRoute) return this.frontendAppUrl(data.docRoute);
    if (!id) return '';
    if (data.docKind) {
      const k = String(data.docKind).replace(/^#\/?/, '').replace(/^\//, '');
      if (k.includes('/')) return this.frontendAppUrl(k.endsWith('/' + id) ? k : k + '/' + id);
      return this.frontendAppUrl(k + '/' + id);
    }
    if (data.supplier != null || data.billLabel === 'SUPPLIER') {
      const title = String(data.docTitle || '').toUpperCase();
      if (title.includes('PURCHASE ORDER')) return this.frontendAppUrl('purchases/orders/' + id);
      if (title.includes('GOODS RECEIPT')) return this.frontendAppUrl('purchases/receipts/' + id);
      if (title.includes('PURCHASE RETURN')) return this.frontendAppUrl('purchases/returns/' + id);
      if (title.includes('PURCHASE REQUEST')) return this.frontendAppUrl('purchases/requests/' + id);
      return this.frontendAppUrl('purchases/invoices/' + id);
    }
    if (data.customer != null || inv.customer_id) return this.frontendAppUrl('sales/invoices/' + id);
    return '';
  },

  async qrUrl(text) {
    const payload = String(text || '').slice(0, 800);
    if (!payload) return '';
    // The vendored encoder (qrcode-generator) needs no network, so tube labels and
    // printed slips keep their QR when the CDN or the connection is down.
    if (typeof window.qrcode === 'function') {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(payload);
        qr.make();
        return qr.createDataURL(4, 8);
      } catch { /* fallback */ }
    }
    if (window.QRCode && typeof QRCode.toDataURL === 'function') {
      try {
        return await QRCode.toDataURL(payload, { width: 160, margin: 1, errorCorrectionLevel: 'M' });
      } catch { /* fallback */ }
    }
    return 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=' + encodeURIComponent(payload);
  },
  printCss(paper) {
    if (paper === 'receipt') {
      return `@page{size:80mm auto;margin:3mm}
        html,body{width:80mm;margin:0;padding:0;background:#fff;color:#000}
        body{font-family:"Courier New",ui-monospace,monospace;font-size:12px;line-height:1.35}
        .ticket{width:74mm;margin:0 auto}
        .center{text-align:center}
        .logo{display:block;max-width:52mm;max-height:20mm;margin:0 auto 6px;object-fit:contain}
        .co-name{font-weight:700;font-size:15px}
        .muted{font-size:11px}
        hr{border:none;border-top:1px dashed #000;margin:7px 0}
        table{width:100%;border-collapse:collapse}
        th{font-size:11px;text-align:left;padding:4px 2px;border-bottom:1px dashed #000}
        td{vertical-align:top;padding:5px 2px;border-bottom:1px dotted #ccc}
        .c{text-align:center;white-space:nowrap;width:12mm;border-left:1px dashed #000;padding-left:6px}
        .r{text-align:right;white-space:nowrap;width:18mm;border-left:1px dashed #000;padding-left:6px}
        .item-name{word-break:break-word;padding-right:4px}
        .tot td{font-weight:700;font-size:13px;padding-top:6px;border-bottom:0}
        .grand td{font-weight:800;font-size:14px;border-top:1px dashed #000;border-bottom:0;padding-top:8px}
        .qr{display:block;width:28mm;height:28mm;margin:10px auto 6px}
        .pwr{font-size:10px;margin-top:8px}`;
    }
    const land = paper === 'a4-land';
    const ff = '"Segoe UI",system-ui,-apple-system,BlinkMacSystemFont,Roboto,"Helvetica Neue",Arial,sans-serif';
    const ffStmt = '"Segoe UI",system-ui,-apple-system,BlinkMacSystemFont,Roboto,"Helvetica Neue",Arial,sans-serif';
    return `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:${land ? '10mm' : '12mm'}}
      html,body{background:#fff;color:#111;margin:0;padding:0;font-family:${ff};font-size:14px;font-weight:500;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact;min-height:100%}
      body{display:flex;flex-direction:column;align-items:stretch}
      .sheet-stmt{font-family:${ffStmt};font-size:13px;font-weight:500;color:#0f172a}
      .sheet{width:${land ? '277mm' : '186mm'};margin:0 auto;padding:0;font-weight:600;flex:1 1 auto;display:flex;flex-direction:column;min-height:0;box-sizing:border-box}
      .sheet-body{flex:1 1 auto}
      .sheet-foot,.inv-foot.sheet-foot{margin-top:auto;padding-top:18px;border-top:1px solid #cbd5e1;text-align:center;width:100%;display:flex;justify-content:center}
      .sheet-foot-inner{max-width:100%}
      .sheet-foot-thanks{font-size:11px;font-weight:600;color:#334155;margin-bottom:4px}
      .sheet-foot-meta{font-size:10px;color:#94a3b8;margin-top:2px}
      @media print{.sheet{min-height:calc(297mm - 24mm)}}
      .doc-head{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1e3a5f;padding-bottom:12px;margin-bottom:14px}
      .doc-brand{display:flex;gap:12px}
      .doc-logo{max-height:56px;max-width:140px;object-fit:contain}
      .doc-mark{width:48px;height:48px;background:#1e3a5f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0}
      .doc-mark-hidden{display:none}
      .doc-head-fin .doc-title-block h1{font-size:22px;letter-spacing:.04em;text-transform:none}
      table.doc-fin td.r,table.doc-fin th.r{text-align:right;font-variant-numeric:tabular-nums}
      .inv-foot-min{margin-top:18px;border-top:1px solid #cbd5e1;padding-top:8px;font-size:11px;text-align:center}
      .doc-name{font-size:20px;font-weight:700}
      .doc-meta{font-size:12px;color:#1e293b;line-height:1.5;font-weight:600}
      .doc-title-block{text-align:right}
      .doc-title-block h1{margin:0;font-size:18px;letter-spacing:.06em;color:#1e3a5f;font-weight:700}
      .doc-title-block p{margin:4px 0 0;font-size:13px;color:#334155;font-weight:600}
      .inv-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #1e3a5f;padding-bottom:12px;margin-bottom:14px}
      .inv-head-right{display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right;max-width:52%}
      .inv-brand-block{display:flex;align-items:flex-start;gap:12px;max-width:100%}
      .inv-brand-text{min-width:0;flex:1}
      .inv-logo{display:block;max-height:92px;max-width:168px;object-fit:contain;flex-shrink:0}
      .inv-logo-fallback{width:64px;height:64px;background:#1e3a5f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:26px;flex-shrink:0;border-radius:6px}
      .inv-logo-fallback-hidden{display:none!important}
      .stmt-logo{max-height:72px;max-width:200px;margin-bottom:4px}
      .sheet-stmt .inv-top{border-bottom:1px solid #cbd5e1;padding-bottom:16px;margin-bottom:18px;align-items:center}
      .sheet-stmt .inv-co{font-size:17px;font-weight:700;color:#0f172a;margin:0 0 4px}
      .sheet-stmt .inv-meta{font-size:11px;color:#64748b;line-height:1.5;font-weight:500}
      .sheet-stmt .inv-title h1{font-size:21px;letter-spacing:.06em;color:#1e3a5f;font-weight:700;margin:0}
      .sheet-stmt .inv-stmt-party{margin:8px 0 0;font-size:12px;color:#334155;font-weight:600;line-height:1.45}
      .sheet-stmt .inv-stmt-mrn{font-size:11px;color:#64748b;font-weight:500}
      .sheet-stmt table.doc{font-size:12px;border:1px solid #cbd5e1;margin-top:4px}
      .sheet-stmt table.doc th{background:#1e3a5f;color:#fff;padding:8px 10px;font-size:11px;font-weight:600;letter-spacing:.03em;border-color:#1e3a5f}
      .sheet-stmt table.doc td{padding:7px 10px;border-color:#e2e8f0;font-weight:500;color:#1e293b}
      .sheet-stmt table.doc tbody tr:nth-child(even) td{background:#f8fafc}
      .sheet-stmt table.doc tfoot td{background:#f1f5f9;font-weight:600;font-size:12px;border-top:2px solid #1e3a5f}
      .sheet-stmt .inv-foot.sheet-foot{border-top-color:#e2e8f0}
      .sheet-pos{font-size:13px;font-weight:500;color:#0f172a}
      .sheet-pos .inv-top{border-bottom:1px solid #cbd5e1;padding-bottom:14px;margin-bottom:14px;align-items:flex-start}
      .sheet-pos .inv-co{font-size:16px;margin-bottom:4px}
      .sheet-pos .inv-meta{font-size:11px;color:#64748b;font-weight:500;line-height:1.45}
      .sheet-pos .inv-title h1{font-size:20px;letter-spacing:.08em;color:#1e3a5f}
      .sheet-pos .inv-box{margin:12px 0 14px;gap:12px}
      .sheet-pos .inv-box>div{padding:10px 12px;border-width:1px;border-color:#cbd5e1;border-radius:6px;background:#f8fafc}
      .sheet-pos .inv-box h3{font-size:10px;margin-bottom:6px;color:#475569}
      .sheet-pos .inv-party-name{font-size:14px}
      .sheet-pos .inv-detail-line{font-size:12px}
      .sheet-pos table.doc{font-size:12px;border:1px solid #cbd5e1}
      .sheet-pos table.doc th{padding:7px 10px;font-size:11px;font-weight:600}
      .sheet-pos table.doc td{padding:6px 10px;font-weight:500;border-color:#e2e8f0}
      .sheet-pos .inv-sum{width:260px;font-size:12px;border-width:1px}
      .sheet-pos .inv-sum td{padding:6px 10px}
      .sheet-pos .inv-sum .grand td{font-size:14px;background:#e2e8f0}
      .sheet-pos .inv-sum-block{margin-top:12px;min-height:64px;padding-bottom:8px}
      .sheet-pos .inv-sum-block .inv-status-stamp{font-size:22px;padding:6px 18px;border-width:3px;right:0;bottom:4px;opacity:.92}
      .sheet-pos .inv-foot.sheet-foot{border-top-color:#e2e8f0}
      .sheet-pos .inv-pay-badge{font-size:10px;padding:2px 7px}
      .sheet-pos .stmt-logo{max-height:64px;max-width:180px}
      .inv-meta-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:10px 14px;margin-top:6px;font-size:14px;font-weight:600;color:#334155}
      .inv-meta-chip{white-space:nowrap}
      .inv-qr-chip{display:inline-flex;align-items:center}
      .inv-qr-row{width:20mm;height:20mm;border:1px solid #cbd5e1;object-fit:contain;display:block}
      .inv-no-line{margin:4px 0 0;font-size:15px}
      .inv-co{font-size:22px;font-weight:700;margin:0 0 6px;color:#0f172a}
      .inv-meta{font-size:14px;color:#1e293b;line-height:1.55;font-weight:600}
      .inv-title{text-align:right}
      .inv-title h1{margin:0;font-size:30px;letter-spacing:.1em;color:#1e3a5f;font-weight:700}
      .inv-title p{margin:6px 0 0;font-size:15px;font-weight:700}
      .inv-box{display:flex;gap:18px;margin:16px 0 18px;position:relative}
      .inv-box > div{flex:1;border:2px solid #64748b;padding:14px 16px;background:#fafbfc;border-radius:2px}
      .inv-box h3{margin:0 0 8px;font-size:12px;letter-spacing:.12em;color:#1e3a5f;font-weight:700}
      .inv-party-name{font-size:17px;font-weight:700;margin:0 0 6px;color:#0f172a}
      .inv-detail-line{font-size:14px;margin:4px 0;line-height:1.45}
      .inv-detail-line span{color:#475569;font-weight:600}
      .inv-sum-block{position:relative;margin-top:16px;padding-bottom:12px;min-height:72px;display:flex;flex-direction:column;align-items:flex-end}
      .inv-sum-block .inv-status-stamp{position:absolute;z-index:4;pointer-events:none;right:2%;bottom:0;transform:rotate(-10deg);font-size:30px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:8px 24px;border:4px double;border-radius:3px;opacity:.88;font-family:Arial,Helvetica,sans-serif;white-space:nowrap;mix-blend-mode:multiply}
      .inv-sum-block .inv-sum{position:relative;z-index:2;margin-bottom:4px}
      .inv-stamp-paid{color:#b91c1c;border-color:#b91c1c;background:rgba(185,28,28,.07)}
      .inv-stamp-posted{color:#1e3a5f;border-color:#1e3a5f;background:rgba(30,58,95,.06)}
      .inv-stamp-unpaid{color:#1e3a5f;border-color:#1e3a5f;background:rgba(30,58,95,.06)}
      .inv-stamp-cancelled{color:#64748b;border-color:#64748b;background:rgba(100,116,139,.08)}
      .inv-stamp-partial{color:#c2410c;border-color:#c2410c;background:rgba(194,65,12,.07)}
      .inv-stamp-overdue{color:#b91c1c;border-color:#b91c1c;background:rgba(185,28,28,.05)}
      .inv-stamp-draft{color:#64748b;border-color:#64748b;background:rgba(100,116,139,.06);opacity:.65}
      .inv-stamp-void{color:#475569;border-color:#475569;background:rgba(71,85,105,.08);opacity:.7;text-decoration:line-through}
      table.doc{width:100%;border-collapse:collapse;font-size:14px;border:2px solid #1e3a5f}
      table.doc th{background:#1e3a5f;color:#fff;text-align:left;padding:10px 12px;font-weight:700;border:1px solid #1e3a5f;font-size:13px;letter-spacing:.04em}
      table.doc td{padding:9px 12px;border:1px solid #94a3b8;font-weight:600;vertical-align:top}
      table.doc tbody tr:nth-child(even) td{background:#f8fafc}
      table.doc .r,table.doc th.r{text-align:right}
      .inv-sum{width:300px;margin:0 0 0 auto;font-size:14px;border-collapse:collapse;border:2px solid #1e3a5f}
      .inv-sum td{padding:9px 14px;border:1px solid #94a3b8;font-weight:600}
      .inv-sum .grand td{font-weight:800;font-size:17px;background:#e2e8f0;color:#0f172a}
      .inv-foot{margin-top:22px;border-top:2px solid #64748b;padding-top:10px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;font-weight:600}
      .inv-qr{width:28mm;height:28mm;border:1px solid #cbd5e1}
      .inv-sku{font-size:11px;color:#475569;font-family:ui-monospace,monospace}
      .inv-pay-badge{display:inline-block;padding:2px 8px;border:1px solid #1e3a5f;border-radius:4px;font-size:11px;font-weight:700;color:#1e3a5f;background:#f8fafc}
      .pwr{font-size:11px;color:#475569;font-weight:600}
      .doc-kpis{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
      .doc-kpis>div{border:1px solid #64748b;padding:8px 12px;min-width:110px}
      .doc-kpis .k{font-size:11px;color:#475569;text-transform:uppercase;letter-spacing:.04em;font-weight:600}
      .doc-kpis .v{font-size:15px;font-weight:700;margin-top:2px}
      .doc-notes{font-size:12px;color:#475569;margin:0 0 10px;font-weight:600}
      .stmt-parties{display:flex;gap:14px;margin:0 0 14px}
      .stmt-parties>div{flex:1;border:1px solid #64748b;padding:10px 12px;background:#fff}
      .stmt-parties h3{margin:0 0 6px;font-size:11px;letter-spacing:.1em;color:#1e3a5f;text-transform:uppercase;font-weight:700}
      .stmt-parties .who{font-size:15px;font-weight:700;margin:0 0 4px}
      .stmt-parties .meta{font-size:12px;color:#1e293b;line-height:1.45;font-weight:600}
      .stmt-band{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 12px;padding:8px 12px;background:#1e3a5f;color:#fff;font-size:13px;font-weight:600;border:1px solid #1e3a5f}
      .stmt-band strong{font-weight:700}
      .stmt-tot{width:280px;margin:14px 0 0 auto;font-size:13px;border-collapse:collapse;border:1px solid #1e3a5f}
      .stmt-tot td{padding:7px 12px;border:1px solid #94a3b8;font-weight:600}
      .stmt-tot .grand td{font-weight:700;font-size:15px;background:#f1f5f9}
      table.doc tr.statement-opening td{background:#f8fafc;font-weight:700}
      table.doc tfoot td{font-weight:700;background:#f1f5f9;border:1px solid #94a3b8}
      table.doc tfoot tr.statement-close td{font-weight:700;border-top:2px solid #1e3a5f}
      .stmt-signatures{display:flex;justify-content:space-between;gap:24px;margin-top:28px;padding-top:8px}
      .stmt-signatures>div{flex:1;text-align:center;font-size:12px;color:#334155;font-weight:600}
      .stmt-signatures .sig-line{border-top:1px solid #334155;margin:36px 8px 8px;min-height:1px}`;
  },
  wrapPrint(inner, { paper = 'a4', title = 'Print' } = {}) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${this.esc(title)}</title>
      <style>${this.printCss(paper)}</style></head><body>${inner}</body></html>`;
  },
  printFrame(html) {
    let frame = document.getElementById('erpPrintFrame');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'erpPrintFrame';
      frame.title = 'Print';
      frame.setAttribute('aria-hidden', 'true');
      Object.assign(frame.style, {
        position: 'fixed', left: '0', top: '0', width: '80mm', height: '4px',
        border: '0', opacity: '0', pointerEvents: 'none', zIndex: '-1',
      });
      document.body.appendChild(frame);
    }
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    const run = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { /* ignore */ }
    };
    const imgs = [...doc.images];
    if (!imgs.length) { setTimeout(run, 80); return; }
    let left = imgs.length;
    let started = false;
    const kick = () => {
      if (started) return;
      started = true;
      setTimeout(run, 80);
    };
    const done = () => { left -= 1; if (left <= 0) kick(); };
    imgs.forEach((img) => {
      if (img.complete) done();
      else { img.onload = done; img.onerror = done; }
    });
    setTimeout(kick, 1800);
  },
  openA4View(html) {
    document.getElementById('erpA4View')?.remove();
    const wrap = document.createElement('div');
    wrap.id = 'erpA4View';
    wrap.className = 'erp-a4-view';
    wrap.innerHTML = `<div class="erp-a4-float no-print" role="toolbar" aria-label="Print controls">
        <button type="button" class="btn btn-primary btn-sm" id="erpA4Print" title="Print (Ctrl+P)">
          <i class="bi bi-printer me-1"></i>Print <kbd>Ctrl+P</kbd>
        </button>
        <button type="button" class="btn btn-outline-light btn-sm" id="erpA4Close" title="Close (Esc)">
          <i class="bi bi-x-lg me-1"></i>Close <kbd>Esc</kbd>
        </button>
      </div>
      <iframe class="erp-a4-frame" id="erpA4Frame" title="Document preview"></iframe>`;
    document.body.appendChild(wrap);
    document.body.classList.add('erp-a4-open');
    const frame = wrap.querySelector('#erpA4Frame');
    const doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    const doPrint = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { /* ignore */ }
    };
    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      wrap.remove();
      document.body.classList.remove('erp-a4-open');
    };
    const onKey = (e) => {
      if (!document.getElementById('erpA4View')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'p') {
        e.preventDefault();
        doPrint();
      }
    };
    wrap.querySelector('#erpA4Print').onclick = doPrint;
    wrap.querySelector('#erpA4Close').onclick = close;
    document.addEventListener('keydown', onKey, true);
    wrap.tabIndex = -1;
    wrap.focus({ preventScroll: true });
  },
  contactLines(c) {
    return [c.address, c.city, c.phones ? 'Tel: ' + c.phones : '', c.email ? 'Email: ' + c.email : ''].filter(Boolean);
  },
  receiptInner(sale, qr) {
    const c = this.companyInfo();
    const items = sale.items || [];
    const cashier = (window.ERP?.session?.user?.full_name || window.ERP?.session?.user?.username || '');
    const customer = sale.customer_name || '';
    const when = this.date(sale.invoice_date || sale.created_at) || this.dateTime(new Date());
    const pay = sale.payment_type === 'credit' ? 'Credit' : 'Paid';
    const logo = c.logo ? `<img class="logo" src="${this.esc(c.logo)}" alt="">` : '';
    let sub = Number(sale.subtotal || 0);
    let tax = Number(sale.tax_amount || 0);
    let disc = Number(sale.discount_amount || 0);
    const coupon = Number(sale.coupon_amount || 0);
    const ship = Number(sale.shipping_amount || 0);
    const rows = items.map((i) => {
      const qty = Number(i.quantity ?? i.qty ?? 0);
      const price = Number(i.unit_price ?? i.price ?? 0);
      const line = Number(i.line_total ?? (qty * price));
      const name = i.product_name || i.name || '';
      if (sale.subtotal == null) sub += qty * price;
      if (sale.tax_amount == null) tax += Number(i.tax_amount || 0);
      if (sale.discount_amount == null) disc += Number(i.discount_amount || 0);
      return `<tr>
        <td class="item-name">${this.esc(name)}</td>
        <td class="c">${this.qty(qty)}</td>
        <td class="r">${this.money(line)}</td>
      </tr>`;
    }).join('');
    const paid = Number(sale.paid_amount || (sale.payment_type === 'credit' ? 0 : sale.total_amount));
    const foot = [
      `<tr><td colspan="2">Subtotal</td><td class="r">${this.money(sub)}</td></tr>`,
      `<tr><td colspan="2">Discount</td><td class="r">${disc ? '−' : ''}${this.money(disc)}</td></tr>`,
      coupon ? `<tr><td colspan="2">Coupon</td><td class="r">−${this.money(coupon)}</td></tr>` : '',
      ship ? `<tr><td colspan="2">Shipping</td><td class="r">${this.money(ship)}</td></tr>` : '',
      `<tr class="grand"><td colspan="2">TOTAL</td><td class="r">${this.money(sale.total_amount)}</td></tr>`,
      `<tr><td colspan="2">${this.esc(pay)}</td><td class="r">${this.money(paid)}</td></tr>`,
    ].filter(Boolean);
    return `<div class="ticket">
      <div class="center">${logo}
        <div class="co-name">${this.esc(c.name)}</div>
        <div class="muted">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div>
      </div>
      <hr>
      <div>RECEIPT ${this.esc(sale.invoice_no || '')}</div>
      <div class="muted">${this.esc(String(when))}${cashier ? '<br>Cashier: ' + this.esc(cashier) : ''}${customer ? '<br>Customer: ' + this.esc(this.patientDisplayName({ customer_name: customer, name: customer })) : ''}</div>
      <hr>
      <table>
        <thead><tr><th>Item</th><th class="c">Qty</th><th class="r">Total</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3">No items</td></tr>'}</tbody>
      </table>
      <hr>
      <table>${foot.join('')}</table>
      <hr>
      ${qr ? `<img class="qr" src="${this.esc(qr)}" alt="QR">` : ''}
      <div class="center">${this.esc(c.thankYou)}</div>
      <div class="center pwr">Powered by ${this.esc(c.short)}</div>
    </div>`;
  },
  /** A4 pharmacy / inventory sales invoice for POS (replaces narrow thermal ticket). */
  posSalesInvoiceInner(sale, qr, logoSrc) {
    const c = this.companyInfo();
    const items = sale.items || [];
    const ctx = (window.ERP && ERP.session && ERP.session.context) || {};
    const cashier = sale.cashier_name || (ERP.session?.user?.full_name || ERP.session?.user?.username || '');
    const branch = sale.branch_name || ctx.branch_name || ctx.branch || '';
    const location = sale.location_name || ctx.location_name || ctx.location || '';
    const when = sale.invoice_date || sale.created_at || new Date();
    const customer = this.patientDisplayName({
      customer_name: sale.customer_name,
      name: sale.customer_name,
    }) || sale.customer_name || 'Walk-in customer';
    const custPhone = sale.customer_phone || '';
    let payType = sale.payment_type === 'credit' ? 'On account (credit)' : 'Paid';
    const notePay = String(sale.notes || '').match(/^Paid to\s+(.+?)(?:;|$)/i);
    if (notePay) payType = notePay[1].trim();
    else if (sale.payment_type !== 'credit') payType = 'Cash / card / mobile';
    const paid = Number(sale.paid_amount ?? (sale.payment_type === 'credit' ? 0 : sale.total_amount));
    const change = Math.max(0, paid - Number(sale.total_amount || 0));
    let sub = Number(sale.subtotal);
    if (!Number.isFinite(sub)) {
      sub = items.reduce((s, i) => s + Number(i.line_total ?? (Number(i.quantity ?? i.qty ?? 0) * Number(i.unit_price ?? i.price ?? 0))), 0);
    }
    let tax = Number(sale.tax_amount);
    if (!Number.isFinite(tax)) {
      tax = items.reduce((s, i) => s + Number(i.tax_amount || 0), 0);
    }
    const disc = Number(sale.discount_amount || 0);
    const coupon = Number(sale.coupon_amount || 0);
    const ship = Number(sale.shipping_amount || 0);
    const rows = items.map((i, n) => {
      const qty = Number(i.quantity ?? i.qty ?? 0);
      const price = Number(i.unit_price ?? i.price ?? 0);
      const lineDisc = Number(i.discount_amount || 0);
      const line = Number(i.line_total ?? Math.max(0, qty * price - lineDisc));
      const sku = i.sku || i.product_sku || '';
      const unit = i.unit_name || i.unit || '';
      const name = i.product_name || i.name || '';
      return `<tr>
        <td>${n + 1}</td>
        <td>${sku ? `<span class="inv-sku">${this.esc(sku)}</span><br>` : ''}${this.esc(name)}</td>
        <td>${this.esc(unit || '—')}</td>
        <td class="r">${this.qty(qty)}</td>
        <td class="r">${this.money(price)}</td>
        <td class="r">${lineDisc ? '−' + this.money(lineDisc) : '—'}</td>
        <td class="r">${this.money(line)}</td>
      </tr>`;
    }).join('');
    const taxRow = tax > 0.0001 ? `<tr><td>Tax</td><td class="r">${this.money(tax)}</td></tr>` : '';
    const metaBits = [
      c.tax ? 'Tax ID: ' + c.tax : '',
      branch ? 'Branch: ' + branch : '',
      location ? 'Store: ' + location : '',
    ].filter(Boolean);
    const posExtra = `<span class="inv-pay-badge">${this.esc(sale.invoice_type === 'pos' || !sale.invoice_type ? 'POS SALE' : String(sale.invoice_type).toUpperCase())}</span>`
      + (metaBits.length ? `<div class="inv-meta" style="margin-top:6px;text-align:right">${metaBits.map((l) => this.esc(l)).join('<br>')}</div>` : '');
    const isCredit = sale.payment_type === 'credit';
    const paidLabel = isCredit ? 'Amount paid' : 'Paid';
    return `<div class="sheet sheet-pos">
      <div class="sheet-body">
      <div class="inv-top">
        <div>${this.invPrintBrandBlock(c, logoSrc, { stmt: true })}</div>
        ${this.invPrintHeadRight({
          title: 'SALES INVOICE',
          invNo: sale.invoice_no || '',
          date: when,
          due: sale.due_date || '',
          qr,
          extraHtml: posExtra,
        })}
      </div>
      <div class="inv-box">
        <div><h3>CUSTOMER</h3>
          <div class="inv-party-name">${this.esc(customer)}</div>
          <span class="inv-meta">${custPhone ? this.esc(custPhone) : ''}</span></div>
        <div><h3>PAYMENT &amp; STAFF</h3>
          <div class="inv-detail-line"><span>Payment:</span> <strong>${this.esc(payType)}</strong></div>
          ${cashier ? `<div class="inv-detail-line"><span>Cashier:</span> <strong>${this.esc(cashier)}</strong></div>` : ''}
          ${sale.notes ? `<div class="inv-detail-line"><span>Note:</span> ${this.esc(String(sale.notes).slice(0, 120))}</div>` : ''}</div>
      </div>
      <table class="doc">
        <thead><tr>
          <th style="width:28px">#</th>
          <th>Product / SKU</th>
          <th style="width:52px">Unit</th>
          <th class="r" style="width:48px">Qty</th>
          <th class="r" style="width:72px">Unit price</th>
          <th class="r" style="width:64px">Disc.</th>
          <th class="r" style="width:80px">Amount</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="7">No line items</td></tr>'}</tbody>
      </table>
      <div class="inv-sum-block">
        ${this.posInvoicePrintStamp(sale)}
        <table class="inv-sum">
          <tr><td>Subtotal</td><td class="r">${this.money(sub)}</td></tr>
          <tr><td>Discount</td><td class="r">${disc ? '−' + this.money(disc) : this.money(0)}</td></tr>
          ${coupon ? `<tr><td>Coupon</td><td class="r">−${this.money(coupon)}</td></tr>` : ''}
          ${ship ? `<tr><td>Shipping</td><td class="r">${this.money(ship)}</td></tr>` : ''}
          ${taxRow}
          <tr class="grand"><td>Total</td><td class="r">${this.money(sale.total_amount)}</td></tr>
          <tr><td>${paidLabel}</td><td class="r">${this.money(paid)}</td></tr>
          ${change > 0.009 ? `<tr><td>Change</td><td class="r">${this.money(change)}</td></tr>` : ''}
        </table>
      </div>
      </div>
      ${this.printDocFooter(c, { powered: c.powered || c.short })}
    </div>`;
  },
  invoiceInner(data, qr, logoSrc) {
    const c = this.companyInfo();
    const inv = data.invoice || data;
    const cu = data.customer || data.supplier || {};
    const co = data.company || {};
    const items = inv.items || [];
    const name = c.name || co.name || '';
    const billTitle = data.billLabel || (data.supplier ? 'SUPPLIER' : (data.customer || inv.customer_id ? 'PATIENT' : 'BILL TO'));
    const docTitle = data.docTitle || 'INVOICE';
    let tax = 0;
    const rows = items.map((i, n) => {
      const qty = Number(i.quantity || 0);
      const price = Number(i.unit_price ?? i.unit_cost ?? i.price ?? 0);
      const line = Number(i.line_total ?? (qty * price));
      tax += Number(i.tax_amount || 0);
      return `<tr><td>${n + 1}</td><td>${this.esc(i.product_name || '')}</td><td class="r">${this.qty(qty)}</td><td class="r">${this.money(price)}</td><td class="r">${this.money(line)}</td></tr>`;
    }).join('');
    const discount = Number(inv.discount_amount || 0);
    let sub = Number(inv.subtotal);
    if (!Number.isFinite(sub) || sub <= 0) {
      sub = items.reduce((s, i) => s + Number(i.line_total ?? (Number(i.quantity || 0) * Number(i.unit_price ?? i.unit_cost ?? 0))), 0);
    }
    const total = Number(inv.total_amount ?? Math.max(0, sub - discount + tax));
    const refLine = inv.doc_reference || inv.supplier_reference || '';
    return `<div class="sheet sheet-pos">
      <div class="sheet-body">
      <div class="inv-top">
        <div>${this.invPrintBrandBlock(c, logoSrc, { stmt: true })}</div>
        ${this.invPrintHeadRight({
          title: docTitle,
          invNo: inv.invoice_no || inv.po_no || inv.grn_no || '',
          date: inv.invoice_date || inv.po_date || inv.grn_date || '',
          due: inv.due_date || '',
          qr,
        })}
      </div>
      <div class="inv-box">
        <div><h3>${this.esc(billTitle)}</h3>
          <div class="inv-party-name">${this.esc(cu.name || inv.customer_name || inv.supplier_name || '—')}</div>
          <span class="inv-meta">${[cu.phone, cu.address, cu.city].filter(Boolean).map((x) => this.esc(x)).join('<br>')}</span></div>
        <div><h3>DETAILS</h3>
          ${refLine ? `<div class="inv-detail-line"><span>Ref:</span> <strong>${this.esc(refLine)}</strong></div>` : ''}
          ${inv.source && inv.source.label ? `<div class="inv-detail-line"><span>Source:</span> <strong>${this.esc(inv.source.label)}${inv.source.ref ? ' · ' + this.esc(inv.source.ref) : ''}</strong></div>` : ''}
          ${!refLine && !(inv.source && inv.source.label) ? '<span class="inv-meta">—</span>' : ''}</div>
      </div>
      <table class="doc">
        <thead><tr><th>No</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Total</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No items</td></tr>'}</tbody>
      </table>
      <div class="inv-sum-block">
        ${this.invPrintStatusStamp(inv)}
        <table class="inv-sum">
          <tr><td>Subtotal</td><td class="r">${this.money(sub)}</td></tr>
          <tr><td>Discount</td><td class="r">${discount ? '−' : ''}${this.money(discount)}</td></tr>
          ${Number(inv.shipping_amount) ? `<tr><td>Shipping</td><td class="r">${this.money(inv.shipping_amount)}</td></tr>` : ''}
          <tr class="grand"><td>TOTAL</td><td class="r">${this.money(total)}</td></tr>
        </table>
      </div>
      </div>
      ${this.printDocFooter(c)}
    </div>`;
  },
  async printReceipt(sale) {
    if (!sale) return this.toast('No receipt to print', 'warning');
    const saleId = sale.id || sale.invoice_id;
    const link = saleId ? this.frontendAppUrl('sales/invoices/' + saleId) : '';
    const [qr, logoSrc] = await Promise.all([
      this.qrUrl(link || [sale.invoice_no || '', sale.total_amount || '', sale.invoice_date || ''].join('|')),
      this.resolveDocLogoSrc(),
    ]);
    this.openA4View(this.wrapPrint(this.posSalesInvoiceInner(sale, qr, logoSrc), { paper: 'a4', title: sale.invoice_no || 'Sales invoice' }));
  },
  /**
   * Official payment receipt — the paper the cashier hands over for one payment
   * voucher or one counter sale. Same facts as the payments register: receipt
   * no, patient, what the money was for, account/method, status, amount and who
   * took it. Printed on A4 through the shared preview (Print / Ctrl+P).
   */
  async printPaymentReceipt(p) {
    if (!p) return this.toast('No payment to print', 'warning');
    const c = this.companyInfo();
    const logoSrc = await this.resolveDocLogoSrc();
    const kind = String(p.row_kind || 'payment');
    const isOut = String(p.direction || 'in') === 'out';
    const isSupplier = String(p.party_type || '') === 'supplier';
    const receiptNo = String(p.payment_no || p.receipt_no || '');
    const when = p.created_at || p.payment_date || '';
    const patient = p.party_name || p.customer_name || p.supplier_name || (kind === 'cash_sale' ? 'Walk-in customer' : '—');
    const phone = p.party_phone || p.customer_phone || p.phone || '';
    const method = p.money_account_name || p.method_name || '—';
    const purpose = p.purpose_label || p.payment_type_label || '';
    const description = p.description || (purpose ? 'Payment for: ' + purpose : '');
    const status = String(p.status || '').toUpperCase();
    const cashier = p.user_full_name || p.username || p.posted_by_name || '';
    const cur = (typeof ERP !== 'undefined' && ERP?.session?.company?.currency_symbol) || '$';
    const mark = this.esc(String(c.short || c.name || 'C').charAt(0));
    const src = this.printImgSrc(logoSrc);
    const logo = src
      ? `<img class="rcpt-logo" src="${src}" alt="" onerror="this.style.display='none';this.nextElementSibling?.classList.remove('rcpt-mark-hidden')">
         <div class="rcpt-mark rcpt-mark-hidden">${mark}</div>`
      : `<div class="rcpt-mark">${mark}</div>`;
    const statusTone = /PAID|POSTED|COMPLETED|APPROVED/i.test(status) ? 'ok' : (/PARTIAL|DRAFT|PENDING/i.test(status) ? 'warn' : '');
    const thanks = `Thank you for choosing ${this.esc(c.short || c.name || 'us')}. We wish you a quick recovery!`;
    const inner = `<div class="sheet rcpt">
      <style>${this.paymentReceiptCss()}</style>
      <div class="rcpt-top">
        <div class="rcpt-brand">${logo}
          <div>
            <div class="rcpt-co">${this.esc(c.legal || c.name || '')}</div>
            <div class="rcpt-addr">${[c.address, c.city, c.phones ? 'Phone: ' + c.phones : '', c.email]
              .filter(Boolean).map((l) => this.esc(l)).join('<br>')}</div>
          </div>
        </div>
        <div class="rcpt-title"><h1>Official Receipt</h1><span>Clinical Center</span></div>
      </div>
      <table class="rcpt-meta">
        <tr>
          <th>Receipt No:</th><td class="strong">${this.esc(receiptNo ? '#' + receiptNo : '—')}</td>
          <th>Date:</th><td>${this.esc(when ? this.dateTime(when) : '—')}</td>
        </tr>
        <tr>
          <th>${isSupplier ? 'Supplier Name' : 'Patient Name'}:</th><td>${this.esc(patient)}</td>
          <th>Phone:</th><td>${this.esc(phone || '—')}</td>
        </tr>
        <tr><th>Payment For:</th><td colspan="3">${this.esc(description || '—')}</td></tr>
        <tr>
          <th>Payment Method:</th><td>${this.esc(method)}</td>
          <th>Status:</th><td><span class="rcpt-status ${statusTone}">${this.esc(status || '—')}</span></td>
        </tr>
      </table>
      <div class="rcpt-amount">
        <span>${isOut ? 'Amount Paid Out' : 'Amount Paid'}</span>
        <strong>${isOut ? '− ' : ''}${cur}${this.money(p.amount)}</strong>
      </div>
      <div class="rcpt-sign">
        <div class="rcpt-sign-line"></div>
        <span>Cashier Signature</span>
        <b>${this.esc(cashier || '—')}</b>
      </div>
      <div class="rcpt-thanks">${thanks}</div>
    </div>`;
    this.openA4View(this.wrapPrint(inner, { paper: 'a4', title: 'Receipt ' + receiptNo }));
  },
  /** Print styles for the payment receipt (kept next to the sheet it styles). */
  paymentReceiptCss() {
    return `
      .rcpt{font-family:"Segoe UI",Arial,sans-serif;color:#0f172a}
      .rcpt-top{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;border-bottom:2px solid #0f172a;padding-bottom:12px}
      .rcpt-brand{display:flex;gap:12px;align-items:flex-start}
      .rcpt-logo{max-height:62px;max-width:150px;object-fit:contain}
      .rcpt-mark{width:52px;height:52px;border-radius:8px;background:#1e3a5f;color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700}
      .rcpt-mark-hidden{display:none!important}
      .rcpt-co{font-size:17px;font-weight:700;line-height:1.25}
      .rcpt-addr{font-size:11.5px;color:#475569;line-height:1.5;margin-top:2px}
      .rcpt-title{text-align:right}
      .rcpt-title h1{margin:0;font-size:20px;letter-spacing:.08em;text-transform:uppercase;color:#1e3a5f}
      .rcpt-title span{display:block;margin-top:3px;font-size:12px;color:#475569;font-weight:600}
      .rcpt-meta{width:100%;border-collapse:collapse;margin:16px 0 0}
      .rcpt-meta th{width:118px;text-align:left;font-size:11.5px;color:#475569;font-weight:600;padding:5px 0;vertical-align:top;white-space:nowrap}
      .rcpt-meta td{font-size:12.5px;padding:5px 12px 5px 0;vertical-align:top;border-bottom:1px dotted #cbd5e1}
      .rcpt-meta td.strong{font-weight:700}
      .rcpt-status{display:inline-block;padding:2px 10px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:.05em;border:1px solid #cbd5e1;color:#334155}
      .rcpt-status.ok{background:#dcfce7;color:#166534;border-color:#86efac}
      .rcpt-status.warn{background:#fef9c3;color:#854d0e;border-color:#fde68a}
      .rcpt-amount{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:18px;padding:12px 16px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc}
      .rcpt-amount span{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#475569;font-weight:700}
      .rcpt-amount strong{font-size:22px;font-variant-numeric:tabular-nums}
      .rcpt-sign{margin-top:46px;display:flex;flex-direction:column;align-items:flex-end;gap:2px}
      .rcpt-sign-line{width:210px;border-top:1px solid #334155;margin-bottom:5px}
      .rcpt-sign span{font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.06em}
      .rcpt-sign b{font-size:12.5px}
      .rcpt-thanks{margin-top:26px;padding-top:12px;border-top:1px solid #cbd5e1;text-align:center;font-size:11.5px;color:#334155}`;
  },
  async printInvoiceDoc(data) {
    const inv = data?.invoice || data;
    if (!inv) return this.toast('No invoice to print', 'warning');
    const payload = { ...(data || {}) };
    if (!payload.docRoute && inv.id) payload.docRoute = 'sales/invoices/' + inv.id;
    const link = this.resolveDocumentQrUrl(payload);
    const [qr, logoSrc] = await Promise.all([
      this.qrUrl(link || [inv.invoice_no || '', inv.total_amount || '', inv.invoice_date || ''].join('|')),
      this.resolveDocLogoSrc(),
    ]);
    this.openA4View(this.wrapPrint(this.invoiceInner(data, qr, logoSrc), { paper: 'a4', title: inv.invoice_no || 'Invoice' }));
  },
  docHeader(title, subtitle = '', opts = {}) {
    const b = this.brand();
    const mark = this.esc(String(b.system_short_name || b.system_name || 'A').charAt(0));
    const logoSrc = opts.logoSrc || this.logoUrl('print');
    const logo = logoSrc
      ? `<img class="doc-logo" src="${this.printImgSrc(logoSrc)}" alt="" onerror="this.style.display='none';this.nextElementSibling?.classList.remove('doc-mark-hidden')">`
        + `<div class="doc-mark doc-mark-hidden">${mark}</div>`
      : `<div class="doc-mark">${mark}</div>`;
    const phones = [b.phone, b.phone_2].filter(Boolean).join(' / ');
    const headName = b.legal_name || b.system_name || '';
    const co = (window.ERP && ERP.session && ERP.session.company) || {};
    const addr = String(b.address || co.address || '').trim();
    const loc = this.formatLocation(b.city || co.city, b.country || co.country, addr);
    const metaLines = [addr, loc, phones ? 'Tel: ' + phones : '', b.email ? 'Email: ' + b.email : ''].filter(Boolean);
    const fin = opts.financial === true;
    return `<header class="doc-head${fin ? ' doc-head-fin' : ''}">
      <div class="doc-brand">${logo}
        <div>
          <div class="doc-name">${this.esc(headName)}</div>
          <div class="doc-meta">${metaLines.map((l) => this.esc(l)).join('<br>')}</div>
        </div>
      </div>
      <div class="doc-title-block">
        <h1>${this.esc(title)}</h1>
        ${subtitle ? `<p>${this.esc(subtitle)}</p>` : ''}
        <p class="doc-printed">Printed ${this.dateTime(new Date())}</p>
      </div>
    </header>`;
  },
  async printDoc({
    title,
    subtitle = '',
    columns = [],
    rows = [],
    fields = [],
    landscape = false,
    notes = '',
    kpis = [],
    blankEmpty = false,
    financial = false,
    minimalFooter = false,
    columnLabels = {},
  } = {}) {
    const logoSrc = await this.resolveDocLogoSrc();
    const c = this.companyInfo();
    const cellOpts = { blankEmpty };
    let body = '';
    if (fields.length) {
      body = `<table class="doc">${fields.map((f) => `<tr><td>${this.esc(f[0])}</td><td>${f[1] ?? (blankEmpty ? '' : '—')}</td></tr>`).join('')}</table>`;
    } else {
      const cols = columns.length ? columns : (rows[0] ? Object.keys(rows[0]) : []);
      const th = (col) => this.esc(columnLabels[col] || this.humanize(col));
      const tdClass = (col) => (/detail|total|amount|balance|debit|credit|cost|value|qty|quantity/i.test(String(col)) ? ' class="r"' : '');
      body = `<table class="doc doc-fin"><thead><tr>${cols.map((col) => `<th${tdClass(col)}>${th(col)}</th>`).join('')}</tr></thead>
        <tbody>${rows.length ? rows.map((r) => `<tr>${cols.map((col) => `<td${tdClass(col)}>${this.cell(col, r[col], cellOpts)}</td>`).join('')}</tr>`).join('') : '<tr><td colspan="' + Math.max(cols.length, 1) + '">No rows</td></tr>'}</tbody></table>`;
    }
    const kpiHtml = (kpis || []).length
      ? `<div class="doc-kpis">${kpis.map((k) => `<div><div class="k">${this.esc(k.label)}</div><div class="v">${k.value}</div></div>`).join('')}</div>`
      : '';
    const notesHtml = notes ? `<p class="doc-notes">${this.esc(notes)}</p>` : '';
    const inner = `<div class="sheet${financial ? ' sheet-fin' : ''}">
      <div class="sheet-body">${this.docHeader(title, subtitle, { financial, logoSrc })}${kpiHtml}${notesHtml}${body}</div>
      ${minimalFooter ? this.printDocFooter(c, { thankYou: '' }) : this.printDocFooter(c)}
    </div>`;
    this.openA4View(this.wrapPrint(inner, { paper: landscape ? 'a4-land' : 'a4', title }));
  },
  /* ==========================================================================
     STATEMENT ENGINE — one canonical statement renderer for every ledger.
     It consumes the StatementService envelope
       { meta, account, columns, opening, rows, summary, kpis, notes, warnings }
     so a wallet, a cash box, a bank account, a GL account, a whole chart and a
     party statement all read exactly the same way on screen and on A4 paper.

       screen   UI.statementHtml(data, { back, actions, filters })
       print    UI.printStatement(data)   → A4 preview / PDF
       sheet    UI.statementSheet(data)   → the printable sheet markup
     ========================================================================== */
  STATEMENT_LEDGER_KINDS: ['customer', 'supplier', 'account'],
  /** Party and GL books are pure ledgers (Debit/Credit); wallets read In/Out. */
  isLedgerStatement(kind) {
    return this.STATEMENT_LEDGER_KINDS.indexOf(String(kind || '').toLowerCase()) >= 0;
  },
  statementTone(tone) {
    const map = { in: 'success', out: 'danger', strong: 'primary', warn: 'warning', muted: 'secondary' };
    return map[String(tone || '').toLowerCase()] || 'primary';
  },
  statementIcon(label) {
    const key = String(label || '').toLowerCase();
    if (key.indexOf('opening') === 0) return 'bi-door-open';
    if (key.indexOf('debit') === 0) return 'bi-arrow-up-right';
    if (key.indexOf('credit') === 0) return 'bi-arrow-down-left';
    if (key.indexOf('closing') === 0) return 'bi-safe2';
    if (key.indexOf('lines') === 0) return 'bi-list-ol';
    if (key.indexOf('void') === 0) return 'bi-slash-circle';
    if (key.indexOf('before') === 0) return 'bi-clock-history';
    return 'bi-dot';
  },
  /** The engine column set, plus Account when one book spans many accounts. */
  statementColumns(d = {}) {
    const cols = (d.columns || []).map((c) => ({ ...c }));
    if (!cols.length) return cols;
    const multi = (d.rows || []).some((r) => String(r.account || '').trim() !== '');
    if (multi && !cols.some((c) => c.key === 'account')) {
      const at = cols.findIndex((c) => c.key === 'particulars');
      cols.splice(at < 0 ? cols.length : at + 1, 0, { key: 'account', label: 'Account', align: 'l', type: 'text' });
    }
    return cols;
  },
  /** One statement cell. Mode decides print (plain A4 table) or screen (Bootstrap table). */
  statementCell(col, row, mode = 'screen') {
    const print = mode === 'print';
    const v = row ? row[col.key] : null;
    const right = col.align === 'r';
    const cls = print ? (right ? ' class="r"' : '') : (right ? ' class="text-end text-nowrap"' : '');
    if (col.type === 'money') {
      const n = Number(v || 0);
      return `<td${cls}>${n ? this.money(n) : '<span class="text-muted">—</span>'}</td>`;
    }
    if (col.type === 'date') {
      return `<td${print ? '' : ' class="text-nowrap"'}>${this.esc(this.date(v) || v || '—')}</td>`;
    }
    if (col.key === 'ref' && row && row.link && row.link.type && row.link.id && !print) {
      const text = v === null || v === undefined || v === '' ? 'View' : v;
      return `<td>${this.entityLink(row.link.type, row.link.id, text)}</td>`;
    }
    return `<td${cls}>${this.esc(v === null || v === undefined || v === '' ? '—' : v)}</td>`;
  },

  /** Opening line, then every movement with its running balance, then the totals block. */
  statementRows(d = {}, cols, mode = 'screen') {
    const print = mode === 'print';
    const span = Math.max(cols.length, 1);
    const opening = d.opening || {};
    const meta = d.meta || {};
    const openingAmt = Number(opening.amount || 0);
    const allDates = !!meta.all_dates;
    const suffix = allDates ? '' : ' — carried in before this period';
    const label = (opening.label || 'Opening balance') + (opening.date ? ' · ' + this.date(opening.date) : '');
    const rows = [];
    if (Math.abs(openingAmt) > 0.0001) {
      rows.push(print
        ? `<tr class="statement-opening"><td colspan="${span - 1}">${this.esc(label)}${this.esc(suffix)}</td><td class="r">${this.money(openingAmt)}</td></tr>`
        : `<tr class="statement-opening"><td colspan="${span - 1}"><strong>${this.esc(label)}</strong>${suffix ? `<span class="text-muted">${this.esc(suffix)}</span>` : ''}</td><td class="text-end text-nowrap"><strong>${this.money(openingAmt)}</strong></td></tr>`);
    }
    const lines = d.rows || [];
    if (!lines.length) {
      rows.push(print
        ? `<tr><td colspan="${span}" style="text-align:center;color:#64748b;padding:14px">No movement in this period.</td></tr>`
        : `<tr><td colspan="${span}" class="text-center text-muted py-3">No movement in this period.</td></tr>`);
    }
    lines.forEach((r) => {
      rows.push(`<tr>${cols.map((c) => this.statementCell(c, r, mode)).join('')}</tr>`);
    });
    return rows.join('');
  },
  /** One totals row, with each figure placed under the column that owns it.
      Leading and trailing blanks collapse into colspans so every row lines up with the header. */
  statementTotalsRow(label, values, cols, mode, cls = '') {
    const cells = new Array(cols.length).fill(null);
    Object.keys(values).forEach((key) => {
      const i = cols.findIndex((c) => c.key === key);
      if (i >= 0) cells[i] = `<td class="${mode === 'print' ? 'r' : 'text-end text-nowrap'}">${this.money(values[key])}</td>`;
    });
    let last = cells.length - 1;
    while (last >= 0 && cells[last] === null) last -= 1;
    if (last < 0) return '';
    let lead = 0;
    while (lead <= last && cells[lead] === null) lead += 1;
    const pad = cells.length - 1 - last;
    const out = [];
    if (lead > 0) out.push(`<td colspan="${lead}">${this.esc(label)}</td>`);
    for (let i = lead; i <= last; i += 1) out.push(cells[i] === null ? '<td></td>' : cells[i]);
    if (pad > 0) out.push(`<td colspan="${pad}"></td>`);
    return `<tr${cls ? ` class="${cls}"` : ''}>${out.join('')}</tr>`;
  },
  /** Period debit/credit totals + the closing balance the running column ends on. */
  statementTotals(d = {}, cols, mode = 'screen') {
    const s = d.summary || {};
    const hasBalance = cols.some((c) => c.key === 'balance');
    const first = this.statementTotalsRow('Totals (this period)', { debit: s.debit, credit: s.credit }, cols, mode);
    if (!hasBalance) return first;
    return first + this.statementTotalsRow(s.balance_label || 'Closing balance', { balance: s.closing }, cols, mode, 'statement-close');
  },
  /** The statement table itself — same rows, same order, same totals in both modes. */
  statementTable(d = {}, mode = 'screen') {
    const print = mode === 'print';
    const cols = this.statementColumns(d);
    const head = cols.map((col) => (print
      ? `<th${col.align === 'r' ? ' class="r"' : ''}>${this.esc(col.label)}</th>`
      : `<th class="${col.align === 'r' ? 'text-end' : ''}">${this.esc(col.label)}</th>`)).join('');
    return `<table class="${print ? 'doc statement-table' : 'table table-hover align-middle w-100 statement-table'}">
      <thead><tr>${head}</tr></thead>
      <tbody>${this.statementRows(d, cols, mode)}</tbody>
      <tfoot>${this.statementTotals(d, cols, mode)}</tfoot>
    </table>`;
  },

  /** The printable A4 sheet — the same sheet invoices use, so every print matches. */
  statementSheet(d = {}, logoSrc) {
    const c = this.companyInfo();
    const meta = d.meta || {};
    const acc = d.account || {};
    const mrnLine = (acc.lines || []).find((l) => String(l[0] || '').toLowerCase() === 'mrn');
    const mrn = mrnLine ? String(mrnLine[1] || '').trim() : '';
    const noteRows = (d.notes || []).filter((n) => {
      const t = String(n || '').trim();
      if (!t) return false;
      if (/^patient\s*:/i.test(t)) return false;
      return true;
    });
    const notes = noteRows.map((n) => `<p class="doc-notes stmt-note">${this.esc(n)}</p>`).join('');
    const warns = (d.warnings || []).length
      ? `<p class="doc-notes stmt-warn"><strong>Check before printing:</strong><br>${d.warnings.map((w) => this.esc(w)).join('<br>')}</p>`
      : '';
    const periodLine = meta.period ? `<span class="inv-stmt-period">${this.esc(meta.period)}</span>` : '';
    const headExtra = `<div class="inv-stmt-party">
        <strong>${this.esc(acc.name || meta.subtitle || '')}</strong>
        ${mrn && mrn !== '—' ? `<div class="inv-stmt-mrn">MRN ${this.esc(mrn)}</div>` : ''}
        ${periodLine ? `<div class="inv-stmt-mrn">${periodLine}</div>` : ''}
      </div>`;
    const genParts = [meta.generated_by, meta.generated_at].filter(Boolean);
    const genLine = genParts.length ? `Generated ${genParts.join(' · ')}` : '';
    return `<div class="sheet sheet-stmt">
      <div class="sheet-body">
      <div class="inv-top stmt-top">
        <div>${this.invPrintBrandBlock(c, logoSrc || c.logoPrint, { stmt: true })}</div>
        ${this.invPrintHeadRight({
          title: meta.title || 'ACCOUNT STATEMENT',
          invNo: '',
          date: '',
          due: '',
          qr: '',
          extraHtml: headExtra,
        })}
      </div>
      ${warns}${notes}
      ${this.statementTable(d, 'print')}
      </div>
      ${this.printDocFooter(c, { generated: genLine })}
    </div>`;
  },
  /** Open the A4 preview (Print / PDF) for a statement envelope. */
  async printStatement(d = {}) {
    if (!d || !d.meta) return this.toast('Nothing to print', 'warning');
    const cols = this.statementColumns(d);
    const landscape = !!(d.meta.landscape || cols.length > 7);
    const title = (d.meta.title || 'Statement') + (d.account?.name ? ' — ' + d.account.name : '');
    const logoSrc = await this.resolveDocLogoSrc();
    this.openA4View(this.wrapPrint(this.statementSheet(d, logoSrc), { paper: landscape ? 'a4-land' : 'a4', title }));
  },
  statementPeriodLabel(from, to) {
    const f = String(from || '').trim();
    const t = String(to || '').trim();
    if (f && t) return `${this.date(f) || f} — ${this.date(t) || t}`;
    if (f) return `From ${this.date(f) || f}`;
    if (t) return `To ${this.date(t) || t}`;
    return 'All dates';
  },
  statementQueryFromRange(from, to) {
    const qs = new URLSearchParams();
    const f = String(from || '').trim();
    const t = String(to || '').trim();
    const today = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const end = t || `${today.getFullYear()}-${p(today.getMonth() + 1)}-${p(today.getDate())}`;
    if (!f && !t) {
      qs.set('all', '1');
      qs.set('to', end);
    } else {
      if (f) qs.set('from', f);
      qs.set('to', end);
    }
    return qs;
  },
  defaultStatementColumns() {
    return [
      { key: 'date', label: 'Date', align: 'l', type: 'date', width: '9%' },
      { key: 'type', label: 'Type', align: 'l', type: 'text', width: '11%' },
      { key: 'ref', label: 'Reference', align: 'l', type: 'text', width: '13%' },
      { key: 'particulars', label: 'Particulars', align: 'l', type: 'text', width: '33%' },
      { key: 'debit', label: 'Debit (Out)', align: 'r', type: 'money', width: '10%' },
      { key: 'credit', label: 'Credit (In)', align: 'r', type: 'money', width: '10%' },
      { key: 'balance', label: 'Balance', align: 'r', type: 'money', width: '14%' },
    ];
  },
  /** Patient account statement — same A4 engine as customer AR when linked; else clinic ledger. */
  async printPatientClinicLedger(patient, { from = '', to = '' } = {}) {
    if (!patient) return this.toast('Nothing to print', 'warning');
    const custId = Number(patient.customer_id || 0);
    if (custId > 0) {
      try {
        const qs = this.statementQueryFromRange(from, to);
        qs.set('customer_id', String(custId));
        const env = (await AppAPI.get('/statements/customer?' + qs.toString())).data;
        env.meta = { ...(env.meta || {}), title: 'PATIENT ACCOUNT STATEMENT', subtitle: patient.full_name || '' };
        env.account = {
          ...(env.account || {}),
          name: env.account?.name || patient.full_name || '',
          type_label: env.account?.type_label || 'Patient',
          lines: [
            ...(env.account?.lines || []),
            ...(patient.mrn ? [['MRN', patient.mrn]] : []),
          ],
        };
        this.printStatement(env);
        return;
      } catch (err) {
        this.toast(err.message || 'Could not load customer statement; printing clinic ledger.', 'warning');
      }
    }
    const all = patient.ledger || [];
    const filtered = this.filterPatientLedgerByRange(all, from, to);
    const opening = from ? this.patientLedgerOpeningBalance(all, from) : 0;
    let run = opening;
    let debitSum = 0;
    let creditSum = 0;
    const rows = filtered.map((r) => {
      const debit = Number(r.charged) || 0;
      const credit = Number(r.paid) || 0;
      debitSum += debit;
      creditSum += credit;
      run += debit - credit;
      const entity = r.entity || '';
      const eid = Number(r.entity_id || 0);
      const link = entity === 'invoice' && eid ? { type: 'sales_invoice', id: eid }
        : (entity === 'payment' && eid ? { type: 'payment', id: eid }
          : (entity === 'lab_order' && eid ? { type: 'lab_order', id: eid } : null));
      return {
        date: String(r.at || '').slice(0, 10),
        type: r.label || r.type || '',
        ref: r.ref || '',
        particulars: r.description || '',
        debit,
        credit,
        balance: run,
        link,
      };
    });
    const f = patient.financial_summary || {};
    this.printStatement({
      meta: {
        kind: 'customer',
        title: 'PATIENT ACCOUNT STATEMENT',
        period: this.statementPeriodLabel(from, to),
        generated_at: this.dateTime(new Date()),
        generated_by: (window.ERP?.session?.user?.full_name || window.ERP?.session?.user?.username || ''),
      },
      account: {
        name: patient.full_name || 'Patient',
        type_label: 'Patient',
        lines: [
          ['MRN', patient.mrn || '—'],
          ['Phone', patient.phone || '—'],
        ],
      },
      columns: this.defaultStatementColumns(),
      opening: { amount: opening, label: 'Opening balance' },
      rows,
      summary: {
        opening,
        debit: debitSum,
        credit: creditSum,
        closing: run,
        balanced: true,
        formula: 'add',
        balance_label: 'Closing balance',
        count: rows.length,
      },
      kpis: [
        { label: 'Total billed', value: f.total_billed, type: 'money', tone: 'strong' },
        { label: 'Total paid', value: f.total_paid, type: 'money', tone: 'in' },
        { label: 'Outstanding', value: f.outstanding, type: 'money', tone: f.outstanding > 0 ? 'warn' : 'muted' },
      ],
      notes: patient.customer_id ? [] : ['Lab and clinic charges only — link a customer account for full AR.'],
    });
  },
  async printPatientClinicTable(patient, opts = {}) {
    const logoSrc = await this.resolveDocLogoSrc();
    const c = this.companyInfo();
    const cols = opts.columns || [];
    const rows = opts.rows || [];
    const head = cols.map((col) => `<th${col.align === 'right' ? ' class="r"' : ''}>${this.esc(col.title)}</th>`).join('');
    const body = rows.length
      ? rows.map((r) => `<tr>${cols.map((col) => {
        const v = r[col.key];
        const cls = col.align === 'right' ? ' class="r"' : '';
        return `<td${cls}>${this.esc(v === null || v === undefined ? '—' : v)}</td>`;
      }).join('')}</tr>`).join('')
      : `<tr><td colspan="${Math.max(cols.length, 1)}" class="text-center text-muted">No records.</td></tr>`;
    const patientLine = `<p class="inv-stmt-party"><strong>${this.esc(patient.full_name || '')}</strong>${patient.mrn ? `<br>MRN ${this.esc(patient.mrn)}` : ''}${opts.docSubtitle ? `<br><span class="text-muted">${this.esc(opts.docSubtitle)}</span>` : ''}</p>`;
    const sheet = `<div class="sheet sheet-stmt">
      <div class="sheet-body">
      <div class="inv-top">
        <div>${this.invPrintBrandBlock(c, logoSrc, { stmt: true })}</div>
        ${this.invPrintHeadRight({
          title: opts.docTitle || 'CLINIC REPORT',
          invNo: '',
          date: '',
          due: '',
          qr: '',
          extraHtml: patientLine,
        })}
      </div>
      <h3 style="margin:12px 0 8px;font-size:14px">${this.esc(opts.sectionTitle || 'Report')}</h3>
      <table class="doc"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      </div>
      ${this.printDocFooter(c)}
    </div>`;
    this.openA4View(this.wrapPrint(sheet, { paper: 'a4', title: (opts.docTitle || 'Clinic report') + (patient.full_name ? ' — ' + patient.full_name : '') }));
  },
  async printPatientClinicReport(patient) {
    const f = patient.financial_summary || {};
    await this.printPatientClinicTable(patient, {
      docTitle: 'PATIENT CLINIC SUMMARY',
      docSubtitle: 'Billing overview',
      sectionTitle: 'Financial summary',
      kpis: [
        { label: 'Total billed', value: this.money(f.total_billed) },
        { label: 'Total paid', value: this.money(f.total_paid) },
        { label: 'Outstanding', value: this.money(f.outstanding) },
      ],
      columns: [
        { key: 'metric', title: 'Metric' },
        { key: 'value', title: 'Value', align: 'right' },
      ],
      rows: [
        { metric: 'Appointments', value: String((patient.appointments || []).length) },
        { metric: 'Visits', value: String((patient.visits || []).length) },
        { metric: 'Prescriptions', value: String((patient.prescriptions || []).length) },
        { metric: 'Lab orders', value: String((patient.lab_orders || []).length) },
        { metric: 'Invoices', value: String((patient.invoices || []).length) },
      ],
    });
  },
  /** The on-screen statement: header, KPI chips, integrity line, table, notes. */
  statementHtml(d = {}, { back = true, actions = '', filters = '', subtitle = '', pills = '' } = {}) {
    const meta = d.meta || {};
    const acc = d.account || {};
    const s = d.summary || {};
    const ledger = this.isLedgerStatement(meta.kind);
    const kpiItems = (d.kpis || []).map((k) => ({
      label: k.label,
      value: k.type === 'money' ? Number(k.value || 0) : String(k.value === null || k.value === undefined ? '' : k.value),
      raw: k.type === 'money' ? Number(k.value || 0) : undefined,
      icon: this.statementIcon(k.label),
      tone: this.statementTone(k.tone),
    }));
    const warns = (d.warnings || []).map((w) => this.alertHtml(this.esc(w), 'warning')).join('');
    const notes = (d.notes || []).length
      ? `<div class="card-soft p-3 mb-3 small text-muted fst-italic">${d.notes.map((n) => this.esc(n)).join('<br>')}</div>`
      : '';
    const accLines = (acc.lines || []).length
      ? `<div class="card-soft p-3 mb-3"><div class="row g-3">${acc.lines.map((l) => `<div class="col-6 col-lg-3">
          <div class="label small text-muted text-uppercase">${this.esc(l[0])}</div>
          <div class="fw-semibold">${this.esc(l[1])}</div></div>`).join('')}</div></div>`
      : '';
    const moveTxt = s.formula === 'sub'
      ? `+ ${this.money(s.debit)} (debit) − ${this.money(s.credit)} (credit)`
      : `+ ${this.money(s.credit)} (in) − ${this.money(s.debit)} (out)`;
    const check = s.balanced === false
      ? this.alertHtml('This statement does not close: opening ' + this.money(s.opening) + ' ' + moveTxt
        + ' = ' + this.money(s.expected) + ', but the running column ends on ' + this.money(s.closing)
        + '. Check the module that owns this ledger before printing.', 'danger')
      : (ledger ? '' : `<p class="small text-muted mb-3"><i class="bi bi-check2-circle text-success me-1"></i>
        Opening ${this.money(s.opening)} ${moveTxt} = closing <strong>${this.money(s.closing)}</strong>.</p>`);
    return `${this.pageHead({
      title: meta.title || 'Statement',
      subtitle: [acc.name, meta.period, subtitle].filter(Boolean).join(' · '),
      back,
      actions: `<button class="btn btn-outline-secondary btn-sm" id="stmtEnginePrint" type="button"><i class="bi bi-printer me-1"></i>Print / PDF</button>${actions}`,
    })}
    ${pills}
    ${kpiItems.length ? this.summaryCards(kpiItems) : ''}
    <div class="mt-3">${warns}</div>
    ${check}
    ${accLines}
    ${filters}
    <div class="table-shell statement-shell mb-3">${this.statementTable(d, 'screen')}</div>
    ${notes}`;
  },

  modeToggle(key, modes = [], active) {
    const current = active || this.getMode(key, modes[0]?.id || 'table');
    return `<div class="view-modes no-print" data-mode-key="${this.esc(key)}">${(modes || []).map((m) =>
      `<button type="button" class="view-mode ${m.id === current ? 'active' : ''}" data-mode="${this.esc(m.id)}" title="${this.esc(m.label || m.id)}">
        <i class="bi ${this.esc(m.icon || 'bi-table')}"></i><span>${this.esc(m.label || m.id)}</span>
      </button>`
    ).join('')}</div>`;
  },
  getMode(key, fallback = 'table') {
    return localStorage.getItem('erp-view-' + key) || fallback;
  },
  setMode(key, mode) {
    localStorage.setItem('erp-view-' + key, mode);
    const page = document.getElementById('page');
    if (page) page.dataset.view = mode;
    document.querySelectorAll(`.view-modes[data-mode-key="${key}"] .view-mode`).forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  },
  bindModes(key, onChange) {
    document.querySelectorAll(`.view-modes[data-mode-key="${key}"] .view-mode`).forEach((b) => {
      b.onclick = () => {
        this.setMode(key, b.dataset.mode);
        if (typeof onChange === 'function') onChange(b.dataset.mode);
      };
    });
    const mode = this.getMode(key);
    this.setMode(key, mode);
    return mode;
  },
  datePresets() {
    const iso = (d) => {
      const x = d instanceof Date ? d : new Date(d);
      const p = (n) => String(n).padStart(2, '0');
      return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
    };
    const today = new Date();
    const startOfWeek = new Date(today);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const last30 = new Date(today);
    last30.setDate(today.getDate() - 29);
    const last90 = new Date(today);
    last90.setDate(today.getDate() - 89);
    return [
      { id: 'today', label: 'Today', from: iso(today), to: iso(today) },
      { id: 'yesterday', label: 'Yesterday', from: iso(yesterday), to: iso(yesterday) },
      { id: 'week', label: 'This week', from: iso(startOfWeek), to: iso(today) },
      { id: 'month', label: 'This month', from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) },
      { id: 'last_month', label: 'Last month', from: iso(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: iso(new Date(today.getFullYear(), today.getMonth(), 0)) },
      { id: 'last30', label: 'Last 30 days', from: iso(last30), to: iso(today) },
      { id: 'last90', label: 'Last 90 days', from: iso(last90), to: iso(today) },
      { id: 'year', label: 'This year', from: iso(new Date(today.getFullYear(), 0, 1)), to: iso(today) },
    ];
  },
  reportCard(row, keys, linkCell) {
    const shown = keys.slice(0, 8);
    const titleKey = keys.find((k) => /(_no|name|sku|invoice|reference|line)$/i.test(k)) || keys[0];
    const title = row[titleKey] || 'Record';
    return `<article class="report-card">
      <h6>${linkCell ? linkCell(titleKey, title, row) : this.esc(String(title))}</h6>
      <div class="report-card-grid">${shown.filter((k) => k !== titleKey).map((k) =>
        `<div><span>${this.esc(this.humanize(k))}</span><strong>${linkCell ? linkCell(k, row[k], row) : this.cell(k, row[k])}</strong></div>`
      ).join('')}</div>
    </article>`;
  },
  pager() { return ''; },
  empty(title = 'Nothing here yet', sub = 'Create a record to get started.', action = '') {
    return `<div class="empty-state">
      <i class="bi bi-inbox fs-1 d-block mb-2"></i>
      <div class="fw-semibold">${this.esc(title)}</div>
      <div class="mb-2">${this.esc(sub)}</div>
      ${action}
    </div>`;
  },
  loading(text = 'Loading...') {
    return `<div class="text-center py-5">
      <div class="spinner-border text-primary" role="status"></div>
      <div class="mt-2 text-muted">${this.esc(text)}</div>
    </div>`;
  },
  summaryCards(items) {
    return `<div class="row g-3 report-summary">${(items || []).map((s) =>
      `<div class="col-6 col-md-4 col-xl">${this.stat(s.label, s.value, s.icon || 'bi-dot', s.tone || 'primary', s.href, s.raw)}</div>`
    ).join('')}</div>`;
  },
  stat(label, value, icon, tone = 'primary', href, raw) {
    const plainTone = tone === 'plain';
    const iconTone = plainTone ? 'muted' : (tone || 'primary');
    let display = value;
    const n = raw != null && Number.isFinite(Number(raw))
      ? Number(raw)
      : (typeof value === 'number' && Number.isFinite(value) ? Number(value) : null);
    if (n != null && typeof value !== 'string') {
      display = plainTone ? this.money(n) : this.moneyCell(n);
    }
    const toneClass = 'stat-icon-' + iconTone;
    const body = `<div class="card-soft stat-card h-100 stat-plain">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div class="min-w-0 flex-grow-1"><div class="label">${this.esc(label)}</div><div class="value">${display}</div></div>
        <span class="stat-card-icon ${toneClass}" aria-hidden="true"><i class="bi ${icon}"></i></span>
      </div>
    </div>`;
    return href ? `<a class="stat-card-link" href="${this.esc(href)}">${body}</a>` : body;
  },

  /** Filter bar + optional KPI row in one panel (matches Purchasing / PO lists). */
  listFilterPanel({ filters = '', summary = '' } = {}) {
    const sumBlock = summary
      ? `<div class="filter-card-summary">${summary}</div>`
      : '';
    return `<div class="card-soft filter-card no-print mb-3">
      <div class="table-filters report-filters align-items-end">${filters}</div>
      ${sumBlock}
    </div>`;
  },

  inventoryKpiRow(k = {}) {
    return `<div class="row g-2 report-summary">
      <div class="col-6 col-md-4 col-xl">${this.stat('SKUs', this.qty(k.skus), 'bi-capsule', 'primary', '#/inventory/stock')}</div>
      <div class="col-6 col-md-4 col-xl">${this.stat('On hand', this.qty(k.qty), 'bi-stack', 'success')}</div>
      <div class="col-6 col-md-4 col-xl">${this.stat('Value', this.money(k.value), 'bi-currency-dollar', 'primary', '#/inventory/valuation')}</div>
      <div class="col-6 col-md-4 col-xl">${this.stat('Low stock', this.qty(k.low_rows), 'bi-exclamation-triangle', 'warning', '#/inventory/low')}</div>
      <div class="col-6 col-md-4 col-xl">${this.stat('Out of stock', this.qty(k.out_rows), 'bi-x-circle', 'danger', '#/inventory/low')}</div>
      <div class="col-6 col-md-4 col-xl">${this.stat('Expiring', this.qty(k.expiring), 'bi-calendar-x', 'warning', '#/inventory/expiring')}</div>
    </div>`;
  },

  /** Shared From/To/Status filter bar for document list pages. */
  docListFilters({ from = '', to = '', status = '', statuses = [], prefix = 'doc', money = false, summary = true } = {}) {
    const opts = [['', 'All statuses'], ...statuses.map((s) => Array.isArray(s) ? s : [s, s])];
    const summaryBlock = summary
      ? `<div id="${prefix}Summary" class="filter-card-summary"></div>`
      : '';
    return `<div class="card-soft filter-card no-print mb-3">
      <div class="table-filters report-filters align-items-end">
        <div><label class="form-label">From</label>
          <input type="date" class="form-control form-control-sm" id="${prefix}From" value="${this.esc(from)}"></div>
        <div><label class="form-label">To</label>
          <input type="date" class="form-control form-control-sm" id="${prefix}To" value="${this.esc(to)}"></div>
        <div><label class="form-label">Status</label>
          <select class="form-select form-select-sm lookup-skip" id="${prefix}Status">
            ${opts.map(([v, l]) => `<option value="${this.esc(v)}" ${String(status) === String(v) ? 'selected' : ''}>${this.esc(l)}</option>`).join('')}
          </select></div>
        <button class="btn btn-sm btn-primary" type="button" id="${prefix}Apply"><i class="bi bi-funnel me-1"></i>Apply</button>
        <button class="btn btn-sm btn-outline-secondary" type="button" id="${prefix}Reset">Reset</button>
      </div>
      ${summaryBlock}
    </div>`;
  },

  bindDocListFilters(dt, {
    prefix = 'doc',
    money = false,
    statusMap = null,
    labels = {},
    invoicePayFilters = false,
  } = {}) {
    const read = () => ({
      from: document.getElementById(prefix + 'From')?.value || '',
      to: document.getElementById(prefix + 'To')?.value || '',
      status: document.getElementById(prefix + 'Status')?.value || '',
    });
    const apply = (patch = {}) => {
      const cur = { ...read(), ...patch };
      if (document.getElementById(prefix + 'From') && patch.from != null) document.getElementById(prefix + 'From').value = patch.from;
      if (document.getElementById(prefix + 'To') && patch.to != null) document.getElementById(prefix + 'To').value = patch.to;
      if (document.getElementById(prefix + 'Status') && patch.status != null) document.getElementById(prefix + 'Status').value = patch.status;
      const st = cur.status || '';
      const extra = { from: cur.from || '', to: cur.to || '', status: '', status_in: '', pay_status: '' };
      const payFilters = invoicePayFilters === true;
      if (payFilters && ['unpaid', 'overdue', 'partial', 'paid'].includes(st)) {
        extra.pay_status = st;
      } else if (st === 'unpaid') {
        extra.pay_status = 'unpaid';
      } else if (st.includes(',')) {
        extra.status_in = st;
      } else if (st) {
        extra.status = st;
      }
      dt.setExtra(extra);
    };
    document.getElementById(prefix + 'Apply')?.addEventListener('click', () => apply());
    document.getElementById(prefix + 'Reset')?.addEventListener('click', () => {
      const f = document.getElementById(prefix + 'From');
      const t = document.getElementById(prefix + 'To');
      const s = document.getElementById(prefix + 'Status');
      if (f) f.value = '';
      if (t) t.value = '';
      if (s) s.value = '';
      apply({ from: '', to: '', status: '' });
    });
    document.getElementById(prefix + 'Status')?.addEventListener('change', () => apply());
    return {
      apply,
      paintSummary: (payload) => {
        const box = document.getElementById(prefix + 'Summary');
        if (!box) return;
        const sum = payload?.summary || {};
        const by = sum.by_status || [];
        const active = document.getElementById(prefix + 'Status')?.value || '';
        const labelOf = (st) => {
          if (labels[st]) return labels[st];
          if (statusMap && statusMap[st]) return statusMap[st];
          if (money && st === 'posted') {
            return (window.AcctLang && AcctLang.statusLabel('posted', { moneyInvoice: true })) || 'Unpaid';
          }
          return (st || '—').replace(/_/g, ' ');
        };
        const toneOf = (st) => {
          if (st === 'draft' || st === 'pending') return 'secondary';
          if (st === 'paid' || st === 'received' || st === 'approved') return 'success';
          if (st === 'void' || st === 'cancelled') return 'danger';
          if (st === 'partial' || st === 'posted') return 'warning';
          return 'primary';
        };
        const cards = [
          {
            label: 'All',
            count: Number(sum.total_count || 0),
            amount: money ? Number(sum.total_amount || 0) : null,
            _status: '',
          },
          ...by.map((row) => ({
            label: labelOf(row.status),
            count: Number(row.count || 0),
            amount: money ? Number(row.amount || 0) : null,
            _status: money && row.status === 'posted' ? 'unpaid' : row.status,
          })),
        ];
        box.innerHTML = `<div class="report-presets doc-status-presets">${cards.map((c) => {
          const isActive = (active || '') === (c._status || '');
          return `<button type="button" class="report-preset${isActive ? ' active' : ''}" data-doc-status="${this.esc(c._status)}">
            <span class="report-preset-n">${this.qty(c.count)}</span>
            <span class="report-preset-l">${this.esc(c.label)}</span>
            ${c.amount != null ? `<span class="report-preset-s">${this.money(c.amount)}</span>` : ''}
          </button>`;
        }).join('')}</div>`;
        box.querySelectorAll('[data-doc-status]').forEach((btn) => {
          btn.onclick = () => apply({ status: btn.getAttribute('data-doc-status') || '' });
        });
      },
    };
  },

  selectOptions(rows, value, label, selected, sub) {
    return `<option value="">Select...</option>` + (rows || []).map((r) => {
      const v = r[value]; const l = r[label];
      let subText = '';
      if (sub && r[sub] != null && r[sub] !== '') {
        subText = sub === 'days' ? `${r[sub]} day${Number(r[sub]) === 1 ? '' : 's'}` : String(r[sub]);
      } else if (r.phone) {
        subText = String(r.phone);
      } else if (r.code && String(r.code) !== String(l)) {
        subText = String(r.code);
      }
      const extra = subText ? ` data-sub="${this.esc(subText)}"` : '';
      return `<option value="${this.esc(v)}"${extra} ${String(v) === String(selected) ? 'selected' : ''}>${this.esc(l)}</option>`;
    }).join('');
  },
  lookups: {
    category: { endpoint: '/categories', title: 'Category', label: 'name', fields: [
      { name: 'name', label: 'Category Name', required: true },
      { name: 'description', label: 'Description' },
      { name: 'is_active', label: 'Status', type: 'select', options: ['1', '0'], optionLabels: { '1': 'Active', '0': 'Inactive' } },
    ], defaults: { is_active: 1 } },
    brand: { endpoint: '/brands', title: 'Brand', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ]},
    unit: { endpoint: '/units', title: 'Unit', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ]},
    /**
     * Laboratory test categories live in their own table (lab_test_categories),
     * not in the inventory `categories` table — the "New test" modal's
     * "+ New category" shortcut asks for this key, so without it the shared
     * quick-add had nothing to open and answered "Cannot add this record here".
     */
    lab_category: { endpoint: '/lab-test-categories', title: 'Lab category', label: 'name', fields: [
      { name: 'name', label: 'Category name', required: true },
    ]},
    tax: { endpoint: '/taxes', title: 'Tax', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'rate', label: 'Rate %', type: 'number', required: true, step: '0.01', min: '0' },
    ], defaults: { is_inclusive: 0, is_active: 1 } },
    customer: { endpoint: '/customers', title: 'Customer', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Phone' },
    ], defaults: { status: 'active' } },
    supplier: { endpoint: '/suppliers', title: 'Supplier', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Phone' },
    ], defaults: { status: 'active' } },
    department: { endpoint: '/departments', title: 'Department', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ], defaults: { is_active: 1 } },
    position: { endpoint: '/positions', title: 'Position', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ], defaults: { is_active: 1 } },
    specialization: { endpoint: '/specializations', title: 'Specialization', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ], defaults: { is_active: 1 } },
    location: { endpoint: '/locations', title: 'Store', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ], defaults: () => ({
      branch_id: ERP.session?.context?.branch_id,
      location_type: 'store',
      is_active: 1,
    }) },
    product: { endpoint: '/products', title: 'Product', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'unit_id', label: 'Unit', type: 'select', optionsFrom: '/units?lookup=1', required: true },
      { name: 'cost_price', label: 'Catalog cost', type: 'number', step: '0.01', min: '0' },
      { name: 'sale_price', label: 'Sale price', type: 'number', required: true, step: '0.01', min: '0' },
    ], defaults: { product_type: 'stock', cost_price: 0, sale_price: 0, status: 'active' } },
    payment_method: { endpoint: '/payment-methods', title: 'Payment method', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
    ], defaults: { method_type: 'cash', is_active: 1 } },
    payment_term: { endpoint: '/payment-terms', title: 'Payment term', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'days', label: 'Days', type: 'number', required: true },
    ], defaults: { is_active: 1 } },
    account: { endpoint: '/accounts', title: 'Account', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'account_type', label: 'Type', type: 'select', options: ['asset', 'liability', 'equity', 'revenue', 'expense'] },
    ], defaults: { is_active: 1 } },
    gl_account: {
      endpoint: '/accounts',
      title: 'GL account',
      label: 'name',
      fields: [
        { name: 'name', label: 'Name', required: true },
        { name: 'code', label: 'Code', placeholder: 'Leave blank to auto-assign' },
        { name: 'account_subtype', label: 'Kind', type: 'select', required: true, options: ['cash', 'bank', 'mobile', 'card', 'wallet'], optionLabels: { cash: 'Cash', bank: 'Bank', mobile: 'Mobile Money', card: 'Card', wallet: 'Digital Wallet' } },
      ],
      defaults: () => {
        const type = document.querySelector('#erpModal [name=account_type]')?.value || 'mobile';
        const map = { cash: 'cash', bank: 'bank', mobile: 'mobile', card: 'card', wallet: 'wallet', other: 'cash' };
        return { account_type: 'asset', is_active: 1, account_subtype: map[type] || 'mobile' };
      },
      optionText: (r) => [r.code, r.name].filter(Boolean).join(' - '),
      filterRows: (rows) => {
        const moneySubs = ['cash', 'bank', 'mobile', 'card', 'wallet'];
        const all = (rows || []).filter((a) => a.account_type === 'asset' && moneySubs.includes(String(a.account_subtype || '')) && Number(a.is_active) !== 0);
        const parentIds = new Set(all.map((a) => a.parent_id).filter(Boolean).map(String));
        return all.filter((a) => !parentIds.has(String(a.id)))
          .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true }));
      },
    },
  },
  lookupKey(sel) {
    if (sel.dataset.lookup) return sel.dataset.lookup;
    const map = {
      category_id: 'category', brand_id: 'brand', unit_id: 'unit', tax_id: 'tax',
      customer_id: 'customer', supplier_id: 'supplier', product_id: 'product',
      department_id: 'department', position_id: 'position', specialization_id: 'specialization',
      location_id: 'location', from_location_id: 'location', to_location_id: 'location',
      payment_method_id: 'payment_method', payment_term_id: 'payment_term',
      account_id: 'account', debit_account: 'account', credit_account: 'account',
      gl_account_id: 'gl_account',
    };
    return map[sel.name] || map[sel.id] || '';
  },
  slugCode(text) {
    return String(text || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20).toUpperCase();
  },
  omitEmptyCodes(data) {
    ['code', 'sku', 'employee_no', 'barcode'].forEach((k) => {
      if (data[k] != null && String(data[k]).trim() === '') delete data[k];
    });
    return data;
  },
  async reloadSelect(sel, path, selected, cfg) {
    if (!sel) return [];
    if (sel.dataset.ajax && selected) {
      let basePath = String(path || sel.dataset.ajax || '').split('?')[0];
      basePath = basePath.replace(/\/lookup$/, '');
      try {
        const one = await AppAPI.get(basePath + '/' + selected);
        const row = one.data || {};
        const id = row.id || selected;
        const opt = new Option(row.name || ('#' + id), String(id), true, true);
        if (row.sku) opt.setAttribute('data-sub', row.sku);
        else if (row.phone) opt.setAttribute('data-sub', row.phone);
        sel.appendChild(opt);
        if (window.jQuery && $(sel).data('select2')) {
          $(sel).val(String(id)).trigger('change');
          $(sel).trigger({
            type: 'select2:select',
            params: { data: { id, text: row.name, sku: row.sku, sale_price: row.sale_price, unit_id: row.unit_id, tax_rate: row.tax_rate, stock: row.stock, name: row.name } },
          });
        } else {
          sel.value = String(id);
        }
      } catch (err) {
        console.warn('[ERP] reloadSelect ajax append failed', { path: basePath, selected, err });
      }
      return [];
    }
    const res = await AppAPI.get(path);
    let rows = res.data.rows || (Array.isArray(res.data) ? res.data : []);
    if (cfg?.filterRows) rows = cfg.filterRows(rows);
    const was = window.jQuery && $(sel).hasClass('select2-hidden-accessible');
    if (was) $(sel).select2('destroy');
    if (cfg?.optionText) {
      const empty = sel.required ? '' : '<option value="">Select...</option>';
      sel.innerHTML = empty + rows.map((r) => {
        const extra = r.account_subtype ? ` data-sub="${this.esc(r.account_subtype)}" data-subtype="${this.esc(r.account_subtype)}"` : '';
        return `<option value="${this.esc(r.id)}"${extra} ${String(r.id) === String(selected) ? 'selected' : ''}>${this.esc(cfg.optionText(r))}</option>`;
      }).join('');
    } else {
      sel.innerHTML = this.selectOptions(rows, 'id', 'name', selected);
    }
    if (selected) sel.value = String(selected);
    if (was || sel.closest('.modal, .erp-stack-overlay')) this.initSelect2(sel);
    else if (window.jQuery && $(sel).hasClass('select2-hidden-accessible') === false && sel.closest('.lookup-row')) {
      this.initSelect2(sel);
    }
    if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) {
      $(sel).val(selected ? String(selected) : sel.value).trigger('change');
    }
    return rows;
  },
  rowsFrom(res) {
    if (!res) return [];
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.data?.rows)) return res.data.rows;
    if (Array.isArray(res)) return res;
    return [];
  },
  /** Inventory / PO unit cost: WAC when stock exists, else catalog (same rule as sales floor). */
  inventoryUnitCost(row) {
    if (!row) return 0;
    const qty = Number(row.quantity ?? row.available_quantity ?? row.stock ?? 0);
    const wac = Number(row.avg_cost ?? row.current_wac ?? row.wac ?? row.product_wac ?? 0);
    const catalog = Number(row.variant_cost ?? row.cost_price ?? 0);
    if (wac > 0.0000001) return wac;
    if (qty > 0.0001 && catalog > 0) return catalog;
    return catalog > 0 ? catalog : 0;
  },
  inventoryStockValue(row) {
    const qty = Number(row.quantity ?? row.available_quantity ?? 0);
    const uc = this.inventoryUnitCost(row);
    return Math.round(qty * uc * 100) / 100;
  },
  productSelectOptions(rows, priceKey = 'cost') {
    return '<option value=""></option>' + (rows || []).map((p) => {
      const invCost = this.inventoryUnitCost(p);
      const wac = Number(p.wac ?? p.avg_cost ?? 0);
      const price = priceKey === 'sale' ? p.sale_price : invCost;
      const sub = [p.sku, p.barcode, price != null && price !== '' ? this.money(price) : ''].filter(Boolean).join(' · ');
      return `<option value="${this.esc(p.id)}" data-sub="${this.esc(sub)}" data-unit-id="${this.esc(p.unit_id || '')}" data-unit-name="${this.esc(p.unit_name || '')}" data-sku="${this.esc(p.sku || '')}" data-barcode="${this.esc(p.barcode || '')}" data-stock="${this.esc(p.stock != null ? p.stock : '')}" data-wac="${this.esc(this.moneyInput(wac))}" data-cost="${this.esc(this.moneyInput(invCost))}" data-sale="${this.esc(this.moneyInput(p.sale_price))}" data-tax="${this.esc(p.tax_rate || 0)}">${this.esc(p.name)}</option>`;
    }).join('');
  },
  select2Parent(sel) {
    const stack = sel.closest('.erp-stack-card');
    if (stack) return stack;
    if (sel.closest('.modal')) return document.body;
    return sel.closest('.page') || document.body;
  },
  whenModalShown(el, fn) {
    if (!el) return;
    if (el.classList.contains('show')) fn();
    else el.addEventListener('shown.bs.modal', fn, { once: true });
  },
  guardModalFocus() {
    if (this._focusGuard) return;
    this._focusGuard = true;
    const keep = (node) => node instanceof Element && node.closest('.select2-dropdown, .select2-search, .select2-container--open, .erp-stack-overlay, .swal2-container');
    document.addEventListener('focusin', (e) => {
      if (keep(e.target)) e.stopImmediatePropagation();
    }, true);
    if (!window.jQuery) return;
    $(document).on('select2:open', (e) => {
      const modal = e.target.closest?.('.modal');
      try { window.bootstrap?.Modal.getInstance(modal)?._focustrap?.deactivate(); } catch { /* ignore */ }
      setTimeout(() => {
        const field = document.querySelector('.select2-container--open .select2-search__field');
        if (field) {
          field.focus();
          field.select?.();
        }
      }, 0);
    });
  },
  initSelect2(sel) {
    this.guardModalFocus();
    if (!sel || !window.jQuery || !$.fn.select2) return;
    if ($(sel).hasClass('select2-hidden-accessible')) $(sel).select2('destroy');
    delete sel.dataset.ajax;
    const filterAll = sel.dataset.filterAll === '1';
    const cfg = {
      width: '100%',
      dropdownParent: $(this.select2Parent(sel)),
      allowClear: filterAll ? false : !sel.required,
      minimumResultsForSearch: 0,
      matcher: (params, data) => {
        if ($.trim(params.term) === '') return data;
        const term = String(params.term).toLowerCase();
        if (data.id === '' || data.id == null) {
          const allHay = String(data.text || 'all').toLowerCase();
          return allHay.includes(term) ? data : null;
        }
        const el = data.element;
        const hay = [
          data.text,
          el?.getAttribute('data-sub'),
          el?.getAttribute('data-sku'),
          el?.getAttribute('data-barcode'),
        ].join(' ').toLowerCase();
        return hay.includes(term) ? data : null;
      },
      templateResult: (item) => {
        if (item.id === '' || item.id == null) {
          return $('<span class="s2-all-opt text-primary fw-semibold"></span>').text(item.text || 'All');
        }
        if (!item.id) return item.text;
        const sub = item.element ? item.element.getAttribute('data-sub') : '';
        if (!sub) return item.text;
        const $el = $('<span class="s2-opt"><span class="s2-opt-title"></span><span class="s2-opt-sub"></span></span>');
        $el.find('.s2-opt-title').text(item.text);
        $el.find('.s2-opt-sub').text(sub);
        return $el;
      },
      templateSelection: (item) => {
        if (item.id === '' || item.id == null) return item.text || 'All';
        if (!item.id) return item.text || '';
        const showSub = sel.dataset.selectionSub === '1';
        const sub = item.element ? item.element.getAttribute('data-sub') : '';
        if (showSub && sub && !String(item.text).includes(sub)) return item.text + ' · ' + sub;
        return item.text;
      },
    };
    if (!filterAll) {
      cfg.placeholder = sel.getAttribute('placeholder') || 'Select or search…';
    }
    $(sel).select2(cfg);
  },
  initSelect2Ajax(sel, opts = {}) {
    if (!sel || !window.jQuery || !$.fn.select2) return;
    if ($(sel).hasClass('select2-hidden-accessible')) $(sel).select2('destroy');
    const parent = opts.parent || this.select2Parent(sel);
    sel.dataset.ajax = opts.path || '';
    const mapRow = opts.map || ((r) => ({ id: r.id, text: r.name }));
    $(sel).select2({
      width: '100%',
      dropdownParent: $(parent),
      placeholder: opts.placeholder || 'Select or search…',
      allowClear: !sel.required,
      minimumInputLength: opts.minLength || 0,
      ajax: {
        delay: 250,
        data: (params) => ({ q: params.term || '', page: params.page || 1 }),
        transport: (params, success, failure) => {
          const qKey = opts.queryKey || 'q';
          const qs = new URLSearchParams({ [qKey]: params.data.q || '', page: params.data.page || 1 });
          if (opts.extra) Object.entries(opts.extra).forEach(([k, v]) => { if (v != null && v !== '') qs.set(k, v); });
          const join = (opts.path || '').includes('?') ? '&' : '?';
          AppAPI.get((opts.path || '') + join + qs.toString())
            .then((res) => success(res))
            .catch(failure);
        },
        processResults: (res) => {
          const rows = Array.isArray(res.data) ? res.data : (res.data?.rows || []);
          return { results: rows.map(mapRow), pagination: { more: false } };
        },
      },
      templateResult: (item) => {
        if (!item.id) return item.text;
        const sub = opts.sub ? opts.sub(item) : (item.sku || item.phone || '');
        if (!sub) return item.text;
        const $el = $('<span class="s2-opt"><span class="s2-opt-title"></span><span class="s2-opt-sub"></span></span>');
        $el.find('.s2-opt-title').text(item.text);
        $el.find('.s2-opt-sub').text(sub);
        return $el;
      },
      templateSelection: (item) => {
        if (opts.selection) return opts.selection(item) || item.text || '';
        if (!item.id) return item.text || '';
        const sub = opts.sub ? opts.sub(item) : (item.phone || '');
        if (sel.dataset.selectionSub === '1' && sub && !String(item.text || '').includes(String(sub))) {
          return item.text + ' · ' + sub;
        }
        return item.text;
      },
    });
  },
  bindLookups(root) {
    const scope = root || document.getElementById('page');
    if (!scope || !window.jQuery || !$.fn.select2) return;
    const skip = new Set([
      'product_type', 'status', 'adjustment_type', 'party_type', 'posType',
      'filterMedStatus', 'filterMedStock', 'filterMedExpiry', 'filterMedCategory',
    ]);
    scope.querySelectorAll('select.form-select').forEach((sel) => {
      if (sel.closest('.dataTables_wrapper, .dt-container, .topbar, .lookup-skip, .pos-app')) return;
      if (skip.has(sel.name) || skip.has(sel.id)) return;
      const key = this.lookupKey(sel);
      const canAdd = !!(key && this.lookups[key]);
      if (!sel.closest('.lookup-row')) {
        const wrap = document.createElement('div');
        wrap.className = 'lookup-row';
        sel.parentNode.insertBefore(wrap, sel);
        wrap.appendChild(sel);
        if (canAdd) {
          wrap.insertAdjacentHTML('beforeend',
            `<button type="button" class="btn btn-outline-primary lookup-add" data-lookup="${key}" title="Add new">
              <i class="bi bi-plus-lg"></i> New
            </button>`);
        }
      }
      this.initSelect2(sel);
    });
    scope.querySelectorAll('.lookup-add').forEach((btn) => {
      // Buttons that wire their own handler (e.g. the appointment "New doctor"
      // shortcut, which opens the staff form) must not fall into quickAdd.
      if (btn.dataset.bound === '1' || btn.dataset.ownHandler === '1') return;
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
        const row = btn.closest('.lookup-row');
        const sel = row?.querySelector('select');
        const key = btn.dataset.lookup || (sel ? this.lookupKey(sel) : '');
        if (!key || !this.lookups[key]) {
          UI.toast('Cannot add this record here', 'error');
          return;
        }
        this.quickAdd(key, sel);
      });
    });
  },
  disposeModalEl(el) {
    if (!el) return;
    window.bootstrap?.Modal.getInstance(el)?.dispose();
    el.remove();
  },
  sweepModalBackdrops() {
    const open = document.querySelectorAll('.modal.show').length;
    const backs = [...document.querySelectorAll('.modal-backdrop')];
    if (open === 0) {
      backs.forEach((b) => b.remove());
      document.body.classList.remove('modal-open');
      document.body.style.removeProperty('overflow');
      document.body.style.removeProperty('padding-right');
      return;
    }
    backs.slice(open).forEach((b) => b.remove());
  },
  async quickAdd(lookupKey, selectEl) {
    const cfg = this.lookups[lookupKey];
    if (!cfg) {
      this.toast('Cannot add this record here', 'error');
      return null;
    }
    this.disposeModalEl(document.getElementById('erpQuickModal'));
    document.getElementById('erpQuickOverlay')?.remove();
    const extra = typeof cfg.defaults === 'function' ? cfg.defaults() : (cfg.defaults || {});
    let fields = '';
    for (const f of cfg.fields) {
      const val = extra[f.name];
      if (f.type === 'select' && f.optionsFrom) {
        const res = await AppAPI.get(f.optionsFrom);
        const rows = res.data.rows || res.data || [];
        fields += `<div class="mb-2"><label class="form-label" for="qa_${f.name}">${this.esc(f.label)}</label>
          <select id="qa_${f.name}" name="${f.name}" class="form-select lookup-skip" ${f.required ? 'required' : ''}>${this.selectOptions(rows, 'id', 'name', val)}</select></div>`;
      } else if (f.type === 'select') {
        const opts = (f.options || []).map((o) => `<option value="${this.esc(o)}" ${String(o) === String(val) ? 'selected' : ''}>${this.esc((f.optionLabels && f.optionLabels[o]) || o)}</option>`).join('');
        fields += `<div class="mb-2"><label class="form-label" for="qa_${f.name}">${this.esc(f.label)}</label>
          <select id="qa_${f.name}" name="${f.name}" class="form-select lookup-skip" ${f.required ? 'required' : ''}>${opts}</select></div>`;
      } else {
        const num = (f.type || 'text') === 'number';
        const step = f.step || (num ? '0.01' : '');
        const min = f.min != null ? String(f.min) : (num ? '0' : '');
        const shown = num ? this.moneyInput(val ?? 0) : (val != null && val !== '' ? val : '');
        const ph = f.placeholder || (f.name === 'name' ? cfg.title + ' name' : '');
        const extraAttrs = [
          f.required ? 'required' : '',
          shown !== '' ? `value="${this.esc(shown)}"` : '',
          ph ? `placeholder="${this.esc(ph)}"` : '',
          step ? `step="${this.esc(step)}"` : '',
          min !== '' ? `min="${this.esc(min)}"` : '',
          f.name === 'name' ? 'autocomplete="off" autofocus' : '',
        ].filter(Boolean).join(' ');
        fields += `<div class="mb-2"><label class="form-label" for="qa_${f.name}">${this.esc(f.label)}</label>
          <input id="qa_${f.name}" name="${f.name}" class="form-control" type="${f.type || 'text'}" ${extraAttrs}></div>`;
      }
    }
    if (window.jQuery) {
      try { $('.select2-hidden-accessible').select2('close'); } catch { /* ignore */ }
    }
    document.querySelectorAll('.lookup-quick-panel').forEach((p) => p.remove());
    const lookupRow = selectEl?.closest('.lookup-row');
    const fieldHost = lookupRow?.parentElement;
    const parentModal = document.getElementById('erpModal');
    const inline = !!(lookupRow && fieldHost && parentModal?.contains(lookupRow));
    const inlineFormInner = `
            <div class="lookup-quick-head">
              <h6 class="mb-0">Add ${this.esc(cfg.title)}</h6>
              <button type="button" class="btn-close btn-close-sm" data-quick-close aria-label="Close"></button>
            </div>
            <div class="erp-stack-body">${fields}</div>
            <div class="lookup-quick-foot">
              <button type="button" class="btn btn-outline-secondary btn-sm" data-quick-close>Cancel</button>
              <button class="btn btn-primary btn-sm" type="submit">Save</button>
            </div>`;
    const overlayFormInner = `
            <div class="erp-stack-head">
              <h5 class="modal-title">Add ${this.esc(cfg.title)}</h5>
              <button type="button" class="btn-close" data-quick-close aria-label="Close"></button>
            </div>
            <div class="erp-stack-body">${fields}</div>
            <div class="erp-stack-foot">
              <button type="button" class="btn btn-outline-secondary" data-quick-close>Cancel</button>
              <button class="btn btn-primary" type="submit">Save</button>
            </div>`;
    let el;
    let parentInst = null;
    if (inline) {
      const panel = document.createElement('div');
      panel.className = 'lookup-quick-panel';
      panel.innerHTML = `<form id="erpQuickForm">${inlineFormInner}</form>`;
      fieldHost.insertBefore(panel, lookupRow);
      el = panel;
    } else {
      document.body.insertAdjacentHTML('beforeend', `
      <div class="erp-stack-overlay" id="erpQuickOverlay" role="dialog" aria-modal="true">
        <div class="erp-stack-card" id="erpQuickCard">
          <form id="erpQuickForm">${overlayFormInner}</form>
        </div>
      </div>`);
      el = document.getElementById('erpQuickOverlay');
      parentInst = parentModal ? window.bootstrap?.Modal.getInstance(parentModal) : null;
      parentModal?.classList.add('erp-modal-buried');
      parentModal?.setAttribute('inert', '');
      try { parentInst?._focustrap?.deactivate(); } catch { /* ignore */ }
    }
    this.markRequired(el);
    this.bindMoneyInputs(el);
    el.querySelectorAll('select.form-select').forEach((sel) => this.initSelect2(sel));
    const trapStop = (e) => e.stopPropagation();
    if (!inline) {
      ['focusin', 'mousedown', 'pointerdown', 'touchstart'].forEach((ev) => el.addEventListener(ev, trapStop));
    }
    setTimeout(() => {
      const first = el.querySelector('#qa_name, input[name="name"], input.form-control:not([type=hidden])');
      first?.focus();
      first?.select?.();
    }, 30);
    const close = () => {
      if (window.jQuery) {
        $(el).find('select').each(function () {
          if ($(this).hasClass('select2-hidden-accessible')) $(this).select2('destroy');
        });
      }
      if (!inline) {
        parentModal?.classList.remove('erp-modal-buried');
        parentModal?.removeAttribute('inert');
        try { parentInst?._focustrap?.activate(); } catch { /* ignore */ }
      }
      el.remove();
    };
    let resolveQuick;
    const done = new Promise((resolve) => { resolveQuick = resolve; });
    const finish = (row) => {
      if (el.dataset.closed === '1') return;
      el.dataset.closed = '1';
      close();
      resolveQuick(row);
    };
    el.querySelectorAll('[data-quick-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        finish(null);
      });
    });
    el.addEventListener('click', (e) => {
      if (e.target === el) e.preventDefault();
    });
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const btn = e.target.querySelector('[type=submit]');
      const fd = new FormData(e.target);
      const data = Object.fromEntries(fd.entries());
      this.omitEmptyCodes(data);
      try {
        await this.withBusy(btn, async () => {
          const res = await AppAPI.post(cfg.endpoint, { ...extra, ...data });
          const row = res.data || {};
          const id = row.id;
          if (selectEl && id) {
            await this.reloadSelect(selectEl, (cfg.reloadPath || cfg.endpoint) + '?lookup=1', id, cfg);
          }
          this.toast(cfg.title + ' added');
          finish(row);
        });
      } catch { /* shown */ }
    };
    return done;
  },
  /**
   * Paint server validation errors on the fields they belong to: `errors.name`
   * becomes a red note under the input named `name`. Returns the errors that had
   * no matching field so the caller can fall back to the global alert.
   */
  paintFieldErrors(root, err) {
    if (!root) return [];
    root.querySelectorAll('.field-error').forEach((n) => n.remove());
    root.querySelectorAll('.is-invalid').forEach((n) => n.classList.remove('is-invalid'));
    const fields = this.fieldErrors(err);
    const leftovers = [];
    fields.forEach(({ key, text }) => {
      const input = root.querySelector(`[name="${key}"], [name="${key}[]"], [data-field="${key}"]`);
      if (!input) {
        leftovers.push({ key, text });
        return;
      }
      input.classList.add('is-invalid');
      const host = input.closest('.input-group') || input;
      let note = host.nextElementSibling;
      if (!note || !note.classList.contains('field-error')) {
        note = document.createElement('div');
        note.className = 'field-error invalid-feedback d-block';
        host.insertAdjacentElement('afterend', note);
      }
      note.textContent = text;
    });
    return leftovers;
  },
  /** Drop the note on a field the user is editing again. */
  clearFieldError(field) {
    if (!field || !field.classList) return;
    field.classList.remove('is-invalid');
    const host = field.closest('.input-group') || field;
    const note = host.nextElementSibling;
    if (note && note.classList.contains('field-error')) note.remove();
  },
  async modalForm(title, fieldsHtml, onSubmit, opts = {}) {
    const id = 'erpModal';
    this.disposeModalEl(document.getElementById(id));
    this.sweepModalBackdrops();
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal fade erp-modal" id="${id}" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="true">
        <div class="modal-dialog ${opts.size || 'modal-lg'} ${opts.dialogClass || ''} modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <form id="${id}Form">
              <div class="modal-header"><h5 class="modal-title">${this.esc(title)}</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
              <div class="modal-body">${fieldsHtml}</div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" type="submit">${this.esc(opts.submitText || 'Save')}</button>
              </div>
            </form>
          </div>
        </div>
      </div>`);
    const el = document.getElementById(id);
    this.markRequired(el);
    this.guardModalFocus();
    const modal = new bootstrap.Modal(el, { backdrop: 'static', keyboard: true, focus: false });
    // Bootstrap silently ignores hide() while the opening transition is still
    // running. Saving a form within the first ~300 ms (fast typing + Enter, an
    // autofilled field, an automated client) therefore left a modal that had
    // already saved its data stuck on screen. Close it as soon as it is settled.
    const closeModal = () => {
      const inst = bootstrap.Modal.getInstance(el) || modal;
      if (!inst._isTransitioning) {
        inst.hide();
        return;
      }
      let closed = false;
      const hideNow = () => {
        if (closed) return;
        closed = true;
        el.removeEventListener('shown.bs.modal', hideNow);
        inst.hide();
      };
      el.addEventListener('shown.bs.modal', hideNow, { once: true });
      // Safety net: a saved form must never stay open because the event never came.
      setTimeout(hideNow, 1500);
    };
    el.addEventListener('shown.bs.modal', () => {
      try { bootstrap.Modal.getInstance(el)?._focustrap?.deactivate(); } catch { /* ignore */ }
      this.bindLookups(el);
      this.bindMoneyInputs(el);
    }, { once: true });
    modal.show();
    if (typeof opts.onMount === 'function') {
      try { opts.onMount(el); } catch { /* mount hook */ }
    }
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      if (window.jQuery) {
        e.target.querySelectorAll('select.form-select').forEach((sel) => {
          if (!$(sel).hasClass('select2-hidden-accessible')) return;
          // A multiple select has an array value; assigning it to
          // `select.value` would clear the visible tags. Its hidden field (or
          // FormData's repeated entries) already carries the selection.
          if (sel.multiple) return;
          const v = $(sel).val();
          if (v != null && v !== '') sel.value = String(v);
        });
      }
      const fd = new FormData(e.target);
      const data = Object.fromEntries(fd.entries());
      this.omitEmptyCodes(data);
      try {
        await this.withBusy(btn, async () => {
          await onSubmit(data, e.target);
          closeModal();
        }, { busyText: opts.busyText || 'Saving...' });
      } catch (err) {
        // The toast already carries the message; a field-level error also lands
        // under the input the server named, and the modal stays open so nothing
        // the user typed is lost.
        this.paintFieldErrors(e.target, err);
        e.target.querySelector('.is-invalid')?.focus?.();
      }
    };
    const clearOnEdit = (e) => this.clearFieldError(e.target?.classList?.contains('is-invalid') ? e.target : null);
    el.addEventListener('input', clearOnEdit);
    el.addEventListener('change', clearOnEdit);
    el.addEventListener('hidden.bs.modal', () => {
      if (window.jQuery) {
        $(el).find('select').each(function () {
          if ($(this).hasClass('select2-hidden-accessible')) $(this).select2('destroy');
        });
      }
      this.disposeModalEl(el);
      this.sweepModalBackdrops();
    });
    return el;
  },
  prettyJson(value) {
    if (value == null || value === '') return '<span class="text-muted">—</span>';
    let data = value;
    if (typeof value === 'string') {
      try { data = JSON.parse(value); } catch { return `<pre class="audit-json mb-0">${this.esc(value)}</pre>`; }
    }
    return `<pre class="audit-json mb-0">${this.esc(JSON.stringify(data, null, 2))}</pre>`;
  },
  async viewModal(title, bodyHtml, opts = {}) {
    this.disposeModalEl(document.getElementById('erpViewModal'));
    this.sweepModalBackdrops();
    const footer = opts.footer || '<button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>';
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal fade erp-modal" id="erpViewModal" tabindex="-1">
        <div class="modal-dialog ${opts.size || 'modal-lg'} modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">${opts.htmlTitle ? title : this.esc(title)}</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">${bodyHtml}</div>
            <div class="modal-footer">${footer}</div>
          </div>
        </div>
      </div>`);
    const el = document.getElementById('erpViewModal');
    const modal = new bootstrap.Modal(el, { focus: false });
    el.addEventListener('hidden.bs.modal', () => {
      this.disposeModalEl(el);
      this.sweepModalBackdrops();
    });
    modal.show();
    return el;
  },
};

if (typeof window !== 'undefined') {
  window.UI = UI;
  UI.ensureDateHelpers?.();
}

function tableBox(headers, rows, opts = {}) {
  const id = opts.id || ('dt' + Math.random().toString(36).slice(2, 8));
  return `<div class="table-shell"><table id="${id}" class="table table-hover table-sm w-100" data-dt="client"${opts.export === false ? ' data-export="0"' : ''}>
    <thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${(rows || []).map((r) => `<tr>${r.map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
