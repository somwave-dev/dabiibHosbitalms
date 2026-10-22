/* Print check for the Official payment receipt (payments register → Print).
 * Run: node tools/_payment-receipt-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail = '') => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (detail ? '  — ' + detail : ''));
};

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document: {
    addEventListener() {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  },
  location: { href: 'http://localhost/seven12/frontend/', origin: 'http://localhost', pathname: '/seven12/frontend/' },
  navigator: { language: 'en' },
  localStorage: { getItem: () => null, setItem() {} },
  Intl,
  Date,
  Promise,
  URL,
  URLSearchParams,
  ERP: {
    branding: {
      system_name: 'idman',
      legal_name: 'Dabiib Hospital',
      address: 'Bakara, Jid-marexanka, hawlwadag',
      city: 'Mogadishu, Somalia',
      phone: '+252 61 5017109',
      email: 'info@dabiib.so',
    },
    session: { company: {}, user: { id: 1 } },
    assetUrl: () => '',
    loadBranding: async () => ({}),
  },
  AppAPI: { base: '', get: async () => ({ data: {} }) },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
sandbox.QRCode = null;

vm.createContext(sandbox);
const src = fs.readFileSync(path.join(__dirname, '../frontend/assets/js/core/components.js'), 'utf8')
  + '\n;globalThis.__UI = UI;';
vm.runInContext(src, sandbox);

(async () => {
  const UI = sandbox.__UI;
  let printed = '';
  UI.openA4View = (html) => { printed = html; };

  await UI.printPaymentReceipt({
    id: 5,
    row_kind: 'payment',
    payment_no: 'PAY-00007',
    payment_date: '2026-10-17',
    created_at: '2026-10-17 08:17:00',
    party_type: 'customer',
    party_name: 'Asha Said Awale',
    party_phone: '0619326398',
    amount: 4.5,
    status: 'partial',
    direction: 'in',
    username: 'admin',
    money_account_name: 'Dabiib Hospital(Cashier One)',
    method_name: 'Cash',
    description: 'Payment for: #INV-00119 (Sale ID: 1) | Paid for: Medicine | Account: Dabiib Hospital(Cashier One) | Received by: admin',
  });

  ok('receipt was sent to the print preview', printed.includes('<!DOCTYPE html>'));
  ok('letterhead says Official Receipt', printed.includes('Official Receipt') && printed.includes('Clinical Center'));
  ok('clinic name + address + phone', printed.includes('Dabiib Hospital')
    && printed.includes('Bakara, Jid-marexanka, hawlwadag')
    && printed.includes('+252 61 5017109'));
  ok('receipt no + date', printed.includes('#PAY-00007') && printed.includes('Date:'));
  ok('patient name + phone', printed.includes('Patient Name') && printed.includes('Asha Said Awale')
    && printed.includes('0619326398'));
  ok('payment for / method / status', printed.includes('Payment For') && printed.includes('Medicine')
    && printed.includes('Dabiib Hospital(Cashier One)') && printed.includes('PARTIAL'));
  ok('amount paid block', printed.includes('Amount Paid') && printed.includes('$4.50'));
  ok('cashier signature with the user', printed.includes('Cashier Signature') && printed.includes('admin'));
  ok('thank-you line names the clinic', printed.includes('Thank you for choosing idman')
    && printed.includes('We wish you a quick recovery!'));
  ok('receipt styles travel with the sheet', printed.includes('.rcpt-meta') && printed.includes('.rcpt-amount'));

  // Supplier / money-out vouchers read correctly too.
  printed = '';
  await UI.printPaymentReceipt({
    row_kind: 'payment', payment_no: 'PAY-00009', payment_date: '2026-10-18',
    party_type: 'supplier', party_name: 'Hormuud Pharma', amount: 120,
    direction: 'out', status: 'posted', username: 'daud',
    money_account_name: 'Cash', description: 'Payment for: #PINV-0003 | Paid for: Supplier | Account: Cash | Paid by: daud',
  });
  ok('money-out receipt says supplier + paid out', printed.includes('Supplier Name')
    && printed.includes('Amount Paid Out') && printed.includes('− $120.00'));

  console.log(fails ? `\n${fails} check(s) failed` : '\nAll payment receipt checks passed');
  process.exit(fails ? 1 : 0);
})();
