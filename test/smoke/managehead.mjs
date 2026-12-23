// Manage screens start near the top of a phone, More holds the rest of the tabs, and Setup says when changes aren't
// saved and asks before leaving. Run: node test/smoke/managehead.mjs (same needs as tabs.mjs)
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
let stay = false, asked = 0; page.on('dialog', d => { if (/unsaved/.test(d.message())) { asked++; return stay ? d.dismiss() : d.accept(); } return d.accept(); });   // demo sign-in asks OK = admin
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


const go = async t => { await page.evaluate(h => { location.hash = h; }, `#/c/${cid}/${t}`); await page.waitForTimeout(350); };
const seen = sel => page.isVisible(sel), hash = () => page.evaluate(() => location.hash.split('/')[3]);
const where = () => page.evaluate(() => (JSON.parse(localStorage.getItem('rcc_demo'))[`contests/${location.hash.split('/')[2]}`] || {}).location);
await go('checkin');
const top = await page.evaluate(() => Math.round(document.querySelector('#tabbody').getBoundingClientRect().top - document.querySelector('.mghead').getBoundingClientRect().top));
check(top < 120, `the Manage header takes ${top} px on a phone`);
check(!(await seen('#mgtabs a[href$="/setup"]')) && await seen('[data-mgmore]'), 'Setup waits under More on a phone');
await page.click('[data-mgmore]'); await page.click('#mgtabs a[href$="/setup"]'); await page.waitForTimeout(400);
check(await hash() === 'setup' && /Setup/.test(await page.textContent('[data-mgmore]')), 'More opens Setup and shows its name');
check(!(await seen('#savebar')), 'no Save bar before anything changes');
await page.fill('[data-p=location]', 'New Hall'); await page.waitForTimeout(100);
const box = await page.locator('#savebar').boundingBox();
check(box && box.y + box.height <= 846 && /Unsaved/.test(await page.textContent('#savemsg')), 'the Save bar shows on screen after an edit');
stay = true; await go('dash');
check(asked === 1 && await hash() === 'setup' && await page.inputValue('[data-p=location]') === 'New Hall', 'choosing to stay keeps Setup and the edit');
stay = false; await go('dash');
check(asked === 2 && await hash() === 'dash' && await where() !== 'New Hall', 'choosing to leave opens the other screen and saves nothing');
await go('setup'); check(await seen('#savebar') && await page.inputValue('[data-p=location]') === 'New Hall', 'back in Setup the edit is there, marked unsaved');
await page.click('#savebar [data-a=savesetup]'); await page.waitForTimeout(300);
check(await where() === 'New Hall' && /Saved/.test(await page.textContent('#savemsg')), 'Save in the bar saves the event');
await page.waitForTimeout(2600); check(!(await seen('#savebar')), 'then the bar goes away');
await page.selectOption('[data-p=theme]', 'rumble'); await page.waitForTimeout(300);
check(!(await seen('#savebar')), 'the theme saves by itself, so nothing is unsaved');
await go('dash'); check(asked === 2 && await hash() === 'dash', 'leaving after saving asks nothing');
await page.setViewportSize({width: 1280, height: 800}); await page.waitForTimeout(100);
check(await seen('#mgtabs a[href$="/setup"]') && !(await seen('[data-mgmore]')), 'a wide screen shows every tab');
await page.setViewportSize({width: 390, height: 844}); await go('info');
check(await page.evaluate(() => { const r = [...document.querySelectorAll('#tabbody .card')].find(x => x.textContent.includes('New Hall')), l = document.querySelector('.mrrlogo'); return !!r && !!l && r.getBoundingClientRect().top < l.getBoundingClientRect().top; }), 'the date, place and Register card comes before the poster');
await page.evaluate(() => { location.hash = '#/me'; }); await page.waitForSelector('#pf_first');
check((await page.locator('#pf_first').boundingBox()).height >= 40, 'My garage boxes are full size');
check(!errors.length, 'no uncaught errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
