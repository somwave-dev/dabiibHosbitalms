/* The staff form's duplicate warning, run the way the page runs it.
 *
 * Saving a person who is already on file used to look like Save did nothing: the
 * box only carried a note, so the click was swallowed with no way to reach the
 * record that stopped it. `bindDuplicateEmployeeWarn()` now answers with the row
 * on file, and Save reads `data-duplicate` / `data-duplicateMessage` before it
 * posts. This check lifts the real function out of pages.js, gives it a tiny DOM
 * and a fake API, and drives it the way typing and clicking do.
 *
 * Run: node tools/staff-dup-warning-check.js */

const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail) => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (!pass && detail ? '  — ' + detail : ''));
};

const file = path.join(__dirname, '..', 'frontend', 'assets', 'js', 'pages', 'pages.js');
const src = fs.readFileSync(file, 'utf8');

/** Copy one top-level `function name(...) {...}` out of the page, `async` and all. */
function grab(name) {
  let start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  if (src.slice(Math.max(0, start - 6), start) === 'async ') start -= 6;
  // Skip the parameter list first: `{ ignoreId } = {}` would otherwise look like
  // the opening brace of the body.
  let i = src.indexOf('(', start);
  let parens = 0;
  for (; i < src.length; i++) {
    if (src[i] === '(') parens++;
    else if (src[i] === ')' && --parens === 0) break;
  }
  let depth = 0;
  for (i = src.indexOf('{', i); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const suggestedFn = grab('loginSuggestion');
const warnFn = grab('bindDuplicateEmployeeWarn');
ok('the page still defines loginSuggestion()', !!suggestedFn);
ok('the page still defines bindDuplicateEmployeeWarn()', !!warnFn);

const helpers = vm.runInNewContext((suggestedFn || '') + '\n;({ loginSuggestion })', {});
const { loginSuggestion } = helpers;

// ---- the username the form proposes ------------------------------------------

ok('a name becomes first.last', loginSuggestion('Amina', 'Okello') === 'amina.okello', loginSuggestion('Amina', 'Okello'));
ok('extra spaces and case are folded', loginSuggestion('  AMINA ', ' okello ') === 'amina.okello', loginSuggestion('  AMINA ', ' okello '));
ok('punctuation becomes a separator', loginSuggestion('Amina-Jane', "O'Kello") === 'amina-jane.o.kello', loginSuggestion('Amina-Jane', "O'Kello"));
ok('one name is enough', loginSuggestion('Amina', '') === 'amina');
ok('no name, no username', loginSuggestion('', '') === '');

// ---- a DOM small enough to be honest ----------------------------------------

function makeInput(value) {
  const listeners = {};
  return {
    value,
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire(ev) { (listeners[ev] || []).forEach((fn) => fn()); },
  };
}

function makeBox() {
  const classes = new Set(['d-none']);
  return {
    dataset: {},
    innerHTML: '',
    handlers: {},
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    addEventListener(ev, fn) { this.handlers[ev] = fn; },
    scrollIntoView() {},
  };
}

function harness(rows, { ignoreId, fail } = {}) {
  const first = makeInput('Amina');
  const last = makeInput('Okello');
  const email = makeInput('amina@example.test');
  const phone = makeInput('0777000111');
  const box = makeBox();
  const el = {
    querySelector(sel) {
      return {
        '[name="first_name"]': first,
        '[name="last_name"]': last,
        '[name="email"]': email,
        '[name="phone"]': phone,
        '#dupEmployeeWarn': box,
      }[sel] || null;
    },
  };
  const calls = { urls: [], opened: [] };
  const AppAPI = {
    get(url) {
      calls.urls.push(url);
      return fail ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { rows } });
    },
  };
  const UI = {
    rowsFrom: (res) => (res && res.data && (res.data.rows || (Array.isArray(res.data) ? res.data : []))) || [],
    esc: (v) => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    error: () => {},
  };
  const Pages = { employeeForm: (arg) => { calls.opened.push(arg); return Promise.resolve(); } };
  const ctx = { AppAPI, UI, Pages, setTimeout, clearTimeout, URLSearchParams };
  const bind = vm.runInNewContext((warnFn || '') + '\n;bindDuplicateEmployeeWarn', ctx);
  const ready = bind(el, ignoreId ? { ignoreId } : {});
  return { el, box, first, last, email, phone, calls, ready };
}

const ROW = { id: 7, first_name: 'Amina', last_name: 'Okello', employee_no: 'EMP-00010' };

