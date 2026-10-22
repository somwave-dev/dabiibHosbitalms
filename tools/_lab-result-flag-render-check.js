/* Headless check for the lab result flag badge.
 *
 * The server classifies every result it returns (`result_flag`), and the page
 * must trust that answer before falling back to its own reading of the value.
 * The page cannot be loaded whole in Node (it needs UI/AppAPI), so the three
 * flag helpers are lifted from the real source and executed as they ship.
 *
 * Run: node tools/_lab-result-flag-render-check.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let fails = 0;
const ok = (name, pass, detail) => {
  if (!pass) fails++;
  console.log((pass ? '  ok   ' : '  FAIL ') + name + (!pass && detail ? '  — ' + detail : ''));
};

const file = path.join(__dirname, '..', 'frontend', 'assets', 'js', 'pages', 'clinic-lab.js');
const src = fs.readFileSync(file, 'utf8');

/** Copy one top-level `function name(...) {...}` out of the page, braces balanced. */
function grab(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const parts = ['labParseNumericRange', 'labResultFlag', 'labFlagClass', 'labFlagTitle'].map((name) => {
  const fn = grab(name);
  ok('page still defines ' + name + '()', !!fn);
  return fn || '';
});
const helpers = vm.runInNewContext(
  parts.join('\n\n') + '\n;({ labResultFlag, labFlagClass, labFlagTitle })',
  {}
);
const { labResultFlag, labFlagClass, labFlagTitle } = helpers;

// ---- the server's answer wins ------------------------------------------------

const flagOf = (item) => labResultFlag(item);
ok('server "low" becomes L', flagOf({ result_value: '90', reference_range: '70-110', result_flag: 'low' }) === 'L');
ok('server "high" becomes H', flagOf({ result_value: '90', reference_range: '70-110', result_flag: 'high' }) === 'H');
ok('server "abnormal" becomes A', flagOf({ result_value: 'Negative', reference_range: 'Negative', result_flag: 'abnormal' }) === 'A');
ok('the server flag is trusted over the local reading', flagOf({ result_value: '90', reference_range: '70-110', result_flag: 'high' }) === 'H');
ok('an unexpected server flag becomes A', flagOf({ result_value: '90', reference_range: '70-110', result_flag: 'outside' }) === 'A');
ok('no server flag, in range, no badge', flagOf({ result_value: '90', reference_range: '70-110' }) === '');

// ---- the fallback keeps older payloads working -------------------------------

ok('fallback flags a high number', flagOf({ result_value: '118', reference_range: '70 – 110' }) === 'H');
ok('fallback flags a low number', flagOf({ result_value: '64', reference_range: '70 – 110' }) === 'L');
ok('fallback leaves an in-range number alone', flagOf({ result_value: '100', reference_range: '70 – 110' }) === '');
ok('fallback flags a qualitative positive', flagOf({ result_value: 'Positive', reference_range: 'Negative' }) === 'A');
ok('fallback leaves a matching negative alone', flagOf({ result_value: 'Negative', reference_range: 'Negative' }) === '');
ok('fallback ignores narrative results', flagOf({ result_value: 'See report', reference_range: 'Normal' }) === '');
ok('no result, no badge', flagOf({ result_value: '', reference_range: '70-110' }) === '');

// ---- one class + one explanation per flag ------------------------------------

ok('H uses the high style', labFlagClass('H') === 'high');
ok('L uses the low style', labFlagClass('L') === 'low');
ok('A uses the abnormal style', labFlagClass('A') === 'abnormal');
ok('H explains itself', /above/i.test(labFlagTitle('H')));
ok('L explains itself', /below/i.test(labFlagTitle('L')));
ok('A explains itself', /abnormal/i.test(labFlagTitle('A')));
ok('no flag, no explanation', labFlagTitle('') === '');

// ---- every badge in the page goes through the shared class -------------------

const badges = (src.match(/is-\$\{labFlagClass\(/g) || []).length;
ok('all four badges use labFlagClass()', badges === 4, 'found ' + badges);
ok('no badge branches on a single letter any more', !src.includes("=== 'H' ? 'high' : 'low'"));
ok('the printed report has an abnormal style', src.includes('.lab-rep-flag.is-abnormal'));

console.log(fails === 0 ? '\nOK lab-result-flag-render-check' : '\nFAILED lab-result-flag-render-check (' + fails + ')');
process.exit(fails === 0 ? 0 : 1);
