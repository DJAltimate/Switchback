// Browser test for driver stats (demo mode, no Firebase): an organizer's screen saves each final class's results, fixes
// them after a score edit and drops them on a reopen; the driver sees stats, a truck comparison and run reports for
// their own and their youth driver's runs only. Run: node test/smoke/stats.mjs [folder for screenshots]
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
await page.addInitScript(() => { try { window.heardEdit = JSON.parse(localStorage.getItem('rcc_demo') || '{}')['test/edit']?.n || 0; } catch (e) {} addEventListener('storage', e => { if (e.key === 'rcc_demo') setTimeout(() => { window.heardEdit = JSON.parse(e.newValue || '{}')['test/edit']?.n || 0; }); }); });
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin');
await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');

// Four events of one class, written from a second page (this one picks them up like a Firestore update).
const BTNS = [{id: 'prog', label: 'Progress (gate cleared)', pts: -3}, {id: 'gate', label: 'Gate touch', pts: 10}, {id: 'roll', label: 'Rollover', pts: 5}, {id: 'lava', label: 'LAVA!!!', pts: 20}];
const PTS = Object.fromEntries(BTNS.map(b => [b.id, b.pts]));
const docs = {}, put = (cid, i) => {
  docs[`contests/${cid}`] = {name: `Rumble ${i + 1}`, published: true, start: `2026-11-0${i + 1}`, end: `2026-11-0${i + 1}`, dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: '1/24 Modified', scale: '1/24', courseId: 'c1'}], scoreButtons: BTNS, timeLimitSec: 480, judgesPerRun: 1, prizeFinal: {k: 5}};
  docs[`contests/${cid}/entries/demo-admin`] = {uid: 'demo-admin', name: 'Demo Admin', counts: {k: 3}, present: true};
  const run = (id, uid, counts, timeMs, extra = {}) => {
    docs[`contests/${cid}/runs/${id}`] = {uid, classId: 'k', courseId: 'c1', state: 'done', display: uid === 'demo-admin' ? 'Demo A.' : uid, kid: null, kidId: '', carId: '', carName: '', present: true, seq: 1, ...extra};
    docs[`contests/${cid}/scores/${id}`] = {runId: id, classId: 'k', display: uid, status: 'final', counts, total: Object.entries(counts).reduce((t, [b, n]) => t + PTS[b] * n, 0), timeMs, marks: Object.keys(counts).filter(b => PTS[b] > 0).map((b, j) => ({b, t: 68000 + j * 150000})), ts: 1};
  };
  const goat = {carId: 'g1', carName: 'Blue Bronco', carNumber: '27'}, moose = {carId: 'g2', carName: 'Rusty', carNumber: '14'};
  run('s1', 'demo-admin', [{prog: 8, gate: 3}, {prog: 9, gate: 1, roll: 1}, {prog: 10}, {prog: 10, gate: 1}][i], 252600 + i * 1000, goat);
  run('s2', 'demo-admin', [{prog: 6, gate: 4}, {prog: 8, gate: 2, lava: 1}, {prog: 9, roll: 2}, {prog: 9, gate: 2}][i], 240000, moose);
  run('s3', 'demo-admin', {prog: 7, roll: 1}, 300000, {display: 'Mia (Demo A.)', kid: 0, kidId: 'k1'});
  run('s4', 'rival-one', {prog: 9, roll: 1}, 230000); run('s5', 'rival-two', {prog: 7, gate: 2}, 280000); run('s6', 'rival-three', {prog: 10}, 260000);
};
[0, 1, 2, 3].forEach(i => put('st' + i, i));
// One truck came from somebody else with its record; the four events make up a finished season.
docs['profiles/demo-admin'] = {first: 'Demo', last: 'Admin'};
docs['profiles/demo-admin/cars/g1'] = {name: 'Blue Bronco', number: '27', model: 'Axial SCX24 Bronco', scale: '1/24', ts: 1, pedigree: [{kind: 'result', event: 'Old Rumble', date: '2026-03-01', cls: '1/24 Modified', place: 1, of: 9, driver: 'Al B.'}, {kind: 'record', event: 'Record', own: 'zz', date: '2026-03-01', driver: 'Al B.', runs: 6, events: 5, wins: 1, podiums: 1, finished: 5, beat: 20, others: 30}]};
docs['competitions/stc'] = {name: 'Rumble Club', published: true, seasonsMigrated: true};
docs['seasons/stc-s1'] = {compId: 'stc', name: 'Fall 2026', start: '2026-11-01', end: '2026-11-30', published: true, points: [25, 20, 16], bestN: 1, minPct: 60, awards: true, final: true, series: [{id: 'sx1', name: 'Rock Series', points: [], bestN: 0, minRule: 'none', awards: true, prizes: false, final: true}]};
docs['contests/st2'].seriesId = 'sx1';
docs['seasons/stc-s2'] = {compId: 'stc', name: 'Winter now', start: '2026-12-01', end: '2099-01-01', published: true, points: [25], bestN: 0, minPct: 60, awards: false, final: false};
[0, 1, 2, 3].forEach(i => Object.assign(docs['contests/st' + i], {compId: 'stc', seasonId: 'stc-s1'}));
const other = await ctx.newPage(); await other.goto(base + 'favicon.svg');
// Waits until the app's page has heard of the change: on a slow computer the next step could otherwise run on the old data.
let edits = 0;
// The app can save at the same moment from what it had before, which wipes the change out of the store: then it's made again.
const edit = async patch => { edits++; for (let i = 0; i < 5; i++) { await other.evaluate(([patch, n]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); d['test/edit'] = {n}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, [patch, edits]); await page.waitForFunction(n => window.heardEdit >= n, edits); if (await page.evaluate(n => JSON.parse(localStorage.getItem('rcc_demo'))['test/edit']?.n >= n, edits)) return; } };
const saved = cid => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k] || null, `contests/${cid}/results/k`);
const text = () => page.innerText('#app'), shot = async n => { if (!SHOTS) return; const css = await page.addStyleTag({content: '#toast{display:none!important}'}); await page.screenshot({path: join(SHOTS, n + '.png'), fullPage: true}); await css.evaluate(x => x.remove()); };
await edit(docs);
for (const i of [0, 1, 2, 3]) {   // opening each event as its organizer saves its final results
  await page.goto(`${base}#/c/st${i}/dash`);
  await page.waitForFunction(k => !!JSON.parse(localStorage.getItem('rcc_demo'))[k], `contests/st${i}/results/k`).catch(() => {});
}
check((await saved('st3'))?.rows.map(r => r.runId).join() === 's6,s4,s1,s3,s2,s5', 'a final class\'s results are saved, in order');

