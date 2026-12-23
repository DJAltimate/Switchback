// Class limits when several people register at the same moment: only the limit's worth stay in, the rest wait in line,
// and nobody who was in before loses a spot. Runs the Worker's code against a small stand-in for the database.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {syncContest, onRegSync} from '../src/jobs.js';
import {fromFirestore, buildEmail} from '../src/confirm.js';
import {toFS} from '../src/gfs.js';

const {privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048, privateKeyEncoding: {type: 'pkcs8', format: 'pem'}, publicKeyEncoding: {type: 'spki', format: 'pem'}});
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'x', MAIL_FROM: 'a@b.c', GOOGLE_SA_KEY: JSON.stringify({client_email: 's@x', private_key: privateKey})};
let docs = {}, tick = 0, mails = [];
const put = (p, d) => { docs[p] = {d, t: new Date(1.8e12 + ++tick * 1000).toISOString()}; };
const out = p => ({name: 'projects/p/databases/(default)/documents/' + p, updateTime: docs[p].t, ...toFS(docs[p].d).mapValue});
globalThis.fetch = async (u, o = {}) => {
  await new Promise(r => setTimeout(r, Math.random() * 4)); u = new URL(u);
  if (u.host === 'oauth2.googleapis.com') return Response.json({access_token: 'sa', expires_in: 3600});
  if (u.host === 'api.resend.com') { mails.push(JSON.parse(o.body)); return Response.json({}); }
  const p = decodeURIComponent(u.pathname.split('/documents/')[1]);
  if (o.method === 'PATCH') { const want = u.searchParams.get('currentDocument.updateTime'); if (want && docs[p]?.t !== want) return new Response('FAILED_PRECONDITION', {status: 400});
    put(p, {...docs[p]?.d, ...fromFirestore(JSON.parse(o.body))}); return Response.json(out(p)); }
  if (p.split('/').length % 2) return Response.json({documents: Object.keys(docs).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(out)});
  if (o.headers?.authorization === 'Bearer stranger') return new Response('no', {status: 403});
  return docs[p] ? Response.json(out(p)) : new Response('', {status: 404});
};
const entry = (id, counts, x = {}) => put(`contests/c/entries/${id}`, {uid: id, name: id, counts, wait: {}, present: false, ...x}), at = id => docs[`contests/c/entries/${id}`].d;
const start = limit => { docs = {}; mails = []; put('contests/c', {name: 'C', classes: [{id: 'k', name: 'Stock', limit}, {id: 'open', name: 'Open'}]}); };
const used = () => Object.keys(docs).filter(p => p.includes('/entries/')).reduce((n, p) => n + (docs[p].d.counts.k || 0), 0);

// Ten people take the last three spots at the same moment, many times over.
for (let round = 0; round < 20; round++) {
  start(5); entry('old1', {k: 1}); entry('old2', {k: 1});
  const ids = Array.from({length: 10}, (_, i) => 'n' + i); ids.forEach(id => entry(id, {k: 1, open: 1}, {gain: {k: 1, open: 1}}));
  await Promise.all(ids.map(uid => syncContest(env, 'c', 'https://x', [], uid)));
  assert.equal(used(), 5, 'exactly the limit is in');
  assert.ok(at('old1').counts.k === 1 && at('old2').counts.k === 1, 'nobody who was in before loses a spot');
  assert.equal(mails.filter(m => /opened up/.test(m.html || '')).length, 0, 'nobody is told to wait and then let in a moment later');
  ids.forEach(id => { const e = at(id); assert.equal((e.counts.k || 0) + (e.wait.k?.n || 0), 1, 'everyone is in or in line, never both or neither'); assert.equal(e.counts.open, 1, 'classes without a limit are left alone'); });
}
// On its own: told what happened, and no "a spot opened" email for the person still registering.
start(2); entry('a', {k: 1}); entry('b', {k: 2}, {gain: {k: 2}}); let r = await syncContest(env, 'c', 'https://x', [], 'b');
assert.equal(r.mine.counts.k, 1); assert.equal(r.mine.wait.k.n, 1); assert.equal(at('b').counts.k, 1); assert.equal(at('b').wait.k.n, 1); assert.equal(mails.length, 0);
r = await syncContest(env, 'c', 'https://x', [], 'a'); assert.deepEqual(r.mine, {counts: {k: 1}, wait: {}});
// Moved in by hand over the limit, checked in, or an older copy of the app that doesn't say who: nothing is taken away.
start(1); entry('a', {k: 1}); entry('b', {k: 1}, {gain: {k: 1}}); await syncContest(env, 'c', 'https://x'); assert.equal(used(), 2);
entry('b', {k: 1}, {present: true, gain: {k: 1}}); await syncContest(env, 'c', 'https://x', [], 'b'); assert.equal(used(), 2);
// Only the driver themselves can ask, and only with a sign-in that opens their registration.
const token = uid => `h.${Buffer.from(JSON.stringify({user_id: uid})).toString('base64url')}.s`;
const ask = body => onRegSync({request: new Request('https://x/api/reg-sync', {method: 'POST', body: JSON.stringify({cid: 'c', ...body})}), env}).then(x => x.json());
start(1); entry('a', {k: 1}); entry('b', {k: 1}, {gain: {k: 1}});
assert.equal((await ask({uid: 'b', idToken: token('a')})).mine, undefined); assert.equal((await ask({uid: 'b', idToken: 'stranger'})).mine, undefined); assert.equal(used(), 2);
assert.equal((await ask({uid: 'b', idToken: token('b')})).mine.wait.k.n, 1); assert.equal(used(), 1);

// The confirmation email says which classes are waitlisted.
const c = {name: 'Feb', classes: [{id: 'k', name: 'Stock', feeAdult: 10, feeYoung: 5}, {id: 'm', name: 'Mod', feeAdult: 10, feeYoung: 5}]};
let h = buildEmail(c, {name: 'Pat Lee', counts: {m: 1}, wait: {k: {n: 1}}}); assert.ok(h.includes('registered for Feb') && h.includes('<b>Waitlist:</b> Stock is full'));
h = buildEmail(c, {name: 'Pat Lee', counts: {}, wait: {k: {n: 1}}}); assert.ok(h.includes('on the waitlist for Feb') && !h.includes('Your classes'));
h = buildEmail(c, {name: 'Pat Lee', counts: {k: 1}, wait: {}}); assert.ok(h.includes('registered for Feb') && !h.includes('Waitlist'));
// "Someone moved in" emails go out only for a sign-in that can open that registration; strangers can't use up the day's emails.
start(5); entry('pat', {k: 1}); put('contests/c/contacts/pat', {email: 'pat@example.com'});
const askMoved = idToken => onRegSync({env, request: new Request('https://s/api/reg-sync', {method: 'POST', body: JSON.stringify({cid: 'c', idToken, moved: [{entryId: 'pat', classId: 'k'}]})})}).then(r => r.json());
assert.equal((await askMoved(undefined)).moved, 0); assert.equal((await askMoved('stranger')).moved, 0); assert.equal(mails.length, 0, 'nobody is emailed for a stranger');
assert.equal((await askMoved('organizer')).moved, 1); assert.ok(mails.some(m => String(m.to).includes('pat@example.com')), 'the organizer moving someone in still emails them');
console.log('takespots ok');
