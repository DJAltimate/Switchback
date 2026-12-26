// Browser smoke test: registering for several dates at once (multidate.js), My registrations (myregs.js), and a
// series form shared by linked dates (seriesform.js).
// Demo mode, like tabs.mjs. Run: node test/smoke/multidate.mjs (SHOTS=dir also saves screenshots)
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
const me = 'demo-admin', K = [['ks', 'cc-s', '1/30 & 1/32 Stock'], ['km', 'cc-m', '1/30 & 1/32 Modified']];
const form = {askYoung: true, maxYoung: 5, perClass: 1, classIntro: '', judge: true, judgeLabel: 'Would you judge?', setup: true, setupLabel: 'Can you help with setup?', freeAsk: false, freeAskLabel: '', fields: [{id: 'heard', type: 'select', label: 'How did you hear about this event?', options: ['YouTube', 'Other'], required: true}, {id: 'prev', type: 'radio', label: 'Have you attended a previous competition?', options: ['Yes', 'No'], required: true}, {id: 'qlunch', type: 'radio', label: 'Staying for lunch?', options: ['Yes', 'No'], required: true}]};
const event = (id, name, d, x = {}) => ({['contests/' + id]: {compId: 'pr', name, published: true, regOpen: true, regMode: 'open', start: day(d), end: day(d), dates: [], regForm: form, courses: [{id: 'c1', name: 'Course 1'}], classes: K.map(([k, compClassId, n]) => ({id: k + id, compClassId, name: n, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''})), ...x}});
const later = Date.now() + 5 * 864e5;
await edit({'competitions/pr': {name: 'Reg Cup', status: 'active', classesMigrated: true, numbersSeeded: true, seasonsMigrated: true, classes: K.map(([, id, name]) => ({id, name, feeAdult: 10, feeYoung: 5, rules: ''}))},
  'seasons/pr-s1': {compId: 'pr', name: 'Winter', start: day(-10), end: day(120), published: true, series: [{id: 'w1', name: 'Winter Series'}]},
  ...event('jan', 'January Rumble', 3, {regNew: true, seriesId: 'w1', seasonId: 'pr-s1', formLinked: true}),
  ...event('feb', 'February Rumble', 30, {regNew: true, seriesId: 'w1', seasonId: 'pr-s1', formLinked: true, classes: [{id: 'xfeb', compClassId: 'cc-s', name: 'Stock (Feb)', feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''}]}),
  ...event('mar', 'March Rumble', 60, {regNew: true, seriesId: 'w1', seasonId: 'pr-s1', formLinked: true, regMode: 'auto', regFrom: later, regOpen: false}),
  ...event('fun', 'Fun Run', 10, {regNew: true, seasonId: 'pr-s1'}),
  ...event('own', 'Swap Meet', 20, {regNew: true, seasonId: 'pr-s1', regForm: {...form, fields: []}})});
await settle();
const open = async id => { await page.goto(base + `#/c/${id}/register`); await page.waitForSelector('#rf', {timeout: 12000}); await settle(); }, text = () => page.innerText('#tabbody'), next = () => page.click('#rf button[type=submit]');
const radio = (n, v) => page.check(`#rf input[name=${n}][value="${v}"]`), entry = id => doc(`contests/${id}/entries/${me}`);

