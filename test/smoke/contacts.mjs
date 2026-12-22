// Browser smoke test: drivers' emails kept apart from registrations (contacts.js): deleting a registration and undoing it,
// unlocking judging, and the admin's Driver emails box.
// Demo mode, like tabs.mjs. Run: node test/smoke/contacts.mjs (SHOTS=dir also saves screenshots)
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
let asAdmin = true; page.on('dialog', d => asAdmin ? d.accept() : d.dismiss());   // demo sign-in asks OK = admin
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());   // nothing leaves the machine
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });

const SHOTS = process.env.SHOTS, shot = async (n, at) => { if (SHOTS && at) await page.$eval(at, x => x.scrollIntoView({block: 'center'})); return SHOTS ? page.screenshot({path: join(SHOTS, n + '.png')}) : null; };
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin'); await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v === null) delete d[k]; else d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k);
const settle = () => page.waitForTimeout(350);
await edit({'competitions/pc': {name: 'Mail Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: [{id: 'cc-s', name: 'Stock', feeAdult: 10, feeYoung: 5, rules: ''}]},
  'contests/e1': {compId: 'pc', name: 'Mail Rumble', published: true, regOpen: true, regMode: '', start: day(0), end: day(0), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'ks', compClassId: 'cc-s', name: 'Stock', feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''}], scoreButtons: [{id: 'gate', name: 'Gate', points: 2}], emailsAt: 1, tidyAt: 1},
  'contests/e1/runs/r1': {uid: 'amy', classId: 'ks', courseId: 'c1', display: 'Amy H.', state: 'done'}, 'contests/e1/scores/r1': {runId: 'r1', classId: 'ks', courseId: 'c1', display: 'Amy H.', total: 5, counts: {gate: 1}, status: 'final'},
  'contests/e1/private/judging': {pin: '123456'},
  'contests/e1/entries/amy': {uid: 'amy', name: 'Amy Hall', adult: true, young: 0, counts: {ks: 1}, judge: 'no', ack: true, ts: 1, present: false, free: 0}, 'contests/e1/contacts/amy': {email: 'amy@example.com', at: 1, answers: {heard: 'YouTube'}}});
await settle();

// ---- the desk: delete a registration, then undo ----
await page.goto(base + '#/c/e1/checkin'); await page.click('[data-a=tog][data-id=amy]'); check((await page.textContent('details.ans')).includes('YouTube'), 'the desk still sees the form answers'); await page.click('[data-a=delentry][data-id=amy]'); await settle();
check(!(await doc('contests/e1/entries/amy')) && !(await doc('contests/e1/contacts/amy')), 'deleting a registration deletes its email too');
await page.click('#toastundo'); await settle();
const back = await doc('contests/e1/entries/amy'); check(back?.name === 'Amy Hall' && !('email' in back) && (await doc('contests/e1/contacts/amy'))?.email === 'amy@example.com', 'undo brings both back, still apart');

// ---- a changed score says who changed it, by name ----
await page.goto(base + '#/c/e1/scores'); await page.click('[data-a=editscore][data-r=r1]'); await page.fill('#ec_gate', '3'); await page.fill('#ereason', 'Missed a gate'); await page.click('[data-a=savescore]'); await settle();
const sc = await doc('contests/e1/scores/r1'); check(sc.counts.gate === 3 && !!sc.history?.[0]?.by && !JSON.stringify(sc).includes('@'), `the score history has a name, not an email (${sc.history?.[0]?.by})`);

// ---- judging, as someone who isn't an organizer ----
const signIn = async admin => { asAdmin = admin; await page.reload(); await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); asAdmin = true; };
await signIn(false);
await page.goto(base + '#/c/e1/judge'); await page.fill('#pinin', '123456'); await page.click('[data-a=pin]'); await settle();
const jd = await doc(`contests/e1/judges/demo-user`); check(jd?.pin === '123456' && jd.name && !('email' in jd) && (await doc(`contests/e1/contacts/demo-user`))?.email === 'racer@example.com', 'a judge\u2019s email is kept apart as well');

// ---- the admin's box ----
await signIn(true); await page.goto(base + '#/bugs'); await page.click('[data-bug=emails]'); await settle();
check((await page.innerText('#bgtest')).includes('protected'), 'the box says emails are protected'); await shot('driver-emails', '#bgtest');
await page.click('[data-em=off]'); await settle(); check((await doc('config/emails'))?.off === true && (await page.innerText('#bgtest')).includes('moved back'), 'undo asks the server to put them back');
await page.click('[data-em=on]'); await settle(); check((await doc('config/emails'))?.off === false, 'and it can be protected again');
check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
