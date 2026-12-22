// Browser smoke test: rulesets. Admin drafts and publishes, organizer copies, edits and picks events, event Setup notice.
// Demo mode, like tabs.mjs. Run: node test/smoke/rulesets.mjs (SHOTS=dir also saves screenshots)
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
const {RULESETS} = await import('../../public/lib/rulesets.js');
const sor = RULESETS.find(r => r.id === 'sorrca-2024');
const scoring = {scoreButtons: sor.scoreButtons, timeLimitSec: sor.timeLimitSec, pointOut: sor.pointOut, dnfScore: sor.dnfScore, timeoutRule: sor.timeoutRule, timePenalty: 0, scoringSummary: sor.summary, ruleset: {id: 'b:sorrca-2024', name: 'SORRCA', version: sor.version, source: ''}};
const ev = (n, d, extra = {}) => ({compId: 'rc', name: `Crawl ${n}`, published: true, start: day(d), end: day(d), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [], ...scoring, ...extra});
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const all = () => page.evaluate(() => JSON.parse(localStorage.getItem('rcc_demo')));
const doc = async k => (await all())[k], own = async () => Object.entries(await all()).filter(([k]) => /^rulesets\/[^/]+$/.test(k)).map(([k, v]) => ({id: k.slice(9), ...v}));
const pts = async (k, id) => (await doc(k)).scoreButtons.find(b => b.id === id).pts;
await edit({'competitions/rc': {name: 'Rule Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: []},
  'contests/r1': ev(1, 10), 'contests/r2': ev(2, 40), 'contests/r3': ev(3, 0), 'contests/r4': ev(4, 50, {pointOut: 80}), 'contests/r3/cards/s1_u': {runId: 's1', uid: 'u', counts: {}},
  'rulesets/theirs': {compId: 'someone-else', name: 'Private to them', scoreButtons: [], rev: 1}});
await page.waitForTimeout(300);
const row = id => `#rsform [data-rb="${id}"] .rb-p`;

// Admin: draft, then publish.
await page.goto(base + '#/admin/rulesets'); await page.waitForSelector('[data-rs=editstd]'); await shot('admin-list');
await page.click('[data-rs=editstd][data-id="sorrca-2024"]'); await page.fill('#rf-version', '2027 revision'); await page.fill(row('recov'), '4');
check((await page.innerText('#rsdiff')).includes('+3 \u2192 +4'), 'the form says what changes');
await edit({'competitions/rc': {where: 'Shop'}}); await page.waitForTimeout(300);
check(await page.inputValue(row('recov')) === '4', 'a live update keeps what was typed'); await shot('admin-edit');
await page.click('[data-rs=savedraft]'); await page.waitForSelector('text=draft waiting');
check(!(await doc('standards/sorrca-2024')) && (await doc('rulesetDrafts/sorrca-2024')).version === '2027 revision', 'a draft is kept apart');
await page.click('[data-rs=editstd][data-id="sorrca-2024"]'); check(await page.inputValue(row('recov')) === '4', 'Edit opens the draft');
await page.click('[data-rs=publish]'); await page.waitForSelector('text=1 earlier version');
let st = await doc('standards/sorrca-2024');
check(st.rev === 2 && st.history.length === 1 && !!st.checked && !(await doc('rulesetDrafts/sorrca-2024')), 'published as version 2, history kept, draft gone');
check(await pts('contests/r1', 'recov') === 3, 'publishing changes no event');
await page.click('[data-rs=retire][data-id="wrcca-2024"]'); await page.waitForSelector('text=Bring back');

// Event Setup: the notice.
await page.goto(base + '#/c/r2/setup'); await page.waitForSelector('#rsnewer'); await page.locator('#rsnewer').scrollIntoViewIfNeeded(); if (SHOTS) await page.screenshot({path: join(SHOTS, 'setup.png')});
const opts = await page.innerText('#rssel');
check(!opts.includes('WRCCA') && opts.includes('2027 revision') && !opts.includes('Private to them'), 'the list has the new version, not the retired one or another competition\'s');
await page.click('[data-a=rskeep]'); await page.waitForFunction(() => !document.querySelector('#rsnewer'));
check((await doc('contests/r2')).ruleset.kept === 2 && await pts('contests/r2', 'recov') === 3, 'Keep what I have sticks');
await page.goto(base + '#/c/r4/setup'); await page.waitForSelector('#rsnewer'); await page.click('[data-a=rsupdate]'); await page.waitForFunction(() => !document.querySelector('#rsnewer'));
await page.click('[data-a=savesetup]'); await page.waitForSelector('text=Saved.');
let r4 = await doc('contests/r4'); check(await pts('contests/r4', 'recov') === 4 && r4.pointOut === 80 && r4.ruleset.rev === 2, 'Update this event keeps a hand change the ruleset didn\'t touch');
await page.goto(base + '#/c/r3/setup'); await page.waitForSelector('#rsnew'); check(!(await page.$('#rsnewer')), 'no offer once a judge has a card');

// Competition page: update the rest, copy, edit, default, new event.
await page.goto(base + '#/k/rc'); await page.waitForSelector('#rulesetsadmin [data-rs=review]'); 
await page.click('[data-rs=review]'); await page.waitForSelector('#pushcard');
const b = await page.$$eval('[data-push]', l => Object.fromEntries(l.map(x => [x.dataset.push, x.disabled ? 'locked' : x.checked])));
check(b.r1 === true && b.r2 === true && b.r3 === 'locked' && b.r4 === 'locked', 'events offered: ' + JSON.stringify(b)); await page.uncheck('[data-push=r2]'); await shot('comp-review');
await page.click('[data-o=pushgo]'); await page.waitForFunction(() => !document.querySelector('#pushcard'));
check(await pts('contests/r1', 'recov') === 4 && await pts('contests/r2', 'recov') === 3 && await pts('contests/r3', 'recov') === 3, 'only the picked event changed');
await page.click('.rsstd > summary'); await page.click('[data-rs=copy][data-ref="b:sorrca-2024"]'); await page.fill('#rf-name', 'House crawl'); await page.click('[data-rs=addbtn]');
await page.locator('.rb-l').last().fill('Spectator bonus'); await page.locator('.rb-p').last().fill('-1'); await page.locator('[data-rs=up]').last().click(); await shot('comp-form');
await page.click('[data-rs=saveown]'); await page.waitForSelector('[data-rs=editown]');
let mine = (await own()).find(r => r.name === 'House crawl');
check(mine.compId === 'rc' && mine.base.rev === 2 && mine.scoreButtons.at(-2).label === 'Spectator bonus' && mine.scoreButtons.at(-2).pts === -1, 'a copy is saved for this competition, in the new order');
await page.click(`[data-rs=default][data-ref="s:${mine.id}"]`); await page.waitForSelector('text=new events use this'); await shot('comp-card');
await page.click('[data-o=newevent]'); await page.waitForSelector('#rssel');
const nid = page.url().split('/').at(-2), ne = await doc('contests/' + nid); check(ne.ruleset.id === 's:' + mine.id && ne.scoreButtons.length === sor.scoreButtons.length + 1, 'a new event starts with the default ruleset');
await page.goto(base + '#/k/rc'); await page.waitForSelector('[data-rs=editown]'); await page.click('[data-rs=editown]'); await page.fill('#rf-timeLimitSec', '420'); await page.click('[data-rs=saveown]'); await page.waitForSelector('#pushcard');
check((await page.$$('[data-push]')).length === 1, 'saving offers the events that use it'); await page.click('[data-o=pushgo]'); await page.waitForFunction(() => !document.querySelector('#pushcard'));
check((await doc('contests/' + nid)).timeLimitSec === 420, 'and updates them');
await page.click('[data-rs=delown]'); await page.waitForSelector('text=saved any rulesets yet');
check(!(await own()).some(r => r.id === mine.id) && !(await doc('competitions/rc')).defaultRuleset && (await doc('contests/' + nid)).timeLimitSec === 420, 'delete clears the default and leaves events alone');
// Setup > Save this scoring as a ruleset, twice with one name: the second updates the first.
for (const n of [7, 9]) {
  await page.goto(base + '#/c/r1/setup'); await page.waitForSelector('[data-a=savers]'); await page.fill('[data-p="scoreButtons.0.pts"]', String(-n));
  await page.click('[data-a=savers]'); await page.fill('.modal input', 'From setup'); await page.click('.modal [data-ask=ok]'); await page.waitForSelector('text=Using From setup'); await page.goto(base + '#/'); await page.waitForTimeout(150);
}
const fs = (await own()).filter(r => r.name === 'From setup');
check(fs.length === 1 && fs[0].compId === 'rc' && fs[0].scoreButtons[0].pts === -9 && fs[0].rev === 2, 'saving from Setup makes one ruleset and updates it');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
