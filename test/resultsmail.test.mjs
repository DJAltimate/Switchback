// The results and prizes email: who gets what, when it goes out, and the server sending, holding, cancelling and
// carrying on, with a small fake Firestore (update times and field masks included), Resend and push service.
import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {fromFirestore} from '../src/confirm.js';
import {onResultsEmail, resultsTick} from '../src/resultsmail.js';
import {onPrizeNotify} from '../src/prizenotify.js';
import {mailPlan, personEmail, holdUntil, isTold} from '../public/lib/resultsmail.js';
import {localMs} from '../public/lib/regwindow.js';
const iso = ms => new Date(ms).toISOString().slice(0, 16), CT = 'America/Chicago';

// ---- when ----
const ev = d => ({start: d, end: d, tz: CT});
assert.equal(iso(holdUntil(ev('2027-01-09'), localMs('2027-01-09', '15:30', CT))), '2027-01-10T00:00', '6 PM Central in winter');
assert.equal(iso(holdUntil(ev('2027-03-13'), localMs('2027-03-13', '15:30', CT))), '2027-03-14T00:00', 'March 13 is still standard time: 6 PM');
assert.equal(iso(holdUntil(ev('2027-04-10'), localMs('2027-04-10', '18:30', CT))), '2027-04-11T00:00', 'daylight time: 7 PM, when the email plan starts a new day');
assert.equal(iso(holdUntil({...ev('2027-01-09'), tz: 'America/Los_Angeles'}, localMs('2027-01-09', '12:00', CT))), '2027-01-10T02:00', '6 PM Pacific');
assert.equal(holdUntil(ev('2027-01-09'), localMs('2027-01-09', '18:00', CT)), 0, 'from 6 PM: right away');
assert.equal(holdUntil(ev('2027-01-09'), localMs('2027-01-10', '09:00', CT)), 0, 'the day after: right away');
assert.equal(iso(holdUntil({start: '2027-01-09', end: '2027-01-10', tz: CT}, localMs('2027-01-10', '09:00', CT))), '2027-01-11T00:00', 'second day of two');
assert.equal(holdUntil({}, Date.now()), 0);

