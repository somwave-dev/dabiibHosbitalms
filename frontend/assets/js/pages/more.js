/** What a payment is for — mirrors PaymentService::PURPOSES. */
const PAYMENT_PURPOSES = [
  ['medicine', 'Medicine'],
  ['consultation', 'Consultation'],
  ['appointment', 'Appointment'],
  ['laboratory', 'Laboratory'],
  ['procedure', 'Procedure'],
  ['refund', 'Refund'],
  ['other', 'Other'],
];

const paymentPurposeLabel = (code) => {
  const hit = PAYMENT_PURPOSES.find((p) => p[0] === String(code || '').toLowerCase());
  return hit ? hit[1] : '';
};

Pages.accounting = async function (parts) {
  const allTabs = [['journals', 'Journals'], ['accounts', 'Chart of accounts'], ['payments', 'Receipts & payments'], ['expenses', 'Expenses'], ['other_receipts', 'Other receipts'], ['money', 'Cash & bank']];
  const orTypeLabel = (t) => ({
    owner_capital: 'Owner capital',
    loan_received: 'Loan received',
    other_income: 'Other income',
    customer_advance: 'Customer advance',
    supplier_refund: 'Supplier refund',
    other_gl: 'Other G/L',
  }[t] || t);
  const requested = parts[0] || 'journals';
  const resolved = ERP.resolveTab('accounting', allTabs, requested, '#/accounting/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Accounting tabs assigned to this account.');
    return;
  }
  const titles = {
    journals: 'Posted ledgers and reversals',
    accounts: 'Assets, liabilities, equity, income and expenses',
    payments: 'Payment vouchers plus counter cash collected on sales (not double-counted with PAY- receipts)',
    expenses: 'Draft, approve, then post to the ledger',
    other_receipts: 'Money in without a sales invoice (capital, loans, other income)',
    money: 'Cash, EVC Plus, banks and wallets',
  };
  if (tab === 'money') return Pages.money(parts.slice(1));
  const canJournal = ERP.canTabAction('accounting', 'journals', 'insert');
  const canPay = ERP.canTabAction('accounting', 'payments', 'insert');
  const canExp = ERP.canTabAction('accounting', 'expenses', 'insert');
  const canOr = ERP.canTabAction('accounting', 'other_receipts', 'insert');
  const canOrDel = ERP.canTabAction('accounting', 'other_receipts', 'delete');
  const canPost = ERP.can('accounting.post');
  const canAcc = ERP.can('accounting.manage') || ERP.can('settings.manage');
  const actions = tab === 'journals' && canJournal ? '<button class="btn btn-primary btn-sm" id="nj"><i class="bi bi-plus-lg"></i> Manual journal</button>'
    : tab === 'payments' && canPay ? '<button class="btn btn-primary btn-sm" id="npay"><i class="bi bi-plus-lg"></i> Record payment</button>'
    : tab === 'expenses' && canExp ? '<button class="btn btn-primary btn-sm" id="nexp"><i class="bi bi-plus-lg"></i> New expense</button>'
    : tab === 'other_receipts' && canOr ? '<button class="btn btn-primary btn-sm" id="norc"><i class="bi bi-plus-lg"></i> New receipt</button>'
    : tab === 'accounts' && canAcc ? '<button class="btn btn-primary btn-sm" id="nacc"><i class="bi bi-plus-lg"></i> New account</button>'
    : '';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({ title: 'Accounting', subtitle: titles[tab], actions })}
    ${UI.pills(tabs, tab, '#/accounting/')}
    <div class="table-shell"><table id="accTable" class="table table-hover w-100"></table></div>`;

  const reload = () => ERP.route();
  const hideView = () => bootstrap.Modal.getInstance(document.getElementById('erpViewModal'))?.hide();

  const openJournal = async (id) => {
    const j = (await AppAPI.get('/accounting/journals/' + id)).data;
    const lines = j.lines || [];
    const debit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
    const src = [j.reference_type, j.reference_no].filter(Boolean).join(' ') || j.source || 'Manual';
    const canReverse = j.status === 'posted' && canPost;
    const el = await UI.viewModal(
      `${UI.esc(j.entry_no)}`,
      `<div class="je-sheet">
        <div class="je-sheet-head">
          <div>
            <div class="text-muted small">Journal entry</div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <strong class="table-id-link is-static fs-5">${UI.esc(j.entry_no)}</strong>
              ${DT.statusBadge(j.status)}
            </div>
          </div>
          <div class="je-sheet-meta">
            <div><span>Date</span><strong>${UI.date(j.entry_date || '')}</strong></div>
            <div><span>Source</span><strong>${UI.esc(src)}</strong></div>
            <div><span>Memo</span><strong>${UI.esc(j.memo || 'â')}</strong></div>
            ${j.document_amount != null ? `<div><span>Return doc</span><strong>${UI.money(j.document_amount)}</strong></div>` : ''}
            ${j.cogs_reversal_amount > 0.009 ? `<div><span>COGS reversal</span><strong>${UI.money(j.cogs_reversal_amount)}</strong></div>` : ''}
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-sm je-lines mb-0">
            <thead><tr><th>Account</th><th class="text-end">Debit</th><th class="text-end">Credit</th></tr></thead>
            <tbody>${lines.map((l) => `<tr>
              <td><div class="fw-semibold">${UI.esc(l.code || '')} Â· ${UI.esc(l.name || '')}</div>${l.description ? `<div class="text-muted small">${UI.esc(l.description)}</div>` : ''}</td>
              <td class="text-end">${Number(l.debit) ? UI.money(l.debit) : 'â'}</td>
              <td class="text-end">${Number(l.credit) ? UI.money(l.credit) : 'â'}</td>
            </tr>`).join('')}</tbody>
            <tfoot><tr>
              <th>Total</th>
              <th class="text-end">${UI.money(debit)}</th>
              <th class="text-end">${UI.money(credit)}</th>
            </tr></tfoot>
          </table>
        </div>
      </div>`,
      {
        footer: `${canReverse ? '<button type="button" class="btn btn-outline-danger" id="jeReverse">Reverse</button>' : ''}
          <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>`,
      }
    );
    el.querySelector('#jeReverse')?.addEventListener('click', async () => {
      const isSale = (j.reference_type || '') === 'sales_invoice';
      const ok = await UI.confirmApi({
        title: 'Reverse ' + j.entry_no + '?',
        text: isSale
          ? 'Reverses the journal, returns cash to the money account, puts stock back, and voids the invoice — no duplicate wallet lines.'
          : 'Creates a reversing journal so the books stay in balance.',
        confirmText: 'Reverse',
        danger: true,
        success: 'Journal reversed',
        request: () => AppAPI.post('/accounting/journals/' + j.id + '/reverse', { reason: 'User reversal' }),
      });
      if (ok) { hideView(); reload(); }
    });
  };

  const openExpense = async (id) => {
    const x = (await AppAPI.get('/accounting/expenses/' + id)).data;
    const st = String(x.status || 'draft');
    const footer = [
      st === 'draft' && canPost ? '<button type="button" class="btn btn-outline-primary" id="exApprove">Approve</button>' : '',
      (st === 'draft' || st === 'approved') && canPost ? '<button type="button" class="btn btn-primary" id="exPost">Approve &amp; post</button>' : '',
      (st === 'posted' || st === 'paid') && canPost ? '<button type="button" class="btn btn-outline-danger" id="exVoid">Void</button>' : '',
      '<button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>',
    ].filter(Boolean).join('');
    const el = await UI.viewModal(x.expense_no || 'Expense', `
      <div class="je-sheet">
        <div class="je-sheet-head">
          <div>
            <div class="text-muted small">Expense</div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <strong class="table-id-link is-static fs-5">${UI.esc(x.expense_no)}</strong>
              ${DT.statusBadge(st)}
            </div>
          </div>
          <div class="je-sheet-meta">
            <div><span>Date</span><strong>${UI.date(x.expense_date || '')}</strong></div>
            <div><span>Amount</span><strong>${UI.money(x.amount)}</strong></div>
            <div><span>Account</span><strong>${UI.esc([x.account_code, x.account_name].filter(Boolean).join(' Â· ') || 'â')}</strong></div>
            <div><span>Paid from</span><strong>${UI.esc(x.money_account_name || x.method_name || 'â')}</strong></div>
            <div><span>Memo</span><strong>${UI.esc(x.description || 'â')}</strong></div>
          </div>
        </div>
        <p class="text-muted small mb-0">Draft â Approve â Post to ledger. Posted expenses can be voided (reverses the journal and wallet).</p>
      </div>`, { footer });
    const act = async (action, title, text, danger = false) => {
      const ok = await UI.confirmApi({
        title,
        text,
        confirmText: title.split(' ')[0],
        danger,
        success: 'Updated',
        request: () => AppAPI.post('/accounting/expenses/' + x.id + '/' + action, {}),
      });
      if (ok) { hideView(); reload(); }
    };
    el.querySelector('#exApprove')?.addEventListener('click', () => act('approve', 'Approve expense?', 'Marks it ready to post. No ledger yet.'));
    el.querySelector('#exPost')?.addEventListener('click', () => act('post', 'Post this expense?', 'Approves if needed, then posts Dr expense / Cr cash to the journal.'));
    el.querySelector('#exVoid')?.addEventListener('click', () => act('void', 'Void this expense?', 'Reverses the journal and the wallet movement.', true));
  };

  const openOtherReceipt = async (id) => {
    const x = (await AppAPI.get('/accounting/other-receipts/' + id)).data;
    const st = String(x.status || 'draft');
    const canRepayLoan = x.receipt_type === 'loan_received' && st === 'posted'
      && Number(x.loan_remaining ?? x.amount) > 0.0001
      && (ERP.can('expenses.manage') || ERP.canTabAction('accounting', 'expenses', 'insert'));
    const lenderLbl = { supplier: 'Supplier lender', individual: 'Individual lender', owner: 'Owner / shareholder' }[x.party_type] || '';
    const footer = [
      canRepayLoan ? '<button type="button" class="btn btn-warning" id="orRepayLoan">Repay loan principal</button>' : '',
      st === 'draft' && canPost ? '<button type="button" class="btn btn-primary" id="orPost">Post to ledger</button>' : '',
      st === 'draft' && canOrDel ? '<button type="button" class="btn btn-outline-danger" id="orDelete">Delete draft</button>' : '',
      st === 'posted' && canPost ? '<button type="button" class="btn btn-outline-danger" id="orVoid">Void</button>' : '',
      x.journal_entry_id ? `<button type="button" class="btn btn-outline-secondary" id="orJe">Journal</button>` : '',
      '<button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>',
    ].filter(Boolean).join('');
    const el = await UI.viewModal(x.receipt_no || 'Other receipt', `
      <div class="je-sheet">
        <div class="je-sheet-head">
          <div>
            <div class="text-muted small">Other receipt · money in</div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <strong class="table-id-link is-static fs-5">${UI.esc(x.receipt_no)}</strong>
              ${DT.statusBadge(st)} ${DT.typeBadge(orTypeLabel(x.receipt_type))}
            </div>
          </div>
          <div class="je-sheet-meta">
            <div><span>Date</span><strong>${UI.date(x.receipt_date || '')}</strong></div>
            <div><span>Amount</span><strong>${UI.money(x.amount)}</strong></div>
            <div><span>Received in</span><strong>${UI.esc(x.money_account_name || '—')}</strong></div>
            <div><span>Credit G/L</span><strong>${UI.esc([x.credit_account_code, x.credit_account_name].filter(Boolean).join(' · ') || '—')}</strong></div>
            ${x.customer_name ? `<div><span>Customer</span><strong>${UI.esc(x.customer_name)}</strong></div>` : ''}
            ${lenderLbl ? `<div><span>Lender type</span><strong>${UI.esc(lenderLbl)}</strong></div>` : ''}
            ${x.supplier_name ? `<div><span>Supplier</span><strong>${UI.esc(x.supplier_name)}</strong></div>` : ''}
            ${x.link_label ? `<div><span>Linked to</span><strong>${UI.esc(x.link_label)}</strong></div>` : ''}
            ${x.party_name ? `<div><span>Party</span><strong>${UI.esc(x.party_name)}</strong></div>` : ''}
            ${x.due_date ? `<div><span>Due date</span><strong>${UI.date(x.due_date)}</strong></div>` : ''}
            ${x.repayment_terms ? `<div><span>Terms</span><strong>${UI.esc(x.repayment_terms)}</strong></div>` : ''}
            ${x.loan_remaining != null ? `<div><span>Principal remaining</span><strong>${UI.money(x.loan_remaining)}</strong></div>` : ''}
            ${x.notes ? `<div><span>Notes</span><strong>${UI.esc(x.notes)}</strong></div>` : ''}
            ${x.doc_reference ? `<div><span>Reference</span><strong>${UI.esc(x.doc_reference)}</strong></div>` : ''}
            <div><span>Description</span><strong>${UI.esc(x.description || '—')}</strong></div>
          </div>
        </div>
        <p class="text-muted small mb-0">Posts Dr cash/bank · Cr the selected account. Not a sales invoice or customer payment on AR.</p>
      </div>`, { footer });
    const act = async (action, title, text, danger = false) => {
      const ok = await UI.confirmApi({
        title,
        text,
        confirmText: title.split(' ')[0],
        danger,
        success: 'Updated',
        request: () => AppAPI.post('/accounting/other-receipts/' + x.id + '/' + action, {}),
      });
      if (ok) { hideView(); reload(); }
    };
    el.querySelector('#orPost')?.addEventListener('click', () => act('post', 'Post this receipt?', 'Creates the journal entry and updates the money account balance.'));
    el.querySelector('#orVoid')?.addEventListener('click', () => act('void', 'Void this receipt?', 'Reverses the journal and wallet movement.', true));
    el.querySelector('#orDelete')?.addEventListener('click', () => act('delete', 'Delete draft?', 'Removes the draft only — nothing was posted.', true));
    el.querySelector('#orJe')?.addEventListener('click', () => { hideView(); openJournal(x.journal_entry_id); });
    el.querySelector('#orRepayLoan')?.addEventListener('click', async () => {
      const wallets = (await AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } }))).data.rows || [];
      const moneyOpts = wallets.map((a) =>
        `<option value="${a.id}"${String(a.id) === String(x.money_account_id) ? ' selected' : ''}>${UI.esc(a.name)} — ${UI.money(a.balance)}</option>`
      ).join('');
      const maxRepay = Number(x.loan_remaining ?? x.amount);
      await UI.modalForm('Repay loan principal', `
        <p class="text-muted small">Creates a <strong>draft expense</strong>: Dr ${UI.esc([x.credit_account_code, x.credit_account_name].filter(Boolean).join(' · '))} · Cr cash. Post it from Expenses. Interest is separate.</p>
        <div class="row g-2">
          <div class="col-md-6"><label class="form-label">Date</label>
            <input name="expense_date" type="date" class="form-control" value="${UI.esc(UI.isoDate())}" required></div>
          <div class="col-md-6"><label class="form-label">Amount (max ${UI.money(maxRepay)})</label>
            <input name="amount" type="number" min="0.01" max="${maxRepay}" step="0.01" class="form-control" value="${maxRepay.toFixed(2)}" required></div>
          <div class="col-12"><label class="form-label">Pay from</label>
            <select name="money_account_id" class="form-select lookup-skip" required>${moneyOpts}</select></div>
          <div class="col-12"><label class="form-label">Description</label>
            <input name="description" class="form-control" placeholder="Optional"></div>
        </div>`,
      async (d) => {
        const res = await AppAPI.post('/accounting/other-receipts/' + x.id + '/repay-loan', {
          ...d,
          branch_id: ERP.session.context.branch_id,
        });
        UI.toast('Draft repayment expense ' + (res.data?.expense?.expense_no || 'created') + ' — post from Expenses');
        hideView();
        reload();
        if (res.data?.expense?.id) location.hash = '#/accounting/expenses';
      }, { size: 'modal-md' });
    });
  };

  const openPayment = async (id) => {
    const p = (await AppAPI.get('/accounting/payments/' + id)).data;
    const canManage = ERP.can('payments.manage');
    const canVoid = p.status === 'posted' && canManage;
    const unallocated = Math.max(0, Number(p.amount || 0) - Number(p.allocated_amount || 0));
    const canAllocate = p.status === 'posted' && canManage && unallocated > 0.0001;
    const allocs = p.allocations || [];
    const dir = p.direction === 'out' || p.party_type === 'supplier' ? 'out' : 'in';
    const el = await UI.viewModal(p.payment_no || 'Payment', `
      <div class="je-sheet">
        <div class="je-sheet-head">
          <div>
            <div class="text-muted small">${dir === 'in' ? 'Customer payment Â· money in' : 'Supplier payment Â· money out'}</div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <strong class="table-id-link is-static fs-5">${UI.esc(p.payment_no)}</strong>
              ${DT.statusBadge(p.status)} ${DT.typeBadge(p.party_type)} ${DT.typeBadge(dir)}
            </div>
          </div>
          <div class="je-sheet-meta">
            <div><span>Date</span><strong>${UI.date(p.payment_date || '')}</strong></div>
            <div><span>${p.party_type === 'supplier' ? 'Supplier' : 'Customer'}</span><strong>${UI.esc(p.party_type === 'supplier' ? (p.party_name || 'â') : UI.patientDisplayName({ name: p.party_name, customer_name: p.party_name }))}</strong></div>
            <div><span>Money account</span><strong>${UI.esc(p.money_account_name || 'â')}</strong></div>
            <div><span>Method</span><strong>${UI.esc(p.method_name || 'â')}</strong></div>
            <div><span>Paid for</span><strong>${UI.esc(p.purpose_label || paymentPurposeLabel(p.purpose) || '—')}</strong></div>
            <div><span>Amount</span><strong>${UI.money(p.amount)}</strong></div>
          </div>
        </div>
        ${allocs.length ? `<div class="table-responsive"><table class="table table-sm je-lines mb-0">
          <thead><tr><th>Allocated invoice</th><th class="text-end">Total</th><th class="text-end">Paid now</th><th class="text-end">Invoice paid</th></tr></thead>
          <tbody>${allocs.map((a) => `<tr>
            <td>${a.invoice_id
              ? UI.idLink(a.invoice_no, { href: (p.party_type === 'supplier' ? '#/purchases/invoices/' : '#/sales/invoices/') + a.invoice_id })
              : UI.idLink(a.invoice_no)}</td>
            <td class="text-end">${UI.money(a.invoice_total)}</td>
            <td class="text-end">${UI.money(a.amount)}</td>
            <td class="text-end">${UI.money(a.invoice_paid)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<p class="text-muted small mb-0">Unallocated ${UI.money(unallocated)} â not applied to any invoice yet. Customer balance will not drop until you allocate.</p>`}
        ${p.notes ? `<p class="small mt-3 mb-0"><span class="text-muted">Notes:</span> ${UI.esc(p.notes)}</p>` : ''}
      </div>`, {
      footer: `${canAllocate ? '<button type="button" class="btn btn-primary" id="payAllocate"><i class="bi bi-link-45deg"></i> Allocate to invoice</button>' : ''}
        <button type="button" class="btn btn-outline-primary" id="payPrint"><i class="bi bi-printer"></i> Print receipt</button>
        ${canVoid ? '<button type="button" class="btn btn-outline-danger" id="payVoid">Void</button>' : ''}
        <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>`,
    });
    el.querySelector('#payPrint')?.addEventListener('click', () => {
      void UI.printPaymentReceipt(p);
    });
    el.querySelector('#payAllocate')?.addEventListener('click', async () => {
      const ok = await Pages.allocatePayment(p, unallocated);
      if (ok) { hideView(); reload(); }
    });
    el.querySelector('#payVoid')?.addEventListener('click', async () => {
      const ok = await UI.confirmApi({
        title: 'Void this payment?',
        text: 'Reverses the journal and wallet movement. Use this if the amount was wrong â then record the payment again.',
        confirmText: 'Void',
        danger: true,
        success: 'Payment voided',
        request: () => AppAPI.post('/accounting/payments/' + p.id + '/void', {}),
      });
      if (ok) { hideView(); reload(); }
    });
  };

  if (tab === 'journals') {
    DT.server('#accTable', {
      url: '/accounting/journals',
      buttons: true,
      columns: [
        { title: 'No', data: 'entry_no', render: (v, _, r) => UI.idLink(v, { data: { j: r.id } }) },
        { title: 'Date', data: 'entry_date' },
        { title: 'Source', data: 'reference_type', render: (v, _, r) => UI.esc([v, r.reference_no].filter(Boolean).join(' ') || 'Manual') },
        { title: 'Memo', data: 'memo', render: (v) => UI.esc(v || '') },
        {
          title: 'Doc amt',
          data: 'document_amount',
          className: 'text-end',
          render: (v, _, r) => (v != null && v !== '' ? UI.money(v) : '—'),
        },
        {
          title: 'JE debit',
          data: 'total_debit',
          className: 'text-end',
          render: (v, _, r) => {
            const extra = r.journal_extra_debit > 0.009 ? ` (+${UI.money(r.journal_extra_debit)} inv/COGS)` : '';
            return UI.money(v) + (extra ? `<span class="text-muted small">${extra}</span>` : '');
          },
        },
        { title: 'Credit', data: 'total_credit', className: 'text-end', render: (v) => UI.money(v) },
        { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
        DT.actionCol((r) => DT.rowActions(r, [{ act: 'view', title: 'View', icon: 'bi-eye' }])),
      ],
      on: { view: (row) => openJournal(row.id) },
      drawCallback() {
        document.querySelectorAll('#accTable [data-j]').forEach((a) => {
          a.onclick = (e) => { e.preventDefault(); openJournal(a.dataset.j); };
        });
      },
    });
  } else if (tab === 'accounts') {
    DT.server('#accTable', {
      url: '/accounts',
      buttons: true,
      columns: [
        { title: 'Code', data: 'code', render: (v) => `<span class="fw-semibold">${UI.esc(v || '')}</span>` },
        { title: 'Name', data: 'name', render: (v) => UI.esc(v) },
        { title: 'Parent', data: 'parent_code', render: (v, _, r) => UI.esc(v ? `${v} ${r.parent_name || ''}`.trim() : 'â') },
        { title: 'Type', data: 'account_type', render: (v) => DT.typeBadge(v) },
        { title: 'Kind', data: 'account_subtype', render: (v) => v ? `<span class="status-badge status-inactive">${UI.esc(v)}</span>` : 'â' },
        { title: 'Status', data: 'is_active', render: (v) => DT.statusBadge(Number(v) === 1 ? 'active' : 'inactive') },
      ],
    });
  } else if (tab === 'payments') {
    const openPaymentRow = (row) => {
      if (row?.row_kind === 'cash_sale' && row.sales_invoice_id) {
        location.hash = '#/sales/invoices/' + row.sales_invoice_id;
        return;
      }
      openPayment(row.id);
    };
    const printPaymentRow = async (row) => {
      // The register already carries everything the receipt prints; vouchers are
      // re-read so the patient phone and full description are included.
      if (row.row_kind === 'cash_sale' || !row.id) {
        void UI.printPaymentReceipt(row);
        return;
      }
      try {
        const p = (await AppAPI.get('/accounting/payments/' + row.id)).data;
        void UI.printPaymentReceipt(p);
      } catch (err) {
        UI.error(err);
      }
    };
    DT.server('#accTable', {
      url: '/accounting/payments',
      buttons: true,
      columns: [
        {
          title: 'Receipt No',
          data: 'payment_no',
          render: (v, _, r) => {
            if (r.row_kind === 'cash_sale' && r.sales_invoice_id) {
              return UI.idLink(v, { href: '#/sales/invoices/' + r.sales_invoice_id });
            }
            return UI.idLink(v, { data: { p: r.id } });
          },
        },
        {
          title: 'Patient Name',
          data: 'party_name',
          render: (v, _, r) => (r.customer_id
            ? UI.nameLink('#/customers/' + r.customer_id, v || '—', 'bi-person')
            : (r.supplier_id ? UI.nameLink('#/suppliers/' + r.supplier_id, v || '—', 'bi-truck') : UI.esc(v || '—'))),
        },
        {
          title: 'Discount ($)',
          data: 'discount_amount',
          className: 'text-end',
          render: (v) => UI.money(Number(v || 0)),
        },
        {
          title: 'Amount ($)',
          data: 'amount',
          className: 'text-end',
          render: (v, _, r) => {
            const tax = Number(r.tax_amount);
            const base = UI.moneyCell(v, r.direction === 'out' ? 'out' : 'in');
            if (r.row_kind === 'cash_sale' && Number.isFinite(tax) && tax > 0.0001) {
              return base + `<div class="small text-muted">incl. tax ${UI.money(tax)}</div>`;
            }
            return base;
          },
        },
        { title: 'Account Name', data: 'money_account_name', render: (v, _, r) => UI.esc(v || r.method_name || '—') },
        {
          title: 'Description',
          data: 'description',
          render: (v) => `<span class="pay-desc">${UI.esc(v || '')}</span>`,
        },
        { title: 'Payment Status', data: 'status', render: (v) => DT.statusBadge(v) },
        { title: 'Username', data: 'username', render: (v) => UI.esc(v || '—') },
        { title: 'Created At', data: 'created_at', render: (v, _, r) => UI.dateTime(v || r.payment_date) },
        { ...DT.actionCol((r) => DT.rowActions(r, [
          { act: 'view', title: r.row_kind === 'cash_sale' ? 'Open invoice' : 'View', icon: 'bi-eye' },
          { act: 'print', title: 'Print receipt', icon: 'bi-printer' },
        ])), title: 'Action' },
      ],
      on: { view: (row) => openPaymentRow(row), print: (row) => printPaymentRow(row) },
      drawCallback() {
        document.querySelectorAll('#accTable [data-p]').forEach((a) => {
          a.onclick = (e) => { e.preventDefault(); openPayment(a.dataset.p); };
        });
      },
    });
  } else if (tab === 'expenses') {
    DT.server('#accTable', {
      url: '/accounting/expenses',
      buttons: true,
      columns: [
        { title: 'No', data: 'expense_no', render: (v, _, r) => UI.idLink(v, { data: { e: r.id } }) },
        { title: 'Date', data: 'expense_date' },
        { title: 'Account', data: 'account_name', render: (v, _, r) => UI.esc([r.account_code, v].filter(Boolean).join(' Â· ') || 'â') },
        { title: 'Paid from', data: 'money_account_name', render: (v, _, r) => UI.esc(v || r.method_name || 'â') },
        { title: 'Memo', data: 'description', render: (v) => UI.esc(v || '') },
        { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.moneyCell(v, 'out') },
        { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
        DT.actionCol((r) => {
          const st = String(r.status || '');
          const items = [{ act: 'view', title: 'View', icon: 'bi-eye' }];
          if (canPost && (st === 'draft' || st === 'approved')) items.push({ act: 'post', title: st === 'draft' ? 'Approve & post' : 'Post', icon: 'bi-check2-circle', class: 'btn-outline-success' });
          if (canPost && (st === 'posted' || st === 'paid')) items.push({ act: 'unpost', title: 'Void', icon: 'bi-slash-circle', class: 'btn-outline-danger' });
          return DT.rowActions(r, items);
        }),
      ],
      on: {
        view: (row) => openExpense(row.id),
        async post(row) {
          const ok = await UI.confirmApi({
            title: 'Post ' + row.expense_no + '?',
            text: 'Approves if needed, then posts to the ledger and wallet.',
            confirmText: 'Post',
            success: 'Expense posted',
            request: () => AppAPI.post('/accounting/expenses/' + row.id + '/post', {}),
          });
          if (ok) reload();
        },
        async unpost(row) {
          const ok = await UI.confirmApi({
            title: 'Void ' + row.expense_no + '?',
            text: 'Reverses the journal and wallet movement.',
            confirmText: 'Void',
            danger: true,
            success: 'Expense voided',
            request: () => AppAPI.post('/accounting/expenses/' + row.id + '/void', {}),
          });
          if (ok) reload();
        },
      },
      drawCallback() {
        document.querySelectorAll('#accTable [data-e]').forEach((a) => {
          a.onclick = (e) => { e.preventDefault(); openExpense(a.dataset.e); };
        });
      },
    });
  } else if (tab === 'other_receipts') {
    let orcDeepLinkDone = false;
    DT.server('#accTable', {
      url: '/accounting/other-receipts',
      buttons: true,
      columns: [
        { title: 'No', data: 'receipt_no', render: (v, _, r) => UI.idLink(v, { data: { o: r.id } }) },
        { title: 'Date', data: 'receipt_date' },
        { title: 'Type', data: 'receipt_type', render: (v) => DT.typeBadge(orTypeLabel(v)) },
        { title: 'Received in', data: 'money_account_name', render: (v) => UI.esc(v || '—') },
        { title: 'Credit account', data: 'credit_account_name', render: (v, _, r) => UI.esc([r.credit_account_code, v].filter(Boolean).join(' · ') || '—') },
        { title: 'Party', data: 'customer_name', render: (v, _, r) => UI.esc(v || r.supplier_name || r.party_name || '—') },
        { title: 'Memo', data: 'description', render: (v) => UI.esc(v || '') },
        { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.moneyCell(v, 'in') },
        { title: 'Status', data: 'status', render: (v) => DT.statusBadge(v) },
        DT.actionCol((r) => {
          const st = String(r.status || '');
          const items = [{ act: 'view', title: 'View', icon: 'bi-eye' }];
          if (canPost && st === 'draft') items.push({ act: 'post', title: 'Post', icon: 'bi-check2-circle', class: 'btn-outline-success' });
          if (canPost && st === 'posted') items.push({ act: 'unpost', title: 'Void', icon: 'bi-slash-circle', class: 'btn-outline-danger' });
          return DT.rowActions(r, items);
        }),
      ],
      on: {
        view: (row) => openOtherReceipt(row.id),
        async post(row) {
          const ok = await UI.confirmApi({
            title: 'Post ' + row.receipt_no + '?',
            text: 'Creates Dr cash/bank · Cr the selected account.',
            confirmText: 'Post',
            success: 'Receipt posted',
            request: () => AppAPI.post('/accounting/other-receipts/' + row.id + '/post', {}),
          });
          if (ok) reload();
        },
        async unpost(row) {
          const ok = await UI.confirmApi({
            title: 'Void ' + row.receipt_no + '?',
            text: 'Reverses the journal and wallet movement.',
            confirmText: 'Void',
            danger: true,
            success: 'Receipt voided',
            request: () => AppAPI.post('/accounting/other-receipts/' + row.id + '/void', {}),
          });
          if (ok) reload();
        },
      },
      drawCallback() {
        document.querySelectorAll('#accTable [data-o]').forEach((a) => {
          a.onclick = (e) => { e.preventDefault(); openOtherReceipt(a.dataset.o); };
        });
        if (!orcDeepLinkDone) {
          const qs = (location.hash.split('?')[1] || '');
          const hi = new URLSearchParams(qs).get('highlight');
          if (hi) {
            orcDeepLinkDone = true;
            openOtherReceipt(hi);
          }
        }
      },
    });
  }

  document.getElementById('nacc')?.addEventListener('click', () => crudForm('account', '/accounts', [
    { name: 'name', label: 'Name', required: true },
    { name: 'code', label: 'Code' },
    { name: 'account_type', label: 'Type', type: 'select', options: [['asset', 'Asset'], ['liability', 'Liability'], ['equity', 'Equity'], ['revenue', 'Revenue'], ['expense', 'Expense']], required: true },
    { name: 'account_subtype', label: 'Kind', type: 'select', options: [['', 'â'], ['cash', 'Cash'], ['bank', 'Bank'], ['mobile', 'Mobile'], ['card', 'Card'], ['wallet', 'Wallet']] },
    { name: 'parent_id', label: 'Parent', type: 'select', optionsFrom: '/accounts?lookup=1' },
  ], { is_active: 1 }));

  document.getElementById('nj')?.addEventListener('click', async () => {
    const acc = (await AppAPI.get('/accounts')).data.rows;
    await UI.modalForm('Manual journal', `
      <div class="row g-2">
        <div class="col-md-6"><label class="form-label">Date</label>
          <input name="entry_date" type="date" class="form-control" value="${UI.esc(UI.isoDate())}" required></div>
        <div class="col-md-6"><label class="form-label">Amount</label>
          <input name="amount" type="number" min="0" step="0.01" class="form-control" value="0.00" required></div>
        <div class="col-12"><label class="form-label">Memo</label>
          <input name="memo" class="form-control" placeholder="Why this journal?" required></div>
        <div class="col-md-6"><label class="form-label">Debit account</label>
          <select name="debit_account" class="form-select" required>${UI.selectOptions(acc, 'id', 'name')}</select></div>
        <div class="col-md-6"><label class="form-label">Credit account</label>
          <select name="credit_account" class="form-select" required>${UI.selectOptions(acc, 'id', 'name')}</select></div>
      </div>`, async (d) => {
      await AppAPI.post('/accounting/journals', {
        memo: d.memo,
        entry_date: d.entry_date,
        branch_id: ERP.session.context.branch_id,
        lines: [
          { account_id: d.debit_account, debit: d.amount, credit: 0 },
          { account_id: d.credit_account, debit: 0, credit: d.amount },
        ],
      });
      UI.toast('Journal posted'); ERP.route();
    }, { size: 'modal-md' });
  });
  document.getElementById('npay')?.addEventListener('click', async () => {
    try {
      await Pages.recordPayment();
    } catch (err) {
      UI.toast(err?.message || 'Could not open payment form', 'error');
    }
  });
  document.getElementById('nexp')?.addEventListener('click', async () => {
    const [accRes, wallets, methods] = await Promise.all([
      AppAPI.get('/accounts'),
      AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/payment-methods').catch(() => ({ data: { rows: [] } })),
    ]);
    const acc = accRes.data.rows.filter((a) => a.account_type === 'expense');
    const moneyOpts = (wallets.data.rows || []).map((a) =>
      `<option value="${a.id}">${UI.esc(a.name)} â ${UI.money(a.balance)}</option>`
    ).join('');
    const defaultMethodId = pickDefaultPaymentMethodId(methods.data.rows || []);
    await UI.modalForm('New expense', `
      <div class="row g-2">
        <div class="col-md-6"><label class="form-label">Date</label>
          <input name="expense_date" type="date" class="form-control" value="${UI.esc(UI.isoDate())}" required></div>
        <div class="col-md-6"><label class="form-label">Amount</label>
          <input name="amount" type="number" min="0.01" step="0.01" class="form-control" value="0.00" required></div>
        <div class="col-12"><label class="form-label">Expense account</label>
          <select name="account_id" class="form-select" required>${UI.selectOptions(acc, 'id', 'name')}</select></div>
        <div class="col-12"><label class="form-label">Pay from</label>
          <select name="money_account_id" class="form-select"><option value="">Select wallet / cash / bank</option>${moneyOpts}</select></div>
        <div class="col-12"><label class="form-label">Description</label>
          <input name="description" class="form-control" placeholder="What was this for?"></div>
      </div>
      <p class="text-muted small mt-3 mb-0">Saved as <strong>draft</strong>. Open it to Approve, then Post to the ledger.</p>`, async (d) => {
      await AppAPI.post('/accounting/expenses', {
        ...d,
        branch_id: ERP.session.context.branch_id,
        payment_method_id: defaultMethodId || d.payment_method_id || null,
      });
      UI.toast('Expense drafted'); ERP.route();
    }, { size: 'modal-md' });
  });
  document.getElementById('norc')?.addEventListener('click', async () => {
    const typeOpts = [
      ['owner_capital', 'Milkiile / owner capital (Cr Equity 3000)'],
      ['loan_received', 'Dayn la helay / loan received (Cr Loans Payable 2100)'],
      ['supplier_refund', 'Supplier ayaa nagu leh — lacag soo noqotay (Cr AP 2000)'],
      ['customer_advance', 'Customer advance / deposit (Cr 2050)'],
      ['other_income', 'Other income — ma aha supplier (Cr 4900)'],
      ['other_gl', 'Other — dooro account G/L'],
    ];
    const [wallets, methods, custRes, supRes, metaRes] = await Promise.all([
      AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/payment-methods').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/customers?lookup=1').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/suppliers?lookup=1').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/accounting/other-receipts/meta?receipt_type=owner_capital'),
    ]);
    const moneyOpts = (wallets.data.rows || []).map((a) =>
      `<option value="${a.id}">${UI.esc(a.name)} — ${UI.money(a.balance)}</option>`
    ).join('');
    const defaultMethodId = pickDefaultPaymentMethodId(methods.data.rows || []);
    const custOpts = (custRes.data.rows || []).map((c) =>
      `<option value="${c.id}">${UI.esc(UI.patientDisplayName(c))}</option>`
    ).join('');
    const supOpts = (supRes.data.rows || []).map((s) =>
      `<option value="${s.id}">${UI.esc(s.name || ('Supplier #' + s.id))}</option>`
    ).join('');
    let creditAccounts = metaRes.data.credit_accounts || [];
    let creditSelectable = !!metaRes.data.credit_account_selectable;
    let defaultCredit = metaRes.data.default_credit_account || null;
    const creditSelectHtml = (accs, selectedId) => accs.map((a) => {
      const label = `${a.code || ''} · ${a.name || ''}`.trim();
      return `<option value="${a.id}"${String(selectedId) === String(a.id) ? ' selected' : ''}>${UI.esc(label)}</option>`;
    }).join('');
    const creditFixedHtml = (acc) => acc
      ? `<div class="form-control-plaintext fw-semibold">${UI.esc([acc.code, acc.name].filter(Boolean).join(' · '))}</div>`
      : '<p class="text-danger small mb-0">No matching G/L account — fix chart of accounts.</p>';
    const docRefField = ERP.docRefEnabled() ? `
        <div class="col-12"><label class="form-label">External reference${ERP.docRefRequired() ? '' : ' (optional)'}</label>
          <input name="doc_reference" class="form-control" maxlength="80"${ERP.docRefRequired() ? ' required' : ''}></div>` : '';
    await UI.modalForm('New other receipt', `
      <div class="row g-2">
        <div class="col-md-6"><label class="form-label">Date</label>
          <input name="receipt_date" type="date" class="form-control" value="${UI.esc(UI.isoDate())}" required></div>
        <div class="col-md-6"><label class="form-label">Amount</label>
          <input name="amount" type="number" min="0.01" step="0.01" class="form-control" value="0.00" required></div>
        <div class="col-12"><label class="form-label">Lacagtu xaggee ka timid? / Receipt type</label>
          <select name="receipt_type" id="orType" class="form-select lookup-skip" required>${typeOpts.map(([v, l]) => `<option value="${v}">${UI.esc(l)}</option>`).join('')}</select>
          <div class="form-text">Dooro nooca saxda ah: milkiile, dayn, supplier, customer, ama other income — account-ka G/L waa la xidhiidhinayaa nooca.</div></div>
        <div class="col-12 d-none" id="orLenderWrap"><label class="form-label">Party type (loan) <span class="text-danger">*</span></label>
          <select name="lender_party_type" id="orLender" class="form-select lookup-skip">
            <option value="individual">Individual (not a supplier)</option>
            <option value="supplier">Existing supplier</option>
            <option value="owner">Owner / shareholder</option>
          </select>
          <div class="form-text">Supplier loan uses Loans Payable (2100), not AP. Owner loan uses Due to Owner (2110) when available.</div></div>
        <div class="col-12 d-none" id="orSupWrap"><label class="form-label">Supplier <span class="text-danger">*</span></label>
          <select name="supplier_id" id="orSupplier" class="form-select lookup-skip"><option value="">— Dooro supplier —</option>${supOpts}</select>
          <div class="form-text">Lacag supplier kuu soo celiyay — ma aha owner capital ama other income.</div></div>
        <div class="col-12 d-none" id="orCustWrap"><label class="form-label">Customer <span class="text-danger">*</span></label>
          <select name="customer_id" id="orCustomer" class="form-select lookup-skip"><option value="">— Select customer —</option>${custOpts}</select></div>
        <div class="col-12 d-none" id="orLinkWrap"><label class="form-label">Link to document (optional)</label>
          <select name="link_id" id="orLink" class="form-select lookup-skip"><option value="">— No link —</option></select>
          <input type="hidden" name="link_type" id="orLinkType" value=""></div>
        <div class="col-12"><label class="form-label">Receive into</label>
          <select name="money_account_id" class="form-select lookup-skip" required><option value="">Select wallet / cash / bank</option>${moneyOpts}</select></div>
        <div class="col-12" id="orCreditWrap"><label class="form-label">Credit G/L account</label>
          <div id="orCreditBody"></div>
          <select name="credit_account_id" id="orCredit" class="form-select lookup-skip d-none" tabindex="-1" aria-hidden="true"></select>
          <div class="form-text" id="orCreditHint"></div></div>
        <div class="col-12 d-none alert alert-info py-2 small mb-0" id="orHelp"></div>
        <div class="col-12" id="orPartyNameWrap"><label class="form-label" id="orPartyNameLabel">Party name (optional)</label>
          <input name="party_name" class="form-control" placeholder="Lender, shareholder, etc."></div>
        ${docRefField}
        <div class="col-md-6 d-none" id="orDueWrap"><label class="form-label">Due date (optional)</label>
          <input name="due_date" type="date" class="form-control"></div>
        <div class="col-md-6 d-none" id="orTermsWrap"><label class="form-label">Repayment terms (optional)</label>
          <input name="repayment_terms" class="form-control" placeholder="e.g. 6 months, monthly"></div>
        <div class="col-12"><label class="form-label">Description</label>
          <input name="description" class="form-control" placeholder="What is this receipt for?"></div>
        <div class="col-12"><label class="form-label">Notes (optional)</label>
          <textarea name="notes" class="form-control" rows="2"></textarea></div>
      </div>
      <p class="text-muted small mt-3 mb-0">Saved as <strong>draft</strong>. Post when ready — use <strong>Transfers</strong> for moving cash between wallets.</p>`,
    async (d, form) => {
      if (window.jQuery) {
        form.querySelectorAll('select.lookup-skip').forEach((sel) => {
          if ($(sel).hasClass('select2-hidden-accessible')) {
            const v = $(sel).val();
            if (v != null && v !== '') sel.value = String(v);
          }
        });
      }
      const type = d.receipt_type || form.querySelector('#orType')?.value;
      if (type === 'supplier_refund' && !d.supplier_id) {
        UI.toast('Dooro supplier — lacagtu supplier ayay ka timid.', 'warning');
        throw new Error('supplier required');
      }
      if (type === 'customer_advance' && !d.customer_id) {
        UI.toast('Dooro customer.', 'warning');
        throw new Error('customer required');
      }
      const lender = d.lender_party_type || form.querySelector('#orLender')?.value;
      if (type === 'loan_received' && lender === 'supplier' && !d.supplier_id) {
        UI.toast('Dooro supplier-ka dayn bixiyay.', 'warning');
        throw new Error('supplier lender required');
      }
      if (type === 'loan_received' && lender === 'individual' && !(d.party_name || '').trim()) {
        UI.toast('Magaca qofka dayn bixiyay waa lagama maarmaan.', 'warning');
        throw new Error('individual name required');
      }
      const payload = {
        ...d,
        receipt_type: type,
        branch_id: ERP.session.context.branch_id,
        payment_method_id: defaultMethodId || d.payment_method_id || null,
        customer_id: d.customer_id || null,
        supplier_id: type === 'loan_received' && lender === 'supplier' ? (d.supplier_id || null) : (type === 'supplier_refund' ? (d.supplier_id || null) : null),
        lender_party_type: type === 'loan_received' ? lender : null,
        link_type: d.link_type || null,
        link_id: d.link_id || null,
      };
      if (type === 'other_gl') {
        payload.credit_account_id = d.credit_account_id || null;
      } else {
        delete payload.credit_account_id;
      }
      await AppAPI.post('/accounting/other-receipts', payload);
      UI.toast('Receipt drafted'); ERP.route();
    }, {
      size: 'modal-md',
      onMount(modal) {
        const typeEl = modal.querySelector('#orType');
        const creditEl = modal.querySelector('#orCredit');
        const creditBody = modal.querySelector('#orCreditBody');
        const creditHint = modal.querySelector('#orCreditHint');
        const custWrap = modal.querySelector('#orCustWrap');
        const supWrap = modal.querySelector('#orSupWrap');
        const lenderWrap = modal.querySelector('#orLenderWrap');
        const lenderEl = modal.querySelector('#orLender');
        const dueWrap = modal.querySelector('#orDueWrap');
        const termsWrap = modal.querySelector('#orTermsWrap');
        const linkWrap = modal.querySelector('#orLinkWrap');
        const linkEl = modal.querySelector('#orLink');
        const linkTypeEl = modal.querySelector('#orLinkType');
        const supEl = modal.querySelector('#orSupplier');
        const helpEl = modal.querySelector('#orHelp');
        const partyLabel = modal.querySelector('#orPartyNameLabel');
        const tearSelect2 = (sel) => {
          if (window.jQuery && sel && $(sel).hasClass('select2-hidden-accessible')) {
            $(sel).select2('destroy');
          }
        };
        const renderCredit = () => {
          tearSelect2(creditEl);
          if (creditSelectable) {
            creditEl.classList.remove('d-none');
            creditEl.setAttribute('name', 'credit_account_id');
            creditEl.innerHTML = creditSelectHtml(creditAccounts, defaultCredit?.id);
            creditEl.value = creditAccounts.length === 1 ? creditAccounts[0].id : (defaultCredit?.id || '');
            creditBody.innerHTML = '';
            creditHint.textContent = 'Pick equity, liability, or non-sales revenue — not Sales Revenue or AP.';
          } else {
            creditEl.classList.add('d-none');
            creditEl.removeAttribute('name');
            creditEl.innerHTML = '';
            creditBody.innerHTML = creditFixedHtml(defaultCredit);
            creditHint.textContent = defaultCredit
              ? 'Account is set by receipt type and cannot be changed here.'
              : '';
          }
        };
        const syncLinks = async () => {
          const sid = supEl.value;
          linkEl.innerHTML = '<option value="">— No link —</option>';
          linkTypeEl.value = '';
          if (!sid) return;
          const meta = (await AppAPI.get('/accounting/other-receipts/meta?receipt_type=supplier_refund&supplier_id=' + encodeURIComponent(sid))).data;
          (meta.link_options || []).forEach((o) => {
            const opt = document.createElement('option');
            opt.value = String(o.link_id);
            opt.dataset.linkType = o.link_type;
            opt.textContent = o.label + ' (max ' + UI.money(o.amount_max) + ')';
            linkEl.appendChild(opt);
          });
        };
        linkEl.addEventListener('change', () => {
          const opt = linkEl.selectedOptions[0];
          linkTypeEl.value = opt?.dataset?.linkType || '';
        });
        const syncType = async () => {
          const t = typeEl.value;
          defaultCredit = null;
          creditAccounts = [];
          creditBody.innerHTML = '<span class="text-muted small">Loading account…</span>';
          const isLoan = t === 'loan_received';
          const lender = lenderEl?.value || 'individual';
          const showSup = t === 'supplier_refund' || (isLoan && lender === 'supplier');
          const showCust = t === 'customer_advance';
          lenderWrap?.classList.toggle('d-none', !isLoan);
          dueWrap?.classList.toggle('d-none', !isLoan);
          termsWrap?.classList.toggle('d-none', !isLoan);
          supWrap.classList.toggle('d-none', !showSup);
          custWrap.classList.toggle('d-none', !showCust);
          linkWrap.classList.toggle('d-none', !showSup || isLoan);
          supEl.required = showSup;
          modal.querySelector('#orCustomer')?.toggleAttribute('required', showCust);
          modal.querySelector('#orPartyNameWrap')?.classList.toggle('d-none', showCust || (isLoan && lender === 'supplier'));
          if (helpEl) {
            helpEl.textContent = '';
            helpEl.classList.add('d-none');
          }
          const q = '/accounting/other-receipts/meta?receipt_type=' + encodeURIComponent(t)
            + (t === 'supplier_refund' && supEl.value ? '&supplier_id=' + encodeURIComponent(supEl.value) : '')
            + (isLoan ? '&lender_party_type=' + encodeURIComponent(lender) : '');
          const meta = (await AppAPI.get(q)).data;
          creditAccounts = meta.credit_accounts || [];
          creditSelectable = !!meta.credit_account_selectable;
          defaultCredit = meta.default_credit_account || null;
          if (!defaultCredit && creditAccounts.length === 1) {
            defaultCredit = { id: creditAccounts[0].id, code: creditAccounts[0].code, name: creditAccounts[0].name };
          }
          renderCredit();
          if (meta.credit_account_warning && creditHint) {
            creditHint.textContent = meta.credit_account_warning;
          }
          if (meta.party_name_label && partyLabel) partyLabel.textContent = meta.party_name_label;
          if (helpEl) {
            helpEl.classList.toggle('d-none', !meta.help);
            helpEl.textContent = meta.help || '';
          }
          if (t === 'supplier_refund') await syncLinks();
        };
        typeEl.addEventListener('change', () => { syncType().catch(() => UI.toast('Could not load accounts', 'error')); });
        supEl.addEventListener('change', () => { syncType().catch(() => {}); });
        lenderEl?.addEventListener('change', () => { syncType().catch(() => {}); });
        syncType().catch(() => {});
      },
    });
  });
};

