// Browser smoke test: things done the wrong way. The app not loading, full phone storage, nonsense typed into Setup, and
// scores, drivers and classes changed after a class is final.
// Demo mode, like tabs.mjs. Run: node test/smoke/misuse.mjs
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json'};

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (path === '/') path = '/index.html';
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: process.env.SHOTS ? 2 : 1});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());   // demo sign-in asks OK = admin
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());   // nothing leaves the machine
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });

let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

// ---- the app can't load, then can ----
let off = true; await page.route(/\/lib\/scoring\.js/, r => off ? r.abort() : r.continue());
await page.goto(base); await page.waitForSelector('#stuck'); check(true, 'a part of the app didn\u2019t arrive: the page says so'); errors.length = 0;
off = false; await page.waitForSelector('[data-a=google], a[href^="#/c/"], a[href="#/signin"]', {timeout: 15000}); check(!(await page.$('#stuck')), 'and it starts by itself once it can');

await page.goto(base + '#/signin'); await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = v; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k), settle = () => page.waitForTimeout(400), day = new Date().toISOString().slice(0, 10), E = 'contests/mis';
const who = ['Ann', 'Ben', 'Cat'], run = (n, i) => ({[`${E}/entries/e${i}`]: {uid: 'e' + i, name: n + ' Lee', adult: true, young: 0, self: {s: 1}, counts: {s: 1}, present: true, free: 0, judge: 'no', ts: i + 1},
  [`${E}/runs/e${i}_s_0`]: {uid: 'e' + i, classId: 's', courseId: 'c1', k: 0, kid: null, display: n + ' L.', present: true, tech: true, paid: true, seq: i, state: 'done', finishedAt: i + 1},
  [`${E}/scores/e${i}_s_0`]: {runId: `e${i}_s_0`, classId: 's', courseId: 'c1', display: n + ' L.', status: 'final', total: i * 10, base: i * 10, penalty: 0, timedOut: false, pointOut: false, timeMs: 60000, counts: {g: i}, ts: i + 1}});
await edit({'competitions/mc': {name: 'Mis Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: []},
  [E]: {compId: 'mc', name: 'Misuse', published: true, regMode: 'open', regOpen: true, start: day, end: day, dates: [], timeLimitSec: 180, scoreButtons: [{id: 'g', label: 'Gate', pts: 10}], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}], classes: [{id: 's', name: 'Stock', courseId: 'c1', feeAdult: 10, feeYoung: 5, limit: null, rules: ''}]},
  [E + '/prizes/p1']: {title: 'Kit', award: {type: 'place', classId: 's', place: 1}}, ...run(who[0], 0), ...run(who[1], 1), ...run(who[2], 2)});
await settle(); const go = async t => { await page.goto(base + '#/c/mis/' + t); await settle(); }, winner = async () => (await doc(E + '/prizes/p1')).winner?.uid, box = () => page.innerText('.modal');

// ---- after a class is final ----
await go('prizes'); await page.click('[data-pz=final][data-k=s]'); await settle(); check(await winner() === 'e0', 'the class is final: Ann wins');
await go('scores'); await page.click('[data-a=editscore][data-r=e0_s_0]'); await page.fill('#et', '-5'); await page.fill('#ereason', 'Video'); await page.click('[data-a=savescore]'); check((await doc(E + '/scores/e0_s_0')).timeMs === 60000, 'a time below zero isn\u2019t saved');
await page.fill('#et', '60'); await page.fill('#ec_g', '5'); await page.click('[data-a=savescore]'); await page.waitForSelector('.modal'); check(/Ann L\. \u2192 Ben L\./.test(await box()), 'her score is fixed: it says who would win now, and asks');
check(await winner() === 'e0', 'nothing changes until someone says so'); await page.click('.modal [data-ask=ok]'); await settle(); check(await winner() === 'e1', 'then the prize goes to the new winner');
await go('checkin'); await page.fill('#q', 'Ben'); await settle(); if (!await page.$('[data-a=delentry][data-id=e1]')) await page.click('[data-a=tog][data-id=e1]'); await page.click('[data-a=delentry][data-id=e1]'); await page.waitForSelector('.modal'); check(/1 score/.test(await box()), 'deleting a driver who has a score says so');
await page.click('.modal [data-ask=ok]'); await page.waitForFunction(() => /Update the prizes/i.test(document.querySelector('.modal')?.innerText || '')); await page.click('.modal [data-ask=ok]'); await settle(); check(!await doc(E + '/scores/e1_s_0') && await winner() === 'e2', 'and takes them out of the results and the prizes');

// ---- Setup ----
await go('setup'); await page.waitForSelector('[data-p="classes.0.feeAdult"]'); const save = async () => { await page.click('[data-a=savesetup] >> nth=0'); await settle(); return page.innerText('#savemsg'); };
await page.fill('[data-p="classes.0.feeAdult"]', '-10'); check(/Stock can\u2019t be below zero/.test(await save()) && (await doc(E)).classes[0].feeAdult === 10, 'a fee below zero isn\u2019t saved, and it says why');
await page.fill('[data-p="classes.0.feeAdult"]', '12'); await page.click('[data-a=delcourse][data-i="0"]'); check(/still has Stock/.test(await page.innerText('#toast')), 'a course with classes on it can\u2019t be removed'); await save(); check((await doc(E)).classes[0].feeAdult === 12 && (await doc(E)).courses.length === 2, 'a good change saves');

check(!errors.length, 'no errors on the page' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'misuse ok'); process.exit(fails ? 1 : 0);
