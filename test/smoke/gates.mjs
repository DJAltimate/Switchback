// Browser test for gate-by-gate scoring (demo mode, no Firebase): setup, the judge's card with two judges and with one, fixing a gate,
// the finish, comparing, and events with it off. Run: node test/smoke/gates.mjs [folder for screenshots]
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
const E = 'contests/gg', run = (id, seq) => ({uid: id, classId: 'k', courseId: 'c1', k: 0, state: 'waiting', display: 'Jordan ' + id, kid: null, present: true, tech: true, paid: true, seq});
const mine = id => get(`${E}/cards/${id}_demo-admin`), going = () => ({state: 'running', startedAt: Date.now() - 60000, pausedMs: 0, pausedAt: null, stoppedMs: null, pauseLog: []});
await edit({
  [E]: {name: 'Gate Rumble', published: true, theme: 'rumble', start: '2026-12-22', end: '2026-12-22', dates: [], classes: [{id: 'k', name: 'SCX30 Box Stock', courseId: 'c1'}], scoreButtons: B, timeLimitSec: 480, pointOut: 180, dnfScore: 180, timePenalty: 20, judgesPerRun: 2,
    courses: [{id: 'c1', name: 'Course 1', map: {gates: [], line: [], bounds: [0, 0, 1, 1], counts: {start: 2, ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, 2])), bonus: 1}}}]},
  [E + '/runs/A']: {...run('A', 1), ...going()}, [E + '/runs/B']: run('B', 2), [E + '/runs/C']: run('C', 3),
  [E + '/judges/demo-admin']: {name: 'Demo Admin', ts: 1}, [E + '/judges/j2']: {name: 'Pat', ts: 1},
  [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: seat('j2', 'Pat')}
});

const go = async h => { await page.goto(base + '#/c/gg/' + h); }, tap = s => page.click(s), fits = () => page.evaluate(() => { const r = document.querySelector('.jlrows'); return r.scrollHeight <= r.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; });
// Closing and reopening the app; demo sign-in doesn't survive a reload, so sign in again.
const reopen = async () => { await page.goto(base + '#/signin'); await page.reload(); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); await go('judge'); };
// Menu is in the top left corner and Pause on the right, far enough apart not to be tapped by mistake.
const apart = () => page.evaluate(() => { const m = document.querySelector('.jlmenu-b').getBoundingClientRect(), p = document.querySelector('#pausebtn').getBoundingClientRect(); return m.left < 30 && m.top < 30 && p.left - m.right > 100 && p.width >= 96 && p.height >= 48; });
const score = async () => Number(await page.innerText('#tot'));

// Off: the card is the one judges know, and nothing about gates is saved.
await go('judge'); await page.waitForSelector('[data-a=jp][data-b=prog]');
check(!(await page.$('.gstrip')) && (await page.$$('.jlrow')).length === 6, 'off by default: the usual six rows, no gates'); check(await apart(), 'Menu is top left, away from Pause');
await page.setViewportSize({width: 375, height: 548}); check(await fits() && await apart(), 'the usual card fits an iPhone SE'); await shot('usual-se'); await page.setViewportSize({width: 390, height: 844}); await shot('usual');
await tap('[data-a=jp][data-b=prog]'); await page.waitForTimeout(100); { const c = await mine('A'); check(c.counts.prog === 1 && !('gates' in c), 'and nothing about gates is saved'); }
// Turned on during a run: that run carries on as it was.
await edit({[E]: {gateScoring: true}}); await page.waitForTimeout(300); await reopen(); await page.waitForSelector('[data-a=jp][data-b=prog]'); check(!(await page.$('.gstrip')), 'a run already being scored isn\u2019t switched');
await edit({[E]: {gateScoring: false}, [E + '/runs/A']: {state: 'done'}});

// Setup.
await go('setup'); await page.waitForSelector('[data-p=gateScoring]'); check(!(await page.$('[data-p="courses.0.gateCount"]')), 'setup shows the choice, unticked');
await tap('[data-p=gateScoring]'); await page.waitForSelector('[data-p="courses.0.gateCount"]');
check(await page.getAttribute('[data-p="courses.0.gateCount"]', 'placeholder') === '8' && await page.$eval('#sbrows', e => [...e.querySelectorAll('input')].some(i => i.value === 'Skipped gate')), 'it takes 8 gates from the map and adds a line for skipped gates');
await tap('[data-a=savesetup]'); await until(async () => (await get(E)).gateScoring === true && (await get(E)).scoreButtons.find(b => b.id === 'gskip')?.pts === 10, 'saved, a skipped gate costing the same as a touch');

