// Browser smoke test: runs the app in demo mode (no Firebase) in headless Chromium, signs in as the demo
// admin and opens every contest tab, failing on any uncaught error. Run: node test/smoke/tabs.mjs
// Needs Playwright with Chromium installed; CI installs it outside the repo and points NODE_PATH at it.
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

const TABS = ['info', 'register', 'live', 'schedule', 'results', 'media', 'judge', 'dash', 'checkin', 'run', 'scores', 'prizes', 'setup'];
for (const t of TABS) {
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/${t}`);
  await page.waitForTimeout(400);
  const ok = await page.evaluate(() => !!document.querySelector('#tabbody') && !document.querySelector('#tabbody .sk'));
  check(ok && errors.length === before, `tab ${t} draws` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}
// Live updates must patch the page in place: a button someone is pressing and a section they opened stay put.
// A second tab writes to the demo data, which reaches this tab the same way a Firestore update would.
const other = await ctx.newPage();
await other.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await other.goto(base + 'favicon.svg');
const bump = () => other.evaluate(cid => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'), k = `contests/${cid}/live/state`;
  d[k] = {...(d[k] || {}), smokeTick: (d[k]?.smokeTick || 0) + 1}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, cid);
for (const t of ['info', 'live', 'schedule', 'results', 'dash', 'run', 'judge', 'checkin', 'prizes', 'media']) {
  await page.goto(`${base}#/c/${cid}/${t}`); await page.waitForTimeout(400);
  const marked = await page.evaluate(() => { const b = document.querySelector('#tabbody button, #tabbody a.btn') || document.querySelector('#tabbody > *'); if (b) b.__smoke = 1;
    const d = document.querySelector('#tabbody details'); if (d) { d.open = !d.open; d.__smoke = d.open; } return {b: !!b, d: !!d}; });
  const before = errors.length; await bump(); await page.waitForTimeout(400);
  const kept = await page.evaluate(() => { const b = document.querySelector('#tabbody button, #tabbody a.btn') || document.querySelector('#tabbody > *'), d = document.querySelector('#tabbody details');
    return {b: !!b && b.__smoke === 1, d: !!d && d.__smoke === d.open}; });
  check(errors.length === before && marked.b && kept.b && (!marked.d || kept.d), `tab ${t} keeps its buttons${marked.d ? ' and open sections' : ''} through a live update`);
}
await other.close();

// Judge banners belong to one contest. Leaving it must clear them, or a "Take the lead seat" tap on the home page
// writes a seat with no contest id (Firestore answers permission-denied; seen in the 2026-12-19 rehearsal).
await page.goto(`${base}#/c/${cid}/info`); await page.waitForTimeout(400);
await page.evaluate(cid => { for (const id of ['brk', 'swp']) { const el = document.getElementById(id); el.hidden = false;
  el.innerHTML = `<button class="btn pri sm" data-a="swtake" data-cid="${cid}" data-c="x" data-k="lead">Take the lead seat</button>`; } }, cid);
await page.goto(base + '#/'); await page.waitForTimeout(400);
const left = await page.evaluate(() => ['brk', 'swp'].filter(id => { const el = document.getElementById(id); return !el.hidden || el.innerHTML; }));
check(!left.length, 'judge banners clear on leaving the contest' + (left.length ? ': still showing ' + left.join(', ') : ''));
// A seat button from another contest (or none) opens that contest's Judge tab instead of writing anywhere.
await page.evaluate(cid => { const el = document.getElementById('swp'); el.hidden = false;
  el.innerHTML = `<button id="stale" data-a="swtake" data-cid="${cid}" data-c="x" data-k="lead">Take</button>`; }, cid);
const wrote = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('rcc_demo') || '{}')).filter(k => /^contests\/(undefined|null)\//.test(k)));
await page.click('#stale'); await page.waitForTimeout(400);
check((await page.evaluate(() => location.hash)) === `#/c/${cid}/judge` && !(await wrote()).length, 'a seat button from outside the contest opens its Judge tab and writes nothing');

for (const h of ['#/', '#/me', '#/admin', '#/bugs']) {
  const before = errors.length;
  await page.goto(base + h); await page.waitForTimeout(400);
  check(errors.length === before, `page ${h} draws` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}

await browser.close(); server.close();
if (errors.length) console.log('uncaught errors:\n' + errors.join('\n'));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
