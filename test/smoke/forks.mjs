// Browser test for bonus gates on a fork (demo mode, no Firebase): the Crawlagon import, Setup, the judge's card, comparing, editing
// a score and practice. Run: node test/smoke/forks.mjs [folder for screenshots]
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
import worker from '../../src/worker.js';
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
await page.addInitScript(() => { try { window.heardEdit = JSON.parse(localStorage.getItem('rcc_demo') || '{}')['test/edit']?.n || 0; } catch (e) {} addEventListener('storage', e => { if (e.key === 'rcc_demo') setTimeout(() => { window.heardEdit = JSON.parse(e.newValue || '{}')['test/edit']?.n || 0; }); }); });
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin');
await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');


const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
// Waits until the app's page has heard of the change: on a slow computer the next step could otherwise run on the old data.
let edits = 0;
// The app can save at the same moment from what it had before, which wipes the change out of the store: then it's made again.
const edit = async patch => { edits++; for (let i = 0; i < 5; i++) { await other.evaluate(([patch, n]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v) d[k] = {...d[k], ...v}; else delete d[k]; }); d['test/edit'] = {n}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [patch, edits]); await page.waitForFunction(n => window.heardEdit >= n, edits); if (await page.evaluate(n => JSON.parse(localStorage.getItem('rcc_demo'))['test/edit']?.n >= n, edits)) return; } };
const get = p => page.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p), text = () => page.innerText('#tabbody'), shot = async n => { if (SHOTS) await page.screenshot({path: join(SHOTS, n + '.png')}); };
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 30 && !(ok = await fn()); i++) await page.waitForTimeout(100); check(ok, msg); };
const seat = (uid, name) => ({uid, name});
const B = [{id: 'prog', label: 'Progress (gate cleared)', pts: -3}, {id: 'gate', label: 'Gate touch', pts: 10}, {id: 'roll', label: 'Rollover', pts: 5}, {id: 'hoj', label: 'Hand of Judge', pts: 10}, {id: 'lava', label: 'LAVA!!!', pts: 20}, {id: 'bonus', label: 'BONUS', pts: -5}];
const E = 'contests/gg', run = (id, seq) => ({uid: id, classId: 'k', courseId: 'c1', k: 0, state: 'waiting', display: 'Jordan ' + id, kid: null, present: true, tech: true, paid: true, seq});
const mine = id => get(`${E}/cards/${id}_demo-admin`), going = () => ({state: 'running', startedAt: Date.now() - 60000, pausedMs: 0, pausedAt: null, stoppedMs: null, pauseLog: []});
await edit({
  [E]: {name: 'Gate Rumble', published: true, theme: 'rumble', start: '2026-12-22', end: '2026-12-22', dates: [], classes: [{id: 'k', name: 'SCX30 Box Stock', courseId: 'c1'}], scoreButtons: B, timeLimitSec: 480, pointOut: 180, dnfScore: 180, timePenalty: 20, judgesPerRun: 2,
    gateScoring: true, bonusAfter: 0, courses: [{id: 'c1', name: 'Course 1'}]},
  [E + '/runs/A']: {...run('A', 1), ...going()}, [E + '/runs/B']: run('B', 2), [E + '/runs/C']: run('C', 3),
  [E + '/judges/demo-admin']: {name: 'Demo Admin', ts: 1}, [E + '/judges/j2']: {name: 'Pat', ts: 1},
  [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: seat('j2', 'Pat')}
});

const go = async h => { await page.goto(base + '#/c/gg/' + h); }, tap = s => page.click(s), fits = () => page.evaluate(() => { const r = document.querySelector('.jlrows'); return r.scrollHeight <= r.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; });
// Closing and reopening the app; demo sign-in doesn't survive a reload, so sign in again.
const reopen = async () => { await page.goto(base + '#/signin'); await page.reload(); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); await go('judge'); };
const score = async () => Number(await page.innerText('#tot'));

