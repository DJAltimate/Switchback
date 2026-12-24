// Browser smoke test: the profile-first registration form: a newcomer, the next event, someone who registered on the
// old form, switching back, and check-in.
// Demo mode, like tabs.mjs. Run: node test/smoke/regform.mjs (SHOTS=dir also saves screenshots)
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
const settle = () => page.waitForTimeout(350);
const me = 'demo-admin', K = [['ks', 'cc-s', '1/30 & 1/32 Stock'], ['km', 'cc-m', '1/30 & 1/32 Modified']];
const form = {askYoung: true, maxYoung: 5, perClass: 1, classIntro: '', judge: true, judgeLabel: 'Would you judge?', setup: true, setupLabel: 'Can you help with setup?', freeAsk: false, freeAskLabel: '', fields: [{id: 'heard', type: 'select', label: 'How did you hear about this event?', options: ['YouTube', 'Other'], required: true}, {id: 'prev', type: 'radio', label: 'Have you attended a previous competition?', options: ['Yes', 'No'], required: true}, {id: 'qlunch', type: 'radio', label: 'Staying for lunch?', options: ['Yes', 'No'], required: true}]};
const event = (id, name, d, x = {}) => ({['contests/' + id]: {compId: 'pr', name, published: true, regOpen: true, regMode: 'open', start: day(d), end: day(d), dates: [], regForm: form, courses: [{id: 'c1', name: 'Course 1'}], classes: K.map(([k, compClassId, n]) => ({id: k + id, compClassId, name: n, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''})), ...x}});
await edit({'competitions/pr': {name: 'Reg Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: K.map(([, id, name]) => ({id, name, feeAdult: 10, feeYoung: 5, rules: ''}))},
  ...event('jan', 'January Rumble', 0), ...event('feb', 'February Rumble', 28, {regNew: true}), ...event('mar', 'March Rumble', 60, {regNew: true})});
await settle();
const open = async id => { await page.goto(base + `#/c/${id}/register`); await page.waitForSelector('#rf', {timeout: 12000}); await settle(); }, text = () => page.innerText('#tabbody'), next = () => page.click('#rf button[type=submit]');
const radio = (n, v) => page.check(`#rf input[name=${n}][value="${v}"]`), entry = id => doc(`contests/${id}/entries/${me}`), answers = async id => (await doc(`contests/${id}/contacts/${me}`))?.answers || {};

// ---- someone new ----
await open('feb'); check((await text()).toUpperCase().includes('WHO\u2019S DRIVING') && !(await page.$('#regcls')), 'a newcomer starts with who is driving');
await page.fill('[name=first]', 'Pat'); await page.fill('[name=last]', 'Lee'); await next(); check((await page.innerText('#rmsg')).includes('18 or older'), 'it says what is missing');
await radio('adult', 'Yes, 18 or older'); await page.selectOption('[data-q=heard]', 'YouTube'); await page.check('[data-q=prev][value=No]');
await page.check('[name=parent]'); await page.check('[name=kidConsent]'); await page.fill('[data-nick="0"]', 'Sam'); await page.check('[data-kfirst="0"]'); await shot('1-who', '#rf h2'); await next(); await settle();
check((await text()).toUpperCase().includes('ADD A TRUCK'), 'then a truck'); await page.fill('#cf_name', 'Blue Bronco'); await page.fill('#cf_num', '12'); await page.selectOption('#cf_brand', 'Axial'); await page.selectOption('#cf_kit', 'SCX30'); await page.selectOption('#cf_build', 'stock'); await shot('2-truck', '.rqwho');
await next(); await page.waitForSelector('#regcls'); await settle(); check((await text()).includes('#12 Blue Bronco') && (await text()).includes('with Sam'), 'then the classes, with the truck and the youth driver'); await shot('3-classes', '.rqwho');
await page.check('[data-rself=ksfeb]'); await page.check('[data-rkid=ksfeb]'); await settle(); await radio('judge', 'learn'); await radio('setup', 'No'); await next(); check((await page.innerText('#rmsg')).includes('lunch'), 'the event\u2019s own questions are still asked');
await page.check('[data-q=qlunch][value=Yes]'); await page.check('[name=ack]'); await next(); await page.waitForSelector('[data-rq=next]');
let e = await entry('feb'); check(e.counts.ksfeb === 2 && e.self.ksfeb === 1 && e.kidCounts.ksfeb[0] === 1 && e.adult && e.answers.prev && !e.answers.heard && (await answers('feb')).heard === 'YouTube' && e.kidNames[0] === 'Sam' && e.form.first === 'Pat', 'saved like the standard form'); check(e.kidFirst?.length === 1 && e.kidFirst[0] === true, 'with the youth driver\u2019s first-time answer');
check((await page.innerText('#rqnext')).includes('March Rumble') && !(await page.innerText('#rqnext')).includes('January'), 'it offers the other event with the new form'); await shot('4-next', '#rqnext');

// ---- the next event, same answers ----
await page.click('[data-rq=next]'); await page.waitForSelector('#regcls'); await settle();
check(await page.isChecked('[data-rself=ksmar]') && await page.isChecked('[data-rkid=ksmar]') && await page.isChecked('[name=judge][value=learn]') && !(await page.isChecked('[name=ack]')) && !(await entry('mar')), 'everything is filled in, but nothing is saved yet'); await shot('5-same', '#regcls');
await page.check('[data-q=qlunch][value=No]'); await page.check('[name=ack]'); await next(); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.toLowerCase().includes('in!')); check((await entry('mar')).counts.ksmar === 2, 'the second event takes a few taps');
await settle(); check(!(await page.$('[data-rq=next]')), 'nothing left to offer');

