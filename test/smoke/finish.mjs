// Browser test for the finish line step (demo mode, no Firebase): bonus obstacles after the timer stops, with two judges and with one,
// a finish tapped too soon, reloads, and events without them. Run: node test/smoke/finish.mjs [folder for screenshots]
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
const E = 'contests/fin', run = (id, seq) => ({uid: id, classId: 'k', courseId: 'c1', k: 0, state: 'waiting', display: 'Jordan Whitfield ' + id, kid: null, present: true, tech: true, paid: true, seq});
const mine = id => get(`${E}/cards/${id}_demo-admin`), going = () => ({state: 'running', startedAt: Date.now() - 60000, pausedMs: 0, pausedAt: null, stoppedMs: null, pauseLog: []});
await edit({
  [E]: {name: 'Finish Rumble', published: true, theme: 'rumble', start: '2026-12-22', end: '2026-12-22', dates: [], classes: [{id: 'k', name: 'SCX30 Box Stock', courseId: 'c1'}], scoreButtons: B, timeLimitSec: 480, pointOut: 180, dnfScore: 180, timePenalty: 20, judgesPerRun: 2,
    courses: [{id: 'c1', name: 'Course 1', map: {gates: [], line: [], bounds: [0, 0, 1, 1], counts: {start: 2, ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, 2])), bonus: 1}}}]},
  [E + '/runs/A']: {...run('A', 1), ...going()}, [E + '/runs/B']: run('B', 2), [E + '/runs/C']: run('C', 3),
  [E + '/judges/demo-admin']: {name: 'Demo Admin', ts: 1}, [E + '/judges/j2']: {name: 'Pat', ts: 1},
  [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: seat('j2', 'Pat')}
});

const go = async h => { await page.goto(base + '#/c/fin/' + h); }, tap = s => page.click(s), fits = () => page.evaluate(() => { const r = document.querySelector('.jlrows,.borows'); return r.scrollHeight <= r.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; });
// Closing and reopening the app; demo sign-in doesn't survive a reload, so sign in again.
const reopen = async () => { await page.goto(base + '#/signin'); await page.reload(); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); await go('judge'); };
// Menu is in the top left corner and Pause on the right, far enough apart not to be tapped by mistake.
const apart = () => page.evaluate(() => { const m = document.querySelector('.jlmenu-b').getBoundingClientRect(), p = document.querySelector('#pausebtn').getBoundingClientRect(); return m.left < 30 && m.top < 30 && p.left - m.right > 100 && p.width >= 96 && p.height >= 48; });
const score = async () => Number(await page.innerText('#tot'));

