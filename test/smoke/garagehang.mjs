// Browser test (demo mode): My garage never hangs. It opens at once from what was loaded before, shows the phone's saved
// copy when the server doesn't answer, offers to try again, and never wipes what is being typed.
// Run: node test/smoke/garagehang.mjs [folder for screenshots]
import {createRequire} from 'module';
import {createServer} from 'http';
import {readFile} from 'fs/promises';
import {join, extname, dirname} from 'path';
import {fileURLToPath} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public'), SHOTS = process.argv[2] || '';
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png'};
// window.NET: 'ok', 'hang' (reads of the driver's own data never answer, like a stalled phone connection) or 'fail'.
// t_saved = whether this phone has kept a copy of the data.
const STORE = `impl = DEMO ? demo() : await firebase();
  window.NET = localStorage.getItem('t_net') || 'ok'; window.READS = [];
  const {get, list} = impl; let held = [];
  for (const k of ['fresh', 'listFresh', 'get', 'list', 'listWhere']) {
    const f = impl[k].bind(impl);
    impl[k] = async (...a) => {
      window.READS.push(k + ' ' + a.join(' '));
      if (window.NET === 'hang' && a[0].startsWith('profiles/')) await new Promise((ok, no) => held.push(no));
      if (window.NET === 'fail') throw new Error('offline');
      await new Promise(r => setTimeout(r, window.LAG || 50)); return f(...a);
    };
  }
  const saved = () => localStorage.getItem('t_saved') === 'yes';
  impl.peek = async p => saved() ? get.call(impl, p) : null;
  impl.peekList = async p => saved() ? list.call(impl, p) : [];
  impl.reconnect = async () => { window.RECON = (window.RECON || 0) + 1; const l = held; held = []; l.forEach(no => no(new Error('offline'))); };`;
const server = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, path = p === '/' ? '/index.html' : p;
  try {
    let body = await readFile(join(ROOT, path));
    if (path === '/lib/store.js') body = String(body).replace('impl = DEMO ? demo() : await firebase();', () => STORE);
    if (path === '/config.js') body = String(body).replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');   // demo mode
    res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1});
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(12000);
page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
page.on('dialog', d => d.accept());
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = () => new Promise(() => {})); });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const net = m => page.evaluate(m => { window.NET = m; }, m), lag = n => page.evaluate(n => { window.LAG = n; }, n);
const has = async s => !!(await page.$(s)), text = s => page.innerText(s), go = h => page.evaluate(h => { location.hash = h; }, h);
const shot = async n => { if (SHOTS) await page.screenshot({path: join(SHOTS, n + '.png')}); };
const signIn = async () => { await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); };
const RETRY = '#garnet [data-a=garretry]', noteGone = () => page.waitForFunction(() => document.querySelector('#garnet')?.innerText === '');

await page.goto(base + '#/signin'); await signIn();
await page.goto(base + '#/'); await page.waitForSelector('a[href^="#/c/"]');
const other = await ctx.newPage(); await other.goto(base + 'config.js');   // writes to the demo store like another device would
const edit = patch => other.evaluate(patch => { const d = JSON.parse(localStorage.getItem('rcc_demo') || '{}'); Object.entries(patch).forEach(([k, v]) => { d[k] = {...d[k], ...v}; }); localStorage.setItem('rcc_demo', JSON.stringify(d)); }, patch);

