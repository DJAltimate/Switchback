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

// End-to-end in demo mode: register, check in, then judge one run through to a signed, final score.
{
  const o = await ctx.newPage(); await o.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await o.goto(base + 'build.js');
  const seed = f => o.evaluate(f, cid);
  await seed(cid => { const d = JSON.parse(localStorage.getItem('rcc_demo')); Object.assign(d['contests/' + cid], {regMode: 'open', regUntil: 0, regCloseAt: {}, published: true}); localStorage.setItem('rcc_demo', JSON.stringify(d)); });
  const data = () => o.evaluate(() => JSON.parse(localStorage.getItem('rcc_demo')));
  const before = errors.length;
  await page.goto(`${base}#/c/${cid}/register`); await page.waitForTimeout(800);
  await page.evaluate(() => { const f = document.querySelector('#rf'), seen = new Set();
    f.querySelectorAll('input[type=radio]').forEach(r => { if (!seen.has(r.name)) { seen.add(r.name); r.click(); } });
    f.querySelectorAll('input[name=ack], input[name=age13]').forEach(c => { if (!c.checked) c.click(); }); });
  await page.click('#rf [data-rself]'); await page.click('#rf .btn.pri'); await page.waitForTimeout(800);
  check(!!(await data())[`contests/${cid}/entries/demo-admin`], 'registering saves an entry');
  await page.goto(`${base}#/c/${cid}/checkin`); await page.waitForTimeout(800);
  await page.click('#cklist [data-a=tog]'); await page.click('#cklist [data-a=here]:visible'); await page.waitForTimeout(600);
  check(!!(await data())[`contests/${cid}/entries/demo-admin`]?.present, 'check-in marks the driver present');
  await seed(cid => { const d = JSON.parse(localStorage.getItem('rcc_demo')), k = d['contests/' + cid].classes[0];
    d[`contests/${cid}/runs/smoke1`] = {uid: 'smoke', classId: k.id, courseId: k.courseId, k: 0, display: 'Smoke Driver', state: 'called', present: true, tech: true, paid: true, seq: 1};
    localStorage.setItem('rcc_demo', JSON.stringify(d)); });
  await page.goto(`${base}#/c/${cid}/judge`); await page.waitForTimeout(800);
  const step = async (sel, ms = 900) => { const el = await page.$('#tabbody ' + sel); if (!el) return false; await el.click(); await page.waitForTimeout(ms); return true; };
  const course = await page.evaluate(cid => JSON.parse(localStorage.getItem('rcc_demo'))[`contests/${cid}/runs/smoke1`].courseId, cid);
  await step(`[data-a=jc][data-c="${course}"]`); await step('[data-a=seat]');
  const ok = await step('[data-a=jstart]', 5500) && await step('.step button:last-child', 200) && await step('[data-a=jfinish]', 1200) && await step('[data-a=jsubmit]', 1200);
  const cv = await page.$('#sigpad'); if (cv) { const bb = await cv.boundingBox(); await page.mouse.move(bb.x + 20, bb.y + 20); await page.mouse.down(); for (let i = 0; i < 25; i++) await page.mouse.move(bb.x + 20 + i * 8, bb.y + 20 + (i % 5) * 10); await page.mouse.up(); }
  await step('[data-a=sigdone]', 2000);
  const sc = (await data())[`contests/${cid}/scores/smoke1`];
  check(ok && sc?.status === 'final' && sc.total > 0, `judging a run ends in a final score${sc ? ` (${sc.total})` : ''}`);
  check(errors.length === before, 'no errors during register, check-in and judging' + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
  await o.close();
}

for (const h of ['#/', '#/me', '#/admin', '#/bugs']) {
  const before = errors.length;
  await page.goto(base + h); await page.waitForTimeout(400);
  check(errors.length === before, `page ${h} draws` + (errors.length > before ? ': ' + errors.slice(before).join('; ') : ''));
}

await browser.close(); server.close();
if (errors.length) console.log('uncaught errors:\n' + errors.join('\n'));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
