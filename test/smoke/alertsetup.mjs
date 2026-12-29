// Setting up phone alerts: the steps right after registering and on Home (iPhone Safari), one button where alerts can be
// turned on (home-screen app, Android), and "alerts are on" only for the events they were really turned on for.
// Run: node test/smoke/alertsetup.mjs (same needs as tabs.mjs). SHOTS=folder saves screenshots.
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json'};
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (path === '/') path = '/index.html';
  if (path === '/api/push/key') { res.writeHead(200, {'content-type': 'application/json'}); return res.end('{"key":"AAAA"}'); }
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    if (path === '/push.js') { const was = String(body); body = was.replace("DEMO ? '' : ", ''); if (body === was) throw new Error('push.js changed: demo key line not found'); }   // demo mode, but alerts can be turned on
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`, SHOTS = process.env.SHOTS;
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
let fails = 0; const errors = [];
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ME = 'demo-admin', PHONE = 'https://web.push.apple.com/this-phone';
const browser = await chromium.launch();

// A phone: which browser it is, whether it's the home-screen app, and whether it can show alerts.
async function phone({ua, app = false, push = true}) {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, userAgent: ua, deviceScaleFactor: SHOTS ? 2 : 1}), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/^https?:\/\/(?!localhost)/, r => (SHOTS && /fonts\.g/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.addInitScript(({app, push, PHONE}) => {
    let sub = null, perm = 'default'; const mk = () => ({endpoint: PHONE, toJSON: () => ({endpoint: PHONE, keys: {p256dh: 'a', auth: 'b'}}), unsubscribe: async () => { sub = null; }});
    const reg = {pushManager: {getSubscription: async () => sub, subscribe: async () => (sub = mk())}};
    Object.defineProperty(navigator, 'serviceWorker', {value: {register: () => new Promise(() => {}), getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}}});
    Object.defineProperty(navigator, 'standalone', {value: app});
    if (push) { window.PushManager = function () {}; window.Notification = {get permission() { return perm; }, requestPermission: async () => (perm = 'granted')}; } else { delete window.PushManager; delete window.Notification; }
  }, {app, push, PHONE});
  await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]'); const signedOut = await page.innerText('#app');
  const sleep = ms => page.waitForTimeout(ms);
  const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
  const put = async docs => { await other.evaluate(docs => { const d = JSON.parse(localStorage.getItem('rcc_demo')); for (const [k, v] of Object.entries(docs)) d[k] = {...(d[k] || {}), ...v}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, docs); await sleep(300); };
  const K = [{id: 'k1', name: 'Stock', feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''}], ev = (n, d) => ({name: n, published: true, regOpen: true, regMode: 'open', regForm: {askYoung: false, perClass: 1, judge: false, setup: false, freeAsk: false, fields: []}, start: day(d), end: day(d), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: K, tz: 'America/Chicago'});
  const mine = {uid: ME, name: 'Pat Lee', adult: true, self: {k1: 1}, counts: {k1: 1}, free: 0, present: false};
  await put({'contests/one': ev('Rumble One', 2), 'contests/two': ev('Rumble Two', 9), 'contests/demo': {start: day(-9), end: day(-9)}});
  await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await sleep(600); }, home = async () => { await go('#/me'); await go('#/'); };
  const card = async () => (await page.$('.alset')) ? (await page.innerText('.alset')).replace(/\s+/g, ' ') : '';
  const shot = n => SHOTS && page.screenshot({path: join(SHOTS, n + '.png')}), doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k);
  return {ctx, page, sleep, put, go, home, card, shot, doc, mine, signedOut};
}

{ // ---- iPhone, Safari ----
  const p = await phone({ua: IOS, push: false}); check(!/run alerts/i.test(p.signedOut), 'Safari, signed out: no card');
  await p.home(); check(await p.card() === '', 'not registered for anything: no card');
  await p.go('#/c/one/register'); await p.page.waitForSelector('#rf');
  await p.page.fill('[name=first]', 'Pat'); await p.page.fill('[name=last]', 'Lee'); await p.page.check('#rf input[name=adult][value^=Yes]');
  await p.page.click('[data-rself=k1], [data-rself] >> nth=0').catch(() => {}); await p.sleep(200);
  for (const s of await p.page.$$('#rf input[name=ack]')) await s.check();
  await p.page.click('[data-regsave]'); await p.page.waitForFunction(() => /You\u2019re in/i.test(document.querySelector('#rmsg')?.innerText || ''), null, {timeout: 9000}).catch(async () => console.log('message:', await p.page.innerText('#rmsg'))); await p.sleep(700);
  let t = await p.card(); check(/last step/i.test(t) && /Add to Home Screen/.test(t) && /Rumble One/.test(t), 'right after registering: the steps: ' + t); await p.sleep(SHOTS ? 800 : 0); await p.shot('1-registered');
  await p.sleep(1600); check(!(await p.page.isVisible('#inst')), 'a registered driver doesn\u2019t get the pop-up too');
  await p.home(); t = await p.card(); check(/don.t miss your run/i.test(t) && /Safari|Share/.test(t) && !(await p.page.$('.alset [data-a=pushon]')), 'the same steps on Home, no button that can\u2019t work'); await p.page.evaluate(() => scrollTo(0, 0)); await p.shot('2-home');
  await p.put({[`contests/one/push/${ME}`]: {subs: {x: {endpoint: PHONE, keys: {}}}}}); await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.sleep(400);
  check(await p.card() === '', 'turned on in the home-screen app: the steps go away in Safari');
  await p.ctx.close();
}
{ // ---- the home-screen app, alerts already on for another event ----
  const p = await phone({ua: IOS, app: true}); check(/sign in to get your run alerts/i.test(p.signedOut), 'home-screen app, signed out: it asks to sign in');
  await p.put({[`contests/one/entries/${ME}`]: p.mine, [`contests/two/entries/${ME}`]: p.mine}); await p.home();
  check(/one tap left/i.test(await p.card()), 'one button'); await p.shot('3-app');
  await p.page.click('.alset [data-a=pushon]'); await p.sleep(500);
  check(Object.values((await p.doc(`contests/one/push/${ME}`))?.subs || {}).some(s => s.endpoint === PHONE), 'the phone is saved for that event'); check(await p.card() === '', 'and the card goes away');
  await p.go('#/c/one/schedule'); check(/alerts are on/.test(await p.page.innerText('#pushcard')), 'the Schedule tab says on for that event');
  await p.go('#/c/two/schedule'); check(/Turn on phone alerts/.test(await p.page.innerText('#pushcard')), 'and not on for the other event'); await p.shot('4-other-event');
  await p.page.click('#pushcard [data-a=pushon]'); await p.sleep(400); check(/alerts are on/.test(await p.page.innerText('#pushcard')) && !!(await p.doc(`contests/two/push/${ME}`)), 'one tap turns it on there too');
  await p.page.click('#pushcard [data-a=pushoff]'); await p.sleep(400); check(/Turn on phone alerts/.test(await p.page.innerText('#pushcard')), 'turning off shows off');
  await p.ctx.close();
}
{ // ---- Android ----
  const p = await phone({ua: ANDROID}); await p.put({[`contests/one/entries/${ME}`]: p.mine}); await p.home();
  check(/Turn on alerts/i.test(await p.card()) && !/Home Screen/i.test(await p.card()), 'Android: straight to the button');
  await p.page.click('[data-alskip]'); check(await p.card() === '', 'Not for this event hides it'); await p.home(); check(await p.card() === '', 'and it stays hidden');
  await p.ctx.close();
}
check(!errors.length, 'no uncaught errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
