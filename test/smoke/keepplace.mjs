// Browser test (demo mode): a driver unticked at check-in by mistake gets their place back, and a class moved to another
// course in Setup takes its waiting runs along. Run: node test/smoke/keepplace.mjs
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path)); if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`, browser = await chromium.launch(), ctx = await browser.newContext({viewport: {width: 1100, height: 850}});
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0; const check = (ok, msg, x = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + msg, ok ? '' : x); if (!ok) fails++; };
await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
const E = 'contests/kp', other = await ctx.newPage(); await other.goto(base + 'config.js');
const names = ['Ann', 'Bob', 'Cam'], docs = {'': {name: 'Place Rumble', compId: 'mrr', published: true, start: '2026-12-22', end: '2026-12-22', dates: [], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}], classes: [{id: 'k', name: 'Stock', courseId: 'c1', feeAdult: 10, feeYoung: 5}, {id: 'm', name: 'Modified', courseId: 'c2', feeAdult: 10, feeYoung: 5}], scoreButtons: [{id: 'gate', label: 'Gate touch', pts: 10}], timeLimitSec: 300, judgesPerRun: 1, minGap: 1}};
names.forEach((n, i) => { const u = n.toLowerCase(); docs[`/entries/${u}`] = {uid: u, name: n + ' Bell', adult: true, young: 0, self: {k: 1}, counts: {k: 1}, present: true, ts: i}; docs[`/runs/${u}_k_0`] = {uid: u, classId: 'k', courseId: 'c1', k: 0, display: n + ' B.', kid: null, state: i ? 'waiting' : 'done', present: true, tech: true, paid: true, seq: i + 1}; });
await other.evaluate(([E, docs]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(docs).forEach(([k, v]) => { d[E + k] = v; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [E, docs]);
const run = u => other.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], `${E}/runs/${u}_k_0`), until = async f => { for (let i = 0; i < 40; i++) { if (await f()) return true; await page.waitForTimeout(100); } return false; };

await page.goto(base + '#/c/kp/checkin'); await page.fill('#q', 'Bob'); const here = page.locator('#cklist .card', {hasText: 'Bob Bell'}).locator('[data-a=here]');
await here.click(); check(await until(async () => !(await run('bob')).present), 'Bob is unticked by mistake'); await here.click(); check(await until(async () => (await run('bob')).present), 'and ticked again');
check((await run('bob')).seq === 2, 'Bob keeps his place in line', await run('bob'));
await page.goto(base + '#/c/kp/setup'); const sel = '[data-p="classes.0.courseId"]'; await page.waitForSelector(sel, {state: 'attached'});
await page.evaluate(s => { const e = document.querySelector(s); e.value = 'c2'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); document.querySelector('[data-a=savesetup]').click(); }, sel);
check(await until(async () => (await run('bob')).courseId === 'c2' && (await run('cam')).courseId === 'c2'), 'the waiting runs move with their class', [await run('bob'), await run('cam')]);
check((await run('ann')).courseId === 'c1', 'a finished run stays on the course it was driven on'); check((await run('bob')).seq === 2, 'and the places stay the same');
check(!errors.length, 'no page errors', errors.join('|')); console.log(fails ? fails + ' failed' : 'keep place ok'); await browser.close(); server.close(); process.exit(fails ? 1 : 0);
