// Browser smoke test: runs the app in demo mode (no Firebase) in headless Chromium, signs in as the demo
// admin and opens every contest tab, failing on any uncaught error. Run: node test/smoke/tabs.mjs
// Needs Playwright with Chromium installed; CI installs it outside the repo and points NODE_PATH at it.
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
const ctx = await browser.newContext({viewport: {width: 390, height: 844}});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());   // demo sign-in asks OK = admin
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());   // nothing leaves the machine
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });

let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin');
await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/');
await page.waitForSelector('a[href^="#/c/"]', {timeout: 10000});
const cid = (await page.getAttribute('a[href^="#/c/"]', 'href')).split('/')[2];
check(!!cid, 'home lists a demo contest ' + cid);

const TABS = ['info', 'register', 'live', 'schedule', 'results', 'media', 'judge', 'dash', 'checkin', 'run', 'scores', 'prizes', 'shine', 'setup'];
for (const t of TABS) {
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/${t}`);
  await page.waitForTimeout(400);
  const ok = await page.evaluate(() => !!document.querySelector('#tabbody') && !document.querySelector('#tabbody .sk'));
  check(ok && errors.length === before, `tab ${t} draws` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}
// Live updates must patch the page in place: a button someone is pressing and a section they opened stay put.
// A second tab writes to the demo data, which reaches this tab the same way a Firestore update would.
const other = await ctx.newPage();
await other.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await other.goto(base + 'favicon.svg');
const bump = () => other.evaluate(cid => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), k = `contests/${cid}/live/state`;
  d[k] = {...(d[k] || {}), smokeTick: (d[k]?.smokeTick || 0) + 1}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, cid);
for (const t of ['info', 'live', 'schedule', 'results', 'dash', 'run', 'judge', 'checkin', 'prizes', 'media']) {
  await page.goto(`${base}#/c/${cid}/${t}`); await page.waitForTimeout(400);
  const marked = await page.evaluate(() => { const b = document.querySelector('#tabbody button, #tabbody a.btn') || document.querySelector('#tabbody > *'); if (b) b.__smoke = 1;
    const d = document.querySelector('#tabbody details'); if (d) { d.open = !d.open; d.__smoke = d.open; } return {b: !!b, d: !!d}; });
  const before = errors.length; await bump(); await page.waitForTimeout(400);
  const kept = await page.evaluate(() => { const b = document.querySelector('#tabbody button, #tabbody a.btn') || document.querySelector('#tabbody > *'), d = document.querySelector('#tabbody details');
    return {b: !!b && b.__smoke === 1, d: !!d && d.__smoke === d.open}; });
  check(errors.length === before && marked.b && kept.b && (!marked.d || kept.d), `tab ${t} keeps its buttons${marked.d ? ' and open sections' : ''} through a live update`);
}
await other.close();

// Judge banners belong to one contest. Leaving it must clear them, or a "Take the lead seat" tap on the home page
// writes a seat with no contest id (Firestore answers permission-denied; seen in the 2026-12-19 rehearsal).
await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400);
await page.evaluate(cid => { for (const id of ['brk', 'swp']) { const el = document.getElementById(id); el.hidden = false;
  el.innerHTML = `<button class="btn pri sm" data-a="swtake" data-cid="${cid}" data-c="x" data-k="lead">Take the lead seat</button>`; } }, cid);
await page.goto(base + '#/'); await page.waitForTimeout(400);
const left = await page.evaluate(() => ['brk', 'swp'].filter(id => { const el = document.getElementById(id); return !el.hidden || el.innerHTML; }));
check(!left.length, 'judge banners clear on leaving the contest' + (left.length ? ': still showing ' + left.join(', ') : ''));
// A seat button from another contest (or none) opens that contest's Judge tab instead of writing anywhere.
await page.evaluate(cid => { const el = document.getElementById('swp'); el.hidden = false;
  el.innerHTML = `<button id="stale" data-a="swtake" data-cid="${cid}" data-c="x" data-k="lead">Take</button>`; }, cid);
