/**
 * ERP user-facing terminology (UI only — DB status codes unchanged).
 */
const AcctLang = {
  immutablePostedInvoices: false,
  immutablePostedReturns: false,

  ui: {
    draft: 'Draft',
    pending: 'Pending',
    approved: 'Approved',
    posted: 'Posted',
    completed: 'Completed',
    cancelled: 'Canceled',
    voided: 'Void',
    void: 'Void',
    reversed: 'Reversed',
    unpaid: 'Unpaid',
    paid: 'Paid',
    /** @deprecated use paid */
    fullyPaid: 'Paid',
    partial: 'Partial',
    /** @deprecated use partial */
    partiallyPaid: 'Partial',
    overdue: 'Overdue',
    /** Open posted invoice — show as Unpaid in UI */
    openBalance: 'Unpaid',
    openBalanceAp: 'Unpaid',
    amountDue: 'Amount due',
    amountPaid: 'Amount paid',
    outstanding: 'Outstanding',
    subtotal: 'Subtotal',
    grandTotal: 'Grand Total',
    discount: 'Discount',
    tax: 'Tax',
    catalogCost: 'Catalog cost',
    currentWac: 'Current WAC',
    stockOnHand: 'Stock on hand',
    availableQty: 'Available quantity',
    stockValue: 'Stock value',
    lowStock: 'Low stock',
    outOfStock: 'Out of stock',
    goodsReceipt: 'Goods receipt (GRN)',
    creditNote: 'Credit note',
    salesReturn: 'Sales returns',
    newSalesReturn: 'New sales return',
    debitNote: 'Debit note',
    salesInvoice: 'Sales invoice',
    purchaseInvoice: 'Purchase invoice',
    vendorBill: 'Vendor bill',
    recordReceipt: 'Record receipt',
    post: 'Post',
    postToAr: 'Post to A/R',
    postToAp: 'Post to A/P',
    postCashSale: 'Post cash sale',
    postCreditSale: 'Post credit sale',
    creditSale: 'Credit sale',
    cashSale: 'Cash sale',
    onAccount: 'On account (A/R)',
    moneyAccount: 'Money account',
    cashAndBank: 'Cash & bank',
    customerPayment: 'Customer receipt',
    supplierPayment: 'Supplier payment',
    accountsReceivable: 'Accounts receivable',
    accountsPayable: 'Accounts payable',
    chartOfAccounts: 'Chart of accounts',
    generalLedger: 'General ledger',
    journalEntry: 'Journal entry',
    cogs: 'COGS',
    grossProfit: 'Gross profit',
    stockAdjustment: 'Stock adjustment',
    stockTransfer: 'Stock transfer',
    stockCount: 'Stock count',
    openInvoices: 'Open invoices',
    historicalCogs: 'Historical COGS',
  },

  t(key, fallback = '') {
    return this.ui[key] ?? fallback ?? key;
  },

  /** User-facing label for a DB status code (lists, filters, summaries). */
  statusLabel(code, opts = {}) {
    const st = String(code || '').toLowerCase();
    const moneyInvoice = opts.moneyInvoice === true;
    if (moneyInvoice && st === 'posted') return this.t('unpaid', 'Unpaid');
    const map = {
      draft: this.ui.draft,
      pending: this.ui.pending,
      approved: this.ui.approved,
      posted: this.ui.posted,
      completed: this.ui.completed,
      paid: this.ui.paid,
      partial: this.ui.partial,
      unpaid: this.ui.unpaid,
      overdue: this.ui.overdue,
      void: this.ui.void,
      voided: this.ui.void,
      cancelled: this.ui.cancelled,
      canceled: this.ui.cancelled,
      reversed: this.ui.reversed,
      quote: 'Quote',
      sent: 'Sent',
      accepted: 'Accepted',
      converted: 'Converted',
      confirmed: 'Confirmed',
      fulfilled: 'Fulfilled',
      received: 'Received',
      in_transit: 'In transit',
    };
    return map[st] || (st ? st.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—');
  },

  /** Rubber-stamp text for printed invoices (short uppercase). */
  invoiceStamp(inv = {}) {
    const st = String(inv.status || 'posted').toLowerCase();
    const total = Number(inv.total_amount || 0);
    const paid = Number(inv.paid_amount || 0);
    const amountDue = Math.max(0, total - paid);
    if (st === 'void') return { label: 'VOID', variant: 'void' };
    if (st === 'draft') return { label: 'DRAFT', variant: 'draft' };
    if (st === 'cancelled' || st === 'canceled') return { label: 'CANCELED', variant: 'cancelled' };
    if (total > 0.0001 && paid >= total - 0.0001) return { label: 'PAID', variant: 'paid' };
    if (paid > 0.0001 && amountDue > 0.0001) return { label: 'PARTIAL', variant: 'partial' };
    const due = inv.due_date || inv.invoice_date;
    if (amountDue > 0.0001 && due && String(due).slice(0, 10) < new Date().toISOString().slice(0, 10)) {
      return { label: 'OVERDUE', variant: 'overdue' };
    }
    if (amountDue > 0.0001) return { label: 'UNPAID', variant: 'unpaid' };
    if (st === 'paid') return { label: 'PAID', variant: 'paid' };
    if (st === 'partial') return { label: 'PARTIAL', variant: 'partial' };
    return { label: 'POSTED', variant: 'posted' };
  },

  applyStatusLabels() {
    if (typeof DT === 'undefined' || !DT.statuses) return;
    const s = DT.statuses;
    s.draft.label = this.ui.draft;
    s.pending.label = this.ui.pending;
    s.approved.label = this.ui.approved;
    s.posted.label = this.ui.posted;
    s.cancelled.label = this.ui.cancelled;
    s.reversed.label = this.ui.reversed;
    s.paid.label = this.ui.paid;
    s.unpaid.label = this.ui.unpaid;
    s.partial.label = this.ui.partial;
    s.void.label = this.ui.void;
    s.low_stock.label = this.ui.lowStock;
    s.out_of_stock.label = this.ui.outOfStock;
    s.in_stock.label = 'In stock';
    s.near_expiry.label = 'Near expiry';
    s.in_transit.label = 'In transit';
    s.received.label = 'Received';
    s.delivered.label = 'Delivered';
    s.reserved.label = 'Reserved';
    s.counting.label = 'In progress';
    if (!s.overdue) {
      s.overdue = { class: 'status-overdue', icon: 'bi-calendar-x', label: this.ui.overdue };
    } else {
      s.overdue.class = 'status-overdue';
      s.overdue.label = this.ui.overdue;
    }
    if (s.unpaid) s.unpaid.class = 'status-unpaid';
    if (DT.txnTypes) {
      DT.txnTypes.sales_return.label = this.ui.creditNote;
      DT.txnTypes.purchase_return.label = this.ui.debitNote;
      DT.txnTypes.count.label = this.ui.stockCount;
    }
  },

  init() {
    this.applyStatusLabels();
  },
};

window.AcctLang = AcctLang;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => AcctLang.init());
} else {
  AcctLang.init();
}