(async () => {
  // ---- the box says who is already on file, and offers that record -----------

  const h = harness([ROW]);
  await h.el.dupCheck();
  ok('a matching person raises the duplicate flag', h.box.dataset.duplicate === '1', h.box.dataset.duplicate);
  ok('the box knows which record it is', h.box.dataset.employeeId === '7', h.box.dataset.employeeId);
  ok('the message names the person and their number',
    /Already on file/.test(h.box.dataset.duplicateMessage || '')
      && /Amina Okello/.test(h.box.dataset.duplicateMessage)
      && /EMP-00010/.test(h.box.dataset.duplicateMessage),
    h.box.dataset.duplicateMessage);
  ok('the box is visible', !h.box.classList.contains('d-none'));
  ok('the box offers to open the record', /data-dup-open="7"/.test(h.box.innerHTML));
  ok('the button names the person', /Open Amina Okello/.test(h.box.innerHTML));
  ok('the probe asks for a duplicate check',
    h.calls.urls.length === 1
      && /dup_probe=1/.test(h.calls.urls[0])
      && /phone_eq=0777000111/.test(h.calls.urls[0])
      && /name_key=Amina%7COkello/.test(h.calls.urls[0]),
    h.calls.urls[0]);

  // ---- "Open Amina Okello" loads that record instead of a new one -----------

  let prevented = false;
  h.box.handlers.click({
    preventDefault: () => { prevented = true; },
    target: { closest: (sel) => (sel === '[data-dup-open]' ? { getAttribute: () => '7' } : null) },
  });
  await new Promise((r) => setTimeout(r, 0));
  ok('clicking Open opens that employee', h.calls.opened.length === 1 && String(h.calls.opened[0].id) === '7',
    JSON.stringify(h.calls.opened));
  ok('clicking Open leaves the form alone', prevented === true);
  ok('opening the record clears the box', h.box.classList.contains('d-none') && h.box.innerHTML === '');

  // ---- the row that was just saved is not a duplicate of itself -------------

  const own = harness([ROW], { ignoreId: 7 });
  await own.el.dupCheck();
  ok('the staff row this form just saved is ignored',
    own.box.classList.contains('d-none') && own.box.dataset.duplicate !== '1', own.box.dataset.duplicate);

  const others = harness([{ ...ROW, id: 9, employee_no: 'EMP-00011' }], { ignoreId: 7 });
  await others.el.dupCheck();
  ok('another person with the same details still warns', others.box.dataset.duplicate === '1');

  const retargeted = harness([{ ...ROW, id: 9 }]);
  await retargeted.el.dupCheck();
  ok('a plain form warns about the same row', retargeted.box.dataset.duplicate === '1');
  retargeted.el.setDupIgnore(9);
  await retargeted.el.dupCheck();
  ok('setDupIgnore() makes the saved row its own record',
    retargeted.box.classList.contains('d-none') && retargeted.box.dataset.duplicate !== '1');

  // ---- a quiet probe leaves Save free to post -------------------------------

  const clear = harness([]);
  await clear.el.dupCheck();
  ok('no match, no flag', clear.box.classList.contains('d-none') && clear.box.dataset.duplicate !== '1');

  const offline = harness([], { fail: true });
  await offline.el.dupCheck();
  ok('a failed probe does not block Save',
    offline.box.classList.contains('d-none') && offline.box.dataset.duplicate !== '1');

  const blank = harness([ROW]);
  [blank.first, blank.last, blank.email].forEach((inp) => { inp.value = ''; });
  blank.phone.value = '0777';
  await blank.el.dupCheck();
  ok('an empty form asks nothing', blank.calls.urls.length === 0, blank.calls.urls.join(', '));
  ok('an empty form clears the box', blank.box.classList.contains('d-none') && blank.box.dataset.duplicate !== '1');

  // ---- the page wires it once, and Save reads the answer -------------------

  const bindings = (src.match(/bindDuplicateEmployeeWarn\(/g) || []).length;
  ok('the staff form binds the warning exactly once', bindings === 2, bindings + ' occurrences (1 definition + 1 call)');
  const guarded = src.indexOf('await modalEl.dupCheck()');
  const posted = src.indexOf("AppAPI.post('/employees'");
  ok('Save re-asks before posting the person', guarded > 0 && posted > 0 && guarded < posted, guarded + ' vs ' + posted);
  ok('Save stops on the duplicate instead of posting', /dupBox\.dataset\.duplicate === '1'/.test(src));
  ok('the warning guards an edit as well as a new person',
    /if \(dupBox\) \{/.test(src) && !/if \(!isEdit && dupBox\)/.test(src));
  ok('Save points the probe at the row it just saved', /setDupIgnore\(savedId\)/.test(src));

  console.log(fails === 0 ? 'OK — all checks passed' : 'FAILED — ' + fails + ' check(s) failed');
  process.exit(fails === 0 ? 0 : 1);
})();

