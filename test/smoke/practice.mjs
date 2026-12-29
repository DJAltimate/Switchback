// Browser smoke test: practice events (practice.js): made from Setup, the invite link, made-up drivers, and staying apart
// from real events. Demo mode, like tabs.mjs. Run: node test/smoke/practice.mjs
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
const page = await ctx.newPage(); page.setDefaultTimeout(12000);
const errors = [];
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());   // demo sign-in asks OK = admin
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());   // nothing leaves the machine
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });

let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');   // another tab's save reaches this one, still signed in
await other.evaluate(ev => { const d = JSON.parse(localStorage.getItem('rcc_demo')); d['contests/jan'] = ev; localStorage.setItem('rcc_demo', JSON.stringify(d)); },
  {name: 'January Rumble', published: true, regMode: 'open', regOpen: true, start: day(9), end: day(9), dates: [], judgesPerRun: 1, courses: [{id: 'c1', name: 'Course 1'}], scoreButtons: [{id: 'g', label: 'Gate touch', pts: 10}], classes: [{id: 'a', name: 'Stock', courseId: 'c1', feeAdult: 10, feeYoung: 5, rules: ''}, {id: 'b', name: 'Modified', courseId: 'c1', feeAdult: 10, feeYoung: 5, rules: ''}]});
await page.goto(base + '#/c/jan/setup');
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k), all = p => page.evaluate(p => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith(p)).map(([, v]) => v), p);

await page.click('[data-pr=new]'); await page.fill('#pr_day', day(9)); await page.click('[data-pr=make]'); await page.waitForSelector('#pr_msg .note');
check(/before the real contest/.test(await page.innerText('#pr_msg')), 'the practice day has to be before the real contest');
await page.fill('#pr_day', day(2)); await page.click('[data-pr=make]'); await page.waitForSelector('#prcard'); await page.waitForFunction(() => /#\/join\//.test(document.querySelector('#pr_link').value));
const link = await page.inputValue('#pr_link'), id = /join\/([\w-]+)/.exec(link)[1], real = JSON.stringify(await doc('contests/jan'));
check((await doc('contests/' + id)).practice.of === 'jan' && await page.isVisible('#prac'), 'a practice copy opens with its banner');
check(!await page.$('[data-a=dupe]') && !await page.$('[data-p=published]'), 'it can\u2019t be published or duplicated');
await page.fill('[data-p=name]', 'Shakedown'); await page.click('[data-a=savesetup]'); await page.waitForFunction(() => /Saved/.test(document.querySelector('#savemsg')?.textContent));
{ const c = await doc('contests/' + id); check(c.name === 'PRACTICE: Shakedown' && c.published === false && !!c.practice, 'saving Setup keeps it a practice event'); }

await page.click('[data-pr=people]'); await page.click('[data-pr=fill]'); await page.waitForSelector('#prm', {state: 'detached'}); await page.waitForTimeout(300);
const runs = await all(`contests/${id}/runs/`); check((await all(`contests/${id}/entries/`)).length === 12 && runs.length >= 12 && runs.every(r => r.present && r.tech && r.paid), 'made-up drivers go straight onto the schedule');
await page.goto(base + `#/c/${id}/tv`); await page.waitForSelector('.tvroot'); check(await page.isVisible('#prac'), 'the banner is on the TV');
check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight || innerWidth < 901), 'and the TV still fits');
await page.goto(base + '#/'); await page.waitForSelector('h2:text("Practice events")'); check(await page.isHidden('#prac') && await page.locator('a[href*="' + id + '"]').count() === 1, 'Home lists it once, apart from the real events');

// A driver: hidden until they open the link.
const me = await ctx.newPage(); await me.route(/^https?:\/\/(?!localhost)/, r => r.abort()); me.on('pageerror', e => errors.push(e.message)); me.on('dialog', d => d.dismiss());   // Cancel = a regular contestant
await me.goto(link); await me.click('text=Sign in to join'); await me.click('[data-a=google]'); await me.waitForFunction(id => location.hash === `#/c/${id}/register`, id); await me.waitForSelector('#rf');
check(true, 'the invite link signs in and opens the form');
await me.goto(base + '#/'); await me.waitForSelector('h2:text("Practice events")'); check(true, 'on Home for someone who joined');
check(JSON.stringify(await doc('contests/jan')) === real, 'the real event is untouched');
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all ok'); process.exit(fails ? 1 : 0);
