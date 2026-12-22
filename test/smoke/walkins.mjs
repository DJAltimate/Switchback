// Browser smoke test: walk-ins at the check-in desk (adult, 13 to 17, a parent with a child), and linking their runs to
// an account later.
// Demo mode, like tabs.mjs. Run: node test/smoke/walkins.mjs (SHOTS=dir also saves screenshots)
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
const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: process.env.SHOTS ? 2 : 1});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());   // demo sign-in asks OK = admin
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());   // nothing leaves the machine
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });

const SHOTS = process.env.SHOTS, shot = async (n, at) => { if (SHOTS && at) await page.$eval(at, x => x.scrollIntoView({block: 'center'})); return SHOTS ? page.screenshot({path: join(SHOTS, n + '.png')}) : null; };
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

await page.goto(base + '#/signin'); await page.click('[data-a=google]');
await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const other = await ctx.newPage(); await other.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await other.goto(base + 'favicon.svg');
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { if (v === null) delete d[k]; else d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);
const doc = k => page.evaluate(k => JSON.parse(localStorage.getItem('rcc_demo'))[k], k);
const settle = () => page.waitForTimeout(350);
const me = 'demo-admin';
await edit({'competitions/pw': {name: 'Walk Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: [{id: 'cc-s', name: 'Stock', feeAdult: 10, feeYoung: 5, rules: ''}]},
  'contests/w1': {compId: 'pw', name: 'Walk Rumble', published: true, regOpen: true, regMode: '', start: day(0), end: day(0), dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'ks', compClassId: 'cc-s', name: 'Stock', feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''}, {id: 'km', name: 'Modified', feeAdult: 15, feeYoung: 6, courseId: 'c1', rules: ''}]}});
await settle();
const all = pre => page.evaluate(pre => Object.entries(JSON.parse(localStorage.getItem('rcc_demo'))).filter(([k]) => k.startsWith(pre)).map(([k, v]) => ({path: k, ...v})), pre);
const entry = async name => (await all('contests/w1/entries/')).find(e => e.name === name), runsOf = async e => (await all('contests/w1/runs/')).filter(r => r.uid === e.uid).sort((a, b) => a.path.localeCompare(b.path));
const add = async (name, age, kids = []) => {
  await page.click('[data-a=walkin]'); await page.fill('#wk_name', name); await page.check(`[name=wk_age][value=${age}]`);
  if (kids.length) { await page.selectOption('#wk_n', String(kids.length)); await page.check('#wk_ok'); for (const [i, k] of kids.entries()) await page.fill(`[data-wkn="${i}"]`, k); await page.check('#wk_first'); await page.check('[data-wkf="0"]'); await shot('walkin-family'); }
  await page.click('[data-wk=ok]'); await settle(); return entry(name);
};
const step = async (e, a, k, w = '') => { await page.click(`[data-a=${a}][data-id="${e.uid}"][data-k=${k}][data-w="${w}"]`); await settle(); };

// ---- the desk ----
await page.goto(base + '#/c/w1/checkin'); await page.waitForSelector('[data-a=walkin]');
await page.click('[data-a=walkin]'); await page.click('[data-wk=ok]'); check(await page.isVisible('#wk_err'), 'a name is needed');
await page.fill('#wk_name', 'No Age'); await page.click('[data-wk=ok]'); check((await page.innerText('#wk_err')).includes('age'), 'and an age'); await page.click('[data-wk=x]');
let jo = await add('Jo Adult', 'a');
check(jo.firstTime === false && !('kidFirst' in jo), 'an unticked walk-in is saved as not their first time');
await page.click(`[data-a=here][data-id="${jo.uid}"]`); await settle(); await step(jo, 'dp', 'ks');
let R = await runsOf(jo); check(R.length === 1 && R[0].young === false && R[0].present === true, 'a class added after Present charges an adult the adult fee');
check(await page.$eval(`[data-ft="0"][data-id="${jo.uid}"]`, b => b.classList.contains('on')), 'the desk shows the first-time answer'); await page.click(`[data-ft="1"][data-id="${jo.uid}"]`); await settle(); check((await entry('Jo Adult')).firstTime === true, 'and can change it');
check((await page.innerText('#cklist')).includes('$10'), 'and the desk sees $10'); await shot('walkin-adult', `[data-a=dp][data-id="${jo.uid}"]`);
await step(jo, 'dp', 'ks'); check((await runsOf(jo)).length === 2, 'a second truck'); await step(jo, 'dm', 'ks'); check((await runsOf(jo)).length === 1 && (await entry('Jo Adult')).counts.ks === 1, 'and taken out again');

const ri = await add('Riley Young', 't'); await step(ri, 'dp', 'ks'); await page.click(`[data-a=here][data-id="${ri.uid}"]`); await settle();
R = await runsOf(ri); check(R.length === 1 && R[0].display === 'Riley Y.' && R[0].young === true && (R[0].kid ?? null) === null, 'a 13 to 17 year old races under their own name, at the youth fee, and signs for themselves');