// ---- "Update registration" only when something changed (every save sends an email) ----
const off = () => page.isDisabled('[data-regsave]'), stamp = async id => (await entry(id)).ts, press = () => page.$eval('#rf', f => f.requestSubmit());   // past the button, like an old tap
check(await off() && await page.isVisible('#regsame'), 'right after registering there is nothing to update, and it says so'); await shot('5b-up-to-date', '#regsame');
await open('mar'); let ts = await stamp('mar'); check(await off(), 'nor when the form is opened again'); await press(); await settle(); check(await stamp('mar') === ts && (await page.innerText('#rmsg')).includes('already up to date'), 'an unchanged form is not saved again');
await page.check('[data-rself=kmmar]'); await settle(); check(!(await off()) && !(await page.isVisible('#regsame')), 'a class added turns the button on'); await page.uncheck('[data-rself=kmmar]'); await settle(); check(await off(), 'and taking it off again turns it off');
await radio('judge', 'no'); await settle(); await next(); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.toLowerCase().includes('in!')); await settle(); check(await stamp('mar') !== ts && (await entry('mar')).judge === 'no' && await off(), 'a real change is saved, and then it is up to date again');
await page.fill('[data-rnum=ksmar][data-key=s0]', '44'); await settle(); check(!(await off()), 'so does another car number'); await next(); await settle(); await settle(); await open('mar'); check((await entry('mar')).carsFor.ksmar.s0.number === '44' && await off(), 'which is still up to date after coming back');
ts = await stamp('mar');

// ---- change who, and switch back to the standard form ----
await page.click('[data-rq=who]'); await page.fill('[name=last]', 'Leeds'); await next(); await settle(); await next(); await settle(); await settle(); check((await entry('mar')).name === 'Pat Leeds' && (await entry('mar')).counts.ksmar === 2, 'editing the name keeps the classes'); check(await stamp('mar') !== ts && await off(), 'and a new name counts as a change');
await edit({'contests/feb': {regNew: false}}); await page.goto(base + '#/'); await settle(); await page.goto(base + '#/c/feb/register'); await page.waitForSelector('#rf'); await settle();
check(!(await page.$('.rq')) && await page.inputValue('[name=first]') === 'Pat' && await page.isChecked('[data-rself=ksfeb]'), 'switched back, the standard form opens the same registration'); await settle(); check(!(await off()), 'the number 44 typed for March can be brought over here');
await next(); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.toLowerCase().includes('in!')); await settle(); check((await entry('feb')).carsFor.ksfeb.s0.number === '44' && await off(), 'then the standard form is up to date too');
await page.fill('[name=first]', 'Patt'); await settle(); check(!(await off()), 'until something is typed'); await page.fill('[name=first]', 'Pat'); await settle(); check(await off(), 'and put back');

// ---- someone who registered for January on the standard form ----
await edit({[`contests/feb/entries/${me}`]: null, [`contests/mar/entries/${me}`]: null, 'contests/feb': {regNew: true}}); await settle(); await page.goto(base + '#/'); await settle();
await edit({[`contests/jan/entries/${me}`]: {...e, counts: {ksjan: 2}, self: {ksjan: 1}, kidCounts: {ksjan: [1]}, carsFor: {ksjan: {s0: Object.values(e.carsFor.ksfeb)[0]}}, cars: {}, present: true, ts: Date.now()}, [`contests/jan/contacts/${me}`]: {email: 'x@x', at: 1, answers: await answers('mar')}}); await settle();
await open('jan'); await page.goto(base + '#/'); await settle(); await open('feb'); check(!!(await page.$('#regcls')) && (await text()).includes('Pat Lee') && !(await page.isChecked('[data-rself=ksfeb]')), 'their details are carried over; no class is picked for them'); await shot('6-returning', '.rqwho');
await page.click('[data-rq=same]'); await settle(); check(await page.isChecked('[data-rself=ksfeb]') && await page.isChecked('[data-rkid=ksfeb]') && !!(await page.inputValue('[data-rcar=ksfeb][data-key=s0]')), 'Same as last time fills in the classes and truck');
await radio('judge', 'no'); await radio('setup', 'No'); await page.check('[data-q=qlunch][value=No]'); await page.check('[name=ack]'); await next(); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.toLowerCase().includes('in!'));
check((await entry('feb')).answers.prev === 'Yes', 'having checked in for January counts as having been before');

// ---- the desk, and January's own form ----
await page.goto(base + '#/c/feb/checkin'); await page.waitForSelector('#cklist .card'); await page.fill('#q', 'Pat'); await settle(); await page.click(`[data-a=here][data-id="${me}"]`); await settle();
const runs = await page.evaluate(me => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k, v]) => k.startsWith('contests/feb/runs/') && v.uid === me).map(([, v]) => [v.display, v.young, v.present]), me); check(runs.length === 2 && runs.some(r => r[0] === 'Pat L.' && !r[1]) && runs.some(r => r[0].startsWith('Sam') && r[1]), 'check-in works the same');
await page.goto(base + '#/c/jan/register'); await page.waitForSelector('#rf'); check(!(await page.$('.rq')) && !!(await page.$('#rf [name=first]')), 'January keeps the standard form');
await page.goto(base + '#/c/jan/setup'); await page.waitForSelector('[data-p=regNew]'); check(!(await page.isChecked('[data-p=regNew]')), 'Setup has the switch, off by default'); await shot('7-switch', '[data-p=regNew]');

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
