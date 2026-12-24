// Browser smoke test: box stock or modified trucks, which trucks fit a class, and moving an entry at check-in.
// Demo mode, like tabs.mjs. Run: node test/smoke/trucks.mjs (SHOTS=dir also saves screenshots)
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
const page = await ctx.newPage(); page.setDefaultTimeout(8000);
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
const settle = () => page.waitForTimeout(350);
const K = [['ks', 'cc-s', 'SCX30 Stock', 10], ['km', 'cc-m', 'SCX30 Modified', 15], ['kt', 'cc-t', 'Small Tile MAX', 10], ['k18', 'cc-18', '1/18th Scale Stock', 10]];
const me = 'demo-admin', truck = x => ({scale: '1/30', brand: 'Axial', kit: 'SCX30', model: 'Axial SCX30', ts: 1, ...x});
await edit({'competitions/pc': {name: 'Fit Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: K.map(([, id, name, fee]) => ({id, name, feeAdult: fee, feeYoung: 5, rules: ''}))},
  'contests/f1': {compId: 'pc', name: 'Fit Rumble', published: true, regOpen: true, regMode: '', start: day(5), end: day(5), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: K.map(([id, compClassId, name, fee]) => ({id, compClassId, name, feeAdult: fee, feeYoung: 5, courseId: 'c1', rules: ''}))},
  [`profiles/${me}`]: {first: 'Demo', last: 'Admin', carNumber: '7'},
  [`profiles/${me}/cars/blue`]: truck({name: 'Blue Bronco', number: '12'}), [`profiles/${me}/cars/big`]: truck({name: 'Big Red', number: '18', scale: '1/18', kit: 'TRX-4M', brand: 'Traxxas', model: 'Traxxas TRX-4M', build: 'modified', ts: 2})});
await settle();

// ---- My garage ----
await page.goto(base + '#/me'); await page.waitForSelector('#car_blue');
check(!!(await page.$('#car_blue [data-fitbuild]')) && !(await page.$('#car_big [data-fitbuild]')), 'only a truck with no answer asks if it is box stock'); await shot('garage-ask', '#car_blue');
await page.click('#car_blue [data-fitbuild=unsure]'); await settle();
check((await doc(`profiles/${me}/cars/blue`)).build === 'unsure' && (await page.innerText('#car_blue')).includes('Not sure'), 'one tap saves it');
await page.click('#car_big [data-a=caredit]'); check(await page.inputValue('#cf_build') === 'modified', 'the form shows the answer'); await shot('garage-form', '#cf_build');
await page.click('[data-a=carsave]'); await settle(); check((await doc(`profiles/${me}/cars/big`)).build === 'modified', 'saving keeps it');

// ---- competition page ----
await page.goto(base + '#/k/pc'); await page.waitForSelector('#classesadmin');
check((await page.innerText('#classesadmin')).includes('1/30 and 1/32 \u00b7 box stock only'), 'classes show what the name says until it is set'); await shot('classes', '#classesadmin .cllist');
await page.click('[data-o=cledit]');
const box = '.fitcars[data-list=not][data-i="3"]', row = n => `${box} .fitcar[data-n="${n}"]`, add = () => page.click(`${box} [data-fc=add]`);
await add(); await page.selectOption(row(0) + ' .fc-b', 'Redcat Racing'); await page.click('[data-o=clsave]'); await settle();
check(!!(await page.$(row(0))) && (await page.innerText('body')).includes('Choose the Redcat Racing model'), 'a brand without a model is asked about, not taken as the whole brand');
await page.selectOption(row(0) + ' .fc-k', 'Ascent-18 Apex'); await add(); await page.selectOption(row(1) + ' .fc-b', 'Axial'); await page.selectOption(row(1) + ' .fc-k', 'UTB18 Capra');
await add(); await page.selectOption(row(2) + ' .fc-b', '_other'); await page.fill(row(2) + ' .fc-t', 'Losi Mini'); await add();
await edit({'competitions/pc': {about: 'Changed by someone else'}}); await settle();
check(await page.inputValue(row(0) + ' .fc-k') === 'Ascent-18 Apex' && await page.inputValue(row(2) + ' .fc-t') === 'Losi Mini' && !!(await page.$(row(3))), 'someone else\u2019s change doesn\u2019t clear the form');
await page.click(row(3) + ' [data-fc=del]'); await page.click(row(2) + ' [data-fc=del]'); check((await page.$$(box + ' .fitcar')).length === 2, 'minus takes a truck off'); await shot('class-form', box); if (SHOTS) { await page.setViewportSize({width: 820, height: 844}); await shot('class-form-wide', box); await page.setViewportSize({width: 390, height: 844}); } await page.click('[data-o=clsave]'); await settle();
let list = (await doc('competitions/pc')).classes;
check(JSON.stringify(list[3].fit?.not) === JSON.stringify([{brand: 'Redcat Racing', kit: 'Ascent-18 Apex'}, {brand: 'Axial', kit: 'UTB18 Capra'}]) && list[3].fit.build === 'stock' && list[3].fit.scales.join() === '1/18' && !list[0].fit, 'only the class that was changed is saved');

// ---- registering ----
await page.goto(base + '#/c/f1/register'); await page.waitForSelector('#rf'); await page.waitForTimeout(600);
await page.check('[data-rself=ks]'); await settle();
const sel = '[data-rcar=ks][data-key=s0]';
check((await page.$$eval(sel + ' optgroup', l => l.map(g => g.label + ':' + g.textContent.trim()))).join(' | ') === 'Might fit:#12 Blue Bronco | Doesn\u2019t fit this class:#18 Big Red', 'the menu sorts trucks by fit');
await page.selectOption(sel, 'big'); await settle(); check((await page.innerText('#regcls')).includes('may not be allowed'), 'a truck that does not fit says why'); await shot('reg-nofit', '.fitnote');
await page.selectOption(sel, 'blue'); await settle(); await shot('reg-ask', '.fitnote');
await page.click('#rf [data-fitbuild=stock]'); await settle();
check((await doc(`profiles/${me}/cars/blue`)).build === 'stock' && !(await page.$('.fitnote')) && await page.inputValue(sel) === 'blue', 'answering on the form saves to the garage');
await page.check('[data-rself=kt]'); await settle(); check(await page.inputValue('[data-rcar=kt][data-key=s0]') === 'blue', 'the only truck that fits is picked'); await shot('reg-fits', '[data-rcar=kt]');
await page.selectOption('[data-rcar=kt][data-key=s0]', ''); await settle(); check(await page.inputValue('[data-rcar=kt][data-key=s0]') === '', 'and can be cleared');
await page.uncheck('[data-rself=kt]');
await page.check('#rf input[name=adult][value^=Yes]'); for (const n of ['setup', 'judge']) if (await page.$(`#rf input[name=${n}]`)) await page.check(`#rf input[name=${n}][value^=${n === 'judge' ? 'no' : 'No'}]`);
for (const q of await page.$$('#rf select[data-q]')) await q.selectOption({index: 1});
for (const q of await page.$$eval('#rf input[type=radio][data-q]', l => [...new Set(l.map(x => x.name))])) await page.check(`#rf input[name="${q}"] >> nth=0`);
await page.check('#rf input[name=ack]'); await page.click('#rf button[type=submit]'); await page.waitForTimeout(900);
let en = await doc(`contests/f1/entries/${me}`);
check(en?.carsFor?.ks?.s0?.build === 'stock' && en.carsFor.ks.s0.scale === '1/30', 'the entry keeps what the driver said: ' + (en ? '' : await page.innerText('#rmsg')));

// ---- check-in desk ----
await edit({'contests/f1/entries/other': {uid: 'other', name: 'Pat Lee', adult: true, self: {km: 1}, kidCounts: {}, counts: {km: 1}, carsFor: {km: {s0: {id: 'x', name: 'Pat truck', number: '12'}}}, present: false, free: 0, judge: 'no'}});
await page.goto(base + '#/c/f1/checkin'); await page.waitForSelector('#cklist .card'); await page.fill('#q', 'Demo'); await settle();
await page.click('[data-a=here]'); await settle();
await page.click(`[data-a=ck][data-f=paid][data-s="${me}_ks_0"]`).catch(() => {}); await page.click(`[data-a=ck][data-f=tech][data-s="${me}_ks_0"]`); await settle();
await edit({[`contests/f1/runs/${me}_ks_0`]: {paid: true}}); await settle();
check((await page.innerText('.fitck')).includes('driver says box stock'), 'the desk sees what the driver said'); await shot('desk', '.fitck');
await page.click('[data-mv=open]'); await settle();
check(await page.$eval('#mvm select', x => x.selectedOptions[0].text) === 'SCX30 Modified', 'the Modified class comes first');
check((await page.innerText('#mvm')).includes('Collect $5 more'), 'the fee difference shows'); await shot('move');
await page.click('[data-mv=go]'); await page.waitForTimeout(500);
check((await page.innerText('#mvm')).includes('#12 is already used in SCX30 Modified by Pat Lee'), 'a number someone else has is refused'); await shot('move-number');
await page.fill('#mvm [data-mv=num]', '14'); await page.click('[data-mv=go]'); await page.waitForFunction(() => !document.querySelector('#mvm'));
en = await doc(`contests/f1/entries/${me}`); const run = await doc(`contests/f1/runs/${me}_km_0`);
check(!en.counts.ks && en.counts.km === 1 && en.self.km === 1 && en.carsFor.km.s0.build === 'modified' && en.carsFor.km.s0.moved && !en.carsFor.ks, 'the entry moved');
check(run?.classId === 'km' && run.carNumber === '14' && run.paid === true && run.tech === false && run.present === true && !(await doc(`contests/f1/runs/${me}_ks_0`)), 'its run moved, still paid, tech to do again'); await shot('desk-after', '.fitck');

// The driver is asked to fix the truck in the garage.
await page.goto(base + '#/me'); await page.waitForSelector('#movednote .note'); await shot('garage-moved', '#movednote');
await page.click('#movednote [data-fitbuild=modified]'); await settle();
check((await doc(`profiles/${me}/cars/blue`)).build === 'modified' && !(await page.$('#movednote .note')), 'one tap marks it modified');

// The driver says no.
await edit({'contests/f1/entries/other': {self: {ks: 1}, counts: {ks: 1}, present: true, carsFor: {ks: {s0: {id: 'x', name: 'Pat truck', number: '12', build: 'stock', scale: '1/30'}}}}, 'contests/f1/runs/other_ks_0': {uid: 'other', classId: 'ks', courseId: 'c1', k: 0, kid: null, kidId: '', young: false, display: 'Pat L.', present: true, paid: true, tech: false, state: 'waiting', seq: 1, carNumber: '12'}});
await page.goto(base + '#/c/f1/checkin'); await page.waitForSelector('#cklist .card'); await page.fill('#q', 'Pat'); await settle();
await page.click('[data-mv=open]'); await settle(); check((await page.innerText('[data-mv=out]')).toLowerCase().includes('give back $10'), 'taking it out says what to give back');
await page.click('[data-mv=out]'); await page.waitForFunction(() => !document.querySelector('#mvm'));
check(!(await doc('contests/f1/runs/other_ks_0')) && !(await doc('contests/f1/entries/other')).counts.ks, 'the entry is out');
// Add/Remove Classes down to none really removes it.
await page.evaluate(() => document.querySelector('details.drv').open = true); await page.click('[data-a=dp][data-k=km]'); await settle(); await page.evaluate(() => document.querySelector('details.drv').open = true); await page.click('[data-a=dm][data-k=km]'); await settle();
check(!(await doc('contests/f1/entries/other')).counts.km, 'removing the last entry in a class sticks');

// ---- a truck that isn't allowed in a class ----
const apexOld = {name: 'Apex One', number: '21', scale: '1/18', brand: 'Redcat Racing', kit: 'Ascent-18', body: 'Apex', model: 'Redcat Racing Ascent-18 Apex', build: 'stock', ts: 3};   // saved before the Apex was in the list
await edit({[`profiles/${me}/cars/apex`]: apexOld, [`profiles/${me}/cars/plain`]: {...apexOld, name: 'Plain One', number: '22', body: '', model: 'Redcat Racing Ascent-18', ts: 4}});
await page.goto(base + '#/me'); await page.waitForSelector('#car_apex'); await page.click('#car_apex [data-a=caredit]');
check(await page.inputValue('#cf_kit') === 'Ascent-18 Apex' && await page.inputValue('#cf_body') === '', 'My garage has the Apex as its own model'); await shot('garage-apex', '#cf_kit'); await page.click('[data-a=carcancel]');
await page.goto(base + '#/c/f1/register'); await page.waitForSelector('#rf'); await page.waitForTimeout(600); await page.check('[data-rself=k18]'); await settle();
const s18 = '[data-rcar=k18][data-key=s0]';
check(await page.$eval(s18 + ' option[value=apex]', o => o.disabled && o.parentElement.label === 'Not allowed in this class') && await page.inputValue(s18) === 'plain', 'the Apex can\u2019t be picked; the plain Ascent-18 can'); await shot('reg-banned', s18);
await page.$eval(s18, x => { x.querySelector('option[value=apex]').disabled = false; x.value = 'apex'; x.dispatchEvent(new Event('input', {bubbles: true})); x.dispatchEvent(new Event('change', {bubbles: true})); }); await settle();
check((await page.innerText('.fitnote')).includes('can\u2019t be entered here'), 'a truck picked earlier says why'); await shot('reg-banned-note', '.fitnote');
await page.check('#rf input[name=ack]'); await page.click('#rf button[type=submit]'); await page.waitForTimeout(700);
check((await page.innerText('#rmsg')).includes('Apex One can\u2019t be entered in 1/18th Scale Stock') && !(await doc(`contests/f1/entries/${me}`)).counts.k18, 'and it can\u2019t be registered');
await page.selectOption(s18, 'plain'); await settle(); await page.click('#rf button[type=submit]'); await page.waitForTimeout(900);
en = await doc(`contests/f1/entries/${me}`); check(en.counts.k18 === 1 && en.carsFor.k18.s0.kit === 'Ascent-18', 'the plain one registers, model and all: ' + await page.innerText('#rmsg'));
// At the desk: tech waits until an organizer allows it.
const snap = {id: 'z', name: 'Kim truck', number: '31', build: 'stock', scale: '1/18', brand: 'Axial', kit: 'UTB18 Capra', model: 'Axial UTB18 Capra'};
await edit({'contests/f1/entries/kim': {uid: 'kim', name: 'Kim Roe', adult: true, self: {k18: 1}, kidCounts: {}, counts: {k18: 1}, carsFor: {k18: {s0: snap}}, present: true, free: 0, judge: 'no'}});
await page.goto(base + '#/c/f1/checkin'); await page.waitForSelector('#cklist .card'); await page.fill('#q', 'Kim'); await settle();
const tech = '[data-a=ck][data-f=tech][data-id=kim]', kimTech = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).some(([k, v]) => k.startsWith('contests/f1/runs/kim') && v.tech));
await page.click(tech); await settle();
check(!(await kimTech()) && !(await page.isChecked(tech)) && (await page.innerText('body')).includes('Axial UTB18 Capra isn\u2019t allowed in this class.'), 'tech can\u2019t pass it yet'); await shot('desk-banned', '.fitck');
await page.click('[data-mv=allow]'); await settle(); check((await page.innerText('.fitck')).includes('allowed here by an organizer') && (await doc('contests/f1/entries/kim')).carsFor.k18.s0.allowed === true, 'an organizer can allow it'); await shot('desk-allowed', '.fitck');
await page.click(tech); await settle(); check(await kimTech(), 'then tech can');

check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
