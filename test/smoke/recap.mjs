// Browser test for finished events on Home (demo mode, no Firebase): an organizer's screen saves the recap once every class
// is final, Home shows the winners card and Latest results, and reopening a class hides them.
// Run: node test/smoke/recap.mjs [folder for screenshots]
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


const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), docs = {};
const BTNS = [{id: 'prog', label: 'Progress (Gate Cleared)', pts: -3}, {id: 'gate', label: 'Gate touch', pts: 10}, {id: 'lava', label: 'LAVA!!!', pts: 20}];
const NAMES = ['1/30 & 1/32 Stock', '1/30 & 1/32 Modified', '1/24th Scale Stock', '1/24th Scale Modified', '1/18th Scale Stock', '1/18th Scale Modified', 'Small Tile MAX', 'XL Tile MAX'];
const event = (id, name, date, n, final) => {
  const classes = NAMES.slice(0, n).map((x, i) => ({id: 'k' + i, name: x, courseId: i === 7 ? 'c2' : 'c1'}));
  docs['contests/' + id] = {name, compId: 'rc', published: true, start: date, end: date, tz: 'America/Chicago', dates: [], courses: [{id: 'c1', name: 'Standard Tile'}, {id: 'c2', name: 'XL Tile'}], classes, scoreButtons: BTNS, judgesPerRun: 1, prizeFinal: Object.fromEntries(classes.filter((_, i) => final || i).map(k => [k.id, 5]))};
  classes.forEach((k, i) => ['Sam T.', 'Riley K.', 'Turbo (Sam T.)', 'Jo M.'].forEach((who, j) => { const rid = `${k.id}_${j}`, place = (j + i) % 4;
    docs[`contests/${id}/runs/${rid}`] = {uid: 'u' + (j === 2 ? 0 : j), kid: j === 2 ? 0 : null, kidId: j === 2 ? 'k1' : '', classId: k.id, courseId: k.courseId, state: 'done', display: who, carNumber: String(j * 9 + 3), present: true, seq: 1};
    docs[`contests/${id}/scores/${rid}`] = {runId: rid, classId: k.id, display: who, status: 'final', counts: {prog: 8, ...(place === 3 ? {lava: 1} : {})}, total: -24 + (place === 3 ? 20 : 0), timeMs: 90000 + place * 1400 + i * 100, ts: 1}; }));
};
// Everyone at e1 has a registration: u0 (with a child nobody was asked about) was at the December event, u3 is new and u1 walked in.
const ent = (uid, x) => { docs[`contests/e1/entries/${uid}`] = {uid, name: uid, email: '', adult: true, young: 0, present: true, judge: 'no', counts: {k0: 1}, self: {k0: 1}, kidCounts: {}, kidIds: [], ts: 1, ...x}; };
ent('u0', {name: 'Sam T.', young: 1, counts: {k0: 2}, kidCounts: {k0: [1]}, kidConsent: true, kidNames: ['Turbo'], kidIds: ['k1'], answers: {prev: 'No'}}); ent('u1', {name: 'Riley K.', prev: false}); ent('u3', {name: 'Jo M.', answers: {prev: 'No'}});
docs['competitions/rc'] = {name: 'Rumble Club', published: true, seasonsMigrated: true};
docs['seasons/rc-s1'] = {compId: 'rc', name: 'This season', start: day(-30), end: day(60), published: true, points: [25]};
docs['seasons/rc-s0'] = {compId: 'rc', name: 'Last season', start: day(-120), end: day(-60), published: true, points: [25]};
event('e1', 'Rumble January', day(-3), 8, false); event('e2', 'Rumble December', day(-20), 5, true); event('e0', 'Rumble Autumn', day(-80), 3, true);
docs['contests/e3'] = {name: 'Rumble February', compId: 'rc', published: true, start: day(20), end: day(20), dates: [], courses: [], classes: [], scoreButtons: []};
docs['contests/e1'].vote = {state: 'done', winners: {'1/24': 'u3'}, winnerTrucks: {'1/24': {uid: 'u3', carName: 'Rust <b>Bucket</b>', display: 'Jo M.', carNumber: '30'}}};
const other = await ctx.newPage(); await other.goto(base + 'favicon.svg');
docs['contests/e1/ssEntries/u3'] = {uid: 'u3', scale: '1/24', carName: 'Rust Bucket', photo: await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#7a8f6a'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#8a4f2e'; g.fillRect(80, 120, 240, 90); return c.toDataURL('image/jpeg', .7); })};
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const recap = id => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k]?.recap || null, 'contests/' + id);
const saved = (id, want = true) => page.waitForFunction(([k, want]) => !!JSON.parse(localStorage.getItem('rcc_demo'))[k]?.recap === want, ['contests/' + id, want]).then(() => true, () => false);
const text = sel => page.innerText(sel).catch(() => ''), home = async () => { await page.goto(base + '#/'); await page.waitForSelector('h1'); await page.waitForTimeout(300); };
const shot = async n => { if (SHOTS) { await page.evaluate(() => { document.querySelectorAll('#toast,#inst').forEach(x => { x.style.visibility = 'hidden'; }); }); await page.screenshot({path: join(SHOTS, n + '.png'), fullPage: true}); } };
await edit(docs);

