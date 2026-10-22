/**
 * Reusable DataTable manager.
 * Used by Medicines, Products, Customers, Suppliers, Inventory, Sales, and the rest.
 */
const DataTableManager = {
  _list: [],
  _bound: false,
  _handlers: new WeakMap(),

  icons: {
    dashboard: 'bi-speedometer2',
    medicines: 'bi-capsule',
    products: 'bi-box',
    inventory: 'bi-box-seam',
    stock: 'bi-stack',
    batch: 'bi-layers',
    expiry: 'bi-calendar-x',
    purchase: 'bi-cart-plus',
    purchase_order: 'bi-file-earmark-text',
    goods_receipt: 'bi-box-arrow-in-down',
    sales: 'bi-cart-check',
    pos: 'bi-shop',
    customers: 'bi-people',
    suppliers: 'bi-truck',
    patients: 'bi-person-vcard',
    doctors: 'bi-person-badge',
    prescription: 'bi-prescription2',
    transfer: 'bi-arrow-left-right',
    adjustment: 'bi-sliders',
    stock_count: 'bi-clipboard2-check',
    accounting: 'bi-calculator',
    payments: 'bi-cash-stack',
    expenses: 'bi-wallet2',
    reports: 'bi-bar-chart-line',
    users: 'bi-person-gear',
    roles: 'bi-shield-lock',
    settings: 'bi-gear',
    notifications: 'bi-bell',
    audit: 'bi-clock-history',
    search: 'bi-search',
    view: 'bi-eye',
    edit: 'bi-pencil-square',
    delete: 'bi-trash3',
    print: 'bi-printer',
    export: 'bi-download',
    add: 'bi-plus-lg',
    filter: 'bi-funnel',
    refresh: 'bi-arrow-clockwise',
    duplicate: 'bi-copy',
    barcode: 'bi-upc-scan',
    more: 'bi-three-dots-vertical',
  },

  statuses: {
    active: { class: 'status-active', icon: 'bi-check-circle', label: 'Active' },
    inactive: { class: 'status-inactive', icon: 'bi-dash-circle', label: 'Inactive' },
    pending: { class: 'status-pending', icon: 'bi-clock', label: 'Pending' },
    approved: { class: 'status-approved', icon: 'bi-check2-circle', label: 'Approved' },
    posted: { class: 'status-posted', icon: 'bi-check-circle', label: 'Posted' },
    cancelled: { class: 'status-cancelled', icon: 'bi-x-circle', label: 'Canceled' },
    expired: { class: 'status-expired', icon: 'bi-calendar-x', label: 'Expired' },
    low_stock: { class: 'status-low', icon: 'bi-exclamation-triangle', label: 'Low Stock' },
    out_of_stock: { class: 'status-out', icon: 'bi-x-circle', label: 'Out of Stock' },
    on_po: { class: 'status-pending', icon: 'bi-truck', label: 'On PO — not received' },
    in_stock: { class: 'status-in-stock', icon: 'bi-check-circle', label: 'In Stock' },
    near_expiry: { class: 'status-pending', icon: 'bi-clock-history', label: 'Near Expiry' },
    draft: { class: 'status-draft', icon: 'bi-pencil', label: 'Draft' },
    quote: { class: 'status-draft', icon: 'bi-file-earmark-text', label: 'Quote' },
    reversed: { class: 'status-cancelled', icon: 'bi-arrow-counterclockwise', label: 'Reversed' },
    paid: { class: 'status-paid', icon: 'bi-check-circle', label: 'Paid' },
    unpaid: { class: 'status-unpaid', icon: 'bi-exclamation-circle', label: 'Unpaid' },
    partial: { class: 'status-partial', icon: 'bi-hourglass-split', label: 'Partial' },
    rejected: { class: 'status-cancelled', icon: 'bi-x-circle', label: 'Rejected' },
    in_transit: { class: 'status-approved', icon: 'bi-truck', label: 'In Transit' },
    received: { class: 'status-active', icon: 'bi-box-arrow-in-down', label: 'Received' },
    locked: { class: 'status-cancelled', icon: 'bi-lock', label: 'Locked' },
    reserved: { class: 'status-approved', icon: 'bi-bookmark', label: 'Reserved' },
    delivered: { class: 'status-active', icon: 'bi-check2-all', label: 'Delivered' },
    converted: { class: 'status-approved', icon: 'bi-arrow-repeat', label: 'Converted' },
    counting: { class: 'status-pending', icon: 'bi-clipboard2-check', label: 'Counting' },
    void: { class: 'status-cancelled', icon: 'bi-slash-circle', label: 'Void' },
    overdue: { class: 'status-overdue', icon: 'bi-calendar-x', label: 'Overdue' },
    archived: { class: 'status-inactive', icon: 'bi-archive', label: 'Archived' },
    create: { class: 'status-active', icon: 'bi-plus-circle', label: 'CREATE' },
    update: { class: 'status-pending', icon: 'bi-pencil-square', label: 'UPDATE' },
    delete: { class: 'status-cancelled', icon: 'bi-trash', label: 'DELETE' },
    post: { class: 'status-posted', icon: 'bi-check2-circle', label: 'POST' },
    close: { class: 'status-inactive', icon: 'bi-lock', label: 'CLOSE' },
    login: { class: 'status-approved', icon: 'bi-box-arrow-in-right', label: 'LOGIN' },
    logout: { class: 'status-inactive', icon: 'bi-box-arrow-right', label: 'LOGOUT' },
    // Laboratory: the order statuses (LaboratoryService::ORDER_STATUSES) and the
    // per-test statuses a sample can move through. Without these the lab screens
    // printed the raw enum ("sample_collected") instead of a readable badge.
    ordered: { class: 'status-pending', icon: 'bi-hourglass', label: 'Pending' },
    sample_collected: { class: 'status-approved', icon: 'bi-droplet-half', label: 'Sample collected' },
    processing: { class: 'status-pending', icon: 'bi-hourglass-split', label: 'Processing' },
    partially_completed: { class: 'status-partial', icon: 'bi-circle-half', label: 'Partially completed' },
    completed: { class: 'status-active', icon: 'bi-check2-circle', label: 'Completed' },
    recollection_required: { class: 'status-recollection-required', icon: 'bi-arrow-repeat', label: 'Recollection required' },
    sample_not_collected: { class: 'status-cancelled', icon: 'bi-slash-circle', label: 'Sample not collected' },
    sample_rejected: { class: 'status-cancelled', icon: 'bi-x-octagon', label: 'Sample rejected' },
    sample_lost: { class: 'status-cancelled', icon: 'bi-question-circle', label: 'Sample lost' },
    patient_refused: { class: 'status-cancelled', icon: 'bi-person-x', label: 'Patient refused' },
    patient_left: { class: 'status-cancelled', icon: 'bi-box-arrow-right', label: 'Patient left' },
    patient_did_not_return: { class: 'status-cancelled', icon: 'bi-person-dash', label: 'Patient did not return' },
  },
  txnTypes: {
    adjust_in: { class: 'status-active', label: 'Adjustment In' },
    adjust_out: { class: 'status-cancelled', label: 'Adjustment Out' },
    purchase: { class: 'status-posted', label: 'Purchase' },
    sale: { class: 'status-approved', label: 'Sale' },
    transfer_in: { class: 'status-active', label: 'Transfer In' },
    transfer_out: { class: 'status-pending', label: 'Transfer Out' },
    return: { class: 'status-pending', label: 'Return' },
    sales_return: { class: 'status-pending', label: 'Sales Return' },
    purchase_return: { class: 'status-pending', label: 'Purchase Return' },
    opening: { class: 'status-approved', label: 'Opening' },
    count: { class: 'status-posted', label: 'Stock Count' },
  },

  destroyAll() {
    UI.disposeTooltips?.(document.getElementById('page'));
    ['erpModal', 'erpQuickModal', 'erpViewModal'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        window.bootstrap?.Modal.getInstance(el)?.dispose();
        el.remove();
      }
    });
    document.getElementById('dtViewCanvas')?.remove();
    document.querySelectorAll('.offcanvas-backdrop, .modal-backdrop').forEach((b) => b.remove());
    document.body.classList.remove('modal-open', 'offcanvas-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
    this._list.forEach((t) => { try { t.destroy(true); } catch { /* gone */ } });
    this._list = [];
    if (window.jQuery && $.fn.DataTable) {
      document.querySelectorAll('table.dataTable').forEach((el) => {
        if ($.fn.DataTable.isDataTable(el)) {
          try { $(el).DataTable().destroy(true); } catch { /* gone */ }
        }
      });
    }
  },

  icon(name) {
    return this.icons[name] || name || 'bi-dot';
  },

  statusBadge(status) {
    const key = String(status || '').toLowerCase().replace(/\s+/g, '_');
    const txn = this.txnTypes[key];
    if (txn) {
      return `<span class="status-badge ${txn.class}">${UI.esc(txn.label)}</span>`;
    }
    const item = this.statuses[key];
    if (!item) {
      return `<span class="status-badge status-inactive">${UI.esc(status || '—')}</span>`;
    }
    return `<span class="status-badge ${item.class}"><i class="bi ${item.icon}"></i> ${UI.esc(item.label)}</span>`;
  },
  invoiceAmountDue(row) {
    const paid = Number(row?.paid_amount);
    const total = Number(row?.total_amount);
    if (!Number.isFinite(paid) || !Number.isFinite(total)) return Number(total) || 0;
    // A posted sales return cancels part of the sale, so it also cancels part
    // of the balance (paid_amount is already net of cash refunded).
    const returned = Number(row?.returned_total);
    return Math.max(0, total - paid - (Number.isFinite(returned) ? returned : 0));
  },
  invoiceDocState(row) {
    const st = String(row?.status || '').toLowerCase();
    if (st === 'draft') return 'draft';
    if (st === 'void') return 'void';
    if (st === 'cancelled' || st === 'canceled') return 'cancelled';
    if (['posted', 'partial', 'paid'].includes(st)) return 'posted';
    return st || 'posted';
  },
  invoicePayState(row) {
    const st = String(row?.status || '').toLowerCase();
    if (['draft', 'void', 'cancelled', 'canceled'].includes(st)) return '';
    const paid = Number(row?.paid_amount);
    const total = Number(row?.total_amount);
    const amountDue = this.invoiceAmountDue(row);
    if (Number.isFinite(paid) && Number.isFinite(total) && total > 0.0001 && paid + 0.0001 >= total) return 'paid';
    // Money the customer really handed over (including what was later
    // refunded in cash) settles the invoice even though paid_amount is net.
    const paidGross = Number(row?.paid_gross);
    if (Number.isFinite(paidGross) && Number.isFinite(total) && total > 0.0001 && paidGross + 0.0001 >= total) return 'paid';
    if (paid > 0.0001 && amountDue > 0.0001) return 'partial';
    const due = row?.due_date || row?.invoice_date;
    if (amountDue > 0.0001 && due && String(due).slice(0, 10) < new Date().toISOString().slice(0, 10)) return 'overdue';
    if (amountDue > 0.0001) return 'unpaid';
    if (st === 'paid') return 'paid';
    if (st === 'partial') return 'partial';
    return '';
  },
  invoiceDocBadge(row) {
    const doc = this.invoiceDocState(row);
    return this.invoicePayStatusBadge(doc);
  },
  invoicePayBadge(row) {
    const st = String(row?.status || '').toLowerCase();
    if (['draft', 'void', 'cancelled', 'canceled'].includes(st)) {
      return '<span class="text-muted">—</span>';
    }
    let key = this.invoicePayState(row);
    if (key === 'overdue') key = 'unpaid';
    if (!key) return '<span class="text-muted">—</span>';
    return this.invoicePayStatusBadge(key);
  },
  /** Colored invoice badges: paid green, partial orange, unpaid/overdue red, posted blue, draft gray. */
  invoicePayStatusBadge(key) {
    const k = String(key || '').toLowerCase();
    const label = (window.AcctLang && AcctLang.t(k, '')) || this.statuses[k]?.label || k;
    const cls = {
      paid: 'status-paid',
      partial: 'status-partial',
      unpaid: 'status-unpaid',
      overdue: 'status-overdue',
      posted: 'status-posted',
      draft: 'status-draft',
      void: 'status-void',
      cancelled: 'status-cancelled',
      canceled: 'status-cancelled',
    }[k] || 'status-inactive';
    const icon = this.statuses[k]?.icon || '';
    const ic = icon ? `<i class="bi ${icon}"></i> ` : '';
    return `<span class="status-badge ${cls}">${ic}${UI.esc(label)}</span>`;
  },
  /** @deprecated use invoiceDocBadge + invoicePayBadge */
  invoiceListStatus(row) {
    return this.invoiceDocBadge(row);
  },
  /** Overdue column: badge only when overdue. */
  invoiceOverdueColumn(row) {
    if (this.invoicePayState(row) !== 'overdue') return '';
    return this.invoicePayStatusBadge('overdue');
  },
  /**
   * Where the invoice came from (backend: SalesInvoiceSource). The label is
   * always shown; the reference underneath only when the record has one, so a
   * legacy invoice reads "Unknown / Legacy Source" instead of guessing.
   */
  invoiceSourceBadge(row) {
    const code = String(row?.source_code || row?.source?.code || 'unknown');
    const label = row?.source_label || row?.source?.label || ({
      prescription: 'Doctor Prescription',
      visit: 'Hospital Visit',
      pos: 'Pharmacy POS',
      walk_in: 'Walk-in Sale',
      sales_order: 'Sales Order',
      customer: 'Customer Sale',
      unknown: 'Unknown / Legacy Source',
    }[code] || 'Unknown / Legacy Source');
    const icon = {
      prescription: 'bi-capsule',
      visit: 'bi-heart-pulse',
      pos: 'bi-shop',
      walk_in: 'bi-person-walking',
      sales_order: 'bi-receipt',
      customer: 'bi-person-badge',
      unknown: 'bi-question-circle',
    }[code] || 'bi-question-circle';
    const cls = {
      prescription: 'status-approved',
      visit: 'status-posted',
      pos: 'status-active',
      walk_in: 'status-pending',
      sales_order: 'status-posted',
      customer: 'status-inactive',
      unknown: 'status-inactive',
    }[code] || 'status-inactive';
    const ref = String(row?.source_ref || row?.source?.ref || '').trim();
    return `<span class="status-badge source-badge ${cls}" title="${UI.esc(label)}"><i class="bi ${icon}"></i> ${UI.esc(label)}</span>`
      + (ref ? `<div class="small text-muted">${UI.esc(ref)}</div>` : '');
  },
  /** Payment column badge. */
  invoiceStatus(status, row = null) {
    if (row) return this.invoicePayBadge(row);
    return this.statusBadge(String(status || '').toLowerCase());
  },
  moneyStatus(status, row = null) {
    return this.invoiceStatus(status, row);
  },
  typeBadge(type) {
    const key = String(type || '').toLowerCase();
    const map = {
      asset: { class: 'status-posted', label: 'Asset' },
      liability: { class: 'status-pending', label: 'Liability' },
      equity: { class: 'status-approved', label: 'Equity' },
      revenue: { class: 'status-active', label: 'Revenue' },
      expense: { class: 'status-cancelled', label: 'Expense' },
      customer: { class: 'status-active', label: 'Customer payment' },
      supplier: { class: 'status-approved', label: 'Supplier payment' },
      in: { class: 'status-active', label: 'Money in' },
      out: { class: 'status-cancelled', label: 'Money out' },
    };
    const item = map[key];
    if (!item) return `<span class="status-badge status-inactive">${UI.esc(type || '—')}</span>`;
    return `<span class="status-badge ${item.class}">${UI.esc(item.label)}</span>`;
  },

  formatExpiry(date, nearDays = 90) {
    if (!date) return '<span class="text-muted">-</span>';
    const s = String(date).trim();
    let exp;
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      exp = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    } else {
      exp = new Date(s);
    }
    if (Number.isNaN(exp.getTime())) return UI.esc(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    exp.setHours(0, 0, 0, 0);
    const diff = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
    const formatted = UI.date(date);
    if (diff < 0) {
      return `<span class="status-badge status-expired"><i class="bi bi-calendar-x"></i> Expired</span>
        <div class="small text-muted">${UI.esc(formatted)}</div>`;
    }
    if (diff <= nearDays) {
      return `<span class="status-badge status-pending"><i class="bi bi-clock"></i> ${diff} days</span>
        <div class="small text-muted">${UI.esc(formatted)}</div>`;
    }
    return `<div>${UI.esc(formatted)}</div>`;
  },

  stockQty(qty, reorder) {
    const n = Number(qty || 0);
    const level = Number(reorder || 0);
    if (n <= 0) return `<span class="text-danger fw-semibold">${UI.qty(n)}</span>`;
    if (level > 0 && n <= level) return `<span class="text-warning fw-semibold">${UI.qty(n)}</span>`;
    return `<span class="text-success fw-semibold">${UI.qty(n)}</span>`;
  },

  sizeBadge(name) {
    const label = String(name ?? '').trim();
    if (!label) return '<span class="text-muted">—</span>';
    return `<span class="variant-chip variant-chip-none py-0">${UI.esc(label)}</span>`;
  },

  colorBadge(name, hex) {
    const label = String(name ?? '').trim();
    if (!label) return '<span class="text-muted">—</span>';
    const code = String(hex ?? '').trim();
    const safeHex = /^#[0-9A-Fa-f]{3,8}$/.test(code) ? code : '';
    const swatch = safeHex
      ? `<span class="dt-color-swatch" style="background:${safeHex}" aria-hidden="true"></span>`
      : '<span class="dt-color-swatch dt-color-swatch-empty" aria-hidden="true"></span>';
    return `<span class="dt-color-badge">${swatch}${UI.esc(label)}</span>`;
  },

  stockStatus(row) {
    const qty = Number(row.stock ?? row.available_quantity ?? 0);
    const reorder = Number(row.reorder_qty ?? row.reorder_level ?? 0);
    const expiry = row.expiry_date;
    if (expiry) {
      const exp = new Date(expiry);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      exp.setHours(0, 0, 0, 0);
      const diff = Math.ceil((exp - today) / 86400000);
      if (diff < 0) return this.statusBadge('expired');
      if (diff <= 90) return this.statusBadge('near_expiry');
    }
    if (String(row.status).toLowerCase() === 'inactive') return this.statusBadge('inactive');
    if (qty <= 0) {
      const onPo = Number(row.on_order_qty ?? 0);
      if (onPo > 0.0001) {
        return `${this.statusBadge('on_po')} <span class="small text-muted ms-1">${UI.qty(onPo)} on order</span>`;
      }
      return this.statusBadge('out_of_stock');
    }
    if (reorder > 0 && qty <= reorder) return this.statusBadge('low_stock');
    if (String(row.status).toLowerCase() === 'active') return this.statusBadge('active');
    return this.statusBadge(row.status || 'in_stock');
  },

  nameCell(name, sub, icon = 'bi-capsule') {
    return `<div class="d-flex align-items-center gap-2">
      <span class="avatar"><i class="bi ${icon}"></i></span>
      <div class="min-w-0">
        <div class="table-name-text">${UI.esc(name || '—')}</div>
        ${sub ? `<small class="text-muted">${UI.esc(sub)}</small>` : ''}
      </div>
    </div>`;
  },
  emptyCell(v) {
    const s = String(v ?? '').trim();
    if (!s || s === '-') return '<span class="med-empty">—</span>';
    return UI.esc(s);
  },
  pill(v, cls = '') {
    const s = String(v ?? '').trim();
    if (!s || s === '-') return '<span class="med-empty">—</span>';
    return `<span class="med-pill ${cls}">${UI.esc(s)}</span>`;
  },

  rowActions(row, items = []) {
    const id = row.id ?? '';
    const buttons = [];
    const more = [];
    items.forEach((item) => {
      if (item.more) more.push(item);
      else buttons.push(item);
    });
    const cls = (item) => item.class || ({
      view: 'btn-outline-primary',
      edit: 'btn-outline-warning',
      stock: 'btn-outline-success',
      print: 'btn-outline-secondary',
      delete: 'btn-outline-danger',
      approve: 'btn-primary',
      post: 'btn-primary',
      postcash: 'btn-success',
    }[item.act] || 'btn-outline-secondary');
    const btnHtml = buttons.map((item) => {
      const label = item.label || '';
      const title = item.title || label || item.act;
      const icon = item.icon || this.icon(item.act);
      return `
      <button type="button" class="btn btn-sm ${cls(item)}"
        title="${UI.esc(title)}"
        aria-label="${UI.esc(title)}"
        ${label ? '' : 'data-bs-toggle="tooltip"'}
        data-dt-act="${UI.esc(item.act)}" data-id="${UI.esc(id)}">
        <i class="bi ${icon}${label ? ' me-1' : ''}"></i>${label ? UI.esc(label) : ''}
      </button>`;
    }).join('');
    const moreHtml = more.length ? `
      <div class="dropdown">
        <button type="button" class="btn btn-sm btn-outline-secondary table-more-btn" data-bs-toggle="dropdown"
          data-bs-display="static" aria-expanded="false" title="More" aria-label="More">
          <i class="bi ${this.icon('more')}"></i>
        </button>
        <ul class="dropdown-menu dropdown-menu-end shadow table-more-menu">
          ${more.map((item) => item.divider
            ? '<li><hr class="dropdown-divider"></li>'
            : `<li><a class="dropdown-item ${item.danger ? 'text-danger' : ''}" href="#"
                data-dt-act="${UI.esc(item.act)}" data-id="${UI.esc(id)}">
                <i class="bi ${item.icon || this.icon(item.act)} me-2"></i>${UI.esc(item.label || item.title || item.act)}
              </a></li>`).join('')}
        </ul>
      </div>` : '';
    return `<div class="table-actions">${btnHtml}${moreHtml}</div>`;
  },

  _ensureActionMenus() {
    if (this._actionMenusBound) return;
    this._actionMenusBound = true;
    const place = (btn, menu) => {
      const r = btn.getBoundingClientRect();
      const mw = Math.max(menu.offsetWidth || 200, 180);
      const mh = menu.offsetHeight || 120;
      let top = r.bottom + 4;
      if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
      let left = r.right - mw;
      if (left < 8) left = 8;
      if (left + mw > window.innerWidth - 8) left = window.innerWidth - mw - 8;
      menu.style.cssText = `position:fixed;top:${top}px;left:${left}px;right:auto;bottom:auto;z-index:2000;margin:0;`;
    };
    document.addEventListener('show.bs.dropdown', (e) => {
      const btn = e.target;
      if (!(btn instanceof Element) || !btn.classList.contains('table-more-btn')) return;
      const menu = btn.nextElementSibling;
      if (!menu?.classList.contains('dropdown-menu')) return;
      menu._dtHome = btn.parentElement;
      menu._dtTable = btn.closest('table');
      btn._dtMenu = menu;
      document.body.appendChild(menu);
      requestAnimationFrame(() => place(btn, menu));
    });
    document.addEventListener('hide.bs.dropdown', (e) => {
      const btn = e.target;
      if (!(btn instanceof Element) || !btn.classList.contains('table-more-btn')) return;
      const menu = btn._dtMenu;
      if (!menu) return;
      menu.classList.remove('show');
      menu.style.cssText = '';
      if (menu._dtHome) menu._dtHome.appendChild(menu);
      menu._dtTable = null;
      btn._dtMenu = null;
    });
    window.addEventListener('scroll', () => {
      document.querySelectorAll('.table-more-btn[aria-expanded="true"]').forEach((btn) => {
        const menu = btn._dtMenu;
        if (menu) place(btn, menu);
      });
    }, true);
  },

  actionCol(render) {
    return {
      title: 'Actions',
      data: null,
      orderable: false,
      searchable: false,
      className: 'text-end no-print dt-actions',
      defaultContent: '',
      render: (_, __, row) => render(row),
    };
  },

  exportButtons(title) {
    return [{
      text: '<i class="bi bi-printer"></i> Print <kbd class="d-none d-md-inline text-muted fw-normal ms-1">Ctrl+P</kbd>',
      className: 'btn btn-sm btn-outline-secondary buttons-print',
      attr: { 'data-page-print': '1', title: 'Print table (Ctrl+P)' },
      action: (e, dt) => { void this.printView(dt, title); },
    }];
  },

  summableColumnKey(key) {
    if (key == null || key === '' || key === 'null') return false;
    const s = String(key);
    if (/^(id|code|name|status|phone|email|sku|invoice_no|customer_name|supplier_name|party_name|party|line|type|ref|flow|product_name|product|employee_name|user_name|branch_name|store_name|notes|description|method|account|from_account|to_account|days_outstanding|doc_no|session_no|cashier|batch|unit_name)$/i.test(s)) return false;
    if (UI.isMoneyKey(s) || UI.isQtyTotalKey(s)) return true;
    return false;
  },

  collectColumnKeys(columns) {
    return (columns || [])
      .map((c) => c?.data)
      .filter((k) => k != null && k !== '' && k !== 'null');
  },

  computeGrandTotals(rows, keys) {
    const totals = {};
    let any = false;
    (keys || []).forEach((k) => {
      if (!this.summableColumnKey(k)) return;
      totals[k] = (rows || []).reduce((s, r) => s + Number(r?.[k] || 0), 0);
      any = true;
    });
    return any ? totals : null;
  },

  buildTotalLabelRow(keys, totals) {
    const row = {};
    let labelPlaced = false;
    (keys || []).forEach((k) => {
      if (totals && Object.prototype.hasOwnProperty.call(totals, k)) {
        row[k] = totals[k];
      } else if (!labelPlaced) {
        row[k] = 'TOTAL';
        labelPlaced = true;
      } else {
        row[k] = '';
      }
    });
    return row;
  },

  _ensureReportTfoot(tableEl) {
    if (!tableEl || tableEl.querySelector('tfoot')) return;
    tableEl.insertAdjacentHTML('beforeend', '<tfoot><tr class="report-grand-total"></tr></tfoot>');
  },

  async ensureServerGrandTotals(dt, opts = {}) {
    const settings = dt.settings()[0];
    if (!settings || settings._reportGrandTotals) return settings?._reportGrandTotals;
    if (!opts.url) return null;
    const keys = settings._reportFooterKeys || this.collectColumnKeys(opts.columns);
    try {
      const q = new URLSearchParams({ page: '1', per_page: '5000', search: '' });
      Object.entries(opts.extra || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') q.set(k, v);
      });
      const sep = opts.url.includes('?') ? '&' : '?';
      const res = await AppAPI.get(opts.url + sep + q.toString());
      const rows = res.data?.rows || res.data?.items || [];
      settings._reportGrandTotals = this.computeGrandTotals(rows, keys);
    } catch {
      settings._reportGrandTotals = null;
    }
    return settings._reportGrandTotals;
  },

  updateReportFooter(api) {
    const dt = api;
    const el = dt.table().node();
    const tr = el?.querySelector('tfoot tr.report-grand-total') || el?.querySelector('tfoot tr');
    if (!tr) return;
    const settings = dt.settings()[0];
    const keys = settings._reportFooterKeys || [];
    let totals = settings._reportGrandTotals;
    if (!settings.oFeatures.bServerSide && keys.length) {
      const rows = dt.rows({ search: 'applied' }).data().toArray();
      totals = this.computeGrandTotals(rows, keys);
    }
    if (!totals || !Object.keys(totals).length) {
      tr.innerHTML = '';
      return;
    }
    tr.className = 'report-grand-total table-light fw-semibold';
    let labelPlaced = false;
    const cells = [];
    const skip = (i) => {
      const col = dt.column(i);
      const cls = String(col.header()?.className || '');
      const label = String(col.header()?.textContent || '').trim().toLowerCase();
      return cls.includes('no-print') || label === 'actions' || label === '';
    };
    dt.columns().every(function (i) {
      if (skip(i)) return;
      const col = dt.column(i);
      const src = this.dataSrc();
      const k = typeof src === 'string' ? src : null;
      const numCls = (k && (DT.summableColumnKey(k) || /num/.test(String(col.header()?.className || '')))) ? ' class="num"' : '';
      if (k && Object.prototype.hasOwnProperty.call(totals, k)) {
        const v = totals[k];
        if (UI.isQtyTotalKey(k)) cells.push(`<td${numCls}><strong>${UI.qty(v)}</strong></td>`);
        else cells.push(`<td${numCls}>${UI.moneyCell(v, k)}</td>`);
      } else if (!labelPlaced) {
        cells.push('<td><strong>TOTAL</strong></td>');
        labelPlaced = true;
      } else {
        cells.push(`<td${numCls}></td>`);
      }
    });
    tr.innerHTML = cells.join('');
  },

  _printColumnKeys(dt) {
    const skip = (i) => {
      const col = dt.column(i);
      const cls = String(col.header()?.className || '');
      const label = String(col.header()?.textContent || '').trim().toLowerCase();
      return cls.includes('no-print') || label === 'actions' || label === '';
    };
    const keys = [];
    const columnLabels = {};
    dt.columns().every(function (i) {
      if (skip(i)) return;
      const src = this.dataSrc();
      if (src == null || src === '') return;
      const k = String(src);
      keys.push(k);
      columnLabels[k] = String(this.header()?.textContent || '').trim();
    });
    return { keys, columnLabels };
  },

  async printView(dt, title, subtitle) {
    const { keys, columnLabels } = this._printColumnKeys(dt);
    const settings = dt.settings()[0];
    const mapRows = (list) => (list || []).map((row) => {
      const out = {};
      keys.forEach((k) => { out[k] = row[k]; });
      return out;
    });
    let sourceRows = dt.rows({ search: 'applied' }).data().toArray();
    const opts = settings._reportFooterOpts;
    if (settings.oFeatures.bServerSide && opts?.url) {
      try {
        const q = new URLSearchParams({ page: '1', per_page: '5000', search: dt.search() || '' });
        Object.entries(opts.extra || {}).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '') q.set(k, v);
        });
        const sep = opts.url.includes('?') ? '&' : '?';
        const res = await AppAPI.get(opts.url + sep + q.toString());
        sourceRows = res.data?.rows || res.data?.items || sourceRows;
      } catch { /* current page */ }
    }
    let rows = mapRows(sourceRows);
    if (settings.oFeatures.bServerSide && opts?.url) {
      await this.ensureServerGrandTotals(dt, opts);
    }
    const totals = settings._reportGrandTotals || this.computeGrandTotals(sourceRows, keys);
    if (totals) rows.push(this.buildTotalLabelRow(keys, totals));
    void UI.printDoc({
      title: title || document.querySelector('.page-title')?.textContent || 'Report',
      subtitle: subtitle != null && subtitle !== ''
        ? subtitle
        : (document.querySelector('.page-sub')?.textContent || ''),
      columns: keys,
      columnLabels,
      rows,
      financial: true,
    });
  },

  printCol() {
    return {
      title: '',
      data: null,
      orderable: false,
      searchable: false,
      className: 'text-end no-print',
      width: '52px',
      defaultContent: '',
      render: () => `<button type="button" class="btn btn-sm btn-light" data-dt-act="print" title="Print row"><i class="bi bi-printer"></i></button>`,
    };
  },

  tableCard({ id, icon, title, subtitle, actions = '', filters = '', columns = [] }) {
    return `<div class="table-shell">
      ${(actions || filters) ? `<div class="table-toolbar no-print">
        ${filters ? `<div class="table-filters">${filters}</div>` : ''}
        ${actions ? `<div class="table-toolbar-actions">${actions}</div>` : ''}
      </div>` : ''}
      <table id="${id}" class="table table-hover align-middle w-100">
        <thead><tr>${columns.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
        <tbody></tbody>
      </table>
    </div>`;
  },

  _base(opts = {}) {
    const buttons = opts.buttons === true
      ? this.exportButtons(opts.printTitle)
      : (Array.isArray(opts.buttons) ? opts.buttons : []);
    const hasButtons = buttons.length > 0;
    return {
      autoWidth: false,
      responsive: false,
      scrollX: true,
      processing: true,
      pageLength: opts.pageLength || 25,
      lengthMenu: opts.lengthMenu || [[10, 25, 50, 100, 250], [10, 25, 50, 100, 250]],
      ordering: opts.ordering !== false,
      order: opts.order || [[0, 'desc']],
      columnDefs: opts.columnDefs,
      language: {
        emptyTable: opts.empty || `<div class="dt-empty"><i class="bi bi-inbox"></i><div class="fw-semibold">Nothing here yet</div><div>Create a record to get started.</div></div>`,
        zeroRecords: `<div class="dt-empty"><i class="bi bi-search"></i><div class="fw-semibold">No matching records</div><div>Try another search or filter.</div></div>`,
        search: '',
        searchPlaceholder: opts.searchPlaceholder || 'Search…',
        lengthMenu: '_MENU_ entries per page',
        info: 'Showing _START_ to _END_ of _TOTAL_ entries',
        infoEmpty: 'Showing 0 entries',
        processing: '<span class="dt-loading"><span class="spinner-border spinner-border-sm"></span> Loading…</span>',
        paginate: { first: '«', previous: 'Previous', next: 'Next', last: '»' },
      },
      pagingType: 'simple_numbers',
      layout: {
        topStart: 'pageLength',
        topEnd: 'search',
        bottomStart: 'info',
        bottomEnd: 'paging',
      },
      dom: hasButtons
        ? "<'dt-bar'<'dt-left'l><'dt-mid'B><'dt-right'f>>t<'dt-foot'<'dt-info'i><'dt-page'p>>"
        : "<'dt-bar'<'dt-left'l><'dt-right'f>>t<'dt-foot'<'dt-info'i><'dt-page'p>>",
      buttons,
      drawCallback: opts.drawCallback,
    };
  },

  _el(selector) {
    return typeof selector === 'string' ? document.querySelector(selector) : selector;
  },

  /** Auto-format ISO date / datetime columns as dd-mm-yyyy when no custom render is set. */
  _withDateRenders(columns) {
    if (window.UI?.ensureDateHelpers) UI.ensureDateHelpers();
    const fmt = (v, withTime) => {
      if (typeof UI?.date === 'function') return withTime ? UI.dateTime(v) : UI.date(v);
      const s = String(v ?? '').trim();
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
    };
    return (columns || []).map((col) => {
      if (!col || col.render) return col;
      const key = String(col.data || '');
      const title = String(col.title || '');
      const isAt = /_at$/i.test(key) || /when|posted at|date\s*&\s*time|created|updated/i.test(title);
      const isDate = /(_date|^date$|expiry)/i.test(key) || /^(date|expiry|when)$/i.test(title.trim());
      if (!isDate && !isAt) return col;
      return {
        ...col,
        render: (v, type) => {
          if (v == null || v === '') return type === 'display' ? '—' : v;
          if (type === 'sort' || type === 'type' || type === 'filter') return v;
          return fmt(v, isAt);
        },
      };
    });
  },

  _init(el, config, opts) {
    this._ensureActionMenus();
    if ($.fn.DataTable.isDataTable(el)) $(el).DataTable().destroy();
    if (config.columns) config.columns = this._withDateRenders(config.columns);
    if (opts.reportFooter) {
      this._ensureReportTfoot(el);
      config.footerCallback = function () {
        DT.updateReportFooter(this.api());
      };
    }
    const userDraw = config.drawCallback;
    config.drawCallback = function (...args) {
      UI.initTooltips?.(el.closest('.table-shell') || el.parentElement);
      if (opts.reportFooter) DT.updateReportFooter(this.api());
      if (typeof userDraw === 'function') userDraw.apply(this, args);
    };
    const dt = $(el).DataTable(config);
    if (opts.reportFooter) {
      const settings = dt.settings()[0];
      settings._reportFooterKeys = this.collectColumnKeys(opts.columns || config.columns);
      settings._reportFooterOpts = opts.url
        ? { url: opts.url, extra: opts.extra || {}, columns: opts.columns || config.columns }
        : null;
      if (config.serverSide && settings._reportFooterOpts) {
        void this.ensureServerGrandTotals(dt, settings._reportFooterOpts).then(() => {
          try { this.updateReportFooter(dt); } catch { /* ignore */ }
        });
      }
    }
    this._list.push(dt);
    requestAnimationFrame(() => {
      try { dt.columns.adjust(); } catch { /* ignore */ }
    });
    if (opts.on) this.on(el, opts.on, dt);
    $(el).off('click.dtRowOpen', 'tbody tr');
    if (typeof opts.rowClick === 'function') {
      $(el).on('click.dtRowOpen', 'tbody tr', (e) => {
        if (e.target.closest('a, button, .table-actions, .dropdown, [data-dt-act]')) return;
        const row = dt.row(e.currentTarget).data();
        if (row) opts.rowClick(row);
      });
    } else if (opts.blockRowOpen) {
      $(el).on('click.dtRowOpen', 'tbody tr', (e) => {
        if (e.target.closest('a, button, .table-actions, .dropdown, [data-dt-act]')) return;
        e.preventDefault();
        e.stopPropagation();
      });
    }
    return dt;
  },

  client(selector, opts = {}) {
    const el = this._el(selector);
    if (!el || !window.jQuery) return null;
    return this._init(el, {
      ...this._base(opts),
      serverSide: false,
      createdRow: opts.createdRow,
      ...(opts.data ? { data: opts.data } : {}),
      ...(opts.columns ? { columns: opts.columns } : {}),
    }, opts);
  },

  server(selector, opts = {}) {
    const el = this._el(selector);
    if (!el || !window.jQuery) return null;
    const extra = { ...(opts.extra || {}) };
    const dt = this._init(el, {
      ...this._base({ ...opts, ordering: opts.ordering === true }),
      serverSide: true,
      columns: opts.columns,
      ajax: async (d, cb) => {
        try {
          const page = Math.floor(d.start / d.length) + 1;
          const q = new URLSearchParams({
            page: String(page),
            per_page: String(d.length),
            search: d.search?.value || '',
          });
          const ord = d.order?.[0];
          if (ord != null) {
            const col = d.columns?.[ord.column] || {};
            const sortKey = col.name || col.data;
            if (sortKey && typeof sortKey === 'string' && sortKey !== 'null') {
              q.set('sort', sortKey);
              q.set('dir', ord.dir === 'asc' ? 'asc' : 'desc');
            }
          }
          Object.entries(extra).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '') q.set(k, v);
          });
          const sep = opts.url.includes('?') ? '&' : '?';
          const res = await AppAPI.get(opts.url + sep + q.toString());
          const payload = res.data || {};
          let rows = payload.rows || payload.items || (Array.isArray(payload) ? payload : []);
          const total = payload.total ?? rows.length;
          if (typeof opts.mapRows === 'function') rows = opts.mapRows(rows);
          if (typeof opts.onPayload === 'function') {
            try { opts.onPayload(payload); } catch { /* ignore */ }
          }
          if (rows.length > d.length && rows.length === total) {
            rows = rows.slice(d.start, d.start + d.length);
          }
          cb({ draw: d.draw, recordsTotal: total, recordsFiltered: payload.filtered ?? total, data: rows });
        } catch (err) {
          UI.error(err);
          cb({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
        }
      },
    }, opts);
    dt.setExtra = (patch) => {
      Object.assign(extra, patch);
      dt.ajax.reload();
    };
    return dt;
  },

  liveStatus() {
    const tables = document.querySelectorAll('#page table.dataTable');
    let server = 0;
    let client = 0;
    tables.forEach((el) => {
      try {
        if (!window.jQuery || !$.fn.DataTable.isDataTable(el)) return;
        const settings = $(el).DataTable().settings()[0];
        if (settings?.ajax) server += 1;
        else client += 1;
      } catch { /* ignore */ }
    });
    return { total: tables.length, server, client };
  },

  enhance(root) {
    const scope = root || document.getElementById('page');
    if (!scope) return;
    scope.querySelectorAll('table[data-dt="client"]').forEach((table) => {
      if (window.jQuery && $.fn.DataTable.isDataTable(table)) return;
      this.client(table, { buttons: false });
    });
    this._bindDelegates();
  },

  on(selector, handlers, dt) {
    const el = this._el(selector);
    if (!el) return;
    this._handlers.set(el, { handlers, dt });
  },

  _bindDelegates() {
    if (this._bound) return;
    this._bound = true;
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-dt-act]');
      if (!trigger) return;
      const menu = trigger.closest('.dropdown-menu');
      const table = trigger.closest('table')
        || menu?._dtTable
        || menu?._dtHome?.closest('table')
        || document.querySelector('#page table.dataTable');
      if (!table) return;
      const pack = this._handlers.get(table);
      if (!pack?.handlers) return;
      const act = trigger.dataset.dtAct;
      const fn = pack.handlers[act];
      if (!fn) return;
      e.preventDefault();
      let row = { id: trigger.dataset.id };
      if (pack.dt) {
        const tr = trigger.closest('tr');
        let found = tr ? pack.dt.row(tr).data() : null;
        if (!found && trigger.dataset.id != null) {
          found = pack.dt.rows().data().toArray().find((r) => String(r?.id) === String(trigger.dataset.id)) || null;
        }
        if (found) row = found;
      }
      fn(row, trigger);
    });
  },

  async viewPanel({ title, subtitle = '', icon, fields, footer = '', htmlTitle = false }) {
    document.getElementById('dtViewCanvas')?.remove();
    const rows = (fields || []).filter((f) => f && f[0]);
    document.body.insertAdjacentHTML('beforeend', `
      <div class="offcanvas offcanvas-end view-panel" tabindex="-1" id="dtViewCanvas">
        <div class="offcanvas-header">
          <div class="view-panel-head">
            <span class="avatar"><i class="bi ${icon || this.icon('view')}"></i></span>
            <div class="min-w-0">
              <h5 class="offcanvas-title mb-0">${htmlTitle ? title : UI.esc(title)}</h5>
              ${subtitle ? `<div class="text-muted small">${htmlTitle ? subtitle : UI.esc(subtitle)}</div>` : ''}
            </div>
          </div>
          <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
        </div>
        <div class="offcanvas-body">
          <dl class="view-kv">${rows.map((f) => `<dt>${UI.esc(f[0])}</dt><dd>${f[1] ?? '<span class="med-empty">—</span>'}</dd>`).join('')}</dl>
          ${footer}
        </div>
      </div>`);
    const el = document.getElementById('dtViewCanvas');
    const canvas = bootstrap.Offcanvas.getOrCreateInstance(el);
    el.addEventListener('hidden.bs.offcanvas', () => el.remove());
    canvas.show();
    return el;
  },

  async confirmDelete({ title, text, request, onDone, success }) {
    const ok = await UI.confirmApi({
      title: title || 'Delete record?',
      text: text || 'This action cannot be undone.',
      confirmText: 'Yes, delete it',
      danger: true,
      success: success || 'Deleted',
      request,
    });
    if (ok && onDone) onDone(ok);
    return ok;
  },

  printRecord(title, fields) {
    UI.printDoc({ title, fields });
  },
};

const DT = DataTableManager;
window.DT = DataTableManager;
window.getStatusBadge = (status) => DT.statusBadge(status);
window.formatExpiry = (date) => DT.formatExpiry(date);