/** Allocate unallocated balance from a posted payment to an invoice. */
Pages.allocatePayment = async function (payment, maxAmount) {
  const p = payment || {};
  const party = p.party_type === 'supplier' ? 'supplier' : 'customer';
  const remaining = Number(maxAmount != null ? maxAmount : (Number(p.amount || 0) - Number(p.allocated_amount || 0)));
  if (!(remaining > 0.0001)) {
    UI.toast('Nothing left to allocate', 'warning');
    return false;
  }
  const q = party === 'customer'
    ? 'party_type=customer&customer_id=' + encodeURIComponent(p.customer_id)
    : 'party_type=supplier&supplier_id=' + encodeURIComponent(p.supplier_id);
  const rows = UI.rowsFrom(await AppAPI.get('/accounting/payments/outstanding?' + q));
  if (!rows.length) {
    UI.toast('No open invoices for this ' + party, 'warning');
    return false;
  }
  const invOpts = rows.map((r) => {
    const bal = Number(r.balance != null ? r.balance : (Number(r.total_amount) - Number(r.paid_amount)));
    const label = `${r.invoice_no} Â· due ${UI.money(bal)}`;
    return `<option value="${UI.esc(r.id)}" data-balance="${UI.esc(bal)}">${UI.esc(label)}</option>`;
  }).join('');
  let saved = false;
  await UI.modalForm('Allocate to invoice', `
    <p class="text-muted small">Apply <strong>${UI.money(remaining)}</strong> from ${UI.esc(p.payment_no || 'this payment')} to an invoice. This reduces the customer balance.</p>
    <div class="mb-2">
      <label class="form-label">Invoice</label>
      <select name="invoice_id" class="form-select" required>
        <option value="">Select invoiceâ¦</option>${invOpts}
      </select>
    </div>
    <div class="mb-2">
      <label class="form-label">Amount to apply</label>
      <input name="amount" type="number" min="0.01" step="0.01" class="form-control" value="${UI.esc(UI.moneyInput(remaining))}" required>
      <div class="form-text">Up to ${UI.money(remaining)} unallocated on this payment.</div>
    </div>
    <div id="allocPreview" class="small text-muted"></div>`, async (d, form) => {
    const invSel = form.querySelector('[name="invoice_id"]');
    const opt = invSel?.selectedOptions?.[0];
    const invId = d.invoice_id;
    const amt = Number(String(d.amount || '').replace(/,/g, ''));
    const invBal = Number(opt?.dataset?.balance || 0);
    if (!invId) throw new Error('Select an invoice');
    if (!(amt > 0)) throw new Error('Amount must be greater than zero');
    if (amt > remaining + 0.0001) throw new Error('Amount exceeds unallocated balance of ' + UI.money(remaining));
    if (invBal > 0 && amt > invBal + 0.0001) throw new Error('Amount exceeds invoice due of ' + UI.money(invBal));
    await AppAPI.post('/accounting/payments/' + p.id + '/allocate', {
      invoice_id: invId,
      amount: amt,
      allocations: [{ invoice_id: invId, amount: amt }],
    });
    UI.toast('Allocated to invoice');
    saved = true;
  }, { submitText: 'Apply to invoice', size: 'modal-md' });
  return saved;
};

