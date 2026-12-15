import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {onPrizeNotify, winnerEmail} from '../src/prizenotify.js';
const db = {}, mails = [], patches = [];
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, fields: toFS(d).mapValue.fields});
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('resend.com')) { mails.push(...JSON.parse(o.body)); return new Response('{}'); }
  const path = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  if (o.method === 'PATCH') { patches.push({path, url, auth: o.headers.authorization, body: JSON.parse(o.body)}); return new Response('{}'); }
  const secret = /\/(entries|prizeCodes|push)$/.test(path);
  if (secret && o.headers?.authorization !== 'Bearer STAFF') return new Response('{}', {status: 403});
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = Object.keys(db).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'));
  return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
};
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'x@y'};
db['contests/e'] = {name: 'Jan Rumble', classes: [{id: 'k1', name: 'Pro'}], prizeNotified: {p0: 1}};
db['contests/e/entries/u1'] = {name: 'Amy Smith', email: 'amy@x'}; db['contests/e/entries/u2'] = {name: 'Bo Jones', email: 'bo@x'};
db['contests/e/prizes/p0'] = {title: 'Old', award: {type: 'place', classId: 'k1', place: 3}, winner: {uid: 'u2'}};
db['contests/e/prizes/p1'] = {title: 'Trophy', kind: 'trophy', award: {type: 'place', classId: 'k1', place: 1}, winner: {uid: 'u1'}, handoff: 'pending'};
db['contests/e/prizes/p2'] = {title: '$25 e-gift', kind: 'egift', sponsor: 'Shop', award: {type: 'place', classId: 'k1', place: 1}, winner: {uid: 'u1'}, handoff: 'pending'};
db['contests/e/prizes/p3'] = {title: 'Hat', award: {type: 'place', classId: 'k1', place: 2}, winner: {uid: 'u2'}, handoff: 'ship'};
db['contests/e/prizes/p4'] = {title: 'No winner yet', award: {type: 'place', classId: 'k1', place: 2}};
db['contests/e/prizeCodes/p2'] = {code: 'GIFT-<b>123', terms: 'Online only', expires: '2027-06-30'};
const call = async body => (await onPrizeNotify({request: new Request('https://site/api/prize-notify', {method: 'POST', body: JSON.stringify(body)}), env})).json();
let r = await call({cid: 'e', idToken: 'NOPE', classId: 'k1'}); assert.equal(r.error, 'organizers only');
r = await call({cid: 'e', idToken: 'STAFF', classId: 'k1'});
assert.equal(r.emailed, 2); assert.equal(mails.length, 2);
const amy = mails.find(m => m.to[0] === 'amy@x'), bo = mails.find(m => m.to[0] === 'bo@x');
assert.match(amy.subject, /You won 1st in Pro at Jan Rumble/); assert.ok(amy.html.includes('GIFT-&lt;b&gt;123') && amy.html.includes('Use by 2027-06-30') && amy.html.includes('Online only') && amy.html.includes('Trophy'));
assert.ok(amy.html.includes('prize table')); assert.ok(bo.html.includes('ship it') && !bo.html.includes('Old'), 'already-sent prize p0 not repeated');
assert.equal(patches.length, 1); assert.equal(patches[0].auth, 'Bearer STAFF'); assert.deepEqual(Object.keys(patches[0].body.fields.prizeNotified.mapValue.fields).sort(), ['p1', 'p2', 'p3']);
mails.length = 0; r = await call({cid: 'e', idToken: 'STAFF', special: 'Nope'}); assert.equal(r.winners, 0); assert.equal(mails.length, 0);
console.log('prizenotify ok');
{ // trophy text in the winner email
  const {winnerEmail} = await import('../src/prizenotify.js');
  const c = {id: 'e', name: 'Jan Rumble', start: '2027-01-09', classes: [{id: 'k1', name: 'Pro'}]};
  const p = {id: 'p', title: 'Pro 1st Place Trophy', award: {type: 'place', classId: 'k1', place: 1}, winner: {display: 'Amy Smith'}, engrave: {fields: ['event', 'class', 'place', 'name'], custom: 'MRR 2027'}};
  const html = winnerEmail(c, {name: 'Amy Smith'}, [p], {}, 'https://s');
  if (!html.includes('Trophy reads: <i>MRR 2027 · Jan Rumble · Pro · 1st Place · Amy Smith</i>')) throw new Error('trophy text missing: ' + html.slice(0, 600));
  console.log('trophy text ok');
}
