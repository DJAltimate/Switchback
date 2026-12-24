// The top bar's Menu holds Sound, Admin, Bugs and Sign out; pages have their own names; Scores links to the class's
// "Results are final" button. Run: node test/smoke/topmenu.mjs (same needs as tabs.mjs)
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


const seen = sel => page.isVisible(sel), title = () => page.title(), sleep = ms => page.waitForTimeout(ms);
const menu = async () => { await page.click('[data-acct]'); await sleep(50); };
check(!(await seen('[data-a=out]')) && await seen('#who a[href="#/me"]') && await seen('#who a[href="#/"]'), 'Home and My garage show; Sign out waits in the Menu');
const h = await page.locator('.top').boundingBox(); check(h.height < 100, `the top bar is ${Math.round(h.height)} px on a phone`);
await menu(); check(await seen('[data-a=out]') && await seen('#acctm a[href="#/admin"]') && await seen('#acctm a[href="#/bugs"]'), 'the Menu opens with Admin, Bugs and Sign out');
const b = await page.locator('#acctm').boundingBox(); check(b.x >= 0 && b.x + b.width <= 390, 'and fits the phone');
await page.keyboard.press('Escape'); check(!(await seen('#acctm')), 'Escape closes it');
await menu(); await page.mouse.click(20, 700); check(!(await seen('#acctm')), 'a tap elsewhere closes it');
await menu(); await page.click('#acctm [data-a=sndpanel]'); await sleep(100); check(await seen('#snd') && !(await seen('#acctm')), 'Sound opens its settings');
await page.click('#snd [data-a=sndpanel]');
await menu(); await page.click('#acctm a[href="#/admin"]'); await sleep(300); check(/^Admin/.test(await title()) && !(await seen('#acctm')), 'Admin opens, and the page says so: ' + await title());
const go = async t => { await page.evaluate(h => { location.hash = h; }, `#/c/${cid}/${t}`); await sleep(350); };
await go('info'); const ev = await title(); await go('checkin');
check(await title() === 'Check-in \u00b7 ' + ev && /Rumble/.test(ev), 'event pages are named: ' + await title());
// A finished run in the last class: Scores offers the way to its Results are final button.
const k = await page.evaluate(cid => JSON.parse(localStorage.getItem('rcc_demo'))[`contests/${cid}`].classes.at(-1).id, cid);
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
await other.evaluate(([cid, k]) => { const d = JSON.parse(localStorage.getItem('rcc_demo')), x = {uid: 'demo-3', classId: k, courseId: 'c1', display: 'Pat L.'};
  d[`contests/${cid}/runs/tm1`] = {...x, seq: 1, state: 'done', present: true, tech: true, paid: true}; d[`contests/${cid}/scores/tm1`] = {...x, total: 5, timeMs: 60000, counts: {}, status: 'final'}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [cid, k]);
await go('scores'); check((await page.$$('[data-gofinal]')).length === 1, 'only the class with a finished run has the shortcut');
await page.click('[data-gofinal]'); await sleep(900);
check(await page.locator(`#pzclass_${k} [data-pz=final]`).evaluate(el => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'it opens Prizes with that class\u2019s button on screen');
await page.click(`#pzclass_${k} [data-pz=final]`); await sleep(300); await go('scores');
check(!(await page.$('[data-gofinal]')) && /Results final/i.test(await page.innerText('#tabbody')), 'once final, Scores says so');
await menu(); await page.click('[data-a=out]'); await sleep(300); check(await seen('#who a[href="#/signin"]') && await seen('#who [data-a=sndpanel]') && !(await page.$('[data-acct]')), 'signed out: Sound and Sign in show, no Menu');
check(!errors.length, 'no uncaught errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