// ---- who and what ----
const db = {}, ver = {}, mails = [], pushes = []; let clock = 0, resend = null, hits = 0;
const put = (p, d) => { db[p] = d; ver[p] = 'v' + ++clock; };
const E = 'contests/e', prize = (id, title, award, winner, o = {}) => put(`${E}/prizes/${id}`, {title, kind: 'trophy', award, ...(winner ? {winner} : {}), handoff: 'pending', ...o});
const place = (classId, n) => ({type: 'place', classId, place: n}), win = (scoreId, uid, display) => ({scoreId, uid, display});
function seed() {
  for (const k of Object.keys(db)) delete db[k];
  mails.length = pushes.length = 0; resend = null;
  put(E, {name: 'Jan Rumble', ...ev('2027-01-09'), published: true, classes: [{id: 'k1', name: '1/24 Stock'}, {id: 'k2', name: '1/18 Modified'}, {id: 'k3', name: 'Empty class'}], prizeFinal: {k1: 1, k2: 1}});
  put(E + '/entries/sam', {name: 'Sam <b>Ortega', email: 'Sam@x.com'}); put(E + '/entries/rita', {name: 'Rita Vale', email: 'rita@x.com'});
  put(E + '/entries/bo', {name: 'Bo Jones', email: 'bo@x.com'}); put(E + '/entries/walk-1', {name: 'Walt In', email: ''}); put(E + '/entries/noshow', {name: 'No Show', email: 'ns@x.com'});
  put(E + '/entries/vic', {name: 'Vic Shine', email: 'vic@x.com'});
  const run = (id, uid, classId, display, total, o = {}) => { put(`${E}/runs/${id}`, {uid, classId, display, state: 'done', kid: null, ...o}); put(`${E}/scores/${id}`, {runId: id, classId, display, total, timeMs: 60000 + total, status: 'final'}); };
  run('r1', 'sam', 'k1', 'Sam O.', 3); run('r2', 'rita', 'k1', 'Zoe (Rita V.)', 5, {kid: 0}); run('r3', 'rita', 'k1', 'Max (Rita V.)', 9, {kid: 1}); run('r4', 'bo', 'k1', 'Bo J.', 12); run('r5', 'walk-1', 'k2', 'Walt I.', 4); run('r6', 'sam', 'k2', 'Sam O.', 8);
  prize('p1', '$25 gift card', place('k1', 1), win('r1', 'sam', 'Sam O.'), {kind: 'egift', sponsor: 'Shop'}); put(E + '/prizeCodes/p1', {code: 'GIFT-<i>1', terms: 'Online only', expires: '2027-06-30'});
  prize('p2', 'Second trophy', place('k1', 2), win('r2', 'rita', 'Zoe (Rita V.)')); prize('p3', 'Third trophy', place('k1', 3), win('r3', 'rita', 'Max (Rita V.)'), {handoff: 'ship'});
  prize('p4', 'Mod trophy', place('k2', 1), win('r5', 'walk-1', 'Walt I.')); prize('p5', 'Mod third', place('k2', 3)); prize('p6', 'Empty trophy', place('k3', 1));
  prize('p7', 'Best in Show trophy', {type: 'bis', scale: '1/24'}, {uid: 'vic', display: 'Vic Shine'}); prize('p8', 'Raffle crate', {type: 'raffle'}); prize('p9', 'E-card', {type: 'raffle'}, {uid: 'sam', display: 'Sam O.'}, {kind: 'egift'});
}
const col = p => Object.keys(db).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(k => ({id: k.slice(p.length + 1), ...db[k]}));
const snap = () => ({c: {id: 'e', ...db[E]}, entries: col(E + '/entries'), runs: col(E + '/runs'), scores: col(E + '/scores'), prizes: col(E + '/prizes'), codes: Object.fromEntries(col(E + '/prizeCodes').map(k => [k.id, k]))});
seed();
{ const d = snap(), p = mailPlan(d), mail = n => personEmail(d, p.people.find(g => g.name.startsWith(n)), 'https://site');
  assert.deepEqual(p.winners.map(g => g.name.slice(0, 3)).sort(), ['Rit', 'Sam', 'Vic']); assert.deepEqual(p.others.map(g => g.name), ['Bo Jones'], 'no email for someone who never ran');
  assert.deepEqual(p.noEmail, [{name: 'Walt In', prizes: ['Mod trophy']}]); assert.deepEqual(p.notFinal, []);
  assert.deepEqual(p.unassigned.map(x => [x.id, x.why]), [['p5', 'no finisher for this place'], ['p6', 'no results in this class'], ['p8', 'no winner yet']]); assert.deepEqual(p.noCode.map(x => x.id), ['p9']);
  const sam = mail('Sam'); assert.equal(sam.subject, 'You won at Jan Rumble! Your prizes and results');
  assert.ok(sam.html.indexOf('Your prizes') < sam.html.indexOf('Your results')); assert.ok(sam.html.includes('GIFT-&lt;i&gt;1') && sam.html.includes('Use by 2027-06-30') && sam.html.includes('1st place, 1/24 Stock') && sam.html.includes('<b>1st</b> of 4') && sam.html.includes('<b>2nd</b> of 2') && sam.html.includes('Your code is on its way') && !sam.html.includes('prize table'));
  const rita = mail('Rita'); assert.equal(rita.subject, 'Zoe and Max won at Jan Rumble! Prizes and results'); assert.ok(rita.html.includes('Congratulations, Zoe and Max!') && rita.html.includes('Hi Rita') && rita.html.includes('2nd place, 1/24 Stock (Zoe)') && rita.html.includes('We’ll ship') && rita.html.includes('prize table'));
  assert.equal(rita.html.split('1st: Sam O.').length, 2, 'one podium per class, however many drivers');
  const bo = mail('Bo'); assert.equal(bo.subject, 'Jan Rumble: your results'); assert.ok(bo.html.includes('<b>4th</b> of 4') && !bo.html.includes('prizes'));
  const vic = mail('Vic'); assert.ok(vic.html.includes('Best in Show (1/24)') && !vic.html.includes('Your results'), 'a winner who never ran');
  // Two registrations with one address share one email.
  d.entries.push({id: 'x2', name: 'Bo Again', email: 'BO@x.com'}); d.runs.push({id: 'r9', uid: 'x2', classId: 'k2', display: 'Bo A.', state: 'done'}); const q = mailPlan(d); assert.equal(q.people.length, 4); assert.deepEqual(q.others[0].uids, ['bo', 'x2']);
  // A tie and an unfinished class.
  d.prizes.find(x => x.id === 'p1').winner = {tie: [{scoreId: 'r1'}]}; d.c.prizeFinal = {k1: 1}; const t = mailPlan(d); assert.equal(t.unassigned[0].why, 'tie to settle'); assert.deepEqual(t.notFinal, ['1/18 Modified']); }

