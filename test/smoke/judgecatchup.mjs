// Browser test: the judge's screen catches up by itself (1) when the next driver's rest ends, in demo mode, and (2) when the server
// refused its live feeds because the judge's PIN was still saving (stand-in Firebase). Run: node test/smoke/judgecatchup.mjs
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), ctx = await browser.newContext({viewport: {width: 390, height: 844}});
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000);
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin');
await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
const E = 'contests/jc', REST = (1 * 0.6 + 90) * 1000, run = o => ({uid: 'ann', classId: 'k', courseId: 'c1', k: 0, display: 'Ann B.', kid: null, present: true, tech: true, paid: true, seq: 1, ...o});
await other.evaluate(([E, docs]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(docs).forEach(([k, v]) => { d[E + k] = v; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [E, {
  '': {name: 'Rest Rumble', published: true, start: '2026-12-22', end: '2026-12-22', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: 'Stock', courseId: 'c1'}], scoreButtons: [{id: 'gate', label: 'Gate touch', pts: 10}], timeLimitSec: 1, judgesPerRun: 1, minGap: 1},
  '/entries/ann': {uid: 'ann', name: 'Ann Bell', counts: {k: 2}, present: true},
  '/runs/ann_k_0': run({state: 'done', finishedAt: Date.now() - REST + 12000}), '/runs/ann_k_1': run({k: 1, state: 'waiting', seq: 2}),   // 12 seconds of rest left
  '/live/start': {at: Date.now() - 60e3},   // calls wait for this
  '/judges/demo-admin': {name: 'Demo Admin', ts: 1}, '/seats/c1': {lead: {uid: 'demo-admin', name: 'Demo Admin'}}
}]);
await page.goto(base + '#/c/jc/judge');
check(await page.waitForSelector('text=Nobody is ready', {timeout: 6000}).catch(() => null), 'while the only driver left is resting, nobody is ready');
check(await page.waitForSelector('[data-a=st][data-v=called]', {timeout: 20000}).catch(() => null), 'the Call button appears by itself when their rest ends');

// ---- (2) the real store code with a stand-in Firebase that refuses a feed at first
const FAKE = {
  'firebase-app.js': 'export const initializeApp = () => ({});',
  'firebase-auth.js': 'export const indexedDBLocalPersistence = 1, browserLocalPersistence = 2, browserSessionPersistence = 3, initializeAuth = () => ({}); export class browserPopupRedirectResolver { _initialize() { return Promise.resolve(); } }',
  'firebase-firestore.js': `export const persistentMultipleTabManager = () => 0, persistentLocalCache = () => 0, memoryLocalCache = () => 0, initializeFirestore = () => ({}), collection = (d, p) => ({type: 'collection', p}), doc = (d, p) => ({type: 'document', p});
    window.ASKED = {}; export const onSnapshot = (r, cb, no) => { const n = ASKED[r.p] = (ASKED[r.p] || 0) + 1; setTimeout(() => n < 3 ? no({code: 'permission-denied'}) : cb({docs: [{id: 'c1', data: () => ({ok: 1})}]})); return () => {}; };`
};
const live = await browser.newContext({serviceWorkers: 'block'});
await live.route(/^https?:\/\/(?!localhost)/, r => { const f = FAKE[r.request().url().split('/').pop()]; return f ? r.fulfill({contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}, body: f}) : r.abort(); });
await live.route('**/config.js', r => r.fulfill({contentType: 'text/javascript', body: 'export const firebaseConfig = {apiKey: "x"}, SITE_NAME = "Switchback";'}));
const p2 = await live.newPage(); await live.route('**/blank', r => r.fulfill({contentType: 'text/html', body: ''})); await p2.goto(base + 'blank');
const got = await p2.evaluate(async () => { const {init} = await import('/lib/store.js'), db = await init(), seen = {}; db.watchRetry('contests/a/seats', l => { seen.retry = l.length; }); db.watch('contests/a/other', () => { seen.plain = 1; }); db.watchRetry('contests/a/left', () => { seen.left = 1; })();
  await new Promise(r => setTimeout(r, 4500)); return {seen, asked: window.ASKED}; });
check(got.seen.retry === 1 && got.asked['contests/a/seats'] === 3, 'a refused judge feed is asked for again until the server allows it ' + JSON.stringify(got));
check(got.asked['contests/a/other'] === 1 && got.asked['contests/a/left'] === 1, 'other feeds, and feeds of a page that was left, are not');
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'judge catch-up ok'); process.exit(fails ? 1 : 0);
