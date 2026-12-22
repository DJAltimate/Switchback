// Browser smoke test: a checked-in driver changes their registration during the contest, on the standard form and the new
// one. Runs keep their own driver when someone is added ahead of them, a dropped entry leaves the schedule, and runs that
// were already scored aren't touched.
// Demo mode, like tabs.mjs. Run: node test/smoke/regchanges.mjs (SHOTS=dir also saves screenshots)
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

const SHOTS = process.env.SHOTS, shot = async (n, at) => { if (SHOTS && at) await page.$eval(at, x => x.scrollIntoView({block: 'center'})); return SHOTS ? page.screenshot({path: join(SHOTS, n + '.png')}) : null; };
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin'); await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v === null) delete d[k]; else d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const all = pre => page.evaluate(pre => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith(pre)).map(([k, v]) => ({id: k.split('/').pop(), ...v})), pre);
const settle = () => page.waitForTimeout(400), text = () => page.innerText('#tabbody'), me = 'demo-admin';
const regForm = {askYoung: true, maxYoung: 5, perClass: 1, classIntro: '', judge: false, setup: false, freeAsk: false, fields: []};

for (const [cid, regNew] of [['old', false], ['new', true]]) {
  const say = m => `${regNew ? 'new form' : 'standard form'}: ${m}`, E = `contests/${cid}`, runs = async () => (await all(E + '/runs/')).filter(r => r.uid === me);
  const by = async (n, k) => (await runs()).filter(r => r.display.startsWith(n) && r.classId === k);
  // Pat brings Zoe (Modified only so far) and Sam (Stock and Modified); everyone is checked in, and Sam has already run Stock.
  const names = ['Zoe', 'Sam'], kidIds = ['yzoe', 'ysam'], self = {ks: 1}, kidCounts = {ks: [0, 1], km: [1, 1]}, counts = {ks: 2, km: 2};
  const run = (n, classId, k, kid, x = {}) => ({[`${E}/runs/${me}_${classId}_${k}`]: {uid: me, classId, courseId: 'c1', k, young: kid !== null, kid, kidId: kid === null ? '' : kidIds[kid], carNumber: '', carId: '', carName: '', display: n, present: true, paid: true, tech: true, seq: k + 1, state: 'waiting', ...x}});
  await page.goto(base + '#/');
  await edit({[E]: {name: 'Contest ' + cid, published: true, regOpen: true, regMode: 'open', regNew, regForm, start: day(0), end: day(0), dates: [], courses: [{id: 'c1', name: 'Course 1'}], scoreButtons: [{id: 'b', label: 'Touch', pts: 1}],
      classes: [['ks', 'Stock'], ['km', 'Modified']].map(([id, name]) => ({id, name, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''}))},
    [`profiles/${me}`]: {first: 'Pat', last: 'Lee', kids: names.map((nick, i) => ({id: kidIds[i], nick}))},
    [`${E}/entries/${me}`]: {uid: me, name: 'Pat Lee', email: 'admin@example.com', judge: 'no', setup: false, adult: true, young: 2, self, kidCounts, counts, kidConsent: true, kidNames: names, kidIds, carsFor: {}, cars: {}, ack: true, present: true, free: 0, ts: 1, answers: {},
      form: {first: 'Pat', last: 'Lee', adult: 'Yes, 18 or older', parent: true, young: 2, kidConsent: true, kidNames: names, self, kidCounts, counts, carsFor: {}, cars: {}, ack: true, answers: {}}},
    ...run('Pat L.', 'ks', 0, null), ...run('Sam (Pat L.)', 'ks', 1, 1, {state: 'done', finishedAt: Date.now() - 6e5}), ...run('Zoe (Pat L.)', 'km', 0, 0), ...run('Sam (Pat L.)', 'km', 1, 1),
    [`${E}/scores/${me}_ks_1`]: {runId: `${me}_ks_1`, classId: 'ks', courseId: 'c1', display: 'Sam (Pat L.)', total: 7, timeMs: 60000, status: 'final', counts: {b: 7}}});
  await settle();
  const sam = JSON.stringify((await runs()).find(r => r.id === `${me}_ks_1`)), score = JSON.stringify(await all(E + '/scores/'));

  // Zoe joins Stock, ahead of Sam, and Sam drops Modified.
  await page.goto(base + `#/c/${cid}/register`); await page.waitForSelector('#regcls'); await settle();
  await page.check('[data-rkid=ks][data-j="0"]'); await page.uncheck('[data-rkid=km][data-j="1"]'); await page.check('[name=ack]'); await page.click('#rf button[type=submit]'); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.toLowerCase().includes('in!')); await settle();
  check(JSON.stringify((await all(E + '/entries/'))[0].kidCounts) === '{"ks":[1,1],"km":[1,0]}', say('the change is saved'));
  check(JSON.stringify((await runs()).find(r => r.id === `${me}_ks_1`)) === sam && JSON.stringify(await all(E + '/scores/')) === score, say('Sam\u2019s scored run is exactly as it was'));
  check(!(await by('Sam', 'km')).length && (await by('Zoe', 'km')).length === 1, say('the dropped run is gone, the other one in that class stays'));

  await page.goto(base + `#/c/${cid}/run`); await page.waitForSelector('[data-a=rcview]'); await page.click('[data-a=rcview][data-v=schedule]'); await settle();
  let t = (await page.innerText('.sched')); check(!t.includes('Sam') || !/Sam[^\n]*\n[^\n]*Modified/.test(t), say('and it is off the schedule'));
  await page.goto(base + `#/c/${cid}/checkin`); await page.waitForSelector('#cklist .card'); if (!(await page.$('.ent'))) await page.click('[data-a=tog]'); await settle();
  const ents = await page.$$eval('.ent', l => l.map(x => x.innerText.replace(/\s+/g, ' '))), zoe = ents.find(x => /^Stock Zoe/.test(x)) || '', samE = ents.find(x => /^Stock Sam/.test(x)) || '';
  check(zoe.includes('added after check-in') && !samE.includes('added after check-in'), say('check-in shows Zoe as the new one, not Sam')); await shot(cid + '-checkin', '.ent');
  const tick = i => page.$$eval('.ent', (l, i) => [...l.find(x => /^Stock\s+Zoe/.test(x.innerText)).querySelectorAll('input[type=checkbox]')][i].click(), i);
  await tick(0); await settle(); await tick(1); await settle();
  const z = (await by('Zoe', 'ks'))[0]; check(z && z.kid === 0 && z.paid && z.tech && z.id !== `${me}_ks_1` && JSON.stringify((await runs()).find(r => r.id === `${me}_ks_1`)) === sam, say('ticking Zoe gives Zoe a run of her own; Sam\u2019s still has Sam\u2019s name'));

  // The desk can take Pat out of Stock too, which used to be refused once a run in the class was scored.
  await page.click('details.drv summary'); await page.click(`[data-a=dm][data-k=ks][data-w=""]`); await settle();
  check(!(await by('Pat', 'ks')).length && (await by('Zoe', 'ks')).length === 1 && JSON.stringify((await runs()).find(r => r.id === `${me}_ks_1`)) === sam, say('the desk takes out one driver without moving the others'));
}
// A driver who isn't on the form's screen any more: an organizer's screen hides the leftover run by itself.
await edit({'contests/old/entries/demo-admin': {kidCounts: {ks: [1, 1]}, counts: {ks: 2}, self: {}, ts: Date.now()}, 'contests/old/runs/demo-admin_km_0': {state: 'waiting'}});
await page.goto(base + '#/c/old/run'); await page.waitForSelector('[data-a=rcview]'); await settle(); check(!/Modified/.test(await page.innerText('.sched')), 'a leftover run nobody cleaned up is not scheduled either');

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