const made = (i, v) => tap(`[data-a=bmark][data-i="${i}"][data-v=${v}]`), label = () => page.textContent('#stopbtn');
// Off: one step, as before.
await go('judge'); await page.waitForSelector('#stopbtn'); check(await label() === 'Finish: stop timer & compare' && await apart(), 'no bonus after the finish: the button stops the timer and compares; Menu is top left, away from Pause');
await page.setViewportSize({width: 375, height: 548}); check(await fits() && await apart(), 'the usual card fits an iPhone SE'); { const wide = await page.addStyleTag({content: "*{font-family:'DejaVu Sans'!important}"}); check(await fits(), 'and with a wider font'); await wide.evaluate(e => e.remove()); } await shot('usual-se'); await page.setViewportSize({width: 390, height: 844}); await shot('usual');
await tap('[data-a=jfinish]'); await page.waitForSelector('[data-a=jconf]'); { const c = await mine('A'); check(!('fin' in c) && c.atFinish, 'straight to comparing, and nothing about the bonus is saved'); }
await edit({[E + '/runs/A']: {state: 'done'}});
// Setup.
await go('setup'); await page.waitForSelector('[data-p=bonusAfter]'); check(await page.inputValue('[data-p=bonusAfter]') === '0', 'setup starts at 0');
await page.fill('[data-p=bonusAfter]', '2'); await tap('[data-a=savesetup]'); await until(async () => (await get(E)).bonusAfter === 2, 'the number is saved');
// Two judges, two obstacles.
await edit({[E + '/runs/B']: going()}); await go('judge'); await page.waitForSelector('#stopbtn'); check(await label() === 'Finish line: stop timer' && await fits(), 'the button now says the finish line stops the timer');
await tap('[data-a=jp][data-b=prog]'); await tap('[data-a=jp][data-b=bonus]'); await tap('[data-a=jfinish]'); await page.waitForSelector('.jlfin');
await until(async () => (await get(E + '/runs/B')).stoppedMs > 0, 'the timer stops'); const time = (await get(E + '/runs/B')).stoppedMs;
check((await page.$$('.bofin')).length === 2 && !(await page.$('[data-a=jp]')) && !(await page.$('#pausebtn')) && /Course run is over/.test(await text()) && await fits(), 'only the two bonus obstacles are left to score');
await made(0, 'm'); await made(1, 'm'); check(await score() === -3 - 15, 'both made: two more bonuses'); await made(1, 'x'); check(await score() === -3 - 10, 'one changed to missed'); await made(1, 'x'); check(await score() === -3 - 10, 'tapping the same answer twice changes nothing'); await shot('bonus');
{ const c = await mine('B'), s = await get(E + '/scores/B'); check(c.fin === true && c.after === 'mx' && c.counts.bonus === 2 && !c.atFinish && s.timeMs === time && s.after === 'mx', 'saved on the card and the score'); }
await reopen(); await page.waitForSelector('.jlfin'); check(await page.getAttribute('[data-a=bmark][data-i="0"][data-v=m]', 'aria-pressed') === 'true' && await score() === -13, 'a reload comes back to the same step');
await ctx.setOffline(true); await made(1, 'm'); check((await mine('B')).after === 'mm' && await fits(), 'works with no signal'); await ctx.setOffline(false); await made(1, 'x');
// Too soon.
await tap('[data-a=junfin]'); await page.waitForSelector('#stopbtn'); await until(async () => (await get(E + '/runs/B')).stoppedMs === null, 'a finish tapped too soon restarts the timer');
{ const c = await mine('B'); check(await score() === -8 && c.fin === false && c.counts.bonus === 1, 'and takes back only the bonus marked after it'); }
await tap('[data-a=jfinish]'); await page.waitForSelector('.jlfin'); await until(async () => (await get(E + '/runs/B')).stoppedMs > 0, 'finished again'); const t2 = (await get(E + '/runs/B')).stoppedMs; check(Math.abs(t2 - time) < 3000, 'without the time in between');
// Compare, back, confirm.
await edit({[E + '/cards/B_j2']: {runId: 'B', uid: 'j2', name: 'Pat', seat: 'second', counts: {prog: 1, bonus: 2}, fin: true, after: 'xm', taps: [], atFinish: {prog: 1, bonus: 2}, confirmed: false}});
await until(async () => /Pat: 2/.test(await page.innerText('.bopn')), 'the other judge\u2019s bonus count shows');
await tap('[data-a=jfinish]'); await page.waitForSelector('[data-a=jconf]'); check(await page.isDisabled('[data-a=jconf]'), 'a different bonus count has to be settled');
await tap('[data-a=cp][data-b=bonus]'); await until(async () => !(await page.isDisabled('[data-a=jconf]')), 'fixed on the compare screen');
await tap('[data-a=jback]'); await page.waitForSelector('.jlfin'); check((await mine('B')).after === 'm.' && (await get(E + '/runs/B')).stoppedMs === t2, 'going back shows the same bonus, with the timer still stopped');
await tap('[data-a=jfinish]'); await tap('[data-a=jconf]'); await page.waitForTimeout(150); { const c = await mine('B'); await edit({[E + '/cards/B_j2']: {confirmed: true, sig: c.sig}}); }
await page.waitForSelector('#sigpad'); await tap('[data-a=signone]'); await until(async () => (await get(E + '/runs/B')).state === 'done', 'signed and submitted');
{ const s = await get(E + '/scores/B'); check(s.total === -13 && s.timeMs === t2 && s.counts.bonus === 2, 'the final score has the finish line time and the bonus'); }
// The second judge finishes first, then the lead stops the timer.
await edit({[E + '/seats/c1']: {lead: seat('j2', 'Pat'), second: seat('demo-admin', 'Demo Admin')}, [E + '/runs/C']: going()}); await page.waitForSelector('#stopbtn'); check(await label() === 'Course run is over' && !(await page.$('#pausebtn')), 'the second judge\u2019s button doesn\u2019t say it stops the timer');
await tap('[data-a=jfinish]'); await page.waitForSelector('.jlfin'); check((await get(E + '/runs/C')).stoppedMs == null && /Pat hasn/.test(await page.innerText('#finst')), 'and it doesn\u2019t'); await edit({[E + '/runs/C']: {stoppedMs: 61000}}); await until(async () => /final/.test(await page.innerText('#finst')) && /1:01/.test(await page.innerText('#tm')), 'the lead\u2019s time shows when they stop it');
await tap('[data-a=junfin]'); await page.waitForSelector('#stopbtn'); check((await get(E + '/runs/C')).stoppedMs === 61000, 'going back doesn\u2019t touch the lead\u2019s timer'); await edit({[E + '/runs/C']: {state: 'done'}});
// One judge, an iPhone SE, one obstacle, out of time.
await page.setViewportSize({width: 375, height: 548});
await edit({[E]: {judgesPerRun: 1, bonusAfter: 1, timeLimitSec: 30}, [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: null}, [E + '/runs/D']: {...run('D', 4), ...going()}}); await reopen(); await page.waitForSelector('#stopbtn');
await until(async () => /Time.s up: stop timer/.test(await label()), 'out of time: the button says so'); check(await fits(), 'and it fits');
await tap('[data-a=jfinish]'); await page.waitForSelector('.jlfin'); check((await page.$$('.bofin')).length === 1 && await fits(), 'one obstacle fits an iPhone SE'); await shot('bonus-se');
await made(0, 'm'); await reopen(); await page.waitForSelector('.jlfin'); check((await get(E + '/scores/D')).after === 'm' && /0:30/.test(await page.innerText('#tm')), 'a reload keeps it with one judge too');
await tap('[data-a=jfinish]'); await page.waitForSelector('[data-a=jsubmit]'); check(/BONUS \u00d7 1/.test(await text()), 'then the score to review'); await tap('[data-a=jsubmit]'); await tap('[data-a=signone]'); await until(async () => { const s = await get(E + '/scores/D'); return s.status === 'final' && s.timeMs === 30000 && s.counts.bonus === 1; }, 'and the final score');
// Practice.
await go('practice'); await tap('[data-a=pstart]'); await page.waitForSelector('[data-a=pstop]'); await tap('[data-a=pstop]'); await made(0, 'm'); check(/-5 pts/.test(await text()), 'practice has the step too'); await tap('[data-a=pdone]'); await page.waitForSelector('#sigpad');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
