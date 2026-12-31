// Browser test for co-sponsors and for giving some of a common prize to another sponsor (demo mode, no Firebase).
// Run: node test/smoke/cosponsors.mjs [folder for screenshots]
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
const org = await open(true), other = await ctx.newPage(); await other.goto(base + 'config.js');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const get = p => other.evaluate(p => JSON.parse(localStorage.getItem('rcc_demo'))[p], p);
const until = async (fn, msg) => { let ok = false; for (let i = 0; i < 40 && !(ok = await fn()); i++) await other.waitForTimeout(100); check(ok, msg); };
const shot = async (p, n, full = false) => { if (SHOTS) await p.screenshot({path: join(SHOTS, n + '.png'), fullPage: full}); };
const text = (p, s = '#app') => p.innerText(s), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const E = 'contests/pp', S = 'competitions/mrr/sponsors/', box = (k, n) => `${E}/prizes/cp_cg_${k}_${n}`;
await edit({
  'competitions/mrr': {name: 'Rumble Series', ownerUid: 'demo-admin'},
  [S + 'farm']: {name: 'Print Farm', url: '', logo: '', ts: 1}, [S + 'alt']: {name: 'Altimate RC', url: 'https://example.com', logo: '', ts: 1}, [S + 'coex']: {name: 'Coex3D', url: 'https://example.org', logo: 'icon-192.png', ts: 1},
  'sponsorAccess/admin@example.com__mrr': {email: 'admin@example.com', compId: 'mrr', sid: 'alt', sponsorName: 'Altimate RC', compName: 'Rumble Series'},
  [E]: {name: 'Sponsor Rumble', compId: 'mrr', published: true, start: day(30), end: day(30), tz: 'America/Chicago', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: '1/24 Modified', courseId: 'c1'}, {id: 'm', name: '1/18 Stock', courseId: 'c1'}], scoreButtons: [], timeLimitSec: 480},
  [E + '/commonPrizes/cg']: {title: 'Winch trophy', kind: 'trophy', about: '', value: 20, cost: 0, sponsorId: 'farm', sponsor: 'Print Farm', sponsorUrl: '', photo: '', inventoryId: '', make: {needed: true, by: day(20)}, autoName: true, engrave: {custom: '', fields: ['name']}, ticks: {k: [1, 2, 3], m: [1, 2, 3]}, newClasses: true, seen: ['k', 'm'], order: 1}
});
await org.goto(base + '#/c/pp/prizes'); await until(() => get(box('m', 3)), 'the common prize fills every class place');

// Three of the six go to another sponsor, with a co-sponsor.
await org.click('[data-pz=cpsome]'); await org.click('#ps_save'); check(/Tick at least one/.test(await text(org, '#pzs')), 'asks for a class place first');
for (const id of ['cp_cg_k_1', 'cp_cg_k_2', 'cp_cg_m_1']) await org.check(`#pzs input[value=${id}]`);
await org.click('#ps_save'); check(/Choose the sponsor/.test(await text(org, '#pzs')), 'then for the sponsor');
await org.selectOption('#pz_sid', 'alt'); await org.click('#pz_cob summary');
check(await org.isHidden('#pz_cob [data-co=alt]'), 'a sponsor can\u2019t be their own co-sponsor'); await org.check('#pz_cob [data-co=coex] input');
await shot(org, 'change-some'); await org.click('#ps_save'); await org.waitForSelector('#pzs', {state: 'detached'});
await until(async () => (await get(box('k', 1))).sponsorId === 'alt', 'the ticked ones change sponsor');
const who = async () => (await Promise.all(['k', 'm'].flatMap(k => [1, 2, 3].map(n => get(box(k, n)))))).map(p => p.sponsorId).join();
check(await who() === 'alt,alt,farm,alt,farm,farm', 'and only those'); check((await get(box('k', 1))).linked === true, 'they stay linked');
await until(async () => /Altimate RC and Coex3D: 1\/24 Modified 1st, 1\/24 Modified 2nd, 1\/18 Stock 1st/.test(await text(org)), 'the common prize lists who has which'); await org.locator('.cprow').scrollIntoViewIfNeeded(); await shot(org, 'common-card');

// Editing the common prize later reaches them all and leaves the sponsors alone.
await org.click('[data-pz=cpedit]'); check(/have their own sponsor/.test(await text(org, '#pzm')), 'the editor says some have their own sponsor'); await org.fill('#pz_value', '35'); await org.click('[data-pz=save]');
await until(async () => (await get(box('k', 1))).value === 35 && (await get(box('m', 3))).value === 35, 'a later edit reaches every one'); check(await who() === 'alt,alt,farm,alt,farm,farm', 'and leaves the sponsors alone');

// One at a time from the class card: only the sponsor changed keeps the link, anything else customizes.
const editOne = async (id, fn) => { await org.click(`.pzchip [data-pz=edit][data-id=${id}]`); await fn(); await org.click('#pzm [data-pz=save]'); await org.waitForSelector('#pzm', {state: 'detached'}); };
await editOne('cp_cg_m_2', async () => { await org.selectOption('#pz_sid', 'alt'); await org.click('#pz_cob summary'); await org.fill('#pz_co', 'Bob\u2019s <Hobby>'); await shot(org, 'editor'); });
await until(async () => { const p = await get(box('m', 2)); return p.sponsorId === 'alt' && p.linked === true && p.ownSponsor === true && p.cosponsors[0].name === 'Bob\u2019s <Hobby>'; }, 'changing one prize\u2019s sponsor keeps it linked');
await editOne('cp_cg_m_3', () => org.fill('#pz_title', 'Golden winch')); await until(async () => (await get(box('m', 3))).linked === false, 'any other change customizes it');

// Everyone sees both names; the new sponsor sees their work.
await org.goto(base + '#/c/pp/info'); await org.waitForSelector('.pzitem'); check(/from Altimate RC and Coex3D/.test(await text(org)) && /Bob\u2019s <Hobby>/.test(await text(org)), 'the public list credits both');
check(await org.locator('.pzitem .pzsplogo').count() === 3, 'with the co-sponsor\u2019s logo'); await org.locator('.pzitem').first().scrollIntoViewIfNeeded(); await shot(org, 'public');
await org.setViewportSize({width: 320, height: 640}); check(await org.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits a 320 px phone'); await org.setViewportSize({width: 390, height: 844});
await org.goto(base + '#/sponsor'); await org.waitForSelector('.spitem'); check(await org.locator('.spitem').count() === 4 && /With co-sponsor Coex3D/.test(await text(org)), 'the new sponsor\u2019s checklist has the four'); await shot(org, 'sponsor-work');

// And back again.
await org.goto(base + '#/c/pp/prizes'); await org.click('[data-pz=cpsome]'); await org.check('#pzs input[value=cp_cg_k_1]'); await org.check('#ps_back'); check(await org.isHidden('#pz_sid'), 'going back needs no sponsor'); await org.click('#ps_save');
await until(async () => { const p = await get(box('k', 1)); return p.sponsorId === 'farm' && !p.ownSponsor && !p.cosponsors; }, 'one goes back to the common sponsor');
check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close(); process.exit(fails ? 1 : 0);
