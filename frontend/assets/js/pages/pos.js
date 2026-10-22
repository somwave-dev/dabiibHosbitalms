const POS_PHARMACY_ICONS = [
  'bi-capsule', 'bi-capsule-pill', 'bi-prescription2', 'bi-heart-pulse',
  'bi-droplet-half', 'bi-virus2', 'bi-thermometer-half', 'bi-bandaid-fill',
  'bi-hospital', 'bi-lungs-fill', 'bi-eyedropper', 'bi-shield-plus',
  'bi-clipboard2-pulse', 'bi-syringe', 'bi-moisture', 'bi-basket2-fill',
];

function posPharmacyIcon(p) {
  const key = String(p?.id || p?.sku || p?.name || 'item');
  let n = 0;
  for (let i = 0; i < key.length; i++) n += key.charCodeAt(i);
  return POS_PHARMACY_ICONS[n % POS_PHARMACY_ICONS.length];
}

Pages.pos = async function () {
  const HOLD_KEY = 'erp_pos_holds';
  const LAST_KEY = 'erp_pos_last';
  const POS_VAT_PERCENT = 5;

  const [customersRes, methodsRes, accountsRes, moneyRes, unitsRes] = await Promise.all([
    AppAPI.get('/lookups/customers').catch(() => ({ data: { rows: [] } })),
    AppAPI.get('/pos/payment-methods').catch(() => AppAPI.get('/lookups/payment-methods')).catch(() => ({ data: { rows: [] } })),
    AppAPI.get('/lookups/accounts').catch(() => ({ data: { rows: [] } })),
    AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })),
    AppAPI.get('/lookups/units').catch(() => ({ data: { rows: [] } })),
  ]);

  let catalog = [];
  let customers = customersRes.data.rows || [];
  const methods = (methodsRes.data.rows || []).filter((m) => String(m.is_active) !== '0');
  const payAccounts = (accountsRes.data.rows || []).filter((a) =>
    String(a.is_active) !== '0' && ['cash', 'bank'].includes(String(a.account_subtype || ''))
  );
  const moneyAccounts = (moneyRes.data.rows || []).filter((a) => String(a.is_active) !== '0');
  const units = (unitsRes.data.rows || []).filter((u) => String(u.is_active) !== '0');

  const walkId = customers.find((c) => String(c.code).toUpperCase() === 'WALK')?.id || customers[0]?.id || '';
  const state = {
    cart: [],
    cat: '',
    unit: '',
    sort: 'az',
    letter: '',
    q: '',
    customerId: String(walkId),
    payId: '',
    payAccountId: '',
    payMoneyId: '',
    payType: 'cash',
    discount: 0,
    coupon: 0,
    shipping: 0,
    roundOff: false,
    applyVat: false,
    ticket: ticketNo(),
    lastSale: JSON.parse(localStorage.getItem(LAST_KEY) || 'null'),
  };
  const firstPay = payChoices()[0] || {};
  state.payId = String(firstPay.payId || '');
  state.payAccountId = String(firstPay.accountId || '');
  state.payMoneyId = String(firstPay.moneyId || '');
  state.payType = firstPay.payType || 'cash';

  const page = document.getElementById('page');
  mountChrome();
  page.innerHTML = shellHtml();
  bindOnce();
  await refreshCatalog();

  // Keep the product grid fresh while the till is open: a colleague saving a price,
  // stock or a sale re-fetches the catalog and repaints the cards only — the running
  // cart in `state.cart` (and every field below it) is left untouched. `route()`
  // disposes this subscription through Pages._posOff when the cashier navigates away.
  if (window.Realtime) {
    if (Pages._posOff) Pages._posOff();
    Pages._posOff = Realtime.on('catalog inventory sales', refreshCatalog);
  }

  function ticketNo() {
    const d = new Date();
    return 'ORD' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0');
  }

  function methodPayType(m) {
    const key = String((m?.method_type || '') + ' ' + (m?.name || '')).toLowerCase();
    if (/credit|later|receiv/.test(key)) return 'credit';
    return 'cash';
  }

  function methodForAccount(acc) {
    const sub = String(acc?.account_subtype || '') === 'bank' ? 'bank' : 'cash';
    return methods.find((m) => m.method_type === sub)
      || methods.find((m) => m.method_type === 'cash')
      || methods[0]
      || null;
  }

  /** Resolve ERP payment method from the till selection (wallet / GL / method list). */
  function resolvePaymentMethod() {
    if (state.payType === 'credit') {
      return methods.find((m) => String(m.id) === String(state.payId))
        || methods.find((m) => methodPayType(m) === 'credit')
        || null;
    }
    if (state.payMoneyId) {
      const wallet = moneyAccounts.find((a) => String(a.id) === String(state.payMoneyId));
      const fromWallet = wallet && methodForMoney(wallet);
      if (fromWallet?.id != null && fromWallet.id !== '') return fromWallet;
    }
    if (state.payAccountId) {
      const acc = payAccounts.find((a) => String(a.id) === String(state.payAccountId));
      const fromAcc = acc && methodForAccount(acc);
      if (fromAcc?.id != null && fromAcc.id !== '') return fromAcc;
    }
    return methods.find((m) => String(m.id) === String(state.payId)) || methods[0] || null;
  }

  function hasPaymentSelection() {
    if (state.payType === 'credit') {
      return !!(resolvePaymentMethod()?.id || state.payId);
    }
    return !!(state.payMoneyId || state.payAccountId || resolvePaymentMethod()?.id);
  }

  function syncPayStateFromSelection() {
    const m = resolvePaymentMethod();
    if (m?.id != null && m.id !== '') state.payId = String(m.id);
  }

  function methodForMoney(acc) {
    const t = String(acc?.account_type || '');
    if (t === 'cash') return methods.find((m) => m.method_type === 'cash') || methods[0];
    if (t === 'bank') return methods.find((m) => m.method_type === 'bank') || methods[0];
    return methods.find((m) => m.method_type === 'mobile')
      || methods.find((m) => m.method_type === 'bank')
      || methods.find((m) => m.method_type === 'cash')
      || methods[0]
      || null;
  }

  function isWalkIn(id) {
    const cid = id === undefined ? state.customerId : id;
    const c = customers.find((x) => String(x.id) === String(cid));
    const code = String(c?.code || '').toUpperCase();
    const name = String(c?.name || '').toLowerCase();
    return code === 'WALK' || /walk[\s-]?in/.test(name) || String(cid) === String(walkId);
  }

  function payChoices() {
    const creditMethods = methods.filter((m) => methodPayType(m) === 'credit');
    const cashMethods = methods.filter((m) => methodPayType(m) !== 'credit');
    const moneyButtons = moneyAccounts.map((a) => ({
      key: 'ma-' + a.id,
      payId: String(methodForMoney(a)?.id || ''),
      accountId: String(a.gl_account_id || ''),
      moneyId: String(a.id),
      payType: 'cash',
      name: a.name,
      code: a.account_no || a.code,
      balance: a.balance,
      icon: a.account_type === 'bank' ? 'bi-bank' : (a.account_type === 'cash' ? 'bi-cash-stack' : 'bi-phone'),
    }));
    const accButtons = payAccounts.map((a) => ({
      key: 'acc-' + a.id,
      payId: String(methodForAccount(a)?.id || ''),
      accountId: String(a.id),
      moneyId: '',
      payType: 'cash',
      name: a.name,
      code: a.code,
      icon: a.account_subtype === 'bank' ? 'bi-bank' : 'bi-cash-stack',
    }));
    const creditButtons = creditMethods.map((m) => ({
      key: 'pm-' + m.id,
      payId: String(m.id),
      accountId: '',
      moneyId: '',
      payType: 'credit',
      name: m.name,
      code: m.code,
      icon: payIcon(m),
    }));
    if (isWalkIn()) {
      if (moneyButtons.length) return moneyButtons;
      if (accButtons.length) return accButtons;
      return cashMethods.map((m) => ({
        key: 'pm-' + m.id,
        payId: String(m.id),
        accountId: '',
        moneyId: '',
        payType: methodPayType(m),
        name: m.name,
        code: m.code,
        icon: payIcon(m),
      }));
    }
    if (moneyButtons.length) return moneyButtons.concat(creditButtons);
    if (accButtons.length) return accButtons.concat(creditButtons);
    return cashMethods.concat(creditMethods).map((m) => ({
      key: 'pm-' + m.id,
      payId: String(m.id),
      accountId: '',
      moneyId: '',
      payType: methodPayType(m),
      name: m.name,
      code: m.code,
      icon: payIcon(m),
    }));
  }

  function payIcon(m) {
    const key = String((m?.method_type || '') + ' ' + (m?.name || '')).toLowerCase();
    if (/cash/.test(key)) return 'bi-cash-stack';
    if (/card/.test(key)) return 'bi-credit-card';
    if (/bank|cheque|check/.test(key)) return 'bi-bank';
    if (/mobile|wallet/.test(key)) return 'bi-phone';
    if (/gift|point/.test(key)) return 'bi-gift';
    if (/credit|later/.test(key)) return 'bi-clock-history';
    if (/scan/.test(key)) return 'bi-upc-scan';
    if (/split/.test(key)) return 'bi-pie-chart';
    return 'bi-wallet2';
  }

  function imgUrl(p) {
    if (!p.image_path) return '';
    return AppAPI.base + '/uploads/' + p.image_path;
  }

  /** Cart identity — a variant line is distinct from its parent product. */
  function lineKey(id, variantId) {
    return variantId ? `${id}#${variantId}` : String(id);
  }

  function parseKey(key) {
    const raw = String(key || '');
    const [id, variantId] = raw.split('#');
    return { id, variantId: variantId || '' };
  }

  function variantLabel(v) {
    return [v.color_name, v.size_name].filter(Boolean).join(' / ');
  }

  function qtyOf(id) {
    return state.cart.reduce((s, i) => (String(i.id) === String(id) ? s + Number(i.qty) : s), 0);
  }

  function qtyOfLine(key) {
    return state.cart.find((i) => i.key === String(key))?.qty || 0;
  }

  async function refreshCatalog() {
    const q = new URLSearchParams({ lookup: '1', per_page: '500', status: 'active', sort: 'name' });
    const res = await AppAPI.get('/products?' + q.toString());
    catalog = (res.data.rows || []).filter((p) => p.product_type !== 'bundle');
    // The cashier may have left POS while this request was in flight.
    if (!document.getElementById('posGrid')) return;
    paint();
  }

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const letter = String(state.letter || '');
    let rows = catalog.filter((p) => {
      if (state.unit && String(p.unit_id) !== String(state.unit)) return false;
      if (letter) {
        const ch = String(p.name || '').trim().charAt(0).toUpperCase();
        if (letter === '#') {
          if (!/[0-9]/.test(ch)) return false;
        } else if (ch !== letter) return false;
      }
      if (q) {
        const blob = [p.name, p.sku, p.barcode].filter(Boolean).join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
    rows.sort((a, b) => {
      if (state.sort === 'za') return String(b.name || '').localeCompare(String(a.name || ''), undefined, { sensitivity: 'base' });
      if (state.sort === 'plow') return Number(a.sale_price || 0) - Number(b.sale_price || 0);
      if (state.sort === 'phigh') return Number(b.sale_price || 0) - Number(a.sale_price || 0);
      if (state.sort === 'stock') return Number(b.stock || 0) - Number(a.stock || 0);
      return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    });
    return rows;
  }

  function totals() {
    const subtotal = state.cart.reduce((s, i) => s + i.qty * i.price, 0);
    const extra = Number(state.discount || 0) + Number(state.coupon || 0);
    const ship = Number(state.shipping || 0);
    const adjust = extra - ship;
    let used = 0;
    const lines = state.cart.map((i, idx, arr) => {
      const lineSub = i.qty * i.price;
      const disc = idx === arr.length - 1 ? adjust - used : (subtotal ? (lineSub / subtotal) * adjust : 0);
      if (idx !== arr.length - 1) used += disc;
      const base = lineSub - disc;
      return { ...i, disc, taxAmt: 0, line: base };
    });
    const net = Math.max(0, subtotal - extra + ship);
    const vatRate = state.applyVat ? POS_VAT_PERCENT : 0;
    let tax = vatRate > 0
      ? Math.round((net * vatRate / 100) * 100) / 100
      : 0;
    let total = vatRate > 0 ? Math.max(0, net + tax) : net;
    if (vatRate > 0 && net > 0.0001 && tax > 0.0001) {
      let usedTax = 0;
      lines.forEach((ln, idx, arr) => {
        const share = idx === arr.length - 1
          ? tax - usedTax
          : Math.round((ln.line / net) * tax * 100) / 100;
        if (idx !== arr.length - 1) usedTax += share;
        ln.taxAmt = share;
      });
    }
    let roundAmt = 0;
    if (state.roundOff && lines.length) {
      const rounded = Math.round(total);
      roundAmt = rounded - total;
      total = rounded;
      lines[lines.length - 1].disc -= roundAmt;
      lines[lines.length - 1].line += roundAmt;
    }
    return { subtotal, extra, ship, net, tax, total, roundAmt, lines, vatRate };
  }

  function posSumHtml(t) {
    return `
      <div class="pos-sum-row"><span>Discount</span><span>${UI.money(state.discount)}</span></div>
      ${Number(state.coupon) ? `<div class="pos-sum-row"><span>Coupon</span><span>−${UI.money(state.coupon)}</span></div>` : ''}
      ${Number(t.ship) ? `<div class="pos-sum-row"><span>Shipping</span><span>${UI.money(t.ship)}</span></div>` : ''}
      ${state.applyVat && t.tax > 0.0001 ? `<div class="pos-sum-row"><span>VAT (${POS_VAT_PERCENT}%)</span><span>+${UI.money(t.tax)}</span></div>` : ''}
      ${state.roundOff ? `<div class="pos-sum-row"><span>Round off</span><span>${UI.money(t.roundAmt)}</span></div>` : ''}
      <div class="pos-sum-row"><span>Sub total</span><strong>${UI.money(t.subtotal)}</strong></div>
      <div class="pos-sum-row mt-1"><span>Total payable</span><span class="pos-total">${UI.money(t.total)}</span></div>`;
  }

  function mountChrome() {
    document.getElementById('posDash')?.remove();
    document.querySelector('.topbar .pos-clock')?.remove();
    if (Pages._posClock) clearInterval(Pages._posClock);
    const tick = () => {
      const el = document.getElementById('posClock');
      if (el) el.textContent = new Date().toLocaleTimeString();
    };
    tick();
    Pages._posClock = setInterval(tick, 1000);
  }

  function shellHtml() {
    const user = ERP.session?.user?.full_name || 'Cashier';
    const today = new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
    return `
    <div class="pos-app">
      <div class="pos-body">
        <section class="pos-stage">
          <div class="pos-stage-head">
            <div class="pos-meta">
              <p class="pos-hello">Welcome, <span>${UI.esc(user)}</span></p>
              <span class="pos-date">${UI.esc(today)}</span>
              <span class="pos-clock" id="posClock"></span>
            </div>
            <div class="pos-toolbar">
              <div class="pos-search">
                <i class="bi bi-search"></i>
                <input id="posScan" class="form-control" placeholder="Search product or scan barcode" autocomplete="off">
              </div>
              <select id="posUnit" class="form-select form-select-sm lookup-skip pos-unit-select" title="Filter by unit">
                <option value="">All units</option>
                ${units.map((u) => `<option value="${u.id}">${UI.esc(u.name)}</option>`).join('')}
              </select>
              <select id="posSort" class="form-select form-select-sm lookup-skip pos-sort-select" title="Sort products">
                <option value="az">A–Z</option>
                <option value="za">Z–A</option>
                <option value="plow">Price ↑</option>
                <option value="phigh">Price ↓</option>
                <option value="stock">Stock</option>
              </select>
              <select id="posLetter" class="form-select form-select-sm lookup-skip pos-letter-select" title="Filter by letter">
                <option value="">All</option>
                <option value="#">0–9</option>
                ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => `<option value="${ch}">${ch}</option>`).join('')}
              </select>
            </div>
            <div class="pos-mobile-tools" id="posMobileTools">
              <button type="button" class="btn btn-outline-secondary btn-sm" id="posHoldTop" title="Hold / resume"><i class="bi bi-pause-circle"></i><span>Hold</span></button>
              <button type="button" class="btn btn-outline-secondary btn-sm" id="posOrdersTop" title="View orders"><i class="bi bi-receipt"></i><span>Orders</span></button>
              <button type="button" class="btn btn-outline-secondary btn-sm" id="posTxnTop" title="Last transaction"><i class="bi bi-clock-history"></i><span>Txn</span></button>
            </div>
          </div>
          <div class="pos-grid" id="posGrid"></div>
        </section>
        <aside class="pos-ticket" id="posTicket">
          <div class="pos-ticket-head">
            <div class="pos-ticket-title">
              <button type="button" class="pos-ticket-close" id="posCartClose" aria-label="Close cart"><i class="bi bi-chevron-down"></i></button>
              <h5>Order list</h5>
            </div>
            <span class="pos-ord" id="posTicketNo">${UI.esc(state.ticket)}</span>
          </div>
          <div class="pos-ticket-block">
            <div class="small text-muted mb-1">Patient</div>
            <div class="pos-cust-row">
              <select id="posCust" class="form-select form-select-sm lookup-skip" data-selection-sub="1" required placeholder="Name, phone or ID">${custOptions()}</select>
              <button class="btn btn-outline-secondary btn-sm" id="posAddCust" type="button" title="Register patient"><i class="bi bi-person-plus"></i></button>
              <button class="btn btn-outline-secondary btn-sm" id="posListCust" type="button" title="Registered patients"><i class="bi bi-person-vcard"></i></button>
            </div>
          </div>
          <div class="pos-ticket-block d-flex justify-content-between align-items-center">
            <div class="small">Order details · <span id="posItemCount">0</span> items</div>
            <button class="btn btn-link btn-sm text-danger p-0" id="posClear" type="button">Clear all</button>
          </div>
          <div class="pos-ticket-lines-wrap" id="posTicketBody">
            <div class="pos-lines" id="posLines"></div>
          </div>
          <div class="pos-ticket-foot">
          <div class="pos-ticket-block pos-ticket-adjust">
            <div class="row g-2">
              <div class="col-4"><label class="form-label small mb-1">Discount</label><input id="posDisc" type="number" min="0" step="any" class="form-control form-control-sm erp-money" value="0" data-erp-sentinel="0"></div>
              <div class="col-4"><label class="form-label small mb-1">Coupon</label><input id="posCoupon" type="number" min="0" step="any" class="form-control form-control-sm erp-money" value="0" data-erp-sentinel="0"></div>
              <div class="col-4"><label class="form-label small mb-1">Shipping</label><input id="posShip" type="number" min="0" step="any" class="form-control form-control-sm erp-money" value="0" data-erp-sentinel="0"></div>
            </div>
            <label class="d-flex align-items-center gap-2 small mt-1 mb-0">
              <input id="posRound" type="checkbox" class="form-check-input"> Round off
            </label>
            <div class="inv-vat-toggle pos-vat-toggle mt-2 mb-0">
              <label class="inv-vat-switch" for="posApplyVat">
                <input class="inv-vat-switch-input" type="checkbox" id="posApplyVat" value="1">
                <span class="inv-vat-switch-track" aria-hidden="true"></span>
                <span class="inv-vat-switch-label">
                  <span class="inv-vat-switch-title">Apply VAT (${POS_VAT_PERCENT}%)</span>
                  <span class="inv-vat-switch-hint">On amount after discount · added to total</span>
                </span>
              </label>
            </div>
          </div>
          <div class="pos-sum" id="posSum"></div>
          <div class="pos-ticket-pay" id="posPayWrap">
            <div class="pos-pay-head">
              <span class="small fw-semibold">Select payment</span>
              <span class="pos-pay-hint" id="posPayHint" hidden><i class="bi bi-arrow-down-up me-1"></i>scroll</span>
            </div>
            <div class="pos-pays" id="posPays"></div>
          </div>
          <div class="pos-actions-row pos-actions-extra">
            <button class="btn btn-outline-secondary btn-sm" type="button" id="posHoldM"><i class="bi bi-pause-circle"></i> Hold</button>
            <button class="btn btn-outline-danger btn-sm" type="button" id="posVoidM"><i class="bi bi-x-circle"></i> Void</button>
            <button class="btn btn-outline-secondary btn-sm" type="button" id="posResetM"><i class="bi bi-arrow-counterclockwise"></i></button>
          </div>
          <div class="pos-actions-row">
            <button class="btn btn-outline-secondary" id="posPrint" type="button"><i class="bi bi-printer me-1"></i>Print</button>
            <button class="btn btn-primary" id="posPlace" type="button"><i class="bi bi-bag-check me-1"></i>Place order</button>
          </div>
          </div>
        </aside>
        <div class="pos-cart-scrim" id="posCartScrim" hidden></div>
      </div>
      <div class="pos-cart-bar" id="posCartBar" hidden>
        <div class="pos-cart-bar-info">
          <strong id="posBarCount">0 items</strong>
          <span id="posBarTotal">0.00</span>
        </div>
        <button type="button" class="btn btn-light btn-sm" id="posViewCart">View Cart</button>
        <button type="button" class="btn btn-success btn-sm" id="posBarCheckout">Checkout</button>
      </div>
      <div class="pos-dock">
        <button class="btn btn-outline-secondary btn-sm" id="posHold" type="button"><i class="bi bi-pause-circle me-1"></i>Hold</button>
        <button class="btn btn-outline-danger btn-sm" id="posVoid" type="button"><i class="bi bi-x-circle me-1"></i>Void</button>
        <button class="btn btn-outline-primary btn-sm" id="posPayFocus" type="button"><i class="bi bi-wallet2 me-1"></i>Payment</button>
        <button class="btn btn-outline-secondary btn-sm" id="posOrders" type="button"><i class="bi bi-receipt me-1"></i>View orders</button>
        <button class="btn btn-outline-secondary btn-sm" id="posReset" type="button"><i class="bi bi-arrow-counterclockwise me-1"></i>Reset</button>
        <button class="btn btn-outline-secondary btn-sm" id="posTxn" type="button"><i class="bi bi-clock-history me-1"></i>Transaction</button>
      </div>
    </div>`;
  }

  function custSub(c) {
    return [c.phone, c.code, c.id ? '#' + c.id : ''].filter(Boolean).join(' · ');
  }

  function custOptions() {
    return customers.map((c) =>
      `<option value="${c.id}" data-sub="${UI.esc(custSub(c))}" ${String(c.id) === String(state.customerId) ? 'selected' : ''}>${UI.esc(UI.patientDisplayName(c))}</option>`
    ).join('');
  }

  function avatarTone(p) {
    const palettes = [
      ['#dbeafe', '#1d4ed8'],
      ['#dcfce7', '#15803d'],
      ['#fef3c7', '#b45309'],
      ['#fce7f3', '#be185d'],
      ['#ede9fe', '#6d28d9'],
      ['#ffedd5', '#c2410c'],
      ['#e0e7ff', '#4338ca'],
      ['#ccfbf1', '#0f766e'],
      ['#fee2e2', '#b91c1c'],
      ['#f3e8ff', '#7e22ce'],
    ];
    const key = String(p.id || p.name || 'A');
    let n = 0;
    for (let i = 0; i < key.length; i++) n += key.charCodeAt(i);
    return palettes[n % palettes.length];
  }

  function cardThumb(p) {
    const src = imgUrl(p);
    if (src) return `<div class="pos-card-img"><img src="${src}" alt=""></div>`;
    const [bg, fg] = avatarTone(p);
    const icon = posPharmacyIcon(p);
    return `<div class="pos-card-img pos-card-avatar" style="background:${bg};color:${fg}"><i class="bi ${icon} pos-card-icon" aria-hidden="true"></i></div>`;
  }

  function lineUnitLabel(i) {
    const u = String(i.unit_name || '').trim();
    return u ? `<span class="pos-line-unit">${UI.esc(u)}</span>` : '';
  }

  function fmtPrice(n) {
    return UI.moneyInput(n);
  }

  function priceErr(id, msg) {
    const el = document.querySelector('[data-price-err="' + id + '"]');
    const inp = document.querySelector('[data-price="' + id + '"]');
    if (el) {
      el.hidden = !msg;
      el.textContent = msg || '';
    }
    inp?.classList.toggle('is-invalid', !!msg);
  }

  function commitPrice(inp) {
    const line = state.cart.find((i) => i.key === String(inp.dataset.price));
    if (!line) return false;
    const min = Number(line.minSell || 0);
    const prev = fmtPrice(line.price);
    let raw = String(inp.value).replace(',', '.').trim();
    if (raw === '' || raw === '.') {
      inp.value = prev;
      priceErr(line.key, 'Enter the correct price');
      return false;
    }
    let v = Number(raw);
    if (!Number.isFinite(v) || v < 0) {
      inp.value = prev;
      priceErr(line.key, 'Enter the correct price');
      return false;
    }
    const dec = UI.MONEY_DECIMALS || 5;
    v = Math.round(v * 10 ** dec) / 10 ** dec;
    // Hard rule: never sell below cost. Revert to the last valid price.
    if (min > 0 && v + 0.0001 < min) {
      line.price = Number(prev);
      inp.value = prev;
      priceErr(line.key, 'Cannot sell below cost ' + UI.money(min));
      UI.toast(`${line.name} cannot sell below cost ${UI.money(min)}`, 'error');
      const amt = inp.closest('.pos-line')?.querySelector('.amt');
      if (amt) amt.textContent = UI.money(line.qty * line.price);
      paintSum();
      return false;
    }
    line.price = v;
    inp.value = fmtPrice(v);
    priceErr(line.key, '');
    const amt = inp.closest('.pos-line')?.querySelector('.amt');
    if (amt) amt.textContent = UI.money(line.qty * line.price);
    paintSum();
    return true;
  }

  function commitQty(inp) {
    const id = inp.dataset.qty;
    if (!id) return false;
    let raw = String(inp.value).replace(',', '.').trim();
    if (raw === '' || raw === '.') {
      inp.value = String(qtyOfLine(id) || 0);
      return false;
    }
    let v = Number(raw);
    if (!Number.isFinite(v) || v < 0) {
      inp.value = String(qtyOfLine(id) || 0);
      return false;
    }
    const qDec = UI.QTY_DECIMALS || 5;
    v = Math.round(v * 10 ** qDec) / 10 ** qDec;
    const line = state.cart.find((i) => i.key === String(id));
    if (v === 0) {
      if (line) {
        state.cart = state.cart.filter((i) => i !== line);
        paint();
      } else {
        inp.value = '0';
      }
      return true;
    }
    if (line) {
      if (String(line.product_type || 'stock') === 'stock') {
        const avail = Number(line.stock ?? NaN);
        if (Number.isFinite(avail) && v > avail + 0.0001) {
          inp.value = String(line.qty);
          UI.toast(`${line.name} — cannot sell ${UI.qty(v)}. Stock available: ${UI.qty(avail)}.`, 'error');
          return false;
        }
      }
      line.qty = v;
      inp.value = String(v);
      document.querySelectorAll('[data-qty="' + id + '"]').forEach((el) => {
        if (el !== document.activeElement) el.value = String(v);
      });
      const amt = inp.closest('.pos-line')?.querySelector('.amt');
      if (amt) amt.textContent = UI.money(line.qty * line.price);
      const count = document.getElementById('posItemCount');
      if (count) count.textContent = state.cart.reduce((s, i) => s + i.qty, 0);
      paintSum();
      return true;
    }
    const { id: baseId, variantId } = parseKey(id);
    const p = catalog.find((x) => String(x.id) === String(baseId));
    if (!p) {
      inp.value = '0';
      return false;
    }
    if (!variantId && String(p.variant_mode || 'none') !== 'none') {
      inp.value = '0';
      paint();
      pickVariant(p);
      return false;
    }
    pushLine(p, v);
    paint();
    return true;
  }

  function paintSum() {
    const t = totals();
    const el = document.getElementById('posSum');
    if (!el) return;
    el.innerHTML = posSumHtml(t);
    syncMobileCart();
  }

  function isMobilePos() {
    return window.matchMedia('(max-width: 1100px)').matches;
  }

  function openCartSheet() {
    if (!isMobilePos()) return;
    document.getElementById('posTicket')?.classList.add('is-open');
    const scrim = document.getElementById('posCartScrim');
    if (scrim) {
      scrim.hidden = false;
      requestAnimationFrame(() => scrim.classList.add('is-open'));
    }
    document.body.classList.add('pos-cart-open');
  }

  function closeCartSheet() {
    document.getElementById('posTicket')?.classList.remove('is-open');
    const scrim = document.getElementById('posCartScrim');
    if (scrim) {
      scrim.classList.remove('is-open');
      window.setTimeout(() => { if (!scrim.classList.contains('is-open')) scrim.hidden = true; }, 280);
    }
    document.body.classList.remove('pos-cart-open');
  }

  function syncMobileCart() {
    const bar = document.getElementById('posCartBar');
    const app = document.querySelector('.pos-app');
    if (!bar) return;
    const count = state.cart.reduce((s, i) => s + Number(i.qty || 0), 0);
    const t = totals();
    const mobile = isMobilePos();
    app?.classList.toggle('has-cart', mobile && count > 0);
    if (!mobile || count <= 0) {
      bar.hidden = true;
      if (count <= 0) closeCartSheet();
      return;
    }
    bar.hidden = false;
    const countEl = document.getElementById('posBarCount');
    const totalEl = document.getElementById('posBarTotal');
    if (countEl) countEl.textContent = count + (count === 1 ? ' item' : ' items');
    if (totalEl) totalEl.textContent = UI.money(t.total);
  }

  function paint() {
    const rows = filtered();
    document.getElementById('posGrid').innerHTML = rows.length ? rows.map((p) => {
      const q = qtyOf(p.id);
      const key = lineKey(p.id);
      const hasVariants = String(p.variant_mode || 'none') !== 'none';
      // Stock 0 → the card is visibly dead and cannot be added.
      const out = String(p.product_type || 'stock') === 'stock' && Number(p.stock || 0) <= 0;
      return `<article class="pos-card ${q ? 'selected' : ''} ${hasVariants ? 'has-variants' : ''} ${out ? 'is-out' : ''}" data-add="${key}">
        ${out ? '<span class="pos-out-badge">Out of stock</span>' : ''}
        ${q ? '<i class="bi bi-check-circle-fill pos-picked"></i>' : ''}
        ${hasVariants ? `<span class="pos-variant-badge"><i class="bi ${DT.icon('variant')}"></i>${Number(p.variant_count || 0)}</span>` : ''}
        ${cardThumb(p)}
        <h6>${UI.esc(p.name)}</h6>
        <div class="pos-card-foot">
          <span class="pos-price">${UI.money(p.sale_price)}</span>
          <div class="pos-step" data-step="${key}">
            <button type="button" data-d="${key}" aria-label="Decrease">−</button>
            <input class="pos-qty" data-qty="${key}" type="text" inputmode="numeric" value="${Number(q) || 0}" aria-label="Quantity">
            <button type="button" data-a="${key}" aria-label="Increase">+</button>
          </div>
        </div>
      </article>`;
    }).join('') : `<div class="text-muted p-4 text-center">No products available</div>`;

    const t = totals();
    document.getElementById('posItemCount').textContent = state.cart.reduce((s, i) => s + i.qty, 0);
    document.getElementById('posTicketNo').textContent = state.ticket;
    document.getElementById('posLines').innerHTML = state.cart.length ? state.cart.map((i) => `
      <div class="pos-line">
        <div class="pos-line-meta">
          <div class="fw-semibold pos-line-name">${UI.esc(i.name)}</div>
          ${i.variant_label ? `<div class="pos-line-variant">${i.hex_code ? `<span class="color-dot" style="background:${UI.esc(i.hex_code)}"></span>` : ''}${UI.esc(i.variant_label)}${i.variant_sku ? ` <span class="text-muted">· ${UI.esc(i.variant_sku)}</span>` : ''}</div>` : ''}
          ${(i.unit_name || Number(i.minSell) > 0) ? `<div class="pos-line-sub">${lineUnitLabel(i)}${Number(i.minSell) > 0 ? `<span class="pos-line-cost">Cost ${UI.money(i.minSell)}</span>` : ''}</div>` : ''}
          <div class="pos-line-err" data-price-err="${i.key}" hidden></div>
        </div>
        <input type="text" inputmode="decimal" class="form-control form-control-sm pos-line-price" data-price="${i.key}" value="${fmtPrice(i.price)}" autocomplete="off">
        <div class="pos-step">
          <button type="button" data-d="${i.key}">−</button>
          <input class="pos-qty" data-qty="${i.key}" type="text" inputmode="numeric" value="${i.qty}" aria-label="Quantity">
          <button type="button" data-a="${i.key}">+</button>
        </div>
        <div class="amt">${UI.money(i.qty * i.price)}</div>
      </div>`).join('') : `<div class="text-muted small py-3">Scan or tap a product</div>`;

    document.getElementById('posSum').innerHTML = posSumHtml(t);

    // Flag every line priced below the garment's cost — the till refuses to
    // place the order until it is fixed.
    state.cart.forEach((i) => {
      const min = Number(i.minSell || 0);
      const low = min > 0 && Number(i.price) + 0.0001 < min;
      priceErr(i.key, low ? 'Cannot sell below cost ' + UI.money(min) : '');
    });

    const pays = payChoices();
    const paysBox = document.getElementById('posPays');
    paysBox.innerHTML = pays.length ? pays.map((m) => {
      const on = m.moneyId
        ? String(state.payMoneyId) === String(m.moneyId)
        : m.accountId
          ? String(state.payAccountId) === String(m.accountId) && !state.payMoneyId
          : String(state.payId) === String(m.payId) && !state.payAccountId && !state.payMoneyId;
      return `<button type="button" class="pos-pay ${on ? 'active' : ''}" data-pay="${UI.esc(m.payId)}" data-account="${UI.esc(m.accountId)}" data-money="${UI.esc(m.moneyId || '')}" data-type="${m.payType}">
        <i class="bi ${m.icon}"></i>
        <span>${UI.esc(m.name)}${m.code ? `<small>${UI.esc(m.code)}${m.balance != null ? ' · ' + UI.money(m.balance) : ''}</small>` : ''}</span>
      </button>`;
    }).join('') : `<div class="text-muted small">No cash/bank accounts yet. Add them under Money accounts.</div>`;
    syncPayStateFromSelection();
    syncPayScroll();
    syncMobileCart();
  }

  /**
   * "Select payment" keeps its own scroll area so a long list of cash / bank /
   * mobile-money methods never pushes Print & Place order off the ticket.
   */
  function syncPayScroll() {
    const box = document.getElementById('posPays');
    const wrap = document.getElementById('posPayWrap');
    const hint = document.getElementById('posPayHint');
    if (!box || !wrap) return;
    const update = () => {
      const overflows = box.scrollHeight - box.clientHeight > 4;
      const more = overflows && box.scrollHeight - box.clientHeight - box.scrollTop > 4;
      wrap.classList.toggle('is-scrollable', overflows);
      wrap.classList.toggle('at-end', !more);
      if (hint) hint.hidden = !more;
    };
    box.onscroll = update;
    requestAnimationFrame(update);
  }

  /** Keep the highlighted method visible after a keyboard / programmatic pick. */
  function revealActivePay() {
    const box = document.getElementById('posPays');
    const active = box?.querySelector('.pos-pay.active');
    if (box && active && (active.offsetTop < box.scrollTop || active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight)) {
      active.scrollIntoView({ block: 'nearest' });
    }
  }

  function pushLine(p, qty, variant) {
    const v = variant || null;
    state.cart.push({
      key: lineKey(p.id, v ? v.id : null),
      id: p.id,
      variant_id: v ? v.id : null,
      variant_sku: v ? v.sku : '',
      variant_label: v ? variantLabel(v) : '',
      size_name: v ? v.size_name || '' : '',
      color_name: v ? v.color_name || '' : '',
      hex_code: v ? v.hex_code || '' : '',
      name: p.name, sku: p.sku, unit_id: p.unit_id, unit_name: p.unit_name || '',
      qty,
      price: Number((v && Number(v.sale_price) > 0 ? v.sale_price : p.sale_price) || 0),
      tax: Number(p.tax_rate || 0),
      minSell: Number(UI.inventoryUnitCost({ ...p, variant_cost: v?.cost_price, quantity: v ? v.stock : p.stock }) || 0),
      stock: Number((v ? v.stock : p.stock) || 0),
      product_type: p.product_type || 'stock',
    });
  }

  function scrollLinesEnd() {
    const box = document.getElementById('posTicketBody') || document.getElementById('posLines');
    if (!box) return;
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight;
    });
  }

  /** Garments with Size / Colour ask which variant before joining the cart. */
  async function pickVariant(prod) {
    let p;
    try {
      p = (await AppAPI.get('/products/' + prod.id)).data;
    } catch (error) {
      UI.error(error);
      return;
    }
    const variants = (p.variants || []).filter((v) => Number(v.is_active ?? 1) === 1);
    if (!variants.length) {
      UI.toast(p.name + ' has no Size / Colour variants yet', 'error');
      return;
    }
    const sizes = [...new Set(variants.map((v) => v.size_name || '—'))];
    const colors = [...new Set(variants.map((v) => v.color_name || '—'))];
    const find = (sizeName, colorName) => variants.find(
      (v) => (v.size_name || '—') === sizeName && (v.color_name || '—') === colorName
    );
    const cells = colors.map((colorName) => {
      const first = find(sizes[0], colorName) || {};
      return `
      <tr>
        <td>${DT.colorBadge(colorName, first.hex_code)}</td>
        ${sizes.map((sizeName) => {
          const v = find(sizeName, colorName);
          if (!v) return '<td class="text-center text-muted">—</td>';
          const inCart = qtyOfLine(lineKey(p.id, v.id));
          return `<td class="text-center">
            <button type="button" class="pos-variant-cell ${Number(v.stock) > 0 ? '' : 'is-out'} ${inCart > 0 ? 'is-added' : ''}"
              data-variant="${v.id}" data-qty="${Number(v.stock)}"
              title="${UI.esc((v.size_name || '') + ' / ' + (v.color_name || ''))} — ${UI.qty(v.stock)} in stock">
              ${inCart > 0 ? `<span class="pos-variant-added">${UI.qty(inCart)}</span>` : ''}
              <span class="pos-variant-qty">${UI.qty(v.stock)}</span>
              <span class="pos-variant-price">${UI.money(v.sale_price)}</span>
            </button>
          </td>`;
        }).join('')}
      </tr>`;
    }).join('');
    const modalEl = await UI.modalForm(
      'Choose size & colour — ' + (p.name || ''),
      `<div class="pos-variant-picker">
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead><tr><th></th>${sizes.map((s) => `<th class="text-center">${UI.esc(s)}</th>`).join('')}</tr></thead>
            <tbody>${cells}</tbody>
          </table>
        </div>
        <div class="form-text mt-2">
          Numbers show stock per size / colour. Click a cell to add it to the ticket — the window stays open so you can add several.
          <span class="pos-variant-legend">
            <span class="pos-variant-legend-chip is-added"></span>on the ticket
            <span class="pos-variant-legend-chip is-out"></span>out of stock
          </span>
        </div>
      </div>`,
      async () => { /* cells add directly; Done just closes the picker */ },
      { size: 'modal-lg', submitText: 'Done' }
    );

    // Delegated so it still works if the modal body is re-rendered.
    modalEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('.pos-variant-cell');
      if (!btn || !modalEl.contains(btn)) return;
      e.preventDefault();
      const v = variants.find((x) => String(x.id) === String(btn.dataset.variant));
      if (!v) return;
      const key = lineKey(p.id, v.id);
      const stock = Number(v.stock || 0);
      const next = qtyOfLine(key) + 1;
      // Out of stock — nothing may be added, ever.
      if (stock <= 0) {
        UI.toast(`${p.name} ${variantLabel(v)} is out of stock`, 'error');
        flagVariantCell(btn);
        return;
      }
      if (next > stock + 0.0001) {
        UI.toast(`${p.name} ${variantLabel(v)} — only ${UI.qty(stock)} in stock`, 'error');
        flagVariantCell(btn);
        return;
      }
      const line = state.cart.find((i) => i.key === key);
      if (line) line.qty += 1;
      else pushLine(p, 1, v);
      paint();
      scrollLinesEnd();
      markVariantCell(btn, qtyOfLine(key));
      UI.toast(`${p.name} ${variantLabel(v)} added`);
    });
  }

  /**
   * Highlight the cell that was just tapped and badge it with how many of that
   * Size × Colour are already on the ticket. Done in place, so the picker does
   * not re-render and jump while the cashier keeps adding.
   */
  function markVariantCell(btn, inCart) {
    if (!btn) return;
    btn.classList.toggle('is-added', inCart > 0);
    let badge = btn.querySelector('.pos-variant-added');
    if (inCart > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'pos-variant-added';
        btn.prepend(badge);
      }
      badge.textContent = UI.qty(inCart);
    } else if (badge) {
      badge.remove();
    }
    popVariantCell(btn, 'is-active');
  }

  /** Short red pulse when a cell could not be added (out of stock). */
  function flagVariantCell(btn) {
    popVariantCell(btn, 'is-denied');
  }

  function popVariantCell(btn, cls) {
    if (!btn) return;
    btn.classList.remove(cls);
    void btn.offsetWidth;               // restart the animation
    btn.classList.add(cls);
    clearTimeout(btn._popTimer);
    btn._popTimer = setTimeout(() => btn.classList.remove(cls), 700);
  }

  function add(id, prod, delta = 1) {
    const { id: baseId, variantId } = parseKey(id);
    const product = prod || catalog.find((x) => String(x.id) === String(baseId));
    if (!product) return;
    if (!variantId && delta > 0 && String(product.variant_mode || 'none') !== 'none') {
      pickVariant(product);
      return;
    }
    const key = lineKey(product.id, variantId || null);
    const line = state.cart.find((i) => i.key === key);
    const variantStock = line ? Number(line.stock || 0) : Number(product.stock || 0);
    const isStock = String(product.product_type || 'stock') === 'stock';
    const nextQty = (line ? Number(line.qty) : 0) + delta;
    if (isStock && delta > 0) {
      // Stock 0 → the item cannot be put on the ticket at all.
      if (variantStock <= 0) {
        UI.toast(`${product.name} is out of stock`, 'error');
        return;
      }
      if (nextQty > variantStock + 0.0001) {
        UI.toast(`${product.name} — cannot sell ${UI.qty(nextQty)}. Stock available: ${UI.qty(variantStock)}.`, 'error');
        return;
      }
    }
    if (line) {
      line.qty += delta;
      if (line.qty <= 0) state.cart = state.cart.filter((i) => i !== line);
    } else if (delta > 0) {
      pushLine(product, 1);
    }
    paint();
    scrollLinesEnd();
  }

  async function toggleCard(key) {
    if (qtyOfLine(key) > 0) {
      const { id: baseId } = parseKey(key);
      const line = state.cart.find((x) => x.key === String(key));
      const label = line?.variant_label
        ? `${line.name} (${line.variant_label})`
        : (catalog.find((x) => String(x.id) === String(baseId))?.name || 'this item');
      const ok = await UI.confirm('Remove ' + label + ' from the order?', 'Remove item', { confirmText: 'Remove', danger: true });
      if (ok) {
        state.cart = state.cart.filter((i) => i.key !== String(key));
        paint();
      }
      return;
    }
    add(key);
  }

  function setCustomer(id) {
    state.customerId = String(id || '');
    const sel = document.getElementById('posCust');
    if (!sel) return;
    if (state.customerId && !Array.from(sel.options).some((o) => o.value === state.customerId)) {
      const known = customers.find((c) => String(c.id) === state.customerId);
      sel.appendChild(new Option(known ? UI.patientDisplayName(known) : UI.WALK_IN_PATIENT, state.customerId, true, true));
    }
    if (window.jQuery && $(sel).data('select2')) $(sel).val(state.customerId).trigger('change');
    else sel.value = state.customerId;
  }

  function initCustomerSelect() {
    const sel = document.getElementById('posCust');
    if (!sel) return;
    UI.initSelect2Ajax(sel, {
      path: '/lookups/customers',
      queryKey: 'search',
      placeholder: 'Name, phone or ID…',
      parent: document.body,
      map: (c) => ({
        id: c.id,
        text: c.name,
        phone: c.phone || '',
        code: c.code || '',
      }),
      sub: (item) => [item.phone, item.code, item.id ? '#' + item.id : ''].filter(Boolean).join(' · '),
      selection: (item) => {
        if (!item.id) return item.text || '';
        const bits = [item.text, item.phone].filter(Boolean);
        return bits.join(' · ');
      },
    });
    if (window.jQuery) {
      $(sel).on('change', () => {
        state.customerId = sel.value;
        if (isWalkIn() && state.payType === 'credit') {
          const first = payChoices()[0] || {};
          state.payId = String(first.payId || '');
          state.payAccountId = String(first.accountId || '');
          state.payMoneyId = String(first.moneyId || '');
          state.payType = first.payType || 'cash';
        }
        paint();
      });
    } else {
      sel.onchange = (e) => {
        state.customerId = e.target.value;
        paint();
      };
    }
  }

  function resetTicket() {
    state.cart = [];
    state.discount = 0;
    state.coupon = 0;
    state.shipping = 0;
    state.roundOff = false;
    state.applyVat = false;
    state.ticket = ticketNo();
    state.customerId = String(walkId);
    document.getElementById('posDisc').value = 0;
    document.getElementById('posCoupon').value = 0;
    document.getElementById('posShip').value = 0;
    document.getElementById('posRound').checked = false;
    const vatEl = document.getElementById('posApplyVat');
    if (vatEl) vatEl.checked = false;
    setCustomer(walkId);
    closeCartSheet();
    paint();
  }

  function printSale(sale) {
    if (!sale) return UI.toast('No transaction to print', 'warning');
    const cust = customers.find((c) => String(c.id) === String(sale.customer_id));
    const items = (sale.items && sale.items.length) ? sale.items : [];
    UI.printReceipt({
      ...sale,
      items,
      customer_name: sale.customer_name || cust?.name || '',
    });
  }

  function snapshotSale(apiSale, t) {
    const cust = customers.find((c) => String(c.id) === String(apiSale.customer_id || state.customerId));
    const items = (apiSale.items && apiSale.items.length)
      ? apiSale.items
      : t.lines.map((i) => ({
        product_name: i.name,
        name: i.name,
        variant_sku: i.variant_sku || '',
        size_name: i.size_name || '',
        color_name: i.color_name || '',
        quantity: i.qty,
        qty: i.qty,
        unit_price: i.price,
        price: i.price,
        line_total: i.line,
        tax_amount: i.taxAmt,
        discount_amount: i.disc,
      }));
    return {
      ...apiSale,
      items,
      customer_name: apiSale.customer_name || cust?.name || '',
      subtotal: t.subtotal,
      discount_amount: state.discount,
      coupon_amount: state.coupon,
      shipping_amount: state.shipping,
      tax_amount: t.tax,
      total_amount: apiSale.total_amount ?? t.total,
      paid_amount: (() => {
        const tot = Number(apiSale.total_amount ?? t.total);
        const p = Number(apiSale.paid_amount);
        if (Number.isFinite(p) && p > 0.0001) return p;
        return (state.payType === 'credit' || apiSale.payment_type === 'credit') ? 0 : tot;
      })(),
      payment_type: apiSale.payment_type || state.payType,
      invoice_type: apiSale.invoice_type || 'pos',
      status: apiSale.status || ((state.payType === 'credit' || apiSale.payment_type === 'credit') ? 'posted' : 'paid'),
    };
  }

  async function checkout(printAfter = true) {
    if (!state.cart.length) return UI.toast('Cart empty', 'error');
    const qtyInputs = [...document.querySelectorAll('[data-qty]')];
    for (const inp of qtyInputs) commitQty(inp);
    const priceInputs = [...document.querySelectorAll('[data-price]')];
    for (const inp of priceInputs) {
      if (commitPrice(inp) === false) {
        inp.focus();
        return UI.toast('Fix the sale price before placing the order', 'error');
      }
    }
    const below = state.cart.filter((i) => Number(i.minSell || 0) > 0 && Number(i.price) + 0.0001 < Number(i.minSell));
    if (below.length) {
      const first = below[0];
      document.querySelector('[data-price="' + first.key + '"]')?.focus();
      return UI.toast(
        `${first.name} cannot sell below cost ${UI.money(first.minSell)}` +
        (below.length > 1 ? ` (and ${below.length - 1} more line${below.length > 2 ? 's' : ''})` : ''),
        'error'
      );
    }
    for (const i of state.cart) {
      if (String(i.product_type || 'stock') !== 'stock') continue;
      const avail = Number(i.stock ?? i.available ?? NaN);
      // Stock 0 on the ticket must never reach the till.
      if (Number.isFinite(avail) && avail <= 0) {
        return UI.toast(`${i.name} is out of stock — remove it or pick another size / colour`, 'error');
      }
      if (Number.isFinite(avail) && Number(i.qty) > avail + 0.0001) {
        return UI.toast(`${i.name} — cannot sell ${UI.qty(i.qty)}. Stock available: ${UI.qty(avail)}.`, 'error');
      }
    }
    if (state.payType === 'credit' && isWalkIn()) {
      return UI.toast('Walk-in patient cannot buy on account', 'error');
    }
    const t = totals();
    const btn = document.getElementById('posPlace');
    if (!hasPaymentSelection()) return UI.toast('Select a payment account', 'error');
    syncPayStateFromSelection();
    const method = resolvePaymentMethod();
    const acc = payAccounts.find((a) => String(a.id) === String(state.payAccountId));
    const wallet = moneyAccounts.find((a) => String(a.id) === String(state.payMoneyId));
    const notes = [
      wallet ? 'Paid to ' + wallet.name : (acc ? 'Paid to ' + acc.name : (method ? 'Paid by ' + method.name : '')),
      state.shipping ? 'Shipping ' + state.shipping : '',
      state.coupon ? 'Coupon ' + state.coupon : '',
      state.roundOff ? 'Round off' : '',
      state.applyVat ? `VAT ${POS_VAT_PERCENT}%` : '',
    ].filter(Boolean).join('; ') || null;
    try {
      await UI.withBusy(btn, async () => {
        const res = await AppAPI.post('/pos', {
          branch_id: ERP.session.context.branch_id,
          location_id: ERP.session.context.location_id,
          customer_id: state.customerId,
          payment_method_id: method?.id || null,
          account_id: state.payType === 'credit' ? null : (state.payAccountId || null),
          money_account_id: state.payType === 'credit' ? null : (state.payMoneyId || null),
          payment_type: state.payType === 'credit' ? 'credit' : 'cash',
          notes,
          items: t.lines.map((i) => ({
            product_id: i.id,
            variant_id: i.variant_id || undefined,
            unit_id: i.unit_id,
            quantity: i.qty,
            unit_price: i.price,
            tax_rate: t.vatRate || 0,
            discount_amount: i.disc,
          })),
        });
        const snap = snapshotSale(res.data, t);
        state.lastSale = snap;
        localStorage.setItem(LAST_KEY, JSON.stringify(snap));
        UI.toast('Sale ' + res.data.invoice_no);
        if (printAfter) printSale(snap);
        resetTicket();
      });
    } catch { /* shown */ }
  }

  function holds() {
    try { return JSON.parse(localStorage.getItem(HOLD_KEY) || '[]'); } catch { return []; }
  }

  function bindOnce() {
    UI.bindMoneyInputs(page);
    page.onclick = async (e) => {
      const addBtn = e.target.closest('[data-a]');
      if (addBtn) { add(addBtn.dataset.a); return; }
      const decBtn = e.target.closest('[data-d]');
      if (decBtn) { add(decBtn.dataset.d, null, -1); return; }
      if (e.target.closest('[data-qty]')) return;
      const card = e.target.closest('[data-add]');
      if (card && !e.target.closest('.pos-step')) {
        await toggleCard(card.dataset.add);
        return;
      }
      const pay = e.target.closest('[data-pay]');
      if (pay) {
        if (pay.dataset.type === 'credit' && isWalkIn()) {
          UI.toast('Walk-in patient cannot buy on account', 'error');
          return;
        }
        state.payId = pay.dataset.pay || '';
        state.payAccountId = pay.dataset.account || '';
        state.payMoneyId = pay.dataset.money || '';
        state.payType = pay.dataset.type === 'credit' ? 'credit' : 'cash';
        syncPayStateFromSelection();
        paint();
        requestAnimationFrame(revealActivePay);
      }
    };

    page.onkeydown = (e) => {
      const qty = e.target.closest('[data-qty]');
      if (qty && e.key === 'Enter') {
        e.preventDefault();
        qty.blur();
        return;
      }
      const inp = e.target.closest('[data-price]');
      if (!inp) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        inp.blur();
        return;
      }
      const digits = String(inp.value).replace(/[^\d]/g, '');
      const all = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
      if ((e.key === 'Backspace' || e.key === 'Delete') && (digits.length <= 1 || all)) {
        e.preventDefault();
        return;
      }
    };
    page.oninput = (e) => {
      const qty = e.target.closest('[data-qty]');
      if (qty) {
        let raw = String(qty.value).replace(',', '.');
        raw = raw.replace(/[^\d.]/g, '');
        const first = raw.indexOf('.');
        const qMax = UI.QTY_DECIMALS || 5;
        if (first !== -1) raw = raw.slice(0, first + 1) + raw.slice(first + 1).replace(/\./g, '').slice(0, qMax);
        if (qty.value !== raw) qty.value = raw;
        return;
      }
      const inp = e.target.closest('[data-price]');
      if (!inp) return;
      let raw = String(inp.value).replace(',', '.');
      raw = raw.replace(/[^\d.]/g, '');
      const first = raw.indexOf('.');
      const mMax = UI.MONEY_DECIMALS || 5;
      if (first !== -1) raw = raw.slice(0, first + 1) + raw.slice(first + 1).replace(/\./g, '').slice(0, mMax);
      if (inp.value !== raw) inp.value = raw;
    };
    page.addEventListener('focusin', (e) => {
      const qty = e.target.closest?.('[data-qty]');
      if (qty) qty.select();
    });
    page.addEventListener('focusout', (e) => {
      const qty = e.target.closest?.('[data-qty]');
      if (qty) { commitQty(qty); return; }
      const inp = e.target.closest?.('[data-price]');
      if (inp) commitPrice(inp);
    });

    const scan = document.getElementById('posScan');
    const runSearch = () => {
      state.q = scan.value || '';
      paint();
    };

    /**
     * Scanner handler. `/variants/scan` resolves a variant code first, so
     * "TS-BLK-L" lands on the exact Size × Colour row. A product-level code on
     * a garment opens the Size × Colour picker instead of guessing.
     */
    const handleScan = async (code) => {
      const q = String(code || '').trim();
      if (!q) return;
      try {
        const r = await AppAPI.get('/variants/scan?code=' + encodeURIComponent(q));
        const hit = r.data || {};
        if (hit.variant_id) {
          const prod = catalog.find((x) => String(x.id) === String(hit.id)) || {
            id: hit.id,
            name: hit.name,
            sku: hit.sku,
            unit_id: hit.unit_id,
            product_type: hit.product_type,
            sale_price: hit.sale_price,
            cost_price: hit.cost_price,
            variant_mode: hit.variant_mode,
            stock: 0,
          };
          const variant = (hit.variants || []).find((v) => String(v.id) === String(hit.variant_id)) || {
            id: hit.variant_id,
            sku: hit.variant_sku,
            size_name: hit.size_name,
            color_name: hit.color_name,
            hex_code: hit.hex_code,
            sale_price: hit.variant_price,
            cost_price: hit.variant_cost,
            stock: 0,
          };
          const key = lineKey(prod.id, variant.id);
          const line = state.cart.find((i) => i.key === key);
          if (line) line.qty += 1;
          else pushLine(prod, 1, variant);
          paint();
          scrollLinesEnd();
          UI.toast(`${prod.name} ${variantLabel(variant)} added`);
          return;
        }
        if (hit.id) {
          await add(hit.id, hit);
          return;
        }
        UI.toast('Not found', 'error');
      } catch (err) {
        UI.error(err);
      }
    };

    if (window.jQuery) {
      $(scan).off('.posSearch').on('input.posSearch', runSearch);
      $(scan).on('keydown.posSearch', async (e) => {
        if (e.key !== 'Enter') return;
        const q = String(scan.value || '').trim();
        if (!q) return;
        e.preventDefault();
        await handleScan(q);
        scan.value = '';
        state.q = '';
      });
    } else {
      scan.oninput = runSearch;
      scan.onkeydown = async (e) => {
        if (e.key !== 'Enter') return;
        const q = e.target.value.trim();
        if (!q) return;
        e.preventDefault();
        await handleScan(q);
        e.target.value = '';
        state.q = '';
      };
    }
    UI.initSelect2(document.getElementById('posUnit'));
    const unitSel = document.getElementById('posUnit');
    const onUnit = (val) => { state.unit = val || ''; paint(); };
    if (window.jQuery && $(unitSel).data('select2')) {
      $(unitSel).on('change', () => onUnit(unitSel.value));
    } else {
      unitSel.onchange = (e) => onUnit(e.target.value);
    }
    const sortSel = document.getElementById('posSort');
    if (sortSel) sortSel.onchange = (e) => { state.sort = e.target.value || 'az'; paint(); };
    const letterSel = document.getElementById('posLetter');
    if (letterSel) letterSel.onchange = (e) => { state.letter = e.target.value || ''; paint(); };

    initCustomerSelect();
    const syncDisc = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.oninput = () => { state[key] = UI.readInputNumber(el, 0); paintSum(); };
    };
    syncDisc('posDisc', 'discount');
    syncDisc('posCoupon', 'coupon');
    syncDisc('posShip', 'shipping');
    document.getElementById('posRound').onchange = (e) => { state.roundOff = e.target.checked; paint(); };
    document.getElementById('posApplyVat')?.addEventListener('change', (e) => {
      state.applyVat = !!e.target.checked;
      paint();
    });

    document.getElementById('posAddCust').onclick = async () => {
      const sel = document.getElementById('posCust');
      await UI.quickAdd('customer', sel);
      state.customerId = sel.value;
      if (sel.value && !customers.some((c) => String(c.id) === String(sel.value))) {
        customers.push({ id: sel.value, name: sel.options[sel.selectedIndex]?.text || UI.WALK_IN_PATIENT });
      }
    };
    document.getElementById('posListCust').onclick = () => { location.hash = '#/patients'; };
    document.getElementById('posClear').onclick = async () => {
      if (!state.cart.length) return;
      if (await UI.confirm('Remove every item from this ticket?', 'Clear order', { confirmText: 'Clear', danger: true })) resetTicket();
    };
    document.getElementById('posPlace').onclick = () => checkout(true);
    document.getElementById('posPrint').onclick = () => {
      if (state.lastSale) printSale(state.lastSale);
      else UI.toast('Place the order first, or open Transaction', 'info');
    };
    document.getElementById('posViewCart')?.addEventListener('click', () => openCartSheet());
    document.getElementById('posCartClose')?.addEventListener('click', () => closeCartSheet());
    document.getElementById('posCartScrim')?.addEventListener('click', () => closeCartSheet());
    document.getElementById('posBarCheckout')?.addEventListener('click', () => {
      openCartSheet();
      requestAnimationFrame(() => {
        document.querySelector('.pos-ticket-pay')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    window.addEventListener('resize', () => {
      if (!isMobilePos()) closeCartSheet();
      syncMobileCart();
      syncPayScroll();
    });
    document.getElementById('posPayFocus').onclick = () => {
      if (isMobilePos()) {
        openCartSheet();
        requestAnimationFrame(() => {
          document.querySelector('.pos-ticket-pay')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          revealActivePay();
        });
        return;
      }
      document.querySelector('.pos-ticket-pay')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      revealActivePay();
    };
    document.getElementById('posReset').onclick = async () => {
      if (await UI.confirm('Reset this ticket?', 'Reset', { confirmText: 'Reset' })) resetTicket();
    };
    document.getElementById('posVoid').onclick = async () => {
      if (await UI.confirm('Void the current ticket? This does not delete posted invoices.', 'Void ticket', { confirmText: 'Void', danger: true })) {
        resetTicket();
        UI.toast('Ticket voided', 'warning');
      }
    };
    document.getElementById('posHold').onclick = () => {
      if (!state.cart.length) {
        const list = holds();
        if (!list.length) return UI.toast('No held tickets', 'info');
        resumeHold(list);
        return;
      }
      const list = holds();
      const cust = customers.find((c) => String(c.id) === String(state.customerId));
      list.unshift({
        id: Date.now(),
        ticket: state.ticket,
        cart: state.cart,
        customerId: state.customerId,
        customerName: isWalkIn() ? 'Walk-in' : (cust?.name || 'Walk-in'),
        at: new Date().toISOString(),
      });
      localStorage.setItem(HOLD_KEY, JSON.stringify(list.slice(0, 20)));
      UI.toast('Ticket held');
      resetTicket();
    };
    document.getElementById('posOrders').onclick = showOrders;
    document.getElementById('posTxn').onclick = () => {
      if (!state.lastSale) return UI.toast('No sale yet on this till', 'info');
      printSale(state.lastSale);
    };
    document.getElementById('posHoldM')?.addEventListener('click', () => document.getElementById('posHold')?.click());
    document.getElementById('posVoidM')?.addEventListener('click', () => document.getElementById('posVoid')?.click());
    document.getElementById('posResetM')?.addEventListener('click', () => document.getElementById('posReset')?.click());
    document.getElementById('posHoldTop')?.addEventListener('click', () => document.getElementById('posHold')?.click());
    document.getElementById('posOrdersTop')?.addEventListener('click', () => document.getElementById('posOrders')?.click());
    document.getElementById('posTxnTop')?.addEventListener('click', () => document.getElementById('posTxn')?.click());
  }

  function holdCustomerLabel(h) {
    if (isWalkIn(h.customerId)) return 'Walk-in';
    if (h.customerName && !/walk[\s-]?in/i.test(String(h.customerName))) return h.customerName;
    const c = customers.find((x) => String(x.id) === String(h.customerId));
    return c ? UI.patientDisplayName(c) : UI.WALK_IN_PATIENT;
  }

  async function resumeHold(list) {
    UI.disposeModalEl(document.getElementById('posHoldModal'));
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal fade erp-modal" id="posHoldModal" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Held tickets</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body"><div id="holdList" class="hold-list"></div></div>
          </div>
        </div>
      </div>`);
    const el = document.getElementById('posHoldModal');
    const modal = new bootstrap.Modal(el, { backdrop: 'static', keyboard: false });
    const paintList = () => {
      const box = el.querySelector('#holdList');
      box.innerHTML = list.length ? list.map((h, i) => `
        <div class="hold-row">
          <button type="button" class="hold-resume" data-h="${i}">
            <div class="fw-semibold">${UI.esc(h.ticket)}</div>
            <div class="small text-muted">${UI.esc(holdCustomerLabel(h))} · ${h.cart?.length || 0} items · ${new Date(h.at).toLocaleTimeString()}</div>
          </button>
          <button type="button" class="hold-del" data-del="${i}" title="Remove hold"><i class="bi bi-trash"></i></button>
        </div>`).join('') : '<div class="text-muted small py-2">No held tickets</div>';
      box.querySelectorAll('[data-h]').forEach((b) => {
        b.onclick = () => {
          const h = list[Number(b.dataset.h)];
          if (!h) return;
          // Older holds predate variant lines — give every line a cart key.
          state.cart = (h.cart || []).map((i) => ({ ...i, key: i.key || lineKey(i.id, i.variant_id) }));
          state.customerId = h.customerId;
          state.ticket = h.ticket;
          list.splice(Number(b.dataset.h), 1);
          localStorage.setItem(HOLD_KEY, JSON.stringify(list));
          setCustomer(h.customerId);
          paint();
          modal.hide();
        };
      });
      box.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const i = Number(b.dataset.del);
          const h = list[i];
          if (!h) return;
          const ok = await UI.confirm(
            'Remove held ticket ' + h.ticket + '?',
            'Remove hold',
            { confirmText: 'Remove', danger: true }
          );
          if (!ok) return;
          list.splice(i, 1);
          localStorage.setItem(HOLD_KEY, JSON.stringify(list));
          UI.toast('Hold removed');
          if (!list.length) {
            modal.hide();
            return;
          }
          paintList();
        };
      });
    };
    el.addEventListener('hidden.bs.modal', () => {
      UI.disposeModalEl(el);
      UI.sweepModalBackdrops();
    }, { once: true });
    modal.show();
    paintList();
  }

  async function showOrders() {
    try {
      const res = await AppAPI.get('/sales/invoices?per_page=25');
      const rows = (res.data.rows || []).filter((r) => !r.invoice_type || r.invoice_type === 'pos');
      const html = rows.length ? `<div class="table-responsive"><table class="table table-sm">
        <thead><tr><th>No</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td>${UI.idLink(r.invoice_no, { href: '#/sales/invoices/' + r.id })}</td><td>${UI.date(r.invoice_date)}</td>
          <td>${UI.money(r.total_amount)}</td><td>${UI.badge(r.status)}</td>
        </tr>`).join('')}</tbody></table></div>` : '<div class="text-muted">No POS orders yet.</div>';
      await Swal.fire({ ...UI.swalBase(), title: 'Recent orders', html, width: 640, confirmButtonText: 'Close' });
    } catch (err) { UI.error(err); }
  }
};