const pat = await add('Pat Lee', 'a', ['Mia']); check(pat.firstTime === true && pat.kidFirst?.[0] === true && !JSON.stringify(pat).includes('undefined'), 'first time is saved for the parent and the child'); await page.click(`[data-a=here][data-id="${pat.uid}"]`); await settle();
await step(pat, 'dp', 'ks', '0'); R = await runsOf(pat); check(R.length === 1 && R[0].kid === 0 && R[0].young === true && R[0].display.startsWith('Mia'), 'a child is added under the parent, who signs');
await step(pat, 'dp', 'ks'); R = await runsOf(pat); check(R.map(r => r.display.split(' ')[0] + r.young).sort().join() === 'Miatrue,Patfalse', 'the parent can race too, and nobody\u2019s run is mixed up'); await shot('walkin-steps', '.clfam');

// ---- results, then an account ----
const final = {}; for (const [i, r] of (await all('contests/w1/runs/')).entries()) { const id = r.path.split('/').pop(); final[r.path] = {state: 'done'}; final['contests/w1/scores/' + id] = {id, runId: id, classId: 'ks', status: 'final', total: i, timeMs: 60000 + i, counts: {}, display: r.display}; }
await edit({...final, 'contests/w1': {prizeFinal: {ks: Date.now()}}, [`profiles/${me}`]: {first: 'Pat', last: 'Lee', kids: [{id: 'kid1', nick: 'Mia'}]}, 'numbers/pw~cc-s~31': {compId: 'pw', classId: 'cc-s', num: '31', uid: pat.uid, holder: pat.uid + '#self', name: 'Pat L.'}});
await page.goto(base + '#/c/w1/dash'); await page.waitForFunction(() => JSON.parse(localStorage.getItem('rcc_demo'))['contests/w1/results/ks'], null, {timeout: 15000});
await page.goto(base + '#/me'); await page.click('[data-wl=open]'); check(await page.inputValue('#wl_name') === 'Pat Lee', 'the garage starts with the profile\u2019s name');
await page.fill('#wl_name', 'Riley Nobody'); await page.click('[data-wl=find]'); await settle(); check((await page.innerText('#walkask')).includes('No walk-in runs'), 'no match says so');
await page.fill('#wl_name', 'Pat Lee'); await page.click('[data-wl=find]'); await page.waitForSelector('[data-wl=ask]'); check((await page.$$('[data-wl=ask]')).length === 1, 'only their own walk-in is found'); await shot('link-find', '#walkask');
await page.click('[data-wl=ask]'); await settle(); check((await page.innerText('#walkask')).includes('Asked to add'), 'the driver sees it was sent');
check((await runsOf(pat)).length === 2, 'nothing moves until an organizer approves');
await page.goto(base + '#/c/w1/dash'); await page.waitForSelector('text=Check on the competition page');
await page.goto(base + '#/k/pw'); await page.waitForSelector('[data-wl=yes]'); await settle(); check((await page.innerText('#walklinks')).includes('Pat Lee'), 'the organizer sees both names'); await shot('link-approve', '#walklinks');
await page.click('[data-wl=yes]'); await settle();
const mine = (await all('contests/w1/runs/')).filter(r => r.uid === me), res = await doc('contests/w1/results/ks'), num = await doc('numbers/pw~cc-s~31');
check(mine.length === 2 && mine.some(r => r.kidId === 'kid1'), 'the runs move to the account, the child\u2019s to the child');
check(res.rows.filter(r => r.uid === me).length === 2 && res.rows.length === 4 && num.uid === me && num.holder === me + '#self', 'so do the results and the car number');
await page.goto(base + '#/me'); await page.waitForFunction(() => document.querySelector('#hist')?.innerText.includes('Walk Rumble')); check(true, 'My events lists it'); await shot('link-done', '#hist');
await page.goto(base + '#/me/stats'); await page.waitForTimeout(700); check((await page.innerText('#app')).includes('Walk Rumble'), 'My stats counts it'); await shot('link-stats');
await page.goto(base + '#/k/pw'); await page.waitForSelector('#walklinks summary'); await page.click('#walklinks summary'); await page.click('[data-wl=undo]'); await settle();
check((await runsOf(pat)).length === 2 && (await doc('contests/w1/results/ks')).rows.every(r => r.uid !== me) && (await doc('numbers/pw~cc-s~31')).uid === pat.uid, 'undo puts it all back');
await page.click('[data-wl=no]'); await settle(); await page.goto(base + '#/me'); await page.waitForSelector('#walkask .note'); check((await page.innerText('#walkask')).includes('couldn\u2019t match'), 'a no is explained in the garage');

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