// Two judges.
await edit({[E + '/runs/B']: going()}); await go('judge'); await page.waitForSelector('.gstrip');
check((await page.$$('.jlrow')).length === 5 && await fits(), 'the card has the gates and the other five rows, nothing to scroll');
const clear = async n => { for (let i = 0; i < n; i++) { await tap('.gact .gmain'); await page.waitForTimeout(40); } };
await clear(2); await tap('.gact .gskip'); await clear(1); await tap('[data-a=jp][data-b=gate]'); await tap('[data-a=jp][data-b=roll]'); await page.waitForTimeout(100);
check(await score() === 16 && /Gate 5 cleared/.test(await page.innerText('.gact')), 'three cleared, one skipped, a touch and a rollover: 16');
{ const c = await mine('B'); check(c.gates === 'ccsc....' && c.counts.prog === 3 && c.counts.gskip === 1 && c.taps.at(-1).g === 5, 'saved with the gate each penalty happened at'); }
await edit({[E + '/cards/B_j2']: {runId: 'B', uid: 'j2', name: 'Pat', seat: 'second', counts: {prog: 4, gate: 1, roll: 1}, gates: 'cccc....', fin: false, taps: []}});
await until(async () => /gate 3 differs/.test(await page.innerText('#gpn')) && !!(await page.$('#gc_2.diff')), 'the other judge\u2019s different gate is marked'); await shot('run');
await tap('#gc_2'); await page.waitForSelector('#gc_2.sel'); check(await fits(), 'fixing a gate fits too'); await shot('fix'); await tap('[data-a=gmark][data-v=c]');
await until(async () => /gate 5 ✓/.test(await page.innerText('#gpn')) && await score() === 3, 'fixed: both judges agree and the score follows');
await reopen(); await page.waitForSelector('.gstrip'); check(await score() === 3 && (await page.$$('.gchip.c')).length === 4, 'a reload keeps the gates');
// No signal: taps still land on this phone.
await ctx.setOffline(true); await tap('.gact .gmain'); check((await mine('B')).gates === 'ccccc...' && /Offline/.test(await page.innerText('#syncrow')) && await fits(), 'gates can be marked with no signal, and the card still fits'); await ctx.setOffline(false); await tap('#gc_4'); await tap('[data-a=gmark][data-v="."]');
// A touched gate is dead: one touch, no progress, on to the next gate.
await tap('.gact .gtouch'); { const c = await mine('B'); check(c.gates === 'cccct...' && c.counts.gate === 2 && c.counts.prog === 4 && await score() === 13 && /Gate 6 cleared/.test(await page.innerText('.gact')), 'Gate touch closes the gate: one penalty, no progress, next gate up'); }
check(await page.innerText('#n_gate') === '1', 'the bonus gate touch row only counts its own'); await tap('[data-a=jm][data-b=gate]'); await tap('[data-a=jm][data-b=gate]'); check((await mine('B')).counts.gate === 1 && await page.innerText('#n_gate') === '0', 'and can\u2019t take off a gate\u2019s touch'); await tap('[data-a=jp][data-b=gate]'); await shot('touch');
await tap('#gc_4'); const row = () => page.$$eval('.gact .btn', b => b.every(x => x.scrollWidth <= x.clientWidth)); check(await fits() && await row(), 'fixing it fits');
{ const wide = await page.addStyleTag({content: "*{font-family:'DejaVu Sans'!important}"}); await page.setViewportSize({width: 375, height: 548}); check(await fits() && await row(), 'fixing it fits a wider font on an iPhone SE'); await shot('fix-wide'); await page.setViewportSize({width: 390, height: 844}); await wide.evaluate(e => e.remove()); } await shot('fix-touch'); await tap('[data-a=gmark][data-v="."]'); check(await score() === 3 && (await mine('B')).counts.gate === 1, 'taking it back takes the penalty off');
// Jumping ahead, and taking it back.
await tap('#gc_6'); await tap('[data-a=gmark][data-v=c]'); check((await mine('B')).gates === 'ccccssc.', 'clearing gate 7 from gate 5 marks 5 and 6 skipped');
await tap('#gc_6'); await tap('[data-a=gmark][data-v="."]'); for (const i of [5, 4]) { await tap('#gc_' + i); await tap('[data-a=gmark][data-v="."]'); } check((await mine('B')).gates === 'cccc....' && await score() === 3, 'and each can be put back');
// Finish.
await clear(4); check(/Finish line: stop timer/.test(await page.innerText('.gact')), 'after the last gate the button is Finish'); await clear(1);
await until(async () => (await get(E + '/runs/B')).stoppedMs > 0, 'Finish stops the clock'); const stopped = (await get(E + '/runs/B')).stoppedMs;
await tap('[data-a=jp][data-b=bonus]'); check(await score() === 8 * -3 + 15 - 5 && await fits() && !(await page.isVisible('#pausebtn')), 'the card stays open for a bonus'); await shot('finished');
await tap('#gc_F'); await tap('[data-a=gunfin]'); await until(async () => (await get(E + '/runs/B')).stoppedMs === null, 'a finish tapped by mistake restarts the clock'); await clear(1);
const time = (await get(E + '/runs/B')).stoppedMs; check(Math.abs(time - stopped) < 3000, 'without counting the time in between');
// Compare: same counts, different gates.
await edit({[E + '/cards/B_j2']: {counts: {prog: 7, gskip: 1, gate: 1, roll: 1, bonus: 1}, gates: 'cccscccc', fin: true, atFinish: {prog: 7}}});
await tap('#gc_7'); await tap('[data-a=gmark][data-v=s]'); await tap('[data-a=jfinish]'); await page.waitForSelector('.gcl');
check(/BONUS GATE TOUCH/i.test(await text()) && (await page.$$('.gcd')).length === 2 && await page.isDisabled('[data-a=jconf]') && /2 lines differ/.test(await text()), 'same counts at different gates don\u2019t match'); await shot('compare');
await tap('[data-a=gset][data-i="3"][data-v=s]'); await tap('[data-a=gset][data-i="7"][data-v=c]'); await until(async () => !(await page.isDisabled('[data-a=jconf]')), 'fixed on the compare screen');
await tap('[data-a=jback]'); await page.waitForSelector('.gstrip'); check((await get(E + '/runs/B')).stoppedMs === time, 'going back to the card after the finish leaves the clock stopped'); await tap('[data-a=jfinish]');
await tap('[data-a=jconf]'); await page.waitForTimeout(150); { const c = await mine('B'); await edit({[E + '/cards/B_j2']: {confirmed: true, sig: c.sig, atFinish: c.counts}}); }
await page.waitForSelector('#sigpad'); check(/7 of 8 gates cleared, skipped 4/.test(await text()), 'the driver sees their gates before signing'); await tap('[data-a=signone]');
await until(async () => (await get(E + '/runs/B')).state === 'done', 'and the run is submitted');
{ const s = await get(E + '/scores/B'); check(s.gates === 'cccscccc' && s.total === -21 + 10 + 15 - 5 && s.timeMs === time && s.marks.some(m => m.b === 'gate' && m.g === 6), 'the score keeps the gates, the total and where the penalties were: ' + s.total); }
// Editing the score.
await go('scores'); await tap('[data-a=editscore][data-r=B]'); await tap('[data-a=gedit][data-i="3"]'); await tap('[data-a=gedit][data-i="3"]'); await tap('[data-a=gedit][data-i="3"]'); check(await page.inputValue('#ec_gate') === '2', 'touched adds to the gate touches there'); await tap('[data-a=gedit][data-i="3"]'); await tap('[data-a=gedit][data-i="3"]'); await tap('[data-a=gedit][data-i="3"]'); await page.fill('#ereason', 'Video'); await tap('[data-a=savescore]');
await until(async () => { const s = await get(E + '/scores/B'); return s.gates === 'cccccccc' && s.counts.prog === 8 && s.counts.gskip === 0 && s.total === -24 + 10; }, 'an organizer can fix a gate afterwards');

