// Browser test for contest day flow (demo mode, no Firebase): start the contest, call a driver, their answer, swaps, a driver nobody can
// find, and a driver who left. Two phones: the organizer (who also judges) and a driver.
// Run: node test/smoke/runflow.mjs [folder for screenshots]
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public'), SHOTS = process.argv[2] || '';
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`, browser = await chromium.launch(), errors = [];
let fails = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const E = 'contests/jr', tz = 'America/Chicago', part = (ms, o) => new Intl.DateTimeFormat('en-CA', {timeZone: tz, ...o}).format(new Date(ms));
const day = ms => part(ms, {}), clock = ms => part(ms, {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
const run = (uid, display, seq, o = {}) => ({uid, classId: 'k', courseId: 'c1', k: 0, state: 'waiting', display, kid: null, present: true, tech: true, paid: true, seq, ...o});
// The contest is planned for 8 minutes from now, whatever the time of day the test runs.
const t0 = Date.now(), plan = t0 + 8 * 60e3;
const DOCS = {
  [E]: {name: 'Mini Rock Rumble', theme: 'rumble', published: true, tz, start: day(plan), end: day(plan), contestStart: clock(plan), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: 'SCX30 Box Stock', courseId: 'c1', feeAdult: 10}, {id: 'm', name: 'Modified', courseId: 'c1', feeAdult: 10}], scoreButtons: [{id: 'g', label: 'Gate touch', pts: 10}], timeLimitSec: 480, judgesPerRun: 2, minGap: 0, judgeBlock: 0},
  [E + '/entries/demo-user']: {uid: 'demo-user', name: 'Jordan Reed', adult: true, counts: {k: 1, m: 1}, present: true}, [E + '/entries/b']: {uid: 'b', name: 'Sam Ortiz', adult: true, counts: {k: 1}, present: true}, [E + '/entries/c']: {uid: 'c', name: 'Chris Fox', adult: true, counts: {k: 1}, present: true},
  [E + '/runs/demo-user_k_0']: run('demo-user', 'Jordan R.', 1), [E + '/runs/b_k_0']: run('b', 'Sam O.', 2), [E + '/runs/c_k_0']: run('c', 'Chris F.', 3), [E + '/runs/demo-user_m_0']: run('demo-user', 'Jordan R.', 4, {classId: 'm'}),
  [E + '/judges/demo-admin']: {name: 'Demo Admin', ts: 1}, [E + '/judges/j2']: {name: 'Pat Lee', ts: 1}, [E + '/seats/c1']: {lead: {uid: 'demo-admin', name: 'Alex Rivers'}, second: {uid: 'j2', name: 'Pat Lee'}}};
async function phone(admin, tab) {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1}), page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(`${admin ? 'organizer' : 'driver'}: ${e.message}`)); page.on('dialog', d => admin ? d.accept() : d.dismiss());
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); window.asked = []; addEventListener('sb-alerts', e => asked.push(e.detail)); });
  await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
  await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');
  const store = await ctx.newPage(); await store.goto(base + 'config.js');   // writes to the demo store like another device would
  const edit = patch => store.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v) d[k] = {...d[k], ...v}; else delete d[k]; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
  await edit(DOCS); await page.goto(base + '#/c/jr/' + tab); await page.waitForSelector('#tabbody');
  const all = () => store.evaluate(E => Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith(E + '/'))), E);
  const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 40 && !(ok = await fn()); i++) await page.waitForTimeout(100); check(ok, msg); if (!ok) console.log('     pop-up:', await pop(), '\n     page:', (await text()).slice(0, 600)); };
  const text = () => page.innerText('#tabbody'), pop = async () => (await page.$('#rfm')) ? page.innerText('#rfm').catch(() => '') : '';
  return {page, edit, all, until, text, pop, get: async p => (await all())[`${E}/${p}`], shot: async n => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({path: join(SHOTS, n + '.png'), style: '#toast,#inst,.toast{display:none!important}'}); } }};
}
// The two phones have their own demo store: copy what one saved to the other, as Firebase would.
const o = await phone(true, 'judge'), d = await phone(false, 'live');
const share = async (from, to) => { const x = await from.all(); await to.edit(Object.fromEntries(Object.entries(x).filter(([k]) => /\/(runs|replies|live\/start)/.test(k)))); };
const J = 'runs/demo-user_k_0', S = 'runs/b_k_0', C = 'runs/c_k_0', line = async () => Object.entries(await o.all()).filter(([k, r]) => k.includes('/runs/') && r.state === 'waiting' && !r.left).sort((a, b) => a[1].seq - b[1].seq).map(([k]) => k.split('/').pop()).join(' ');

// ---- before the start ----
await o.until(async () => /Ready to start\?[^]*in \d minutes[^]*3 drivers are ready/i.test(await o.pop()), 'ten minutes before, the organizer is asked if they are ready'); await o.shot('1-ready');
await o.page.click('#rfm [data-rf=ok]'); await o.until(async () => !await o.pop(), '"Not yet" closes it');
check(/hasn\u2019t started/i.test(await o.text()) && !(await o.page.$('[data-v=called]')), 'no Call button before the start');
await d.until(async () => /contest hasn\u2019t started yet/i.test(await d.text()) && !/you\u2019re next/i.test(await d.text()), 'the driver isn\u2019t told to head over yet');
await o.page.goto(base + '#/c/jr/checkin'); await o.page.waitForSelector('#startbar'); check(/Contest not started\s+Planned for .*in \d minutes/.test(await o.page.innerText('#startbar')), 'the start button stays on top of the Manage pages'); await o.shot('2-bar');
await o.page.click('#startbar [data-rf=start]'); await o.until(async () => (await o.get('live/start'))?.by === 'demo-admin', 'the contest is started');
await o.until(async () => !(await o.page.$('#startbar')), 'the bar goes away'); check(await o.page.evaluate(() => asked.some(x => x.start)), 'the server is asked to alert the first drivers');

// ---- call, and the driver's answer ----
await o.page.goto(base + '#/c/jr/judge'); await o.page.waitForSelector('[data-v=called]'); await o.page.evaluate(() => { asked.length = 0; });
await o.page.click('[data-v=called]'); await o.until(async () => /No answer yet\s+Called \d+ seconds? ago/i.test(await o.text()), 'the judge sees no answer yet'); await o.shot('3-noanswer');
await o.until(() => o.page.evaluate(() => asked.length === 1 && !asked[0].start), 'the server is asked once to send the alert');
check(await o.page.isEnabled('[data-a=jstart]'), 'a missing answer never blocks the start'); await o.page.click('[data-rf=again]'); await o.until(() => o.page.evaluate(() => asked.some(x => x.again === 'demo-user_k_0')), 'the judge can send the alert again');
await share(o, d); await d.until(async () => /You\u2019re up!\s+Jordan R\.[^]*Go to Course 1 now/i.test(await d.pop()), 'the driver gets a pop-up'); await d.shot('4-up');
await d.page.click('#rfm [data-rf=way]'); await d.until(async () => /You\u2019re on your way/i.test(await d.text()) && !await d.pop(), 'the driver\u2019s card confirms the answer'); await d.shot('5-onmyway');
await share(d, o); await o.until(async () => /Jordan is on the way\s+Answered/i.test(await o.text()), 'the judge sees they are on the way'); await o.shot('6-coming');

// ---- needs a little more time: one-tap swap ----
await o.edit({[E + '/replies/demo-user_k_0']: {a: 'time'}}); await o.until(async () => /Jordan needs a little more time[^]*Sam can go first/i.test(await o.text()), 'the judge sees the driver needs more time'); await o.shot('7-moretime');
await o.page.click('#tabbody [data-rf=swap]'); await o.until(async () => (await o.get(S)).state === 'called' && (await o.get(J)).state === 'waiting', 'one tap swaps them');
check(await line() === 'demo-user_k_0 c_k_0 demo-user_m_0', 'Jordan runs right after Sam and nobody else moves: ' + await line());
await share(o, d); await d.until(async () => /You\u2019re next\s+You swapped with Sam O\./i.test(await d.pop()), 'the driver hears they swapped'); await d.shot('8-swapped'); await d.page.click('#rfm [data-rf=ok]');
await o.until(async () => /Sam O\./i.test(await o.text()) && /No answer yet/i.test(await o.text()), 'the next driver starts with no answer');

// ---- no-show choices ----
await o.edit({[E + '/' + S]: {state: 'done', finishedAt: Date.now()}}); await o.page.click('[data-v=called]'); await o.page.click('#tabbody [data-v=back]');
await o.until(async () => /Jordan isn\u2019t here\?\s+Chris F\. is next and will be called now\. Jordan has swapped once already\./i.test(await o.pop()), 'No-show asks what to do, and tells of earlier swaps'); await o.shot('9-noshow');
await o.page.click('#rfm [data-rf=close]'); await o.until(async () => !await o.pop(), 'Keep waiting changes nothing'); check((await o.get(J)).state === 'called', 'Jordan is still called');
await o.page.click('#tabbody [data-v=back]'); await o.page.click('#rfm [data-rf=miss]');
await o.until(async () => (await o.get(C)).state === 'called' && await line() === 'demo-user_m_0 demo-user_k_0', 'can\u2019t find them: to the end of the line, next driver called');
await share(o, d); await d.until(async () => /You missed your call[^]*see the organizer/i.test(await d.pop()), 'the driver is told to see the organizer');
await o.page.click('#toastundo'); await o.until(async () => (await o.get(J)).state === 'called' && (await o.get(C)).state === 'waiting', 'undo puts both back');
await o.page.click('#tabbody [data-v=back]'); await o.page.click('#rfm [data-rf=miss]'); await o.page.waitForFunction(() => /missed the call/i.test(document.querySelector('#rfm')?.innerText || ''), null, {timeout: 15000});   // after its own Undo has gone
check(/Jordan R\. missed the call[^]*Leave at the end[^]*Move up the line[^]*Driver Left\/Remove From Schedule/i.test(await o.pop()), 'the organizer is asked what to do'); await o.shot('10-missed');
await o.page.click('#rfm [data-rf=after]'); await o.until(async () => /Move Jordan[^]*First in line/i.test(await o.pop()), 'move up asks after whom'); await o.page.click('#rfm [data-rf=moveto]');
await o.until(async () => await line() === 'demo-user_k_0 demo-user_m_0' && (await o.get(J)).missOpen === false, 'moved up, and nothing left to decide');

// ---- the driver left ----
await o.page.goto(base + '#/c/jr/run'); await o.page.waitForSelector('#leftcard'); await o.page.click('#leftcard summary'); await o.page.selectOption('#leftpick', 'demo-user_k_0'); await o.page.click('[data-rf=leftgo]');
await o.until(async () => /Did Jordan leave\?/i.test(await o.pop()) && await o.page.$$eval('#rfm input:checked', l => l.length) === 2, 'all of their runs are ticked'); await o.shot('11-left');
await o.page.click('#rfm [data-rf=leave]'); await o.until(async () => (await o.get(J)).left && (await o.get('runs/demo-user_m_0')).left && await line() === '', 'both runs come off the schedule');
await o.until(async () => /2 runs removed/i.test(await o.text()), 'Run control lists them'); await o.shot('12-removed'); await share(o, d); await d.until(async () => /Did not run/i.test(await d.text()), 'the driver\u2019s card says so');
await o.page.goto(base + '#/c/jr/results'); await o.until(async () => /Did not run: Jordan R\./i.test(await o.text()), 'results say they did not run');
await o.page.goto(base + '#/c/jr/run'); await o.page.click('[data-rf=back][data-r=demo-user_k_0]'); await o.until(async () => await line() === 'demo-user_k_0', 'and one can be put back');

// ---- setup and the event page ----
await o.page.goto(base + '#/c/jr/setup'); await o.page.waitForSelector('[data-p=contestStart]'); check(/Doors open/i.test(await o.text()) && /Contest starts/i.test(await o.text()), 'Setup has both times');
if (SHOTS) { await o.page.fill('[data-p=dayStart]', '10:00'); await o.page.$eval('[data-p=contestStart]', e => e.scrollIntoView({block: 'center'})); await o.shot('13-setup'); }
await d.edit({[E]: {dayStart: '10:00', contestStart: '12:00', dayEnd: '18:00'}}); await d.page.goto(base + '#/c/jr/info'); await d.until(async () => /Doors open 10:00 AM, contest starts 12:00 PM/i.test(await d.text()), 'drivers see both times');
check(!errors.length, 'no page errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'runflow: all passed'); process.exit(fails ? 1 : 0);
