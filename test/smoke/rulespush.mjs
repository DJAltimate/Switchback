// Browser smoke test: the competition's General rules and Classes, and picking which upcoming events to update.
// Demo mode, like tabs.mjs. Run: node test/smoke/rulespush.mjs (SHOTS=dir also saves screenshots)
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

const SHOTS = process.env.SHOTS, shot = n => SHOTS ? page.screenshot({path: join(SHOTS, n + '.png'), fullPage: true}) : null;
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin'); await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const cls = extra => [{id: 'k0', compClassId: 'cc-s', name: 'SCX30 Stock', rules: 'Stock only', feeAdult: 10, feeYoung: 5, courseId: 'c1', limit: 8, ...extra}];
const ev = (n, d, extra = {}) => ({compId: 'pc', name: `Rumble ${n}`, published: true, start: day(d), end: day(d), dates: [], courses: [{id: 'c1', name: 'Course 1'}], generalRules: 'No winches.', classes: cls(), ...extra});
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k);
await edit({'competitions/pc': {name: 'Push Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: [{id: 'cc-s', name: 'SCX30 Stock', scale: '1/30', feeAdult: 10, feeYoung: 5, rules: 'Stock only'}]},
  'contests/p1': ev(1, 10), 'contests/p2': ev(2, 40, {generalRules: 'Our own rules.', classes: cls({rules: 'Our own class rules'})}), 'contests/p3': ev(3, 0), 'contests/p0': ev(0, -40),
  'contests/p3/scores/s1': {runId: 's1', classId: 'k0', status: 'final', total: 5}});
await page.waitForTimeout(300);

await page.goto(base + '#/k/pc'); await page.waitForSelector('#genrules');
check((await page.innerText('#genrules')).includes('text from your next event'), 'the box starts from the next event\'s rules');
await page.click('[data-o=gredit]'); check(await page.inputValue('#gr-text') === 'No winches.', 'Edit opens with that text');
await page.fill('#gr-text', 'No winches. Four inch gates.');
await edit({'contests/p1': {location: 'Shop'}}); await page.waitForTimeout(500);
check(await page.inputValue('#gr-text') === 'No winches. Four inch gates.', 'a live update keeps what was typed');
await shot('edit');
await page.click('[data-o=grsave]'); await page.waitForSelector('#pushcard');
const boxes = () => page.$$eval('[data-push]', l => Object.fromEntries(l.map(x => [x.dataset.push, x.disabled ? 'locked' : x.checked])));
let b = await boxes();
check(b.p1 === true && b.p2 === false && b.p3 === 'locked' && !('p0' in b), 'only the event that matched is ticked; scored is locked; past is not listed: ' + JSON.stringify(b));
await shot('push-rules');
await page.click('[data-o=pushgo]'); await page.waitForFunction(() => !document.querySelector('#pushcard'));
check((await doc('contests/p1')).generalRules === 'No winches. Four inch gates.' && (await doc('contests/p2')).generalRules === 'Our own rules.' && (await doc('contests/p3')).generalRules === 'No winches.' && (await doc('contests/p0')).generalRules === 'No winches.', 'only the picked event changed');
check((await doc('competitions/pc')).generalRules === 'No winches. Four inch gates.', 'the competition keeps its copy');

await page.click('[data-o=cledit]'); await page.fill('.cl-name', '1/30 & 1/32 Stock'); await page.fill('.cl-rules', 'Any 1/30 or 1/32 truck'); await page.click('[data-o=clsave]');
await page.waitForSelector('#pushcard'); b = await boxes();
check(b.p1 === true && b.p2 === false && b.p3 === 'locked', 'the same step after saving classes');
await page.check('[data-push=p2]'); await page.waitForTimeout(100);
check((await page.innerText('[data-o=pushgo]')).toLowerCase() === 'update 2 events', 'ticking another event counts it'); await shot('push-classes');
await page.click('[data-o=pushgo]'); await page.waitForFunction(() => !document.querySelector('#pushcard'));
const k1 = (await doc('contests/p1')).classes[0], k2 = (await doc('contests/p2')).classes[0], k3 = (await doc('contests/p3')).classes[0];
check([k1, k2].every(k => k.name === '1/30 & 1/32 Stock' && k.rules === 'Any 1/30 or 1/32 truck' && k.id === 'k0' && k.limit === 8 && k.courseId === 'c1') && k3.name === 'SCX30 Stock', 'names and rules changed; id, limit and course stayed; scored event kept its class');

await page.click('#classesadmin [data-o=pushcmp]'); await page.waitForSelector('#pushcard'); b = await boxes();
check(b.p1 === 'locked' && b.p3 === 'locked' && await page.isDisabled('[data-o=pushgo]'), 'Compare shows nothing left to update');
await page.click('[data-o=pushno]'); check(!(await page.$('#pushcard')), 'Not now closes it'); await shot('cards');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
