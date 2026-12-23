// The app waits for its database rules on deploy (scripts/rules-live.mjs). Run: node test/ruleslive.test.mjs
import assert from 'assert/strict';
import {readFileSync} from 'fs';
import {markOf, stamped, shouldWait, waitFor} from '../scripts/rules-live.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8'), rules = read('firestore.rules'), mark = markOf(rules);

assert.match(mark, /^r[0-9a-f]{20}$/); assert.equal(markOf(rules.replace(/\n/g, '\r\n')), mark); assert.notEqual(markOf(rules + ' '), mark, 'any change makes a new mark');
const out = stamped(rules);
assert.ok(out.includes(`'contacts', 'answers', '${mark}'];`) && out.replace(`, '${mark}'`, '') === rules, 'only the mark is added');
assert.throws(() => stamped(out), 'never marked twice');

const main = {WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main'};
assert.ok(shouldWait(main)); for (const e of [{}, {...main, WORKERS_CI_BRANCH: 'claude/x'}, {...main, SKIP_RULES_WAIT: '1'}]) assert.ok(!shouldWait(e));

const run = async (answers, limit = 60e3) => { let t = 0, n = 0, url = ''; const ok = await waitFor(mark, {get: async u => { url = u; const a = answers[Math.min(n++, answers.length - 1)]; if (a === 'down') throw new Error('no network'); return {status: a}; }, sleep: async ms => { t += ms; }, now: () => t, limit, log: () => {}}); return {ok, n, url}; };
let r = await run([404]); assert.deepEqual([r.ok, r.n], [true, 1], 'rules that are already live: no wait'); assert.ok(r.url.endsWith('/rulesVersion/' + mark));
r = await run([403, 'down', 500, 404]); assert.deepEqual([r.ok, r.n], [true, 4], 'keeps asking until they are');
r = await run([403]); assert.equal(r.ok, false, 'gives up in the end, and the app stays as it was');

assert.ok(/"command":\s*"node scripts\/rules-live\.mjs wait && node scripts\/stamp-build\.mjs"/.test(read('wrangler.jsonc')), 'every deploy waits first');
const yml = read('.github/workflows/rules.yml'); assert.ok(yml.indexOf('rules-live.mjs stamp') > 0 && yml.indexOf('rules-live.mjs stamp') < yml.indexOf('deploy --only firestore:rules'), 'the published copy is marked');
console.log('rules live: all tests passed');
