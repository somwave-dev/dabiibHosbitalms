/**
 * Throwaway check: drives the redesigned "New lab order" modal in a real
 * (headless) Chrome and asserts what the user sees — layout, category badges,
 * test cards, patient card, live summary, search, remove, responsive stacking,
 * save — then removes everything it created.
 *
 *   node tools/lab-order-ui-check.js [--app=http://localhost:8080/seven12/frontend/#/laboratory/orders]
 *
 * The database fixture lives in tools/lab-order-ui-fixture.php (setup/teardown).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const APP = (process.argv.find((a) => a.startsWith('--app=')) || '').slice(6)
  || 'http://localhost:8080/seven12/frontend/#/laboratory/orders';
const PORT = Number((process.argv.find((a) => a.startsWith('--port=')) || '').slice(7)) || 9222;
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

const checks = { pass: 0, fail: 0, errors: [] };
const check = (name, ok, extra = '') => {
  if (ok) checks.pass++; else { checks.fail++; checks.errors.push(name); }
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(url) {
    this.url = url;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
  }
  async open() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('cannot open CDP socket'));
    });
    this.ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
        return;
      }
      (this.handlers.get(data.method) || []).forEach((fn) => fn(data.params || {}));
    };
  }
  on(method, fn) {
    this.handlers.set(method, (this.handlers.get(method) || []).concat(fn));
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  /** Run an expression in the page and return its value. */
  async evaluate(expression, awaitPromise = false) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (res.exceptionDetails) {
      throw new Error('page error: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result.value;
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const fixtureScript = path.join(__dirname, 'lab-order-ui-fixture.php');
const fixture = (action) => {
  let out;
  try {
    out = execFileSync('php', [fixtureScript, action], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
  } catch (err) {
    throw new Error(`fixture ${action} failed: ${String(err.stderr || err.message).trim().slice(0, 300)}`);
  }
  return JSON.parse(out.trim().split('\n').pop());
};

(async () => {
  if (!CHROME) {
    console.error('No Chrome/Edge binary found — cannot run the browser check.');
    process.exit(2);
  }

  const fix = fixture('setup');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'seven12-ui-'));
  let chrome = null;
  let cdp = null;
  let createdOrderNo = '';
  const pageErrors = [];
  const networkNoise = [];
  const expectedLogs = [];   // deliberate misuse, e.g. submitting an invalid form
  // Every write the browser sends, with its HTTP status. When a modal refuses to
  // close this is what says whether the request even left the page.
  const apiCalls = [];

  const finish = () => {
    try { cdp?.close(); } catch { /* ignore */ }
    try { chrome?.kill(); } catch { /* ignore */ }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  };

  try {
    chrome = spawn(CHROME, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--window-size=1440,900',
      `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
    ], { stdio: 'ignore' });

    // Wait for the DevTools endpoint, then attach to the single page target.
    let targets = null;
    for (let i = 0; i < 60 && !targets; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
        const list = await res.json();
        targets = list.filter((t) => t.type === 'page');
        if (!targets.length) targets = null;
      } catch { /* not up yet */ }
      if (!targets) await sleep(400);
    }
    if (!targets) throw new Error('Chrome DevTools endpoint never came up');

    cdp = new CDP(targets[0].webSocketDebuggerUrl);
    await cdp.open();

    cdp.on('Runtime.exceptionThrown', (p) => {
      const detail = p.exceptionDetails || {};
      const stack = String(detail.exception?.description || detail.text || '').split('\n').slice(0, 4).join(' | ');
      pageErrors.push('exception: ' + stack);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type !== 'error') return;
      pageErrors.push('console.error: ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 160));
    });
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry?.level !== 'error') return;
      const entry = 'log: ' + String(p.entry.text).slice(0, 160);
      // The very first /auth/me probe is expected to 401 while logged out.
      if (/Failed to load resource.*401/.test(entry)) { networkNoise.push(entry); return; }
      // Saving the status form on purpose with an empty reason makes Chrome
      // complain about the unfocusable invalid control — not an app error.
      if (/An invalid form control/.test(entry)) { expectedLogs.push(entry); return; }
      // The workflow section provokes two refused requests on purpose (a status
      // and a cancel without a reason): the browser logs their 422 responses.
      if (/Failed to load resource.*422/.test(entry)) { expectedLogs.push(entry); return; }
      pageErrors.push(entry);
    });

    // Network: remember the method of every API request so the response log can
    // name the writes (GETs are noise here).
    const requestMethods = new Map();
    cdp.on('Network.requestWillBeSent', (p) => {
      const url = String(p.request?.url || '');
      if (!/\/api\/v1\//.test(url)) return;
      requestMethods.set(p.requestId, String(p.request?.method || 'GET').toUpperCase());
    });
    cdp.on('Network.responseReceived', (p) => {
      const res = p.response || {};
      const url = String(res.url || '');
      if (!/\/api\/v1\//.test(url)) return;
      const method = requestMethods.get(p.requestId) || 'GET';
      if (method === 'GET') return;
      requestMethods.delete(p.requestId);
      apiCalls.push(`${method} ${res.status} ${url.replace(/^.*\/api\/v1/, '')}`.trim());
      if (apiCalls.length > 200) apiCalls.shift();
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    const waitFor = async (expr, label, timeout = 20000) => {
      const started = Date.now();
      for (;;) {
        if (await cdp.evaluate(`(() => { try { return !!(${expr}); } catch { return false; } })()`)) return true;
        if (Date.now() - started > timeout) throw new Error('timed out waiting for ' + label);
        await sleep(200);
      }
    };
    const text = (sel) => cdp.evaluate(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); return n ? n.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`);

    // The dashboard render is async and can land after a route change, so make
    // sure #page stopped mutating before driving the next route.
    const watchPage = () => cdp.evaluate(`(() => {
      window.__pageMut = 0;
      const host = document.getElementById('page');
      if (host && !window.__pageObs) {
        window.__pageObs = new MutationObserver(() => { window.__pageMut++; });
        window.__pageObs.observe(host, { childList: true, subtree: true, characterData: true });
      }
      return true;
    })()`);
    const settled = async (quiet = 700, timeout = 12000) => {
      const started = Date.now();
      let last = -1;
      while (Date.now() - started < timeout) {
        const seen = await cdp.evaluate('window.__pageMut || 0');
        if (seen === last) return true;
        last = seen;
        await sleep(quiet);
      }
      return false;
    };

    // ---- log in through the real form -------------------------------------
    console.log(`lab order UI check — ${APP}\n`);
    await cdp.send('Page.navigate', { url: APP });
    try {
      await waitFor("document.getElementById('loginForm')", 'the login form', 45000);
    } catch (bootErr) {
      console.log('BOOT DIAG', JSON.stringify(await cdp.evaluate(`(() => ({
        href: location.href,
        ready: document.readyState,
        app: !!document.getElementById('app'),
        glyph: (document.getElementById('app')?.textContent || '').replace(/\\s+/g, ' ').slice(0, 110),
        errs: ${JSON.stringify(pageErrors.slice(0, 3))},
      }))()`)));
      throw bootErr;
    }
    await cdp.evaluate(`(() => {
      const form = document.getElementById('loginForm');
      form.querySelector('[name=username]').value = ${JSON.stringify(fix.username)};
      form.querySelector('[name=password]').value = ${JSON.stringify(fix.password)};
      form.requestSubmit();
      return true;
    })()`);
    await waitFor("window.ERP && window.ERP.session && document.getElementById('page')", 'the app shell', 25000);
    check('probe admin signs in through the UI', await cdp.evaluate("!!(window.ERP && ERP.session)"));
    await watchPage();
    await waitFor("document.querySelector('#page .dash-hero')", 'the dashboard to paint', 30000);
    await settled();                        // let the post-login dashboard finish

    // ---- open the redesigned modal from the Laboratory page ----------------
    // The dashboard render is async and can land late, so retry the whole route
    // + click sequence instead of trusting a single click.
    let opened = false;
    for (let attempt = 0; attempt < 6 && !opened; attempt++) {
      await cdp.evaluate("if (!document.getElementById('labTable')) location.hash = '#/laboratory/orders'");
      await sleep(700);
      await cdp.evaluate("(() => { const b = document.getElementById('newLab'); if (b) b.click(); return !!b; })()");
      await sleep(800);
      opened = await cdp.evaluate("!!document.querySelector('#erpModal.show')");
    }
    check('New lab order button opens the redesigned modal', opened);
    const rowsBefore = await cdp.evaluate("document.querySelectorAll('#labTable tbody tr').length");
    if (!opened) {
      console.log('   modal state:', JSON.stringify(await cdp.evaluate(`(() => ({
        handler: typeof window.Pages?.clinicNewLabOrder,
        modal: !!document.getElementById('erpModal'),
        modalClass: document.getElementById('erpModal')?.className || '',
        pageErrors: ${JSON.stringify(pageErrors.slice(0, 4))},
      }))()`)));
    }
    await waitFor("document.querySelector('#erpModal.show .lab-tcard')", 'the lab order modal');
    await waitFor("!!document.querySelector('#labOrderPatient.select2-hidden-accessible')", 'the Select2 patient picker');

    // ---- structure, grouping and cards ------------------------------------
    const shell = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      const dialog = modal.querySelector('.modal-dialog');
      const grid = modal.querySelector('.lab-order-grid');
      const card = modal.querySelector('.lab-tcard');
      return {
        dialog: dialog.className,
        width: Math.round(dialog.getBoundingClientRect().width),
        cols: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
        cards: modal.querySelectorAll('.lab-tcard').length,
        badges: [...modal.querySelectorAll('#labTestCats .lab-cat-title')].map((b) => b.textContent.trim()),
        cardHtml: card ? card.textContent.replace(/\\s+/g, ' ').trim() : '',
        cells: card ? [...card.querySelectorAll('.lab-pick-name, .lab-test-meta, .lab-pick-price')]
          .map((n) => n.textContent.trim()) : [],
        price: card ? card.querySelector('.lab-pick-price').textContent.trim() : '',
        testCols: (() => {
          const g = modal.querySelector('.lab-test-grid');
          return g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
        })(),
        titleIcon: !!modal.querySelector('.lab-title-ico'),
        submitDisabled: modal.querySelector('form [type=submit]').disabled,
        submitHtml: modal.querySelector('form [type=submit]').innerHTML,
        summaryEmpty: !!modal.querySelector('.lab-sitem-empty'),
        innerWidth: window.innerWidth,
        docWidth: document.documentElement.clientWidth,
        dpr: window.devicePixelRatio,
        mediaStack: window.matchMedia('(max-width: 1100px)').matches,
        cssLoaded: !!Array.from(document.styleSheets).find((s) => String(s.href || '').includes('app.css')),
        patientHint: document.getElementById('labPatientInfo').textContent.trim(),
        notesPlaceholder: document.getElementById('labOrderNotes').placeholder,
        priorityField: document.getElementById('labOrderPriority').name,
        searchPlaceholder: document.getElementById('labTestSearch').placeholder,
      };
    })()`);
    check('modal renders as the large xl dialog', shell.dialog.includes('erp-modal-xl'), shell.dialog);
    console.log('   viewport:', shell.innerWidth, '| doc:', shell.docWidth, '| dpr:', shell.dpr,
      '| <=1100px media:', shell.mediaStack, '| app.css linked:', shell.cssLoaded,
      '| app.css rules:', await cdp.evaluate("(() => { try { return [...document.styleSheets].filter((s) => String(s.href || '').includes('app.css')).reduce((n, s) => n + s.cssRules.length, 0); } catch (e) { return 'blocked'; } })()"),
      '| xl rule:', await cdp.evaluate("(() => { try { const sheet = [...document.styleSheets].find((s) => String(s.href || '').includes('app.css')); return [...sheet.cssRules].some((r) => String(r.cssText || '').includes('erp-modal-xl')); } catch (e) { return 'blocked'; } })()"));
    check('dialog is 90-95vw wide on a 1440px screen', shell.width >= 1320 && shell.width <= 1380, shell.width + 'px');
    check('desktop shows the two-column layout', shell.cols === 2, 'columns=' + shell.cols);
    check('every seeded test is rendered as a picker card', shell.cards === fix.active_tests, `${shell.cards} cards / ${fix.active_tests} active tests`);
    check('cards sit in a responsive grid of 4–5 per row', shell.testCols >= 4, 'columns=' + shell.testCols);
    check('rows are grouped under their real categories', shell.badges.length === fix.categories_used,
      `${shell.badges.length} headings / ${fix.categories_used} used: ` + shell.badges.join(', '));
    // Name + (code · specimen) + (range · unit) + price are the card's facts.
    check('a card carries name, code/specimen, range/unit and price',
      shell.cells.length >= 3 && shell.cells.join(' ').includes('N:') && /\d/.test(shell.price),
      shell.cells.join(' | '));
    check('header carries the lab icon and a checked create button', shell.titleIcon && /check2-circle/.test(shell.submitHtml));
    check('create button starts disabled; summary starts empty', shell.submitDisabled && shell.summaryEmpty);
    check('search box and notes keep their placeholders',
      shell.searchPlaceholder === 'Search tests...' && /Additional notes, clinical information/.test(shell.notesPlaceholder));
    check('priority stays the original `priority` field', shell.priorityField === 'priority');
    check('patient section asks for a patient first', /Select a patient to load their details/.test(shell.patientHint));

    // ---- search the catalogue ---------------------------------------------
    await cdp.evaluate(`(() => { const i = document.getElementById('labTestSearch'); i.value = 'glucose'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    // The list repaints on input; wait for the filter to land instead of racing a
    // fixed sleep (a slow repaint used to fail this check intermittently).
    await waitFor(`document.querySelectorAll('#erpModal .lab-tcard').length < ${fix.active_tests}`,
      'the catalogue to filter', 5000).catch(() => {});
    const filtered = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      return { cards: modal.querySelectorAll('.lab-tcard').length, names: [...modal.querySelectorAll('.lab-tcard .lab-pick-name')].map((n) => n.textContent.trim()) };
    })()`);
    check('search filters the catalogue live',
      filtered.cards > 0 && filtered.cards < fix.active_tests && filtered.names.join(' ').toLowerCase().includes('glucose'),
      filtered.cards + ' cards: ' + filtered.names.join(', '));
    await cdp.evaluate(`(() => { const i = document.getElementById('labTestSearch'); i.value = 'zz-nothing'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await waitFor("/No test matches/.test(document.getElementById('labTestCats').textContent)",
      'the empty search message', 5000).catch(() => {});
    check('a search with no hit explains itself', /No test matches/.test(await text('#labTestCats')));
    await cdp.evaluate(`(() => { const i = document.getElementById('labTestSearch'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await waitFor(`document.querySelectorAll('#erpModal .lab-tcard').length === ${fix.active_tests}`,
      'the full catalogue to come back', 5000).catch(() => {});
    check('clearing the search restores every card',
      (await cdp.evaluate("document.querySelectorAll('#erpModal .lab-tcard').length")) === fix.active_tests);

    // ---- pick the patient through the real Select2 widget ------------------
    // The ajax list occasionally lands after the 20s default, so the whole
    // open + type cycle is retried and any failure shows what the dropdown held.
    const searchPatient = async () => {
      await cdp.evaluate(`(() => {
        if (!document.querySelector('.select2-container--open')) window.jQuery('#labOrderPatient').select2('open');
        return true;
      })()`);
      await waitFor("document.querySelector('.select2-container--open .select2-search__field')", 'the Select2 search field');
      await cdp.evaluate(`(() => {
        const field = document.querySelector('.select2-container--open .select2-search__field');
        field.value = ${JSON.stringify(fix.patient_mrn)};
        field.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      try {
        await waitFor("document.querySelectorAll('.select2-results__option--selectable').length > 0", 'patient search results', 10000);
        return true;
      } catch {
        const diag = await cdp.evaluate(`(() => {
          const res = document.querySelector('.select2-results');
          return {
            open: !!document.querySelector('.select2-container--open'),
            options: document.querySelectorAll('.select2-results__option').length,
            text: res ? res.textContent.replace(/\\s+/g, ' ').trim().slice(0, 160) : 'no dropdown',
          };
        })()`);
        console.log('   patient lookup retry:', JSON.stringify(diag));
        return false;
      }
    };
    let hasResults = false;
    for (let attempt = 0; attempt < 3 && !hasResults; attempt++) {
      hasResults = await searchPatient();
      if (!hasResults) await sleep(600);
    }
    if (!hasResults) {
      if (pageErrors.length) console.log('   page errors:', pageErrors.slice(0, 3).join(' || ').slice(0, 400));
      throw new Error('the patient lookup never returned a result');
    }
    const optionBox = await cdp.evaluate(`(() => {
      const opt = document.querySelector('.select2-results__option--selectable');
      const r = opt.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: opt.textContent.trim() };
    })()`);
    // A real mouse click on the option, not a synthetic event.
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', {
        type, x: optionBox.x, y: optionBox.y, button: 'left', clickCount: 1,
      });
    }
    const pickedName = optionBox.label;
    await waitFor("document.querySelector('#labPatientInfo').textContent.includes('221B')", 'the patient card');
    const patient = await cdp.evaluate(`(() => {
      const info = document.getElementById('labPatientInfo').textContent.replace(/\\s+/g, ' ').trim();
      const summary = document.getElementById('labSummaryPatient').textContent.replace(/\\s+/g, ' ').trim();
      return { info, summary, value: document.getElementById('labOrderPatient').value,
        metachips: document.querySelectorAll('#labPatientInfo .lab-ptable th').length,
        avatar: document.querySelector('#labPatientInfo .lab-avatar')?.textContent.trim() || '' };
    })()`);
    check('Select2 search finds the patient by MRN', pickedName.includes(fix.patient_mrn) || pickedName.includes(fix.patient_name), pickedName);
    check('the picker stores the patient id', patient.value === String(fix.patient_id), patient.value);
    check('patient card is dynamic: name, MRN, age, sex, phone, blood group, address',
      patient.info.includes(fix.patient_name) && patient.info.includes(fix.patient_mrn) && patient.info.includes('48 yrs')
      && patient.info.includes('Female') && patient.info.includes('0771-555-889') && patient.info.includes('O+')
      && patient.info.includes('221B Probe Street'), patient.info.slice(0, 110));
    check('patient card uses small icons for each field', patient.metachips >= 6 && patient.avatar.length > 0, patient.metachips + ' meta chips');
    check('summary shows the compact patient block',
      patient.summary.includes(fix.patient_name) && patient.summary.includes('48 yrs / Female') && patient.summary.includes('0771-555-889'),
      patient.summary.slice(0, 90));

    // ---- card selection drives the summary --------------------------------
    const first = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      const card = modal.querySelector('.lab-tcard');
      const before = getComputedStyle(card).backgroundColor;
      const price = parseFloat(card.querySelector('.lab-pick-price').textContent.replace(/[^0-9.]/g, ''));
      card.click();
      return {
        name: card.querySelector('.lab-pick-name').textContent.trim(),
        before,
        price,
        on: card.classList.contains('is-on'),
        checked: card.querySelector('.lab-tcard-box').checked,
        tint: getComputedStyle(card).backgroundColor,
        border: getComputedStyle(card).borderTopColor,
        rows: modal.querySelectorAll('.lab-sitem').length,
        subtotal: document.getElementById('labSubtotal').textContent,
        tax: document.getElementById('labTax').textContent,
        total: document.getElementById('labTotal').textContent,
        disabled: modal.querySelector('form [type=submit]').disabled,
        summaryName: modal.querySelector('.lab-sitem .lab-pick-name').textContent.trim(),
        summaryPrice: modal.querySelector('.lab-sitem .lab-pick-price').textContent.trim(),
        summaryMeta: modal.querySelector('.lab-sitem .lab-pick-meta').textContent.trim(),
        hasRemove: !!modal.querySelector('.lab-sitem-remove'),
      };
    })()`);
    check('clicking a card selects the test', first.on && first.checked, first.name);
    check('selected card is tinted and outlined', first.tint !== first.before && first.tint !== 'rgb(255, 255, 255)', first.tint);
    check('summary picked the test up with price and category',
      first.rows === 1 && first.summaryName === first.name && first.summaryPrice === first.price.toFixed(2) && first.hasRemove,
      `${first.summaryName} · ${first.summaryPrice} · ${first.summaryMeta}`);
    check('subtotal, tax and total follow the selection',
      Math.abs(parseFloat(first.subtotal) - first.price) < 0.005 && first.subtotal === first.total && parseFloat(first.tax) === 0,
      `sub=${first.subtotal} tax=${first.tax} total=${first.total}`);
    check('create button unlocks once a patient and a test are chosen', first.disabled === false);

    const three = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      const cards = [...modal.querySelectorAll('.lab-tcard')];
      let expected = 0;
      cards.slice(1, 3).forEach((c) => { expected += parseFloat(c.querySelector('.lab-pick-price').textContent.replace(/[^0-9.]/g, '')); c.click(); });
      return {
        expected,
        rows: modal.querySelectorAll('.lab-sitem').length,
        subtotal: parseFloat(document.getElementById('labSubtotal').textContent),
        total: parseFloat(document.getElementById('labTotal').textContent),
        on: modal.querySelectorAll('.lab-tcard.is-on').length,
        counter: document.getElementById('labTestCount').textContent.trim(),
      };
    })()`);
    check('three selected tests are all listed', three.rows === 3 && three.on === 3, `rows=${three.rows} cards=${three.on}`);
    check('total equals the sum of the three prices',
      Math.abs(three.total - (first.price + three.expected)) < 0.005 && three.total === three.subtotal,
      `${three.total} = ${first.price} + ${three.expected}`);
    check('counter reports how many are selected', /3 selected/.test(three.counter), three.counter);

    const toggled = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      const card = modal.querySelector('.lab-tcard');
      card.click();
      const off = !card.classList.contains('is-on') && !card.querySelector('.lab-tcard-box').checked;
      const rowsOff = modal.querySelectorAll('.lab-sitem').length;
      card.click();
      return { off, rowsOff, on: card.classList.contains('is-on'), rows: modal.querySelectorAll('.lab-sitem').length };
    })()`);
    check('clicking a selected card deselects it', toggled.off && toggled.rowsOff === 2, 'rows=' + toggled.rowsOff);
    check('and it can be selected again without duplicating', toggled.on && toggled.rows === 3);

    const removed = await cdp.evaluate(`(() => {
      const modal = document.getElementById('erpModal');
      const before = modal.querySelectorAll('.lab-sitem').length;
      const subBefore = parseFloat(document.getElementById('labSubtotal').textContent);
      const gone = parseFloat(modal.querySelector('.lab-sitem .lab-pick-price').textContent.replace(/[^0-9.]/g, ''));
      modal.querySelector('.lab-sitem-remove').click();
      return {
        before,
        after: modal.querySelectorAll('.lab-sitem').length,
        cardsOn: modal.querySelectorAll('.lab-tcard.is-on').length,
        subBefore,
        subAfter: parseFloat(document.getElementById('labSubtotal').textContent),
        gone,
      };
    })()`);
    check('Remove deletes just that test and recalculates',
      removed.after === removed.before - 1 && Math.abs(removed.subAfter - (removed.subBefore - removed.gone)) < 0.005
      && removed.cardsOn === removed.after,
      `${removed.before} → ${removed.after} rows, ${removed.subBefore} → ${removed.subAfter}`);

    // ---- notes + priority --------------------------------------------------
    const extras = await cdp.evaluate(`(() => {
      document.getElementById('labOrderNotes').value = 'UI probe: fasting sample';
      document.querySelector('.lab-prio-btn[data-priority="urgent"]').click();
      return {
        priority: document.getElementById('labOrderPriority').value,
        urgentOn: document.querySelector('.lab-prio-btn[data-priority="urgent"]').classList.contains('is-on'),
        routineOn: document.querySelector('.lab-prio-btn[data-priority="routine"]').classList.contains('is-on'),
      };
    })()`);
    check('priority chips update the original priority field',
      extras.priority === 'urgent' && extras.urgentOn && !extras.routineOn, JSON.stringify(extras));

    // ---- responsive behaviour ---------------------------------------------
    for (const [width, height] of [[1366, 900], [1024, 800], [768, 900], [390, 844]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 768 });
      await sleep(400);
      const layout = await cdp.evaluate(`(() => {
        const modal = document.getElementById('erpModal');
        const grid = modal.querySelector('.lab-order-grid');
        const main = modal.querySelector('.lab-order-main').getBoundingClientRect();
        const side = modal.querySelector('.lab-order-side').getBoundingClientRect();
        return {
          cols: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
          stacked: side.top >= main.bottom - 4,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          dialog: Math.round(modal.querySelector('.modal-dialog').getBoundingClientRect().width),
          cards: modal.querySelector('.lab-test-meta')
            ? getComputedStyle(modal.querySelector('.lab-test-meta')).display : 'n/a',
          rowCols: (() => {
            const g = modal.querySelector('.lab-order-grid .lab-test-grid');
            return g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
          })(),
        };
      })()`);
      const expectCols = width >= 1200 ? 2 : 1;
      check(`${width}px: ${expectCols === 2 ? 'side-by-side columns' : 'summary stacked under the tests'}`,
        layout.cols === expectCols && (expectCols === 2 || layout.stacked), `cols=${layout.cols} stacked=${layout.stacked}`);
      check(`${width}px: no horizontal scrolling`, layout.overflow <= 1, 'overflow=' + layout.overflow + 'px');
      check(`${width}px: modal stays inside the viewport`, layout.dialog <= width, 'dialog=' + layout.dialog + 'px');
      if (width <= 575) {
        check(`${width}px: the card grid collapses to 1–2 columns instead of scrolling`,
          layout.rowCols >= 1 && layout.rowCols <= 2, `columns=${layout.rowCols} meta=${layout.cards}`);
      } else if (width >= 900) {
        check(`${width}px: the card grid stays multi-column`, layout.rowCols >= 2, `columns=${layout.rowCols}`);
      }
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(300);

    // ---- save --------------------------------------------------------------
    const expectedTotal = await cdp.evaluate("parseFloat(document.getElementById('labTotal').textContent)");
    const expectedTests = await cdp.evaluate("document.querySelectorAll('#erpModal .lab-sitem').length");
    await cdp.evaluate("window.__erpNoReload = true");
    await cdp.evaluate("document.getElementById('erpModalForm').requestSubmit()");
    await sleep(400);
    check('create button shows a loading state while saving',
      (await cdp.evaluate("(() => { const b = document.querySelector('#erpModal form [type=submit]'); return !b || b.disabled || /Creating order/.test(b.innerHTML); })()")));
    await waitFor("!document.getElementById('erpModal') || !document.getElementById('erpModal').classList.contains('show')", 'the modal to close', 20000);
    await sleep(600);
    check('success notification is shown', /Lab order created/.test(await text('body')));
    check('page was not reloaded (SPA refresh only)', (await cdp.evaluate("window.__erpNoReload === true")) === true);

    const saved = await cdp.evaluate(`(async () => {
      const base = typeof AppAPI !== 'undefined' ? (AppAPI.base || '') : '';
      const headers = { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' };
      const res = await fetch(base + '/lab-orders?per_page=25', { credentials: 'same-origin', headers });
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch { return { bad: true, url: base + '/lab-orders?per_page=25', status: res.status, snippet: text.slice(0, 90) }; }
      const rows = (body && body.data && body.data.rows) || [];
      const row = rows.find((r) => Number(r.patient_id) === ${fix.patient_id});
      if (!row) return { bad: true, url: base, status: res.status, snippet: 'no order for the probe patient' };
      const detail = await (await fetch(base + '/lab-orders/' + row.id, { credentials: 'same-origin', headers })).json();
      return {
        id: Number(row.id),
        order_no: row.order_no,
        total: Number(row.total_amount),
        priority: row.priority,
        notes: row.notes,
        items: (detail.data.items || []).length,
        first_item_id: Number((detail.data.items || [])[0]?.id || 0),
        qr_token: String(detail.data.qr_token || ''),
        test_ids: (detail.data.items || []).map((i) => Number(i.lab_test_id)),
        status: detail.data.status,
      };
    })()`, true);
    createdOrderNo = saved?.order_no || '';
    check('order exists in the database for that patient', !!saved && !saved.bad, createdOrderNo || JSON.stringify(saved));
    check('order carries every selected test', saved?.items === expectedTests, `${saved?.items} items / ${expectedTests} expected`);
    check('order total matches the summary', !!saved && !saved.bad && Math.abs(saved.total - expectedTotal) < 0.01, `${saved?.total} / ${expectedTotal}`);
    check('priority and notes persisted', !!saved && !saved.bad && saved.priority === 'urgent' && saved.notes === 'UI probe: fasting sample',
      `${saved?.priority} · ${saved?.notes}`);
    check('order number appears in the refreshed list', !!saved && !saved.bad && (await text('#labTable')).includes(saved.order_no), saved?.order_no);
    check('list was repopulated without a reload', (await cdp.evaluate("document.querySelectorAll('#labTable tbody tr').length")) >= Math.min(rowsBefore + 1, 1));

    // ---- the bench workflow, end to end ------------------------------------
    // The order just created now goes through collection, a failed sample and a
    // recollection request, driven by the same buttons a technician clicks.
    const api = `const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };`;
    await cdp.evaluate(`location.hash = '#/laboratory/orders/${saved.id}'; true`);
    await waitFor("!!document.querySelector('#page .lab-flow')", 'the lab order detail page', 20000);
    await settled();
    const bench = await cdp.evaluate(`(() => ({
      chips: [...document.querySelectorAll('.lab-flow-chip')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
      rows: document.querySelectorAll('#page tbody tr .lab-test-actions').length,
      collect: document.querySelectorAll('.lab-collect').length,
      statusBtns: document.querySelectorAll('.lab-status').length,
      resultBtns: document.querySelectorAll('.lab-result').length,
      history: document.querySelectorAll('.lab-th').length,
      orderBadge: (document.querySelector('#page .col-lg-4 .status-badge') || {}).textContent.trim(),
      back: !!document.querySelector('#page .page-head .btn'),
    }))()`);
    check('order detail lists every test with its flow counters',
      bench.rows === saved.items && bench.chips.length >= 3, bench.rows + ' rows · ' + bench.chips.join(' / '));
    check('a fresh order offers Collect, Enter result and Update status on every test',
      bench.collect === saved.items && bench.statusBtns === saved.items && bench.resultBtns === saved.items,
      `collect=${bench.collect} status=${bench.statusBtns} result=${bench.resultBtns} of ${saved.items}`);
    check('the derived order status starts as Pending', bench.orderBadge === 'Pending', bench.orderBadge);

    // ---- collect the first sample ------------------------------------------
    await cdp.evaluate("document.querySelector('.lab-collect').click(); true");
    await waitFor("!!document.querySelector('.swal2-confirm')", 'the collect confirmation', 20000);
    check('Collect asks before it changes the sample', /Mark sample collected/i.test(await text('.swal2-title')), await text('.swal2-title'));
    await cdp.evaluate("document.querySelector('.swal2-confirm').click(); true");
    try {
      await waitFor("document.querySelector('#page tbody tr .status-badge') && document.querySelector('#page tbody tr .status-badge').textContent.trim() === 'Sample collected'",
        'the first sample to be collected', 20000);
    } catch (collectErr) {
      console.log('   collect diag:', JSON.stringify(await cdp.evaluate(`(() => {
        const row = document.querySelector('#page tbody tr');
        return {
          row: row ? row.textContent.replace(/\\s+/g, ' ').trim().slice(0, 200) : 'no row',
          badges: [...document.querySelectorAll('#page tbody tr .status-badge')].map((b) => b.textContent.trim()),
          collects: document.querySelectorAll('#page .lab-collect').length,
          swal: (document.querySelector('.swal2-title') || {}).textContent || '',
          toast: (document.querySelector('.toast-body') || {}).textContent || '',
          url: location.hash,
        };
      })()`)));
      if (pageErrors.length) console.log('   page errors:', pageErrors.slice(0, 3).join(' || ').slice(0, 400));
      throw collectErr;
    }
    const afterCollect = await cdp.evaluate(`(async () => {
      ${api}
      const detail = await (await fetch(AppAPI.base + '/lab-orders/${saved.id}', { credentials: 'same-origin', headers })).json();
      const row = document.querySelector('#page tbody tr') || document.createElement('tr');
      return {
        order: detail.data.status, first: detail.data.items[0].status,
        itemId: Number(detail.data.items[0].id), items: detail.data.items.length,
        total: Number(detail.data.total_amount),
        collectCount: document.querySelectorAll('#page .lab-collect').length,
        firstRowCollect: row.querySelectorAll('.lab-collect').length,
        firstRowResult: row.querySelectorAll('.lab-result').length,
      };
    })()`, true);
    check('Collect stores Sample collected and the order status follows it',
      afterCollect.first === 'sample_collected' && afterCollect.order === 'sample_collected',
      `${afterCollect.first} · order ${afterCollect.order}`);
    check('only the collected test loses its Collect button',
      afterCollect.collectCount === saved.items - 1 && afterCollect.firstRowCollect === 0 && afterCollect.firstRowResult === 1,
      `${afterCollect.collectCount} left, first row collect=${afterCollect.firstRowCollect}, result=${afterCollect.firstRowResult}`);

    // ---- a lost sample, with its reason ------------------------------------
    await cdp.evaluate("document.querySelector('.lab-status').click(); true");
    await waitFor("!!document.getElementById('labNewStatus')", 'the status picker', 15000);
    const picker = await cdp.evaluate(`(() => {
      const sel = document.getElementById('labNewStatus');
      const options = [...sel.options].map((o) => ({ value: o.value, star: o.dataset.reason === '1' }));
      sel.value = 'sample_lost';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const reason = document.getElementById('labStatusReason');
      const star = document.getElementById('labReasonStar');
      return { options, required: reason.required === true, starShown: !star || star.style.display !== 'none',
        current: (document.querySelector('.lab-status-current') || {}).textContent.trim() };
    })()`);
    check('the picker lists only the transitions the backend allows',
      picker.options.length > 0
      && !picker.options.some((o) => o.value === 'completed')
      && !picker.options.some((o) => o.value === 'sample_collected'),
      picker.options.map((o) => o.value).join(', '));
    check('a status that must be justified marks its reason as required',
      picker.required === true && picker.starShown === true && /Sample collected/.test(picker.current),
      'required=' + picker.required + ' · ' + picker.current);
    await cdp.evaluate("document.getElementById('erpModalForm').requestSubmit(); true");
    await sleep(400);
    check('an unjustified status cannot be saved', (await cdp.evaluate("!!document.getElementById('labNewStatus')")) === true);
    await cdp.evaluate(`(() => {
      const r = document.getElementById('labStatusReason');
      r.value = 'Sample lost in laboratory';
      r.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('erpModalForm').requestSubmit();
      return true;
    })()`);
    await waitFor("!!document.querySelector('.swal2-confirm')", 'the recollection prompt', 20000);
    const prompt = await text('.swal2-title');
    check('a failed sample immediately offers a new one', /Request a new sample/.test(prompt), prompt);
    await cdp.evaluate("document.querySelector('.swal2-confirm').click(); true");
    await waitFor("document.querySelector('#page tbody tr .status-badge') && document.querySelector('#page tbody tr .status-badge').textContent.trim() === 'Recollection required'",
      'the recollection status', 20000);
    // ---- what the failed sample left behind --------------------------------
    const after = await cdp.evaluate(`(async () => {
      ${api}
      const detail = await (await fetch(AppAPI.base + '/lab-orders/${saved.id}', { credentials: 'same-origin', headers })).json();
      const first = detail.data.items[0];
      const list = await (await fetch(AppAPI.base + '/lab-orders?per_page=25&exceptions=1', { credentials: 'same-origin', headers })).json();
      const rows = (list.data && list.data.rows) || [];
      const inList = rows.find((r) => Number(r.id) === ${saved.id}) || null;
      const row = document.querySelector('#page tbody tr') || document.createElement('tr');
      return {
        itemId: Number(first.id), status: first.status, reason: first.status_reason,
        attempts: Number(first.recollection_count), requestedAt: first.recollection_requested_at,
        order: detail.data.status, items: detail.data.items.length, total: Number(detail.data.total_amount),
        orderNo: detail.data.order_no, counts: detail.data.counts || {},
        exceptionCount: Number((inList || {}).exception_count || 0), inExceptions: !!inList,
        history: [...document.querySelectorAll('.lab-th')].map((n) => n.textContent.replace(/\\s+/g, ' ').trim()),
        chips: [...document.querySelectorAll('.lab-flow-chip')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
        rowText: row.textContent.replace(/\\s+/g, ' ').trim(),
        rowResults: row.querySelectorAll('.lab-result').length,
        collectLabel: row.querySelector('.lab-collect') ? row.querySelector('.lab-collect').textContent.trim() : '',
        recollectBtn: row.querySelectorAll('.lab-recollect').length,
      };
    })()`, true);
    check('the failed sample keeps its own row in the same order',
      after.itemId === saved.first_item_id && after.items === saved.items, `${after.itemId} of ${after.items} item(s)`);
    check('the test now waits for a new sample, with the reason stored',
      after.status === 'recollection_required' && after.reason === 'Sample lost in laboratory' && /recollection #1/.test(after.rowText),
      `${after.status} · ${after.reason}`);
    check('the recollection request is stamped and counted',
      !!after.requestedAt && after.attempts === 1, `${after.attempts} attempt(s) · ${after.requestedAt}`);
    check('the order stays open and is now Processing',
      after.order === 'processing' && after.orderNo === saved.order_no, `${after.order} · ${after.orderNo}`);
    check('the counters and the list badge surface the exception',
      after.counts.exceptions >= 1 && /Sample exceptions 1/.test(after.chips.join(' | '))
      && after.inExceptions && after.exceptionCount >= 1,
      JSON.stringify(after.counts) + ' | ' + after.exceptionCount);
    check('no charge was refunded, reversed or rewritten', after.total === saved.total, `${after.total} / ${saved.total}`);
    check('the status history keeps every step, with reason and user',
      after.history.length >= 3
      && after.history.some((h) => /Sample collected/.test(h))
      && after.history.some((h) => /Sample lost/.test(h) && /Sample lost in laboratory/.test(h))
      && after.history.some((h) => /Recollection requested/.test(h))
      && after.history.every((h) => /by /.test(h)),
      after.history.length + ' events: ' + after.history.map((h) => h.slice(0, 44)).join(' ~ '));
    check('a test awaiting a new sample cannot receive a result',
      after.rowResults === 0 && after.collectLabel === 'Collect new sample' && after.recollectBtn === 0,
      `result=${after.rowResults} collect="${after.collectLabel}"`);

    // ---- the recollection completes in the same order ----------------------
    await cdp.evaluate("document.querySelector('.lab-collect').click(); true");
    await waitFor("!!document.querySelector('.swal2-confirm')", 'the recollection collect confirmation', 20000);
    await cdp.evaluate("document.querySelector('.swal2-confirm').click(); true");
    await waitFor("document.querySelector('#page tbody tr .status-badge') && document.querySelector('#page tbody tr .status-badge').textContent.trim() === 'Sample collected'",
      'the new sample to be collected', 20000);
    const rebuilt = await cdp.evaluate(`(async () => {
      ${api}
      const detail = await (await fetch(AppAPI.base + '/lab-orders/${saved.id}', { credentials: 'same-origin', headers })).json();
      return {
        itemId: Number(detail.data.items[0].id), items: detail.data.items.length,
        status: detail.data.items[0].status, attempts: Number(detail.data.items[0].recollection_count),
        total: Number(detail.data.total_amount),
      };
    })()`, true);
    check('collecting the new sample never duplicates the test',
      rebuilt.itemId === saved.first_item_id && rebuilt.items === saved.items && rebuilt.attempts === 1,
      `${rebuilt.items} item(s), same id=${rebuilt.itemId === saved.first_item_id}, attempt ${rebuilt.attempts}`);
    check('the recollection count survives the new sample and the total is intact',
      rebuilt.status === 'sample_collected' && rebuilt.total === saved.total, `${rebuilt.status} · ${rebuilt.total}`);


    // ---- the same rules hold over HTTP, not just in the UI -----------------
    const guards = await cdp.evaluate(`(async () => {
      ${api}
      const post = async (url, body) => {
        try {
          await AppAPI.post(url, body);
          return { status: 200, message: 'accepted' };
        } catch (err) {
          const payload = (err && err.payload) || {};
          return { status: Number((err && err.status) || 0), message: String(payload.message || payload.error || (err && err.message) || '') };
        }
      };
      const item = ${saved.first_item_id};
      const read = async () => (await (await fetch(AppAPI.base + '/lab-orders/${saved.id}', { credentials: 'same-origin', headers })).json()).data;
      const out = {
        noReason: await post('/lab-orders/${saved.id}/items/' + item + '/status', { status: 'sample_rejected' }),
        completed: await post('/lab-orders/${saved.id}/items/' + item + '/status', { status: 'completed' }),
        cancelNoReason: await post('/lab-orders/${saved.id}/cancel', {}),
      };
      const fresh = await read();
      out.status = fresh.items[0].status;
      out.reason = fresh.items[0].status_reason || '';
      out.orderStatus = fresh.status;
      return out;
    })()`, true);
    check('a status that needs a reason is refused without one',
      guards.noReason.status === 422 && /reason/i.test(guards.noReason.message),
      guards.noReason.status + ' ' + guards.noReason.message);
    check('a test cannot be completed without a result',
      guards.completed.status === 422 && /Enter result/i.test(guards.completed.message),
      guards.completed.status + ' ' + guards.completed.message);
    check('an order cannot be cancelled without a reason',
      guards.cancelNoReason.status === 422 && /reason/i.test(guards.cancelNoReason.message),
      guards.cancelNoReason.status + ' ' + guards.cancelNoReason.message);
    check('the refused attempts changed nothing',
      guards.status === 'sample_collected' && guards.reason === '' && guards.orderStatus === 'sample_collected',
      `${guards.status} · order ${guards.orderStatus}`);

    check('the only log noise is the refusals we provoked on purpose',
      expectedLogs.length <= 5 && expectedLogs.every((e) => /invalid form control|status of 422/.test(e)),
      expectedLogs.length + ' entr(y/ies)');

    // ---- result entry, amendment, QR scan, results tab and invoice source --
    // When a modal refuses to close, this snapshot says why: the fields, whether
    // the form is natively valid, and the toasts the user is looking at.
    const modalContext = async (id) => cdp.evaluate(`(() => {
      const m = document.getElementById(${JSON.stringify(id)});
      const form = m && m.querySelector('form');
      const inst = m ? bootstrap.Modal.getInstance(m) : null;
      return {
        present: !!m,
        shown: !!m && m.classList.contains('show'),
        bootstrapState: inst ? { shown: !!inst._isShown, transitioning: !!inst._isTransitioning } : null,
        trace: window.__modalTrace || null,
        fields: m ? [...m.querySelectorAll('input, textarea, select')].map((f) => ({
          name: f.name || String(f.className || '').split(' ')[0],
          type: f.type,
          value: String(f.value || '').slice(0, 40),
          invalid: !f.checkValidity(),
          message: f.validationMessage || '',
        })) : [],
        valid: form ? form.checkValidity() : null,
        submit: form && form.querySelector('[type=submit]') ? form.querySelector('[type=submit]').outerHTML.slice(0, 160) : '',
        toasts: [...document.querySelectorAll('.toast-container .toast, .swal2-container')]
          .map((n) => n.textContent.replace(/\\s+/g, ' ').trim()).filter(Boolean),
      };
    })()`);
    // Bootstrap silently ignores hide() while it believes a transition is still
    // running. Trace the instance (events, hide() calls, thrown errors) so a stuck
    // modal is explainable instead of just "it never closed".
    const traceModal = async (id) => cdp.evaluate(`(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      const inst = el ? bootstrap.Modal.getInstance(el) : null;
      window.__modalTrace = { events: [], hideCalls: 0, hideError: '', instance: !!inst };
      if (!el) return window.__modalTrace;
      ['show.bs.modal', 'shown.bs.modal', 'hide.bs.modal', 'hidden.bs.modal', 'hidePrevented.bs.modal']
        .forEach((ev) => el.addEventListener(ev, () => window.__modalTrace.events.push(ev)));
      if (inst) {
        const original = inst.hide.bind(inst);
        inst.hide = () => {
          window.__modalTrace.hideCalls++;
          try { return original(); } catch (err) {
            window.__modalTrace.hideError = String((err && err.stack) || err);
            throw err;
          }
        };
      }
      return window.__modalTrace;
    })()`);
    const itemRow = `#page tbody tr[data-item-id="${saved.first_item_id}"]`;
    await cdp.evaluate(`document.querySelector('${itemRow} .lab-result')?.click(); true`);
    await waitFor("!!document.querySelector('#erpModal.show .lab-res-value')", 'the enter-result modal', 20000);
    await traceModal('erpModal');
    await cdp.evaluate(`(() => {
      const i = document.querySelector('#erpModal .lab-res-value');
      i.value = '7.4';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      const f = document.querySelector('#erpModal form');
      if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return true;
    })()`);
    try {
      await waitFor("!document.getElementById('erpModal')", 'the result modal to close', 20000);
    } catch (err) {
      console.log('   result modal state:', JSON.stringify(await modalContext('erpModal')));
      console.log('   recent API writes:', JSON.stringify(apiCalls.slice(-8)));
      console.log('   last page errors:', JSON.stringify(pageErrors.slice(-3)));
      throw err;
    }
    await sleep(700);
    const done = await cdp.evaluate(`(() => {
      const row = document.querySelector('${itemRow}');
      return {
        badges: row ? [...row.querySelectorAll('.status-badge')].map((b) => b.textContent.trim()) : [],
        resultBtns: row ? row.querySelectorAll('.lab-result').length : -1,
        amendBtns: row ? row.querySelectorAll('.lab-amend').length : -1,
      };
    })()`);
    check('saving a result completes the test', done.badges.includes('Completed'), done.badges.join(','));
    check('Enter result disappears once the test is completed', done.resultBtns === 0, 'buttons=' + done.resultBtns);
    check('Amend result is offered for the released result', done.amendBtns >= 1, 'buttons=' + done.amendBtns);

    await cdp.evaluate(`document.querySelector('${itemRow} .lab-amend')?.click(); true`);
    await waitFor("!!document.querySelector('#erpModal.show #labAmendValue')", 'the amend modal', 20000);
    await traceModal('erpModal');
    await cdp.evaluate(`(() => {
      const i = document.getElementById('labAmendValue');
      i.value = '8.1';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('labAmendReason').value = 'Transcription error';
      const f = document.querySelector('#erpModal form');
      if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return true;
    })()`);
    try {
      await waitFor("!document.getElementById('erpModal')", 'the amendment modal to close', 20000);
    } catch (err) {
      console.log('   amend modal state:', JSON.stringify(await modalContext('erpModal')));
      console.log('   recent API writes:', JSON.stringify(apiCalls.slice(-8)));
      console.log('   last page errors:', JSON.stringify(pageErrors.slice(-3)));
      throw err;
    }

    await sleep(700);
    const amended = await cdp.evaluate(`(async () => {
      ${api}
      const d = await (await fetch(AppAPI.base + '/lab-orders/${saved.id}', { credentials: 'same-origin', headers })).json();
      const item = (d.data.items || []).find((i) => Number(i.id) === ${saved.first_item_id}) || {};
      return {
        value: String(item.result_value || ''),
        amendments: Number(item.result_amendments || 0),
        canEnter: !!item.can_enter_result,
        canAmend: !!item.can_amend_result,
      };
    })()`, true);
    check('the amendment is saved', amended.value === '8.1', amended.value);
    check('the amendment is counted', amended.amendments >= 1, String(amended.amendments));
    check('a completed test still refuses Enter result', amended.canEnter === false);

    // The Results tab now lists the order with working View and Print actions.
    await cdp.evaluate("location.hash = '#/laboratory/results'; true");
    await waitFor("!!document.querySelector('#labTable tbody tr')", 'the results tab', 25000);
    // DataTables draws a "No data" row that satisfies a bare tbody tr selector, so
    // wait for the order itself before asserting on its buttons.
    await waitFor(`[...document.querySelectorAll('#labTable tbody tr')].some((tr) => tr.textContent.includes(${JSON.stringify(saved.order_no)}))`,
      'the resulted order in the list', 15000).catch(() => {});
    const resultsTab = await cdp.evaluate(`(() => {
      const rows = [...document.querySelectorAll('#labTable tbody tr')];
      const row = rows.find((tr) => tr.textContent.includes(${JSON.stringify(saved.order_no)}));
      return {
        rows: rows.length,
        sample: rows.slice(0, 3).map((tr) => tr.textContent.replace(/\\s+/g, ' ').trim().slice(0, 50)),
        buttons: row ? [...row.querySelectorAll('button, a')].map((b) => (b.textContent || b.title || '').trim()).filter(Boolean) : null,
      };
    })()`);
    check('the Results tab lists the resulted order', Array.isArray(resultsTab.buttons), JSON.stringify(resultsTab));
    check('a result row offers View and Print results',
      !!resultsTab.buttons && resultsTab.buttons.some((t) => /View/.test(t)) && resultsTab.buttons.some((t) => /Print results/.test(t)),
      JSON.stringify(resultsTab.buttons));

    // The QR opens for the saved order, and scanning its token lands back on it.
    await cdp.evaluate("location.hash = '#/laboratory/orders/" + saved.id + "'; true");
    await waitFor("!!document.querySelector('#page .lab-flow')", 'the order page', 20000);
    await settled();
    await cdp.evaluate("document.getElementById('labShowQr').click(); true");
    await waitFor("!!document.querySelector('#erpViewModal.show .lab-qr-img')", 'the QR modal', 20000);
    const qr = await cdp.evaluate(`(() => {
      const m = document.getElementById('erpViewModal');
      return {
        imgs: [...m.querySelectorAll('img.lab-qr-img')].map((i) => i.getAttribute('src') || ''),
        text: m.textContent.replace(/\\s+/g, ' ').trim(),
        print: !!m.querySelector('#labQrPrintOrder'),
        close: !!m.querySelector('[data-bs-dismiss="modal"]'),
      };
    })()`);
    check('the QR modal renders the order QR plus one per test', qr.imgs.length === saved.items + 1, qr.imgs.length + ' images');
    check('QR images are generated images, not broken links', qr.imgs.every((s) => s.startsWith('data:image')), (qr.imgs[0] || '').slice(0, 24));
    check('the QR modal names the request and its scan id', qr.text.includes(saved.order_no));
    check('the QR modal offers Print and Close', qr.print && qr.close);
    await cdp.evaluate("bootstrap.Modal.getInstance(document.getElementById('erpViewModal'))?.hide(); true");
    await sleep(500);
    check('the order exposes a scan token', !!saved.qr_token, saved.qr_token);
    await cdp.evaluate("location.hash = '#/laboratory/scan/' + encodeURIComponent(" + JSON.stringify(saved.qr_token || '') + "); true");
    await waitFor("location.hash === '#/laboratory/orders/" + saved.id + "'", 'the scan to open its order', 20000).catch(() => {});
    // The redirect lands first and the order screen paints after it, so wait for
    // the order itself instead of reading the "Loading..." placeholder.
    await waitFor(`(document.getElementById('page').textContent || '').includes(${JSON.stringify(saved.order_no)})`,
      'the scanned order to render', 20000).catch(() => {});
    const scan = await cdp.evaluate(`(() => ({
      hash: location.hash,
      page: (document.getElementById('page').textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 160),
    }))()`);
    check('scanning the QR opens the correct order',
      scan.hash === '#/laboratory/orders/' + saved.id && scan.page.includes(saved.order_no),
      JSON.stringify(scan));

    // Sales invoices now name their origin (walk-in on this database).
    await cdp.evaluate("location.hash = '#/sales/invoices'; true");
    await waitFor("!!document.querySelector('#docTable thead th')", 'the sales invoice list', 25000);
    // The page opens on the current month; the demo invoices predate it, so clear
    // the range before asserting on the rows themselves.
    await cdp.evaluate("document.getElementById('salReset')?.click(); true");
    await waitFor("!!document.querySelector('#docTable tbody .source-badge')", 'an invoice source badge', 15000).catch(() => {});
    const source = await cdp.evaluate(`(() => ({
      hash: location.hash,
      headers: [...document.querySelectorAll('#docTable thead th')].map((th) => th.textContent.trim()),
      rows: document.querySelectorAll('#docTable tbody tr').length,
      badges: [...document.querySelectorAll('#docTable tbody .source-badge')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
      page: (document.getElementById('page').textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 160),
    }))()`);
    check('the sales list has a Source column', source.headers.includes('Source'), JSON.stringify(source));
    check('invoice rows show a source badge', source.badges.length > 0,
      source.rows + ' row(s): ' + source.badges.slice(0, 3).join(' | '));
    check('walk-in invoices are identified as such', source.badges.some((b) => /Walk-in/.test(b)), source.badges.slice(0, 3).join(' | '));

    // ---- console hygiene ---------------------------------------------------


    const hard = pageErrors.filter((e) => e.startsWith('exception'));
    check('no uncaught JavaScript errors', hard.length === 0, hard.slice(0, 2).join(' || ').slice(0, 300));
    check('no console errors', pageErrors.length === 0, pageErrors.slice(0, 2).join(' || ').slice(0, 300));
    check('only the expected logged-out 401 hit the network log',
      networkNoise.length <= 1 && networkNoise.every((e) => /401/.test(e)), networkNoise.join(' || '));
  } catch (err) {
    check('browser check ran to completion', false, String(err && err.message ? err.message : err));
    if (pageErrors.length) console.log('   page errors:', pageErrors.slice(0, 4).join(' || ').slice(0, 500));
    if (expectedLogs.length) console.log('   expected 422s:', expectedLogs.length);
  } finally {
    finish();
    const cleanup = fixture('teardown');
    console.log(`\ncleanup: removed ${cleanup.orders} order(s), ${cleanup.patients} patient(s), ${cleanup.users} probe user(s)`);
    try {
      const residue = fixture('status');
      check('no probe rows left behind',
        residue.probe_users === 0 && residue.probe_patients === 0 && residue.probe_tests === 0,
        JSON.stringify(residue));
    } catch (err) {
      check('could read the post-run table counts', false, String(err.message).slice(0, 120));
    }
    console.log(`result: ${checks.pass} passed, ${checks.fail} failed`
      + (checks.fail ? '\n  failed: ' + checks.errors.join(' | ') : ''));
    process.exit(checks.fail ? 1 : 0);
  }
})();






