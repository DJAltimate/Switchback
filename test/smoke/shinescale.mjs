// Browser smoke test: the Show and Shine truck's scale comes from My garage, on both registration forms.
// Demo mode, like tabs.mjs. Run: node test/smoke/shinescale.mjs (SHOTS=dir also saves screenshots)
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
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k);
const settle = () => page.waitForTimeout(350), me = 'demo-admin', K = [['ks', 'cc-s', '1/24 Stock']];
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const form = {askYoung: false, perClass: 1, classIntro: '', judge: false, setup: false, freeAsk: false, fields: []};
const event = (id, name, x = {}) => ({['contests/' + id]: {compId: 'pr', name, published: true, regOpen: true, regMode: 'open', start: day(9), end: day(9), dates: [], regForm: form, showShine: {on: true, scales: ['1/18', '1/24', '1/30']}, courses: [{id: 'c1', name: 'Course 1'}], classes: K.map(([k, compClassId, n]) => ({id: k + id, compClassId, name: n, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''})), ...x}});
const car = (id, name, scale) => ({[`profiles/${me}/cars/${id}`]: {name, number: '7', brand: 'Other', model: name, scale, build: 'stock', photo, photoAt: Date.now()}});
await edit({'competitions/pr': {name: 'Shine Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: K.map(([, id, name]) => ({id, name, feeAdult: 10, feeYoung: 5, rules: ''}))},
  ...car('a24', 'Goat', '1/24'), ...car('b32', 'Tiny', '1/32'), ...car('c0', 'Mystery', ''), ...car('d10', 'Big Rig', '1/10'),
  ...event('old', 'Standard Form'), ...event('new', 'New Form', {regNew: true})});
await page.goto(base + '#/'); await settle();
const entry = id => doc(`contests/${id}/ssEntries/${me}`), pick = async id => { await page.selectOption('[data-ssf=carId]', id); await settle(); };
const menu = () => page.$('[data-ssf=scale]'), said = () => page.innerText('#ssscale'), submit = () => page.click('#rf button[type=submit]');

for (const [id, label] of [['old', 'standard form'], ['new', 'new form']]) {
  await page.goto(base + `#/c/${id}/register`); await page.waitForSelector('#rf', {timeout: 12000}); await settle();
  if (id === 'old') { await page.fill('[name=first]', 'Pat'); await page.fill('[name=last]', 'Lee'); await page.check('#rf input[name=adult][value="Yes, 18 or older"]'); } else await page.waitForSelector('#regcls');   // the new form remembers who is driving
  await page.check(`[data-rself=ks${id}]`); await page.check('[data-ssf=on]');
  check(await page.isVisible('[data-ssf=carId]'), `${label}: ticking the box shows the truck menu`); await page.uncheck('[data-ssf=on]'); check(!(await page.isVisible('[data-ssf=carId]')), `${label}: unticking hides it`); await page.check('[data-ssf=on]');
  check(!(await menu()), `${label}: no scale question before a truck is chosen`);
  await pick('a24'); check(!(await menu()) && (await said()).includes('1/24'), `${label}: the scale comes from My garage`); await shot(id + '-known', '#ssreg');
  await pick('c0'); check(!!(await menu()) && await page.inputValue('[data-ssf=scale]') === '', `${label}: a truck with no scale asks, and doesn\u2019t keep the last truck\u2019s`); await shot(id + '-missing', '#ssreg');
  await page.check('[name=ack]'); await submit(); await settle(); check((await page.innerText('#rmsg')).includes('Choose the Show and Shine scale') && !(await entry(id)), `${label}: it can\u2019t be sent without one`);
  await page.selectOption('[data-ssf=scale]', '1/18'); await submit(); await page.waitForTimeout(900); check((await entry(id))?.scale === '1/18' && (await entry(id)).carId === 'c0', `${label}: the driver\u2019s own answer is saved`);
  check(await page.isChecked('[data-ssf=on]') && await page.inputValue('[data-ssf=carId]') === 'c0' && await page.inputValue('[data-ssf=scale]') === '1/18', `${label}: the form still shows the saved entry`);
  await settle(); check(await page.isDisabled('#rf button[type=submit]'), `${label}: nothing to update right after saving`); const ts = (await doc(`contests/${id}/entries/${me}`)).ts;
  await page.selectOption(`[data-rcar=ks${id}]`, ''); await submit(); await page.waitForTimeout(900); check((await entry(id))?.carId === 'c0' && (await doc(`contests/${id}/entries/${me}`)).ts > ts, `${label}: updating the registration again keeps it`);
  await pick('d10'); check(!!(await menu()) && (await said()).includes('1/10'), `${label}: a scale this event has no group for still asks`);
  await pick('b32'); check(!(await menu()) && (await said()).includes('1/32') && (await said()).includes('1/30'), `${label}: a 1/32 truck is told it competes with 1/30`);
  await submit(); await page.waitForTimeout(900); check((await entry(id))?.scale === '1/30' && (await entry(id)).carId === 'b32', `${label}: and is saved there`);
}

// Photo age: a photo from before registration opened, or from before photos were dated, is fine; an old one isn't.
await edit({...car('p1', 'Before Opening', '1/24'), ...car('p2', 'Undated', '1/24'), ...car('p3', 'Old Photo', '1/24'), ...event('late', 'Just Opened', {regFrom: Date.now()})});
await edit({[`profiles/${me}/cars/p1`]: {photoAt: Date.now() - 20 * 864e5}, [`profiles/${me}/cars/p2`]: {photoAt: 0, ts: Date.now() - 864e5}, [`profiles/${me}/cars/p3`]: {photoAt: Date.now() - 120 * 864e5}});
await page.goto(base + '#/'); await settle(); await page.goto(base + '#/c/late/register'); await page.waitForSelector('#rf', {timeout: 12000}); await settle(); await page.check('[data-ssf=on]');
const photoSays = () => page.innerText('#ssphoto');
await pick('p1'); check((await photoSays()).includes('goes on the ballot'), 'a 20-day-old photo is fine when registration opened today');
await pick('p3'); check((await photoSays()).includes('more than 90 days old'), 'a 120-day-old photo asks for a new one'); await shot('old-photo', '#ssreg');
// Undated photos date from Dec 21, 2026 at the latest, so this one passes only while that is within 90 days.
await pick('p2'); check((await photoSays()).includes('goes on the ballot') === (Date.now() - 90 * 864e5 <= Date.UTC(2026, 11, 22)), 'an undated photo counts from the day the truck was added');

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
