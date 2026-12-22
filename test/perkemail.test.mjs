import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {onPerkEmail, perkEmail} from '../src/perkemail.js';
import {awardLabel} from '../public/lib/resultsmail.js';
const db = {}, mails = [], patches = [];
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, fields: toFS(d).mapValue.fields});
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('resend.com')) { mails.push(JSON.parse(o.body)); return new Response('{}'); }
  const path = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  if (o.method === 'PATCH') { patches.push({path, url}); return new Response('{}'); }
  if (/(entries|perks)/.test(path) && o.headers?.authorization !== 'Bearer STAFF') return new Response('{}', {status: 403});
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = Object.keys(db).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'));
  return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
};
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'x@y'};
db['contests/e'] = {name: 'Jan Rumble'};
db['contests/e/entries/u1'] = {name: 'Amy Smith', email: 'amy@x', present: true};
db['contests/e/entries/u2'] = {name: 'Bo Jones', email: 'bo@x', present: false};
db['contests/e/perks/a'] = {title: '15% off', code: 'MRR<15>', sponsor: 'Shop', expires: '2027-03-01'};
const call = async body => (await onPerkEmail({request: new Request('https://site/api/perk-email', {method: 'POST', body: JSON.stringify(body)}), env})).json();
assert.equal((await call({cid: 'e', uid: 'u1', idToken: 'NOPE'})).error, 'organizers only');
assert.equal((await call({cid: 'e', uid: 'u2', idToken: 'STAFF'})).sent, 0);   // not checked in
let r = await call({cid: 'e', uid: 'u1', idToken: 'STAFF'});
assert.equal(r.sent, 1); assert.equal(mails[0].to[0], 'amy@x'); assert.ok(mails[0].html.includes('MRR&lt;15&gt;')); assert.ok(!mails[0].html.includes('MRR<15>'));
assert.ok(patches[0].url.includes('perkMailed'));
db['contests/e/entries/u1'].perkMailed = 5; assert.equal((await call({cid: 'e', uid: 'u1', idToken: 'STAFF'})).sent, 0);   // once only
assert.ok(perkEmail({name: 'X'}, {name: 'A B'}, [{title: 't', code: 'c'}], 'https://s').includes('a discount code'));
assert.equal(awardLabel({}, {award: {type: 'bis', scale: '1/24'}}), 'Best in Show (1/24)');
assert.equal(awardLabel({}, {award: {type: 'raffle'}}), 'a raffle prize');
console.log('perkemail ok');
