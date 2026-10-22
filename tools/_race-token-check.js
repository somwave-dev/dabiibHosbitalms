/* Scratch self-check for the page-mount token helpers in core/app.js.
 * Run: node tools/_race-token-check.js   (delete after use) */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function makePage() {
  const attrs = {};
  return {
    innerHTML: '',
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    setAttribute(k, v) { attrs[k] = String(v); },
    removeAttribute(k) { delete attrs[k]; },
  };
}

const noopClassList = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false });
const page = makePage();
const sandbox = {
  console,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: {
    addEventListener() {},
    documentElement: { classList: noopClassList(), style: {} },
    body: { classList: noopClassList(), innerHTML: '' },
    getElementById: (id) => (id === 'page' ? currentPage : null),
    querySelectorAll: () => [],
    querySelector: () => null,
  },
  location: { hash: '#/dashboard', pathname: '/', search: '' },
  navigator: {},
  setTimeout, clearTimeout, setInterval, clearInterval,
  UI: {}, AppAPI: {}, DT: {}, Pages: {},
};
let currentPage = page;
sandbox.window = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'assets', 'js', 'core', 'app.js'), 'utf8'), sandbox);
const ERP = vm.runInContext('ERP', sandbox);

let fails = 0;
const ok = (label, cond) => {
  if (cond) { console.log('  ok   ' + label); return; }
  fails += 1;
  console.log('  FAIL ' + label);
};

// 1. Nothing stamped yet -> page is not considered mounted.
ERP._current = { name: 'reports' };
ok('unstamped page is not mounted', ERP._pageMounted() === false);

// 2. Router mount: bump + stamp -> helpers agree.
ERP._pageSeq = 1;
ERP.markPageMounted();
ok('stamped page is mounted', ERP._pageMounted() === true);
ok('active route with matching token', ERP.isActiveRoute('reports', 1) === true);
ok('wrong route name rejected', ERP.isActiveRoute('users', 1) === false);
ok('stale token rejected', ERP.isActiveRoute('reports', 0) === false);

// 3. A live write goes through.
ok('setPageHtml writes while mounted', ERP.setPageHtml('<p>fresh</p>', 'reports', 1) === true);
ok('innerHTML contains the new markup', page.innerHTML === '<p>fresh</p>');

// 4. Navigation bumps the token: the old handler is stale, even though #page
//    still exists (this is the "wrong content painted over a new page" case).
ERP._pageSeq = 2;
ok('old token stale after navigation', ERP.isActiveRoute('reports', 1) === false);
ok('stale setPageHtml is refused', ERP.setPageHtml('<p>stale</p>', 'reports', 1) === false);
ok('page markup untouched by stale write', page.innerHTML === '<p>fresh</p>');

// 5. Re-mount stamp: new handlers work again.
ERP.markPageMounted();
ok('new token accepted', ERP.isActiveRoute('reports', 2) === true);

// 6. Logout / public doc: no #page at all -> helpers must not throw.
currentPage = null;
ok('missing #page is not mounted', ERP._pageMounted(2) === false);
ok('setPageHtml without #page returns false', ERP.setPageHtml('<p>x</p>', 'reports', 2) === false);
ok('markPageMounted without #page returns null', ERP.markPageMounted() === null);
let threw = false;
try { ERP.setPageHtml('<p>x</p>', null, 2); } catch { threw = true; }
ok('setPageHtml never throws when #page is gone', threw === false);

// 7. Shell rebuild bump: in-flight load captured before it is stale.
currentPage = makePage();
ERP._pageSeq = 3;                 // renderShell()
ERP.markPageMounted();            // renderShell() stamps the fresh page
const inFlight = ERP.pageToken(); // a loader captures 3 ...
ERP._pageSeq = 4;                 // ... then the user navigates
ERP.markPageMounted();
ok('token captured before a rebuild goes stale', ERP.isActiveRoute('profile', inFlight) === false);

console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll page-token checks passed');
process.exit(fails ? 1 : 0);