await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles');
let t = await text(); const opts = await page.$$eval('[data-dst=driver] option', l => l.map(x => x.textContent));
check(/4\s*events/i.test(t) && /8\s*runs/i.test(t) && opts.join() === 'Me,Mia' && !t.includes('rival'), 'My stats adds up the driver\'s own runs, with their youth driver separate');
check(!!(await page.$('.ms-trend')) && /Gate touch\s*13 times/.test(t), 'the trend and the penalty breakdown show');
await shot('stats');
await page.selectOption('[data-dst=driver]', {label: 'Mia'}); await page.waitForTimeout(100);
check(/4\s*runs/i.test(await text()), 'the youth driver has their own stats'); await page.selectOption('[data-dst=driver]', {label: 'Me'});
await page.goto(base + '#/me/trucks'); await page.waitForSelector('.ms-cmp'); t = await text();
check(/Blue Bronco is your stronger truck/.test(t), 'two trucks are compared'); await shot('trucks');
await page.goto(base + '#/me/run/st3/k/s1'); await page.waitForFunction(() => /Run report/i.test(document.querySelector('#app').innerText) && /Your score/i.test(document.querySelector('#app').innerText)); t = await text();
check(/10 points behind the winner/.test(t) && /1:08/.test(t) && /with one less .Gate touch. you would have finished 1st, on the faster time/.test(t), 'a run report shows the gap, the penalty times and the what-if'); await shot('run');
await page.goto(base + '#/me/run/st3/k/s4'); await page.waitForTimeout(400);
check(/isn.t in your results/.test(await text()), 'another driver\'s run report is refused');
await page.goto(base + '#/me'); await page.waitForSelector('#hist a[href^="#/me/run/"]');
check((await page.$$('#hist a[href^="#/me/run/"]')).length === 12, 'My events links to each run report'); await shot('garage');

