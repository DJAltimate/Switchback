// Multi-date registration jobs (src/multijobs.js) against a tiny fake Firestore and Resend.
import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {multiTick, entryFromRequest, entryForNewDate} from '../src/multijobs.js';
import {regFields} from '../public/lib/regwindow.js';
const S = crypto.subtle;
const db = {}, mails = [];
const vers = {}; let tick = 0, between = null;   // each document's update time; between() runs just before a commit, like another phone saving
const put = (path, d) => { db[path] = d; vers[path] = new Date(1e12 + ++tick * 1000).toISOString(); };
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, updateTime: vers[path], fields: toFS(d).mapValue.fields});
const kids = col => Object.keys(db).filter(k => k.startsWith(col + '/') && !k.slice(col.length + 1).includes('/'));
const fromFields = f => { const v = x => 'stringValue' in x ? x.stringValue : 'integerValue' in x ? Number(x.integerValue) : 'doubleValue' in x ? x.doubleValue : 'booleanValue' in x ? x.booleanValue : 'nullValue' in x ? null : 'arrayValue' in x ? (x.arrayValue.values || []).map(v) : 'mapValue' in x ? fromFields(x.mapValue.fields || {}) : undefined; return Object.fromEntries(Object.entries(f).map(([k, x]) => [k, v(x)])); };
const pathOf = name => name.split('/documents/')[1];
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('oauth2')) return new Response(JSON.stringify({access_token: 'AT', expires_in: 3600}));
  if (url.includes('api.resend.com/emails/batch')) { mails.push(...JSON.parse(o.body)); return new Response('{}'); }
  if (url.endsWith(':commit')) { const f = between; between = null; f?.(); const ws = JSON.parse(o.body).writes;
    if (ws.some(w => { const p = pathOf(w.delete || w.update.name), c = w.currentDocument; return c && (c.exists === false ? db[p] : !db[p] || vers[p] !== c.updateTime); })) return new Response('{"error":{"status":"FAILED_PRECONDITION"}}', {status: 400});
    for (const w of ws) { if (w.delete) delete db[pathOf(w.delete)]; else put(pathOf(w.update.name), fromFields(w.update.fields)); } return new Response('{}'); }
  if (url.endsWith(':runQuery')) { const q = JSON.parse(o.body).structuredQuery, col = q.from[0].collectionId, f = q.where.fieldFilter, val = f.value.stringValue;
    return new Response(JSON.stringify(Object.keys(db).filter(k => k.startsWith(col + '/') && db[k][f.field.fieldPath] === val).map(k => ({document: doc(k, db[k])})))); }
  const m = url.match(/documents\/([^?]+)/); if (!m) return new Response('', {status: 404});
  const path = decodeURIComponent(m[1]);
  if (o.method === 'PATCH') { put(path, {...(db[path] || {}), ...fromFields(JSON.parse(o.body).fields)}); return new Response(JSON.stringify(doc(path, db[path]))); }
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = kids(path); if (ks.length || /\/(entries|requests|cars)$|^(contests|seriesSubs)$/.test(path)) return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
  return new Response('', {status: 404});
};
const rsa = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + btoa(String.fromCharCode(...new Uint8Array(await S.exportKey('pkcs8', rsa.privateKey)))) + '\n-----END PRIVATE KEY-----';
const env = {GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p.iam', private_key: pem}), FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'Switchback <x@y>', SITE_URL: 'https://site'};

// ---- pure parts ----
const K = [{id: 'ks', compClassId: 'cc-s', name: 'Stock', limit: 1}, {id: 'km', compClassId: 'cc-m', name: 'Modified'}];
const feb = {id: 'feb', name: 'February', classes: K};
const req = {id: 'u1', ts: 5, entry: {name: 'Amy Smith', email: 'amy@x', young: 0, adult: true, ack: true, judge: 'no', self: {ks: 1, km: 1, gone: 1}, kidCounts: {}, carsFor: {ks: {s0: {id: 't1', name: 'Old name', number: '12'}}, km: {s0: {id: 'sold', name: 'Red Jeep'}}}, counts: {ks: 1, km: 1, gone: 1}, payments: [{amt: 99}], present: true}};
let r = entryFromRequest(feb, req, [{id: 'u9', counts: {ks: 1}}], [{id: 't1', name: 'Blue Bronco', build: 'stock'}], 100);
assert.deepEqual([r.entry.counts, r.entry.wait?.ks?.n, r.waited], [{km: 1}, 1, ['Stock']], 'Stock is full (limit 1): waitlisted; a class the date no longer runs is dropped');
assert.equal(r.entry.carsFor.ks.s0.name, 'Blue Bronco', 'truck details from the garage now'); assert.equal(r.entry.carsFor.km, undefined, 'a truck no longer in the garage is left blank');
assert.ok(r.notes.some(n => n.includes('Red Jeep')) && r.notes.some(n => n.includes('isn\u2019t running')));
assert.equal(r.entry.payments, undefined, 'no payments come from a request'); assert.equal(r.entry.present, false); assert.equal(r.entry.free, 0); assert.equal(r.entry.fromRequest, 5);
r = entryFromRequest(feb, req, [], [], 100, {payments: [{amt: 10}], withdrawn: true}); assert.deepEqual(r.entry.payments, [{amt: 10}], 'an earlier withdrawn entry keeps the organizers\u2019 records');
const jan = {id: 'jan', classes: [{id: 'a', compClassId: 'cc-s', name: 'Stock'}, {id: 'b', name: 'Fun'}]};
const t = {name: 'Amy', email: 'amy@x', young: 1, self: {a: 1, b: 1}, kidCounts: {a: [1]}, carsFor: {a: {s0: {id: 't1'}}}, counts: {a: 2, b: 1}, payments: [1], present: true, withdrawn: false, form: {first: 'Amy'}};
const n = entryForNewDate(jan, feb, t, 7); assert.deepEqual([n.entry.counts, n.missing, n.entry.payments, n.entry.present, n.entry.autoAdded], [{ks: 2}, ['Fun'], undefined, false, 7]);
assert.equal(entryForNewDate(jan, {classes: [{id: 'z', name: 'Other'}]}, t, 7), null, 'no shared class: nothing to enter');

// ---- the job ----
const day = 864e5, NOW = Date.UTC(2027, 0, 20, 20), form = {fields: [{id: 'heard'}]};
const ev = (id, start, x = {}) => { const c = {name: id.toUpperCase(), compId: 'mrr', start, end: start, tz: 'America/Chicago', published: true, regMode: 'auto', regNew: true, regForm: form, classes: K.map(k => ({...k, id: k.id + id})), seriesId: 'w', ...x}; return {...c, ...regFields(c)}; };
put('contests/dec', ev('dec', '2026-12-05')); put('contests/dec/entries/u1', {name: 'Amy Smith', email: 'Amy@x', present: true}); put('contests/dec/entries/u2', {name: 'Bo Jones', email: 'bo@x', present: false});
// February: early window for returning drivers opened an hour ago, everyone else tomorrow.
const early = new Date(NOW - 3600e3), d2 = new Date(NOW + day), iso = d => d.toISOString().slice(0, 10), hm = d => new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit'}).format(d);
const local = d => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Chicago'}).format(d);
put('contests/feb', ev('feb', '2027-02-06', {regEarlyAt: {date: local(early), time: hm(early)}, regOpenAt: {date: local(d2), time: hm(d2)}}));
assert.ok(db['contests/feb'].regEarlyFrom > 0 && db['contests/feb'].regEarlyFrom < NOW && db['contests/feb'].regFrom > NOW, 'test setup: in the early window');
const want = (uid, email, ts) => ({uid, email, name: uid, ts, fromCid: 'dec', entry: {name: uid, email, young: 0, adult: true, ack: true, judge: 'no', self: {ksfeb: 1}, kidCounts: {}, carsFor: {}, counts: {ksfeb: 1}}});
put('contests/feb/requests/u1', want('u1', 'amy@x', 10)); put('contests/feb/requests/u2', want('u2', 'bo@x', 5));
let o = await multiTick(env, NOW, {left: 40});
assert.ok(db['returning/mrr~amy@x'] && !db['returning/mrr~bo@x'], 'returning = checked in at an earlier event');
assert.equal(db['contests/feb'].returningAt, db['contests/feb'].regEarlyFrom);
assert.ok(db['contests/feb/entries/u1']?.counts?.ksfeb === 1 && !db['contests/feb/requests/u1'], 'a returning driver\u2019s request becomes an entry in the early window');
assert.ok(db['contests/feb/requests/u2'] && !db['contests/feb/entries/u2'], 'a newcomer waits for the general opening');
assert.equal(mails.length, 1); assert.match(mails[0].subject, /You.re in: FEB/); assert.equal(mails[0].to[0], 'amy@x');
assert.deepEqual(db['contests/feb/live/classes'].use.ksfeb.used, 1, 'spots left are refreshed');
// The general opening: Bo's request is next. Stock (limit 1) is taken by Amy, so Bo waits.
mails.length = 0; o = await multiTick(env, NOW + 2 * day, {left: 40});
assert.ok(db['contests/feb/entries/u2']?.wait?.ksfeb?.n === 1 && !db['contests/feb/requests/u2'], 'then the rest, waitlisted when full');
assert.equal(db['contests/feb'].requestsDone, db['contests/feb'].regFrom, 'done once every request is in'); assert.match(mails[0].html, /waitlist/);

// Whole series: a date added later.
put('seriesSubs/mrr~w~u1', {uid: 'u1', email: 'amy@x', name: 'Amy Smith', compId: 'mrr', seriesId: 'w', fromCid: 'feb', seen: ['dec', 'feb']});
put('contests/mar', ev('mar', '2027-03-13', {regMode: 'open'})); put('contests/apr', ev('apr', '2027-04-10', {regOpenAt: {date: '2027-04-01'}}));
put('contests/may', ev('may', '2027-05-08', {regMode: 'open', regForm: {fields: []}}));
mails.length = 0; o = await multiTick(env, NOW + 2 * day, {left: 40});
assert.equal(db['contests/mar/entries/u1']?.counts?.ksmar, 1, 'an open new date: entered with the same classes');
assert.equal(db['contests/apr/requests/u1']?.entry?.counts?.ksapr, 1, 'a new date that isn\u2019t open: a request');
assert.ok(!db['contests/may/entries/u1'] && !db['contests/may/requests/u1'], 'a date with other questions: told, not entered');
assert.deepEqual(new Set(db['seriesSubs/mrr~w~u1'].seen), new Set(['dec', 'feb', 'mar', 'apr', 'may']));
assert.equal(mails.length, 1, 'one email for all three'); assert.match(mails[0].subject, /3 updates/); assert.match(mails[0].html, /MAR/); assert.match(mails[0].html, /different questions/);
mails.length = 0; await multiTick(env, NOW + 2 * day, {left: 40}); assert.equal(mails.length, 0, 'nothing twice');
// Drivers registering by hand while the job runs: nothing they save is replaced, and the limit still holds.
const jun = ev('jun', '2027-06-12', {regOpenAt: {date: '2027-01-20'}}), K1 = 'ksjun'; put('contests/jun', {...jun, classes: jun.classes.map(k => ({...k, limit: k.id === K1 ? 2 : 0}))});
['r1', 'r2', 'r3', 'r4'].forEach((id, i) => put('contests/jun/requests/' + id, {...want(id, id + '@x', 10 + i), entry: {...want(id, '', 0).entry, self: {[K1]: 1}, counts: {[K1]: 1}}}));
between = () => { put('contests/jun/entries/r1', {name: 'By hand', counts: {kmjun: 1}, self: {kmjun: 1}}); delete db['contests/jun/requests/r4']; };
const real = globalThis.fetch; let commits = 0;   // on the second try, someone takes a spot in the same moment as the save
globalThis.fetch = (u, x) => { if (String(u).endsWith(':commit') && ++commits === 2) put('contests/jun/entries/walkup', {name: 'Walk Up', counts: {[K1]: 1}, gain: {[K1]: 1}}); return real(u, x); };
mails.length = 0; await multiTick(env, NOW + 2 * day, {left: 40}); globalThis.fetch = real;
const at = id => db['contests/jun/entries/' + id];
assert.equal(at('r1').name, 'By hand', 'a registration saved meanwhile is kept'); assert.ok(!db['contests/jun/requests/r1'], 'and its old request is dropped'); assert.ok(!at('r4'), 'a request dropped meanwhile isn\u2019t entered');
assert.deepEqual([at('r2').counts, at('r3').counts, at('r3').wait[K1].n], [{[K1]: 1}, {}, 1], 'over the limit by one: the newest request waits');
assert.equal(db['contests/jun/live/classes'].use[K1].used, 2); assert.deepEqual(mails.filter(m => /^r\d@/.test(m.to[0])).map(m => [m.to[0], /waitlist/.test(m.html)]), [['r2@x', false], ['r3@x', true]], 'each told once, as it ended up');
// A small budget stops early instead of running over.
const b = {left: 2}; await multiTick(env, NOW, b); assert.ok(b.left >= -1);
console.log('multijobs: all passed');
