// Fails on names used but never defined or imported in the browser app (public/): the usual breakage when
// code moves between files, and one the browser only reports when that line runs.
// Run: cd test/lint && npm ci && npm test
import {ESLint} from 'eslint';
import globals from 'globals';
import {fileURLToPath} from 'url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({cwd: root, overrideConfigFile: true, overrideConfig: [{
  files: ['public/**/*.js'],
  ignores: ['public/lib/morphdom.js', 'public/lib/html2canvas-pro.js'],
  languageOptions: {ecmaVersion: 'latest', sourceType: 'module', globals: {...globals.browser, ...globals.serviceworker}},
  rules: {'no-undef': 'error', 'no-redeclare': 'error', 'no-import-assign': 'error', 'no-const-assign': 'error'}
}]});
const results = await eslint.lintFiles(['public/**/*.js']);
const out = (await eslint.loadFormatter('stylish')).format(results);
const errs = results.reduce((n, r) => n + r.errorCount, 0);
console.log(out || `ok: ${results.length} files, no undefined names`);
process.exit(errs ? 1 : 0);