await page.click('#car_g1 a[href="#/me/truck/g1"]'); await page.waitForSelector('.ms-own'); t = await text(); check(await page.evaluate(() => scrollY) === 0, 'a truck\'s history opens at the top'); await shot('truck');
check(/9\s*events/i.test(t) && /10\s*runs/i.test(t) && /Runs\s*4\s*6\s*10/.test(t), 'a truck\'s history adds earlier owners\' totals to yours');
check(/1st in 1\/24 Modified, Old Rumble \(2026-03\) . driven by Al B\./.test(t) && /1st in 1\/24 Modified, Rumble 3 \(2026-11\) . driven by you/.test(t), 'its trophies show who won them');
check(/Champion in 1\/24 Modified, Rock Series \(2026-11\) . driven by you/.test(t) && !/Fall 2026/.test(t), 'a title won with it shows, and one somebody else won doesn\'t');
await page.goto(base + '#/me'); await page.waitForSelector('#hist a[href^="#/me/run/"]'); await page.click('#car_g1 [data-a=givestart]'); await page.fill('#gv_email', 'buyer@example.com'); await page.click('[data-a=givesend]'); await page.waitForSelector('[data-a=givecancel]');
const offer = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).find(([k]) => k.startsWith('transfers/'))?.[1]);
check(offer?.pedigree.filter(p => p.kind === 'record').map(p => p.runs).sort().join() === '4,6', 'the totals go along when the truck is given away');
await page.click('[data-a=givecancel]');

const badge = name => page.$$eval('.bdg', (l, name) => { const x = l.find(b => b.querySelector('b').textContent.startsWith(name)); return x ? (x.classList.contains('got') ? 'got ' : 'locked ') + x.innerText.replace(/\s+/g, ' ') : ''; }, name);
await page.click('a[href="#/me/badges"]'); await page.waitForSelector('.bdg'); t = await text(); await shot('badges');
check(/of 27/.test(t) && /^got.*New.*Rumble 3, Nov 2026/.test(await badge('Top of the Rock')) && /^got.*Rock Series/.test(await badge('Champion')) && /^locked.*4 of 5/.test(await badge('Regular')), 'badges unlock from results, and locked ones show progress');
check(/^got/.test(await badge('Iron Crawler')) && /^locked/.test(await badge('Gavel')), 'whole-season and judging badges');
await page.selectOption('[data-dst=driver]', {label: 'Mia'}); await page.waitForTimeout(100); check(/of 23/.test(await text()) && !(await badge('Gavel')), 'a youth driver has their own badges');
await page.goto(base + '#/me'); await page.waitForSelector('#hist a'); await page.goto(base + '#/me/badges'); await page.waitForSelector('.bdg'); check(!/New/.test(await badge('Top of the Rock')), 'a badge is new only once');