const wrote = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('rcc_demo') || '{}')).filter(k => /^contests\/(undefined|null)\//.test(k)));
await page.click('#stale'); await page.waitForTimeout(400);
check((await page.evaluate(() => location.hash)) === `#/c/${cid}/judge` && !(await wrote()).length, 'a seat button from outside the contest opens its Judge tab and writes nothing');

// An empty judge seat alerts every standby judge at the top of the screen (2026-12-19 rehearsal: nobody was told).
{
  const other2 = await ctx.newPage(); await other2.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other2.goto(base + 'favicon.svg');
  const seed = on => other2.evaluate(([cid, on]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id;
    const keys = [`contests/${cid}/judges/demo-admin`, `contests/${cid}/seats/${co}`, `contests/${cid}/runs/smokeseat`];
    if (on) { c.judgesPerRun = 2; d[keys[0]] = {off: false, name: 'Demo Admin'}; d[keys[1]] = {lead: {uid: 'smoke-j', name: 'Pat Lee'}, second: null};
      d[keys[2]] = {uid: 'smoke-d', courseId: co, classId: (c.classes[0] || {}).id || 'k', state: 'waiting', present: true, tech: true, seq: 1, display: 'Smoke Driver'}; }
    else { delete c.judgesPerRun; keys.forEach(k => delete d[k]); }
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on]);
  await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400); await seed(true); await page.waitForTimeout(800);
  const txt = await page.evaluate(() => { const el = document.getElementById('swp'); return el.hidden ? '' : el.textContent; });
  check(/second seat.*is empty/i.test(txt) && !/lead seat.*is empty/i.test(txt), 'a standby judge is told about an empty seat' + (txt ? '' : ' (no banner)'));
  await seed(false); await other2.close(); await page.waitForTimeout(400);
}
// Call never puts two drivers at the line on one course (2026-12-19 rehearsal: after Call, a different driver was called).
// A stale Call button (a redraw under the finger, or a second judge's screen) for another run on the same course is refused.
{
  const other3 = await ctx.newPage(); await other3.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other3.goto(base + 'favicon.svg');
  const ids = ['smokecall1', 'smokecall2'];
  const seed = on => other3.evaluate(([cid, on, ids]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id, k = (c.classes.find(x => x.courseId === co) || {}).id;
    if (on) d[`contests/${cid}/live/start`] = {at: Date.now()}; else delete d[`contests/${cid}/live/start`];
    ids.forEach((id, i) => { if (on) d[`contests/${cid}/runs/${id}`] = {uid: 'smoke-' + i, courseId: co, classId: k, state: 'waiting', present: true, tech: true, paid: true, seq: i + 1, display: 'Smoke ' + i}; else delete d[`contests/${cid}/runs/${id}`]; });
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on, ids]);
  await seed(true); await page.goto(`${base}#/c/${cid}/run`); await page.waitForTimeout(800);
  const tap = id => page.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'st'; b.dataset.v = 'called'; b.dataset.r = id; document.querySelector('#tabbody').appendChild(b); b.click(); }, id);
  await tap(ids[0]); await page.waitForTimeout(500); await tap(ids[1]); await page.waitForTimeout(500);
  const called = await other3.evaluate(([cid, ids]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); return ids.filter(id => d[`contests/${cid}/runs/${id}`]?.state === 'called'); }, [cid, ids]);
  check(called.join() === ids[0], 'Call is refused while someone is already at the line on that course' + (called.join() === ids[0] ? '' : ` (called: ${called.join()})`));
  await seed(false); await other3.close(); await page.waitForTimeout(400);
}
// Time out (2026-12-19 rehearsal): the judge pauses and resumes the run clock; after Stop, "Back" restarts the clock
// instead of leaving it frozen on the stop time.
{
  const other3 = await ctx.newPage(); await other3.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other3.goto(base + 'favicon.svg');
  const seed = on => other3.evaluate(([cid, on]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id;
    const keys = [`contests/${cid}/judges/demo-admin`, `contests/${cid}/seats/${co}`, `contests/${cid}/runs/smokepause`];
    if (on) { d[keys[0]] = {off: false, name: 'Demo Admin'}; d[keys[1]] = {lead: {uid: 'demo-admin', name: 'Demo Admin'}, second: null};
      d[keys[2]] = {uid: 'smoke-d', courseId: co, classId: (c.classes[0] || {}).id || 'k', state: 'running', startedAt: Date.now() - 5000, stoppedMs: null, present: true, tech: true, paid: true, seq: 1, display: 'Pause Driver'}; }
    else keys.forEach(k => delete d[k]);
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on]);
  const run = () => page.evaluate(cid => JSON.parse(localStorage.getItem('rcc_demo') || '{}')[`contests/${cid}/runs/smokepause`] || {}, cid);
  const tm = () => page.evaluate(() => document.getElementById('tm')?.textContent || '');
  const before = errors.length;
  await seed(true); await page.goto(`${base}#/c/${cid}/judge`); await page.waitForTimeout(1200);
  const hasBtn = await page.$('#pausebtn');
  check(!!hasBtn, 'the judge sees a Pause clock button on a running run');
  if (hasBtn) {
    await page.click('#pausebtn'); await page.waitForTimeout(400);
    const a = await tm(); await page.waitForTimeout(1600); const b = await tm(), r1 = await run();
    check(!!r1.pausedAt && a === b && (await page.textContent('#pausebtn')) === 'Resume' && !(await page.$eval('#pausenote', n => n.hidden)), `pausing freezes the clock (${a} then ${b})`);
    await page.click('#pausebtn'); await page.waitForTimeout(400);
    const c1 = await tm(); await page.waitForTimeout(1600); const c2 = await tm(), r2 = await run();
    check(!r2.pausedAt && r2.pausedMs >= 1500 && r2.pauseLog?.length === 1 && c1 !== c2, `resuming restarts it and logs the pause (${r2.pausedMs} ms, ${c1} then ${c2})`);
    await page.click('[data-a=jfinish]'); await page.waitForTimeout(500);
    const r3 = await run(), stopped = r3.stoppedMs, wall = Date.now() - r3.startedAt;
    check(stopped != null && stopped < wall - 1500 && Math.abs(wall - r3.pausedMs - stopped) < 800, `Stop records the run time without the pause (${stopped} ms of ${wall} ms)`);
    await page.click('[data-a=jback]'); await page.waitForTimeout(600);
    const d1 = await tm(); await page.waitForTimeout(1600); const d2 = await tm();
    check((await run()).stoppedMs == null && d1 !== d2, `Back to scoring restarts the clock from the stop time (${d1} then ${d2})`);
  }
  check(errors.length === before, 'no errors in the pause flow' + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
  await seed(false); await other3.close(); await page.waitForTimeout(400);
}
// Undo an accidental point out (2026-12-19 rehearsal): the tap that set it off comes back off, and the clock restarts
// from where the point out stopped it, without counting the time on the confirm screen.
{
  const other5 = await ctx.newPage(); await other5.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other5.goto(base + 'favicon.svg');
  const seed = on => other5.evaluate(([cid, on]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id;
    const keys = [`contests/${cid}/judges/demo-admin`, `contests/${cid}/seats/${co}`, `contests/${cid}/runs/smokepo`];
    if (on) { c.pointOut = 3; d[keys[0]] = {off: false, name: 'Demo Admin'}; d[keys[1]] = {lead: {uid: 'demo-admin', name: 'Demo Admin'}, second: null};
      d[keys[2]] = {uid: 'smoke-d', courseId: co, classId: (c.classes[0] || {}).id || 'k', state: 'running', startedAt: Date.now() - 5000, stoppedMs: null, present: true, tech: true, paid: true, seq: 1, display: 'Point Out Driver'}; }
    else { delete c.pointOut; keys.forEach(k => delete d[k]); }
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on]);
  const run = () => page.evaluate(cid => JSON.parse(localStorage.getItem('rcc_demo') || '{}')[`contests/${cid}/runs/smokepo`] || {}, cid);
  const tm = () => page.evaluate(() => document.getElementById('tm')?.textContent || '');
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400); await seed(true); await page.goto(`${base}#/c/${cid}/judge`); await page.waitForTimeout(1200);
  const big = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-a=jp]')]; return b.length ? b[b.length > 1 ? 1 : 0].dataset.b : null; });   // Missed gate, 5 pts
  check(!!big, 'the solo judge sees the scorecard');
  if (big) {
    await page.click(`[data-a=jp][data-b="${big}"]`); await page.waitForTimeout(500);
    const r1 = await run();
    check(!!(await page.$('[data-a=jundo]')) && r1.stoppedMs != null, `a point out stops the clock and offers Undo last tap (stopped at ${r1.stoppedMs} ms)`);
    await page.waitForTimeout(1500);
    await page.click('[data-a=jundo]'); await page.waitForTimeout(600);
    const r2 = await run(), n = await page.textContent(`#n_${big}`), d1 = await tm(); await page.waitForTimeout(1600); const d2 = await tm();
    const el = Date.now() - r2.startedAt - (r2.pausedMs || 0);
    check(r2.stoppedMs == null && n === '0' && d1 !== d2 && el < r1.stoppedMs + 3000 && r2.pausedMs >= 1500, `Undo takes the tap off and restarts the clock without the confirm-screen time (${d1} then ${d2}, ${r2.pausedMs} ms not counted)`);
  }
  check(errors.length === before, 'no errors in the point-out undo' + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
  await seed(false); await other5.close(); await page.waitForTimeout(400);
}
// Final scores say when each item was tapped (driver stats), with one judge or two, even if the judge's page reloads mid-run.
for (const two of [false, true]) {
  const o = await ctx.newPage(); await o.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await o.goto(base + 'favicon.svg');
  const rid = 'smokemarks', who = two ? 'two judges' : 'one judge';
  const seed = on => o.evaluate(([cid, on, two, rid]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id, p = `contests/${cid}/`;
    const keys = [`${p}judges/demo-admin`, `${p}seats/${co}`, `${p}runs/${rid}`, `${p}scores/${rid}`, `${p}cards/${rid}_demo-admin`, `${p}cards/${rid}_smoke-j`];
    keys.forEach(k => delete d[k]); delete c.judgesPerRun;
    if (on) { if (two) c.judgesPerRun = 2; d[keys[0]] = {off: false, name: 'Demo Admin'}; d[keys[1]] = {lead: {uid: 'demo-admin', name: 'Demo Admin'}, second: two ? {uid: 'smoke-j', name: 'Pat Lee'} : null};
      d[keys[2]] = {uid: 'smoke-d', courseId: co, classId: (c.classes[0] || {}).id || 'k', state: 'running', startedAt: Date.now() - 5000, stoppedMs: null, present: true, tech: true, paid: true, seq: 1, display: 'Marks Driver'}; }
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on, two, rid]);
  const get = path => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo') || '{}')[k] || null, `contests/${cid}/${path}`);
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400); await seed(true); await page.goto(`${base}#/c/${cid}/judge`);
  const [a, b] = await page.waitForSelector('[data-a=jp]').then(() => page.evaluate(() => [...document.querySelectorAll('[data-a=jp]')].map(x => x.dataset.b)));
  const tap = async (act, id) => { await page.click(`[data-a=${act}][data-b="${id}"]`); await page.waitForTimeout(250); };
  await tap('jp', b); await page.goto(base + '#/signin'); await page.reload();   // demo sign-in doesn't survive a reload
  await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
  await page.goto(`${base}#/c/${cid}/judge`); await page.waitForSelector('[data-a=jp]'); await page.waitForTimeout(400);
  await tap('jp', a); await tap('jp', a); await tap('jm', a);
  await page.click('[data-a=jfinish]'); await page.waitForTimeout(400);
  if (two) {   // the partner's card agrees and is confirmed; the lead then confirms
    await o.evaluate(([cid, rid]) => { const d = JSON.parse(localStorage.getItem('rcc_demo')), p = `contests/${cid}/cards/${rid}_`, btns = d[`contests/${cid}`].scoreButtons, m = d[p + 'demo-admin'];
      const sig = btns.map(x => `${x.id}:${Number(m.counts[x.id]) || 0}`).join('|') + '|to:0';
      d[p + 'smoke-j'] = {...m, uid: 'smoke-j', name: 'Pat Lee', seat: 'second', taps: [], confirmed: true, sig}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, rid]);
    await page.waitForTimeout(500); await page.click('[data-a=jconf]');
  } else await page.click('[data-a=jsubmit]');
  await page.waitForSelector('[data-a=signone]'); await page.click('[data-a=signone]'); await page.waitForTimeout(600);
  const s = await get(`scores/${rid}`), m = s?.marks || [];
  check(s?.status === 'final' && m.map(x => x.b).join() === [b, a].join() && m.every(x => x.t >= 4000 && x.t < 60000) && m[0].t < m[1].t, `a final score from ${who} says when each item happened ` + JSON.stringify(m));
  check(errors.length === before, `no errors scoring with ${who}` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
  await seed(false); await o.close(); await page.waitForTimeout(300);
}
// Show & Shine season rule: a truck that won Best in Show at an earlier event of the season is listed as a past
// winner in Manage > Show & Shine and greyed out on the ballot; the same driver's other truck can still be voted for.
{
  const o = await ctx.newPage(); await o.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await o.goto(base + 'favicon.svg');
  const seed = on => o.evaluate(([cid, on]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`];
    const keys = ['contests/smokejan', `contests/${cid}/ssEntries/smoke-amy`, `contests/${cid}/ssEntries/smoke-bo`];
    if (on) { d._ssPrev = {showShine: c.showShine, vote: c.vote, compId: c.compId, start: c.start, season: c.season};
      Object.assign(c, {showShine: {on: true, scales: ['1/18', '1/24', '1/30']}, vote: {state: 'open', round: 1}, compId: c.compId || 'smokecomp', start: '2027-03-06', season: ''});
      d[keys[0]] = {name: 'January Rumble', compId: c.compId, start: '2027-01-09', published: true, vote: {state: 'done', winners: {'1/24': 'smoke-amy'}, winnerTrucks: {'1/24': {uid: 'smoke-amy', carId: 'g1', carName: 'Goat', display: 'Amy', scale: '1/24'}}}};
      d[keys[1]] = {uid: 'smoke-amy', display: 'Amy', carId: 'g1', carName: 'Goat', scale: '1/24'};
      d[keys[2]] = {uid: 'smoke-bo', display: 'Bo Tester', carNumber: '77', carId: 'g2', carName: 'Blue Moon', model: 'Axial SCX24 Bronco', scale: '1/24'}; }
    else { Object.assign(c, d._ssPrev || {}); delete d._ssPrev; keys.forEach(k => delete d[k]); }
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on]);
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400); await seed(true); await page.waitForTimeout(600);
  await page.goto(`${base}#/c/${cid}/shine`); await page.waitForTimeout(800);
  const tab = await page.evaluate(() => document.querySelector('#tabbody')?.textContent || '');
  check(/Past winners this season \(2027\)/.test(tab) && /Goat/.test(tab) && /January Rumble/.test(tab) && /entered here/.test(tab), 'Manage > Show & Shine lists this season\'s past winners');
  await page.goto(`${base}#/c/${cid}/vote`); await page.waitForTimeout(800);
  await page.click('[data-ss=next1]'); await page.waitForTimeout(200); await page.click('[data-ss=next2]'); await page.waitForTimeout(300);
  const ballot = await page.evaluate(() => [...document.querySelectorAll('.sstruck')].map(b => [b.dataset.id, b.disabled, b.classList.contains('sspast')]));
  check(JSON.stringify(ballot.sort()) === JSON.stringify([['smoke-amy', true, true], ['smoke-bo', false, false]]), 'the past winner is greyed out on the ballot ' + JSON.stringify(ballot));
  // The ballot shows the truck (photo, make and model, scale), never who owns it (Alton, 2026-12-23).
  const card = await page.evaluate(() => document.querySelector('.sstruck[data-id="smoke-bo"]')?.textContent || '');
  check(/Axial SCX24 Bronco/.test(card) && /1\/24/.test(card) && !/Bo Tester|#77|Blue Moon/.test(card), 'the ballot hides the owner and shows make, model and scale: ' + JSON.stringify(card));
  check(errors.length === before, 'no errors in the Show & Shine season flow' + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
  await seed(false); await o.close(); await page.waitForTimeout(400);
}
// Judge roster colors in Run control: seat, about to compete, standby, off duty, and the off/on duty buttons recolor at once.
{
  const o = await ctx.newPage(); await o.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await o.goto(base + 'favicon.svg');
  const seed = on => o.evaluate(([cid, on]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), c = d[`contests/${cid}`], co = c.courses[0].id, P = `contests/${cid}/`;
    const k = (c.classes.find(x => x.courseId === co) || {}).id, J = {'sr-seat': 'Pat Lee', 'sr-soon': 'Sam Cole', 'sr-by': 'Robin Diaz', 'sr-off': 'Kim Park'};
    for (const [u, name] of Object.entries(J)) { if (on) d[`${P}judges/${u}`] = {name, off: u === 'sr-off'}; else delete d[`${P}judges/${u}`]; }
    if (on) { c.judgesPerRun = 2; d[`${P}seats/${co}`] = {lead: {uid: 'sr-seat', name: 'Pat Lee'}, second: {uid: 'sr-soon', name: 'Sam Cole'}};
      d[`${P}runs/sr-run`] = {uid: 'sr-soon', courseId: co, classId: k, state: 'called', calledAt: Date.now(), present: true, tech: true, paid: true, seq: 1, display: 'Sam C.'}; }
    else { delete c.judgesPerRun; delete d[`${P}seats/${co}`]; delete d[`${P}runs/sr-run`]; }
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, on]);
  const colors = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.jchip')].map(b => [b.dataset.u, (b.className.match(/js-(\w+)/) || [])[1]])));
  const before = errors.length;
  await seed(true); await page.goto(`${base}#/c/${cid}/run`);
  for (const v of ['courses', 'schedule']) {
    await page.click(`[data-a=rcview][data-v=${v}]`); await page.waitForTimeout(400); const got = await colors();
    check(got['sr-seat'] === 'seat' && got['sr-soon'] === 'soon' && got['sr-by'] === 'standby' && got['sr-off'] === 'off', `judge roster colors (${v} view) ` + JSON.stringify(got));
  }
  await page.click('.jchip[data-u=sr-by] [data-a=joff]'); await page.waitForTimeout(400); const off = (await colors())['sr-by'];
  await page.click('.jchip[data-u=sr-by] [data-a=jon]'); await page.waitForTimeout(400); const on = (await colors())['sr-by'];
  check(off === 'off' && on === 'standby' && errors.length === before, `off duty turns a judge red and back to yellow (${off}, ${on})`);
  await page.click('[data-a=rcview][data-v=courses]'); await seed(false); await o.close(); await page.waitForTimeout(400);
}
// My sponsor work: a sponsor's prizes in this event show up, with no "connection is slow" note.
{
  const o = await ctx.newPage(); await o.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await o.goto(base + 'favicon.svg');
  await o.evaluate(cid => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), comp = d[`contests/${cid}`].compId;
    d['sponsorAccess/smoke'] = {email: 'admin@example.com', compId: comp, sid: 'smoke-sp', sponsorName: 'Smoke Co', compName: 'Smoke'};
    d[`contests/${cid}/prizes/smoke-p1`] = {sponsorId: 'smoke-sp', title: 'Smoke Trophy', kind: 'trophy', award: {type: 'other', title: 'Smoke award'}, make: {needed: true, status: 'todo'}};
    d[`contests/${cid}/prizes/smoke-p2`] = {sponsorId: 'someone-else', title: 'Not Mine', kind: 'trophy'};
    localStorage.setItem('rcc_demo', JSON.stringify(d)); }, cid);
  await o.close();
  const before = errors.length;
  await page.goto(base + '#/sponsor');
  const got = await page.waitForFunction(() => document.body.innerText.includes('Smoke Trophy'), null, {timeout: 8000}).then(() => true, () => false);
  const txt = await page.evaluate(() => document.body.innerText);
  check(got && !txt.includes('Not Mine') && !txt.includes('connection is slow') && errors.length === before, 'My sponsor work lists only this sponsor\'s prizes, quickly' + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}
for (const h of ['#/', '#/me', '#/admin', '#/bugs']) {
  const before = errors.length;
  await page.goto(base + h); await page.waitForTimeout(400);
  check(errors.length === before, `page ${h} draws` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}

await browser.close(); server.close();
if (errors.length) console.log('uncaught errors:\n' + errors.join('\n'));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
