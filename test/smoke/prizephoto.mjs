// Browser test for sponsors' product/prize photos (demo mode, no Firebase): send, approve, decline with a reason, take
// down, the awarded lock and the 24-hour cutoff. Run: node test/smoke/prizephoto.mjs [folder for screenshots]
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
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const errors = []; let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const open = async admin => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(`${p.url()}: ${e.message}`)); p.on('dialog', d => admin ? d.accept() : d.dismiss());
  await p.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
  await p.goto(base + '#/signin'); await p.click('[data-a=google]'); await p.waitForFunction(() => !location.hash.startsWith('#/signin')); return p; };
const org = await open(true), sp = await open(false), other = await ctx.newPage(); await other.goto(base + 'config.js');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const get = p => other.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p);
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 40 && !(ok = await fn()); i++) await other.waitForTimeout(100); check(ok, msg); };
const shot = async (p, n, full = false) => { if (SHOTS) await p.screenshot({path: join(SHOTS, n + '.png'), fullPage: full}); };
const text = (p, s = '#app') => p.innerText(s), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const E = 'contests/pp', prize = (title, o = {}) => ({title, kind: 'product', value: 40, sponsorId: 's1', sponsor: 'Trail Works', photo: '', order: 1, ts: 1, make: {needed: true, by: day(20), status: 'todo'}, ...o});
const place = n => ({type: 'place', classId: 'k', place: n});
await edit({
  'competitions/mrr': {name: 'Rumble Series', ownerUid: 'demo-admin'}, 'competitions/mrr/sponsors/s1': {name: 'Trail Works', url: '', logo: '', ts: 1},
  'sponsorAccess/racer@example.com__mrr': {email: 'racer@example.com', compId: 'mrr', sid: 's1', sponsorName: 'Trail Works', compName: 'Rumble Series'},
  [E]: {name: 'Photo Rumble', compId: 'mrr', published: true, start: day(30), end: day(30), tz: 'America/Chicago', dayStart: '09:00', dayEnd: '17:00', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: '1/24 Modified', courseId: 'c1'}], scoreButtons: [], timeLimitSec: 480},
  [E + '/prizes/w1']: prize('Brass winch', {award: place(1), common: 'cg', linked: true}), [E + '/prizes/w2']: prize('Brass winch', {award: place(2), common: 'cg', linked: true}),
  [E + '/prizes/g1']: prize('Shop gift card', {award: place(1), kind: 'giftcard', order: 2}), [E + '/prizes/won']: prize('Bead lock wheels', {award: place(3), winner: {uid: 'x', display: 'Pat'}, order: 3})
});
const PNG = async (color, label) => Buffer.from((await other.evaluate(([c, l]) => { const k = document.createElement('canvas'); k.width = 900; k.height = 700; const x = k.getContext('2d'); x.fillStyle = '#ece4d3'; x.fillRect(0, 0, 900, 700); x.fillStyle = c; x.fillRect(200, 220, 500, 280); x.fillStyle = '#222'; x.font = '60px sans-serif'; x.fillText(l, 270, 380); return k.toDataURL('image/png'); }, [color, label])).split(',')[1], 'base64');

// The sponsor sends one photo for both places of the same prize.
await sp.goto(base + '#/sponsor'); const item = t => sp.locator('.spitem', {hasText: t});
await item('Brass winch').first().waitFor();
check(/You can add or change photos until/.test(await text(sp)), 'the sponsor sees the exact cutoff');
check(/has been awarded/.test(await item('Bead lock').innerText()) && !(await item('Bead lock').locator('[data-pic=open]').count()), 'an awarded prize is locked for the sponsor');
await shot(sp, 'sponsor-list', true);
await item('Brass winch').first().locator('[data-pic=open]').click();
check(/picture everyone will see for this prize/.test(await text(sp, '#picm')) && /no alcohol/i.test(await text(sp, '#picm')), 'the dialog says what the photo is for');
await sp.setInputFiles('#pic_file', {name: 'winch.png', mimeType: 'image/png', buffer: await PNG('#b8862f', 'Brass winch')}); await sp.waitForSelector('#pic_more:not([hidden])');
check(await sp.isDisabled('[data-pic=send]'), 'can\u2019t send before confirming');
await sp.check('#pic_ok'); await sp.check('#pic_vary'); check(await sp.isChecked('#pic_all'), 'offers the other class place too'); await shot(sp, 'sponsor-dialog');
await sp.click('[data-pic=send]');
await until(async () => (await get(E + '/prizePhotos/w1'))?.state === 'waiting' && (await get(E + '/prizePhotos/w2'))?.state === 'waiting', 'both places wait for approval');
check((await get(E + '/prizes/w1')).photo === '', 'nothing is public yet'); check(/waiting for approval/.test(await item('Brass winch').first().innerText()), 'the sponsor sees it is waiting');
await shot(sp, 'sponsor-waiting', true);