// goals: set one, see how it's going, remove it and undo
await page.click('a[href="#/me/goals"]'); await page.waitForSelector('[data-gsa=goaladd]'); await page.selectOption('[data-dst=driver]', {label: 'Me'}); await page.click('[data-gsa=goaladd]'); await page.fill('#gs_target', '2'); await page.waitForTimeout(100);
await edit({'contests/st3': {about: 'changed'}}); await page.waitForTimeout(700); check(await page.inputValue('#gs_target').catch(() => '') === '2', 'a change at an event doesn\'t wipe a goal being typed');
await page.click('[data-gsa=goalsave]'); await page.waitForSelector('.gs-goal'); t = await text();
check(/2 or fewer gate touches per run/.test(t) && /Winter now/.test(t) && /Just started/.test(t), 'a season goal starts with the running season');
await page.click('[data-gsa=goaladd]'); await page.selectOption('#gs_type', 'win'); await page.click('[data-gsa=goalsave]'); await page.waitForTimeout(100);
await page.click('[data-gsa=goaladd]'); await page.selectOption('#gs_type', 'every'); await page.click('[data-gsa=goalsave]'); await page.waitForTimeout(100);
check((await page.$$('.gs-goal')).length === 3 && !(await page.$('[data-gsa=goaladd]')), 'three goals at a time');
await edit({'profiles/demo-admin/private/goals': {list: [{id: 'a', driver: 'self', type: 'gate', target: 2, season: 'stc-s1', from: '2026-10-01'}, {id: 'b', driver: 'self', type: 'podium', target: 5, season: '', from: '2026-10-01'}, {id: 'c', driver: 'self', type: 'field', target: 40, season: '', from: '2026-10-01'}]}});
await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles'); await page.goto(base + '#/me/goals'); await page.waitForSelector('.gs-goal'); t = await text(); await shot('goals');
check(/Reached/.test(t) && /1\.6 at the end/.test(t) && /Rumble 1: 3\.5/.test(t) && /2 of 5/.test(t), 'goals show progress from final results');
await page.click('.gs-goal [data-gsa=goaldel]'); await page.click('#toastundo'); await page.waitForTimeout(200); check((await page.$$('.gs-goal')).length === 3, 'removing a goal can be undone');
// setup log: two setups split the truck's results
await page.goto(base + '#/me/truck/g1'); await page.click('[data-gsa=setadd]'); await page.fill('#gs_date', '2026-10-01'); await page.fill('#gs_tires', 'Stock tires'); await page.fill('#gs_battery', '2S 350'); await page.click('[data-gsa=setsave]');
await page.click('[data-gsa=setadd]'); check(await page.inputValue('#gs_battery') === '2S 350', 'a new setup starts from the last one');
await page.fill('#gs_date', '2026-11-03'); await page.fill('#gs_tires', 'Soft <b>1.0</b>'); await page.click('[data-gsa=setsave]'); await page.waitForTimeout(100); t = await text(); await shot('setup');
check(/Soft <b>1\.0<\/b>\s*changed\s*was Stock tires/.test(t) && /2 runs . beat 6 of 8/.test(t) && /2 runs . beat 1 of 8/.test(t), 'the setup log shows what changed and the results of each');
await page.goto(base + '#/me'); await page.waitForSelector('#hist a');

// season awards: the organizer sees who leads and announces; everyone else sees only the announced name
const saw = () => page.innerText('.saw').then(t => t.replace(/\s+/g, ' ')).catch(() => '');
await page.goto(base + '#/k/stc/s/stc-s1'); await page.waitForSelector('.saw'); t = await saw(); await page.locator('.saw').scrollIntoViewIfNeeded(); if (SHOTS) await page.addStyleTag({content: '#toast{visibility:hidden}'}).then(async x => { await page.locator('.saw').screenshot({path: join(SHOTS, 'awards.png')}); await x.evaluate(y => y.remove()); });
check(/Most Improved.*Demo A\. beat 6% of the field, then 56%/.test(t) && /Cleanest Driver.*rival-three 0 penalty points per run over 4 runs/.test(t) && /Iron Crawler.*Demo A\., Mia/.test(t), 'organizers see who leads each season award');
await page.click('.saw [data-saw=give][data-k=improved]'); await page.waitForSelector('.saw [data-saw=undo]'); check(/Demo A\. announced/.test(await saw()), 'an award is announced');
await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles'); await page.selectOption('[data-dst=driver]', {label: 'Me'}); check(/Fall 2026\s*Most Improved/.test(await text()), 'the winner sees it in My stats');

