// Browser smoke test: share cards for trucks in the garage (public/truckcard.js).
// Demo mode, like tabs.mjs. Run: node test/smoke/truckcard.mjs (SHOTS=dir also saves screenshots)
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
const me = 'demo-admin', CAR = `profiles/${me}/cars/blue`, SET = `profiles/${me}/private/truckCards`;
const photo = await page.evaluate(() => new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 720; c.height = 540; const g = c.getContext('2d'); g.fillStyle = '#c9b48c'; g.fillRect(0, 0, 720, 540); g.fillStyle = '#8b6f4a'; g.fillRect(0, 400, 720, 140); const k = Math.min(620 / i.width, 440 / i.height); g.drawImage(i, 360 - i.width * k / 2, 470 - i.height * k, i.width * k, i.height * k); ok(c.toDataURL('image/jpeg', .8)); }; i.src = 'mrr/jeep.png'; }));
const NOTES = 'Motor: Furitek Micro Komodo\nTires: 60 mm mud slingers with brass rings\nWeights: brass knuckles and diff covers, 48 g up front\n<img src=x onerror=alert(1)>';
await edit({'contests/tc1': {name: 'Card Rumble', published: true, start: day(-5), end: day(-5), dates: [], courses: [], classes: []}, [`contests/tc1/entries/${me}`]: {uid: me, name: 'Demo Admin', counts: {}},
  [`profiles/${me}`]: {first: 'Demo', last: 'Admin', carNumber: '7'},
  [CAR]: {name: 'Blue Bronco', number: '27', brand: 'Axial', kit: 'SCX24', model: 'Axial SCX24', scale: '1/24', build: 'modified', notes: NOTES, photo, ts: 1, pedigree: [{kind: 'result', event: 'Old Rumble', date: '2026-03-01', cls: 'Mod', place: 1, of: 9, driver: 'Secret B.'}]},
  [`profiles/${me}/cars/bare`]: {name: 'Rusty', number: '14', brand: 'Traxxas', kit: 'TRX-4M', model: 'Traxxas TRX-4M', scale: '1/18', build: 'stock', ts: 2}});
await settle();
const cards = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith('truckCards/'))), text = () => page.innerText('#app');
const garage = async () => { await page.goto(base + '#/'); await settle(); await page.goto(base + '#/me'); };
const open = async id => { await garage(); await page.waitForSelector(`#car_${id}`); await page.click(`#car_${id} a[href="#/me/share/${id}"]`); await page.waitForSelector('.tcard'); };

// ---- off until turned on ----
await page.goto(base + '#/me'); await page.waitForSelector('#car_blue'); await shot('garage', '#car_blue');
await open('blue'); await shot('card-off');
check(/It.s off/.test(await text()) && !(await cards()).length, 'a truck is private until its card is turned on');
await page.click('[data-tcb=on]'); await settle(); check(!(await cards()).length, 'it needs the 18 or older tick');
await page.check('#tc_adult'); await page.click('[data-tcb=on]'); await page.waitForSelector('[data-tcb=off]'); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(SHOTS ? 4000 : 0); await shot('card-on');
let [[key, d]] = await cards();
check(/^truckCards\/[a-z0-9]{20}$/.test(key) && Object.keys(d).sort().join() === 'build,by,model,name,notes,number,photo,scale,uid' && d.by === 'Demo A.' && !/Secret|example\.com/.test(JSON.stringify(d)), 'the public card holds the truck, photo and build details only');
const save = async (btn, file) => { const w = page.waitForEvent('download'); await page.click(btn); const x = await w; if (SHOTS) await x.saveAs(join(SHOTS, file)); return x.suggestedFilename(); };
check(await save('[data-tcb=pic]', 'truck-card.png') === 'truck-card.png', 'the card can be shared as a picture');

