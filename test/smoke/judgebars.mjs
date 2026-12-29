// Browser test for who can't judge whom (rivals, own runs, family) (demo mode, no Firebase): the schedule, the judge picker, taking a
// seat and starting the clock, with two judges and with one. Run: node test/smoke/judgebars.mjs [folder for screenshots]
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


const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v) d[k] = {...d[k], ...v}; else delete d[k]; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const get = p => page.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p), text = () => page.innerText('#tabbody'), shot = async n => { if (SHOTS) await page.screenshot({path: join(SHOTS, n + '.png')}); };
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 30 && !(ok = await fn()); i++) await page.waitForTimeout(100); check(ok, msg); };
const E = 'contests/jr', run = (uid, display, seq, o = {}) => ({uid, classId: 'k', courseId: 'c1', k: 0, state: 'waiting', display, kid: null, present: true, tech: true, paid: true, seq, ...o});
const seat = (uid, name) => ({uid, name});
await edit({
  [E]: {name: 'Rival Rumble', published: true, start: '2026-12-22', end: '2026-12-22', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: '1/24 Modified', courseId: 'c1'}], scoreButtons: [{id: 'gate', label: 'Gate touch', pts: 10}], timeLimitSec: 480, judgesPerRun: 2, minGap: 0, judgeBlock: 0},
  [E + '/entries/riv']: {uid: 'riv', name: 'Rita Vale', counts: {k: 1}, present: true}, [E + '/entries/bob']: {uid: 'bob', name: 'Bob Stone', counts: {k: 1}, present: true},
  [E + '/runs/r1']: run('riv', 'Rita V.', 1), [E + '/runs/r2']: run('riv', 'Zoe (Rita V.)', 2, {kid: 0, kidId: 'k1'}), [E + '/runs/r3']: run('bob', 'Bob S.', 3),
  [E + '/judges/demo-admin']: {name: 'Demo Admin', ts: 1}, [E + '/judges/j2']: {name: 'Kim Lee', ts: 1}, [E + '/judges/j3']: {name: 'Lou Park', ts: 1},
  [E + '/live/start']: {at: Date.now()},
  [E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: seat('j2', 'Kim Lee')},
  'rivals/riv~demo-admin': {from: 'riv', to: 'demo-admin', status: 'asked', at: 1}
});

// Asked but not accepted: nothing changes.
await page.goto(base + '#/c/jr/run'); await page.click('[data-a=rcview][data-v=schedule]'); await page.waitForSelector('.srow[data-r=r1]');
const judges = async id => (await page.$$eval(`.srow[data-r=${id}] select`, l => l.map(s => s.options[0].textContent))).join(' | ');
check(/Demo A/.test(await judges('r1')), 'a request that nobody accepted changes nothing');

// Accepted.
await edit({'rivals/riv~demo-admin': {status: 'on'}});
await until(async () => (await get(E + '/judgeRivals/demo-admin'))?.uids.join() === 'riv', 'the judge\u2019s app tells the event who they can\u2019t judge');
await until(async () => (await get(E + '/seats/c1')).lead.cant?.join() === 'r1', 'only the rival\u2019s own run is marked, not their youth driver\u2019s');
await until(async () => /Lou P/.test(await judges('r1')) && !/Demo A/.test(await judges('r1')), 'the schedule puts another judge on the rival\u2019s run');
check(/Demo A/.test(await judges('r2')) && /Demo A/.test(await judges('r3')), 'the judge keeps the other runs, the youth driver\u2019s included');
const opt = await page.$eval('.srow[data-r=r1] select option[value=demo-admin]', o => [o.disabled, o.textContent].join());
check(opt === 'true,Demo A. (rival)', 'the judge can\u2019t be picked for that run: ' + opt); await shot('schedule');

// At the line: no start button for the rival, and no start from a partner's phone either.
await page.goto(base + '#/c/jr/judge'); await page.waitForSelector('[data-a=st][data-v=called]'); check(/You and Rita V\. are rivals/.test(await text()), 'the judge is told while the run is still next up');
await edit({[E + '/runs/r1']: {state: 'called', calledAt: Date.now()}}); await page.waitForFunction(() => /At the line/.test(document.querySelector('#tabbody').innerText));
check(!(await page.$('[data-a=jstart]')) && /Another judge has to take your seat first/.test(await text()), 'no start button on a rival\u2019s run'); await shot('blocked');
await edit({[E + '/seats/c1']: {lead: seat('j3', 'Lou Park'), second: {...seat('demo-admin', 'Demo Admin'), cant: ['r1']}}}); await page.waitForTimeout(300);
check(/are rivals/.test(await text()) && !/Waiting on Lou/.test(await text()), 'the same in the second seat');
await edit({[E + '/seats/c1']: {lead: seat('demo-admin', 'Demo Admin'), second: {...seat('j2', 'Kim Lee'), cant: ['r3']}}, [E + '/runs/r1']: {state: 'done'}, [E + '/runs/r3']: {state: 'called', calledAt: Date.now()}});
await page.waitForFunction(() => /Kim Lee can.t judge Bob S/.test(document.querySelector('#tabbody').innerText)); check(!(await page.$('[data-a=jstart]')), 'the lead can\u2019t start a run their partner can\u2019t judge, and isn\u2019t told why');

