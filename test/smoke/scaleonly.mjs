// Browser smoke test: an event that only shows trucks matching the class scale (contest.scaleOnly), on both registration forms.
// Demo mode, like tabs.mjs. Run: node test/smoke/scaleonly.mjs (SHOTS=dir also saves screenshots)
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
const me = 'demo-admin', K = [['ks', 'cc-s', '1/30 & 1/32 Stock'], ['k24', 'cc-24', '1/24 Modified'], ['ko', 'cc-o', 'Night Crawl']];
const form = {askYoung: true, maxYoung: 5, perClass: 1, classIntro: '', judge: false, setup: false, freeAsk: false, fields: []};
const event = (id, name, x = {}) => ({['contests/' + id]: {compId: 'pr', name, published: true, regOpen: true, regMode: 'open', start: day(9), end: day(9), dates: [], regForm: form, courses: [{id: 'c1', name: 'Course 1'}], classes: K.map(([k, compClassId, n]) => ({id: k + id, compClassId, name: n, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''})), ...x}});
const truck = (id, name, number, scale, brand, kit, build = 'stock') => ({[`profiles/${me}/cars/${id}`]: {name, number, scale, brand, kit, model: `${brand} ${kit}`, build, ts: Number(number)}});
const notBanned = {scales: ['1/32', '1/30'], build: 'stock', only: [], not: [{brand: 'FMS', kit: ''}]};
await edit({'competitions/pr': {name: 'Scale Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: K.map(([, id, name]) => ({id, name, feeAdult: 10, feeYoung: 5, rules: '', ...(id === 'cc-s' ? {fit: notBanned} : {})}))},
  ...event('old', 'Standard Form'), ...event('new', 'New Form', {regNew: true}), [`profiles/${me}`]: {first: 'Pat', last: 'Lee', carNumber: '7'},
  ...truck('blue', 'Blue Bronco', '12', '1/30', 'Axial', 'SCX30'), ...truck('tiny', 'Tiny', '13', '1/32', 'Axial', 'SCX30'), ...truck('capra', 'Capra', '18', '1/18', 'Axial', 'UTB18 Capra'), ...truck('nos', 'Mystery', '19', '', 'Homemade', 'Rig'), ...truck('fms', 'Banned One', '30', '1/30', 'FMS', 'Thing')});
await settle();
const open = async id => { await page.goto(base + '#/'); await settle(); await page.goto(base + `#/c/${id}/register`); await page.waitForSelector('#rf'); await settle(); await settle(); };
const sel = (k, key = 's0') => `[data-rcar=${k}][data-key=${key}]`, menu = (k, key) => page.$$eval(sel(k, key) + ' option', l => l.map(o => o.textContent.trim() + (o.disabled ? ' [off]' : '')).slice(1).sort().join(' | '));
const entry = id => doc(`contests/${id}/entries/${me}`), submit = async () => { await page.check('[name=ack]'); await page.click('#rf button[type=submit]'); await settle(); await settle(); await settle(); };
const ALL = '#12 Blue Bronco | #13 Tiny | #18 Capra | #19 Mystery | #30 Banned One [off]', RIGHT = '#12 Blue Bronco | #13 Tiny | #19 Mystery (add a scale) | #30 Banned One [off]';

// ---- off by default ----
await open('old'); await page.check('[data-rself=ksold]'); await settle(); check(await menu('ksold') === ALL, 'switched off, every truck is listed: ' + await menu('ksold'));
// Registered with a truck of another scale before the switch goes on.
await page.selectOption(sel('ksold'), 'capra'); await page.check('[name=adult][value^=Yes]'); await submit(); check((await entry('old'))?.carsFor?.ksold?.s0?.id === 'capra', 'a wrong scale is only a warning');

// ---- Setup ----
for (const id of ['old', 'new']) {
  await page.goto(base + `#/c/${id}/setup`); await page.waitForSelector('[data-scaleall]');
  if (id === 'old') { check(!(await page.isChecked('[data-scaleall]')), 'Setup has the switch, off by default'); const l = await page.innerText('#scalelist'); check(/class takes 1\/30 and 1\/32/.test(l) && /class takes 1\/24/.test(l) && /Night Crawl: takes any scale/.test(l) && (await page.$$('[data-scalek]')).length === 2, 'and says what each class takes'); }
  await page.check('[data-scaleall]'); if (id === 'old') await shot('1-setup', '#scalelist'); await page.click('[data-a=savesetup]'); await settle(); check((await doc('contests/' + id)).scaleOnly === true, 'the switch is saved');
}

// One class off, for a fully open class; then the switch for all of them again.
const mixed = () => page.$eval('[data-scaleall]', x => x.indeterminate);
await page.uncheck('[data-scalek="1"]'); await settle(); check(await mixed() && await page.isChecked('[data-scalek="0"]') && (await page.innerText('#scaleonly')).includes('on for 1 of 2'), 'one class can be turned off by itself'); await shot('1b-per-class', '#scalelist');
await page.click('[data-a=savesetup]'); await settle(); check((await doc('contests/new')).classes[1].scaleOnly === false, 'and that is saved');
await open('new'); await page.check('[data-rself=ksnew]'); await page.check('[data-rself=k24new]'); await settle(); check(await menu('ksnew') === RIGHT && await menu('k24new') === ALL.replace(' [off]', ''), 'that class lists every truck, the other only its scale');
await page.uncheck('[data-rself=ksnew]'); await page.uncheck('[data-rself=k24new]');
await page.goto(base + '#/c/new/setup'); await page.waitForSelector('[data-scaleall]'); await settle(); check(await mixed(), 'Setup opens again the same way');
await page.click('[data-scaleall]'); await settle(); check(await page.isChecked('[data-scaleall]') && await page.isChecked('[data-scalek="1"]') && !(await mixed()), 'the top switch turns them all on');
await page.click('[data-scaleall]'); await settle(); check(!(await page.isChecked('[data-scalek="0"]')) && !(await page.isChecked('[data-scalek="1"]')), 'or all off');
await page.click('[data-scaleall]'); await page.click('[data-a=savesetup]'); await settle(); check((await doc('contests/new')).scaleOnly === true && !('scaleOnly' in (await doc('contests/new')).classes[1]), 'saved as on for every class');

// ---- already registered ----
await open('old'); check(await page.inputValue(sel('ksold')) === 'capra' && await page.isDisabled('[data-regsave]'), 'someone already registered keeps their truck, with nothing to update');
await page.check('[name=parent]'); await settle(); await page.check('[data-rkid=k24old]'); await settle();
check(await menu('k24old', 'k0_0') === '#19 Mystery (add a scale)', 'a youth driver\u2019s menu is shorter too');
await page.check('[data-rkid=ksold]'); await settle(); check((await menu('ksold', 'k0_0')).includes('Mystery (add a scale)'), 'and has the class\u2019s trucks');
await page.selectOption(sel('ksold'), 'blue'); await submit(); let e = await entry('old'); check(e.carsFor.ksold.s0.id === 'blue', 'they can change to one that fits: ' + await page.innerText('#rmsg'));
await open('old'); check(await menu('ksold') === RIGHT, 'then the old one is gone from the menu: ' + await menu('ksold')); await shot('2-old-form', sel('ksold'));

// ---- the new form ----
await edit({[`contests/old/entries/${me}`]: {young: 0, kidCounts: {}, self: {ksold: 1}, counts: {ksold: 1}, form: {...e.form, parent: false, young: 0}, carsFor: {ksold: {s0: {id: 'capra', name: 'Capra', number: '18', scale: '1/18'}}}}}); await settle();
await open('new'); if (await page.$('[data-rq=same]')) await page.click('[data-rq=same]'); await settle();
check(await page.isChecked('[data-rself=ksnew]') && await page.inputValue(sel('ksnew')) !== 'capra', '"Same as last time" doesn\u2019t bring a truck of another scale');
check(await menu('ksnew') === RIGHT, 'the new form lists the same trucks: ' + await menu('ksnew')); check((await page.innerText('.fitline')).includes('other scales aren\u2019t listed'), 'and says some are left out'); await page.selectOption(sel('ksnew'), 'blue'); await settle(); await shot('3-new-form', sel('ksnew'));
await page.check('[data-rself=konew]'); await settle(); check((await menu('konew')) === ALL.replace(' [off]', ''), 'a class with no scale lists every truck');
await edit({[`profiles/${me}/cars/nos`]: null}); await open('new'); await page.check('[data-rself=k24new]'); await settle();
check(!(await page.$(sel('k24new'))) && (await page.innerText('.fitnote')).includes('takes 1/24 trucks'), 'no truck of the right scale: it says so'); await shot('4-none', '.fitnote');
await page.click('.fitnote [data-rq=add]'); await page.fill('#cf_name', 'Twenty Four'); await page.fill('#cf_num', '24'); await page.selectOption('#cf_brand', 'Axial'); await page.selectOption('#cf_kit', 'SCX24'); await page.click('[data-rq=truck]'); await settle(); await settle();
check((await page.$eval(sel('k24new'), x => x.selectedOptions[0].text)) === '#24 Twenty Four', 'one added there is picked right away');
await submit(); e = await entry('new'); check(e?.carsFor?.k24new?.s0?.name === 'Twenty Four', 'and registered: ' + await page.innerText('#rmsg'));
// A page from before the switch, or a scale changed meanwhile: a truck that isn't listed can't slip in.
await page.check('[data-rself=ksnew]'); await settle(); await page.$eval(sel('ksnew'), x => { x.add(new Option('Capra', 'capra')); x.value = 'capra'; x.dispatchEvent(new Event('input', {bubbles: true})); }); await page.click('#rf button[type=submit]'); await settle();
check((await page.innerText('#rmsg')).includes('Capra can\u2019t be entered in 1/30 & 1/32 Stock') && (await entry('new')).carsFor.ksnew?.s0?.id !== 'capra', 'and saving checks it as well: ' + await page.innerText('#rmsg'));

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
