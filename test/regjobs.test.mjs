import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {b64u} from '../src/push.js';
import {regTick, announceEmail} from '../src/regjobs.js';
import {localMs, regFields} from '../public/lib/regwindow.js';
const S = crypto.subtle;
// A tiny fake Firestore + Resend + push service.
const db = {}, mails = [], pushes = [], patches = [];
const put = (path, d) => { db[path] = d; };
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, updateTime: 't', fields: toFS(d).mapValue.fields});
const kids = col => Object.keys(db).filter(k => k.startsWith(col + '/') && !k.slice(col.length + 1).includes('/'));
const fromFields = f => { const v = x => 'stringValue' in x ? x.stringValue : 'integerValue' in x ? Number(x.integerValue) : 'doubleValue' in x ? x.doubleValue : 'booleanValue' in x ? x.booleanValue : 'nullValue' in x ? null : 'arrayValue' in x ? (x.arrayValue.values || []).map(v) : 'mapValue' in x ? fromFields(x.mapValue.fields || {}) : undefined; return Object.fromEntries(Object.entries(f).map(([k, x]) => [k, v(x)])); };
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('oauth2')) return new Response(JSON.stringify({access_token: 'AT', expires_in: 3600}));
  if (url.includes('api.resend.com/emails/batch')) { const m = JSON.parse(o.body); mails.push(...m); return new Response('{}'); }
  if (url.includes('api.resend.com/emails')) { mails.push({summary: true, ...JSON.parse(o.body)}); return new Response('{}'); }
  if (url.startsWith('https://push.example/')) { pushes.push(url); return new Response('', {status: 201}); }
  if (url.endsWith(':runQuery')) { const cid = JSON.parse(o.body).structuredQuery.where.fieldFilter.value.stringValue;
    return new Response(JSON.stringify(Object.keys(db).filter(k => k.startsWith('members/') && db[k].compId === cid).map(k => ({document: doc(k, db[k])})))); }
  const m = url.match(/documents\/([^?]+)/); if (!m) return new Response('', {status: 404});
  const path = decodeURIComponent(m[1]);
  if (o.method === 'PATCH') { patches.push(path); db[path] = {...(db[path] || {}), ...fromFields(JSON.parse(o.body).fields)}; return new Response(JSON.stringify(doc(path, db[path]))); }
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = kids(path); if (ks.length || /\/(entries|push)$|^(contests|profiles)$/.test(path)) return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
  return new Response('', {status: 404});
};
const vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const rsa = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + btoa(String.fromCharCode(...new Uint8Array(await S.exportKey('pkcs8', rsa.privateKey)))) + '\n-----END PRIVATE KEY-----';
const env = {GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p.iam', private_key: pem}), FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'Switchback <x@y>', SITE_URL: 'https://site',
  VAPID_PUBLIC_KEY: b64u.enc(await S.exportKey('raw', vk.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey('jwk', vk.privateKey)).d};
// Data: a competition with two past events and a new one opening Nov 1 at 7 pm Central.
const ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
const p256 = b64u.enc(new Uint8Array(await S.exportKey('raw', ua.publicKey)));
const mkSub = n => ({endpoint: 'https://push.example/' + n, keys: {p256dh: p256, auth: b64u.enc(new Uint8Array(16).fill(1))}});
put('competitions/mrr', {name: 'Mini Rock Rumble'});
put('members/mod@example.com__mrr', {email: 'mod@example.com', compId: 'mrr', role: 'organizer'});
put('members/helper@example.com__mrr', {email: 'helper@example.com', compId: 'mrr', role: 'moderator'});
put('contests/oct', {name: 'October', compId: 'mrr', start: '2026-10-03', published: true, regMode: 'auto', regFrom: 1, regUntil: 2, regAnnounced: 1});
put('contests/sep', {name: 'September', compId: 'mrr', dates: [{date: '2026-09-05', label: 'Contest day'}], regOpen: true, published: true});
const dec = {name: 'December', compId: 'mrr', start: '2026-12-05', end: '2026-12-06', tz: 'America/Chicago', published: true, regMode: 'auto', regOpenAt: {date: '2026-11-01', time: '19:00'}, location: 'Hobby shop'};
put('contests/dec', {...dec, ...regFields(dec)});
put('contests/other', {name: 'Other comp', compId: 'zzz', start: '2026-12-05', published: true, regMode: 'auto', ...regFields({start: '2026-12-05', regOpenAt: {date: '2026-11-01'}})});
put('contests/oct/entries/u1', {name: 'Amy Smith', email: 'amy@x'}); put('contests/oct/entries/u2', {name: 'Bo Jones', email: 'bo@x'});
put('contests/sep/entries/u1', {name: 'Amy Smith', email: 'amy@x'}); put('contests/sep/entries/u3', {name: 'Cy Lee', email: 'cy@x'});
put('contests/sep/entries/u4', {name: 'Di Opt', email: 'di@x'}); put('profiles/u4', {notifyReg: false});
put('contests/sep/entries/u5', {name: 'Ed Early', email: 'ed@x'}); put('contests/dec/entries/u5', {name: 'Ed Early', email: 'ed@x'});   // already registered
put('contests/oct/push/u1', {subs: {a: mkSub('amy-phone'), b: mkSub('amy-ipad')}}); put('contests/sep/push/u1', {subs: {a: mkSub('amy-phone')}});
put('contests/oct/push/u2', {subs: {a: mkSub('bo-phone')}});
const opens = localMs('2026-11-01', '19:00', 'America/Chicago');

// More than a day before opening: nothing happens; the old September switch (event over) is turned off.
let r = await regTick(env, opens - 864e5 - 60e3);
assert.ok(!r.announced.some(a => a.id === 'dec')); assert.deepEqual(r.closed, ['sep']); assert.ok(r.announced.find(a => a.id === 'other').done, 'no past drivers: done at once'); assert.equal(db['contests/sep'].regOpen, false);
// After opening, with a tight budget: emails go out, phone alerts only partly; the next run finishes.
r = await regTick(env, opens + 60e3, {left: 18});
const D = () => r.announced.find(a => a.id === 'dec');
assert.equal(r.announced.length, 1); assert.equal(D().people, 3, 'Amy, Bo, Cy (Di opted out, Ed already in)');
assert.deepEqual(mails.map(m => m.to[0]).sort(), ['amy@x', 'bo@x', 'cy@x']);
assert.ok(!D().done, 'not finished in one tight run'); assert.ok(!db['contests/dec'].regAnnounced);
r = await regTick(env, opens + 11 * 60e3);
assert.ok(D().done); assert.equal(db['contests/dec'].regAnnounced, db['contests/dec'].regFrom);
assert.equal(mails.filter(m => !m.summary).length, 3, 'nobody emailed twice');
assert.deepEqual(pushes.sort(), ['https://push.example/amy-ipad', 'https://push.example/amy-phone', 'https://push.example/bo-phone'], 'each device once');
assert.deepEqual(mails.find(m => m.summary).to, ['mod@example.com']);
// Done: later runs do nothing; the other competition's event had no past drivers and is simply marked done.
const before = mails.length; r = await regTick(env, opens + 21 * 60e3); assert.equal(mails.length, before); assert.ok(r.announced.every(a => a.id !== 'dec'));
// Moving the opening later announces again.
assert.ok(announceEmail([{...db['contests/dec'], id: 'dec'}], {name: 'Amy Smith'}, 'https://site', 'Mini Rock Rumble', opens + 1).includes('https://site/#/c/dec/register'));
// Two events opening at the same moment: one email and one alert per person, naming both. Ed is in one already and only hears about the other.
const both = d => ({...dec, regOpenAt: {date: '2026-12-05', time: '14:00'}, ...d}), feb = both({name: 'February', start: '2027-02-06', end: '2027-02-06'}), mar = both({name: 'March', start: '2027-03-13', end: '2027-03-13'});
put('contests/mar', {...mar, ...regFields(mar)}); put('contests/feb', {...feb, ...regFields(feb)}); put('contests/feb/entries/u5', {name: 'Ed Early', email: 'ed@x'});
mails.length = 0; pushes.length = 0; r = await regTick(env, localMs('2026-12-05', '14:05', 'America/Chicago'));
assert.deepEqual(r.announced.map(a => [a.id, a.done]), [['feb', true], ['mar', true]]); assert.ok(db['contests/feb'].regAnnounced && db['contests/mar'].regAnnounced);
const told = mails.filter(m => !m.summary); assert.deepEqual(told.map(m => m.to[0]).sort(), ['amy@x', 'bo@x', 'cy@x', 'ed@x']); assert.equal(told[0].subject, 'Registration is open: February and March');
const htmlOf = who => told.find(m => m.to[0] === who).html; assert.ok(htmlOf('amy@x').includes('/c/feb/register') && htmlOf('amy@x').includes('/c/mar/register')); assert.ok(!htmlOf('ed@x').includes('/c/feb/register') && htmlOf('ed@x').includes('/c/mar/register'));
assert.equal(pushes.length, 3); assert.equal(mails.filter(m => m.summary).length, 1); mails.length = 0; await regTick(env, localMs('2026-12-05', '14:15', 'America/Chicago')); assert.equal(mails.length, 0);
// The day before: one email per person saying when it opens, then nothing when it does open.
const wipe = () => { mails.length = 0; pushes.length = 0; }, T = (d, t) => localMs(d, t, 'America/Chicago'), real = () => mails.filter(m => !m.summary);
const later = d => ({...dec, regOpenAt: {date: '2027-01-09', time: '14:00'}, ...d}), apr = later({name: 'April', start: '2027-04-03', end: '2027-04-03'}), may = later({name: 'May', start: '2027-05-01', end: '2027-05-01'});
put('contests/apr', {...apr, ...regFields(apr)}); put('contests/may', {...may, ...regFields(may)}); wipe();
await regTick(env, T('2027-01-08', '13:55')); assert.equal(mails.length, 0, 'not before the day-before mark');
await regTick(env, T('2027-01-08', '14:00'), {left: 26}); assert.ok(real().length && !db['contests/apr'].regAnnounced, 'a tight run is not finished'); await regTick(env, T('2027-01-08', '14:10'));
assert.equal(new Set(real().map(m => m.to[0])).size, real().length); assert.ok(real().every(m => m.subject === 'Registration opens tomorrow at 2 PM CST: April and May'));
assert.ok(real()[0].html.includes('opens tomorrow at 2 PM CST') && real()[0].html.includes('https://site/#/c/apr"') && !real()[0].html.includes('Register now')); assert.equal(new Set(pushes).size, pushes.length);
assert.equal(db['contests/apr'].regAnnounced, db['contests/apr'].regFrom); wipe();
for (const t of ['14:00', '14:10', '18:00']) await regTick(env, T('2027-01-09', t)); assert.equal(mails.length + pushes.length, 0, 'no second announcement at opening');
// Half sent before the opening, the rest after: still once each, worded for the moment. Unpublished and hand-closed events are left alone.
const jun = later({name: 'June', start: '2027-06-05', end: '2027-06-05'}); put('contests/jun', {...jun, ...regFields(jun)}); put('contests/jul', {...jun, ...regFields(jun), name: 'July', published: false}); put('contests/aug', {...jun, ...regFields(jun), name: 'August', regMode: 'closed'});
put('contests/jun/private/announce', {from: db['contests/jun'].regFrom, emailed: ['u1'], pushed: ['u1'], done: false}); wipe();
await regTick(env, T('2027-01-09', '09:00')); assert.ok(real().length && real().every(m => m.to[0] !== 'amy@x' && m.subject === 'Registration opens today at 2 PM CST: June')); wipe();
await regTick(env, T('2027-01-09', '14:05')); assert.equal(mails.length, 0);
console.log('regjobs ok');
