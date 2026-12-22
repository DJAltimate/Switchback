// Browser test for the results and prizes email (demo mode, no Firebase): the card, the preview and its lists, holding
// until 6 PM on the contest day, cancelling, and the prize buttons afterwards. Run: node test/smoke/resultsmail.mjs [folder for screenshots]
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
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000); await ctx.clock.setFixedTime(new Date('2027-01-09T21:30:00Z'));   // 3:30 PM Central on the contest day
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await page.addInitScript(() => { if (window !== top) return; navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin');
await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');


const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const get = p => page.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p), card = () => page.innerText('.rmcard'), shot = async (n, sel) => { if (SHOTS) await (sel ? page.locator(sel) : page).screenshot({path: join(SHOTS, n + '.png')}); };
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 30 && !(ok = await fn().catch(() => false)); i++) await page.waitForTimeout(100); check(ok, msg); };
const E = 'contests/rm', patch = {}, place = (classId, n) => ({type: 'place', classId, place: n});
const run = (id, uid, classId, display, total, o = {}) => { patch[`${E}/runs/${id}`] = {uid, classId, courseId: 'c1', k: 0, state: 'done', display, kid: null, present: true, tech: true, paid: true, seq: 1, ...o}; patch[`${E}/scores/${id}`] = {runId: id, classId, courseId: 'c1', display, total, counts: {}, timeMs: 180000 + total * 1000, status: 'final'}; };
patch[E] = {name: 'Mini Rock Rumble', theme: 'rumble', published: true, start: '2027-01-09', end: '2027-01-09', tz: 'America/Chicago', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k1', name: '1/24 Stock', courseId: 'c1'}, {id: 'k2', name: '1/18 Modified', courseId: 'c1'}], scoreButtons: [], timeLimitSec: 480, prizeFinal: {k1: 1}};
[['sam', 'Sam Ortega'], ['rita', 'Rita Vale'], ['bo', 'Bo Jones'], ['walk-1', 'Walt Inman']].forEach(([id, name]) => { patch[`${E}/entries/${id}`] = {uid: id, name, email: id === 'walk-1' ? '' : id + '@example.com', counts: {k1: 1}, present: true}; });
run('r1', 'sam', 'k1', 'Sam O.', 12); run('r2', 'rita', 'k1', 'Zoe (Rita V.)', 15, {kid: 0}); run('r3', 'bo', 'k1', 'Bo J.', 21); run('r4', 'walk-1', 'k2', 'Walt I.', 20); run('r5', 'sam', 'k2', 'Sam O.', 34);
const prize = (id, title, award, winner, o = {}) => { patch[`${E}/prizes/${id}`] = {title, kind: 'trophy', award, winner: winner || null, handoff: 'pending', order: 1, ...o}; };
prize('p1', '$25 gift card', place('k1', 1), {scoreId: 'r1', uid: 'sam', display: 'Sam O.', source: 'auto'}, {kind: 'egift', sponsor: 'Example RC'}); patch[E + '/prizeCodes/p1'] = {code: 'XXXX-XXXX', terms: 'Online only', expires: '2027-06-30'};
prize('p2', '2nd place trophy', place('k1', 2), {scoreId: 'r2', uid: 'rita', display: 'Zoe (Rita V.)', source: 'auto'}); prize('p3', '1st place trophy', place('k2', 1), {scoreId: 'r4', uid: 'walk-1', display: 'Walt I.', source: 'auto'}); prize('p4', '3rd place trophy', place('k2', 3)); prize('p5', 'Tool kit', {type: 'raffle'});
await edit(patch);

await page.goto(`${base}#/c/rm/results`); await page.waitForSelector('.rmcard');
check(/First mark these classes final[^]*1\/18 Modified/.test(await card()), 'the card names the class that is not final');
await page.click('[data-rm=preview]'); check(await page.locator('[data-rm=send]').count() === 0, 'nothing can be sent until every class is final'); await page.click('[data-rm=close]');
await edit({[E]: {prizeFinal: {k1: 1, k2: 1}}}); await until(async () => !/First mark/.test(await card()), 'the card is ready once every class is final'); await shot('1-card');
await page.click('[data-rm=preview]'); await page.waitForSelector('#rmm');
const dlg = await page.innerText('#rmm');
check(/3 emails: 2 winners with prizes and results, 1 with results only/.test(dlg), 'who gets which email');
check(/2 prizes without a winner/.test(dlg) && dlg.includes('3rd place trophy') && dlg.includes('Tool kit'), 'unassigned prizes are listed');
check(/tell in person[^]*Walt Inman/.test(dlg), 'a winner without an email is listed'); check(/6:00 PM CST/.test(dlg), 'it says when they go out');
const mail = page.frameLocator('#rm_mail').locator('body'), optOf = async n => page.selectOption('#rm_who', {label: n});
await until(async () => { const t = await mail.innerText(); return t.includes('Congratulations, Sam!') && t.includes('XXXX-XXXX') && t.indexOf('Your prizes') < t.indexOf('Your results'); }, 'a winner sees prizes, then results'); await page.waitForTimeout(200); await shot('2-preview', '#rmm .modalbox');
await optOf('Rita Vale'); await until(async () => (await mail.innerText()).includes('Congratulations, Zoe!'), 'a parent\u2019s email names the youth driver'); await shot('3-parent', '#rmm .modalbox');
await optOf('Bo Jones'); await until(async () => /your results[^]*3rd/.test(await mail.innerText()) && !/prizes/i.test(await mail.innerText()), 'everyone else gets results only');
await page.click('[data-rm=send]'); await until(async () => /Going out Sat, Jan 9, 6:00 PM CST/.test(await card()), 'pressed before 6 PM: they wait'); await page.waitForTimeout(300); await shot('4-held');
check(!(await get(E)).prizeNotified, 'no prize counts as sent yet');
await page.click('[data-rm=cancel]'); await until(async () => /Preview and send/.test(await card()), 'cancelled: back to the start');
await ctx.clock.setFixedTime(new Date('2027-01-10T00:30:00Z')); await page.click('[data-rm=preview]'); check(/go out right away/.test(await page.innerText('#rmm')), 'after 6 PM they go out right away');
await page.click('[data-rm=send]'); await until(async () => /Emailed 3 people/.test(await card()), 'sent'); await shot('5-sent');
await page.goto(`${base}#/c/rm/prizes`); await page.waitForSelector('.pznotify'); check(!/Send to the rest|Send prize email\b/.test(await page.innerText('#tabbody .pznotify')), 'those winners need nothing more'); check(await page.locator('#tabbody .rmcard').count() === 1, 'the card is on Prizes too');
await edit({[E + '/prizes/p2']: {winner: {scoreId: 'r3', uid: 'bo', display: 'Bo J.', source: 'manual'}}}); await until(async () => /Send to the rest/.test(await page.innerText('#tabbody')), 'a prize that changes hands can be emailed on its own');
check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close(); process.exit(fails ? 1 : 0);