// ---- one form, several dates ----
await open('jan'); await page.fill('[name=first]', 'Pat'); await page.fill('[name=last]', 'Lee'); await radio('adult', 'Yes, 18 or older'); await page.selectOption('[data-q=heard]', 'YouTube'); await page.check('[data-q=prev][value=No]'); await next(); await settle();
if (await page.$('[data-rq=skip]')) { await page.click('[data-rq=skip]'); await settle(); }
await page.waitForSelector('.mdates'); await settle(); const box = await page.innerText('.mdates');
check(box.includes('Whole Winter Series') && box.includes('February Rumble') && box.includes('March Rumble') && box.includes('Fun Run') && box.includes('Other events this season'), 'the dates box lists the series and the other events of the season');
check(box.includes('has its own form') || box.toLowerCase().includes('has its own form'), 'a date with other questions is registered on its own page');
check(!(await page.isChecked('[data-mdate=feb]')) && !(await page.isChecked('[data-mdate=fun]')), 'nothing else is ticked at first');
await page.check('[data-mwhole]'); await settle();
check(await page.isChecked('[data-mdate=feb]') && await page.isChecked('[data-mdate=mar]') && !(await page.isChecked('[data-mdate=fun]')), 'whole series ticks the series dates only');
check((await page.innerText('.mdates')).includes('saved as requests'), 'it explains requests for dates that aren\u2019t open');
check(!/\$\d+.*(5|3) dates|total over/i.test(await text()), 'no total across dates');
await shot('1-dates', '.mdates');
await page.check('[data-rself=ksjan]'); await page.check('[data-rself=kmjan]'); await settle(); await radio('judge', 'learn'); await radio('setup', 'No'); await page.check('[data-q=qlunch][value=Yes]'); await page.check('[name=ack]');
await next(); await page.waitForFunction(() => document.querySelector('#rmsg')?.innerText.includes('other dates'), null, {timeout: 12000}); await settle();
const j = await entry('jan'), f = await entry('feb'), m = await doc(`contests/mar/requests/${me}`), s = await doc(`seriesSubs/pr~w1~${me}`);
check(j?.counts.ksjan === 1 && j.counts.kmjan === 1, 'this date is saved');
const fc = await doc(`contests/feb/contacts/${me}`); check(f?.counts.xfeb === 1 && Object.keys(f.counts).length === 1 && fc?.answers?.qlunch === 'Yes' && f.answers.qlunch === undefined && f.answers.prev === 'No' && f.judge === 'learn' && f.kidIds?.length === j.kidIds?.length, 'February gets its own entry, with its own class ids, same answers');
check(m?.entry?.counts?.ksmar === 1 && m.entry.counts.kmmar === 1 && m.uid === me, 'March, not open yet, is saved as a request');
check([j, f, m?.entry].every(e => e && !('email' in e)) && (await doc(`contests/jan/contacts/${me}`))?.email === 'admin@example.com' && (await doc(`contests/feb/contacts/${me}`))?.email === 'admin@example.com', 'the email is kept apart from the registrations');
check(s?.seriesId === 'w1' && s.compId === 'pr', 'the whole-series sign-up is saved');
check(!(await entry('fun')), 'the unticked fun run is left alone');
check((await page.innerText('#rmsg')).includes('doesn\u2019t run'), 'it says February doesn\u2019t run a class');
await shot('2-saved', '#rmsg');

// ---- My registrations ----
await page.goto(base + '#/k/pr'); await page.waitForSelector('.myregs', {timeout: 12000}); await settle();
let mr = await page.innerText('.myregs'); check(mr.includes('January Rumble') && mr.includes('February Rumble') && mr.includes('March Rumble') && mr.includes('requested') && mr.includes('whole Winter Series'), 'My registrations lists every date');
check(!/\$\d/.test(mr), 'no money totals there either'); await shot('3-myregs', '.myregs');
await page.click('[data-mr=skip][data-cid=feb]'); await settle(); await settle();
check((await entry('feb')).withdrawn === true && (await entry('jan')).counts.ksjan === 1, 'skipping February leaves January alone');
await page.click('[data-mr=skip][data-cid=mar]'); await settle(); await settle(); check(!(await doc(`contests/mar/requests/${me}`)), 'skipping a request drops it');
mr = await page.innerText('.myregs'); check(mr.includes('skipped'), 'a skipped date shows as skipped');

// ---- the date box after registering ----
await open('jan'); check(!(await page.$('.mdates')), 'editing one date doesn\u2019t offer the dates box again');

// ---- linked series form ----
await page.goto(base + '#/c/jan/setup'); await page.waitForSelector('[data-p=formLinked]', {timeout: 12000}); await settle();
check(await page.isChecked('[data-p=formLinked]') && (await text()).includes('Linked now: February Rumble, March Rumble'), 'Setup shows the linked dates');
await edit({'contests/feb': {regForm: {...form, fields: form.fields.slice(0, 2)}}, 'contests/jan': {scaleOnly: true, classes: (await doc('contests/jan')).classes.map(k => (k.compClassId === 'cc-s' ? {...k, scaleOnly: false} : k))}}); await settle(); await page.goto(base + '#/'); await settle(); await page.goto(base + '#/c/jan/setup'); await page.waitForSelector('[data-p=formLinked]'); await settle();
await page.click('[data-a=savesetup]'); await page.waitForSelector('.askbox button, dialog button', {timeout: 6000}).catch(() => {}); await settle();
const okBtn = await page.$('text=Copy to linked dates'); if (okBtn) await okBtn.click(); await settle(); await settle();
check((await doc('contests/feb')).regForm.fields.length === 3, 'saving a linked form copies it to the other linked dates');
{ const f = await doc('contests/feb'); check(f.scaleOnly === true && f.classes[0].scaleOnly === false && f.classes[0].id === 'xfeb' && f.classes[0].name === 'Stock (Feb)', 'and the scale switches, class by class'); }

