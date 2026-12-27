// Browser test (stand-in Firebase): the app opens even when the browser's saved storage never answers, as Safari's can, or when
// Google's sign-in script stalls. It uses the storage as usual when it's fine.
// Run: node test/smoke/stuckstorage.mjs
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  try { const b = await readFile(join(ROOT, p === '/' ? '/index.html' : p)); res.writeHead(200, {'content-type': TYPES[extname(p)] || 'text/html'}); res.end(b); } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`, DATA = 'firestore/[DEFAULT]/switchback-f1c93/main', AUTH = 'firebaseLocalStorageDb';
// Like the real ones where it matters: sign-in waits for the pop-up helper first, and storage is used only if window.indexedDB is there.
const FAKE = {
  'firebase-app.js': 'export const initializeApp = () => ({});',
  'firebase-auth.js': `export const indexedDBLocalPersistence = 1, browserLocalPersistence = 2, browserSessionPersistence = 3;
    export class browserPopupRedirectResolver { _initialize() { return window.STALL ? new Promise(() => {}) : Promise.resolve(); } }
    export function initializeAuth(app, o) { window.AUTHDB = !!window.indexedDB; const r = new o.popupRedirectResolver(); window.SECOND = () => r._initialize({}); return {ready: r._initialize({}).catch(() => {})}; }
    export const isSignInWithEmailLink = () => false, onAuthStateChanged = (a, cb) => { a.ready.then(() => cb(null)); };`,
  'firebase-firestore.js': `export const persistentMultipleTabManager = () => 0, persistentLocalCache = () => 'saved', memoryLocalCache = () => 'memory';
    export const initializeFirestore = (a, o) => { window.CACHE = o.localCache; return {}; };
    export const collection = (d, p) => ({type: 'collection'}), doc = () => ({type: 'document'}), query = x => x, where = () => 0, onSnapshot = (r, cb) => { setTimeout(() => cb({docs: [], exists: () => false})); return () => {}; };`
};
const browser = await chromium.launch(); let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
async function open(how, stuck = '') {
  const ctx = await browser.newContext({serviceWorkers: 'block'});
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const f = FAKE[r.request().url().split('/').pop()]; return f ? r.fulfill({contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}, body: f}) : r.abort(); });
  const seed = await ctx.newPage(); await seed.goto(base + 'config.js');   // a returning visitor: the databases are there already
  if (how !== 'new') await seed.evaluate(names => Promise.all(names.map(n => new Promise(ok => { const r = indexedDB.open(n, 3); r.onupgradeneeded = () => r.result.createObjectStore('s').put(1, 'k'); r.onsuccess = () => { r.result.close(); ok(); }; }))), [DATA, AUTH]);
  const page = await ctx.newPage();
  await page.addInitScript(([how, stuck]) => {
    window.STALL = how === 'google';
    const open = IDBFactory.prototype.open, tx = IDBDatabase.prototype.transaction;
    IDBFactory.prototype.open = function (n, ...a) { if (n === stuck && how === 'open') return {}; if (n === stuck && how === 'error') throw new Error('no'); return open.call(this, n, ...a); };
    IDBDatabase.prototype.transaction = function (...a) { return this.name === stuck && how === 'read' ? {objectStore: () => ({getAllKeys: () => ({})})} : tx.apply(this, a); };
  }, [how, stuck]);
  await page.goto(base);
  const up = await page.waitForSelector('#who [href], #who button', {timeout: 15000}).then(() => true, () => false);
  const got = await page.evaluate(async () => ({cache: window.CACHE, auth: window.AUTHDB, note: document.querySelector('#stucknote')?.innerText || ''}));
  return {up, ...got, page, done: () => ctx.close()};
}
await Promise.all([
  (async () => { const r = await open('fine'); check(r.up && r.cache === 'saved' && r.auth && !r.note, 'working storage is used, with no note'); await r.done(); })(),
  (async () => { const r = await open('new'); check(r.up && r.cache === 'saved' && r.auth && !r.note, 'first visit: storage is used');
    check(!(await r.page.evaluate(() => indexedDB.databases())).length, 'first visit: the check leaves no empty database behind'); await r.done(); })(),
  ...['open', 'read', 'error'].map(async how => { const r = await open(how, DATA); check(r.up && r.cache === 'memory' && r.auth && r.note && !/sign in/.test(r.note), `saved data stuck (${how}): opens without it, still signed in`); await r.done(); }),
  ...['open', 'read', 'error'].map(async how => { const r = await open(how, AUTH); check(r.up && r.cache === 'memory' && r.auth === false && /sign in again/.test(r.note), `sign-in storage stuck (${how}): opens and says to sign in again`);
    if (how === 'open') { await r.page.click('#stucknote button'); check(!await r.page.$('#stucknote'), 'OK closes the note'); } await r.done(); }),
  (async () => { const r = await open('google'); check(r.up && r.cache === 'saved' && !r.note, 'Google\u2019s sign-in script stalls: the app opens anyway');
    check(await r.page.evaluate(() => Promise.race([window.SECOND().then(() => 'done', () => 'refused'), new Promise(ok => setTimeout(ok, 5000, 'waiting'))])) === 'waiting', 'tapping Sign in still waits for the real thing'); await r.done(); })()
]);
await browser.close(); server.close();
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('all good');