// ---- what others see ----
const guest = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1}), g = await guest.newPage(); await guest.route(/^https?:\/\/(?!localhost)/, r => r.abort()); g.on('pageerror', e => errors.push('guest: ' + e.message)); let alerts = 0; g.on('dialog', x => { alerts++; x.dismiss(); });
const load = async () => { await g.goto(base + 'favicon.svg'); await g.evaluate(l => { const s = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.keys(s).filter(k => k.startsWith('truckCards/')).forEach(k => delete s[k]); localStorage.setItem('rcc_demo', JSON.stringify({...s, ...Object.fromEntries(l)})); }, await cards()); await g.goto(base + '#/' + key.replace('truckCards', 't')); };
await load(); await g.waitForSelector('.tcard'); let t = await g.innerText('.tcard'); if (SHOTS) await g.screenshot({path: join(SHOTS, 'public-phone.png')});
check(/#27\s+Blue Bronco/i.test(t) && /Furitek Micro Komodo\nTires/.test(t) && /<img src=x/.test(t) && !alerts && !(await g.$('[data-tcb]')), 'signed out, the link shows the truck and its build, as plain text' + (alerts ? ' (a script ran)' : ''));
if (SHOTS) { await g.setViewportSize({width: 1280, height: 900}); await g.screenshot({path: join(SHOTS, 'public-wide.png')}); await g.setViewportSize({width: 390, height: 844}); }
check(await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side of a phone');

// ---- the card follows the garage ----
await page.click('[data-tc=by]'); await settle(); check(!('by' in (await cards())[0][1]) && (await doc(SET)).cards.blue.by === false, 'the name can be taken off');
await page.goto(base + '#/me'); await page.waitForSelector('#car_blue'); await page.click('#car_blue [data-a=caredit]'); await page.fill('#cf_notes', 'New motor'); await page.click('[data-a=carsave]'); await settle();
d = (await cards())[0]; check(d[0] === key && d[1].notes === 'New motor' && !d[1].by, 'editing the truck updates the card and keeps the link');
await open('bare'); t = await text(); check(/no photo/.test(t) && !(await page.$('#tc_adult')), 'a truck without a photo says so, and the age tick is asked once'); await shot('card-bare');
await page.click('[data-tcb=on]'); await page.waitForSelector('[data-tcb=off]'); check((await cards()).length === 2, 'each truck has its own card'); await save('[data-tcb=pic]', 'truck-card-bare.png');
if (SHOTS) { await edit({[`profiles/${me}/cars/bare`]: {notes: ('Everything I changed on this one so far, with the parts that worked and the ones that did not. '.repeat(7)).slice(0, 600), photo}}); await open('bare'); await save('[data-tcb=pic]', 'truck-card-long.png'); }

// ---- stopping ----
await page.click('[data-tcb=off]'); await page.waitForSelector('[data-tcb=on]'); check((await cards()).length === 1 && (await cards())[0][0] === key, 'stopping deletes that card only');
await page.goto(base + '#/me'); await page.waitForSelector('#car_blue'); await page.click('#car_blue [data-a=caredit]'); await page.click('[data-a=cardel]'); await settle();
check(!(await cards()).length && !(await doc(CAR)), 'removing the truck removes its card');
await load(); await g.waitForFunction(() => /isn.t available/i.test(document.querySelector('#app').innerText)); check(true, 'its link stops working');

// ---- given away: the new owner accepted ----
await open('bare'); await page.check('#tc_adult'); await page.click('[data-tcb=on]'); await page.waitForSelector('[data-tcb=off]');
await edit({'transfers/x1': {fromUid: me, toEmail: 'new@example.com', carId: 'bare', status: 'accepted', at: 1}}); await garage(); await page.waitForFunction(() => !document.querySelector('#car_bare')); await settle();
check(!(await cards()).length && (await doc('transfers/x1')).status === 'done', 'giving the truck away removes its card');

// ---- 17 or younger ----
await edit({[CAR]: {name: 'Blue Bronco', ts: 1}}); await open('blue'); await page.check('#tc_adult'); await page.click('[data-tcb=on]'); await page.waitForSelector('[data-tcb=off]');
await edit({[`contests/tc1/entries/${me}`]: {form: {adult: 'No, 17 or younger'}}}); await garage(); await page.waitForSelector('#car_blue'); await page.waitForTimeout(1500);
check(!(await cards()).length, 'a registration that says 17 or younger takes the cards down');
await page.goto(base + '#/me/share/blue'); await page.waitForFunction(() => /18 and older/.test(document.querySelector('#app').innerText)); check(!(await page.$('[data-tcb]')), 'and none can be turned on');

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close(); process.exit(fails ? 1 : 0);
