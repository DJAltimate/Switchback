// Browser test (demo mode, slow reads): the My garage tabs open at once after the first one, pick up what changed, and
// still load while an event is running and its record keeps changing. Run: node test/smoke/garagespeed.mjs [folder for screenshots]
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public'), SHOTS = process.argv[2] || '';
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path));
    // Every read takes 0.3 s, like a phone on a slow connection.
    if (path === '/lib/store.js') body = String(body).replace('impl = DEMO ? demo() : await firebase();', `$&
      for (const k of ['get', 'list', 'listWhere']) { const f = impl[k].bind(impl); impl[k] = async (...a) => { await new Promise(r => setTimeout(r, 300)); return f(...a); }; }`);
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1});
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
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');


const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v) d[k] = {...d[k], ...v}; else delete d[k]; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const get = p => page.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p), text = () => page.innerText('#tabbody'), shot = async n => { if (SHOTS) await page.screenshot({path: join(SHOTS, n + '.png')}); };
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 30 && !(ok = await fn()); i++) await page.waitForTimeout(100); check(ok, msg); };

const docs = {'competitions/gs': {name: 'Speed Club', published: true, seasonsMigrated: true}, 'profiles/demo-admin/private/goals': {list: []}, 'rivals/demo-admin~riv': {from: 'demo-admin', to: 'riv', status: 'on', at: 1}};
const rows = [['demo-admin', 1], ['riv', 2]].map(([u, p]) => ({runId: u, uid: u, driver: u + '#self', name: u, place: p, total: p * 5, beat: 2 - p, others: 1, counts: {gate: p}, marks: [], timeMs: 200000 + p, carId: 'g1', carName: 'Goat'}));
for (let i = 0; i < 6; i++) { const c = 'contests/gs' + i, ran = i < 4;
  docs[c] = {name: 'Speed ' + i, compId: 'gs', published: true, start: `2026-0${i + 1}-05`, end: `2026-0${i + 1}-05`, dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: 'Mod', courseId: 'c1'}], scoreButtons: [], prizeFinal: ran ? {k: 1} : {}};
  docs[c + '/entries/demo-admin'] = {uid: 'demo-admin', name: 'Demo Admin', counts: {k: 1}, present: true};
  if (ran) docs[c + '/results/k'] = {classId: 'k', name: 'Mod', scale: '1/24', at: 1, limitMs: 480000, buttons: [{id: 'gate', label: 'Gate', pts: 10}], judges: {}, rows}; }
await edit(docs); await page.waitForTimeout(500);
// Open a tab and look at it a moment later, well before any read can have answered.
const READY = {stats: '.ms-tiles', goals: '[data-gsa=goaladd]', badges: '.bdg', trucks: '.ms-picks', rivals: '.ms-big', card: '.dcard'};
const tap = async t => { await page.click(`.tabs a[href="#/me/${t}"]`); await page.waitForTimeout(80); return !!(await page.$(READY[t])) && await page.$eval('.tab.on', e => e.getAttribute('href')) === '#/me/' + t; };
await page.goto(base + '#/me/goals'); check(!!(await page.$('.tabs a[href="#/me/stats"]')), 'the tabs are there while the first page loads');
await page.waitForSelector(READY.goals);
for (const t of ['stats', 'trucks', 'goals']) check(await tap(t), t + ' opens at once');
for (const t of ['badges', 'rivals', 'card']) { await tap(t); await page.waitForSelector(READY[t]); }
for (const t of ['goals', 'badges', 'rivals', 'card', 'stats', 'goals']) check(await tap(t), t + ' opens at once the second time');

// What is shown first is checked again behind it.
await tap('stats'); await page.waitForTimeout(4500); check(/^4$/.test(await page.innerText('.ms-tile b')), 'four events so far');
await edit({'contests/gs4': {prizeFinal: {k: 1}}, 'contests/gs4/results/k': docs['contests/gs0/results/k'], 'profiles/demo-admin/private/goals': {list: [{id: 'g1', driver: 'self', type: 'gate', target: 3, season: '', from: '2026-01-01'}]}});
await page.waitForFunction(() => document.querySelector('.ms-tile b')?.textContent === '5'); check(true, 'new results appear without leaving the page');
await tap('goals'); await page.waitForSelector('[data-gsa=goaldel]'); check(true, 'a goal added on another device appears');

// An event is running: its record changes several times a second.
const stir = setInterval(() => edit({'contests/gs5': {tick: Date.now()}}).catch(() => {}), 200);
await page.reload(); await page.waitForTimeout(600);
if (!(await page.$('[data-a=out]'))) { await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); }
await page.goto(base + '#/me/goals'); check(await page.waitForSelector('[data-gsa=goaladd]').then(() => true, () => false), 'goals load while an event is running');
await page.evaluate(() => { document.querySelector('[data-gsa=goaladd]').dataset.same = '1'; }); await page.waitForTimeout(1500);
check(!!(await page.$('[data-same]')), 'the page isn\u2019t redrawn under your finger when nothing changed'); clearInterval(stir);
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