await home(); check(!(await page.$('.latest')), 'no Latest results before any winners are out');
check(/results being finalized/i.test(await text('.rcp-s[href*="/e1/"]')), 'a past event with a class still open says its results are being finalized');
for (const id of ['e0', 'e2']) { await page.goto(`${base}#/c/${id}/dash`); check(await saved(id), `opening ${id} as its organizer saves the recap`); }
await page.goto(base + '#/c/e1/dash'); await page.waitForTimeout(3000); check(!(await recap('e1')), 'no recap while a class is not final');
await edit({'contests/e1': {prizeFinal: Object.fromEntries(NAMES.map((_, i) => ['k' + i, 5]))}}); check(await saved('e1'), 'marking the last class final saves the recap');
const r = await recap('e1'); check(r.runs === 32 && r.drivers === 4 && r.courses.map(c => c.runs).join() === '28,4' && r.gates === 256 && r.lava === 8, 'its totals are right');

check(r.first === 0, 'earlier results outweigh a form that says first time');
await home(); await page.waitForSelector('.latest .rcp-b img'); check(!/first-time/.test(await text('.latest')), 'no first-time line when there are none');
// Without earlier results the answers count, and one missing answer holds the number back until the desk fills it in.
await edit({'contests/e2': {compId: 'other'}, 'contests/e0': {compId: 'other'}}); await home(); await page.goto(base + '#/c/e1/checkin'); await page.waitForSelector('[data-f=first]');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('rcc_demo'))['contests/e1'].recap.first === null); check(/Ask 2: first time\?/.test(await text('#ckstats')), 'no count while somebody wasn\u2019t asked, and the desk says who is left');
await page.click('[data-f=first]'); await page.waitForTimeout(200); check(!/Jo M\./.test(await text('#cklist')) && /Riley K\./.test(await text('#cklist')), 'only those registrations are listed');
for (const u of ['u1', 'u0']) { if (!(await page.$(`[data-ft][data-id=${u}]`))) await page.click(`[data-a=tog][data-id=${u}]`); if (u === 'u0') await shot('desk-ask'); await page.click(`[data-ft="${u === 'u0' ? 1 : 0}"][data-id=${u}]${u === 'u0' ? '[data-kid="0"]' : ''}`); await page.waitForTimeout(300); }
check(await page.waitForFunction(() => JSON.parse(localStorage.getItem('rcc_demo'))['contests/e1'].recap.first === 3).then(() => true, () => false), 'then the count is saved'); check(!/first time\?/.test(await text('#ckstats')), 'and nobody is left to ask');
await edit({'contests/e2': {compId: 'rc'}, 'contests/e0': {compId: 'rc'}}); await home(); await page.waitForSelector('.latest .rcp-b img'); let t = await text('.latest');
check(/32\s*runs/.test(t) && /28\s*Standard Tile/.test(t) && /XL Tile MAX\s*#12 Riley K\./.test(t) && /8 trips into the LAVA/.test(t) && /closest finish 1\.4 s/.test(t) && /3 first-time drivers/.test(t), 'the winners card shows runs, winners and the fun numbers');
check(t.includes('Rust <b>Bucket</b>'), 'Best in Show shows with its photo, names as plain text');
check((await page.$$('.latest .rcp')).length === 1 && (await page.$$('.latest .rcp-m')).length === 2, 'the newest event is in full, the others one line each');
const order = await page.$$eval('.compgrp a.card', l => l.map(a => a.getAttribute('href').split('/')[2])); check(order.join() === 'e3,e1,e2', 'upcoming events come first, then finished ones');
check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off a phone screen'); await shot('home-phone');
await page.setViewportSize({width: 1200, height: 900}); const [a, b] = await page.evaluate(() => ['.homecols>div', '.latest'].map(s => document.querySelector(s).getBoundingClientRect().x)); check(b > a + 300, 'on a wide screen Latest results sits beside the events'); await shot('home-wide'); await page.setViewportSize({width: 390, height: 844});
await page.selectOption('.seasonpick select', 'past'); await page.waitForTimeout(200); check(/Rumble Autumn/i.test(await text('.compgrp .rcp')), 'a past season lists its events as winners cards');
await page.goto(base + '#/k/rc'); await page.waitForSelector('a.rcp-s'); check((await page.$$('a.rcp-s')).length === 2, 'the competition page shows finished events the same way');

// Setup keeps the recap; a corrected score updates it; reopening hides it
await page.goto(base + '#/c/e1/setup'); await page.waitForSelector('[data-a=savesetup]'); await page.click('[data-a=savesetup]'); await page.waitForTimeout(400); check(!!(await recap('e1')), 'saving Setup keeps the recap');
await edit({'contests/e1/scores/k0_3': {total: -99}}); await page.waitForTimeout(3000); check((await recap('e1'))?.classes[0].winners[0].name === 'Jo M.', 'a corrected score updates the winner');
await home(); await page.selectOption('.seasonpick select', 'current'); await edit({'contests/e1': {prizeFinal: Object.fromEntries(NAMES.map((_, i) => ['k' + i, i ? 5 : null]))}}); await page.waitForTimeout(700); check(/Rumble December/i.test(await text('.latest .rcp')) && /finalized/i.test(await text('.rcp-s[href*="/e1/"]')), 'reopening a class hides that event\'s winners at once');
await page.goto(base + '#/c/e1/dash'); check(await saved('e1', false), 'and the saved recap is cleared');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