// ---- the server ----
const S = crypto.subtle, b64u = b => Buffer.from(b).toString('base64url');
const setIn = (o, path, v) => { const ks = path.match(/`[^`]+`|[^.]+/g).map(k => k.replace(/`/g, '')); let x = o; ks.slice(0, -1).forEach(k => { x = x[k] = {...(x[k] || {})}; }); if (v === undefined) delete x[ks.at(-1)]; else x[ks.at(-1)] = v; };
const getIn = (o, path) => path.match(/`[^`]+`|[^.]+/g).reduce((x, k) => x?.[k.replace(/`/g, '')], o);
const doc = p => ({name: 'projects/p/databases/(default)/documents/' + p, updateTime: ver[p], fields: toFS(db[p]).mapValue.fields});
globalThis.fetch = async (url, o = {}) => {
  url = String(url); hits++;
  if (url.includes('oauth2')) return new Response(JSON.stringify({access_token: 'SA', expires_in: 3600}));
  if (url.includes('resend.com')) { const body = JSON.parse(o.body), r = resend?.(body, o.headers['idempotency-key']); if (r) return r; mails.push(...body); return new Response('{}'); }
  if (url.startsWith('https://push.example/')) { pushes.push(url); return new Response('', {status: 201}); }
  const u = new URL(url), path = decodeURIComponent(u.pathname.split('/documents/')[1]), auth = o.headers?.authorization;
  if (auth !== 'Bearer SA' && !auth?.startsWith('Bearer STAFF') && /\/(private|entries|prizeCodes|push)(\/|$)/.test(path)) return new Response('{}', {status: 403});
  if (o.method === 'PATCH') {
    const pre = u.searchParams.get('currentDocument.updateTime'); if ((pre && pre !== ver[path]) || (u.searchParams.get('currentDocument.exists') === 'false' && db[path])) return new Response('{}', {status: 400});
    const next = structuredClone(db[path] || {}), data = fromFirestore(JSON.parse(o.body)); u.searchParams.getAll('updateMask.fieldPaths').forEach(f => setIn(next, f, getIn(data, f))); put(path, next); return new Response(JSON.stringify(doc(path)));
  }
  if (path.split('/').length % 2 === 0) return db[path] ? new Response(JSON.stringify(doc(path))) : new Response('{}', {status: 404});
  return new Response(JSON.stringify({documents: col(path).map(x => doc(path + '/' + x.id))}));
};
const rsa = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']), ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'x@y', SITE_URL: 'https://site', VAPID_PUBLIC_KEY: b64u(await S.exportKey('raw', vk.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey('jwk', vk.privateKey)).d,
  GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p', private_key: `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await S.exportKey('pkcs8', rsa.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----`})};
