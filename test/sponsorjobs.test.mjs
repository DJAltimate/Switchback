import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {sponsorTick, daysUntil, localDate} from '../src/sponsorjobs.js';
const S = crypto.subtle, db = {}, mails = [];
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, updateTime: 't', fields: toFS(d).mapValue.fields});
const val = x => 'stringValue' in x ? x.stringValue : 'integerValue' in x ? Number(x.integerValue) : 'doubleValue' in x ? x.doubleValue : 'booleanValue' in x ? x.booleanValue : 'nullValue' in x ? null : 'arrayValue' in x ? (x.arrayValue.values || []).map(val) : 'mapValue' in x ? Object.fromEntries(Object.entries(x.mapValue.fields || {}).map(([k, v]) => [k, val(v)])) : undefined;
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('oauth2')) return new Response(JSON.stringify({access_token: 'AT', expires_in: 3600}));
  if (url.includes('resend.com')) { mails.push(...JSON.parse(o.body)); return new Response('{}'); }
  if (url.endsWith(':runQuery')) { const cid = JSON.parse(o.body).structuredQuery.where.fieldFilter.value.stringValue;
    return new Response(JSON.stringify(Object.keys(db).filter(k => k.startsWith('members/') && db[k].compId === cid).map(k => ({document: doc(k, db[k])})))); }
  const path = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  if (o.method === 'PATCH') { const f = JSON.parse(o.body).fields; db[path] = {...db[path], ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]))}; return new Response(JSON.stringify(doc(path, db[path]))); }
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = Object.keys(db).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'));
  return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
};
const rsa = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + btoa(String.fromCharCode(...new Uint8Array(await S.exportKey('pkcs8', rsa.privateKey)))) + '\n-----END PRIVATE KEY-----';
const env = {GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p', private_key: pem}), FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'x@y', SITE_URL: 'https://site'};
db['contests/e1'] = {name: 'Jan event', compId: 'mrr', start: '2027-01-09', end: '2027-01-09', tz: 'America/Chicago', classes: [{id: 'k1', name: 'Pro'}]};
db['competitions/mrr'] = {name: 'MRR'};
db['members/mod@x__mrr'] = {email: 'mod@x', compId: 'mrr', role: 'organizer'};
db['competitions/mrr/sponsors/s1'] = {name: 'Print Co'};
db['sponsorAccess/maker@x__mrr'] = {email: 'maker@x', compId: 'mrr', sid: 's1'};
db['contests/e1/prizes/p1'] = {title: 'Trophy', award: {type: 'place', classId: 'k1', place: 1}, sponsorId: 's1', sponsor: 'Print Co', make: {needed: true, by: '2027-01-08', status: 'todo'}};
db['contests/e1/prizes/p2'] = {title: 'Code', award: {type: 'special', title: 'Hard luck'}, sponsorId: 's1', make: {needed: true, by: '2027-01-08', status: 'made'}};
db['contests/e1/prizes/p3'] = {title: 'No make', sponsorId: 's1', make: {needed: false}};
const at = d => Date.parse(d + 'T15:00:00Z');   // 9 am Central
assert.equal(daysUntil('2027-01-08', '2026-12-25'), 14); assert.equal(localDate(Date.parse('2027-01-01T03:00:00Z'), 'America/Chicago'), '2026-12-31');
let r = await sponsorTick(env, at('2026-12-24')); assert.equal(mails.length, 0, 'nothing at 15 days');
r = await sponsorTick(env, at('2026-12-25')); assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ['maker@x']); assert.match(mails[0].subject, /in 14 days: Jan event/); assert.ok(mails[0].html.includes('Pro, 1st'));
r = await sponsorTick(env, at('2026-12-25')); assert.equal(mails.length, 1, 'no repeat the same day');
r = await sponsorTick(env, at('2027-01-01')); assert.equal(mails.length, 2); assert.match(mails[1].subject, /in 7 days/);
r = await sponsorTick(env, at('2027-01-07')); assert.equal(mails.length, 4, 'sponsor + organizer the day before'); assert.deepEqual(mails[3].to, ['mod@x']); assert.ok(mails[3].html.includes('Trophy') && !mails[3].html.includes('Code'));
db['contests/e1/prizes/p1'].make.status = 'delivered'; db['contests/e1/prizes/p1'].make.reminded = {};
r = await sponsorTick(env, at('2027-01-07')); assert.equal(mails.length, 4, 'done prizes get no reminders');
console.log('sponsorjobs ok');