// The organizer sees the count and approves.
await org.goto(base + '#/c/pp/dash'); await until(async () => /1 sponsor photo waiting for approval/.test(await text(org)), 'the Dashboard shows one picture waiting');
check(/More \(1\)/.test(await text(org)), 'so does More on a phone'); await org.click('[data-mgmore]'); check(/Prizes \(1\)/.test(await text(org)), 'and the Prizes tab under it');
await org.goto(base + '#/c/pp/prizes'); await org.waitForSelector('[data-picr=approve]'); await org.locator('.picrev').scrollIntoViewIfNeeded(); await shot(org, 'organizer-review');
// The save fails, then is slow: the button says what's happening, and a failure can be tried again. A plain read never
// answers here, like an iPhone's stalled live connection, so approving must not depend on one.
await org.evaluate(async () => { const db = (await import('/lib/store.js')).S(), real = db.guarded; let n = 0; db.get = () => new Promise(() => {});
  db.guarded = async (...a) => { await new Promise(r => setTimeout(r, 400)); if (!n++) throw new Error('no answer from the server.'); return real(...a); }; });
await org.click('[data-picr=approve]');
check(await org.locator('[data-picr=approve]').innerText() === 'Approving\u2026' && await org.isDisabled('[data-picr=approve]') && await org.isDisabled('[data-picr=decline]'), 'the button says Approving while it saves'); await shot(org, 'organizer-approving');
await until(async () => /Could not save: no answer/.test(await text(org, 'body')) && await org.isEnabled('[data-picr=approve]'), 'a failed approval says so and can be tried again');
await org.click('[data-picr=approve]');
await until(async () => /Photo approved\. Everyone can see it now/.test(await text(org, 'body')) && !(await org.locator('[data-picr=approve]').count()), 'approving says so and takes the photo off the list'); await shot(org, 'organizer-approved');
await until(async () => { const p = await get(E + '/prizes/w1'), q = await get(E + '/prizes/w2'); return p.photoBy === 'sponsor' && p.photo.startsWith('data:image/jpeg') && p.photoVary && q.photo === p.photo && !(await get(E + '/prizePhotos/w1')); }, 'approving puts it on both prizes');
await org.goto(base + '#/c/pp/info'); await org.waitForSelector('.pzitem'); check(/Actual prize may vary/.test(await text(org)), 'the public prize list says the prize may vary');
check(await org.locator('.pzitem .pzicon').count() > 0, 'a prize without a photo gets the plain icon'); await org.locator('.pzitem').first().scrollIntoViewIfNeeded(); await shot(org, 'public-list');

// A replacement is declined: the approved one stays, and the sponsor sees why.
await sp.goto(base + '#/'); await sp.goto(base + '#/sponsor'); await item('Brass winch').first().locator('[data-pic=open]').click();
await sp.setInputFiles('#pic_file', {name: 'b.png', mimeType: 'image/png', buffer: await PNG('#3a6ea5', 'Other')}); await sp.waitForSelector('#pic_more:not([hidden])'); await sp.check('#pic_ok'); await sp.uncheck('#pic_all'); await sp.click('[data-pic=send]');
await org.goto(base + '#/c/pp/prizes'); await org.click('[data-picr=decline]'); await shot(org, 'organizer-decline'); await org.click('text=Wrong item'); await org.click('[data-pr=ok]');
await until(async () => (await get(E + '/prizePhotos/w1'))?.reason === 'Wrong item' || (await get(E + '/prizePhotos/w2'))?.reason === 'Wrong item', 'declining saves the reason');
check(!!(await get(E + '/prizes/w1')).photo && !!(await get(E + '/prizes/w2')).photo, 'the approved photo stays up');
await sp.goto(base + '#/'); await sp.goto(base + '#/sponsor'); await sp.waitForSelector('.spitem'); check(/Reason: Wrong item/.test(await text(sp)), 'the sponsor sees the reason'); await shot(sp, 'sponsor-declined', true);

// The sponsor takes an approved photo down. After the cutoff they can't send one, but can still take one down.
await edit({[E]: {start: day(0), end: day(0), dayStart: '', dayEnd: ''}});
await sp.goto(base + '#/'); await sp.goto(base + '#/sponsor'); await sp.waitForSelector('.spitem');
check(/Photos closed/.test(await text(sp)) && !(await sp.locator('[data-pic=open]').count()), 'after the cutoff there is no way to send one');
await sp.locator('[data-pic=remove]').first().click(); await sp.click('[data-ask=ok]');
await until(async () => [await get(E + '/prizes/w1'), await get(E + '/prizes/w2')].filter(p => !p.photo).length === 1, 'the sponsor can still take their own down');
await until(async () => { const k = await other.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith('contests/pp/activity/')).map(([, v]) => v.what).join('\n')); return ['sent a', 'approved a', 'declined a', 'removed their'].every(w => k.includes(w)); }, 'every step is in the activity log');
if (SHOTS) { await org.setViewportSize({width: 1280, height: 800}); await org.goto(base + '#/c/pp/info'); await org.waitForSelector('.pzitem'); await org.locator('.pzitem').first().scrollIntoViewIfNeeded(); await shot(org, 'public-wide'); await sp.setViewportSize({width: 1280, height: 800}); await shot(sp, 'sponsor-wide'); }
for (const [p, n] of [[sp, 'sponsor'], [org, 'organizer']]) { await p.setViewportSize({width: 320, height: 640}); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), n + ' page fits a 320 px phone'); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close(); process.exit(fails ? 1 : 0);