// ---- returning drivers register early ----
await edit({'contests/apr': {compId: 'pr', name: 'April Rumble', published: true, regMode: 'auto', regNew: true, seasonId: 'pr-s1', start: day(90), end: day(90), dates: [], regForm: form, courses: [{id: 'c1', name: 'Course 1'}],
  classes: K.map(([k, compClassId, n]) => ({id: k + 'apr', compClassId, name: n, feeAdult: 10, feeYoung: 5, courseId: 'c1', rules: ''})), regFrom: Date.now() + 3 * 864e5, regEarlyFrom: Date.now() - 3600e3, regUntil: Date.now() + 80 * 864e5}});
await settle(); await page.goto(base + '#/'); await settle(); await page.goto(base + '#/c/apr/register'); await settle(); await settle();
check(!(await page.$('#rf')) && (await text()).includes('returning drivers'), 'before: the event says when returning drivers can register');
await page.goto(base + '#/k/pr'); await page.waitForSelector('#retcard', {timeout: 12000}); await settle();
await page.fill('#rt_email', 'Admin@Example.com'); await page.fill('#rt_name', 'Demo'); await page.click('[data-rt=add]'); await settle();
check((await doc('returning/pr~admin@example.com'))?.source === 'organizer', 'an organizer adds a returning driver by email'); await shot('4-returning', '#retcard');
await page.reload(); await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin')); await page.goto(base + '#/c/apr/register'); await page.waitForSelector('#rf', {timeout: 12000});
check(!!(await page.$('#rf')), 'a returning driver can register during the early window');

// ---- when things go wrong while several dates are being saved ----
const again = async () => { await page.goto(base + '#/'); await edit(Object.fromEntries(['jan', 'feb', 'fun'].flatMap(id => [[`contests/${id}/entries/${me}`, null], [`contests/${id}/contacts/${me}`, null]]).concat([[`contests/mar/requests/${me}`, null], [`seriesSubs/pr~w1~${me}`, null]]))); await settle();
  await page.reload(); await page.goto(base + '#/signin'); await page.click('[data-a=google]'); await page.waitForFunction(() => !location.hash.startsWith('#/signin'));
  await open('jan'); if (await page.$('[name=first]')) { await page.fill('[name=first]', 'Pat'); await page.fill('[name=last]', 'Lee'); await radio('adult', 'Yes, 18 or older'); await page.selectOption('[data-q=heard]', 'YouTube'); await page.check('[data-q=prev][value=No]'); await next(); await settle(); if (await page.$('[data-rq=skip]')) { await page.click('[data-rq=skip]'); await settle(); } }
  await page.waitForSelector('.mdates'); await page.check('[data-mwhole]'); await page.check('[data-mdate=fun]'); await page.check('[data-rself=ksjan]'); await radio('judge', 'no'); await radio('setup', 'No'); await page.check('[data-q=qlunch][value=Yes]'); await page.check('[name=ack]'); };
const slow = no => page.evaluate(async no => { const db = (await import('/lib/store.js')).S(); window.__batch ||= db.batch; db.batch = async (ops, ...a) => { await new Promise(r => setTimeout(r, 400)); if (no && ops[0].path.startsWith(no)) throw new Error('permission-denied'); return window.__batch(ops, ...a); }; }, no);
await again(); await slow('contests/feb/'); await next(); await page.waitForFunction(() => /other dates|could not/i.test(document.querySelector('#rmsg')?.innerText || ''), null, {timeout: 12000});
const no = await page.innerText('#rmsg'); check(/you.re in!/i.test(no) && /February Rumble: not saved/.test(no) && !(await entry('feb')) && !!(await entry('jan')) && !!(await entry('fun')), 'one date refused: it says which, and the others are saved');
await again(); await slow(''); await next(); await page.waitForTimeout(100); await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(2500);
const left = [...await Promise.all(['jan', 'feb', 'fun'].map(async id => !!(await entry(id)))), (await doc(`seriesSubs/pr~w1~${me}`))?.fromCid];
check(JSON.stringify(left) === '[true,true,true,"jan"]', 'leaving the page while it saves loses no date: ' + JSON.stringify(left));

check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