function pickDefaultPaymentMethodId(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  const mob = list.find((m) => {
    const name = String(m.name || '');
    const code = String(m.code || '');
    const type = String(m.method_type || '');
    return type === 'mobile' || code.toUpperCase() === 'MOB' || /mobile/i.test(name);
  });
  return String((mob || list[0] || {}).id || '');
}

/** Open Record payment form. Prefill: { party_type, customer_id, supplier_id, invoice_id, amount, notes, purpose } */
Pages.recordPayment = async function (prefill = {}) {
  if (!(ERP.can('payments.manage') || ERP.canTabAction('accounting', 'payments', 'insert'))) {
    UI.toast('No permission to record payments', 'warning');
    return;
  }
  let methodsRes;
  let customers;
  let suppliers;
  let wallets;
  try {
    [methodsRes, customers, suppliers, wallets] = await Promise.all([
      AppAPI.get('/accounting/payment-methods').catch(() => AppAPI.get('/pos/payment-methods').catch(() => ({ data: { rows: [] } }))),
      AppAPI.get('/customers?lookup=1'),
      AppAPI.get('/suppliers?lookup=1'),
      AppAPI.get('/money-accounts?lookup=1').catch(() => ({ data: { rows: [] } })),
    ]);
  } catch (err) {
    throw new Error(err?.message || 'Could not load payment form data');
  }
  const methods = methodsRes || { data: { rows: [] } };
  const moneyRows = wallets?.data?.rows || wallets?.data || [];
  if (!moneyRows.length) {
    throw new Error('No cash / wallet account found. Add one under Accounting → Cash & bank.');
  }
  const defaultMoney = (() => {
    const mob = moneyRows.find((a) => /mobile|evc|zaad|e-?dahab|wallet/i.test(String(a.name || '') + ' ' + String(a.account_type || a.type || '')));
    return String((mob || moneyRows[0] || {}).id || '');
  })();
  const moneyOpts = moneyRows.map((a) =>
    `<option value="${a.id}" ${String(a.id) === defaultMoney ? 'selected' : ''}>${UI.esc(a.name)}${a.balance != null ? ' â ' + UI.money(a.balance) : ''}</option>`
  ).join('');
  const purposeOpts = PAYMENT_PURPOSES.map(([v, l]) =>
    `<option value="${v}"${String(prefill.purpose || '') === v ? ' selected' : ''}>${l}</option>`
  ).join('');
  const partyPref = prefill.party_type === 'supplier' ? 'supplier' : 'customer';
  const custRows = customers?.data?.rows || customers?.data || [];
  const suppRows = suppliers?.data?.rows || suppliers?.data || [];
  if (prefill.customer_id && !custRows.some((c) => String(c.id) === String(prefill.customer_id))) {
    custRows.unshift({
      id: prefill.customer_id,
      name: prefill.customer_name || (UI.REGISTERED_PATIENT + ' #' + prefill.customer_id),
    });
  }
  if (prefill.supplier_id && !suppRows.some((s) => String(s.id) === String(prefill.supplier_id))) {
    suppRows.unshift({
      id: prefill.supplier_id,
      name: prefill.supplier_name || ('Supplier #' + prefill.supplier_id),
    });
  }

  const el = await UI.modalForm('Record payment', `
    <div class="pay-receipt">
      <div class="pay-receipt-top">
        <div class="row g-2 align-items-end">
          <div class="col-md-4">
            <label class="form-label">Payment type</label>
            <select name="party_type" class="form-select lookup-skip" required>
              <option value="customer" ${partyPref === 'customer' ? 'selected' : ''}>Customer receipt</option>
              <option value="supplier" ${partyPref === 'supplier' ? 'selected' : ''}>Supplier payment</option>
            </select>
          </div>
          <div class="col-md-5" id="payCustomerWrap">
            <label class="form-label">Customer</label>
            <select name="customer_id" class="form-select" required>${UI.selectOptions(custRows, 'id', 'name', prefill.customer_id || '')}</select>
          </div>
          <div class="col-md-5 d-none" id="paySupplierWrap">
            <label class="form-label">Supplier</label>
            <select name="supplier_id" class="form-select">${UI.selectOptions(suppRows, 'id', 'name', prefill.supplier_id || '')}</select>
          </div>
          <div class="col-md-3">
            <label class="form-label">Date</label>
            <input name="payment_date" type="date" class="form-control" value="${UI.esc(UI.isoDate())}" required>
          </div>
        </div>
        <div class="row g-2 align-items-end mt-2">
          <div class="col-md-6">
            <label class="form-label" for="payPurpose">Paid for <span class="req-star">*</span></label>
            <select id="payPurpose" name="purpose" class="form-select lookup-skip">
              <option value="">Auto — detect from the invoice</option>${purposeOpts}
            </select>
          </div>
          <div class="col-md-6">
            <div class="form-text" id="payPurposeHint">Medicine, a doctor's consultation, an appointment, lab tests, a refund — say what the money settles. Filled from the invoice automatically; change it if needed.</div>
          </div>
        </div>
        <div id="payHint" class="pay-hint in mt-2 mb-0"><i class="bi bi-arrow-down-left-circle"></i> Enter one total â system allocates oldest invoices first</div>
      </div>

      <div class="pay-receipt-body">
        <div class="row g-2 align-items-end mb-3">
          <div class="col-md-6">
            <label class="form-label">Amount received / paid now</label>
            <input type="number" class="form-control form-control-lg text-end fw-semibold" id="payLump" name="amount" min="0" step="0.01" placeholder="e.g. 245 or 50" value="" required>
            <div class="form-text" id="payDueHint">Outstanding total will show after invoices load</div>
          </div>
          <div class="col-md-6 d-flex gap-1 flex-wrap pb-1">
            <button type="button" class="btn btn-outline-primary btn-sm" id="payAllDue">Pay all due</button>
            <button type="button" class="btn btn-outline-secondary btn-sm" id="payClearAmt">Clear</button>
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center mb-2">
          <div class="fw-semibold" id="payInvTitle">Allocation preview</div>
          <div class="small text-muted" id="payAllocSummary"></div>
        </div>
        <div id="payInvList" class="pay-inv-list">
          <div class="text-muted small py-3 text-center">Select a party to load invoicesâ¦</div>
        </div>
      </div>

      <div class="pay-receipt-foot">
        <div class="pay-receipt-total">
          <span>Will allocate</span>
          <strong id="payTotalLabel">0.00</strong>
        </div>
        <div class="row g-2 mt-2">
          <div class="col-md-6">
            <label class="form-label">Paid from <span class="text-muted small">(wallet)</span></label>
            <select name="money_account_id" class="form-select form-select-sm" required>
              <option value="">Select cash / bank / wallet</option>${moneyOpts}
            </select>
          </div>
          ${ERP.docRefEnabled() ? `<div class="col-md-3">
            <label class="form-label">Reference${ERP.docRefRequired() ? ' <span class="req-star">*</span>' : ''}</label>
            <input name="doc_reference" class="form-control form-control-sm" maxlength="80" value="${UI.esc(prefill.doc_reference || '')}" placeholder="${ERP.docRefRequired() ? 'e.g. receipt or cheque no.' : 'Optional'}"${ERP.docRefRequired() ? ' required' : ''}>
          </div>` : ''}
          <div class="col-md-${ERP.docRefEnabled() ? '3' : '6'}">
            <label class="form-label">Notes</label>
            <input name="notes" class="form-control form-control-sm" value="${UI.esc(prefill.notes || '')}" placeholder="Optional">
          </div>
        </div>
      </div>
    </div>`, async (d, form) => {
    const party = d.party_type === 'supplier' ? 'supplier' : 'customer';
    if (UI.docRefMissing(d)) throw new Error('Reference is required');
    if (!d.purpose && !autoPurpose && !invCache.length) {
      throw new Error('Choose what the payment is for (medicine, consultation, refund…)');
    }
    if (party === 'customer' && !d.customer_id) throw new Error('Customer is required');
    if (party === 'supplier' && !d.supplier_id) throw new Error('Supplier is required');
    if (!d.money_account_id) throw new Error('Money account is required');

    const amount = Number(String(d.amount || '').replace(/,/g, ''));
    if (!(amount > 0)) throw new Error('Enter the amount received (e.g. 245 or 50)');

    const allocations = allocateFifo(invCache, amount);
    const allocated = allocations.reduce((s, a) => s + Number(a.amount), 0);
    const dueTotal = (invCache || []).reduce((s, r) => {
      const bal = Number(r.balance != null ? r.balance : (Number(r.total_amount) - Number(r.paid_amount)));
      return s + (bal > 0 ? bal : 0);
    }, 0);
    if (dueTotal > 0.0001 && amount > dueTotal + 0.0001) {
      throw new Error('Amount ' + UI.money(amount) + ' exceeds total due ' + UI.money(dueTotal));
    }

    const methodId = pickDefaultPaymentMethodId(methods?.data?.rows || methods?.data || []);
    const payload = {
      branch_id: ERP.session.context.branch_id,
      party_type: party,
      customer_id: party === 'customer' ? d.customer_id : null,
      supplier_id: party === 'supplier' ? d.supplier_id : null,
      money_account_id: d.money_account_id,
      payment_date: d.payment_date || UI.isoDate(),
      purpose: d.purpose || autoPurpose || null,
      notes: d.notes || null,
      doc_reference: d.doc_reference || null,
      amount,
      allocations,
    };
    if (methodId) payload.payment_method_id = Number(methodId);

    await AppAPI.post('/accounting/payments', payload);
    const unallocated = Math.max(0, amount - allocated);
    UI.toast(allocations.length > 1
      ? `Payment posted · ${allocations.length} invoices · ${UI.money(amount)}`
      : (allocations.length === 0
        ? (unallocated > 0.0001 ? `Payment posted · ${UI.money(amount)} (not yet on invoices)` : 'Payment posted')
        : (allocated + 0.0001 < Number(invCache[0]?.balance || invCache[0]?.total_amount || 0)
          ? 'Partial payment posted'
          : 'Payment posted')));
    ERP.route();
  }, { submitText: 'Save payment', busyText: 'Saving...', size: 'modal-lg' });

  const typeSel = el.querySelector('[name="party_type"]');
  const custWrap = el.querySelector('#payCustomerWrap');
  const suppWrap = el.querySelector('#paySupplierWrap');
  const custSel = el.querySelector('[name="customer_id"]');
  const suppSel = el.querySelector('[name="supplier_id"]');
  const hint = el.querySelector('#payHint');
  const listBox = el.querySelector('#payInvList');
  const titleEl = el.querySelector('#payInvTitle');
  const lumpInp = el.querySelector('#payLump');
  const totalLabel = el.querySelector('#payTotalLabel');
  const dueHint = el.querySelector('#payDueHint');
  const allocSummary = el.querySelector('#payAllocSummary');
  let invCache = [];

  // A row is either a real invoice or a booked consultation whose fee is still
  // to be collected. They share one list so a lump sum settles the oldest first.
  const isAppointmentRow = (r) => String(r?.kind || '') === 'appointment';
  const rowKey = (r) => (isAppointmentRow(r) ? 'appt-' : 'inv-') + String(r.id);

  const setVal = (sel, val) => {
    sel.value = val == null ? '' : String(val);
    if (window.jQuery && $(sel).hasClass('select2-hidden-accessible')) $(sel).val(sel.value).trigger('change.select2');
  };

  // "Paid for" is captured automatically: the server reads the invoice the money
  // settles (pharmacy/medicine, consultation, lab…) and the select follows. The
  // cashier can still override it, and a manual choice is never overwritten.
  const purposeSel = el.querySelector('#payPurpose');
  const purposeHint = el.querySelector('#payPurposeHint');
  const defaultPurposeHint = purposeHint ? purposeHint.textContent : '';
  let purposeTouched = !!prefill.purpose;
  let autoPurpose = String(prefill.purpose || '');

  const purposeLabelFor = (code) => paymentPurposeLabel(code) || String(code || '');

  const setPurposeHint = (html) => {
    if (!purposeHint) return;
    if (html) purposeHint.innerHTML = html;
    else purposeHint.textContent = defaultPurposeHint;
  };

  const suggestPurpose = async () => {
    if (!purposeSel || purposeTouched) return;
    const isCust = typeSel.value !== 'supplier';
    if (!isCust) {
      autoPurpose = 'other';
      setVal(purposeSel, 'other');
      setPurposeHint('<i class="bi bi-magic me-1"></i>Supplier payment — saved as <strong>Other</strong>. Change it if this settles something else.');
      return;
    }
    const firstInvoice = invCache.find((r) => !isAppointmentRow(r));
    const invId = prefill.invoice_id || (firstInvoice && firstInvoice.id);
    if (!invId) {
      // Only a booked consultation is on the list: the money is the doctor's fee.
      const apptRow = invCache.find((r) => isAppointmentRow(r));
      if (apptRow) {
        autoPurpose = 'consultation';
        setVal(purposeSel, 'consultation');
        setPurposeHint(`<i class="bi bi-magic me-1"></i>Filled from appointment <strong>${UI.esc(apptRow.invoice_no)}</strong>: <strong>Consultation</strong> — the fee's invoice is raised when this receipt is saved.`);
        return;
      }
      autoPurpose = '';
      setVal(purposeSel, '');
      setPurposeHint('');
      return;
    }
    const invNo = String((invCache.find((r) => !isAppointmentRow(r) && String(r.id) === String(invId)) || {}).invoice_no || '');
    try {
      const res = await AppAPI.get('/accounting/payment-purpose?invoice_id=' + encodeURIComponent(invId));
      if (purposeTouched) return;
      const code = String(res?.data?.purpose || '');
      autoPurpose = code;
      setVal(purposeSel, code);
      setPurposeHint(code
        ? `<i class="bi bi-magic me-1"></i>Filled from ${invNo ? 'invoice <strong>' + UI.esc(invNo) + '</strong>' : 'the invoice'}: <strong>${UI.esc(purposeLabelFor(code))}</strong> — change it if this money settles something else.`
        : '');
    } catch {
      // Leave the cashier's choice alone; the endpoint guesses again on save.
    }
  };

  /** Oldest invoice first â applies lump sum across dues. */
  const allocateFifo = (rows, lump) => {
    let left = Math.round((Number(lump) || 0) * 10000) / 10000;
    const out = [];
    for (const r of rows || []) {
      if (left <= 0.0001) break;
      const bal = Number(r.balance != null ? r.balance : (Number(r.total_amount) - Number(r.paid_amount)));
      if (!(bal > 0.0001)) continue;
      const take = Math.min(bal, left);
      const amt = Math.round(take * 10000) / 10000;
      if (amt > 0.0001) {
        const alloc = { key: rowKey(r), amount: amt, invoice_no: r.invoice_no, due: bal };
        if (isAppointmentRow(r)) {
          // The booking's invoice is raised on save, from the appointment.
          alloc.appointment_id = String(r.appointment_id || r.id);
        } else {
          alloc.invoice_id = String(r.id);
        }
        out.push(alloc);
        left = Math.round((left - amt) * 10000) / 10000;
      }
    }
    return out;
  };

  const totalDue = () => (invCache || []).reduce((s, r) => {
    const bal = Number(r.balance != null ? r.balance : (Number(r.total_amount) - Number(r.paid_amount)));
    return s + (bal > 0 ? bal : 0);
  }, 0);

  const refreshPreview = () => {
    const lump = Number(String(lumpInp.value || '').replace(/,/g, '')) || 0;
    const due = totalDue();
    dueHint.textContent = due > 0
      ? `Total outstanding: ${UI.money(due)} â enter any amount up to this`
      : 'No outstanding invoices';
    if (!invCache.length) {
      listBox.innerHTML = '<div class="text-muted small py-4 text-center">No outstanding invoices</div>';
      totalLabel.textContent = UI.money(0);
      allocSummary.textContent = '';
      return;
    }
    const allocs = allocateFifo(invCache, lump);
    const byId = Object.fromEntries(allocs.map((a) => [String(a.key), a.amount]));
    const allocated = allocs.reduce((s, a) => s + Number(a.amount), 0);
    totalLabel.textContent = UI.money(allocated);
    allocSummary.textContent = lump > 0
      ? `${allocs.length} document(s) Â· ${UI.money(allocated)}`
      : 'Enter amount above';

    listBox.innerHTML = invCache.map((r) => {
      const bal = Number(r.balance != null ? r.balance : (Number(r.total_amount) - Number(r.paid_amount)));
      const id = rowKey(r);
      const pay = Number(byId[id] || 0);
      const on = pay > 0.0001;
      if (isAppointmentRow(r)) {
        // A booking with no invoice yet: the fee (minus any discount) is due,
        // and its invoice is raised when this receipt is saved.
        const fee = Number(r.consultation_fee || 0);
        const disc = Number(r.consultation_discount || 0);
        return `<div class="pay-inv-row ${on ? 'is-on' : ''}" data-id="${UI.esc(id)}" data-balance="${UI.esc(bal)}">
        <div class="pay-inv-check">
          <span>
            <strong>${UI.esc(r.invoice_no)}</strong> <span class="badge text-bg-light border">Appointment</span>
            <small>${UI.date(r.invoice_date)} · ${UI.esc(r.doctor_name || 'Doctor')}
              · Fee ${UI.money(fee)}${disc > 0 ? ' − ' + UI.money(disc) : ''}
              · invoice raised on save</small>
          </span>
        </div>
        <div class="pay-inv-due">
          <span>Due</span>
          <strong>${UI.money(bal)}</strong>
        </div>
        <div class="pay-inv-amt">
          <span class="form-label mb-0 d-block">Allocate</span>
          <strong class="${on ? 'text-success' : 'text-muted'}">${UI.money(pay)}</strong>
        </div>
      </div>`;
      }
      return `<div class="pay-inv-row ${on ? 'is-on' : ''}" data-id="${UI.esc(id)}" data-balance="${UI.esc(bal)}">
        <div class="pay-inv-check">
          <span>
            <strong>${UI.esc(r.invoice_no)}</strong>
            <small>${UI.date(r.invoice_date)} Â· Total ${UI.money(r.total_amount)} Â· Paid ${UI.money(r.paid_amount)}</small>
          </span>
        </div>
        <div class="pay-inv-due">
          <span>Due</span>
          <strong>${UI.money(bal)}</strong>
        </div>
        <div class="pay-inv-amt">
          <span class="form-label mb-0 d-block">Allocate</span>
          <strong class="${on ? 'text-success' : 'text-muted'}">${UI.money(pay)}</strong>
        </div>
      </div>`;
    }).join('');
  };

  const renderList = (rows) => {
    invCache = rows || [];
    const prefAmt = prefill.amount != null ? Number(prefill.amount) : null;
    if (prefAmt != null && prefAmt > 0) {
      lumpInp.value = UI.moneyInput(prefAmt);
    } else if (prefill.appointment_id && invCache.length) {
      const hit = invCache.find((r) => isAppointmentRow(r)
        && String(r.appointment_id || r.id) === String(prefill.appointment_id));
      const bal = hit ? Number(hit.balance != null ? hit.balance : (Number(hit.total_amount) - Number(hit.paid_amount))) : 0;
      if (bal > 0) lumpInp.value = UI.moneyInput(bal);
    } else if (prefill.invoice_id && invCache.length) {
      const hit = invCache.find((r) => !isAppointmentRow(r) && String(r.id) === String(prefill.invoice_id));
      const bal = hit ? Number(hit.balance != null ? hit.balance : (Number(hit.total_amount) - Number(hit.paid_amount))) : 0;
      if (bal > 0) lumpInp.value = UI.moneyInput(bal);
    } else if (!lumpInp.value && invCache.length === 1) {
      const bal = Number(invCache[0].balance != null ? invCache[0].balance : (Number(invCache[0].total_amount) - Number(invCache[0].paid_amount)));
      if (bal > 0) lumpInp.value = UI.moneyInput(bal);
    }
    refreshPreview();
    suggestPurpose();
  };

  const loadInvoices = async () => {
    const isCust = typeSel.value !== 'supplier';
    const partyId = isCust ? custSel.value : suppSel.value;
    titleEl.textContent = isCust ? 'Customer invoices (auto-allocate)' : 'Supplier invoices (auto-allocate)';
    if (!partyId) {
      invCache = [];
      listBox.innerHTML = `<div class="text-muted small py-4 text-center">Select a ${isCust ? 'customer' : 'supplier'} first</div>`;
      refreshPreview();
      if (!purposeTouched) {
        autoPurpose = '';
        setVal(purposeSel, '');
        setPurposeHint('');
      }
      return;
    }
    listBox.innerHTML = '<div class="text-muted small py-4 text-center">Loading invoicesâ¦</div>';
    const q = isCust
      ? 'party_type=customer&customer_id=' + encodeURIComponent(partyId)
      : 'party_type=supplier&supplier_id=' + encodeURIComponent(partyId);
    try {
      const rows = UI.rowsFrom(await AppAPI.get('/accounting/payments/outstanding?' + q));
      let fees = [];
      if (isCust) {
        // Booked consultations still to be paid. They are listed with the
        // invoices so the cashier sees the doctor's fee the patient owes.
        try {
          fees = UI.rowsFrom(await AppAPI.get('/clinic/appointment-fees?customer_id=' + encodeURIComponent(partyId)));
        } catch {
          fees = [];
        }
      }
      renderList(rows.concat(fees));
    } catch (err) {
      invCache = [];
      listBox.innerHTML = `<div class="text-danger small py-3 text-center">${UI.esc(err.message || 'Could not load invoices')}</div>`;
      refreshPreview();
    }
  };

  const applyType = (resetParty = true) => {
    const isCust = typeSel.value !== 'supplier';
    custWrap.classList.toggle('d-none', !isCust);
    suppWrap.classList.toggle('d-none', isCust);
    custSel.required = isCust;
    suppSel.required = !isCust;
    hint.className = 'pay-hint ' + (isCust ? 'in' : 'out') + ' mt-2 mb-0';
    hint.innerHTML = isCust
      ? '<i class="bi bi-arrow-down-left-circle"></i> Customer receipt â enter total, invoices allocate automatically'
      : '<i class="bi bi-arrow-up-right-circle"></i> Supplier payment â enter total, invoices allocate automatically';
    if (resetParty) {
      setVal(custSel, '');
      setVal(suppSel, '');
      lumpInp.value = '';
      loadInvoices();
    }
  };

  lumpInp.addEventListener('input', () => refreshPreview());
  el.querySelector('#payAllDue')?.addEventListener('click', () => {
    const due = totalDue();
    if (!(due > 0)) { UI.toast('No outstanding balance', 'warning'); return; }
    lumpInp.value = UI.moneyInput(due);
    refreshPreview();
  });
  el.querySelector('#payClearAmt')?.addEventListener('click', () => {
    lumpInp.value = '';
    refreshPreview();
  });

  typeSel.addEventListener('change', () => applyType(true));
  purposeSel?.addEventListener('change', () => {
    purposeTouched = true;
    autoPurpose = purposeSel.value || '';
    setPurposeHint(purposeSel.value
      ? `<i class="bi bi-check2 me-1"></i>Saving as <strong>${UI.esc(purposeLabelFor(purposeSel.value))}</strong>.`
      : '');
  });
  custSel.addEventListener('change', () => loadInvoices());
  suppSel.addEventListener('change', () => loadInvoices());
  if (window.jQuery) {
    $(custSel).on('select2:select select2:clear', () => loadInvoices());
    $(suppSel).on('select2:select select2:clear', () => loadInvoices());
  }

  const boot = async () => {
    applyType(false);
    if (partyPref === 'customer' && prefill.customer_id) setVal(custSel, prefill.customer_id);
    if (partyPref === 'supplier' && prefill.supplier_id) setVal(suppSel, prefill.supplier_id);
    await loadInvoices();
    lumpInp.focus();
  };
  if (el.classList.contains('show')) boot();
  else el.addEventListener('shown.bs.modal', () => boot(), { once: true });
};