const sub = {endpoint: 'https://push.example/sam', keys: {p256dh: b64u(await S.exportKey('raw', ua.publicKey)), auth: b64u(new Uint8Array(16))}};
const realNow = Date.now; let T = localMs('2027-01-09', '15:30', CT); Date.now = () => T;
const at = (d, t) => { T = localMs(d, t, CT); };
const STAFF = 'STAFF.' + Buffer.from(JSON.stringify({email: 'org@x.com'})).toString('base64') + '.x';
const call = async (body, h = onResultsEmail) => { hits = 0; const r = await h({request: new Request('https://site/api/results-email', {method: 'POST', body: JSON.stringify({cid: 'e', idToken: STAFF, ...body})}), env}); return {status: r.status, ...await r.json()}; };
const mail = () => db[E].resultsMail, to = () => mails.map(m => m.to[0]).sort(), ALL = ['Sam@x.com', 'bo@x.com', 'rita@x.com', 'vic@x.com'];

put(E + '/push/sam', {subs: {a: sub}});
let r = await call({mode: 'send', idToken: 'DRIVER'}); assert.equal(r.status, 403); assert.equal(mails.length, 0);
r = await call({mode: 'test'}); assert.equal(r.sent, 2); assert.ok(mails.every(m => m.to[0] === 'org@x.com' && m.subject.startsWith('[Test] '))); assert.ok(!db[E].resultsMail && !db[E].prizeNotified); mails.length = 0;
// Not every class final: refused.
db[E].prizeFinal = {k1: 1}; r = await call({mode: 'send'}); assert.equal(r.status, 409); assert.match(r.error, /1\/18 Modified/); db[E].prizeFinal = {k1: 1, k2: 1};
// Before 6 PM on the contest day: held, nothing sent; a second press is refused; the cron waits.
r = await call({mode: 'send'}); assert.ok(r.held); assert.equal(iso(r.sendAt), '2027-01-10T00:00'); assert.equal(mail().state, 'held'); assert.equal(mail().of, 4);
assert.equal((await call({mode: 'send'})).status, 409); at('2027-01-09', '17:50'); await resultsTick(env, T); assert.equal(mails.length, 0);
// Cancelled: nothing goes out at 6. Then pressed again.
r = await call({mode: 'cancel'}); assert.ok(r.cancelled); at('2027-01-09', '18:00'); await resultsTick(env, T); assert.equal(mails.length, 0); assert.equal(mail().state, 'cancelled');
at('2027-01-09', '17:55'); assert.ok((await call({mode: 'send'})).held);
// A class reopened while they wait keeps them back until it's final again; the winners are the ones at sending time.
put(E, {...db[E], prizeFinal: {k1: 1}}); at('2027-01-09', '18:00'); await resultsTick(env, T); assert.equal(mails.length, 0); assert.equal(mail().wait, '1/18 Modified'); assert.equal(mail().state, 'held');
put(E, {...db[E], prizeFinal: {k1: 1, k2: 1}}); prize('p8', 'Raffle crate', {type: 'raffle'}, {uid: 'bo', display: 'Bo J.'}); at('2027-01-09', '18:10'); hits = 0;
await resultsTick(env, T); assert.deepEqual(to(), ALL); assert.ok(mails.find(m => m.to[0] === 'bo@x.com').html.includes('Raffle crate')); assert.deepEqual(pushes, ['https://push.example/sam']); assert.ok(hits <= 45, hits + ' requests');
assert.equal(mail().state, 'sent'); assert.equal(mail().n, 4); assert.ok(!mail().wait && mail().sentAt === T); assert.deepEqual(Object.keys(db[E].prizeNotified).sort(), ['p1', 'p2', 'p3', 'p7', 'p8', 'p9']);
at('2027-01-09', '18:20'); await resultsTick(env, T); assert.equal(mails.length, 4, 'once each'); assert.equal((await call({mode: 'cancel'})).status, 409); assert.equal((await call({mode: 'send'})).status, 409);
// Late change: only the prize's new winner gets the separate prize email.
prize('p2', 'Second trophy', place('k1', 2), win('r4', 'bo', 'Bo J.')); assert.ok(!isTold(db[E], {id: 'p2', ...db[E + '/prizes/p2']}) && isTold(db[E], {id: 'p3', ...db[E + '/prizes/p3']}));
mails.length = 0; r = await call({classId: 'k1'}, onPrizeNotify); assert.equal(r.emailed, 1); assert.deepEqual(to(), ['bo@x.com']); assert.ok(isTold(db[E], {id: 'p2', ...db[E + '/prizes/p2']}));
// Again, on purpose: everyone's email, no second phone alert.
mails.length = pushes.length = 0; r = await call({mode: 'send', again: true}); assert.equal(r.sent, 4); assert.deepEqual(to(), ALL); assert.equal(pushes.length, 0); assert.ok(hits <= 50, hits + ' requests');