// The other judge voids the run and starts it again: this phone starts over with it.
await edit({[E + '/seats/c1']: {lead: seat('j2', 'Pat'), second: seat('demo-admin', 'Demo Admin')}, [E + '/runs/V']: {...run('V', 9), ...going()}}); await go('judge'); await page.waitForSelector('#gc_0'); await clear(3);
await edit({[E + '/cards/V_demo-admin']: null, [E + '/runs/V']: {state: 'called', startedAt: null}}); await until(async () => /At the line/.test(await text()), 'a run voided by the other judge goes back to the line'); await edit({[E + '/runs/V']: going()});
await until(async () => /Gate 1 cleared/.test(await page.innerText('.gact').catch(() => '')), 'and its restart shows here, with a blank card');
// The other judge's phone is on an older version, without gates.
await clear(2); await edit({[E + '/cards/V_j2']: {runId: 'V', uid: 'j2', name: 'Pat', seat: 'lead', counts: {prog: 2}, taps: [], timedOut: false, timeMs: 60000, atFinish: {prog: 2}, confirmed: false, ts: 1}}); await tap('[data-a=jfinish]'); await until(async () => /Pat.s phone isn.t showing the gates/.test(await text()), 'a partner without the gates is asked to reload');
await edit({[E + '/runs/V']: {state: 'done'}, [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: seat('j2', 'Pat')}});