// A course with a gate, a fork (1 bonus gate on the driving line, 2 the other way), and two more gates; plus a marker with no partner.
const mk = (t, x, y) => ({id: `t-gate-markers-by-altimate-rc-gate-${t}-stl`, pos: [x, y], dz: 0}), pair = (t, x, y) => [mk(t, x, y - 80), mk(t, x, y + 80)];
const course = {format: 'crawlagon-course', dline: [0, 300, 500, 700, 900, 1100, 1300, 1500].map(x => [x, 0, 0]), dforks: [[[500, 0, 0], [500, 400, 0], [900, 400, 0], [900, 0, 0]]],
  pieces: [...pair('s', 100, 0), ...pair('01', 400, 0), ...pair('02', 1000, 0), ...pair('03', 1200, 0), ...pair('f', 1400, 0), ...pair('b', 700, 0), ...pair('b', 600, 400), ...pair('b', 800, 400), mk('b', 3000, 0)]};
const link = 'https://builder.crawlagon3d.com/#course=z1.' + Buffer.from(await new Response(new Blob([JSON.stringify(course)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
await ctx.route('**/api/crawlagon*', async r => { const q = r.request(), a = await worker.fetch(new Request('https://x' + new URL(q.url()).pathname, {method: q.method(), body: q.postData()}), {}, {}); await r.fulfill({status: a.status, contentType: 'application/json', body: await a.text()}); });
const act = () => page.$$eval('.gact .btn', b => b.map(x => x.textContent.trim())), bonus = (k, v) => tap(`[data-a=gbonus][data-v="${v}"]${k === null ? '' : `[data-i="${k}"]`}`), clear = i => tap(`[data-a=gmark][data-v=c][data-i="${i}"]`);
const counts = async id => { const c = (await mine(id)).counts; return [c.prog || 0, c.gate || 0, c.bonus || 0].join(); };

// Setup: the import finds the fork, says what it left out, and the numbers can be changed.
await go('setup'); await page.waitForSelector('#cg_0', {state: 'attached'}); await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
await page.fill('#cg_0', link); await tap('[data-a=cgimport]'); await page.waitForSelector('.bonusrow'); const val = f => page.inputValue(`[data-p="courses.0.bonus.0.${f}"]`);
check(await val('after') === '1' && await val('a') === '1' && await val('b') === '2', 'the import finds the fork after gate 1: 1 bonus gate or 2');
check(/3 gates, with bonus gates after gate 1.*1 bonus marker isn\u2019t part of a gate/.test(await page.evaluate(() => document.body.textContent)), 'and says a marker was left out'); await page.locator('.bonusrow').scrollIntoViewIfNeeded(); await shot('fork-setup');
await page.fill('[data-p="courses.0.bonus.0.b"]', '3'); await page.locator('[data-p="courses.0.bonus.0.b"]').blur(); await tap('[data-a=addbonus]'); await page.waitForFunction(() => document.querySelectorAll('.bonusrow').length === 2); await tap('[data-a=delbonus][data-k="1"]');
await tap('[data-a=savesetup]'); await until(async () => JSON.stringify((await get(E)).courses[0].bonus) === '[{"after":1,"a":1,"b":3}]', 'the corrected fork is saved');

// The card.
await go('judge'); await page.waitForSelector('.gstrip'); check(await page.$$eval('.gchip', c => c.map(x => x.textContent).join('')) === '1B23F' && !(await page.$('[data-a=jp][data-b=gate]')), 'the fork sits between gates 1 and 2, and no separate touch row');
await clear(0); check((await act()).join() === '1 bonus gate,3 bonus gates' && /which way/.test(await text()), 'after gate 1 the judge picks the way the driver went'); check(await fits(), 'the fork fits a phone'); await shot('fork-pick');
await bonus(null, 'b'); check((await act()).join() === 'Missed,Gate touch,Bonus 1 of 3 made', 'then marks the first bonus gate'); await shot('fork-mark');
await page.setViewportSize({width: 375, height: 548}); await page.addStyleTag({content: ':root{--body:"DejaVu Sans"!important;--head:"DejaVu Sans"!important}'}); check(await fits() && await page.$$eval('.gact .btn', b => b.every(x => x.scrollWidth <= x.clientWidth + 1)), 'it fits an iPhone SE in a wide font'); await page.setViewportSize({width: 390, height: 844});
await bonus(0, 'x'); await bonus(1, 'm'); check(await score() === -3 - 5, 'a missed one costs nothing and the next still counts'); await bonus(2, 't'); check(await score() === -8 + 10 && await counts('A') === '1,1,1', 'a touch is a gate touch with no bonus');
check((await act()).at(-1) === 'Gate 2 cleared', 'then gate 2'); await reopen(); await page.waitForSelector('.gstrip'); check((await act()).at(-1) === 'Gate 2 cleared' && await score() === 2, 'a reload keeps it');
await tap('#gc_B0'); await bonus(null, 'redo'); check(await score() === -3, 'marking the stop again takes its points back'); await bonus(null, 'b'); await bonus(0, 'm'); await bonus(1, 'm'); await bonus(2, 'm'); check(await score() === -18 && (await act()).at(-1) === 'Gate 2 cleared', 'three made is three bonuses');
await tap('[data-a=jp][data-b=bonus]'); check(await score() === -23 && await page.innerText('#n_bonus') === '1', 'a bonus tapped on its own row is counted apart'); await tap('[data-a=jm][data-b=bonus]'); await tap('[data-a=jm][data-b=bonus]'); check(await score() === -18, 'and minus can\u2019t take away a bonus gate');

// Two judges: the other card has one bonus gate touched instead.
const theirs = {runId: 'A', uid: 'j2', name: 'Pat', seat: 'second', counts: {prog: 3, gate: 1, bonus: 2}, gates: 'ccc|1:1:3:bmmt', fin: true, taps: [], timedOut: false, pointOut: false, ts: Date.now(), confirmed: false, atFinish: {prog: 3, gate: 1, bonus: 2}};
await edit({[E + '/cards/A_j2']: theirs}); await until(async () => /bonus differs/.test(await page.innerText('#gpn')), 'the partner\u2019s different bonus gate shows while scoring');
await clear(1); await clear(2); await tap('[data-a=gfin]'); await tap('[data-a=jfinish]'); await page.waitForSelector('.gcd'); check(/Bonus after gate 1/.test(await text()) && await page.isDisabled('[data-a=jconf]'), 'the compare screen shows the stop that differs'); await shot('fork-compare');
await tap('[data-a=gset][data-k="0"][data-i="2"][data-v=t]'); await until(async () => !(await page.$('.gcd')) && !(await page.isDisabled('[data-a=jconf]')), 'fixing it there makes the cards match'); check(await counts('A') === '3,1,2', 'with the counts to go with it');
await tap('[data-a=jconf]'); await until(async () => (await mine('A')).confirmed === true, 'and it can be confirmed');

// An organizer fixing a finished score.
await edit({[E + '/runs/B']: {state: 'done'}, [E + '/scores/B']: {runId: 'B', classId: 'k', courseId: 'c1', display: 'Jordan B', counts: {prog: 3, gate: 0, gskip: 0, bonus: 1}, gates: 'ccc|1:1:3:am', total: -14, base: -14, penalty: 0, status: 'final', timeMs: 60000, ts: 1, marks: []}});
await go('scores'); await page.waitForSelector('[data-a=editscore][data-r=B]'); await tap('[data-a=editscore][data-r=B]'); await page.waitForSelector('.gbe'); await tap('.gbe [data-k="0"]:not([data-i])'); await tap('.gbe [data-i="0"]'); await tap('.gbe [data-i="1"]'); await tap('.gbe [data-i="1"]');
check(await page.inputValue('#ec_bonus') === '1' && await page.inputValue('#ec_gate') === '1', 'editing a score changes its bonus gates and the counts follow'); await shot('fork-edit');

// Practice, with the ways named in the builder.
{ const [co] = (await get(E)).courses; await edit({[E]: {courses: [{...co, bonus: [{after: 1, a: 1, b: 3, an: 'Easier', bn: 'Harder'}]}]}}); }
await go('practice'); await tap('[data-a=pstart]'); await page.waitForSelector('.gstrip', {timeout: 9000}); await clear(0); check((await act()).join() === 'Easier1 bonus gate,Harder3 bonus gates', 'the ways show their names'); await bonus(null, 'a'); await bonus(0, 'm'); check(/-8 pts/.test(await text()) && (await act()).at(-1) === 'Gate 2 cleared', 'practice runs have the fork too');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