// 130 people with 100 emails a day: a full batch goes out, the rest by themselves after the reset, nobody twice.
seed(); at('2027-01-10', '10:00'); for (let i = 0; i < 126; i++) { put(`${E}/entries/m${i}`, {name: 'Driver ' + i, email: `m${i}@x.com`}); put(`${E}/runs/m${i}`, {uid: 'm' + i, classId: 'k2', display: 'D' + i, state: 'done'}); }
let quota = 100; resend = b => b.length > quota ? new Response('{"name":"daily_quota_exceeded","message":"You have reached your daily email sending quota."}', {status: 429}) : (quota -= b.length, null);
r = await call({mode: 'send'}); assert.equal(r.sent, 100); assert.match(r.error, /limit/); assert.equal(mail().err, 'limit'); assert.equal(mail().state, 'sending');
at('2027-01-10', '10:10'); await resultsTick(env, T); assert.equal(mails.length, 100); quota = 100; at('2027-01-10', '18:00'); await resultsTick(env, T);
assert.equal(new Set(to()).size, 130); assert.equal(mails.length, 130); assert.equal(mail().state, 'sent'); assert.ok(!mail().err);
// The batch went out but saving that failed: the same key is refused by Resend, which counts as sent.
seed(); const keys = new Set(); let boom = true; const f = globalThis.fetch;
resend = (b, k) => { if (keys.has(k)) return new Response('{"name":"invalid_idempotent_request"}', {status: 409}); keys.add(k); return null; };
globalThis.fetch = async (u, o) => { if (boom && mails.length && o?.method === 'PATCH') { boom = false; return new Response('{}', {status: 500}); } return f(u, o); };
r = await call({mode: 'send'}); assert.equal(r.status, 500); at('2027-01-10', '18:10'); await resultsTick(env, T); assert.equal(mails.length, 4); assert.equal(mail().state, 'sent');
// Cancelled between being read and being sent: the sender loses the race and sends nothing.
globalThis.fetch = f; seed(); at('2027-01-09', '16:00'); await call({mode: 'send'}); at('2027-01-09', '18:00'); let raced = false;
globalThis.fetch = async (u, o) => { if (!raced && String(u).includes('/scores')) { raced = true; put(E + '/private/resultsMail', {...db[E + '/private/resultsMail'], state: 'cancelled'}); } return f(u, o); };
await resultsTick(env, T); assert.ok(raced); assert.equal(mails.length, 0);
// Stuck for three days (a class never made final again): stopped, not sent weeks later.
globalThis.fetch = f; seed(); at('2027-01-09', '16:00'); await call({mode: 'send'}); put(E, {...db[E], prizeFinal: {k1: 1}}); at('2027-01-13', '18:10'); await resultsTick(env, T); put(E, {...db[E], prizeFinal: {k1: 1, k2: 1}}); await resultsTick(env, T); assert.equal(mails.length, 0); assert.equal(mail().state, 'cancelled');
Date.now = realNow;
console.log('resultsmail ok');