// Voided and started again while this phone had no signal: it never sees the driver back at the line, and its old card turns up late.
await edit({[E + '/runs/W']: {...run('W', 10), ...going()}}); await go('judge'); await page.waitForFunction(() => /Jordan W/.test(document.querySelector('.now')?.textContent)); await tap('[data-a=jp][data-b=roll]'); await clear(3);
await edit({[E + '/runs/W']: {startedAt: Date.now() - 5000}}); await until(async () => /Gate 1 cleared/.test(await page.innerText('.gact')) && await score() === 0, 'a run restarted while this phone had no signal gets a blank card');
await reopen(); await page.waitForSelector('.gstrip'); check(await score() === 0, 'and the old marks don\u2019t come back on a reload'); await clear(1); await page.waitForTimeout(100); { const c = await mine('W'); check(c.gates === 'c.......' && c.counts.prog === 1 && c.counts.roll === 0, 'nor in what is saved'); }
// Gate by gate turned off in Setup in the middle of that run: it finishes as it started, with its skipped gates still counted.
await tap('.gact [data-a=gmark][data-v=s]'); await go('setup'); await page.waitForSelector('[data-p=gateScoring]'); await tap('[data-p=gateScoring]'); check(await page.$eval('#sbrows', e => [...e.querySelectorAll('input')].some(i => i.value === 'Skipped gate')), 'turned off mid-event: the line for skipped gates stays'); await tap('.btn.big[data-a=savesetup]'); await until(async () => !(await get(E)).gateScoring, 'and it saves');
await go('judge'); await page.waitForSelector('.gstrip'); await tap('.gact [data-a=gmark][data-v=s]'); check(await score() === -3 + 20, 'the run on the course still counts its skipped gates'); await reopen(); await page.waitForSelector('.gstrip'); check(await score() === -3 + 20, 'after a reload too');
await edit({[E + '/runs/W']: {state: 'done'}, [E + '/runs/X']: {...run('X', 11), ...going()}}); await until(async () => /Jordan X/i.test(await text()) && !(await page.$('.gstrip')), 'the next run has the usual card');
await page.setViewportSize({width: 375, height: 548}); check(await fits() && (await page.$$('.jlrow')).length === 6, 'the six rows judges know, fitting an iPhone SE'); await shot('usual-after-switch'); await page.setViewportSize({width: 390, height: 844});
await edit({[E]: {gateScoring: true}, [E + '/runs/X']: {state: 'done'}});

