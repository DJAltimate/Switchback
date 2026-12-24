// "Your next event" on Home: loads after the page, says the same as the check-in desk, follows changes, and goes away
// when the driver withdraws. Run: node test/smoke/nextevent.mjs (same needs as tabs.mjs)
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


const sleep = ms => page.waitForTimeout(ms), card = async () => (await page.$('.nextev')) ? (await page.innerText('.nextev')).replace(/\s+/g, ' ') : '';
check(await card() === '', 'no card for someone who isn\u2019t entered in anything');
const uid = 'demo-admin';   // demo mode forgets the sign-in on a reload, so Home is left and opened again instead
const home = async () => { for (const h of ['#/me', '#/']) { await page.evaluate(h => { location.hash = h; }, h); await sleep(350); } };
page.setDefaultTimeout(8000);
// Changes are written from a second page, the way another phone's would arrive.
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const put = async docs => { await other.evaluate(docs => { const d = JSON.parse(localStorage.getItem('rcc_demo')); for (const [k, v] of Object.entries(docs)) d[k] = {...(d[k] || {}), ...v}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, docs); await sleep(400); };
const day = n => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Chicago'}).format(new Date(Date.now() + n * 86400000));
const K = await page.evaluate(cid => JSON.parse(localStorage.getItem('rcc_demo'))[`contests/${cid}`].classes.slice(0, 2).map(k => ({id: k.id, name: k.name, fee: k.feeAdult})), cid);
const E = `contests/${cid}/entries/${uid}`, R = k => `contests/${cid}/runs/${uid}_${k.id}_0`, both = Object.fromEntries(K.map(k => [k.id, 1]));
await put({[`contests/${cid}`]: {published: true, start: day(5), end: day(5), tz: 'America/Chicago'}, [E]: {uid, name: 'Demo Admin', adult: true, self: both, counts: both, free: 0, present: false}});
await home();
const total = K[0].fee + K[1].fee; let t = await card();
check(t.includes('In 5 days') && t.includes(K[0].name) && t.includes(K[1].name) && t.includes(`$${total} to pay at check-in`), 'it shows the event, classes and what is owed: ' + t);
check(!(await page.isVisible('.nextev .qrbox')), 'the code is one tap away before the day');
await page.click('.nextev summary'); check(await page.isVisible('.nextev .qrbox svg'), 'a tap shows the check-in code');
await put({[`contests/${cid}`]: {location: 'Barn'}}); check(await page.isVisible('.nextev .qrbox svg') && /Barn/.test(await card()), 'it stays open when Home redraws');
if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + '1.png'});
const run = (k, x) => ({uid, classId: k.id, courseId: 'c1', k: 0, kid: null, young: false, display: 'Demo A.', state: 'waiting', present: true, tech: false, paid: false, seq: 1, ...x});
await put({[E]: {present: true}, [R(K[0])]: run(K[0], {paid: true}), [R(K[1])]: run(K[1])});
t = await card(); check(/checked in/i.test(t) && t.includes(`$${K[1].fee} to pay`) && /tech/.test(t) && !(await page.$('.nextev .qrbox')), 'check-in and payment show up by themselves: ' + t);
await page.evaluate(h => { location.hash = h; }, `#/c/${cid}/checkin`); await sleep(500);
check(new RegExp(`Demo Admin[^$]*Owes \\$${K[1].fee}\\b`, 'i').test((await page.innerText('#tabbody')).replace(/\s+/g, ' ')), 'the check-in desk says the same amount');
await page.evaluate(() => { location.hash = '#/'; }); await sleep(400);
await put({[R(K[0])]: {tech: true}, [R(K[1])]: {tech: true, paid: true}}); t = await card(); check(/Paid/.test(t) && /all set/.test(t), 'paid and teched: ' + t);
if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + '2.png'});
await put({[E]: {withdrawn: true}}); check(await card() === '', 'withdrawing takes the card away');
await put({[E]: {withdrawn: false}, [`contests/${cid}`]: {start: day(-1), end: day(-1)}}); await home(); check(await card() === '', 'an event that is over isn\u2019t the next one');
check(!errors.length, 'no uncaught errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