// driver card: off until turned on, holds only what is ticked, and turning it off ends the link
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('rcc_demo'))), cards = async () => Object.entries(await store()).filter(([k]) => k.startsWith('driverCards/'));
await page.goto(base + '#/me/card'); await page.waitForSelector('.dcard'); t = await text(); await shot('card-off');
check(/It.s off/.test(t) && !(await cards()).length, 'the driver card is off by default and nothing is public');
await page.click('[data-dcb=on]'); await page.waitForTimeout(200); check(!(await cards()).length, 'it needs the 18 or older tick');
await edit({'profiles/demo-admin/cars/g1': {photo: await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#7a8f6a'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#2f5f9e'; g.fillRect(80, 120, 240, 90); return c.toDataURL('image/jpeg', .7); })}}); await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles'); await page.goto(base + '#/me/card'); await page.waitForSelector('.dcard');
await page.check('#dc_adult'); await page.check('[data-dc=truck]'); await page.selectOption('#dc_car', 'g1'); check(await page.isChecked('#dc_adult') && !(await cards()).length, 'choosing what shows publishes nothing');
await page.click('[data-dcb=on]'); await page.waitForSelector('[data-dcb=off]'); let [[cardKey, cardData]] = await cards(); await shot('card-on');
check(/^driverCards\/[a-z0-9]{20}$/.test(cardKey) && cardData.stats.runs === 8 && cardData.truck.name === 'Blue Bronco' && cardData.truck.photo.startsWith('data:image/jpeg') && !/Mia|k1|example\.com/.test(JSON.stringify(cardData)), 'the public card holds the driver\'s own results, nothing about a youth driver');
const dl = page.waitForEvent('download'); await page.click('[data-dcb=pic]'); const pic = await dl; check(pic.suggestedFilename() === 'driver-card.png', 'the card can be shared as a picture'); if (SHOTS) await pic.saveAs(join(SHOTS, 'card-picture.png'));
await page.uncheck('[data-dc=badges]'); await page.waitForTimeout(300); check(!('badges' in (await cards())[0][1]), 'unticking a part takes it off the public card');
const guest = await browser.newContext({viewport: {width: 390, height: 844}}), gp = await guest.newPage(); await guest.route(/^https?:\/\/(?!localhost)/, r => r.abort()); gp.on('pageerror', e => errors.push('guest: ' + e.message));
await gp.goto(base); await gp.waitForTimeout(500); await gp.close(); const g2 = await guest.newPage(); await g2.goto(base + 'favicon.svg'); await g2.evaluate(([k, v]) => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); d[k] = {...v, name: '<img src=x onerror=alert(1)>'}; localStorage.setItem('rcc_demo', JSON.stringify(d)); }, (await cards())[0]);
await g2.goto(base + '#/' + cardKey.replace('driverCards', 'd')); await g2.waitForSelector('.dcard'); check(/<img src=x onerror/i.test(await g2.innerText('.dcard')) && /8\s*runs/.test(await g2.innerText('.dcard')) && !(await g2.$('[data-dcb]')), 'signed out, the link shows the card and nothing else');
await g2.goto(base + '#/d/abcdefgh12345678'); await g2.waitForFunction(() => /isn.t available/i.test(document.querySelector('#app').innerText)); await guest.close();
await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles'); await page.goto(base + '#/me/card'); await page.waitForSelector('[data-dcb=off]'); await page.click('[data-dcb=off]'); await page.waitForSelector('[data-dcb=on]');
check(!(await cards()).length && !(await page.isChecked('#dc_adult')), 'turning it off deletes the public card');
await edit({'contests/st3/entries/demo-admin': {form: {adult: 'No, 17 or younger'}}}); await page.goto(base + '#/me/stats'); await page.waitForSelector('.ms-tiles'); await page.goto(base + '#/me/card'); await page.waitForFunction(() => /18 and older/.test(document.querySelector('#app').innerText)); check(!(await page.$('[data-dcb]')), 'no card for a driver who registered as 17 or younger');
await edit({'contests/st3/entries/demo-admin': {form: null}});

// rivals: ask someone they raced, answer a request, see the record, stop
const rivals = async () => Object.entries(await store()).filter(([k]) => k.startsWith('rivals/')).map(([k, v]) => `${k.slice(7)} ${v.status}`).join();
await edit({'rivals/rival-two~demo-admin': {from: 'rival-two', to: 'demo-admin', status: 'asked', at: 1}, 'rivals/stranger~demo-admin': {from: 'stranger', to: 'demo-admin', status: 'asked', at: 1}});
await page.goto(base + '#/me'); await page.waitForSelector('#rivalnote .note'); check(/^rival-two wants to be your rival/.test(await page.innerText('#rivalnote')), 'My garage says who is asking, and leaves out somebody they never raced');
await page.click('#rivalnote a'); await page.waitForSelector('[data-rv=yes]'); t = await text(); check(!/stranger|Mia/.test(t), 'strangers and youth drivers are not listed');
await page.click('[data-rv=yes]'); await page.waitForTimeout(200); check(/rival-two~demo-admin asked/.test(await rivals()), 'accepting needs the 18 or older tick');
await page.check('#rv_adult'); await page.click('[data-rv=yes]'); await page.waitForSelector('.ms-big'); t = await text(); await shot('rivals');
check(/3.1/.test(await page.innerText('.ms-big')) && /You lead rival-two/.test(t) && /Rumble 4/.test(t), 'the head-to-head comes from classes both ran');
await page.click('[data-rv=ask][data-u=rival-one]'); await page.waitForSelector('text=Waiting for an answer'); check(/demo-admin~rival-one asked/.test(await rivals()), 'asking a driver starts nothing until they accept');
await page.click('[data-rv=end][data-u=rival-one]'); await page.waitForSelector('[data-rv=ask][data-u=rival-one]'); await page.click('[data-rv=end][data-u=rival-two]'); await page.waitForSelector('[data-rv=ask][data-u=rival-two]'); check(await rivals() === 'stranger~demo-admin asked', 'either one can stop it');

await page.goto(base + '#/c/st3/dash'); await page.waitForTimeout(500);
await edit({'contests/st3/scores/s1': {total: -90}}); await page.waitForTimeout(3000);
check((await saved('st3'))?.rows[0].runId === 's1', 'a corrected score updates the saved results');
await edit({'contests/st3': {prizeFinal: {k: null}}}); await page.waitForTimeout(3000);
check(!(await saved('st3')), 'reopening a class takes its results out of the stats');
await page.goto(base + '#/c/st2/dash'); await page.waitForTimeout(500); await edit({'contests/st2': {prizeFinal: {k: null}}}); await page.waitForTimeout(3000);
await page.goto(base + '#/me/badges'); await page.waitForSelector('.bdg'); await page.selectOption('[data-dst=driver]', {label: 'Me'}); t = await text(); await shot('badges-lost');
check(/Top of the Rock[^:]*: these changed because a score was corrected/.test(t) && /^locked/.test(await badge('Top of the Rock')), 'a badge that a reopened class takes back is explained');
await edit({'contests/st3/scores/s1': {total: 90, counts: {gate: 9}}, 'contests/st3/scores/s2': {total: 95, counts: {gate: 9, roll: 1}}, 'contests/st2/scores/s1': {total: 90, counts: {gate: 9}}, 'contests/st2/scores/s2': {total: 95, counts: {gate: 9, roll: 1}}});
await page.goto(base + '#/'); await page.reload(); await page.goto(base + '#/k/stc/s/stc-s1'); await page.waitForSelector('.saw'); t = await saw();   // a reload signs the demo out
check(/Most Improved: Demo A\./.test(t) && !/Cleanest|Announce|%/.test(t) && !(await page.$('[data-saw]')), 'signed out: only the announced award, no numbers or buttons');
await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); await page.goto(base + '#/k/stc/s/stc-s1'); await page.waitForSelector('.saw [data-saw]'); check(/results changed since/.test(await saw()), 'a corrected score flags an announced award');
await page.click('.saw [data-saw=undo]'); await page.waitForTimeout(300); check(!/announced/.test((await saw()).replace(/until you announce.*?others\./, '')), 'an award can be taken back');
check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
