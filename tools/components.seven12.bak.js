const UI = {
  WALK_IN_PATIENT: 'Walk-in patient',
  REGISTERED_PATIENT: 'Registered patient',
  isWalkInParty(row) {
    if (!row) return false;
    const code = String(row.code ?? row.customer_code ?? '').trim().toUpperCase();
    const name = String(row.name ?? row.customer_name ?? row.full_name ?? '').trim().toLowerCase();
    return code === 'WALK' || /^walk[\s-]?in\b/.test(name) || name === 'walk-in' || name === 'walk in';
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
    return (Number.isFinite(x) ? x : 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },
  /** Money cell — neutral styling (no green/red by sign). */
  moneyCell(n) {
    const x = Number(n);
    const num = Number.isFinite(x) ? x : 0;
    const cls = Math.abs(num) > 0.0001 ? 'amt-neutral' : 'amt-zero';
    return `<span class="amt-pill ${cls}">${this.money(num)}</span>`;
  },
  moneyInput(n) {
    const x = Number(n);
    return (Number.isFinite(x) ? x : 0).toFixed(2);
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
  bindMoneyInputs(root) {
    (root || document).querySelectorAll('input[type=number][step="0.01"], input[type=number][step="0.001"]').forEach((inp) => {
      inp.setAttribute('step', '0.01');
      const fmt = () => {
        if (inp.value === '' || inp.value == null) return;
        inp.value = this.moneyInput(inp.value);
      };
      if (!inp.dataset.moneyBound) {
        inp.dataset.moneyBound = '1';
        inp.addEventListener('blur', fmt);
        inp.addEventListener('change', fmt);
      }
      fmt();
    });
  },
  qty(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return '0';
    return x.toLocaleString(undefined, { maximumFractionDigits: 4 });
  },
  esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  },
  /**
   * Normalize any icon reference into a safe `bi-*` class.
   * Accepts 'bi-cash-stack', 'cash-stack' or a UI/DT alias key.
   * Anything else (null, '', 'undefined', 'foo bar', HTML/injection attempts)
   * falls back to `bi-dot`, so a bad name can never emit a bare `bi` class,
   * an unescaped attribute, or an identifier that ends up as visible text.
   */
  iconClass(name, fallback = 'bi-dot') {
    const s = String(name == null ? '' : name).trim().replace(/^bi\s+/i, '').replace(/^(bi-)+/i, '');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(s)) return fallback;
    return 'bi-' + s.toLowerCase();
  },
  badge(status) {
    if (window.DT?.statusBadge) return DT.statusBadge(status);
    return `<span class="status-badge status-inactive">${this.esc(status || '')}</span>`;
  },
  icon(name) {
    if (window.DT?.icon) return DT.icon(name);
    return this.iconClass(name);
  },
  /**
   * Icon self-check — run once at boot (ERP.checkIcons()) and from the console.
   * Detects the two real-world failure modes: the Bootstrap Icons stylesheet did
   * not load (icons collapse to nothing) and the webfont did not load (tofu
   * boxes). Sets <html class="icons-missing"> so a failure is visible and
   * diagnosable instead of silent.
   */
  async iconHealth() {
    const href = document.getElementById('biCss')?.href || null;
    const sheets = [...document.styleSheets]
      .map((s) => s.href)
      .filter((h) => h && h.includes('bootstrap-icons'));
    let fontLoaded = false;
    try {
      await document.fonts.load('16px bootstrap-icons');
      fontLoaded = document.fonts.check('16px bootstrap-icons');
    } catch { fontLoaded = false; }
    const probe = document.createElement('i');
    probe.className = 'bi bi-dot';
    probe.style.cssText = 'position:absolute;left:-9999px;top:0';
    document.body.appendChild(probe);
    const glyph = getComputedStyle(probe, '::before').content;
    probe.remove();
    const ok = sheets.length > 0 && fontLoaded && !!glyph && glyph !== 'none' && glyph !== 'normal';
    document.documentElement.classList.toggle('icons-missing', !ok);
    return { ok, href, sheets, fontLoaded, glyph, version: '1.13.1' };
  },
  nameLink(href, name, icon = 'bi-person') {
    return `<a class="table-name-link" href="${this.esc(href)}"><i class="bi ${this.iconClass(icon)}" aria-hidden="true"></i><span>${this.esc(name || '—')}</span></a>`;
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
      product: '#/products/', products: '#/products/',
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
      const page = document.getElementById('page');
      if (page?.parentElement) page.parentElement.insertBefore(host, page);
      else document.body.prepend(host);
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
  clearModalAlert(modalEl) {
    const wrap = modalEl?.querySelector('.erp-modal-alert-wrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    wrap.hidden = true;
    wrap.classList.add('d-none');
  },
  showModalAlert(modalEl, err) {
    const wrap = modalEl?.querySelector('.erp-modal-alert-wrap');
    if (!wrap) {
      this.error(err);
      return;
    }
    wrap.hidden = false;
    wrap.classList.remove('d-none');
    wrap.innerHTML = this.alertHtml(this.errorHtml(err), 'danger');
    wrap.scrollIntoView?.({ block: 'nearest' });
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
  printHotkeyBound: false,
  isPrintableControl(el) {
    if (!el || el.disabled) return false;
    if (!document.contains(el)) return false;
    if (el.closest('.d-none, [hidden]')) return false;
    const modal = el.closest('.modal');
    if (modal && !modal.classList.contains('show')) return false;
    return true;
  },
  triggerPagePrint() {
    const clickIf = (sel, root = document) => {
      const el = root?.querySelector(sel);
      if (el && this.isPrintableControl(el)) {
        el.click();
        return true;
      }
      return false;
    };
    if (document.getElementById('erpA4View') && clickIf('#erpA4Print')) return true;
    const modal = document.querySelector('.modal.show');
    if (modal && (clickIf('#ptInvPrint', modal) || clickIf('button[id*="Print" i]', modal))) return true;
    const priority = [
      '#docPrint', '#printInv', '#repPrintAll', '#stmtPrint',
      '#printCustStmt', '#printSupStmt',
      '#posPrint', '#invPrint', '#trPrint', '#adjPrint',
      '#pClinicReport',
      '#ptLedgerPrint', '#ptApptPrint', '#ptRxPrint', '#ptLabPrint', '#ptVisitPrint',
      '#labQrPrintOrder',
      '[data-pf="print-stmt"]',
    ];
    const page = document.getElementById('page');
    for (const sel of priority) {
      if (clickIf(sel, page)) return true;
    }
    if (clickIf('.dt-buttons .buttons-print, .buttons-print', page)) return true;
    return clickIf('button[id*="Print" i], button[id*="print" i]', page);
  },
  bindGlobalPrintHotkey() {
    if (this.printHotkeyBound) return;
    this.printHotkeyBound = true;
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== 'p') return;
      if (!window.ERP?.session) return;
      e.preventDefault();
      if (this.triggerPagePrint()) return;
      this.toast('No print action on this page', 'info');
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
        if (!label.querySelector('.req-star')) {
          label.insertAdjacentHTML('beforeend', ' <span class="req-star">*</span>');
        }
        return;
      }
      if (field.placeholder && !field.placeholder.includes('*')) {
        field.placeholder += ' *';
      }
    });
  },
  pills(items, active, hrefBase) {
    return `<div class="page-tabs-wrap"><ul class="nav nav-tabs page-tabs" role="tablist">${items.map((t) =>
      `<li class="nav-item" role="presentation"><a class="nav-link ${active === t[0] ? 'active' : ''}" href="${hrefBase}${t[0]}">${t[1]}</a></li>`
    ).join('')}</ul></div>`;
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
    return /amount|balance|debit|credit|price|cost|value|limit|outstanding|subtotal|tax|discount|paid|cogs|total/i.test(String(key || ''));
  },
  cell(key, value) {
    if (value === null || value === undefined || value === '') return '<span class="text-muted">—</span>';
    if (/status|txn_type|action/i.test(String(key)) && window.DT) return DT.statusBadge(value);
    if (this.isMoneyKey(key) && !Number.isNaN(Number(value))) return this.money(value);
    return this.esc(value);
  },
  brand() {
    const erp = (typeof ERP !== 'undefined' && ERP) || window.ERP;
    return (erp && (erp.branding || erp.session?.branding)) || { system_name: 'Company' };
  },
  logoUrl() {
    const b = this.brand();
    // Always prefer Settings → Logos → Invoice / document logo for printed docs
    const rel = b.invoice_logo_url || b.logo_url || b.icon_logo_url || '';
    return rel ? (window.AppAPI?.base || '') + rel : '';
  },
  companyInfo() {
    const b = this.brand();
    const co = (window.ERP && ERP.session && ERP.session.company) || {};
    return {
      name: b.system_name || co.name || 'Company',
      short: b.system_short_name || b.system_name || co.name || '',
      legal: b.legal_name || '',
      address: b.address || '',
      city: [b.city, b.country].filter(Boolean).join(', '),
      phones: [b.phone, b.phone_2].filter(Boolean).join(' / '),
      email: b.email || '',
      tax: b.tax_number || co.tax_number || '',
      thankYou: b.invoice_footer || 'Thank you',
      powered: b.footer_text || ('Powered by ' + (b.system_short_name || b.system_name || '')),
      logo: this.logoUrl(),
    };
  },
  /** Full SPA URL for QR scans (same host/path as this install). */
  appDeepLink(hash = '') {
    const h = String(hash || '').trim();
    const hashPart = h.startsWith('#') ? h : (h ? '#' + h : '');
    let path = location.pathname.replace(/\/+$/, '') || '';
    if (path.endsWith('/index.html')) path = path.slice(0, -'/index.html'.length);
    return location.origin + path + hashPart;
  },
  docPrintQrLink(data = {}) {
    if (data.qrLink) return String(data.qrLink);
    if (data.docHash) return this.appDeepLink(data.docHash);
    const inv = data.invoice || data;
    const id = data.docId ?? inv?.id;
    if (id == null || id === '') return '';
    const kind = data.docKind || '';
    const module = data.docModule || '';
    if (module === 'purchases' && kind) return this.appDeepLink('#/purchases/' + kind + '/' + id);
    if (module === 'sales' && kind) return this.appDeepLink('#/sales/' + kind + '/' + id);
    const purchaseKinds = ['requests', 'orders', 'receipts', 'invoices', 'returns'];
    if (purchaseKinds.includes(kind)) return this.appDeepLink('#/purchases/' + kind + '/' + id);
    if (inv.po_no || inv.grn_no || inv.request_no || (inv.return_no && String(inv.return_no).startsWith('PRET'))) {
      if (inv.po_no || kind === 'orders') return this.appDeepLink('#/purchases/orders/' + id);
      if (inv.grn_no || kind === 'receipts') return this.appDeepLink('#/purchases/receipts/' + id);
      if (kind === 'returns') return this.appDeepLink('#/purchases/returns/' + id);
      if (kind === 'requests') return this.appDeepLink('#/purchases/requests/' + id);
      return this.appDeepLink('#/purchases/invoices/' + id);
    }
    return this.appDeepLink('#/sales/invoices/' + id);
  },
  async qrUrl(text) {
    const payload = String(text || '').slice(0, 512);
    if (!payload) return '';
    const level = payload.startsWith('http') ? 'M' : 'M';
    if (window.QRCode && typeof QRCode.toDataURL === 'function') {
      try {
        return await QRCode.toDataURL(payload, { width: 160, margin: 1, errorCorrectionLevel: level });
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
    return `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:${land ? '10mm' : '12mm'}}
      html,body{background:#fff;color:#111;margin:0;padding:0;font-family:"Times New Roman",Times,serif;font-size:13px;font-weight:600;line-height:1.35}
      .sheet{width:${land ? '277mm' : '186mm'};margin:0 auto;padding:0}
      .sheet-stretch{display:flex;flex-direction:column;min-height:${land ? '190mm' : '273mm'};box-sizing:border-box}
      .sheet-spacer{flex:1 1 auto;min-height:8mm}
      .doc-head{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1e3a5f;padding-bottom:12px;margin-bottom:14px}
      .doc-brand{display:flex;gap:12px}
      .doc-logo{max-height:56px;max-width:140px;object-fit:contain}
      .doc-logo-wrap{display:inline-block;vertical-align:top;line-height:0}
      .doc-logo-wrap .doc-mark-fb{display:none}
      .doc-logo-wrap.is-broken .doc-logo{display:none}
      .doc-logo-wrap.is-broken .doc-mark-fb{display:inline-flex}
      .doc-mark{width:48px;height:48px;background:#1e3a5f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px}
      .clinic-sec-title{font-size:13px;margin:18px 0 8px;color:#1e3a5f;letter-spacing:.04em;font-weight:700}
      .doc-name{font-size:20px;font-weight:700}
      .doc-meta{font-size:12px;color:#334155;line-height:1.45;font-weight:600}
      .doc-title-block{text-align:right}
      .doc-title-block h1{margin:0;font-size:24px;letter-spacing:.06em;color:#1e3a5f;font-weight:700}
      .doc-title-block p{margin:4px 0 0;font-size:13px;color:#334155;font-weight:600}
      .inv-top{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1e3a5f;padding-bottom:12px;margin-bottom:14px}
      .inv-logo{max-height:56px;max-width:140px;object-fit:contain}
      .inv-co{font-size:20px;font-weight:700;margin:0 0 4px}
      .inv-meta{font-size:12px;color:#334155;line-height:1.45;font-weight:600}
      .inv-title{text-align:right;min-width:0}
      .inv-title-row{display:flex;align-items:flex-start;justify-content:flex-end;gap:14px}
      .inv-title h1{margin:0;font-size:24px;letter-spacing:.08em;color:#1e3a5f;font-weight:700}
      .inv-title p{margin:4px 0 0;font-size:13px;font-weight:600}
      .inv-box{display:flex;gap:16px;margin:12px 0 16px}
      .inv-box > div{flex:1;border:2px solid #1e3a5f;padding:10px 12px}
      .inv-box h3{margin:0 0 6px;font-size:11px;letter-spacing:.08em;color:#1e3a5f;font-weight:700}
      table.doc{width:100%;border-collapse:collapse;font-size:13px;font-weight:600}
      table.doc th{background:#1e3a5f;color:#fff;text-align:left;padding:7px 8px;font-weight:700;border:1px solid #1e3a5f}
      table.doc td{padding:6px 8px;border:1px solid #1e3a5f}
      table.doc .r,table.doc th.r{text-align:right}
      .inv-sum{width:260px;margin:12px 0 0 auto;font-size:13px;font-weight:600;border:2px solid #1e3a5f;border-collapse:collapse}
      .inv-sum td{padding:6px 10px;border-bottom:1px solid #cbd5e1}
      .inv-sum tr:last-child td{border-bottom:0}
      .inv-sum .grand td{font-weight:700;font-size:14px;background:#e8eef5}
      .inv-foot{margin-top:0;flex-shrink:0;border-top:2px solid #1e3a5f;padding-top:10px;font-size:12px;font-weight:600}
      .inv-qr{width:24mm;height:24mm;object-fit:contain}
      .inv-qr-top{flex-shrink:0;margin-top:2px}
      .pwr{font-size:10px;color:#64748b}
      .doc-kpis{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
      .doc-kpis>div{border:1px solid #cbd5e1;padding:8px 12px;min-width:110px;border-radius:6px}
      .doc-kpis .k{font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}
      .doc-kpis .v{font-size:14px;font-weight:700;margin-top:2px}
      .doc-notes{font-size:11px;color:#64748b;margin:0 0 10px}
      .stmt-parties{display:flex;gap:14px;margin:0 0 14px}
      .stmt-parties>div{flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc}
      .stmt-parties h3{margin:0 0 6px;font-size:10px;letter-spacing:.1em;color:#1e3a5f;text-transform:uppercase}
      .stmt-parties .who{font-size:14px;font-weight:700;margin:0 0 4px}
      .stmt-parties .meta{font-size:11px;color:#334155;line-height:1.45}
      .stmt-band{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 12px;padding:8px 12px;background:#1e3a5f;color:#fff;border-radius:6px;font-size:12px}
      .stmt-band strong{font-weight:700}
      .stmt-tot{width:260px;margin:14px 0 0 auto;font-size:13px;font-weight:600;border:2px solid #1e3a5f;border-collapse:collapse}
      .stmt-tot td{padding:6px 10px;border-bottom:1px solid #cbd5e1}
      .stmt-tot .grand td{font-weight:700;font-size:14px;background:#e8eef5;border-bottom:0}
      .patient-stmt .stmt-letterhead{text-align:center;border-bottom:2px solid #1e3a5f;padding-bottom:12px;margin-bottom:12px}
      .patient-stmt .stmt-brand-center{display:flex;flex-direction:column;align-items:center;gap:6px;margin-bottom:10px}
      .patient-stmt .stmt-co-name{font-size:20px;font-weight:700;color:#1e3a5f}
      .patient-stmt .stmt-co-mini{font-size:10px;color:#64748b;line-height:1.4;max-width:420px}
      .patient-stmt .stmt-doc-head h1{margin:0;font-size:17px;letter-spacing:.07em;color:#1e3a5f}
      .patient-stmt .stmt-period{margin:6px 0 0;font-size:12px;font-weight:600;color:#334155}
      .patient-stmt .stmt-printed{margin:2px 0 0;font-size:11px;color:#64748b}
      .patient-stmt .stmt-patient-bar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:10px 12px;margin:0 0 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px}
      .patient-stmt .stmt-patient-bar strong{font-size:14px;color:#0f172a}
      .patient-stmt .stmt-opening{font-size:11px;color:#64748b;margin:0 0 8px}
      .patient-stmt .stmt-sign{margin-top:28px;padding-top:8px}
      .patient-stmt .stmt-sign-pad{height:48px;border-bottom:1px solid #334155;max-width:240px}
      .patient-stmt .stmt-sign-label{font-size:10px;color:#64748b;margin-top:4px;text-transform:uppercase;letter-spacing:.06em}`;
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
      }
    };
    wrap.querySelector('#erpA4Print').onclick = doPrint;
    wrap.querySelector('#erpA4Close').onclick = close;
    document.addEventListener('keydown', onKey, true);
    wrap.tabIndex = -1;
    wrap.focus({ preventScroll: true });
  },
  contactLines(c) {
    return [c.legal && c.legal !== c.name ? c.legal : '', c.address, c.city, c.phones ? 'Tel: ' + c.phones : '', c.email ? 'Email: ' + c.email : ''].filter(Boolean);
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
      const axis = [i.color_name, i.size_name].filter(Boolean).join(' / ');
      const variantSku = i.variant_sku || i.sku || '';
      if (sale.subtotal == null) sub += qty * price;
      if (sale.tax_amount == null) tax += Number(i.tax_amount || 0);
      if (sale.discount_amount == null) disc += Number(i.discount_amount || 0);
      return `<tr>
        <td class="item-name">${this.esc(name)}${axis ? `<div class="item-sub">${this.esc(axis)}${variantSku ? ' · ' + this.esc(variantSku) : ''}</div>` : ''}</td>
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
      <div class="muted">${this.esc(String(when))}${cashier ? '<br>Cashier: ' + this.esc(cashier) : ''}${customer ? '<br>Patient: ' + this.esc(this.patientDisplayName({ customer_name: customer, name: customer })) : ''}</div>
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
  invoiceInner(data, qr) {
    const c = this.companyInfo();
    const inv = data.invoice || data;
    const cu = data.customer || data.supplier || {};
    const co = data.company || {};
    const items = inv.items || [];
    const logo = this.docLogoHtml('inv-logo');
    const name = c.name || co.name || '';
    const billTitle = data.billLabel || (data.supplier ? 'SUPPLIER' : 'BILL TO');
    const docTitle = data.docTitle || 'INVOICE';
    const qrTop = qr ? `<img class="inv-qr inv-qr-top" src="${this.esc(qr)}" alt="QR">` : '';
    let sub = 0;
    let tax = 0;
    const rows = items.map((i, n) => {
      const qty = Number(i.quantity || 0);
      const price = Number(i.unit_price ?? i.unit_cost ?? i.price ?? 0);
      const line = Number(i.line_total ?? (qty * price));
      const t = Number(i.tax_amount || 0);
      sub += line - t;
      tax += t;
      return `<tr><td>${n + 1}</td><td>${this.esc(i.product_name || '')}</td><td class="r">${this.qty(qty)}</td><td class="r">${this.money(price)}</td><td class="r">${this.money(line)}</td></tr>`;
    }).join('');
    const total = Number(inv.total_amount || sub + tax);
    if (!tax && items.length) sub = total;
    return `<div class="sheet sheet-stretch">
      <div class="inv-top">
        <div>${logo}<div class="inv-co">${this.esc(name)}</div>
          <div class="inv-meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div></div>
        <div class="inv-title">
          <div class="inv-title-row">
            <div>
              <h1>${this.esc(docTitle)}</h1>
              <p><strong>${this.esc(inv.invoice_no || '')}</strong><br>
              Date: ${this.date(inv.invoice_date || '')}${inv.due_date ? '<br>Due: ' + this.date(inv.due_date) : ''}</p>
            </div>
            ${qrTop}
          </div>
        </div>
      </div>
      <div class="inv-box">
        <div><h3>${this.esc(billTitle)}</h3>${this.esc(cu.name || inv.customer_name || inv.supplier_name || '—')}<br>
          <span class="inv-meta">${[cu.phone, cu.address, cu.city].filter(Boolean).map((x) => this.esc(x)).join('<br>')}</span></div>
        <div><h3>DETAILS</h3>Status: ${this.esc(inv.status || '')}<br>
          ${inv.invoice_type ? 'Type: ' + this.esc(inv.invoice_type) : ''}</div>
      </div>
      <table class="doc">
        <thead><tr><th>No</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Total</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No items</td></tr>'}</tbody>
      </table>
      <table class="inv-sum">
        <tr><td>Subtotal</td><td class="r">${this.money(sub)}</td></tr>
        <tr><td>Discount</td><td class="r">${Number(inv.discount_amount) ? '−' : ''}${this.money(inv.discount_amount || 0)}</td></tr>
        ${Number(inv.shipping_amount) ? `<tr><td>Shipping</td><td class="r">${this.money(inv.shipping_amount)}</td></tr>` : ''}
        <tr class="grand"><td>TOTAL</td><td class="r">${this.money(total)}</td></tr>
      </table>
      <div class="sheet-spacer" aria-hidden="true"></div>
      <div class="inv-foot">
        <div>${this.esc(c.thankYou)}<div class="pwr">Powered by ${this.esc(c.short)}</div></div>
      </div>
    </div>`;
  },
  async printReceipt(sale) {
    if (!sale) return this.toast('No receipt to print', 'warning');
    const link = sale.id ? this.appDeepLink('#/sales/invoices/' + sale.id) : '';
    const qr = link ? await this.qrUrl(link) : '';
    this.printFrame(this.wrapPrint(this.receiptInner(sale, qr), { paper: 'receipt', title: sale.invoice_no || 'Receipt' }));
  },
  async printInvoiceDoc(data) {
    const inv = data?.invoice || data;
    if (!inv) return this.toast('No invoice to print', 'warning');
    const link = this.docPrintQrLink(data);
    const qr = link ? await this.qrUrl(link) : '';
    this.openA4View(this.wrapPrint(this.invoiceInner(data, qr), { paper: 'a4', title: inv.invoice_no || 'Invoice' }));
  },
  docLogoHtml(className = 'inv-logo') {
    const b = this.brand();
    const initial = this.esc(String(b.system_short_name || b.system_name || 'A').charAt(0));
    const url = this.logoUrl();
    if (!url) return `<div class="doc-mark">${initial}</div>`;
    return `<span class="doc-logo-wrap"><img class="${className}" src="${this.esc(url)}" alt="" onerror="this.parentElement.classList.add('is-broken')"><span class="doc-mark doc-mark-fb">${initial}</span></span>`;
  },
  patientPrintParty(patient = {}) {
    const meta = [
      patient.mrn,
      patient.phone,
      patient.gender ? this.humanize(patient.gender) : '',
      patient.date_of_birth ? 'DOB: ' + this.date(patient.date_of_birth) : '',
      patient.age != null ? patient.age + ' yrs' : '',
      patient.blood_group ? 'Blood group: ' + patient.blood_group : '',
    ].filter(Boolean);
    return {
      name: patient.full_name || '—',
      code: patient.mrn || '',
      phone: patient.phone || '',
      address: patient.address || '',
      city: patient.city || '',
      meta,
    };
  },
  clinicTableSection(title, columns, rows, emptyMsg = 'No rows.') {
    const cols = columns || [];
    const body = (rows || []).length
      ? rows.map((r) => `<tr>${cols.map((col) => {
        const key = typeof col === 'string' ? col : col.key;
        const right = typeof col === 'object' && col.align === 'right';
        const cls = right ? ' class="r"' : '';
        const val = typeof col === 'string' ? r[col] : r[col.key];
        return `<td${cls}>${this.esc(val != null && val !== '' ? val : '—')}</td>`;
      }).join('')}</tr>`).join('')
      : `<tr><td colspan="${Math.max(cols.length, 1)}" style="text-align:center;color:#64748b;padding:16px">${this.esc(emptyMsg)}</td></tr>`;
    const heads = cols.map((col) => {
      const label = typeof col === 'string' ? this.humanize(col) : (col.title || this.humanize(col.key));
      const right = typeof col === 'object' && col.align === 'right';
      return `<th${right ? ' class="r"' : ''}>${this.esc(label)}</th>`;
    }).join('');
    return `${title ? `<h2 class="clinic-sec-title">${this.esc(title)}</h2>` : ''}<table class="doc"><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table>`;
  },
  clinicDocShell({ docTitle, docSubtitle = '', patient = {}, kpis = [], band = '', bodyHtml = '' }) {
    const c = this.companyInfo();
    const logo = this.docLogoHtml('inv-logo');
    const partyMeta = [patient.code, patient.phone, patient.address, patient.city].filter(Boolean).concat(patient.meta || []);
    const kpiHtml = (kpis || []).length
      ? `<div class="doc-kpis">${kpis.map((k) => `<div><div class="k">${this.esc(k.label)}</div><div class="v">${k.value}</div></div>`).join('')}</div>`
      : '';
    const bandHtml = band ? `<div class="stmt-band"><div>${band}</div></div>` : '';
    return `<div class="sheet">
      <div class="inv-top">
        <div>${logo}<div class="inv-co">${this.esc(c.name)}</div>
          <div class="inv-meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div></div>
        <div class="inv-title">
          <h1>${this.esc(docTitle)}</h1>
          <p>${docSubtitle ? this.esc(docSubtitle) + '<br>' : ''}Printed ${this.esc(this.dateTime(new Date()))}</p>
        </div>
      </div>
      <div class="stmt-parties">
        <div>
          <h3>FROM (CLINIC)</h3>
          <div class="who">${this.esc(c.name)}</div>
          <div class="meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div>
        </div>
        <div>
          <h3>PATIENT</h3>
          <div class="who">${this.esc(patient.name || '—')}</div>
          <div class="meta">${partyMeta.map((l) => this.esc(l)).join('<br>') || '—'}</div>
        </div>
      </div>
      ${bandHtml}${kpiHtml}${bodyHtml}
      <div class="inv-foot"><div>${this.esc(c.thankYou)}<div class="pwr">Powered by ${this.esc(c.short)}</div></div></div>
    </div>`;
  },
  printPatientClinicTable(patient = {}, { docTitle = 'CLINIC REPORT', docSubtitle = '', sectionTitle = '', columns = [], rows = [], emptyMsg = 'No rows.', kpis = [] } = {}) {
    const pt = this.patientPrintParty(patient);
    const bodyHtml = this.clinicTableSection(sectionTitle, columns, rows, emptyMsg);
    const inner = this.clinicDocShell({
      docTitle,
      docSubtitle,
      patient: pt,
      kpis,
      band: sectionTitle ? `<strong>${this.esc(sectionTitle)}</strong>` : '',
      bodyHtml,
    });
    this.openA4View(this.wrapPrint(inner, { paper: 'a4', title: (patient.full_name || docTitle) + ' report' }));
  },
  isoDateLocal(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  isoMonthStartLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  },
  filterPatientLedgerByRange(ledger, from, to) {
    const list = Array.isArray(ledger) ? [...ledger] : [];
    list.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    return list.filter((r) => {
      const d = String(r.at || '').slice(0, 10);
      if (!d) return true;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  },
  patientLedgerOpeningBalance(ledger, from) {
    if (!from) return 0;
    let last = 0;
    for (const r of ledger || []) {
      const d = String(r.at || '').slice(0, 10);
      if (d && d < from) last = Number(r.balance) || last;
    }
    return last;
  },
  buildPatientStatementInner(patient = {}, from = '', to = '') {
    const c = this.companyInfo();
    const logo = this.docLogoHtml('inv-logo');
    const ledgerAll = patient.ledger || [];
    const filtered = this.filterPatientLedgerByRange(ledgerAll, from, to);
    const opening = from ? this.patientLedgerOpeningBalance(ledgerAll, from) : 0;
    let debitTot = 0;
    let creditTot = 0;
    let running = opening;
    const rows = filtered.map((r) => {
      const debit = Number(r.charged) || 0;
      const credit = Number(r.paid) || 0;
      debitTot += debit;
      creditTot += credit;
      running += debit - credit;
      return {
        date: this.dateTime(r.at),
        type: r.label || r.type || '',
        ref: (r.ref || '') + (r.description ? ' — ' + r.description : ''),
        debit: debit ? this.money(debit) : '—',
        credit: credit ? this.money(credit) : '—',
        balance: this.money(running),
      };
    });
    const closing = filtered.length ? running : opening;
    const periodLabel = from || to
      ? `${from ? this.date(from) : '…'} — ${to ? this.date(to) : '…'}`
      : 'All dates';
    const coMini = [c.address, c.city, c.phones ? `Tel: ${c.phones}` : '', c.email || ''].filter(Boolean);
    const cols = [
      { key: 'date', title: 'Date / time' },
      { key: 'type', title: 'Type' },
      { key: 'ref', title: 'Reference' },
      { key: 'debit', title: 'Debit', align: 'right' },
      { key: 'credit', title: 'Credit', align: 'right' },
      { key: 'balance', title: 'Balance', align: 'right' },
    ];
    const tableHtml = this.clinicTableSection('', cols, rows, 'No activity in this period.');
    return `<div class="sheet patient-stmt">
      <header class="stmt-letterhead">
        <div class="stmt-brand-center">${logo}
          <div class="stmt-co-name">${this.esc(c.name)}</div>
          <div class="stmt-co-mini">${coMini.map((l) => this.esc(l)).join(' · ')}</div>
        </div>
        <div class="stmt-doc-head">
          <h1>PATIENT ACCOUNT STATEMENT</h1>
          <p class="stmt-period">Period: ${this.esc(periodLabel)}</p>
          <p class="stmt-printed">Printed ${this.esc(this.dateTime(new Date()))}</p>
        </div>
      </header>
      <div class="stmt-patient-bar">
        <strong>${this.esc(patient.full_name || '—')}</strong>
        ${patient.mrn ? `<span>${this.esc(patient.mrn)}</span>` : ''}
        ${patient.phone ? `<span>${this.esc(patient.phone)}</span>` : ''}
      </div>
      ${from && opening ? `<p class="stmt-opening">Opening balance: <strong>${this.money(opening)}</strong></p>` : ''}
      ${tableHtml}
      <table class="stmt-tot">
        ${from && opening ? `<tr><td>Opening balance</td><td class="r">${this.money(opening)}</td></tr>` : ''}
        <tr><td>Total debit</td><td class="r">${this.money(debitTot)}</td></tr>
        <tr><td>Total credit</td><td class="r">${this.money(creditTot)}</td></tr>
        <tr class="grand"><td>Closing balance</td><td class="r">${this.money(closing)}</td></tr>
      </table>
      <div class="stmt-sign">
        <div class="stmt-sign-pad"></div>
        <div class="stmt-sign-label">Authorized signature</div>
      </div>
      <div class="inv-foot"><div>${this.esc(c.thankYou)}<div class="pwr">Powered by ${this.esc(c.short)}</div></div></div>
    </div>`;
  },
  openPatientStatementView(patient = {}, { from: fromIn, to: toIn } = {}) {
    const from = fromIn || this.isoMonthStartLocal();
    const to = toIn || this.isoDateLocal();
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
      <iframe class="erp-a4-frame" id="erpA4Frame" title="Patient statement"></iframe>`;
    document.body.appendChild(wrap);
    document.body.classList.add('erp-a4-open');
    const frame = wrap.querySelector('#erpA4Frame');
    const render = () => {
      const html = this.wrapPrint(this.buildPatientStatementInner(patient, from, to), {
        paper: 'a4',
        title: 'Statement — ' + (patient.full_name || ''),
      });
      const doc = frame.contentDocument;
      doc.open();
      doc.write(html);
      doc.close();
    };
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
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    };
    wrap.querySelector('#erpA4Print').onclick = doPrint;
    wrap.querySelector('#erpA4Close').onclick = close;
    document.addEventListener('keydown', onKey, true);
    render();
  },
  printPatientClinicLedger(patient = {}, range = {}) {
    this.openPatientStatementView(patient, range);
  },
  printPatientClinicReport(patient = {}) {
    const f = patient.financial_summary || {};
    const kpis = [
      { label: 'Appointments', value: String((patient.appointments || []).length) },
      { label: 'Visits', value: String((patient.visits || []).length) },
      { label: 'Prescriptions', value: String((patient.prescriptions || []).length) },
      { label: 'Lab orders', value: String((patient.lab_orders || []).length) },
      { label: 'Outstanding', value: this.money(f.outstanding) },
    ];
    const allergyRows = (patient.allergies || []).map((a) => ({
      allergen: a.allergen || '',
      severity: a.severity || '',
      reaction: a.reaction || '',
    }));
    const historyRows = (patient.history || []).map((h) => ({
      condition: h.condition_name || '',
      status: h.status || '',
      details: h.details || '',
    }));
    const ledgerRows = (patient.ledger || []).map((r) => ({
      date: this.dateTime(r.at),
      type: r.label || r.type || '',
      ref: r.ref || '',
      charged: r.charged ? this.money(r.charged) : '—',
      paid: r.paid ? this.money(r.paid) : '—',
      balance: this.money(r.balance),
    }));
    const apptRows = (patient.appointments || []).map((a) => ({
      no: a.appointment_no || '',
      date: this.date(a.appointment_date),
      doctor: a.doctor_name || '—',
      reason: a.reason || '—',
      status: a.status || '',
    }));
    const rxRows = (patient.prescriptions || []).map((r) => ({
      no: r.prescription_no || '',
      date: this.date(r.prescription_date),
      doctor: r.doctor_name || '—',
      items: String(r.item_count || 0),
      status: r.status || '',
    }));
    const labRows = (patient.lab_orders || []).map((o) => ({
      order: o.order_no || '',
      date: this.date(o.order_date),
      tests: String(o.test_count || 0),
      total: this.money(o.total_amount),
      status: o.status || '',
    }));
    const visitRows = (patient.visits || []).map((v) => ({
      no: v.visit_no || '',
      date: this.date(v.visit_date),
      doctor: v.doctor_name || '—',
      diagnosis: v.diagnosis || '—',
      status: v.status || '',
    }));
    const invRows = (patient.invoices || []).map((i) => ({
      invoice: i.invoice_no || '',
      date: this.date(i.invoice_date),
      status: i.status || '',
      total: this.money(i.total_amount),
      paid: this.money(i.paid_amount),
    }));
    let bodyHtml = '';
    if (allergyRows.length) {
      bodyHtml += this.clinicTableSection('Known allergies', [
        { key: 'allergen', title: 'Allergen' },
        { key: 'severity', title: 'Severity' },
        { key: 'reaction', title: 'Reaction' },
      ], allergyRows);
    }
    if (historyRows.length) {
      bodyHtml += this.clinicTableSection('Medical history', [
        { key: 'condition', title: 'Condition' },
        { key: 'status', title: 'Status' },
        { key: 'details', title: 'Details' },
      ], historyRows);
    }
    bodyHtml += this.clinicTableSection('Account ledger', [
      { key: 'date', title: 'Date' },
      { key: 'type', title: 'Type' },
      { key: 'ref', title: 'Reference' },
      { key: 'charged', title: 'Charged', align: 'right' },
      { key: 'paid', title: 'Paid', align: 'right' },
      { key: 'balance', title: 'Balance', align: 'right' },
    ], ledgerRows, 'No ledger lines.');
    if (invRows.length) {
      bodyHtml += this.clinicTableSection('Invoices', [
        { key: 'invoice', title: 'Invoice' },
        { key: 'date', title: 'Date' },
        { key: 'status', title: 'Status' },
        { key: 'total', title: 'Total', align: 'right' },
        { key: 'paid', title: 'Paid', align: 'right' },
      ], invRows);
    }
    bodyHtml += this.clinicTableSection('Appointments', [
      { key: 'no', title: 'No' },
      { key: 'date', title: 'Date' },
      { key: 'doctor', title: 'Doctor' },
      { key: 'reason', title: 'Reason' },
      { key: 'status', title: 'Status' },
    ], apptRows, 'No appointments.');
    bodyHtml += this.clinicTableSection('Prescriptions', [
      { key: 'no', title: 'No' },
      { key: 'date', title: 'Date' },
      { key: 'doctor', title: 'Doctor' },
      { key: 'items', title: 'Items', align: 'right' },
      { key: 'status', title: 'Status' },
    ], rxRows, 'No prescriptions.');
    bodyHtml += this.clinicTableSection('Laboratory', [
      { key: 'order', title: 'Order' },
      { key: 'date', title: 'Date' },
      { key: 'tests', title: 'Tests', align: 'right' },
      { key: 'total', title: 'Total', align: 'right' },
      { key: 'status', title: 'Status' },
    ], labRows, 'No lab orders.');
    bodyHtml += this.clinicTableSection('Visits', [
      { key: 'no', title: 'Visit no' },
      { key: 'date', title: 'Date' },
      { key: 'doctor', title: 'Doctor' },
      { key: 'diagnosis', title: 'Diagnosis' },
      { key: 'status', title: 'Status' },
    ], visitRows, 'No visits.');
    const inner = this.clinicDocShell({
      docTitle: 'PATIENT CLINIC REPORT',
      docSubtitle: 'Clinical summary & billing',
      patient: this.patientPrintParty(patient),
      kpis,
      band: 'Full patient record · <strong>As of print date</strong>',
      bodyHtml,
    });
    this.openA4View(this.wrapPrint(inner, { paper: 'a4', title: 'Clinic report — ' + (patient.full_name || '') }));
  },
  docHeader(title, subtitle = '') {
    const b = this.brand();
    const logo = this.docLogoHtml('doc-logo');
    const phones = [b.phone, b.phone_2].filter(Boolean).join(' / ');
    const lines = [b.legal_name || b.system_name, b.address, b.city, phones ? 'Tel: ' + phones : '', b.email ? 'Email: ' + b.email : ''].filter(Boolean);
    return `<header class="doc-head">
      <div class="doc-brand">${logo}
        <div>
          <div class="doc-name">${this.esc(b.system_name || '')}</div>
          <div class="doc-meta">${lines.map((l) => this.esc(l)).join('<br>')}</div>
        </div>
      </div>
      <div class="doc-title-block">
        <h1>${this.esc(title)}</h1>
        ${subtitle ? `<p>${this.esc(subtitle)}</p>` : ''}
        <p class="doc-printed">Printed ${this.dateTime(new Date())}</p>
      </div>
    </header>`;
  },
  printDoc({ title, subtitle = '', columns = [], rows = [], fields = [], landscape = false, notes = '', kpis = [] }) {
    const c = this.companyInfo();
    let body = '';
    if (fields.length) {
      body = `<table class="doc">${fields.map((f) => `<tr><td>${this.esc(f[0])}</td><td>${f[1] ?? '—'}</td></tr>`).join('')}</table>`;
    } else {
      const cols = columns.length ? columns : (rows[0] ? Object.keys(rows[0]) : []);
      body = `<table class="doc"><thead><tr>${cols.map((col) => `<th>${this.esc(this.humanize(col))}</th>`).join('')}</tr></thead>
        <tbody>${rows.length ? rows.map((r) => `<tr>${cols.map((col) => `<td>${this.cell(col, r[col])}</td>`).join('')}</tr>`).join('') : '<tr><td colspan="' + Math.max(cols.length, 1) + '">No rows</td></tr>'}</tbody></table>`;
    }
    const kpiHtml = (kpis || []).length
      ? `<div class="doc-kpis">${kpis.map((k) => `<div><div class="k">${this.esc(k.label)}</div><div class="v">${k.value}</div></div>`).join('')}</div>`
      : '';
    const notesHtml = notes ? `<p class="doc-notes">${this.esc(notes)}</p>` : '';
    const inner = `<div class="sheet">${this.docHeader(title, subtitle)}${kpiHtml}${notesHtml}${body}
      <div class="inv-foot"><div>${this.esc(c.thankYou)}<div class="pwr">Powered by ${this.esc(c.short)}</div></div></div></div>`;
    this.openA4View(this.wrapPrint(inner, { paper: landscape ? 'a4-land' : 'a4', title }));
  },
  printPartyStatement({
    kind = 'customer',
    party = {},
    ledger = [],
    from = '',
    to = '',
    status = '',
    opening,
    billed,
    paid,
    returned,
    balance,
  } = {}) {
    const c = this.companyInfo();
    const isSup = kind === 'supplier';
    const label = isSup ? 'STATEMENT OF ACCOUNT' : 'STATEMENT OF ACCOUNT';
    const partyLabel = isSup ? 'TO (SUPPLIER)' : 'TO (CUSTOMER)';
    const period = from || to
      ? [from ? this.date(from) : '…', to ? this.date(to) : '…'].join(' — ')
      : 'All dates';
    const statusNote = status ? ` · ${this.humanize(status)}` : '';
    const logo = this.docLogoHtml('inv-logo');
    const partyMeta = [party.code, party.phone, party.email, party.address, party.city].filter(Boolean);

    let debitTot = 0;
    let creditTot = 0;
    let running = Number(opening) || 0;
    const lines = (ledger || []).map((l) => {
      const debit = Number(l.debit) || 0;
      const credit = Number(l.credit) || 0;
      debitTot += debit;
      creditTot += credit;
      running += debit - credit;
      return {
        date: l.date || '',
        type: l.type || '',
        ref: l.ref || '',
        debit,
        credit,
        balance: running,
      };
    });
    const closing = Number.isFinite(Number(balance)) ? Number(balance) : running;
    const rowsHtml = lines.length
      ? lines.map((l) => `<tr>
          <td>${this.esc(this.date(l.date) || l.date || '')}</td>
          <td>${this.esc(l.type)}</td>
          <td>${this.esc(l.ref)}</td>
          <td class="r">${l.debit ? this.money(l.debit) : '—'}</td>
          <td class="r">${l.credit ? this.money(l.credit) : '—'}</td>
          <td class="r">${this.money(l.balance)}</td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:16px">No movements in this filter.</td></tr>';

    const kpiHtml = `<div class="doc-kpis">
      <div><div class="k">Opening</div><div class="v">${this.money(opening)}</div></div>
      <div><div class="k">Debit</div><div class="v">${this.money(debitTot)}</div></div>
      <div><div class="k">Credit</div><div class="v">${this.money(creditTot)}</div></div>
      <div><div class="k">Closing</div><div class="v">${this.money(closing)}</div></div>
      <div><div class="k">Lines</div><div class="v">${lines.length}</div></div>
    </div>`;

    const inner = `<div class="sheet">
      <div class="inv-top">
        <div>${logo}<div class="inv-co">${this.esc(c.name)}</div>
          <div class="inv-meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div></div>
        <div class="inv-title">
          <h1>${this.esc(label)}</h1>
          <p>${this.esc(isSup ? 'Accounts payable' : 'Accounts receivable')}<br>
          Printed ${this.esc(this.dateTime(new Date()))}</p>
        </div>
      </div>
      <div class="stmt-parties">
        <div>
          <h3>FROM</h3>
          <div class="who">${this.esc(c.name)}</div>
          <div class="meta">${this.contactLines(c).map((l) => this.esc(l)).join('<br>')}</div>
        </div>
        <div>
          <h3>${this.esc(partyLabel)}</h3>
          <div class="who">${this.esc(party.name || '—')}</div>
          <div class="meta">${partyMeta.map((l) => this.esc(l)).join('<br>') || '—'}</div>
        </div>
      </div>
      <div class="stmt-band">
        <div>Period: <strong>${this.esc(period)}${this.esc(statusNote)}</strong></div>
        <div>${lines.length} line${lines.length === 1 ? '' : 's'} (as filtered)</div>
      </div>
      ${kpiHtml}
      <table class="doc">
        <thead><tr>
          <th>Date</th><th>Type</th><th>Ref</th>
          <th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <table class="stmt-tot">
        <tr><td>Period debit</td><td class="r">${this.money(debitTot)}</td></tr>
        <tr><td>Period credit</td><td class="r">${this.money(creditTot)}</td></tr>
        <tr class="grand"><td>Closing balance</td><td class="r">${this.money(closing)}</td></tr>
      </table>
      <div class="inv-foot">
        <div>${this.esc(c.thankYou)}<div class="pwr">Powered by ${this.esc(c.short)}</div></div>
      </div>
    </div>`;
    this.openA4View(this.wrapPrint(inner, { paper: 'a4', title: (party.name || label) + ' statement' }));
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
    let display = value;
    const useTone = tone || 'primary';
    const n = raw != null && Number.isFinite(Number(raw))
      ? Number(raw)
      : (typeof value === 'number' && Number.isFinite(value) ? Number(value) : null);
    if (n != null && typeof value !== 'string') display = this.moneyCell(n);
    const body = `<div class="card-soft stat-card h-100">
      <div class="d-flex justify-content-between align-items-start">
        <div><div class="label">${this.esc(label)}</div><div class="value">${display}</div></div>
        <i class="bi ${this.iconClass(icon)} fs-5 text-${useTone}" aria-hidden="true"></i>
      </div>
    </div>`;
    return href ? `<a class="stat-card-link" href="${this.esc(href)}">${body}</a>` : body;
  },

  /** Shared From/To/Status filter bar for document list pages. */
  docListFilters({ from = '', to = '', status = '', statuses = [], prefix = 'doc', money = false, summary = true } = {}) {
    const opts = [['', 'All statuses'], ...statuses.map((s) => Array.isArray(s) ? s : [s, s])];
    return `<div class="card-soft filter-card no-print mb-3">
      <div class="table-filters report-filters filter-row-single align-items-center">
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
    </div>
    ${summary ? `<div id="${prefix}Summary" class="mb-3"></div>` : ''}`;
  },

  bindDocListFilters(dt, {
    prefix = 'doc',
    money = false,
    statusMap = null,
    labels = {},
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
      if (st === 'unpaid') {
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
          if (money && st === 'posted') return 'Unpaid';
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
            icon: 'bi-collection',
            tone: active === '' ? 'primary' : 'secondary',
            raw: money ? Number(sum.total_amount || 0) : Number(sum.total_count || 0),
            _status: '',
          },
          ...by.map((row) => ({
            label: labelOf(row.status),
            count: Number(row.count || 0),
            amount: money ? Number(row.amount || 0) : null,
            icon: 'bi-tag',
            tone: (active === row.status || (active === 'unpaid' && row.status === 'posted')) ? 'primary' : toneOf(row.status),
            raw: money ? Number(row.amount || 0) : Number(row.count || 0),
            _status: money && row.status === 'posted' ? 'unpaid' : row.status,
          })),
        ];
        box.innerHTML = `<div class="doc-status-row report-summary" role="group" aria-label="Filter by status">${cards.map((c) => {
          const activeCls = (active === c._status || (!active && c._status === '')) ? ' is-active' : '';
          const valueBlock = money && c.amount != null
            ? `<div class="doc-stat-count">${this.esc(String(c.count))}</div>
               <div class="doc-stat-amt">${this.moneyCell(c.amount)}</div>`
            : `<div class="doc-stat-count">${this.esc(String(c.count))}</div>`;
          return `<button type="button" class="doc-status-chip${activeCls}" data-doc-status="${this.esc(c._status)}">
            <span class="doc-stat-label">${this.esc(c.label)}</span>
            <div class="doc-stat-body">${valueBlock}</div>
            <i class="bi ${this.iconClass(c.icon)} doc-stat-icon" aria-hidden="true"></i>
          </button>`;
        }).join('')}</div>`;
        box.querySelectorAll('[data-doc-status]').forEach((btn) => {
          btn.onclick = () => apply({ status: btn.getAttribute('data-doc-status') || '' });
        });
      },
    };
  },

  /** `YYYY-MM-DD` for `<input type="date">` from API date/datetime strings. */
  dateInputValue(v) {
    if (v == null || v === '') return '';
    const m = String(v).match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : String(v).slice(0, 10);
  },

  /**
   * Ensure `<select>` lists include the saved id (inactive lookups are omitted)
   * and sync Select2 after the modal opens.
   */
  selectOptions(rows, value, label, selected, sub, missingLabel) {
    const list = rows || [];
    const sel = selected != null && selected !== '' ? String(selected) : '';
    let html = `<option value="">Select...</option>` + list.map((r) => {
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
      return `<option value="${this.esc(v)}"${extra} ${String(v) === sel ? 'selected' : ''}>${this.esc(l)}</option>`;
    }).join('');
    if (sel && !list.some((r) => String(r[value]) === sel)) {
      html += `<option value="${this.esc(sel)}" selected>${this.esc(missingLabel || ('#' + sel))}</option>`;
    }
    return html;
  },

  /** Push saved values into a modal form and refresh Select2 (jQuery). */
  hydrateForm(form, data) {
    if (!form || !data || typeof data !== 'object') return;
    form.querySelectorAll('[name]').forEach((el) => {
      const name = el.name;
      if (!name || el.type === 'file' || el.type === 'radio') return;
      if (el.type === 'checkbox') {
        if (name === 'is_clinician') el.checked = Number(data.is_clinician) === 1;
        else el.checked = !!data[name];
        return;
      }
      let val = data[name];
      if (name === 'login_username' && (val === undefined || val === null)) val = data.username;
      if (val === undefined || val === null) return;
      if (el.type === 'date') val = this.dateInputValue(val);
      if (el.tagName === 'SELECT') {
        const sv = String(val);
        if (sv && ![...el.options].some((o) => o.value === sv)) {
          const labelKeys = { branch_id: 'branch_name', department_id: 'department_name', position_id: 'position_name', specialization_id: 'specialization_name' };
          const lbl = (labelKeys[name] && data[labelKeys[name]]) ? String(data[labelKeys[name]]) : sv;
          el.add(new Option(lbl, sv, true, true));
        }
        el.value = sv;
        if (window.jQuery && $(el).hasClass('select2-hidden-accessible')) {
          $(el).val(sv).trigger('change');
        }
        return;
      }
      if (el.type === 'number') val = this.moneyInput(val);
      el.value = String(val);
    });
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
    // Clothing axes.
    size: { endpoint: '/sizes', title: 'Size', label: 'name', fields: [
      { name: 'name', label: 'Size', required: true },
      { name: 'code', label: 'Short code (e.g. M, 2XL, 7-8Y)' },
    ], defaults: { is_active: 1 } },
    color: { endpoint: '/colors', title: 'Colour', label: 'name', fields: [
      { name: 'name', label: 'Colour', required: true },
      { name: 'code', label: 'Short code (e.g. BLK)' },
      { name: 'hex_code', label: 'Swatch (#000000)' },
    ], defaults: { is_active: 1 } },
    tax: { endpoint: '/taxes', title: 'Tax', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'rate', label: 'Rate %', type: 'number', required: true, step: '0.01', min: '0' },
    ], defaults: { is_inclusive: 0, is_active: 1 } },
    customer: { endpoint: '/customers', title: 'Patient', label: 'name', fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Phone' },
    ], defaults: { status: 'active' } },
    patient: { endpoint: '/patients', title: 'Patient', label: 'full_name', fields: [
      { name: 'full_name', label: 'Full name', required: true, placeholder: 'e.g. Ahmed Mohamed Ali' },
      { name: 'phone', label: 'Mobile', placeholder: 'e.g. 0612345678' },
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
    // What a member of staff practises — General Medicine for a doctor,
    // Laboratory or Nursing for the rest of the team. The staff form adds a value
    // inline, so one list serves everyone and nobody types a specialty twice.
    specialization: { endpoint: '/specializations', title: 'Specialization', label: 'name', fields: [
      { name: 'name', label: 'Specialization', required: true, placeholder: 'e.g. Paediatrics' },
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
      { name: 'cost_price', label: 'Cost (purchase)', type: 'number', step: '0.01', min: '0' },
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
    // Laboratory test categories: the "New test" form adds one inline, so the
    // catalogue can be organised without leaving the form. The code is derived
    // server-side from the name.
    lab_category: { endpoint: '/lab-test-categories', title: 'Lab category', label: 'name', fields: [
      { name: 'name', label: 'Category name', required: true, placeholder: 'e.g. Haematology' },
    ], defaults: { is_active: 1 } },
  },
  lookupKey(sel) {
    if (sel.dataset.lookup) return sel.dataset.lookup;
    const map = {
      category_id: 'category', brand_id: 'brand', unit_id: 'unit', tax_id: 'tax',
      customer_id: 'customer', patient_id: 'patient', supplier_id: 'supplier', product_id: 'product',
      department_id: 'department', position_id: 'position',
      specialization_id: 'specialization',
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
        const labelKey = cfg?.label || 'name';
        const main = row[labelKey] || row.full_name || row.name || ('#' + id);
        let display = main;
        if (row.full_name || row.phone) {
          const ph = row.phone ? ` (${row.phone})` : '';
          display = `${id} — ${row.full_name || main}${ph}`;
        }
        const opt = new Option(display, String(id), true, true);
        if (row.sku) opt.setAttribute('data-sub', row.sku);
        else if (row.phone) opt.setAttribute('data-sub', row.phone);
        else if (row.mrn) opt.setAttribute('data-sub', row.mrn);
        sel.appendChild(opt);
        if (window.jQuery && $(sel).data('select2')) {
          $(sel).val(String(id)).trigger('change');
          $(sel).trigger({
            type: 'select2:select',
            params: { data: { id, text: display, sku: row.sku, sale_price: row.sale_price, unit_id: row.unit_id, tax_rate: row.tax_rate, stock: row.stock, name: row.name, row } },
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
  productSelectOptions(rows, priceKey = 'cost') {
    return '<option value=""></option>' + (rows || []).map((p) => {
      const price = priceKey === 'sale' ? p.sale_price : p.cost_price;
      const sub = [p.sku, p.barcode, price != null && price !== '' ? this.money(price) : ''].filter(Boolean).join(' · ');
      return `<option value="${this.esc(p.id)}" data-sub="${this.esc(sub)}" data-unit-id="${this.esc(p.unit_id || '')}" data-unit-name="${this.esc(p.unit_name || '')}" data-sku="${this.esc(p.sku || '')}" data-barcode="${this.esc(p.barcode || '')}" data-stock="${this.esc(p.stock != null ? p.stock : '')}" data-cost="${this.esc(this.moneyInput(p.cost_price))}" data-sale="${this.esc(this.moneyInput(p.sale_price))}" data-tax="${this.esc(p.tax_rate || 0)}">${this.esc(p.name)}</option>`;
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
    $(sel).select2({
      width: '100%',
      dropdownParent: $(this.select2Parent(sel)),
      placeholder: sel.getAttribute('placeholder') || 'Select or search…',
      allowClear: !sel.required,
      minimumResultsForSearch: 0,
      matcher: (params, data) => {
        if ($.trim(params.term) === '') return data;
        if (!data.id) return null;
        const term = String(params.term).toLowerCase();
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
        if (!item.id) return item.text;
        const sub = item.element ? item.element.getAttribute('data-sub') : '';
        if (!sub) return item.text;
        const $el = $('<span class="s2-opt"><span class="s2-opt-title"></span><span class="s2-opt-sub"></span></span>');
        $el.find('.s2-opt-title').text(item.text);
        $el.find('.s2-opt-sub').text(sub);
        return $el;
      },
      templateSelection: (item) => {
        if (!item.id) return item.text || '';
        const showSub = sel.dataset.selectionSub === '1';
        const sub = item.element ? item.element.getAttribute('data-sub') : '';
        if (showSub && sub && !String(item.text).includes(sub)) return item.text + ' · ' + sub;
        return item.text;
      },
    });
    const current = sel.value;
    if (current) $(sel).val(current).trigger('change');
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
        processResults: (res, params) => {
          const payload = res.data || {};
          const rows = Array.isArray(res.data) ? res.data : (payload.rows || []);
          const page = Number(payload.page || params?.page || 1);
          const per = Number(payload.per_page || opts.extra?.per_page || 25);
          const total = Number(payload.total ?? rows.length);
          return {
            results: rows.map(mapRow),
            pagination: { more: page * per < total },
          };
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
      'variant_mode', 'gender',
      'filterProdStatus', 'filterProdStock', 'filterProdMode', 'filterProdCategory', 'filterProdBrand',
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
      if (btn.dataset.bound === '1') return;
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
    document.body.insertAdjacentHTML('beforeend', `
      <div class="erp-stack-overlay" id="erpQuickOverlay" role="dialog" aria-modal="true">
        <div class="erp-stack-card" id="erpQuickCard">
          <form id="erpQuickForm">
            <div class="erp-stack-head">
              <h5 class="modal-title">Add ${this.esc(cfg.title)}</h5>
              <button type="button" class="btn-close" data-quick-close aria-label="Close"></button>
            </div>
            <div class="erp-stack-body">${fields}</div>
            <div class="erp-stack-foot">
              <button type="button" class="btn btn-outline-secondary" data-quick-close>Cancel</button>
              <button class="btn btn-primary" type="submit">Save</button>
            </div>
          </form>
        </div>
      </div>`);
    const el = document.getElementById('erpQuickOverlay');
    const parentModal = document.getElementById('erpModal');
    const parentInst = parentModal ? window.bootstrap?.Modal.getInstance(parentModal) : null;
    parentModal?.classList.add('erp-modal-buried');
    parentModal?.setAttribute('inert', '');
    try { parentInst?._focustrap?.deactivate(); } catch { /* ignore */ }
    this.markRequired(el);
    this.bindMoneyInputs(el);
    el.querySelectorAll('select.form-select').forEach((sel) => this.initSelect2(sel));
    const trapStop = (e) => e.stopPropagation();
    ['focusin', 'mousedown', 'pointerdown', 'touchstart'].forEach((ev) => el.addEventListener(ev, trapStop));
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
      parentModal?.classList.remove('erp-modal-buried');
      parentModal?.removeAttribute('inert');
      try { parentInst?._focustrap?.activate(); } catch { /* ignore */ }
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
  async modalForm(title, fieldsHtml, onSubmit, opts = {}) {
    const id = 'erpModal';
    this.disposeModalEl(document.getElementById(id));
    this.sweepModalBackdrops();
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal fade erp-modal" id="${id}" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="true">
        <div class="modal-dialog ${opts.size || 'modal-lg'} modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <form id="${id}Form">
              <div class="modal-header"><h5 class="modal-title">${this.esc(title)}</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
              <div class="modal-body">
                <div class="erp-modal-alert-wrap d-none mb-3" role="alert" aria-live="polite"></div>
                ${fieldsHtml}
              </div>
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
    el.addEventListener('shown.bs.modal', () => {
      try { bootstrap.Modal.getInstance(el)?._focustrap?.deactivate(); } catch { /* ignore */ }
      this.bindLookups(el);
      this.bindMoneyInputs(el);
      if (opts.model) this.hydrateForm(el.querySelector('form'), opts.model);
    }, { once: true });
    modal.show();
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      const fd = new FormData(e.target);
      const data = Object.fromEntries(fd.entries());
      this.omitEmptyCodes(data);
      try {
        this.clearModalAlert(el);
        await this.withBusy(btn, async () => {
          await onSubmit(data, e.target);
          modal.hide();
        }, { busyText: opts.busyText || 'Saving...', silent: true });
      } catch (err) {
        this.showModalAlert(el, err);
      }
    };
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