const rows = [['demo-admin', 1], ['riv', 2]].map(([u, p]) => ({runId: u, uid: u, driver: u + '#self', name: u, place: p, total: p * 5, beat: 2 - p, others: 1, counts: {}, marks: [], timeMs: 200000 + p, carId: 'g1', carName: 'Goat'}));
await edit({'competitions/gh': {name: 'Hang Club', published: true, seasonsMigrated: true},
  'profiles/demo-admin': {first: 'Al', last: 'Tester', carNumber: '7'}, 'profiles/demo-admin/cars/g1': {name: 'Goat', number: '12', ts: 1},
  'contests/gh0': {name: 'Hang 0', compId: 'gh', published: true, start: '2026-01-05', end: '2026-01-05', dates: [], courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', name: 'Mod', courseId: 'c1'}], scoreButtons: [], prizeFinal: {k: 1}},
  'contests/gh0/entries/demo-admin': {uid: 'demo-admin', name: 'Al', counts: {k: 1}, present: true},
  'contests/gh0/results/k': {classId: 'k', name: 'Mod', at: 1, limitMs: 480000, buttons: [], judges: {}, rows},
  'contests/gh0/prizes/p1': {title: 'My winch', winner: {uid: 'demo-admin', name: 'Al'}, award: {type: 'place', place: 1, classId: 'k'}},
  'contests/gh0/prizes/p2': {title: 'Their servo', winner: {uid: 'riv', name: 'Riv'}}});
await page.waitForTimeout(400);
await go('#/me'); await page.waitForSelector('#car_g1');
await page.waitForFunction(() => document.querySelector('#myprizes').innerText.includes('My winch') && document.querySelector('#hist').innerText.includes('Hang 0'));
check(!(await text('#myprizes')).includes('servo'), 'only your own prizes show');
check((await page.evaluate(() => window.READS)).includes('listWhere contests/gh0/prizes winner.uid demo-admin'), 'only they are asked for, not every prize and its picture');
check((await text('#carrec_g1')).includes('1 run \u00b7 1 win'), 'the car\u2019s record is there');

// Quick switches between tabs, then back, while the connection has stalled.
await net('hang');
for (const t of ['badges', 'stats', 'rivals', 'card', 'trucks', 'goals', 'stats']) { await go('#/me/' + t); await page.waitForTimeout(60); }
await go('#/me'); await page.waitForTimeout(100);
check(await has('#car_g1') && (await text('#hist')).includes('Hang 0'), 'My garage opens at once after quick tab switches');
await page.fill('#pf_last', 'Typing'); await page.click('#car_g1 [data-a=caredit]'); await page.fill('#cf_name', 'Goat two');
await page.waitForSelector(RETRY); check(/taking longer.*loaded before/.test(await text('#garnet')), 'it says when the server is slow'); await shot('slow');
await edit({'profiles/demo-admin': {first: 'Alton'}, 'profiles/demo-admin/cars/g2': {name: 'New here', number: '3', ts: 2}});
await net('ok'); await page.click(RETRY); await noteGone();
check(await page.inputValue('#pf_first') === 'Alton', 'Try again gets the latest'); check(await page.evaluate(() => window.RECON) === 1, 'on a new connection');
check(await page.inputValue('#pf_last') === 'Typing' && await page.inputValue('#cf_name') === 'Goat two', 'what was being typed stays');
await page.click('[data-a=carsave]'); await page.waitForSelector('#car_g2');
check((await text('#car_g1')).includes('Goat two'), 'the car saves, and one added on another device shows');

// A save while an older answer is still on its way isn't undone by it.
await lag(900); await go('#/'); await page.waitForTimeout(100); await go('#/me');
await page.click('#car_g1 [data-a=caredit]'); await page.fill('#cf_name', 'Goat three'); await page.click('[data-a=carsave]'); await page.waitForTimeout(2600);
check((await text('#car_g1')).includes('Goat three') && (await page.$$('.car')).length === 2, 'a car saved while loading stays saved'); await lag(50);

// The app was just opened: nothing in memory.
const cold = async (n, saved) => {
  await page.evaluate(([n, s]) => { localStorage.setItem('t_net', n); localStorage.setItem('t_saved', s); }, [n, saved]);
  await page.goto(base + '#/signin'); await page.reload(); await signIn(); await go('#/me');
};
await cold('ok', 'no'); await go('#/'); await page.waitForTimeout(500); check(!(await has('#pf_first')), 'a garage you left doesn\u2019t replace the page you\u2019re on');
await cold('hang', 'no'); await page.waitForSelector(RETRY);
check(!(await has('#pf_first')), 'nothing to show yet: it says so and offers to try again, without an empty form'); await shot('cold');
await net('ok'); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForSelector('#car_g2'); check(true, 'coming back to the app tries again by itself');
await cold('fail', 'no'); await page.waitForSelector(RETRY);
check((await text('#garnet')).includes('Couldn\u2019t reach') && !(await has('#nocars')), 'no signal: it says so, and doesn\u2019t claim the garage is empty');
await cold('fail', 'yes'); await page.waitForSelector('#car_g1'); await page.waitForSelector(RETRY);
check(await page.inputValue('#pf_first') === 'Alton', 'the phone\u2019s saved copy shows without a signal'); await shot('saved');
await net('ok'); await page.click(RETRY); await noteGone(); await page.waitForFunction(() => document.querySelector('#hist').innerText.includes('Hang 0')); check(true, 'and everything loads once it\u2019s back');

check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
