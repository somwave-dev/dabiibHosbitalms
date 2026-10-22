/**
 * Phase 3B — client data sync (DB/API is source of truth).
 * Subscribes to Realtime events, debounces, refetches authoritative API data.
 */
const RealtimeSync = (() => {
  'use strict';

  const DEBOUNCE_MS = 500;
  const MAX_RETRIES = 3;

  const state = {
    pending: new Set(),
    timer: null,
    pendingAfterOverlay: false,
    handlers: new Map(),
    detail: null,
    party: null,
    money: null,
    reportRefetch: null,
    clientTables: new Map(),
    lastErrors: 0,
  };

  function log(...args) {
    if (window.console && console.debug) console.debug('[RealtimeSync]', ...args);
  }

  function overlayOpen() {
    if (document.querySelector('.swal2-container, .modal.show, .erp-stack-overlay, .offcanvas.show')) return true;
    const form = document.querySelector('#page form[data-sync-guard="1"]');
    if (form && form.querySelector('[data-dirty="1"]')) return true;
    return false;
  }

  function reloadClientTable(selector, rows) {
    if (!window.jQuery || !$.fn.DataTable) return false;
    const el = document.querySelector(selector);
    if (!el || !$.fn.DataTable.isDataTable(el)) return false;
    const dt = $(el).DataTable();
    dt.clear();
    dt.rows.add(rows || []);
    dt.draw(false);
    return true;
  }

  function normalizeEvent(ev) {
    if (!ev || typeof ev !== 'object') return ev;
    return {
      ...ev,
      type: ev.type || ev.event,
      entity_type: ev.entity_type || ev.entity,
      data: ev.data || ev.payload || ev.scope || {},
    };
  }

  /** Map realtime event → resource keys to refresh. */
  function resourcesForEvent(ev) {
    const norm = normalizeEvent(ev);
    const t = String(norm?.type || '').toLowerCase();
    const et = String(norm?.entity_type || '').toLowerCase();
    const eid = norm?.entity_id;
    const d = norm?.data || {};
    const keys = new Set();

    const addCustomer = (cid) => {
      const id = cid || d.customer_id;
      if (id) keys.add('customer:' + id);
    };
    const addSupplier = (sid) => {
      const id = sid || d.supplier_id;
      if (id) keys.add('supplier:' + id);
    };

    if (t.startsWith('invoice.') || t.startsWith('order.') || t.startsWith('quotation.')
      || t.startsWith('delivery.') || t.startsWith('sales_return.') || t === 'sales.changed') {
      keys.add('sales_lists');
      keys.add('customers_list');
      keys.add('reports');
      keys.add('dashboard');
      addCustomer();
      if (eid && (et === 'sales_invoice' || et === 'invoice')) {
        keys.add('detail:sales:invoices:' + eid);
      }
      if (eid && et === 'sales_order') keys.add('detail:sales:orders:' + eid);
      if (eid && et === 'sales_return') keys.add('detail:sales:returns:' + eid);
    }

    if (t.startsWith('purchase.') || t === 'purchasing.changed'
      || et === 'purchase_invoice' || et === 'purchase_order' || et === 'goods_receipt') {
      keys.add('purchases_lists');
      keys.add('suppliers_list');
      keys.add('reports');
      keys.add('dashboard');
      addSupplier();
      if (eid && et === 'purchase_invoice') keys.add('detail:purchases:invoices:' + eid);
      if (eid && et === 'purchase_order') keys.add('detail:purchases:orders:' + eid);
      if (eid && et === 'goods_receipt') keys.add('detail:purchases:receipts:' + eid);
    }

    if (t.startsWith('payment.') || t.startsWith('expense.') || t === 'accounting.changed'
      || t.startsWith('account.') || t.startsWith('cash.') || et === 'money_transfer' || et === 'money_account') {
      keys.add('money');
      keys.add('accounting_lists');
      keys.add('customers_list');
      keys.add('suppliers_list');
      keys.add('reports');
      keys.add('dashboard');
      addCustomer();
      addSupplier();
      const maid = d.money_account_id || d.account_id || (et === 'money_account' ? eid : null);
      if (maid) keys.add('detail:money:view:' + maid);
      if (d.from_account_id) keys.add('detail:money:view:' + d.from_account_id);
      if (d.to_account_id) keys.add('detail:money:view:' + d.to_account_id);
    }

    if (t.startsWith('stock.') || t.startsWith('inventory.') || t.startsWith('transfer.')
      || t === 'catalog.changed' || t.startsWith('product.') || t.startsWith('medicine.')) {
      keys.add('inventory_lists');
      keys.add('reports');
      keys.add('dashboard');
    }

    if (t.startsWith('import.') || et === 'import' || t === 'imported') {
      keys.add('inventory_lists');
      keys.add('catalog');
      keys.add('reports');
      keys.add('dashboard');
    }

    if (t.startsWith('customer.') || t === 'parties.changed') {
      addCustomer(eid);
      keys.add('customers_list');
      keys.add('reports');
    }
    if (t.startsWith('supplier.') || t === 'parties.changed') {
      addSupplier(eid);
      keys.add('suppliers_list');
      keys.add('reports');
    }

    if (t.startsWith('notification.')) {
      keys.add('notifications');
    }

    if (t.startsWith('appointment.') || t.startsWith('visit.') || t.startsWith('prescription.')
      || t.startsWith('patient.') || t.startsWith('lab_') || t.startsWith('lab.')
      || t.startsWith('dispens') || et.startsWith('lab_')) {
      keys.add('dashboard');
      keys.add('reports');
    }

    if (keys.size === 0 && t.endsWith('.changed')) {
      keys.add('reports');
    }

    return keys;
  }

  const GAP_KEYS = [
    'dashboard', 'money', 'reports', 'sales_lists', 'purchases_lists', 'inventory_lists',
    'accounting_lists', 'customers_list', 'suppliers_list',
  ];

  function invalidateFromEvents(events) {
    (events || []).forEach((ev) => {
      resourcesForEvent(normalizeEvent(ev)).forEach((k) => state.pending.add(k));
    });
  }

  function scheduleFlush() {
    if (state.timer) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      flushPending();
    }, DEBOUNCE_MS);
  }

  async function withRetry(fn, label) {
    let lastErr = null;
    for (let i = 0; i < MAX_RETRIES; i++) {
      try {
        await fn();
        state.lastErrors = 0;
        return true;
      } catch (err) {
        lastErr = err;
        log('retry', label, i + 1, err?.message);
        await new Promise((r) => setTimeout(r, 400 * (i + 1)));
      }
    }
    state.lastErrors += 1;
    if (window.UI?.toast) {
      UI.toast('Unable to synchronize latest data. Retrying…', 'warning');
    }
    log('failed', label, lastErr);
    return false;
  }

  async function flushPending() {
    if (overlayOpen()) {
      state.pendingAfterOverlay = true;
      return;
    }
    const keys = [...state.pending];
    state.pending.clear();
    if (!keys.length) return;

    const tasks = new Set();
    keys.forEach((k) => {
      if (k === 'dashboard') tasks.add('dashboard');
      if (k === 'money' && state.money) tasks.add('money');
      if (k === 'reports' && state.reportRefetch) tasks.add('reports');
      if (state.party && (k === `${state.party.type}:${state.party.id}`)) tasks.add('party');
      if (state.detail && k === state.detail.key) tasks.add('detail');
      if (k === 'sales_lists' || k === 'purchases_lists' || k === 'inventory_lists'
        || k === 'accounting_lists' || k === 'customers_list' || k === 'suppliers_list') {
        tasks.add('server_tables');
      }
      state.clientTables.forEach((meta, sel) => {
        if (meta.keys.some((mk) => keys.includes(mk))) tasks.add('client:' + sel);
      });
    });

    if (tasks.has('detail') && state.detail?.refresh) {
      await withRetry(() => state.detail.refresh(), 'detail');
    }
    if (tasks.has('party') && state.party?.refresh) {
      await withRetry(() => state.party.refresh(), 'party');
    }
    if (tasks.has('money') && state.money?.refresh) {
      await withRetry(() => state.money.refresh(), 'money');
    }
    if (tasks.has('reports') && state.reportRefetch) {
      await withRetry(() => state.reportRefetch(), 'reports');
    }
    if (tasks.has('dashboard') && window.ERP?._refreshLivePage) {
      try { ERP._refreshLivePage(['*']); } catch { /* ignore */ }
    }
    if (tasks.has('server_tables') && window.Realtime?.refreshTables) {
      Realtime.refreshTables();
    }
    for (const t of tasks) {
      if (!t.startsWith('client:')) continue;
      const sel = t.slice(7);
      const meta = state.clientTables.get(sel);
      if (meta?.refetch) {
        await withRetry(() => meta.refetch(), 'client-table ' + sel);
      }
    }
    if (tasks.has('notifications') && window.ERP?.refreshNotifs) {
      try { ERP.refreshNotifs(); } catch { /* ignore */ }
    }
  }

  function handleBatch(events, opts) {
    if (opts?.boot) return { handled: false };
    if (opts?.gap) {
      GAP_KEYS.forEach((k) => state.pending.add(k));
      scheduleFlush();
      return { handled: true, gap: true };
    }
    if (!events?.length) return { handled: false };
    invalidateFromEvents(events);
    scheduleFlush();
    return { handled: true, pending: state.pending.size };
  }

  function clearContext() {
    state.detail = null;
    state.party = null;
    state.money = null;
    state.reportRefetch = null;
    state.clientTables.clear();
    state.pending.clear();
    state.pendingAfterOverlay = false;
  }

  function registerDetail(cfg) {
    state.detail = cfg ? { ...cfg } : null;
  }

  function registerParty(cfg) {
    state.party = cfg ? { ...cfg } : null;
  }

  function registerMoney(cfg) {
    state.money = cfg ? { ...cfg } : null;
  }

  function registerReport(refetchFn) {
    state.reportRefetch = typeof refetchFn === 'function' ? refetchFn : null;
  }

  function registerClientTable(selector, keys, refetchFn) {
    if (!selector) return;
    state.clientTables.set(selector, {
      keys: Array.isArray(keys) ? keys : [keys],
      refetch: refetchFn,
    });
  }

  function onOverlayClosed() {
    if (state.pendingAfterOverlay || state.pending.size) {
      state.pendingAfterOverlay = false;
      scheduleFlush();
    }
  }

  document.addEventListener('hidden.bs.modal', onOverlayClosed);
  document.addEventListener('hidden.bs.offcanvas', onOverlayClosed);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleFlush();
  });

  return {
    handleBatch,
    clearContext,
    registerDetail,
    registerParty,
    registerMoney,
    registerReport,
    registerClientTable,
    reloadClientTable,
    resourcesForEvent,
    scheduleFlush,
  };
})();

window.RealtimeSync = RealtimeSync;