function moneyAccountTypeKey(t) {
  const k = String(t || 'other').toLowerCase();
  return ['cash', 'bank', 'mobile', 'wallet', 'card'].includes(k) ? k : 'other';
}

function moneyTypeBadge(t, labelFn) {
  const k = moneyAccountTypeKey(t);
  return `<span class="status-badge money-type-badge money-type-${k}">${UI.esc(labelFn(t))}</span>`;
}

function moneyPageMark() {
  document.getElementById('page')?.classList.add('money-page');
}

Pages.money = async function (parts) {
  const canManage = ERP.can('accounting.manage') || ERP.canTabAction('money', 'accounts', 'insert');
  const clean = (s) => String(s || '').split('?')[0];
  const viewId = parts[0] === 'view' ? clean(parts[1]) : (parts[0] === 'statement' ? clean(parts[1]) : null);

  const accTabs = [['journals', 'Journals'], ['accounts', 'Chart of accounts'], ['payments', 'Receipts & payments'], ['expenses', 'Expenses'], ['other_receipts', 'Other receipts'], ['money', 'Cash & bank']];
  const moneyTabs = [['accounts', 'Accounts'], ['transfers', 'Transfers']];
  const requestedMoney = clean(parts[0]) === 'transfers' ? 'transfers' : 'accounts';
  if (viewId) {
    if (!ERP.canTab('money', 'accounts')) {
      document.getElementById('page').innerHTML = UI.empty('No access', 'Money accounts are not assigned to this user.');
      return;
    }
    return Pages.moneyStatement(viewId);
  }
  const allowedMoney = ERP.filterTabs('money', moneyTabs);
  if (!allowedMoney.length) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Money account tabs assigned to this account.');
    return;
  }
  if (!allowedMoney.some((t) => t[0] === requestedMoney)) {
    location.hash = allowedMoney[0][0] === 'transfers' ? '#/money/transfers' : '#/money';
    return;
  }
  const tab = requestedMoney;
  const [listRes, xferRes] = await Promise.all([
    AppAPI.get('/money-accounts'),
    tab === 'transfers' ? AppAPI.get('/money-accounts/transfers') : Promise.resolve({ data: { rows: [] } }),
  ]);
  const rows = listRes.data.rows || [];
  const sum = listRes.data.summary || {};
  const xfers = xferRes.data.rows || [];
  const typeIcon = (t) => ({ cash: 'bi-cash-stack', bank: 'bi-bank', mobile: 'bi-phone', wallet: 'bi-wallet2', card: 'bi-credit-card', other: 'bi-safe' }[t] || 'bi-wallet2');
  const typeLabel = (t) => ({ cash: 'Cash', bank: 'Bank', mobile: 'Mobile money', wallet: 'Digital wallet', card: 'Card', other: 'Other' }[t] || t);

  const canCloseCash = ERP.can('cash_closing.view');
  const cashClosingBtn = canCloseCash
    ? `<a class="btn btn-outline-secondary btn-sm" href="#/cashClosing"><i class="bi bi-cash-coin me-1"></i>Cash closing</a>`
    : '';
  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Cash & bank',
      subtitle: 'EVC Plus, Zaad, cash, banks and other wallets â balances in one place',
      actions: canManage ? `
        <button class="btn btn-outline-primary btn-sm" id="btnMoneyXfer" type="button"><i class="bi bi-arrow-left-right me-1"></i>Transfer</button>
        ${cashClosingBtn}
        <a class="btn btn-outline-secondary btn-sm" href="#/reports/cash/money_balances"><i class="bi bi-bar-chart-line me-1"></i>Report</a>
        <button class="btn btn-primary btn-sm" id="btnMoneyNew" type="button"><i class="bi bi-plus-lg me-1"></i>New account</button>` : `
        ${cashClosingBtn}
        <a class="btn btn-outline-secondary btn-sm" href="#/reports/cash/money_balances"><i class="bi bi-bar-chart-line me-1"></i>Report</a>`,
    })}
    ${UI.pills(ERP.filterTabs('accounting', accTabs), 'money', '#/accounting/')}
    <div class="row g-3 mb-3 money-summary report-summary">
      <div class="col-6 col-lg-3 money-stat-total">${UI.stat('All balances', Number(sum.total || 0), 'bi-safe2', 'success', null, Number(sum.total || 0))}</div>
      <div class="col-6 col-lg-3 money-stat-mobile">${UI.stat('Mobile money', Number(sum.mobile || 0), 'bi-phone', 'primary', null, Number(sum.mobile || 0))}</div>
      <div class="col-6 col-lg-3 money-stat-cash">${UI.stat('Cash', Number(sum.cash || 0), 'bi-cash-stack', 'info', null, Number(sum.cash || 0))}</div>
      <div class="col-6 col-lg-3 money-stat-bank">${UI.stat('Bank', Number(sum.bank || 0), 'bi-bank', 'warning', null, Number(sum.bank || 0))}</div>
    </div>
    <div class="money-subnav mb-3">
      ${allowedMoney.map(([k, l]) =>
        `<a class="${tab === k ? 'active' : ''}" href="${k === 'transfers' ? '#/money/transfers' : '#/money'}">${l}</a>`
      ).join('')}
    </div>
    ${tab === 'accounts' ? `
      <div class="money-grid mb-3">${rows.filter((r) => r.is_active == 1).map((r) => `
        <a class="money-card" href="#/money/view/${r.id}">
          <div class="money-card-top">
            <span class="money-ico money-ico-${moneyAccountTypeKey(r.account_type)}"><i class="bi ${typeIcon(r.account_type)}"></i></span>
            ${moneyTypeBadge(r.account_type, typeLabel)}
          </div>
          <div class="money-card-name">${UI.esc(r.name)}</div>
          <div class="money-card-meta">${UI.esc([r.provider, r.account_no].filter(Boolean).join(' Â· ') || r.code)}</div>
          <div class="money-card-meta">${r.opening_date ? '<i class="bi bi-calendar3 me-1"></i>Opening date ' + UI.date(r.opening_date) : 'No opening date â the ledger itself is the opening'}</div>
          <div class="money-card-meta">${r.ledger_from ? `<i class="bi bi-journal-text me-1"></i>Ledger from ${UI.date(r.ledger_from)}` : 'No movements yet'}</div>
          <div class="money-card-gl">${UI.esc([r.gl_code, r.gl_name].filter(Boolean).join(' â ') || 'No GL')}</div>
          <div class="money-card-bal">${UI.moneyCell(r.balance, 'balance')}</div>
        </a>`).join('') || `<div class="card-soft p-4">${UI.empty('No money accounts yet', 'Add EVC Plus, cash, bank or other wallets to track balances.')}</div>`}
      </div>
      <div class="table-shell"><table id="moneyTable" class="table table-hover w-100"></table></div>` : `
      <div class="table-shell"><table id="moneyXferTable" class="table table-hover w-100"></table>      </div>`}`;

  moneyPageMark();

  const refreshMoneyPage = async () => {
    if (!document.querySelector('.money-page')) return;
    const activeTab = document.querySelector('.money-subnav a.active')?.getAttribute('href')?.includes('transfers')
      ? 'transfers' : 'accounts';
    const listRes = await AppAPI.get('/money-accounts');
    const sum = listRes.data.summary || {};
    const rows = listRes.data.rows || [];
    const setStat = (sel, n) => {
      const el = document.querySelector(sel + ' .value');
      if (el) el.innerHTML = UI.moneyCell(n, 'balance');
    };
    setStat('.money-stat-total', Number(sum.total || 0));
    setStat('.money-stat-mobile', Number(sum.mobile || 0));
    setStat('.money-stat-cash', Number(sum.cash || 0));
    setStat('.money-stat-bank', Number(sum.bank || 0));
    document.querySelectorAll('a.money-card[href*="/money/view/"]').forEach((card) => {
      const m = card.getAttribute('href')?.match(/view\/(\d+)/);
      const row = m ? rows.find((r) => String(r.id) === m[1]) : null;
      const bal = card.querySelector('.money-card-bal');
      if (row && bal) bal.innerHTML = UI.moneyCell(row.balance, 'balance');
    });
    if (activeTab === 'accounts' && window.RealtimeSync) {
      RealtimeSync.reloadClientTable('#moneyTable', rows.filter((r) => r.is_active == 1));
    }
    if (activeTab === 'transfers') {
      const xferRes = await AppAPI.get('/money-accounts/transfers');
      if (window.RealtimeSync) {
        RealtimeSync.reloadClientTable('#moneyXferTable', xferRes.data.rows || []);
      }
    }
  };
  if (window.RealtimeSync) {
    RealtimeSync.registerMoney({ refresh: refreshMoneyPage });
  }

  if (tab === 'accounts') {
    DT.client('#moneyTable', {
      buttons: true,
      printTitle: 'Money accounts',
      data: rows,
      columns: [
        { title: 'Code', data: 'code', render: (v) => UI.idLink(v) },
        { title: 'Account', data: 'name', render: (v, _, r) => UI.nameLink('#/money/view/' + r.id, v, 'bi-wallet2') },
        { title: 'Type', data: 'account_type', render: (v) => UI.esc(typeLabel(v)) },
        { title: 'Provider', data: 'provider', render: (v) => UI.esc(v || 'â') },
        { title: 'Number', data: 'account_no', render: (v) => UI.idLink(v) },
        { title: 'GL account', data: 'gl_code', render: (v, _, r) => UI.esc([r.gl_code, r.gl_name].filter(Boolean).join(' â ') || 'â') },
        ...(ERP.isSingleSite() ? [] : [{ title: 'Branch', data: 'branch_name', render: (v) => UI.esc(v || 'â') }]),
        { title: 'Balance', data: 'balance', className: 'text-end', render: (v) => UI.moneyCell(v, 'balance') },
        { title: 'Status', data: 'is_active', render: (v) => DT.statusBadge(v == 1 ? 'active' : 'inactive') },
        canManage ? DT.actionCol((r) => DT.rowActions(r, [
          { act: 'view', title: 'Statement', icon: DT.icon('view'), class: 'btn-outline-primary' },
          { act: 'edit', title: 'Edit', icon: DT.icon('edit') },
        ])) : { title: '', data: null, defaultContent: '', orderable: false },
      ],
      on: {
        view: (row) => { location.hash = '#/money/view/' + row.id; },
        edit: (row) => Pages.moneyForm(row),
      },
    });
  } else {
    DT.client('#moneyXferTable', {
      buttons: true,
      printTitle: 'Account transfers',
      data: xfers,
      columns: [
        { title: 'No', data: 'transfer_no', render: (v) => UI.idLink(v) },
        { title: 'Posted at', data: 'created_at', render: (v, _, r) => UI.dateTime(v || r.transfer_date || '') },
        {
          title: 'From â To',
          data: null,
          render: (_, __, r) => `<span class="money-flow"><span class="money-flow-from">${UI.esc(r.from_name || 'â')}</span><i class="bi bi-arrow-right"></i><span class="money-flow-to">${UI.esc(r.to_name || 'â')}</span></span>`,
        },
        { title: 'Amount', data: 'amount', className: 'text-end', render: (v) => UI.moneyCell(v) },
        { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
        { title: 'Notes', data: 'notes', render: (v) => UI.esc(v || '') },
        canManage ? DT.actionCol((r) => r.status === 'posted'
          ? `<button class="btn btn-sm btn-outline-danger" data-void="${r.id}">Void</button>` : '') : { title: '', data: null, defaultContent: '', orderable: false },
      ],
      drawCallback() {
        document.querySelectorAll('[data-void]').forEach((b) => {
          b.onclick = async () => {
            const ok = await UI.confirmApi({
              title: 'Void this transfer?',
              text: 'Balances on both accounts will be reversed.',
              confirmText: 'Void',
              danger: true,
              success: 'Transfer voided',
              request: () => AppAPI.post('/money-accounts/transfers/' + b.dataset.void + '/void', {}),
            });
            if (ok) ERP.route();
          };
        });
      },
    });
  }

  document.getElementById('btnMoneyNew')?.addEventListener('click', () => Pages.moneyForm());
  document.getElementById('btnMoneyXfer')?.addEventListener('click', () => Pages.moneyTransfer(rows));
};

Pages.moneyForm = async function (row) {
  const [glRes] = await Promise.all([
    AppAPI.get('/lookups/accounts').catch(() => ({ data: { rows: [] } })),
  ]);
  const moneySubs = ['cash', 'bank', 'mobile', 'card', 'wallet'];
  const all = (glRes.data.rows || []).filter((a) => a.account_type === 'asset' && moneySubs.includes(String(a.account_subtype)));
  const parentIds = new Set(all.map((a) => a.parent_id).filter(Boolean).map(String));
  const gl = all.filter((a) => !parentIds.has(String(a.id)))
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
  const branches = ERP.session.branches || [];
  const companyName = ERP.session.company?.name || '';
  const types = [
    { v: 'cash', l: 'Cash' },
    { v: 'bank', l: 'Bank' },
    { v: 'mobile', l: 'Mobile Money' },
    { v: 'card', l: 'Card' },
    { v: 'wallet', l: 'Digital Wallet' },
    { v: 'other', l: 'Other' },
  ];
  const providers = ['EVC Plus', 'Zaad', 'Sahal', 'eDahab', 'Premier Wallet', 'Salaam Bank', 'Dahabshiil', 'Hormuud', 'Somtel', 'Cash', 'Other'];
  const r = row || {};
  const suggestGl = (type, provider, name) => {
    const hay = `${provider || ''} ${name || ''}`.toLowerCase();
    const subMap = { cash: 'cash', bank: 'bank', mobile: 'mobile', card: 'card', wallet: 'wallet', other: 'cash' };
    const sub = subMap[type] || 'cash';
    const codeMap = [
      [/evc/, '1031'],
      [/zaad/, '1032'],
      [/sahal/, '1033'],
    ];
    for (const [re, code] of codeMap) {
      if (re.test(hay)) {
        const hit = gl.find((a) => String(a.code) === code);
        if (hit) return hit.id;
      }
    }
    if (type === 'card') {
      const hit = gl.find((a) => String(a.code) === '1041');
      if (hit) return hit.id;
    }
    if (type === 'wallet') {
      const hit = gl.find((a) => String(a.code) === '1051');
      if (hit) return hit.id;
    }
    const pool = gl.filter((a) => a.account_subtype === sub);
    const named = pool.find((a) => hay && String(a.name).toLowerCase().includes(hay.split(/\s+/)[0]));
    return (named || pool[0] || gl[0] || {}).id;
  };
  const defaultType = r.account_type || 'mobile';
  const defaultGl = r.gl_account_id || suggestGl(defaultType, r.provider, r.name);
  const glOptions = gl.map((a) =>
    `<option value="${a.id}" data-subtype="${UI.esc(a.account_subtype)}" data-sub="${UI.esc(a.account_subtype)}" ${String(a.id) === String(defaultGl) ? 'selected' : ''}>${UI.esc(a.code)} - ${UI.esc(a.name)}</option>`
  ).join('');
  const el = await UI.modalForm(r.id ? 'Edit money account' : 'New money account', `
    <div class="row g-2">
      <div class="col-md-8"><label class="form-label">Account name</label>
        <input name="name" class="form-control" required value="${UI.esc(r.name || '')}" placeholder="e.g. EVC Plus HQ"></div>
      <div class="col-md-4"><label class="form-label">Type</label>
        <select name="account_type" class="form-select lookup-skip">${types.map((t) =>
          `<option value="${t.v}" ${defaultType === t.v ? 'selected' : ''}>${t.l}</option>`).join('')}</select></div>
      <div class="col-md-6"><label class="form-label">Provider</label>
        <input name="provider" class="form-control" list="moneyProviders" value="${UI.esc(r.provider || '')}" placeholder="EVC Plus, Zaad, Sahal, bankâ¦">
        <datalist id="moneyProviders">${providers.map((p) => `<option value="${p}">`).join('')}</datalist></div>
      <div class="col-md-6"><label class="form-label">Phone / account number</label>
        <input name="account_no" class="form-control" value="${UI.esc(r.account_no || '')}" placeholder="61xxxxxxx or bank account"></div>
      <div class="col-md-6"><label class="form-label">Account holder</label>
        <input name="holder_name" class="form-control" value="${UI.esc(r.holder_name || (!r.id ? companyName : ''))}" placeholder="${UI.esc(companyName)}"></div>
      ${ERP.isSingleSite()
        ? `<input type="hidden" name="branch_id" value="${UI.esc(String(r.branch_id || ERP.session.context.branch_id || ''))}">`
        : `<div class="col-md-6"><label class="form-label">Branch</label>
        <select name="branch_id" class="form-select">${UI.selectOptions(branches, 'id', 'name', r.branch_id || ERP.session.context.branch_id)}</select></div>`}
      <div class="col-md-6"><label class="form-label">GL account</label>
        <select name="gl_account_id" class="form-select" data-lookup="gl_account" required>${glOptions}</select>
        <div class="form-text">Ledger this wallet posts to. Must be an asset (Cash, Bank, or Mobile Money) â not revenue or expense.</div></div>
      <div class="col-md-3"><label class="form-label">Status</label>
        <select name="is_active" class="form-select lookup-skip">
          <option value="1" ${r.is_active != 0 ? 'selected' : ''}>Active</option>
          <option value="0" ${r.is_active == 0 ? 'selected' : ''}>Inactive</option>
        </select></div>
      ${r.id ? `<div class="col-md-3"><label class="form-label">Opening balance</label>
        <input name="opening_balance" class="form-control" type="number" min="0" step="0.01" value="${Number(r.opening_balance || 0)}">
        <div class="form-text">Money the wallet already held on the opening date.</div>
      </div><div class="col-md-3"><label class="form-label">Opening date</label>
        <input name="opening_date" class="form-control" type="date" value="${UI.esc(String(r.opening_date || '').slice(0, 10))}">
        <div class="form-text">Day the opening balance counts from (blank = the ledger itself is the opening). Movements dated earlier still move the balance and are listed like any other movement.</div>
      </div>
      <div class="col-12" id="openConfirmWrap" hidden>
        <div class="alert alert-warning py-2 px-3 mb-0">
          <div class="form-check">
            <input class="form-check-input" type="checkbox" name="confirm_opening" id="confirmOpening" value="1">
            <label class="form-check-label fw-semibold" for="confirmOpening">Confirm opening balance correction</label>
          </div>
          <div class="form-text mb-0" id="openConfirmHelp"></div>
        </div>
      </div>` : `<div class="col-md-3"><label class="form-label">Opening balance</label>
        <input name="opening_balance" class="form-control" type="number" min="0" step="0.01" value="0">
      </div><div class="col-md-3"><label class="form-label">Opening date</label>
        <input name="opening_date" class="form-control" type="date" value="">
        <div class="form-text">Leave blank unless the wallet starts with money you already counted â then enter the day that balance counts from. The ledger itself is the opening otherwise.</div>
      </div>`}
      <div class="col-12"><label class="form-label">Notes</label>
        <input name="notes" class="form-control" value="${UI.esc(r.notes || '')}"></div>
    </div>`, async (d, formEl) => {
    const glSel = formEl?.querySelector('[name=gl_account_id]');
    if (glSel) {
      const picked = (window.jQuery && $(glSel).hasClass('select2-hidden-accessible'))
        ? $(glSel).val()
        : glSel.value;
      if (picked != null && picked !== '') d.gl_account_id = Number(picked);
    }
    if (r.id) {
      // A checked box arrives as "1", an unchecked one never reaches FormData: the backend
      // refuses to restate a posted opening balance unless this is explicitly true.
      d.confirm_opening = d.confirm_opening ? true : false;
      await AppAPI.put('/money-accounts/' + r.id, d);
    } else {
      await AppAPI.post('/money-accounts', d);
    }
    UI.toast(r.id ? 'Account updated' : 'Account created');
    ERP.route();
  }, { submitText: r.id ? 'Save changes' : 'Create account', size: 'modal-md' });
  const wireGl = () => {
    if (el.dataset.glWired === '1') return;
    const typeSel = el.querySelector('[name=account_type]');
    const glSel = el.querySelector('[name=gl_account_id]');
    const provInp = el.querySelector('[name=provider]');
    const nameInp = el.querySelector('[name=name]');
    if (!typeSel || !glSel) return;
    el.dataset.glWired = '1';
    const apply = () => {
      const next = suggestGl(typeSel.value, provInp.value, nameInp.value);
      if (!next) return;
      glSel.value = String(next);
      if (window.jQuery && $(glSel).hasClass('select2-hidden-accessible')) {
        $(glSel).val(String(next)).trigger('change');
      }
    };
    typeSel.addEventListener('change', apply);
    provInp.addEventListener('change', apply);
    provInp.addEventListener('input', apply);
    nameInp.addEventListener('change', () => { if (!r.id) apply(); });
  };
  el.addEventListener('shown.bs.modal', wireGl, { once: true });
  if (el.classList.contains('show')) wireGl();

  /**
   * Opening-balance correction: the box stays hidden until the figure really changes, and it
   * tells the user how much money the wallet is missing before its opening date (pre_opening
   * net < 0) so the figure they enter is the one that makes the wallet reconcile.
   */
  const wireOpening = () => {
    if (!r.id || el.dataset.openWired === '1') return;
    const inp = el.querySelector('[name=opening_balance]');
    const box = el.querySelector('[name=confirm_opening]');
    const wrap = el.querySelector('#openConfirmWrap');
    const help = el.querySelector('#openConfirmHelp');
    if (!inp || !box || !wrap || !help) return;
    el.dataset.openWired = '1';
    const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const original = round2(r.opening_balance);
    const pre = r.pre_opening || {};
    const missing = Math.abs(Number(pre.net || 0)) > 0.0001 && Number(pre.net) < 0;
    const suggest = missing ? Math.abs(round2(pre.net)) : 0;
    const money = (v) => UI.money(v);
    const sync = () => {
      const next = Number(inp.value || 0);
      const changed = Math.abs(next - original) > 0.0001;
      wrap.hidden = !changed;
      if (!changed) box.checked = false;
      help.innerHTML = !changed ? '' : `
        Restating a posted figure: <strong>${money(original)}</strong> â <strong>${money(next)}</strong>.
        The difference <strong>${money(next - original)}</strong> is posted to the wallet's GL account
        (against opening equity) so the wallet and its cash account keep agreeing.`;
    };
    inp.addEventListener('input', sync);
    inp.addEventListener('change', sync);
    if (missing) {
      const hint = document.createElement('div');
      hint.className = 'form-text mt-1';
      hint.innerHTML = `This wallet paid out <strong>${money(suggest)}</strong> more than it received before `
        + `its opening date, so its opening balance is still missing. `
        + `<button type="button" class="btn btn-sm btn-outline-primary py-0" id="openSuggest">Use ${money(suggest)}</button>`;
      inp.parentElement.appendChild(hint);
      hint.querySelector('#openSuggest').addEventListener('click', () => {
        inp.value = String(suggest);
        box.checked = true;
        sync();
        wrap.hidden = false;
      });
    }
    sync();
  };
  el.addEventListener('shown.bs.modal', wireOpening, { once: true });
  if (el.classList.contains('show')) wireOpening();
};

Pages.moneyTransfer = async function (accounts) {
  const rows = (accounts || []).filter((a) => a.is_active == 1);
  if (rows.length < 2) return UI.toast('Add at least two money accounts first', 'warning');
  const byId = (id) => rows.find((a) => String(a.id) === String(id));
  const defaultFrom = rows[0];
  const defaultTo = rows.find((a) => String(a.id) !== String(defaultFrom.id)) || rows[1];
  const optionMarkup = (excludeId, selectedId) => rows
    .filter((a) => String(a.id) !== String(excludeId || ''))
    .map((a) => `<option value="${a.id}" data-sub="Remaining ${UI.money(a.balance)}" ${String(a.id) === String(selectedId) ? 'selected' : ''}>${UI.esc(a.name)}</option>`)
    .join('');
  const el = await UI.modalForm('Transfer between accounts', `
    <div class="row g-2">
      <div class="col-12 col-md-5">
        <label class="form-label">From</label>
        <select name="from_account_id" class="form-select" required>${optionMarkup(defaultTo.id, defaultFrom.id)}</select>
        <div class="xfer-bal" id="xferFromBal"></div>
      </div>
      <div class="col-12 col-md-2 xfer-swap-col">
        <span class="form-label d-none d-md-block">&nbsp;</span>
        <button type="button" class="btn btn-outline-secondary xfer-swap-btn" id="xferSwap" title="Swap From and To" aria-label="Swap From and To">
          <i class="bi bi-arrow-left-right" aria-hidden="true"></i>
        </button>
      </div>
      <div class="col-12 col-md-5">
        <label class="form-label">To</label>
        <select name="to_account_id" class="form-select" required>${optionMarkup(defaultFrom.id, defaultTo.id)}</select>
        <div class="xfer-bal" id="xferToBal"></div>
      </div>
      <div class="col-12">
        <label class="form-label">Amount</label>
        <input name="amount" class="form-control" type="number" min="0.01" step="0.01" required>
        <div class="xfer-preview mt-2" id="xferHint" hidden></div>
      </div>
      <div class="col-12">
        <label class="form-label">Notes</label>
        <input name="notes" class="form-control" placeholder="Optional">
      </div>
      <div class="col-12 xfer-stamp"><i class="bi bi-clock"></i> Posted at <span id="xferStampTime"></span> (automatic)</div>
    </div>`, async (d) => {
    const from = byId(d.from_account_id);
    const to = byId(d.to_account_id);
    if (!from || !to) throw new Error('Select both accounts');
    if (String(from.id) === String(to.id)) throw new Error('From and To must be different accounts');
    const amount = Number(d.amount);
    if (!(amount > 0)) throw new Error('Enter a transfer amount');
    if (Number(from.balance) + 1e-9 < amount) {
      throw new Error(`Insufficient remaining balance on ${from.name} (available ${UI.money(from.balance)})`);
    }
    delete d.transfer_date;
    await AppAPI.post('/money-accounts/transfers', d);
    UI.toast('Transfer posted');
    ERP.route();
  }, { submitText: 'Post transfer', size: 'modal-md', dialogClass: 'xfer-modal' });

  el.addEventListener('shown.bs.modal', () => {
    const fromSel = el.querySelector('[name=from_account_id]');
    const toSel = el.querySelector('[name=to_account_id]');
    const amtInp = el.querySelector('[name=amount]');
    const fromBal = el.querySelector('#xferFromBal');
    const toBal = el.querySelector('#xferToBal');
    const hint = el.querySelector('#xferHint');
    const stamp = el.querySelector('#xferStampTime');
    const tick = () => {
      stamp.textContent = new Date().toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
    };
    tick();
    const clock = setInterval(tick, 1000);
    el.addEventListener('hidden.bs.modal', () => clearInterval(clock), { once: true });

    const setOptions = (sel, excludeId, preferredId) => {
      const $sel = window.jQuery ? $(sel) : null;
      const was2 = $sel && $sel.hasClass('select2-hidden-accessible');
      if (was2) $sel.select2('destroy');
      sel.innerHTML = optionMarkup(excludeId, preferredId);
      const ids = [...sel.options].map((o) => o.value);
      const pick = ids.includes(String(preferredId || '')) ? String(preferredId) : (ids[0] || '');
      sel.value = pick;
      if (was2) UI.initSelect2(sel);
      return pick;
    };
    const paint = () => {
      const from = byId(fromSel.value);
      const to = byId(toSel.value);
      const amt = Number(amtInp.value) || 0;
      const remain = from ? Number(from.balance) : 0;
      fromBal.className = 'xfer-bal' + (from && amt > remain + 1e-9 ? ' is-bad' : '');
      fromBal.innerHTML = from
        ? `<span>Remaining</span><strong>${UI.money(from.balance)}</strong>`
        : '';
      toBal.className = 'xfer-bal';
      toBal.innerHTML = to
        ? `<span>Remaining</span><strong>${UI.money(to.balance)}</strong>`
        : '';
      amtInp.max = from ? String(Math.max(0, remain)) : '';
      if (!from || !to) {
        hint.hidden = true;
        return;
      }
      hint.hidden = false;
      if (amt > remain + 1e-9) {
        hint.className = 'xfer-preview mt-2 is-bad';
        hint.textContent = `Amount is more than remaining balance on ${from.name}`;
        return;
      }
      hint.className = 'xfer-preview mt-2';
      if (amt > 0) {
        hint.textContent = `After transfer: ${from.name} ${UI.money(remain - amt)}  â  ${to.name} ${UI.money(Number(to.balance) + amt)}`;
      } else {
        hint.textContent = 'From and To must be different. Amount cannot exceed remaining balance.';
      }
    };
    let lock = false;
    const bind = () => {
      const onFrom = () => {
        if (lock) return;
        lock = true;
        setOptions(toSel, fromSel.value, toSel.value);
        bind();
        lock = false;
        paint();
      };
      const onTo = () => {
        if (lock) return;
        lock = true;
        setOptions(fromSel, toSel.value, fromSel.value);
        bind();
        lock = false;
        paint();
      };
      fromSel.onchange = onFrom;
      toSel.onchange = onTo;
      if (window.jQuery) {
        $(fromSel).off('change.xfer').on('change.xfer', onFrom);
        $(toSel).off('change.xfer').on('change.xfer', onTo);
      }
    };
    bind();
    const swapBtn = el.querySelector('#xferSwap');
    if (swapBtn) {
      swapBtn.addEventListener('click', () => {
        if (lock) return;
        const prevFrom = fromSel.value;
        const prevTo = toSel.value;
        if (!prevFrom || !prevTo || prevFrom === prevTo) return;
        lock = true;
        setOptions(fromSel, prevFrom, prevTo);
        setOptions(toSel, prevTo, prevFrom);
        bind();
        lock = false;
        paint();
      });
    }
    amtInp.addEventListener('input', paint);
    paint();
  }, { once: true });
};

Pages.moneyStatement = async function (id) {
  const q = new URLSearchParams((location.hash.split('?')[1] || ''));
  const from = q.get('from') || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const to = q.get('to') || new Date().toISOString().slice(0, 10);
  const stmtKindFor = (accType) => (['cash', 'bank', 'mobile', 'wallet'].includes(String(accType)) ? String(accType) : 'money');
  const qs = new URLSearchParams({ from, to });
  const res = await AppAPI.get('/money-accounts/' + id + '/statement?' + qs.toString());
  let d = res.data;
  let a = d.account || {};
  const kind = stmtKindFor(a.account_type);
  let stmt = (await AppAPI.get('/statements/' + kind + '?' + new URLSearchParams({ account_id: id, from, to }).toString())).data;
  const canManage = ERP.can('accounting.manage');
  const datePresets = UI.datePresets();
  // Every listed line is money that really moved: voided documents (and their `*_void` reversal
  // rows) never reach the statement, so each row prints its amount in In or Out and the columns
  // add up exactly to Opening + In â Out = Closing.
  const openTxn = async (row) => {
    if (!row) return;
    if ((row.reference_type === 'payment' || row.payment_id) && (row.reference_id || row.payment_id)) {
      const p = (await AppAPI.get('/accounting/payments/' + (row.payment_id || row.reference_id))).data;
      const allocs = p.allocations || row.allocations || [];
      const dir = p.direction === 'out' || p.party_type === 'supplier' ? 'out' : 'in';
      await UI.viewModal(p.payment_no || row.reference_no || 'Payment', `
        <div class="je-sheet money-txn-sheet">
          <div class="je-sheet-head">
            <div>
              <div class="text-muted small">${dir === 'in' ? 'Money in Â· customer payment' : 'Money out Â· supplier payment'}</div>
              <div class="d-flex align-items-center gap-2 flex-wrap">
                <strong class="table-id-link is-static fs-4">${UI.esc(p.payment_no)}</strong>
                ${DT.statusBadge(p.status)} ${DT.typeBadge(p.party_type)} ${DT.typeBadge(dir)}
              </div>
              <div class="mt-2 fs-3 fw-semibold ${dir === 'in' ? 'text-success' : 'text-danger'}">${dir === 'in' ? '+' : 'â'}${UI.money(p.amount)}</div>
            </div>
            <div class="je-sheet-meta">
              <div><span>Date</span><strong>${UI.date(p.payment_date || row.txn_date || '')}</strong></div>
              <div><span>${p.party_type === 'supplier' ? 'Paid to' : 'Received from'}</span><strong>${UI.esc(p.party_name || row.party_name || 'â')}</strong></div>
              <div><span>Into account</span><strong>${UI.esc(a.name || p.money_account_name || 'â')}</strong></div>
              <div><span>Method</span><strong>${UI.esc(p.method_name || row.method_name || 'â')}</strong></div>
            </div>
          </div>
          <h6 class="fw-semibold mb-2">What this amount is made of</h6>
          ${allocs.length ? `<div class="table-responsive"><table class="table table-sm je-lines mb-0">
            <thead><tr><th>Invoice</th><th class="text-end">Invoice total</th><th class="text-end">Allocated here</th><th class="text-end">Invoice paid to date</th></tr></thead>
            <tbody>${allocs.map((al) => `<tr>
              <td>${al.invoice_id
                ? UI.idLink(al.invoice_no, { href: (p.party_type === 'supplier' ? '#/purchases/invoices/' : '#/sales/invoices/') + al.invoice_id })
                : UI.idLink(al.invoice_no)}</td>
              <td class="text-end">${UI.money(al.invoice_total)}</td>
              <td class="text-end">${UI.money(al.amount)}</td>
              <td class="text-end">${UI.money(al.invoice_paid)}</td>
            </tr>`).join('')}</tbody>
            <tfoot><tr>
              <th>Payment total</th>
              <th></th>
              <th class="text-end">${UI.money(p.amount)}</th>
              <th></th>
            </tr></tfoot>
          </table></div>` : `<p class="text-muted mb-0">Unallocated â sitting on ${UI.esc(p.party_name || 'the party')} account.</p>`}
          ${p.notes ? `<p class="small mt-3 mb-0"><span class="text-muted">Notes:</span> ${UI.esc(p.notes)}</p>` : ''}
        </div>`, { size: 'modal-lg' });
      return;
    }
    if (row.reference_type === 'other_receipt' && row.reference_id) {
      const x = (await AppAPI.get('/accounting/other-receipts/' + row.reference_id)).data;
      await UI.viewModal(x.receipt_no || 'Other receipt', `
        <div class="je-sheet">
          <div class="je-sheet-head">
            <div>
              <div class="text-muted small">Other receipt · money in</div>
              <strong class="table-id-link is-static fs-4">${UI.esc(x.receipt_no)}</strong>
              <div class="mt-2 fs-3 fw-semibold text-success">+${UI.money(x.amount)}</div>
            </div>
            <div class="je-sheet-meta">
              <div><span>Date</span><strong>${UI.date(x.receipt_date || row.txn_date || '')}</strong></div>
              <div><span>Credit G/L</span><strong>${UI.esc([x.credit_account_code, x.credit_account_name].filter(Boolean).join(' · ') || '—')}</strong></div>
              <div><span>Wallet</span><strong>${UI.esc(a.name)}</strong></div>
              <div><span>Memo</span><strong>${UI.esc(x.description || '—')}</strong></div>
            </div>
          </div>
        </div>`, { size: 'modal-lg' });
      return;
    }
    if (row.reference_type === 'expense' && row.reference_id) {
      const x = (await AppAPI.get('/accounting/expenses/' + row.reference_id)).data;
      await UI.viewModal(x.expense_no || 'Expense', `
        <div class="je-sheet">
          <div class="je-sheet-head">
            <div>
              <div class="text-muted small">Expense Â· money out</div>
              <strong class="table-id-link is-static fs-4">${UI.esc(x.expense_no)}</strong>
              <div class="mt-2 fs-3 fw-semibold text-danger">â${UI.money(x.amount)}</div>
            </div>
            <div class="je-sheet-meta">
              <div><span>Date</span><strong>${UI.date(x.expense_date || row.txn_date || '')}</strong></div>
              <div><span>Account</span><strong>${UI.esc([x.account_code, x.account_name].filter(Boolean).join(' Â· ') || 'â')}</strong></div>
              <div><span>Paid from</span><strong>${UI.esc(a.name)}</strong></div>
              <div><span>Memo</span><strong>${UI.esc(x.description || 'â')}</strong></div>
            </div>
          </div>
        </div>`, { size: 'modal-lg' });
      return;
    }
    await UI.viewModal(row.reference_no || 'Entry', `
      <div class="je-sheet">
        <div class="je-sheet-head">
          <div>
            <div class="text-muted small">${UI.esc(row.kind_label || row.txn_type || 'Entry')}</div>
            <strong class="fs-4">${UI.esc(row.party_name || row.reference_no || 'Movement')}</strong>
            <div class="mt-2 fs-3 fw-semibold ${Number(row.in_amount) ? 'text-success' : 'text-danger'}">${Number(row.in_amount) ? '+' + UI.money(row.in_amount) : 'â' + UI.money(row.out_amount)}</div>
          </div>
          <div class="je-sheet-meta">
            <div><span>Date</span><strong>${UI.date(row.txn_date || '')}</strong></div>
            <div><span>Reference</span><strong>${UI.esc(row.reference_no || 'â')}</strong></div>
            <div><span>Detail</span><strong>${UI.esc(row.detail || row.memo || 'â')}</strong></div>
            <div><span>Balance after</span><strong>${UI.money(row.running_balance)}</strong></div>
          </div>
        </div>
      </div>`, { size: 'modal-lg' });
  };

  const kpiRow = `<div class="row g-2 money-summary report-summary">
      <div class="col-6 col-lg-3 money-stat-opening">${UI.stat(`Opening Â· before ${UI.date(from)}`, UI.moneyCell(Number(d.opening || 0), 'balance'), 'bi-door-open', 'plain')}</div>
      <div class="col-6 col-lg-3 money-stat-out">${UI.stat('Debit / Out', UI.moneyCell(Number(d.out_total || 0), 'out_total'), 'bi-arrow-up-right', 'plain')}</div>
      <div class="col-6 col-lg-3 money-stat-in">${UI.stat('Credit / In', UI.moneyCell(Number(d.in_total || 0), 'in_total'), 'bi-arrow-down-left', 'plain')}</div>
      <div class="col-6 col-lg-3 money-stat-close">${UI.stat('Closing', UI.moneyCell(Number(d.closing || 0), 'balance'), 'bi-safe2', 'plain')}</div>
    </div>`;
  const filterForm = `<form class="table-filters report-filters align-items-end w-100" id="stmtFilter">
      <div><label class="form-label">Quick range</label>
        <select class="form-select form-select-sm" id="moneyStmtRange">
          <option value="">Customâ¦</option>
          ${datePresets.map((p) => `<option value="${UI.esc(p.id)}">${UI.esc(p.label)}</option>`).join('')}
        </select></div>
      <div><label class="form-label">From</label>
        <input type="date" class="form-control form-control-sm" name="from" value="${UI.esc(from)}"></div>
      <div><label class="form-label">To</label>
        <input type="date" class="form-control form-control-sm" name="to" value="${UI.esc(to)}"></div>
      <div class="d-flex flex-wrap gap-2 align-self-end ms-lg-auto">
        <button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-funnel me-1"></i>Apply</button>
        <button class="btn btn-sm btn-outline-secondary" id="stmtPrint" type="button"><i class="bi bi-printer me-1"></i>Print / PDF</button>
      </div>
    </form>`;
  const openingNote = d.opening_line
    ? ` Wallet opening ${UI.money(d.opening_line.amount)} on ${UI.date(d.opening_line.date)} is listed in the table.`
    : '';
  const walletBal = Number(d.wallet_balance ?? a.balance ?? 0);
  const lastM = d.last_movement_date || '';
  const periodMissHint = (lastM && String(lastM) > String(to) && walletBal > 0.0001)
    ? `<div class="alert alert-warning d-flex align-items-start gap-2 mb-3" role="alert">
        ${UI.alertIcon('warning')}
        <div>
          <strong>Money is in this account (${UI.money(walletBal)})</strong>, but the latest movement is on
          <strong>${UI.date(lastM)}</strong> â outside your selected end date (${UI.date(to)}).
          Widen the <strong>To</strong> date or choose <em>Today</em> / <em>This month</em>.
          <div class="mt-2">
            <a class="btn btn-sm btn-warning" href="#/money/view/${id}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(lastM)}">
              Show through ${UI.date(lastM)}
            </a>
          </div>
        </div>
      </div>`
    : '';

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: a.name || 'Account',
      subtitle: [a.provider, a.account_no, a.gl_code ? `${a.gl_code} ${a.gl_name || ''}`.trim() : null, a.code, walletBal > 0.0001 ? `Balance ${UI.money(walletBal)}` : null].filter(Boolean).join(' Â· '),
      back: '#/money',
      actions: `
        <a class="btn btn-outline-primary btn-sm" href="#/statements/${kind}?account_id=${id}&from=${from}&to=${to}"><i class="bi bi-journal-richtext me-1"></i>Full statement</a>
        ${canManage ? `<button class="btn btn-outline-primary btn-sm" id="stmtEdit" type="button">Edit</button>
        <button class="btn btn-primary btn-sm" id="stmtXfer" type="button">Transfer</button>` : ''}`,
    })}
    ${UI.listFilterPanel({ filters: filterForm, summary: kpiRow })}
    ${periodMissHint}
    <div class="card-soft p-3 mb-3">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <h6 class="mb-0 fw-semibold"><i class="bi bi-journal-text me-1"></i>Account statement</h6>
        <span class="small text-muted">${from} â ${to} Â· ${Number((stmt.summary || {}).count || 0)} line(s)</span>
      </div>
      <div class="table-shell statement-shell money-stmt-shell mb-0">${UI.statementTable(stmt, 'screen')}</div>
      <p class="small text-muted mb-0 mt-2"><i class="bi bi-info-circle me-1"></i>
        Opening ${UI.money(d.opening)} + Credit ${UI.money(d.in_total)} â Debit ${UI.money(d.out_total)} = Closing ${UI.moneyCell(Number(d.closing || 0), 'balance')}.${openingNote}
        Click a line to open the receipt or payment.</p>
    </div>`;
  moneyPageMark();
  const filterEl = document.getElementById('stmtFilter');
  filterEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(filterEl);
    location.hash = `#/money/view/${id}?from=${fd.get('from')}&to=${fd.get('to')}`;
  });
  const rangeSel = document.getElementById('moneyStmtRange');
  if (rangeSel) {
    const hit = datePresets.find((p) => p.from === from && p.to === to);
    rangeSel.value = hit ? hit.id : '';
  }
  rangeSel?.addEventListener('change', (e) => {
    const p = datePresets.find((x) => x.id === e.target.value);
    if (!p || !filterEl) return;
    filterEl.querySelector('[name="from"]').value = p.from;
    filterEl.querySelector('[name="to"]').value = p.to;
    filterEl.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  document.querySelector('.money-stmt-shell')?.addEventListener('click', (e) => {
    const tr = e.target.closest('tbody tr');
    if (!tr || tr.classList.contains('statement-opening') || tr.closest('tfoot')) return;
    const tbody = tr.parentElement;
    const idx = Array.from(tbody.children).indexOf(tr);
    if (idx < 1) return;
    const srow = (stmt.rows || [])[idx - 1];
    const raw = (d.rows || []).find((r) => String(r.id) === String(srow && srow.id));
    if (raw) openTxn(raw);
  });
  const patchMoneyStat = (sel, html) => {
    document.querySelectorAll(sel + ' .value').forEach((el) => { el.innerHTML = html; });
  };
  const refreshMoneyView = async () => {
    if (document.querySelector('.modal.show form')) {
      UI.toast('This account was updated by another user.', 'warning');
      return;
    }
    const res2 = await AppAPI.get('/money-accounts/' + id + '/statement?' + qs.toString());
    d = res2.data;
    a = d.account || a;
    stmt = (await AppAPI.get('/statements/' + kind + '?' + new URLSearchParams({ account_id: id, from, to }).toString())).data;
    patchMoneyStat('.money-stat-opening', UI.moneyCell(Number(d.opening || 0), 'balance'));
    patchMoneyStat('.money-stat-out', UI.moneyCell(Number(d.out_total || 0), 'out_total'));
    patchMoneyStat('.money-stat-in', UI.moneyCell(Number(d.in_total || 0), 'in_total'));
    patchMoneyStat('.money-stat-close', UI.moneyCell(Number(d.closing || 0), 'balance'));
    const shell = document.querySelector('.money-stmt-shell');
    if (shell) shell.innerHTML = UI.statementTable(stmt, 'screen');
  };
  if (window.RealtimeSync) {
    RealtimeSync.registerDetail({
      key: 'detail:money:view:' + id,
      refresh: refreshMoneyView,
    });
  }
  document.getElementById('stmtPrint')?.addEventListener('click', () => {
    UI.printStatement(stmt);
  });
  document.getElementById('stmtEdit')?.addEventListener('click', () => Pages.moneyForm(a));
  document.getElementById('stmtXfer')?.addEventListener('click', async () => {
    const list = (await AppAPI.get('/money-accounts')).data.rows || [];
    Pages.moneyTransfer(list);
  });
};

Pages.reportsLegacy = async function (parts) {
  const type = String(parts[0] || 'sales').split('?')[0];
  const q = new URLSearchParams((location.hash.split('?')[1] || ''));
  const from = q.get('from') || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const to = q.get('to') || new Date().toISOString().slice(0, 10);
  const reports = [
    ['sales', 'Sales', 'cart-check'],
    ['purchases', 'Purchases', 'bag'],
    ['inventory', 'Inventory', 'box-seam'],
    ['stock_movement', 'Stock movement', 'arrow-left-right'],
    ['ar', 'Receivables', 'wallet2'],
    ['ap', 'Payables', 'receipt'],
    ['gl', 'General ledger', 'journal-text'],
    ['trial_balance', 'Trial balance', 'calculator'],
    ['low_stock', 'Low stock', 'exclamation-triangle'],
  ];
  const current = reports.find((r) => r[0] === type) || reports[0];
  const dated = !['inventory', 'ar', 'ap', 'low_stock'].includes(type);
  const extra = dated ? { from, to } : {};
  const csvQs = new URLSearchParams({ export: 'csv', ...extra }).toString();

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Reports',
      subtitle: current[1] + ' Â· filters apply to the table, print and CSV export',
      actions: `<button class="btn btn-outline-secondary btn-sm" id="repPrintAll" type="button"><i class="bi bi-printer me-1"></i>Print</button>
        <a class="btn btn-outline-secondary btn-sm" id="repCsv" href="${AppAPI.base}/reports/${type}?${csvQs}" target="_blank"><i class="bi bi-download me-1"></i>Export CSV</a>`,
    })}
    ${UI.pills(reports.map((r) => [r[0], r[1]]), type, '#/reports/')}
    <div id="repSummary"></div>
    <div class="table-shell">
      ${dated ? `<div class="table-toolbar no-print">
        <div class="table-filters">
          <div><label class="form-label">Date from</label><input type="date" class="form-control form-control-sm" id="repFrom" value="${from}"></div>
          <div><label class="form-label">Date to</label><input type="date" class="form-control form-control-sm" id="repTo" value="${to}"></div>
          <button class="btn btn-sm btn-primary align-self-end" type="button" id="repApply"><i class="bi bi-funnel me-1"></i>Apply filters</button>
          <button class="btn btn-sm btn-outline-secondary align-self-end" type="button" id="repReset">Reset</button>
        </div>
      </div>` : ''}
      <table id="repTable" class="table table-hover align-middle w-100"></table>
    </div>`;

  const first = await AppAPI.get('/reports/' + type + '?' + new URLSearchParams({ per_page: '1', ...extra }).toString());
  const sample = (first.data.rows || [])[0] || {};
  const keys = Object.keys(sample).filter((k) => k !== 'id');
  const sum = first.data.summary;
  if (sum) {
    const cards = {
      sales: [
        { label: 'Total Sales', value: UI.money(sum.total), icon: 'bi-cash-stack' },
        { label: 'Paid', value: UI.money(sum.paid), icon: 'bi-check-circle', tone: 'success' },
        { label: 'Outstanding', value: UI.money(sum.outstanding), icon: 'bi-hourglass', tone: 'warning' },
        { label: 'Discount', value: UI.money(sum.discount), icon: 'bi-percent' },
        { label: 'Tax', value: UI.money(sum.tax), icon: 'bi-receipt' },
        { label: 'COGS', value: UI.money(sum.cogs), icon: 'bi-box-seam' },
        { label: 'Gross Profit', value: UI.money(sum.gross_profit), icon: 'bi-graph-up-arrow', tone: 'success' },
      ],
      purchases: [
        { label: 'Total Purchases', value: UI.money(sum.total), icon: 'bi-bag' },
        { label: 'Paid', value: UI.money(sum.paid), icon: 'bi-check-circle', tone: 'success' },
        { label: 'Outstanding', value: UI.money(sum.outstanding), icon: 'bi-hourglass', tone: 'warning' },
        { label: 'Tax', value: UI.money(sum.tax), icon: 'bi-receipt' },
        { label: 'Discount', value: UI.money(sum.discount), icon: 'bi-percent' },
      ],
      inventory: [
        { label: 'Products', value: UI.qty(sum.products), icon: 'bi-capsule' },
        { label: 'Total Stock', value: UI.qty(sum.stock), icon: 'bi-stack' },
        { label: 'Stock Value', value: UI.money(sum.stock_value), icon: 'bi-currency-dollar' },
      ],
    }[type];
    if (cards) document.getElementById('repSummary').innerHTML = UI.summaryCards(cards);
  }

  const printRow = (row) => UI.printDoc({
    title: current[1],
    subtitle: dated ? `${from} to ${to}` : '',
    fields: keys.map((k) => [UI.humanize(k), UI.cell(k, row[k])]),
  });
  const printAll = async () => {
    const res = await AppAPI.get('/reports/' + type + '?' + new URLSearchParams({ per_page: '5000', ...extra }).toString());
    UI.printDoc({
      title: current[1],
      subtitle: dated ? `${from} to ${to}` : '',
      columns: keys,
      rows: res.data.rows || [],
    });
  };
  const moneyKeys = /amount|balance|debit|credit|price|cost|value|limit|outstanding|subtotal|tax|discount|paid|cogs|total|profit/i;
  const cols = keys.length
    ? keys.map((k) => ({
      title: UI.humanize(k),
      data: k,
      className: moneyKeys.test(k) ? 'num' : '',
      render: (v) => UI.cell(k, v),
    })).concat([DT.printCol()])
    : [{ title: 'Result', data: null, defaultContent: '' }, DT.printCol()];

  DT.server('#repTable', {
    url: '/reports/' + type,
    extra,
    buttons: true,
    printTitle: current[1],
    empty: `<div class="dt-empty"><i class="bi bi-bar-chart"></i><div class="fw-semibold">No rows for this report</div><div>Try another date range or clear filters.</div></div>`,
    columns: cols,
    on: { print: printRow },
  });
  document.getElementById('repPrintAll')?.addEventListener('click', () => UI.withBusy(document.getElementById('repPrintAll'), printAll, { silent: true }).catch(UI.error));
  document.getElementById('repApply')?.addEventListener('click', () => {
    const f = document.getElementById('repFrom')?.value || from;
    const t = document.getElementById('repTo')?.value || to;
    location.hash = `#/reports/${type}?from=${f}&to=${t}`;
  });
  document.getElementById('repReset')?.addEventListener('click', () => {
    location.hash = `#/reports/${type}`;
  });
};