// Taking a seat while a rival is at the line is refused; afterwards it works.
await edit({[E + '/seats/c1']: {lead: null, second: seat('j2', 'Kim Lee')}, [E + '/runs/r3']: {state: 'waiting'}, [E + '/runs/r1']: {state: 'called', calledAt: Date.now()}});
await page.waitForSelector('[data-a=seat][data-s=lead]'); check(!(await page.$('[data-a=swtake]')), 'the empty-seat alert skips a judge whose rival is up');
await page.click('[data-a=seat][data-s=lead]'); await page.waitForTimeout(300); check(!(await get(E + '/seats/c1')).lead && /rivals/.test(await page.innerText('#toast')), 'a seat can\u2019t be taken while a rival is at the line');
await edit({[E + '/runs/r1']: {state: 'done'}, [E + '/runs/r2']: {state: 'called', calledAt: Date.now()}}); await page.waitForTimeout(300); await page.click('[data-a=seat][data-s=lead]'); await page.waitForSelector('[data-a=jstart]'); check(true, 'the rival\u2019s youth driver can be judged');

// One judge per run.
await edit({[E]: {judgesPerRun: 1}, [E + '/runs/r2']: {state: 'waiting'}, [E + '/runs/r1']: {state: 'called', calledAt: Date.now()}});
await page.waitForFunction(() => /are rivals/.test(document.querySelector('#tabbody').innerText)); check(!(await page.$('[data-a=jstart]')), 'the same with one judge per run');
// They stop being rivals: the judge can start.
await edit({'rivals/riv~demo-admin': null}); await page.waitForSelector('[data-a=jstart]'); await until(async () => !(await get(E + '/judgeRivals/demo-admin')).uids.length && !(await get(E + '/seats/c1')).lead.cant.length, 'stopping the rivalry clears it everywhere');
await page.click('[data-a=jstart]'); await until(async () => (await get(E + '/runs/r1')).state === 'running', 'and the run starts');

// Own runs and family. The organizer's screen saves who can't judge what; the judge's screen and the start button use it.
await page.goto(base + '#/c/jr/info'); const at = {state: 'called', calledAt: Date.now()}, off = {state: 'done'};
await edit({[E]: {judgesPerRun: 2}, [E + '/runs/r1']: off, [E + '/runs/r2']: off, [E + '/runs/r3']: off,
  [E + '/entries/demo-admin']: {uid: 'demo-admin', name: 'Demo Admin', email: 'admin@example.com', counts: {k: 1}, present: true}, [E + '/entries/sis']: {uid: 'sis', name: 'Ann Admin', counts: {k: 1}, present: true}, [E + '/entries/lee']: {uid: 'lee', name: 'Pat Lee', counts: {k: 1}, present: true},
  [E + '/runs/o1']: run('demo-admin', 'Demo A.', 4), [E + '/runs/o2']: run('demo-admin', 'Mia (Demo A.)', 5, {kid: 0, kidId: 'k2'}), [E + '/runs/f1']: run('sis', 'Ann A.', 6), [E + '/runs/f2']: run('lee', 'Pat L.', 7),
  [E + '/seats/c1']: {lead: {...seat('demo-admin', 'Demo Admin'), cant: []}, second: seat('j2', 'Kim Lee')}});
await page.goto(base + '#/c/jr/run');
await until(async () => { const j = (await get(E + '/judgeBars/all'))?.j; return j?.['demo-admin']?.o1 === 'own' && j['demo-admin'].o2 === 'kid' && j['demo-admin'].f1 === 'family' && j.j2?.f2 === 'family' && !j.j3; }, 'an organizer\u2019s screen works out own and family runs');
await page.goto(base + '#/c/jr/judge');
for (const [id, want, msg] of [['o1', /This is your own run/, 'their own run'], ['o2', /Mia \(Demo A\.\) is on your registration/, 'their youth driver\u2019s run'], ['f1', /Ann A\. has your last name/, 'a run by family'], ['f2', /Kim Lee can.t judge Pat L/, 'a run by the other judge\u2019s family']]) {
  await edit({[`${E}/runs/${id}`]: at}); await page.waitForFunction(re => new RegExp(re).test(document.querySelector('#tabbody').innerText) && /At the line/.test(document.querySelector('#tabbody').innerText), want.source);
  check(!(await page.$('[data-a=jstart]')), 'a judge can\u2019t start ' + msg); if (id === 'f1') await shot('family');
  if (id === 'f2') { await page.goto(base + '#/c/jr/run'); await page.click('[data-a=rcview][data-v=courses]'); await page.waitForFunction(() => /Kim Lee can.t judge Pat L/.test(document.querySelector('#tabbody').innerText)); check(true, 'Run control says which judge has to be replaced'); await shot('runcontrol'); }
  else await edit({[`${E}/runs/${id}`]: off});
}
await edit({[E + '/seats/c1']: {second: seat('j3', 'Lou Park')}}); await page.goto(base + '#/c/jr/judge'); await page.waitForSelector('[data-a=jstart]'); check(true, 'once another judge has the seat, the run can start');
await edit({[E + '/seats/c1']: {lead: null}, [E + '/runs/f2']: off, [E + '/runs/f1']: at}); await page.waitForSelector('[data-a=seat][data-s=lead]'); await page.click('[data-a=seat][data-s=lead]'); await page.waitForTimeout(300);
check(!(await get(E + '/seats/c1')).lead && /has your last name/.test(await page.innerText('#toast')), 'a seat can\u2019t be taken for a family member\u2019s run');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