// One judge, on an iPhone SE, with 30 gates and a point out.
await page.setViewportSize({width: 375, height: 548});
await edit({[E]: {judgesPerRun: 1, pointOut: 40, courses: [{id: 'c1', name: 'Course 1', gateCount: 30}]}, [E + '/runs/C']: going()}); await go('judge'); await page.waitForSelector('#gc_29');
check(await fits() && await apart(), '30 gates fit an iPhone SE' + (await fits() ? '' : ': on screen are ' + await page.evaluate(() => [...document.body.children].filter(x => x.getBoundingClientRect().height).map(x => `${x.id || x.tagName} ${x.innerText.slice(0, 80)}`).join(' | ')))); { const wide = await page.addStyleTag({content: "*{font-family:'DejaVu Sans'!important}"}); check(await fits(), 'and with a wider font'); await wide.evaluate(e => e.remove()); } await tap('[data-a=jchrome]'); check(await page.isVisible('a[href="#/c/gg/info"]'), 'Menu still opens the tabs'); await tap('[data-a=jchrome]'); 
// The published schedule can be a step behind (it comes from an organizer's phone) and still list this run as next. That
// used to put a seat message above the card in the middle of the run, leaving two of the five scoring rows on screen.
const stale = {id: 'C', courseId: 'c1', state: 'waiting', present: true, uid: 'C', display: 'Jordan C', judges: [null]};
await edit({[E + '/live/schedule']: {rows: [stale], at: Date.now()}});
check(!(await page.isVisible('#swp')) && await fits(), 'no seat message in the middle of a run');
// Shown, looked at and put away in one go: any save redraws these messages, which would take the made-up one away first.
const msgShows = () => page.evaluate(() => { const el = document.getElementById('brk'); el.hidden = false; el.textContent = 'Someone needs a break'; const on = el.getBoundingClientRect().height > 0; el.hidden = true; el.textContent = ''; return on; });
check(!(await msgShows()), 'other messages wait too'); await tap('[data-a=jchrome]'); check(await msgShows(), 'and are there under Menu'); await tap('[data-a=jchrome]');
await clear(11); await page.waitForTimeout(100);
check(await page.$eval('#gc_11', e => { const a = e.getBoundingClientRect(); return a.left > 0 && a.right < innerWidth; }), 'the strip follows the driver to gate 12'); await shot('se');
await tap('#gc_16'); await tap('[data-a=gmark][data-v=c]'); await until(async () => /POINT OUT/.test(await text()), 'five gates passed over reach the point out');
await tap('[data-a=jundo]'); await page.waitForSelector('.gstrip'); await until(async () => (await get(E + '/runs/C')).stoppedMs === null && (await get(E + '/scores/C')).gates === 'c'.repeat(11) + '.'.repeat(19), 'undo takes back the tap and restarts the clock');
await tap('[data-a=jfinish]'); await page.waitForSelector('[data-a=jsubmit]'); check(/11 of 30 gates cleared$/m.test(await text()), 'stopped early: gates never reached cost nothing');

// Practice.
await go('practice'); await tap('[data-a=pstart]'); await page.waitForSelector('.gstrip'); await clear(2); check(/Gate 3 cleared/.test(await page.innerText('.gact')), 'practice runs have the gates too');
await tap('[data-a=pexit]');
// With bonus obstacles after the finish line.
await page.setViewportSize({width: 390, height: 844});
await edit({[E]: {bonusAfter: 1, pointOut: 180, courses: [{id: 'c1', name: 'Course 1', gateCount: 4}]}, [E + '/runs/C']: {state: 'done'}, [E + '/runs/D']: {...run('D', 4), ...going()}}); await go('judge'); await page.waitForSelector('#gc_3');
check(/Stopped early/.test(await page.textContent('#stopbtn')), 'the bottom button is for a run that stops early'); await clear(2); await tap('.gact .gmain'); await tap('.gact .gtouch'); await clear(1); await page.waitForSelector('.jlfin');
// This failed once in some 500 runs (2026-12-25) and couldn't be repeated, so a failure prints what was saved for every run.
const saved = () => page.evaluate(() => JSON.stringify([document.querySelector('#tabbody').innerText.slice(0, 200), Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => /^contests\/gg\/(runs|scores|seats)\//.test(k)).map(([k, v]) => [k.slice(12), [v.state, v.stoppedMs, v.gates, v.lead?.uid]]))]));
await tap('[data-a=bmark][data-v=m]'); { const ok = await score() === -9 + 10 - 5 && (await get(E + '/runs/D')).stoppedMs > 0; check(ok, 'the finish goes to the bonus step' + (ok ? '' : ': ' + await saved())); }
await tap('[data-a=junfin]'); await page.waitForSelector('.gstrip'); await until(async () => (await get(E + '/runs/D')).stoppedMs === null && (await get(E + '/scores/D'))?.gates === 'ccct' && await score() === 1, 'and back, with the gates as they were');
await clear(1); await page.waitForSelector('.jlfin'); await tap('[data-a=bmark][data-v=m]'); await reopen(); await page.waitForSelector('.jlfin'); check(await score() === -4, 'a reload comes back to the bonus step');
await tap('[data-a=jfinish]'); await page.waitForSelector('[data-a=jsubmit]'); check(/3 of 4 gates cleared, touched 4/.test(await text()), 'the review says which gate was touched');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