async function paintDatabaseWipePanel() {
  const host = document.getElementById('dbWipePanel');
  if (!host) return;
  let data;
  try {
    data = (await AppAPI.get('/settings/database')).data;
  } catch (e) {
    host.innerHTML = UI.empty('Could not load database tools', UI.formatError(e));
    return;
  }
  try {
  const phrase = data.confirm_phrase || ('TRUNCATE ' + (data.database || ''));
  const groups = data.groups || [];
  const tables = data.tables || [];
  const groupOpts = groups.map((g) =>
    `<option value="${UI.esc(g.key)}">${UI.esc(g.label)} (${g.tables} tables)</option>`
  ).join('');
  const tableOpts = tables.map((t) =>
    `<option value="${UI.esc(t.name)}">${UI.esc(t.name)}${t.rows != null ? ' — ' + UI.qty(t.rows) + ' rows' : ''}${t.group ? ' · ' + UI.esc(t.group) : ''}</option>`
  ).join('');
  host.innerHTML = `
    <div class="alert alert-danger border-danger">
      <div class="fw-semibold"><i class="bi bi-exclamation-octagon me-1"></i>Permanent data wipe</div>
      <p class="mb-2 small">This removes rows from business tables on the connected database
        <strong>${UI.esc(data.database || '')}</strong> (local or online — whichever this server uses).
        This cannot be undone.</p>
      <p class="mb-1 small fw-semibold">Always kept:</p>
      <ul class="mb-0 small ps-3">${(data.preserved || [
        'User #1, roles & permissions',
        'Settings, units, chart of accounts & money accounts',
        'Primary employee (full reset does not remove staff master)',
      ]).map((line) => `<li>${UI.esc(line)}</li>`).join('')}</ul>
    </div>
    <div class="card-soft p-4" style="max-width:920px">
      <div class="row g-3">
        <div class="col-md-4">
          <label class="form-label">Mode</label>
          <select class="form-select" id="dbWipeScope">
            <option value="group">Preset group</option>
            <option value="table">Single table</option>
          </select>
        </div>
        <div class="col-md-8" id="dbWipeTargetGroup">
          <label class="form-label">Group</label>
          <select class="form-select" id="dbWipeGroup">${groupOpts}</select>
        </div>
        <div class="col-md-8 d-none" id="dbWipeTargetTable">
          <label class="form-label">Table</label>
          <select class="form-select" id="dbWipeTable">${tableOpts}</select>
        </div>
      </div>
      <div class="mt-4">
        <label class="form-label">Type to confirm</label>
        <p class="small text-muted mb-1">Enter exactly: <code class="user-select-all">${UI.esc(phrase)}</code></p>
        <input type="text" class="form-control font-monospace" id="dbWipeConfirm" autocomplete="off" spellcheck="false" placeholder="${UI.esc(phrase)}">
      </div>
      <button type="button" class="btn btn-danger mt-3" id="dbWipeRun" disabled>
        <i class="bi bi-trash3"></i> Truncate selected data
      </button>
    </div>
    <div class="card-soft p-3 mt-3" style="max-width:920px">
      <h6 class="mb-2">Tables on this server (${tables.length})</h6>
      <div class="table-responsive" style="max-height:320px">
        <table class="table table-sm table-hover mb-0">
          <thead><tr><th>Table</th><th>Area</th><th class="text-end">Rows</th></tr></thead>
          <tbody>${tables.map((t) => `<tr>
            <td class="font-monospace small">${UI.esc(t.name)}</td>
            <td class="small text-muted">${UI.esc(t.group || '')}</td>
            <td class="text-end">${t.rows != null ? '~' + UI.qty(t.rows) : '—'}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>`;

  const scopeEl = document.getElementById('dbWipeScope');
  const confirmEl = document.getElementById('dbWipeConfirm');
  const runBtn = document.getElementById('dbWipeRun');
  const tgtGroup = document.getElementById('dbWipeTargetGroup');
  const tgtTable = document.getElementById('dbWipeTargetTable');

  const syncMode = () => {
    const isTable = scopeEl.value === 'table';
    tgtGroup.classList.toggle('d-none', isTable);
    tgtTable.classList.toggle('d-none', !isTable);
    syncConfirm();
  };
  const syncConfirm = () => {
    runBtn.disabled = confirmEl.value.trim() !== phrase;
  };
  scopeEl.addEventListener('change', syncMode);
  confirmEl.addEventListener('input', syncConfirm);
  syncMode();

  runBtn.addEventListener('click', async () => {
    const scope = scopeEl.value;
    const target = scope === 'table'
      ? document.getElementById('dbWipeTable').value
      : document.getElementById('dbWipeGroup').value;
    const label = scope === 'table'
      ? target
      : (groups.find((g) => g.key === target)?.label || target);
    const ok = await UI.confirm(
      `Truncate ${scope === 'table' ? 'table' : 'group'} “${label}” on ${data.database}? All matching rows will be deleted permanently.`,
      'Confirm database truncate',
      { confirmText: 'Yes, truncate', danger: true }
    );
    if (!ok) return;
    await UI.withBusy(runBtn, async () => {
      const res = await AppAPI.post('/settings/database/truncate', {
        scope,
        target,
        confirm: confirmEl.value.trim(),
      });
      const d = res.data || {};
      const n = d.count ?? (d.truncated || []).length;
      const failed = d.failed || [];
      if (failed.length) {
        const lines = failed.slice(0, 8).map((f) => `${f.table}: ${f.error || 'failed'}`).join('\n');
        await Swal.fire({
          ...UI.swalBase(),
          title: failed.length && !n ? 'Nothing was cleared' : 'Partial clear',
          text: (res.message || `Cleared ${n} table(s), ${failed.length} failed.`) + '\n\n' + lines + (failed.length > 8 ? '\n…' : ''),
          icon: failed.length && !n ? 'error' : 'warning',
        });
      } else {
        UI.toast(res.message || `Cleared ${n} table(s)`, 'success');
      }
      confirmEl.value = '';
      syncConfirm();
      await paintDatabaseWipePanel();
    }).catch(UI.error);
  });
  } catch (e) {
    host.innerHTML = UI.empty('Could not show database tools', UI.formatError(e));
  }
}

Pages.settings = async function (parts) {
  let requested = parts[0] || 'brand';
  if (requested === 'users') { location.hash = '#/users'; return; }
  if (requested === 'roles' || requested === 'privileges') { location.hash = '#/users/privileges'; return; }
  if (requested === 'system') { location.hash = '#/settings/brand'; return; }
  const allTabs = [['brand', 'Brand'], ['logos', 'Logos'], ['clinic', 'Clinic'], ['catalog', 'Catalog'], ['audit', 'Audit log']]
    .concat(ERP.isSingleSite() ? [] : [['org', 'Organization']]);
  if (ERP.canDatabaseTab?.()) {
    allTabs.push(['database', 'Database']);
  }
  if (requested === 'database' && !ERP.canDatabaseTab?.()) {
    location.hash = '#/settings/audit';
    return;
  }
  const resolved = ERP.resolveTab('settings', allTabs, requested, '#/settings/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'No Settings tabs assigned to this account.');
    return;
  }
  const titles = {
    brand: 'Company profile, login text and email',
    logos: 'Separate logos for sidebar, icon, favicon and invoices',
    clinic: 'Consultation fee and when it is collected',
    org: 'Branches and stores',
    catalog: 'Categories, brands and units',
    audit: 'Activity history',
    database: 'Clear business data (super-admin only)',
  };
  let extra = '';
  const logoCard = (kind, title, help, url) => {
    const src = url ? AppAPI.base + url : '';
    return `<div class="col-md-6 col-xl-3">
      <div class="card-soft brand-asset-card h-100">
        <div class="fw-semibold">${title}</div>
        <div class="small text-muted mb-3">${help}</div>
        <div class="brand-asset-preview">${src
          ? `<img src="${UI.esc(src)}" alt="${UI.esc(title)}">`
          : `<div class="brand-asset-empty"><i class="bi bi-image"></i><span>No image</span></div>`}
        </div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <label class="btn btn-sm btn-outline-primary mb-0">
            <i class="bi bi-upload"></i> Choose image
            <input type="file" class="d-none js-logo-file" data-kind="${kind}" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.ico">
          </label>
          ${src ? `<button type="button" class="btn btn-sm btn-outline-secondary js-logo-remove" data-kind="${kind}"><i class="bi bi-trash"></i> Remove</button>` : ''}
        </div>
        <div class="small text-muted mt-2">PNG, JPG, WebP, SVG or ICO · up to 8 MB upload · saved as a small file for fast loading, print &amp; reports</div>
      </div>
    </div>`;
  };
  if (tab === 'brand' || tab === 'logos') {
    const res = await AppAPI.get('/settings');
    const b = res.data.branding || ERP.branding || {};
    const phones = [b.phone, b.phone_2].filter(Boolean).join(' / ');
    const meta = [b.email, phones, [b.address, b.city].filter(Boolean).join(', ')].filter(Boolean).join(' Â· ');
    if (tab === 'brand') {
      extra = `
        <div class="card-soft p-4 mb-3 brand-profile-card">
          <div class="d-flex gap-3 align-items-start">
            ${b.invoice_logo_url
              ? `<img src="${AppAPI.base}${b.invoice_logo_url}" alt="Invoice logo" class="brand-logo brand-doc-logo">`
              : `<a class="brand-doc-placeholder" href="#/settings/logos" title="Upload invoice / document logo"><i class="bi bi-receipt"></i><span>Invoice logo</span></a>`}
            <div>
              <h2 class="h4 mb-1">${UI.esc(b.system_name || 'Company')}</h2>
              <p class="text-muted mb-0">Register company details and brand assets. Each logo is stored where it belongs â sidebar, browser tab, app icon, and invoices.</p>
              ${meta ? `<div class="small text-muted mt-2"><i class="bi bi-envelope me-1"></i>${UI.esc(meta)}</div>` : ''}
              <a class="btn btn-sm btn-outline-primary mt-3" href="#/settings/logos"><i class="bi bi-images me-1"></i>Manage logos</a>
            </div>
          </div>
        </div>
        <form id="brandForm" class="card-soft p-4" style="max-width:860px">
          <h6 class="mb-3">Company profile</h6>
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">Company name</label><input class="form-control" name="system_name" value="${UI.esc(b.system_name || '')}" required></div>
            <div class="col-md-6"><label class="form-label">Short name</label><input class="form-control" name="system_short_name" value="${UI.esc(b.system_short_name || '')}"></div>
            <div class="col-md-6"><label class="form-label">Legal name</label><input class="form-control" name="legal_name" value="${UI.esc(b.legal_name || '')}"></div>
            <div class="col-md-6"><label class="form-label">Email</label><input class="form-control" name="email" type="email" value="${UI.esc(b.email || '')}"></div>
            <div class="col-md-6"><label class="form-label">Phone</label><input class="form-control" name="phone" value="${UI.esc(b.phone || '')}"></div>
            <div class="col-md-6"><label class="form-label">Other phones</label><input class="form-control" name="phone_2" value="${UI.esc(b.phone_2 || '')}" placeholder="Optional extra numbers"></div>
            <div class="col-md-6"><label class="form-label">City</label><input class="form-control" name="city" value="${UI.esc(b.city || '')}" placeholder="e.g. Mogadishu"></div>
            <div class="col-md-6"><label class="form-label">Country / region</label><input class="form-control" name="country" value="${UI.esc(b.country || '')}" placeholder="e.g. Somalia"></div>
            <div class="col-12"><label class="form-label">Street address</label><textarea class="form-control" name="address" rows="2" placeholder="Street, district, landmark">${UI.esc(b.address || '')}</textarea></div>
            <div class="col-12"><p class="small text-muted mb-0">Invoices and reports print <strong>street address</strong>, then <strong>city, country</strong> (from these fields — not hard-coded).</p></div>
            <div class="col-12"><label class="form-label">Login subtitle</label><input class="form-control" name="login_subtitle" value="${UI.esc(b.login_subtitle || '')}"></div>
            <div class="col-12"><label class="form-label">Login / system footer</label><input class="form-control" name="footer_text" value="${UI.esc(b.footer_text || '')}"></div>
            <div class="col-12"><label class="form-label">Invoice footer</label><input class="form-control" name="invoice_footer" value="${UI.esc(b.invoice_footer || '')}"></div>
          </div>
          <h6 class="mt-4 mb-2">Document reference</h6>
          <p class="small text-muted mb-2">Optional reference on purchase/sales invoices, payments, and related documents.</p>
          <div class="row g-3">
            <div class="col-md-6">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" role="switch" id="docRefEnabled" name="doc_reference_enabled" value="1"${Number(b.doc_reference_enabled ?? ERP.session?.company?.doc_reference_enabled ?? 1) === 1 ? ' checked' : ''}>
                <label class="form-check-label" for="docRefEnabled">Show reference field on documents</label>
              </div>
            </div>
            <div class="col-md-6">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" role="switch" id="docRefRequired" name="doc_reference_required" value="1"${Number(b.doc_reference_required ?? ERP.session?.company?.doc_reference_required ?? 0) === 1 ? ' checked' : ''}>
                <label class="form-check-label" for="docRefRequired">Require reference before save/post</label>
              </div>
            </div>
          </div>
          <h6 class="mt-4 mb-2">Password reset email (SMTP)</h6>
          <p class="small text-muted mb-3">Used to send the forgot-password code. Leave the app password blank to keep the current one.</p>
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">SMTP host</label><input class="form-control" name="smtp_host" value="${UI.esc(b.smtp_host || 'smtp.gmail.com')}"></div>
            <div class="col-md-6"><label class="form-label">SMTP port</label><input class="form-control" name="smtp_port" value="${UI.esc(b.smtp_port || '587')}"></div>
            <div class="col-md-6"><label class="form-label">SMTP user</label><input class="form-control" name="smtp_user" type="email" value="${UI.esc(b.smtp_user || '')}"></div>
            <div class="col-md-6"><label class="form-label">From email</label><input class="form-control" name="smtp_from_email" type="email" value="${UI.esc(b.smtp_from_email || '')}"></div>
            <div class="col-md-6"><label class="form-label">From name</label><input class="form-control" name="smtp_from_name" value="${UI.esc(b.smtp_from_name && !ERP.isLegacyBrand(b.smtp_from_name) ? b.smtp_from_name : (b.system_name || ''))}" placeholder="Uses system name if blank"></div>
            <div class="col-md-6"><label class="form-label">Gmail app password ${b.smtp_pass_set ? '<span class="text-success">(saved)</span>' : ''}</label><input class="form-control" name="smtp_pass" type="password" placeholder="${b.smtp_pass_set ? 'Leave blank to keep current' : '16-character app password'}" autocomplete="new-password"></div>
          </div>
          <button class="btn btn-primary mt-3" type="submit">Save brand</button>
        </form>`;
    } else {
      extra = `
        <div class="mb-3">
          <h6 class="mb-1">Brand assets</h6>
          <p class="text-muted mb-0">Upload a separate file for each use. Leave a slot empty to keep the current file.</p>
        </div>
        <div class="row g-3">
          ${logoCard('main', 'Main / sidebar logo', 'Sidebar &amp; header. Wide logo; auto-resized (~320px wide, lightweight).', b.logo_url)}
          ${logoCard('icon', 'Icon logo', 'Login &amp; collapsed menu. Square; auto-resized (~192px).', b.icon_logo_url)}
          ${logoCard('favicon', 'Favicon', 'Browser tab icon; auto-resized (~64px).', b.favicon_url)}
          ${logoCard('invoice', 'Invoice / document logo', 'All print &amp; PDF layouts (invoices, reports, statements). Auto-resized for sharp print.', b.invoice_logo_url)}
        </div>`;
    }
  } else if (tab === 'clinic') {
    // Two numbers the clinic owns: the general fee, and whether the patient
    // pays it when booking. A doctor's own fee still wins over the general one.
    const res = await AppAPI.get('/clinic/booking-settings');
    const s = res.data || {};
    // Everyone who reads appointments needs the fee; only the tab's "update"
    // right may change it (the API checks settings.manage as well).
    const canEdit = ERP.canTabAction('settings', 'clinic', 'update');
    const ro = canEdit ? '' : ' disabled';
    extra = `<form id="clinicSettingsForm" class="card-soft p-4" style="max-width:760px">
      <h6 class="mb-3"><i class="bi bi-cash-coin me-2"></i>Consultation fee</h6>
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label" for="clinicFee">General consultation fee</label>
          <input id="clinicFee" name="consultation_fee" type="number" step="0.01" min="0"
            class="form-control" value="${UI.moneyInput(s.consultation_fee || 0)}"${ro}>
          <div class="form-text">Charged for a doctor who has no fee of their own. A fee on the doctor's profile wins.</div>
        </div>
        <div class="col-md-6">
          <div class="form-check form-switch mt-4">
            <input class="form-check-input" type="checkbox" id="clinicAdvance" name="booking_advance" ${s.booking_advance ? 'checked' : ''}${ro}>
            <label class="form-check-label" for="clinicAdvance">Collect the fee when the patient books</label>
          </div>
          <div class="form-text">On: the booking form asks where the money is received and posts the receipt with it. Off: the counter can take it later — the appointment is listed in Record payment.</div>
        </div>
      </div>
      ${canEdit
        ? '<button class="btn btn-primary mt-3" type="submit">Save clinic settings</button>'
        : '<div class="small text-muted mt-3">You can read these settings but not change them.</div>'}
    </form>`;
  } else if (tab === 'org') {
    if (ERP.isSingleSite()) { location.hash = '#/settings/brand'; return; }
    await Pages.org(parts.slice(1));
    return;
  } else if (tab === 'catalog') {
    const [cats, brands, units, conv] = await Promise.all([
      AppAPI.get('/categories?per_page=500').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/brands?per_page=500').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/units?per_page=500').catch(() => ({ data: { rows: [] } })),
      AppAPI.get('/unit-conversions').catch(() => ({ data: { rows: [] } })),
    ]);
    const catRows = cats.data?.rows || [];
    const brandRows = brands.data?.rows || [];
    const unitRows = units.data?.rows || [];
    const convRows = conv.data?.rows || [];
    extra = `<div class="row g-3">
      <div class="col-md-4"><h6>Categories</h6>${tableBox(['Code', 'Name'], catRows.map((r) => [r.code, r.name]), { export: false })}${ERP.canTabAction('settings', 'catalog', 'insert') ? '<button class="btn btn-sm btn-outline-primary mt-2" id="nc">Add</button>' : ''}</div>
      <div class="col-md-4"><h6>Brands</h6>${tableBox(['Code', 'Name'], brandRows.map((r) => [r.code, r.name]), { export: false })}${ERP.canTabAction('settings', 'catalog', 'insert') ? '<button class="btn btn-sm btn-outline-primary mt-2" id="nb">Add</button>' : ''}</div>
      <div class="col-md-4"><h6>Units</h6>${tableBox(['Code', 'Name'], unitRows.map((r) => [r.code, r.name]), { export: false })}
        <div class="small text-muted mt-2">Conversions</div>
        ${convRows.length
          ? convRows.map((c) => `<div>${UI.esc(c.from_name)} â ${UI.esc(c.to_name)} Ã ${c.factor}</div>`).join('')
          : '<div class="text-muted small">None defined</div>'}
      </div></div>`;
  }

  if (tab === 'database' && ERP.canDatabaseWipe?.()) {
    extra = UI.loading();
  }

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Settings',
      subtitle: titles[tab],
      actions: '',
    })}
    ${UI.pills(tabs, tab, '#/settings/')}
    ${tab === 'audit' ? '<div class="table-shell"><table id="setTable" class="table table-hover align-middle w-100"></table></div>' : ''}
    ${tab === 'database' ? '<div id="dbWipePanel">' + extra + '</div>' : extra}`;

  if (tab === 'database' && ERP.canDatabaseWipe?.()) {
    await paintDatabaseWipePanel();
  }

  if (tab === 'audit') {
    DT.server('#setTable', {
      url: '/audit-logs',
      buttons: true,
      searchPlaceholder: 'Search user, action, entityâ¦',
      empty: `<div class="dt-empty"><i class="bi bi-clock-history"></i><div class="fw-semibold">No audit activity</div><div>Changes will appear here as users work.</div></div>`,
      columns: [
        { title: 'When', data: 'created_at' },
        { title: 'User', data: 'user_name', render: (v, _, a) => UI.esc(v || a.full_name || a.username || 'System') },
        { title: 'Action', data: 'action', render: (v) => DT.statusBadge(v) },
        { title: 'Entity type', data: 'entity_label', render: (v) => UI.esc(v || '') },
        { title: 'Entity ID', data: 'entity_id', render: (v, _, a) => v ? UI.entityLink(a.entity_type, v, '#' + v) : '<span class="text-muted">â</span>' },
        { title: 'Reference', data: 'reference', render: (v, _, a) => v ? UI.entityLink(a.entity_type, a.entity_id, v) : '<span class="text-muted">â</span>' },
        { title: 'Description', data: 'description', render: (v) => UI.esc(v || '') },
        { title: 'IP address', data: 'ip_address', render: (v) => UI.esc(v || '') },
        DT.actionCol((a) => DT.rowActions(a, [
          { act: 'view', title: 'View details', icon: 'bi-eye', class: 'btn-outline-primary' },
        ])),
      ],
      on: {
        async view(row) {
          const a = (await AppAPI.get('/audit-logs/' + row.id)).data;
          const diffs = (a.changed_fields || []).map((f) =>
            `<dt>${UI.esc(UI.humanize(f.field))}</dt><dd><span class="text-muted">${UI.esc(f.old ?? 'â')}</span> â <strong>${UI.esc(f.new ?? 'â')}</strong></dd>`
          ).join('');
          await UI.viewModal('Audit details', `
            <div class="row g-2">
              <div class="col-md-6"><div class="text-muted small">User</div><div class="fw-semibold">${UI.esc(a.user_name)}</div></div>
              <div class="col-md-6"><div class="text-muted small">Action</div><div>${DT.statusBadge(a.action)}</div></div>
              <div class="col-md-6"><div class="text-muted small">Entity</div><div class="fw-semibold">${UI.esc(a.entity_label)}</div></div>
              <div class="col-md-6"><div class="text-muted small">Record</div><div>${a.entity_id ? UI.entityLink(a.entity_type, a.entity_id, a.reference || ('#' + a.entity_id)) : '<span class="text-muted">â</span>'}</div></div>
              <div class="col-md-6"><div class="text-muted small">Date & time</div><div>${UI.dateTime(a.created_at)}</div></div>
              <div class="col-md-6"><div class="text-muted small">IP address</div><div>${UI.esc(a.ip_address || 'â')}</div></div>
              <div class="col-12"><div class="text-muted small">Description</div><div>${UI.esc(a.description || '')}</div></div>
              ${diffs ? `<div class="col-12"><h6 class="mt-2">Changed fields</h6><dl class="audit-diff">${diffs}</dl></div>` : ''}
              <div class="col-md-6"><h6>Old data</h6>${UI.prettyJson(a.old_data || a.old_values)}</div>
              <div class="col-md-6"><h6>New data</h6>${UI.prettyJson(a.new_data || a.new_values)}</div>
            </div>`, { size: 'modal-lg' });
        },
      },
    });
  }

  const brandForm = document.getElementById('brandForm');
  if (brandForm) {
    brandForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = e.target.querySelector('[type=submit]');
      await UI.withBusy(btn, async () => {
        const body = Object.fromEntries(fd.entries());
        body.doc_reference_enabled = brandForm.querySelector('#docRefEnabled')?.checked ? '1' : '0';
        body.doc_reference_required = brandForm.querySelector('#docRefRequired')?.checked ? '1' : '0';
        const res = await AppAPI.put('/settings/branding', body);
        ERP.branding = res.data;
        if (ERP.session?.company) {
          ERP.session.company.doc_reference_enabled = Number(res.data.doc_reference_enabled ?? body.doc_reference_enabled);
          ERP.session.company.doc_reference_required = Number(res.data.doc_reference_required ?? body.doc_reference_required);
          ['address', 'city', 'country', 'legal_name', 'email', 'phone'].forEach((k) => {
            if (res.data[k] != null) ERP.session.company[k] = res.data[k];
          });
          if (res.data.system_name) ERP.session.company.name = res.data.system_name;
        }
        ERP.applyBranding();
        const nameEl = document.querySelector('.brand-text');
        if (nameEl) nameEl.textContent = ERP.brandShort();
        UI.toast('Brand saved');
      });
    };
  }
  const clinicForm = document.getElementById('clinicSettingsForm');
  if (clinicForm) {
    clinicForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fee = Number(clinicForm.querySelector('#clinicFee')?.value || 0);
      const advance = !!clinicForm.querySelector('#clinicAdvance')?.checked;
      try {
        await AppAPI.put('/clinic/booking-settings', {
          consultation_fee: fee,
          booking_advance: advance ? 1 : 0,
        });
        UI.toast('Clinic settings saved');
      } catch (err) {
        UI.error(err);
      }
    });
  }

  document.querySelectorAll('.js-logo-file').forEach((input) => {
    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const kind = e.target.dataset.kind || 'main';
      const data = new FormData();
      data.append('logo', file);
      data.append('kind', kind);
      const label = e.target.closest('label');
      const prev = label ? label.innerHTML : '';
      if (label) {
        label.classList.add('disabled');
        label.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> Uploading`;
      }
      try {
        const res = await AppAPI.upload('/settings/logo', data);
        ERP.branding = res.data;
        ERP.applyBranding();
        UI.toast('Logo updated');
        ERP.route();
      } catch (err) {
        UI.error(err);
        if (label) {
          label.classList.remove('disabled');
          label.innerHTML = prev;
          const again = label.querySelector('.js-logo-file');
          if (again) again.onchange = input.onchange;
        }
      }
    };
  });
  document.querySelectorAll('.js-logo-remove').forEach((btn) => {
    btn.onclick = async () => {
      const kind = btn.dataset.kind || 'main';
      if (!await UI.confirm('Remove this logo?', 'Remove logo', { confirmText: 'Remove', danger: true })) return;
      await UI.withBusy(btn, async () => {
        const res = await AppAPI.del('/settings/logo/' + kind);
        ERP.branding = res.data;
        ERP.applyBranding();
        UI.toast('Logo removed');
        ERP.route();
      });
    };
  });
  document.getElementById('nc')?.addEventListener('click', () => UI.modalForm('Category', `<input name="name" class="form-control mb-2" placeholder="Name" required>`, async (d) => { await AppAPI.post('/categories', d); UI.toast('Saved'); ERP.route(); }, { size: 'erp-modal-sm' }));
  document.getElementById('nb')?.addEventListener('click', () => UI.modalForm('Brand', `<input name="name" class="form-control mb-2" placeholder="Name" required>`, async (d) => { await AppAPI.post('/brands', d); UI.toast('Saved'); ERP.route(); }, { size: 'erp-modal-sm' }));
};

Pages.org = async function (parts) {
  if (ERP.isSingleSite()) { location.hash = '#/settings/brand'; return; }
  const requested = parts[0] === 'stores' ? 'stores' : 'branches';
  const canBr = ERP.canOrgPart('branches');
  const canLoc = ERP.canOrgPart('stores');
  if (requested === 'stores' && !canLoc && canBr) { location.hash = '#/settings/org'; return; }
  if (requested === 'branches' && !canBr && canLoc) { location.hash = '#/settings/org/stores'; return; }
  if (!canBr && !canLoc) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'Branches and stores are not assigned to this account.');
    return;
  }
  const sub = requested === 'stores' && canLoc ? 'stores' : 'branches';
  const canManageBr = ERP.can('branches.manage') || ERP.can('settings.manage');
  const canManageLoc = ERP.can('locations.manage') || ERP.can('settings.manage');
  const locTypes = { store: 'Store', warehouse: 'Warehouse', pos: 'POS', bin: 'Bin' };
  const [brRes, locRes] = await Promise.all([
    AppAPI.get('/branches?per_page=250'),
    AppAPI.get('/locations?all=1&per_page=250'),
  ]);
  const branches = brRes.data.rows || [];
  const stores = locRes.data.rows || [];
  const newBtn = sub === 'stores'
    ? (canManageLoc ? '<button class="btn btn-primary btn-sm" id="btnOrgNew" type="button"><i class="bi bi-plus-lg me-1"></i>New store</button>' : '')
    : (canManageBr ? '<button class="btn btn-primary btn-sm" id="btnOrgNew" type="button"><i class="bi bi-plus-lg me-1"></i>New branch</button>' : '');
  const orgSubs = [];
  if (canBr) orgSubs.push(`<a class="${sub === 'branches' ? 'active' : ''}" href="#/settings/org">Branches</a>`);
  if (canLoc) orgSubs.push(`<a class="${sub === 'stores' ? 'active' : ''}" href="#/settings/org/stores">Stores / locations</a>`);

  document.getElementById('page').innerHTML = `
    ${UI.pageHead({
      title: 'Settings',
      subtitle: sub === 'stores' ? 'Stores and warehouses for each branch' : 'Company branches',
      actions: newBtn,
    })}
    ${UI.pills(ERP.filterTabs('settings', [['brand', 'Brand'], ['logos', 'Logos'], ['org', 'Organization'], ['catalog', 'Catalog'], ['audit', 'Audit log']]), 'org', '#/settings/')}
    <div class="money-subnav mb-3">${orgSubs.join('')}</div>
    <div class="table-shell"><table id="orgTable" class="table table-hover w-100"></table></div>`;

  const actionsFor = (row, kind) => {
    if ((kind === 'branch' && !canManageBr) || (kind === 'store' && !canManageLoc)) {
      return [{ act: 'view', title: 'View', icon: DT.icon('view'), class: 'btn-outline-primary' }];
    }
    const active = row.is_active == 1;
    return [
      { act: 'view', title: 'View', icon: DT.icon('view'), class: 'btn-outline-primary' },
      { act: 'edit', title: 'Edit', icon: DT.icon('edit') },
      {
        act: 'toggle',
        title: active ? 'Set inactive' : 'Set active',
        icon: active ? 'bi-pause-circle' : 'bi-play-circle',
        class: active ? 'btn-outline-warning' : 'btn-outline-success',
      },
      { act: 'delete', title: 'Delete', icon: DT.icon('delete'), class: 'btn-outline-danger' },
    ];
  };

  if (sub === 'branches') {
    DT.client('#orgTable', {
      buttons: true,
      printTitle: 'Branches',
      data: branches,
      columns: [
        { title: 'Code', data: 'code', render: (v) => UI.esc(v) },
        { title: 'Name', data: 'name', render: (v) => UI.esc(v) },
        { title: 'City', data: 'city', render: (v) => UI.esc(v || 'â') },
        { title: 'Phone', data: 'phone', render: (v) => UI.esc(v || 'â') },
        { title: 'Head office', data: 'is_head_office', render: (v) => (v == 1 ? UI.badge('yes') : 'â') },
        { title: 'Status', data: 'is_active', render: (v) => UI.badge(v == 1 ? 'active' : 'inactive') },
        DT.actionCol((r) => DT.rowActions(r, actionsFor(r, 'branch'))),
      ],
      on: {
        view: (row) => Pages.orgViewBranch(row, stores),
        edit: (row) => Pages.orgBranchForm(row),
        toggle: (row) => Pages.orgToggle('branches', row),
        delete: (row) => Pages.orgDelete('branches', row, 'Delete this branch? Stores must be removed first.'),
      },
    });
  } else {
    DT.client('#orgTable', {
      buttons: true,
      printTitle: 'Stores / locations',
      data: stores,
      columns: [
        { title: 'Code', data: 'code', render: (v) => UI.esc(v) },
        { title: 'Name', data: 'name', render: (v) => UI.esc(v) },
        { title: 'Branch', data: 'branch_name', render: (v, _, r) => UI.esc(v || r.branch_code || 'â') },
        { title: 'Type', data: 'location_type', render: (v) => UI.esc(locTypes[v] || v || 'â') },
        { title: 'Default', data: 'is_default', render: (v) => (v == 1 ? UI.badge('yes') : 'â') },
        { title: 'Status', data: 'is_active', render: (v) => UI.badge(v == 1 ? 'active' : 'inactive') },
        DT.actionCol((r) => DT.rowActions(r, actionsFor(r, 'store'))),
      ],
      on: {
        view: (row) => Pages.orgViewStore(row, locTypes),
        edit: (row) => Pages.orgStoreForm(row, branches),
        toggle: (row) => Pages.orgToggle('locations', row),
        delete: (row) => Pages.orgDelete('locations', row, 'Delete this store?'),
      },
    });
  }
  document.getElementById('btnOrgNew')?.addEventListener('click', () => {
    if (sub === 'stores') Pages.orgStoreForm(null, branches);
    else Pages.orgBranchForm();
  });
};

Pages.orgReload = async function () {
  const me = await AppAPI.get('/auth/me');
  ERP.onAuth(me.data);
};

Pages.orgToggle = async function (entity, row) {
  const next = row.is_active == 1 ? 0 : 1;
  const ok = await UI.confirm(
    next ? 'Set this record active?' : 'Set this record inactive? It will hide from the branch/store picker.',
    next ? 'Set active' : 'Set inactive',
    { confirmText: next ? 'Activate' : 'Deactivate', danger: !next }
  );
  if (!ok) return;
  await AppAPI.put('/' + entity + '/' + row.id, { is_active: next });
  UI.toast(next ? 'Activated' : 'Deactivated');
  await Pages.orgReload();
};

Pages.orgDelete = async function (entity, row, text) {
  const ok = await UI.confirmApi({
    title: 'Delete ' + row.name + '?',
    text: text + ' If it already has documents, deactivate it instead.',
    confirmText: 'Delete',
    danger: true,
    success: 'Deleted',
    request: () => AppAPI.del('/' + entity + '/' + row.id),
  });
  if (ok) await Pages.orgReload();
};

Pages.orgViewBranch = async function (row, stores) {
  const mine = (stores || []).filter((s) => String(s.branch_id) === String(row.id));
  await UI.viewModal(row.name, `
    <div class="row g-3">
      <div class="col-md-6"><div class="text-muted">Code</div><div class="fw-semibold">${UI.esc(row.code)}</div></div>
      <div class="col-md-6"><div class="text-muted">Status</div><div>${UI.badge(row.is_active == 1 ? 'active' : 'inactive')}</div></div>
      <div class="col-md-6"><div class="text-muted">City</div><div>${UI.esc(row.city || 'â')}</div></div>
      <div class="col-md-6"><div class="text-muted">Phone</div><div>${UI.esc(row.phone || 'â')}</div></div>
      <div class="col-md-6"><div class="text-muted">Email</div><div>${UI.esc(row.email || 'â')}</div></div>
      <div class="col-md-6"><div class="text-muted">Head office</div><div>${row.is_head_office == 1 ? 'Yes' : 'No'}</div></div>
      <div class="col-12"><div class="text-muted">Address</div><div>${UI.esc(row.address || 'â')}</div></div>
      <div class="col-12"><h6 class="mt-2">Stores</h6>${
        mine.length
          ? `<ul class="mb-0">${mine.map((s) => `<li>${UI.esc(s.code)} â ${UI.esc(s.name)} (${UI.esc(s.location_type)})</li>`).join('')}</ul>`
          : '<div class="text-muted">No stores on this branch yet.</div>'
      }</div>
    </div>`);
};

Pages.orgViewStore = async function (row, locTypes) {
  await UI.viewModal(row.name, `
    <div class="row g-3">
      <div class="col-md-6"><div class="text-muted">Code</div><div class="fw-semibold">${UI.esc(row.code)}</div></div>
      <div class="col-md-6"><div class="text-muted">Status</div><div>${UI.badge(row.is_active == 1 ? 'active' : 'inactive')}</div></div>
      <div class="col-md-6"><div class="text-muted">Branch</div><div>${UI.esc(row.branch_name || row.branch_code || 'â')}</div></div>
      <div class="col-md-6"><div class="text-muted">Type</div><div>${UI.esc((locTypes || {})[row.location_type] || row.location_type)}</div></div>
      <div class="col-md-6"><div class="text-muted">Default store</div><div>${row.is_default == 1 ? 'Yes' : 'No'}</div></div>
      <div class="col-12"><div class="text-muted">Address</div><div>${UI.esc(row.address || 'â')}</div></div>
    </div>`);
};

Pages.orgBranchForm = async function (row) {
  const r = row || {};
  await UI.modalForm(r.id ? 'Edit branch' : 'New branch', `
    <div class="row g-2">
      <div class="col-md-8"><label class="form-label">Name</label>
        <input name="name" class="form-control" required value="${UI.esc(r.name || '')}" placeholder="e.g. Hargeisa Branch"></div>
      <div class="col-md-4"><label class="form-label">Code</label>
        <input name="code" class="form-control" value="${UI.esc(r.code || '')}" placeholder="Auto if blank"></div>
      <div class="col-md-6"><label class="form-label">City</label>
        <input name="city" class="form-control" value="${UI.esc(r.city || '')}"></div>
      <div class="col-md-6"><label class="form-label">Phone</label>
        <input name="phone" class="form-control" value="${UI.esc(r.phone || '')}"></div>
      <div class="col-md-6"><label class="form-label">Email</label>
        <input name="email" class="form-control" type="email" value="${UI.esc(r.email || '')}"></div>
      <div class="col-md-3"><label class="form-label">Head office</label>
        <select name="is_head_office" class="form-select lookup-skip">
          <option value="0" ${r.is_head_office != 1 ? 'selected' : ''}>No</option>
          <option value="1" ${r.is_head_office == 1 ? 'selected' : ''}>Yes</option>
        </select></div>
      <div class="col-md-3"><label class="form-label">Status</label>
        <select name="is_active" class="form-select lookup-skip">
          <option value="1" ${r.is_active != 0 ? 'selected' : ''}>Active</option>
          <option value="0" ${r.is_active == 0 ? 'selected' : ''}>Inactive</option>
        </select></div>
      <div class="col-12"><label class="form-label">Address</label>
        <textarea name="address" class="form-control" rows="2">${UI.esc(r.address || '')}</textarea></div>
    </div>`, async (d) => {
    if (r.id) await AppAPI.put('/branches/' + r.id, d);
    else await AppAPI.post('/branches', d);
    UI.toast(r.id ? 'Branch updated' : 'Branch created');
    await Pages.orgReload();
  }, { submitText: r.id ? 'Save changes' : 'Create branch', size: 'modal-md' });
};

Pages.orgStoreForm = async function (row, branches) {
  const r = row || {};
  const types = [['store', 'Store'], ['warehouse', 'Warehouse'], ['pos', 'POS'], ['bin', 'Bin']];
  const list = branches || ERP.session.branches || [];
  await UI.modalForm(r.id ? 'Edit store' : 'New store', `
    <div class="row g-2">
      <div class="col-md-8"><label class="form-label">Name</label>
        <input name="name" class="form-control" required value="${UI.esc(r.name || '')}" placeholder="e.g. Main Warehouse"></div>
      <div class="col-md-4"><label class="form-label">Code</label>
        <input name="code" class="form-control" value="${UI.esc(r.code || '')}" placeholder="Auto if blank"></div>
      <div class="col-md-6"><label class="form-label">Branch</label>
        <select name="branch_id" class="form-select" required>${UI.selectOptions(list, 'id', 'name', r.branch_id || ERP.session.context.branch_id)}</select></div>
      <div class="col-md-6"><label class="form-label">Type</label>
        <select name="location_type" class="form-select lookup-skip">${types.map(([v, l]) =>
          `<option value="${v}" ${String(r.location_type || 'store') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="col-md-6"><label class="form-label">Default store for branch</label>
        <select name="is_default" class="form-select lookup-skip">
          <option value="0" ${r.is_default != 1 ? 'selected' : ''}>No</option>
          <option value="1" ${r.is_default == 1 ? 'selected' : ''}>Yes</option>
        </select></div>
      <div class="col-md-6"><label class="form-label">Status</label>
        <select name="is_active" class="form-select lookup-skip">
          <option value="1" ${r.is_active != 0 ? 'selected' : ''}>Active</option>
          <option value="0" ${r.is_active == 0 ? 'selected' : ''}>Inactive</option>
        </select></div>
      <div class="col-12"><label class="form-label">Address</label>
        <textarea name="address" class="form-control" rows="2">${UI.esc(r.address || '')}</textarea></div>
    </div>`, async (d) => {
    if (r.id) await AppAPI.put('/locations/' + r.id, d);
    else await AppAPI.post('/locations', d);
    UI.toast(r.id ? 'Store updated' : 'Store created');
    await Pages.orgReload();
  }, { submitText: r.id ? 'Save changes' : 'Create store', size: 'modal-md' });
};

/** Daily Cash Closing GÇö open session, count drawer, close with variance */
Pages.cashClosing = async function () {
  if (!ERP.can('cash_closing.view')) {
    document.getElementById('page').innerHTML = UI.empty('No access', 'Cash closing permission is required.');
    return;
  }

  const moneyFmt = (n) => UI.money(n);
  const [curRes, listRes, suggestRes] = await Promise.all([
    AppAPI.get('/cash-sessions/current'),
    AppAPI.get('/cash-sessions', { status: '', from: '', to: '' }),
    AppAPI.get('/cash-sessions/suggest-opening').catch(() => ({ data: null })),
  ]);
  let session = curRes.data?.session || null;
  const rows = listRes.data?.rows || [];
  const suggest = suggestRes.data || null;

  const paint = async () => {
    if (session?.id) {
      try {
        session = (await AppAPI.get('/cash-sessions/' + session.id + '/preview')).data;
      } catch (_) { /* keep */ }
    }
    const open = session && session.status === 'open';
    const bd = (session && (session.breakdown || session.preview?.breakdown)) || {};
    const expected = open
      ? (session.preview?.expected_cash ?? session.expected_amount)
      : session?.expected_amount;
    const opening = session?.opening_amount ?? suggest?.suggested_opening ?? 0;

    document.getElementById('page').innerHTML = `
      ${UI.pageHead({
        title: 'Daily Cash Closing',
        subtitle: 'Opening → cash in/out → expected vs counted → variance',
        back: '#/money',
        actions: open
          ? `<button class="btn btn-primary btn-sm" id="ccClose"><i class="bi bi-lock"></i> Close cash</button>`
          : `<button class="btn btn-primary btn-sm" id="ccOpen"><i class="bi bi-unlock"></i> Open session</button>`,
      })}
      <div class="row g-3 mb-3">
        <div class="col-lg-7">
          <div class="card-soft p-3 h-100">
            ${open ? `
              <div class="d-flex flex-wrap gap-2 align-items-center mb-3">
                <span class="badge text-bg-success">OPEN</span>
                <strong>${UI.esc(session.session_no)}</strong>
                <span class="text-muted small">${UI.esc(session.cashier_name || session.cashier_username || '')}</span>
                <span class="text-muted small">-+ ${UI.esc(session.branch_name || '')}</span>
                <span class="text-muted small">-+ ${UI.esc(session.money_account_name || 'Cash')}</span>
              </div>
              <div class="table-shell"><table class="table table-sm mb-0">
                <tbody>
                  <tr><td>Opening cash</td><td class="text-end fw-semibold">${moneyFmt(session.opening_amount)}</td></tr>
                  <tr class="table-light"><td colspan="2" class="small text-muted">Cash in</td></tr>
                  <tr><td class="ps-3">Cash sales</td><td class="text-end">${moneyFmt(bd.cash_sales)}</td></tr>
                  <tr><td class="ps-3">Patient payments</td><td class="text-end">${moneyFmt(bd.customer_payments)}</td></tr>
                  <tr><td class="ps-3">Transfers in</td><td class="text-end">${moneyFmt(bd.transfers_in)}</td></tr>
                  <tr><td class="ps-3">Other cash in</td><td class="text-end">${moneyFmt(bd.other_cash_in)}</td></tr>
                  <tr><td>Total cash in</td><td class="text-end fw-semibold text-success">${moneyFmt(session.cash_in_total)}</td></tr>
                  <tr class="table-light"><td colspan="2" class="small text-muted">Cash out</td></tr>
                  <tr><td class="ps-3">Expenses</td><td class="text-end">${moneyFmt(bd.expenses)}</td></tr>
                  <tr><td class="ps-3">Refunds</td><td class="text-end">${moneyFmt(bd.refunds)}</td></tr>
                  <tr><td class="ps-3">Supplier payments</td><td class="text-end">${moneyFmt(bd.supplier_payments)}</td></tr>
                  <tr><td class="ps-3">Transfers out</td><td class="text-end">${moneyFmt(bd.transfers_out)}</td></tr>
                  <tr><td class="ps-3">Other cash out</td><td class="text-end">${moneyFmt(bd.other_cash_out)}</td></tr>
                  <tr><td>Total cash out</td><td class="text-end fw-semibold text-danger">${moneyFmt(session.cash_out_total)}</td></tr>
                  <tr class="table-primary"><td>Expected cash</td><td class="text-end fw-bold">${moneyFmt(expected)}</td></tr>
                </tbody>
              </table></div>
              <p class="small text-muted mt-2 mb-0">Expected = Opening + Cash in GêÆ Cash out (from Cash on Hand wallet while session is open). EVC / Zaad / Bank are separate money accounts.</p>
            ` : `
              <h6 class="mb-2">No open session</h6>
              <p class="text-muted mb-3">Open a cash session to track today's drawer. Opening defaults to yesterday's closing (or Cash on Hand balance).</p>
              ${suggest ? `
                <div class="border rounded p-3 bg-light">
                  <div class="small text-muted">Suggested opening</div>
                  <div class="fs-4 fw-semibold">${moneyFmt(suggest.suggested_opening)}</div>
                  <div class="small mt-1">${UI.esc(suggest.money_account?.name || 'Cash')} -+ ${suggest.source === 'previous_closing' ? 'From previous closing' : 'From wallet balance'}
                    ${suggest.previous_session ? ` (${UI.esc(suggest.previous_session.session_no)})` : ''}</div>
                </div>` : `<div class="alert alert-warning mb-0">Create a <strong>Cash</strong> money account (Cash on Hand) under Money accounts first.</div>`}
            `}
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card-soft p-3 h-100">
            <h6 class="mb-3">Recent sessions</h6>
            <div class="table-shell" style="max-height:420px;overflow:auto">
              <table class="table table-sm"><thead><tr>
                <th>Session</th><th>Date</th><th>Expected</th><th>Actual</th><th>Var</th><th></th>
              </tr></thead>
              <tbody>
                ${(rows.length ? rows : []).map((r) => {
                  const v = Number(r.variance_amount || 0);
                  const vs = r.status !== 'closed' ? 'GÇö' : (Math.abs(v) < 0.001 ? '0' : moneyFmt(v));
                  return `<tr>
                    <td><div class="fw-semibold">${UI.esc(r.session_no)}</div>
                      <div class="small text-muted">${UI.esc(r.cashier_name || r.cashier_username || '')}</div></td>
                    <td>${UI.esc(r.session_date || '')}</td>
                    <td>${r.expected_amount != null ? moneyFmt(r.expected_amount) : 'GÇö'}</td>
                    <td>${r.actual_amount != null ? moneyFmt(r.actual_amount) : 'GÇö'}</td>
                    <td class="${v < -0.001 ? 'text-danger' : (v > 0.001 ? 'text-success' : '')}">${vs}</td>
                    <td>${UI.badge(r.status)}</td>
                  </tr>`;
                }).join('') || `<tr><td colspan="6" class="text-muted">No sessions yet</td></tr>`}
              </tbody></table>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('ccOpen')?.addEventListener('click', async () => {
      let sug = suggest;
      try { sug = (await AppAPI.get('/cash-sessions/suggest-opening')).data; } catch (e) { UI.error(e); return; }
      await UI.modalForm('Open cash session', `
        <p class="small text-muted">Opening cash comes from yesterday's closing when available. You can adjust if management changed the float.</p>
        <div class="mb-2"><label class="form-label">Cash account</label>
          <input class="form-control" disabled value="${UI.esc((sug.money_account?.code || '') + ' -+ ' + (sug.money_account?.name || ''))}"></div>
        <div class="mb-2"><label class="form-label">Opening cash</label>
          <input name="opening_amount" type="number" step="0.01" min="0" class="form-control" required value="${Number(sug.suggested_opening || 0).toFixed(2)}"></div>
        <input type="hidden" name="money_account_id" value="${sug.money_account?.id || ''}">
        <input type="hidden" name="branch_id" value="${ERP.session?.context?.branch_id || ''}">
        <input type="hidden" name="location_id" value="${ERP.session?.context?.location_id || ''}">
      `, async (d) => {
        const res = await AppAPI.post('/cash-sessions/open', d);
        session = res.data;
        UI.toast('Cash session opened: ' + (session.session_no || ''));
        await Pages.cashClosing();
      }, { submitText: 'Open session' });
    });

    document.getElementById('ccClose')?.addEventListener('click', async () => {
      if (!session?.id) return;
      let prev;
      try { prev = (await AppAPI.get('/cash-sessions/' + session.id + '/preview')).data; } catch (e) { UI.error(e); return; }
      const exp = Number(prev.expected_amount ?? prev.preview?.expected_cash ?? 0);
      await UI.modalForm('Close cash GÇö count drawer', `
        <div class="alert alert-light border py-2 mb-3">
          <div class="d-flex justify-content-between"><span>Expected cash</span><strong>${moneyFmt(exp)}</strong></div>
          <div class="small text-muted mt-1">Opening ${moneyFmt(prev.opening_amount)} + in ${moneyFmt(prev.cash_in_total)} GêÆ out ${moneyFmt(prev.cash_out_total)}</div>
        </div>
        <div class="mb-2"><label class="form-label">Actual (counted) cash</label>
          <input name="actual_amount" type="number" step="0.01" min="0" class="form-control" required value="${exp.toFixed(2)}" id="ccActual"></div>
        <div class="mb-2"><label class="form-label">Variance reason <span class="text-muted">(required if not zero)</span></label>
          <select name="variance_reason" class="form-select lookup-skip">
            <option value="">GÇö None / balanced GÇö</option>
            <option value="Wrong change">Wrong change</option>
            <option value="Cashier error">Cashier error</option>
            <option value="Unrecorded expense">Unrecorded expense</option>
            <option value="Unrecorded cash in">Unrecorded cash in</option>
            <option value="Counting error">Counting error</option>
            <option value="Other">Other</option>
          </select></div>
        <div class="mb-0"><label class="form-label">Notes</label>
          <textarea name="notes" class="form-control" rows="2" placeholder="Optional"></textarea></div>
      `, async (d) => {
        const res = await AppAPI.post('/cash-sessions/' + session.id + '/close', d);
        UI.toast('Session closed' + (Math.abs(Number(res.data?.variance_amount || 0)) > 0.001
          ? ' -+ variance ' + moneyFmt(res.data.variance_amount) : ''));
        await Pages.cashClosing();
      }, { submitText: 'Close cash', size: 'modal-md' });
    });
  };

  await paint();
};
