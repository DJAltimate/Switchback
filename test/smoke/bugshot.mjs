// Bug report screenshots: a page styled with color-mix() is captured, the form shows the picture, a picture that fails is
// said to have failed, one can be chosen by hand, and the inbox shows and copies it. Run: node test/smoke/bugshot.mjs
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
const ctx = await browser.newContext({viewport: {width: 390, height: 844}, permissions: ['clipboard-read', 'clipboard-write']});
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

page.setDefaultTimeout(15000);
const bugs = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith('bugs/')).map(([, v]) => v).sort((a, b) => b.ts - a.ts));
const open = async h => { await page.evaluate(h => { location.hash = h; localStorage.removeItem('sb_bug_ts'); }, h); await page.waitForTimeout(700); await page.click('#foot [data-bug=open]'); };
const send = async msg => { await page.fill('#bg-msg', msg); await page.click('[data-bug=send]'); await page.waitForSelector('.bugc h2:text("Thank you")'); const t = await page.innerText('.bugc'); await page.click('.bugc [data-bug=close]'); return [t, (await bugs())[0]]; };

await open(`#/c/${cid}/setup`);
check(await page.evaluate(() => [...document.querySelectorAll('main *')].some(x => /color\(/.test(getComputedStyle(x).backgroundColor))), 'this page uses the styles that used to stop the picture');
await page.check('#bg-shot'); await page.waitForSelector('#bg-shotimg:not([hidden])');
check((await page.innerText('#bg-shotst')).includes('will be sent'), 'the form shows the picture that will be sent');
if (process.env.SHOT) { await page.locator('#bg-shotimg').scrollIntoViewIfNeeded(); await page.screenshot({path: process.env.SHOT + 'form.png'}); }
let [said, b] = await send('setup page picture');
check(b.shot.startsWith('data:image/jpeg;base64,') && b.shot.length <= 350000 && b.ctx.shot === 'captured', 'it is sent, within the size the rules allow: ' + b.shot.length);
check(said.includes('with the screenshot'), 'and the reporter is told so');

await open(`#/c/${cid}/info`); await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '40000px'; document.querySelector('main').append(d); });
await page.check('#bg-shot'); await page.waitForFunction(() => !document.querySelector('#bg-shotst').textContent.includes('Taking'));
check(await page.isVisible('#bg-shotimg'), 'a very long page still gets a picture'); await page.click('.bugc [data-bug=close]');

// What is folded away stays out of the picture; what is unfolded is in it.
const pink = async unfolded => {
  await open(`#/c/${cid}/results`);
  await page.evaluate(o => { document.querySelector('#foldtest')?.remove(); document.querySelector('main').insertAdjacentHTML('beforeend', `<details id="foldtest" ${o ? 'open' : ''}><summary>Rules</summary>loose words<div style="height:200px;background:#f0f"></div></details><div style="height:300px"></div>`); }, unfolded);
  await page.check('#bg-shot'); await page.waitForSelector('#bg-shotimg:not([hidden])');
  const n = await page.evaluate(async () => { const im = document.querySelector('#bg-shotimg'); await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 80 && d[i + 2] > 200) n++; return n; });
  await page.click('.bugc [data-bug=close]'); return n;
};
check(await pink(true) > 1000, 'an open section is in the picture'); check(await pink(false) === 0, 'a closed section is not drawn over the page');

await open(`#/c/${cid}/results`); [said, b] = await send('no picture wanted');
check(!b.shot && b.ctx.shot === 'not asked for' && !said.includes('screenshot'), 'no picture unless asked for');

// A phone that hands back an empty canvas.
await page.reload(); await page.waitForTimeout(500);
await page.route('**/lib/html2canvas-pro.js', r => r.fulfill({contentType: 'text/javascript', body: 'window.html2canvas = async () => { const c = document.createElement("canvas"); c.width = 400; c.height = 800; return c; };'}));
await open('#/'); await page.check('#bg-shot'); await page.waitForFunction(() => document.querySelector('#bg-shotst').textContent.includes('No picture yet'));
check((await page.innerText('#bg-shotst')).includes('blank'), 'a blank picture counts as a failure');
[said, b] = await send('blank picture');
check(!b.shot && b.ctx.shot.startsWith('failed') && said.includes('without a screenshot'), 'the report says it failed: ' + b.ctx.shot);

await open('#/'); await page.check('#bg-shot'); await page.setInputFiles('#bg-file', join(ROOT, 'icon-512.png')); await page.waitForSelector('#bg-shotimg:not([hidden])');
[said, b] = await send('picture chosen by hand');
check(b.shot.startsWith('data:image/jpeg') && b.ctx.shot === 'chosen by the reporter', 'a picture from the phone can be sent instead');

await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.evaluate(() => { location.hash = '#/bugs'; }); await page.waitForSelector('.bugrow');
const row = t => page.locator('.bugrow', {hasText: t});
check(await row('setup page picture').locator('.bugshot').isVisible(), 'the inbox shows the picture without another tap');
check((await row('blank picture').innerText()).includes('asked for, but it failed'), 'and says when one failed');
if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + 'inbox.png'});
await row('setup page picture').locator('[data-bug=copyshot]').click(); await page.waitForFunction(async () => (await navigator.clipboard.read())[0]?.types.includes('image/png'));
check(true, 'Copy screenshot puts the picture on the clipboard');
await row('setup page picture').locator('[data-bug=copy]').click(); await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes('setup page picture'));
check((await page.evaluate(() => navigator.clipboard.readText())).includes('Copy screenshot'), 'the copied text says the picture is separate');
check(!errors.length, 'no page errors ' + errors.join('; '));
await browser.close(); server.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
