// Browser test (demo mode, no Firebase): a course's Crawlagon link stays hidden from drivers until the time set in Setup, while the
// map shows; organizers always see it. Run: node test/smoke/courselink.mjs [folder for screenshots]
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public'), SHOTS = process.argv[2] || '';
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1});
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000);
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const link = 'https://builder.crawlagon3d.com/c/TEST1234', E = 'contests/cl', L = E + '/courseLinks/all';
const map = {bounds: [0, 0, 1000, 500], line: ['0,0', '1000,500'], counts: {start: 1, 1: 1}, gates: [{x: 0, y: 0, kind: 'start'}, {x: 500, y: 250, kind: 'number', label: '1'}]};
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const get = p => page.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p);
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 40 && !(ok = await fn()); i++) await page.waitForTimeout(100); check(ok, msg); };
const other = await ctx.newPage(); await other.goto(base + 'config.js');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const info = async () => { await page.goto(base + '#/c/cl/setup'); await page.goto(base + '#/c/cl/info'); await page.waitForSelector('.cmap', {state: 'attached'}); await page.evaluate(() => document.querySelectorAll('#tabbody details').forEach(d => { d.open = true; })); };
const shown = () => page.$$eval('a[href*="crawlagon3d"]', a => a.length), shot = async (n, sel) => { if (SHOTS) { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({path: join(SHOTS, n + '.png')}); } };

await page.goto(base); await page.waitForSelector('a[href^="#/c/"]');
// An older event, with the link still on the event itself.
await edit({[E]: {name: 'Link Rumble', published: true, theme: 'rumble', tz: 'America/Chicago', start: day(5), end: day(5), dates: [], classes: [], scoreButtons: [], regMode: 'auto', courses: [{id: 'c1', name: 'Course 1', crawlagon: link, map}]}});
await page.waitForTimeout(300); await info();
check(await shown() === 0 && await page.isVisible('.cmap'), 'before it opens, a visitor sees the map and no link'); await shot('driver-before', '.cmap');

// The organizer.
await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await info(); check(await shown() === 1 && /Only organizers see this link until .*10:00/.test(await page.innerText('#tabbody')), 'an organizer sees it, with when it opens'); await shot('organizer-info', '.cmap');
await page.goto(base + '#/c/cl/setup'); await page.waitForSelector('#cg_0', {state: 'attached'}); await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
check(await page.inputValue('#cg_0') === link && await page.inputValue('[data-p="courseOpenAt.time"]') === '10:00' && /10:00/.test(await page.innerText('#cgopen')), 'Setup starts at 10:00 AM on the contest day');
await page.fill('[data-p="courseOpenAt.time"]', '08:30'); await until(async () => /8:30/.test(await page.innerText('#cgopen')), 'and says when it opens as the time changes'); await shot('setup', '#cgopen');
await page.click('[data-a=savesetup]'); await until(async () => !!(await get(L)), 'saving works');
const from = d => Date.parse(new Date(d + 'T08:30:00Z').toISOString()), rec = await get(L), hour = (rec.from - from(day(5))) / 36e5;
check(rec.links.c1 === link && (hour === 5 || hour === 6), 'the link is saved apart, with 8:30 AM Central on the contest day');
await until(async () => !JSON.stringify(await get(E)).includes('crawlagon3d'), 'and is gone from the event everyone can read'); check((await get(E)).courses[0].map.gates.length === 2, 'which keeps its map');
await page.goto(base + '#/c/cl/info'); await page.goto(base + '#/c/cl/setup'); await until(async () => await page.inputValue('#cg_0').catch(() => '') === link, 'Setup still shows it afterwards');

// A duplicate brings the link and the time along.
await page.click('[data-a=dupe]'); await page.fill('#dp_name', 'Copy'); await page.fill('#dp_start', day(30)); await page.click('[data-a=dupgo]'); await page.waitForFunction(() => /#\/c\/copy-/.test(location.hash));
{ const id = await page.evaluate(() => location.hash.split('/')[2]), c = await get('contests/' + id), l = await get(`contests/${id}/courseLinks/all`); check(l?.links.c1 === link && l.from > rec.from && c.courseOpenAt.time === '08:30' && !JSON.stringify(c).includes('crawlagon3d'), 'a duplicated event keeps the link private too'); }

// A driver, with the page left open as the time comes.
await page.goto(base); await page.reload(); await page.waitForSelector('a[href^="#/c/"]'); await info(); check(await shown() === 0, 'a driver still has no link');
const soon = new Date(Date.now() + 60e3 - Date.now() % 60e3), hm = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(soon), date = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Chicago'}).format(soon);
await page.clock.install(); await page.clock.setSystemTime(soon.getTime() - 5000);
await edit({[E]: {courseOpenAt: {date, time: hm}}, [L]: {from: soon.getTime()}}); await page.waitForTimeout(300); await info(); check(await shown() === 0, 'nor a few seconds before it opens');
await page.clock.runFor(8000); await until(async () => await shown() === 1, 'and gets it when it opens, without reloading');
check(!/Only organizers/.test(await page.innerText('#tabbody')), 'with no organizer note'); await page.evaluate(() => document.querySelectorAll('#tabbody details').forEach(d => { d.open = true; })); await shot('driver-after', 'a[href*="crawlagon3d"]');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
