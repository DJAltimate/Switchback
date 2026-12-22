// Drivers' emails kept apart from registrations (public/lib/contacts.js, src/contacts.js), against a tiny fake Firestore.
import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {fromFirestore} from '../src/confirm.js';
import {tidyTick, sweep, listEntries} from '../src/contacts.js';
import {syncContest} from '../src/jobs.js';
import {onPerkEmail} from '../src/perkemail.js';
import {onCalendar} from '../src/calendar.js';
import {onRequestPost} from '../src/confirm.js';
import {onPrizeNotify} from '../src/prizenotify.js';
import {onSponsorUpdate} from '../src/sponsorupdate.js';
import {withEmails, sameMap, splitAnswers, joinAnswers, hasAnswers, emailSpots} from '../public/lib/contacts.js';
import {makeIdentity} from '../public/lib/identity.js';
import {saveWithEmail, publicName, staffName, initContacts} from '../public/contacts.js';

// ---- pure ----
assert.deepEqual(withEmails([{id: 'a', email: 'old@x'}, {id: 'b', email: 'b@x'}, {id: 'c'}], [{id: 'a', email: 'a@x'}]).map(e => e.email), ['a@x', 'b@x', undefined], 'contact first, then an old registration');
const E = [{id: 'z9', name: 'Pat Hall'}, {id: 'b', name: 'Bo'}], J = [{id: 'a1', name: 'PJ'}, {id: 'k', name: 'Kim'}];
const C = [{id: 'z9', email: 'Pat@x.com'}, {id: 'a1', email: 'pat@x.com'}, {id: 'b', email: 'bo@x.com'}, {id: 'k', email: 'kim@x.com'}], same = sameMap(E, J, C);
assert.deepEqual(same, {a1: 'z9', z9: 'z9'}, 'only accounts sharing an email, the registered one first');
assert.ok(!JSON.stringify(same).includes('@'));
for (const id of [makeIdentity({entries: E, judges: J, contacts: C}), makeIdentity({entries: E, judges: J, same})]) {   // with emails, and without
  assert.equal(id.nameOf('a1'), 'Pat Hall'); assert.equal(id.personKey('a1'), 'z9'); assert.ok(id.samePerson('a1', 'z9')); assert.ok(!id.samePerson('k', 'z9')); assert.ok(!id.samePerson('k', 'b'));
}

{ // Form answers: everything typed moves, "have you been before?" stays; putting them together again gives the same registration.
  const e = {id: 'u1', name: 'A', heard: 'YouTube', prev: true, answers: {heard: 'YouTube', prev: 'Yes', qdiet: 'Nuts'}, form: {first: 'A', answers: {heard: 'YouTube', prev: 'Yes', qdiet: 'Nuts'}}};
  const {entry, answers} = splitAnswers(e); assert.deepEqual(entry, {id: 'u1', name: 'A', prev: true, answers: {prev: 'Yes'}, form: {first: 'A', answers: {prev: 'Yes'}}}); assert.deepEqual(answers, {heard: 'YouTube', qdiet: 'Nuts'});
  assert.ok(hasAnswers(e) && !hasAnswers(entry)); const back = joinAnswers(entry, {answers}); assert.deepEqual(back.answers, e.answers); assert.deepEqual(back.form, e.form);
  assert.ok(!hasAnswers({id: 'walk-abcd', heard: 'Walk-in'})); assert.equal(splitAnswers({id: 'walk-abcd', heard: 'Walk-in'}).entry.heard, 'Walk-in'); assert.ok(hasAnswers({id: 'x', heard: 'Friend', prev: false}), 'older registrations'); }
{ let name = 'Pat Hall'; assert.equal(staffName(), 'Organizer'); globalThis.document = {addEventListener() {}}; initContacts({name: () => name}); assert.equal(publicName(), 'Pat H.'); assert.equal(staffName(), 'Pat Hall'); name = ''; assert.equal(publicName(), 'Organizer'); }

// ---- saving from the app ----
{ const calls = [], db = {batch: async o => { calls.push(o); }, set: async (...a) => { calls.push(a); }};
  await saveWithEmail(db, 'e1', 'u', 'u@x', 'contests/e1/entries/u', {name: 'U', email: 'stale@x'});
  assert.deepEqual(calls[0][0], {path: 'contests/e1/entries/u', set: {name: 'U'}}); assert.equal(calls[0][1].path, 'contests/e1/contacts/u'); assert.equal(calls[0][1].fields.email, 'u@x');
  assert.ok(!('answers' in calls[0][1].fields), 'answers it doesn\u2019t mention are kept'); calls.length = 0;
  await saveWithEmail(db, 'e1', 'u', 'u@x', 'contests/e1/entries/u', {name: 'U', answers: {prev: 'No'}}, true); assert.deepEqual(calls[0][1].fields.answers, {}, 'the form clears one');
  db.batch = async () => { throw Object.assign(new Error('no'), {code: 'permission-denied'}); }; calls.length = 0;
  await saveWithEmail(db, 'e1', 'u', 'u@x', 'contests/e1/entries/u', {name: 'U'}); assert.deepEqual(calls[0], ['contests/e1/entries/u', {name: 'U', email: 'u@x'}, false], 'rules not published yet: the old way');
  db.batch = async () => { throw new Error('offline'); }; await assert.rejects(saveWithEmail(db, 'e1', 'u', 'u@x', 'p', {})); }

// ---- the server ----
const db = {}, ver = {}, mails = []; let rules = false, clock = 0, beforeCommit = null;
const put = (p, d) => { db[p] = structuredClone(d); ver[p] = 't' + ++clock; };
const doc = p => ({name: 'projects/p/databases/(default)/documents/' + p, updateTime: ver[p], fields: toFS(db[p]).mapValue.fields}), pathOf = n => n.split('/documents/')[1];
const patch = (p, fields, mask) => { const v = fromFirestore({fields}), d = {...(db[p] || {})}; mask.forEach(k => { if (k in v) d[k] = v[k]; else delete d[k]; }); put(p, d); };
const J200 = o => new Response(JSON.stringify(o)), deny = () => new Response('{}', {status: 403});
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const tok = String(o.headers?.authorization || '').replace('Bearer ', '');
  if (url.includes('oauth2')) return J200({access_token: 'SA', expires_in: 3600});
  if (url.includes('accounts:lookup')) return J200({users: [{localId: 'u1', email: 'amy@x', emailVerified: true}]});
  if (url.includes('resend.com')) { mails.push(...[JSON.parse(o.body)].flat()); return J200({}); }
  if (url.endsWith('rulesVersion/answers')) return new Response('{}', {status: rules ? 404 : 403});
  if (url.endsWith(':commit')) { beforeCommit?.(); beforeCommit = null; const ws = JSON.parse(o.body).writes;
    if (ws.some(w => w.currentDocument && w.currentDocument.updateTime !== ver[pathOf(w.update.name)])) return new Response('{}', {status: 409});
    ws.forEach(w => { const p = pathOf(w.delete || w.update.name); if (w.delete) delete db[p]; else if (w.updateMask) patch(p, w.update.fields, w.updateMask.fieldPaths); else put(p, fromFirestore(w.update)); }); return J200({}); }
  if (url.endsWith(':runQuery')) { const f = JSON.parse(o.body).structuredQuery; return J200(Object.keys(db).filter(k => k.startsWith(f.from[0].collectionId + '/') && db[k][f.where.fieldFilter.field.fieldPath] === f.where.fieldFilter.value.stringValue).map(k => ({document: doc(k)}))); }
  const p = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  if (o.method === 'PATCH') { const at = /currentDocument.updateTime=([^&]+)/.exec(url)?.[1]; if (at && at !== ver[p]) return new Response('{}', {status: 409}); patch(p, JSON.parse(o.body).fields || {}, [...url.matchAll(/updateMask.fieldPaths=([^&]+)/g)].map(m => decodeURIComponent(m[1]))); return J200(doc(p)); }
  // Who may read what, like firestore.rules: SA everything, ORG emails too, DESK (check-in moderator) no emails, a driver their own.
  if (/\/contacts(\/|$)/.test(p) && !['SA', 'ORG'].includes(tok) && !(tok.startsWith('ey') && p.endsWith('/u1'))) return deny();
  if (/\/entries(\/|$)/.test(p) && !['SA', 'ORG', 'DESK'].includes(tok) && !(tok.startsWith('ey') && p.endsWith('/u1'))) return deny();
  if (db[p]) return J200(doc(p));
  if (p.split('/').length % 2 === 0) return new Response('{}', {status: 404});
  return J200({documents: Object.keys(db).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(doc)});
};
const S = crypto.subtle, rsa = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + btoa(String.fromCharCode(...new Uint8Array(await S.exportKey('pkcs8', rsa.privateKey)))) + '\n-----END PRIVATE KEY-----';
const env = {GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p.iam', private_key: pem}), FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', FIREBASE_API_KEY: 'f', MAIL_FROM: 'MRR <x@y>'};
const contests = () => Object.keys(db).filter(k => /^contests\/[^/]+$/.test(k)).map(k => ({id: k.split('/')[1], ...db[k]})), inEntries = () => Object.keys(db).filter(k => /\/(entries|judges)\//.test(k) && db[k].email);

put('members/org@x__mrr', {email: 'org@x', compId: 'mrr', role: 'organizer'});
for (const [id, day] of [['jan', '2027-01-09'], ['feb', '2027-02-06'], ['mar', '2027-03-13']]) {
  put('contests/' + id, {name: id, compId: 'mrr', published: true, start: day, end: day, regMode: 'open', classes: [{id: 'k', name: 'Stock', limit: 1}]});
  put(`contests/${id}/entries/u1`, {name: 'Amy Hall', email: 'amy@x', counts: {k: 1}, present: true, heard: 'YouTube', answers: {prev: 'Yes', heard: 'YouTube', qdiet: 'Nuts'}, form: {adult: 'Yes', answers: {prev: 'Yes', heard: 'YouTube', qdiet: 'Nuts'}}, payments: [{amount: 10}]});
  put(`contests/${id}/entries/walk-abcd`, {name: 'Walk In', email: '', counts: {}});
}
put('contests/jan/judges/g1', {name: 'AH', email: 'Amy@x', pin: '1'});
put('contests/jan/push/u1', {subs: {a: {endpoint: 'https://e'}}, email: 'amy@x'}); put('contests/jan/push/o1', {subs: {}, email: 'org@x'});
put('members/org@x__mrr', {email: 'org@x', compId: 'mrr', role: 'organizer', name: 'Olga Reyes'});
put('contests/jan/scores/r1', {total: 5, editedBy: 'Org@x', history: [{total: 7, by: 'org@x'}, {total: 6, by: 'gone@x'}]}); put('contests/jan/scores/r2', {total: 3});
put('contests/jan/prizes/t', {title: 'Trophy', sponsor: 'Acme', make: {needed: true, by: '2027-01-01', status: 'made', who: 'acme@x', received: {at: 1, by: 'amy@x'}}});
put('contests/jan/prizeCodes/t', {code: 'C', by: 'org@x'}); db['contests/jan'].payTo = {uid: 'o1', name: 'org@x'};
put('seasons/s1', {compId: 'mrr', ties: {'k~1.x': {how: 'runoff', by: 'org@x'}}});
const before = structuredClone(db), publicEmails = () => Object.keys(db).filter(k => /^(seasons\/|contests\/[^/]+(\/(scores|prizes|prizeCodes)\/.*)?$)/.test(k) && JSON.stringify(db[k]).includes('@'));

let r = await tidyTick(env, 1, {left: 42}, contests());
assert.deepEqual(r.done, [], 'waits until the new database rules are published'); assert.deepEqual(db, before);
rules = true; r = await tidyTick(env, 1, {left: 60}, contests());
assert.deepEqual(r.done, ['mar', 'feb', 'jan']); assert.deepEqual(inEntries(), []);
assert.deepEqual(db['contests/jan/entries/u1'], (({email, heard, ...x}) => ({...x, answers: {prev: 'Yes'}, form: {adult: 'Yes', answers: {prev: 'Yes'}}}))(before['contests/jan/entries/u1']), 'nothing else in a registration changes');
assert.deepEqual(db['contests/feb/contacts/u1'].answers, {heard: 'YouTube', qdiet: 'Nuts'}); assert.equal(db['contests/feb/contacts/u1'].email, 'amy@x');
assert.deepEqual(publicEmails(), []); assert.equal(db['contests/jan/scores/r1'].editedBy, 'Olga R.'); assert.deepEqual(db['contests/jan/scores/r1'].history, [{total: 7, by: 'Olga R.'}, {total: 6, by: 'Organizer'}]); assert.deepEqual(db['contests/jan/scores/r2'], {total: 3});
assert.deepEqual(db['contests/jan/prizes/t'].make, {needed: true, by: '2027-01-01', status: 'made', who: 'Acme', received: {at: 1, by: 'Amy H.'}}); assert.equal(db['contests/jan'].payTo.name, 'Olga R.'); assert.deepEqual(db['seasons/s1'].ties['k~1.x'], {how: 'runoff', by: 'Olga R.'}); assert.equal(db['contests/jan/contacts/g1'].email, 'Amy@x'); assert.ok(!db['contests/jan/contacts/walk-abcd']);
assert.deepEqual(db['contests/jan/links/same'].same, {u1: 'u1', g1: 'u1'});
assert.equal(db['contests/jan/push/u1'].email, undefined); assert.ok(db['contests/jan/push/u1'].subs.a); assert.equal(db['contests/jan/push/o1'].email, 'org@x', 'organizers keep theirs for sponsor updates');
r = await tidyTick(env, 2, {left: 42}, contests()); assert.deepEqual(r.done, [], 'not again right away');
{ // Daily until the event is over (an old phone may still save the old way), then never again.
  const T = Date.parse('2027-01-09T20:00:00Z'), D = 864e5; ['jan', 'feb', 'mar'].forEach(id => { db['contests/' + id].tidyAt = T - D; });
  put('contests/jan/scores/r9', {total: 1, editedBy: 'org@x'}); r = await tidyTick(env, T, {left: 60}, contests()); assert.equal(r.done.length, 3); assert.equal(db['contests/jan/scores/r9'].editedBy, 'Olga R.'); assert.equal(db['contests/jan/private/staffEmails'].list.filter(x => x.p.endsWith('r1')).length, 3, 'earlier originals are kept');
  r = await tidyTick(env, T + 30 * D, {left: 60}, contests()); assert.ok(r.done.includes('jan'), 'one last time after it is over');
  r = await tidyTick(env, T + 60 * D, {left: 60}, contests()); assert.ok(!r.done.includes('jan'), 'an event that is over is left alone'); }

// A phone on an old version registers: saved with the email, moved right after. Then the waitlist email still finds its person.
put('contests/feb/entries/u2', {name: 'Bo', email: 'bo@x', counts: {}, wait: {k: {n: 1, ts: 1}}});
await syncContest(env, 'feb', 'https://s'); assert.equal(db['contests/feb/entries/u2'].email, undefined); assert.equal(db['contests/feb/contacts/u2'].email, 'bo@x'); assert.ok(!mails.length);
db['contests/feb/entries/u1'].counts = {}; await syncContest(env, 'feb', 'https://s');
assert.equal(db['contests/feb/entries/u2'].counts.k, 1); assert.deepEqual(mails.map(m => m.to).flat(), ['bo@x']);
// Someone saves their registration at the same moment: nothing is lost, and the next sync moves it.
put('contests/feb/entries/u3', {name: 'Cy', email: 'cy@x', counts: {}}); beforeCommit = () => put('contests/feb/entries/u3', {name: 'Cy New', email: 'cy@x', counts: {}});
await syncContest(env, 'feb', 'https://s'); assert.equal(db['contests/feb/entries/u3'].email, 'cy@x');
await syncContest(env, 'feb', 'https://s'); assert.deepEqual(db['contests/feb/entries/u3'], {name: 'Cy New', counts: {}});
assert.deepEqual((await listEntries(env, 'feb')).filter(e => e.email).map(e => e.email).sort(), ['amy@x', 'bo@x', 'cy@x']);

// ---- emails that must keep arriving ----
const post = (f, path, body) => f({request: new Request('https://s' + path, {method: 'POST', body: JSON.stringify(body)}), env}).then(x => x.json()), tok = 'ey.' + btoa(JSON.stringify({user_id: 'u1', email: 'amy@x'})).replace(/=+$/, '') + '.s';
const to = () => mails.splice(0).flatMap(m => m.to); mails.length = 0;
assert.equal((await post(onRequestPost, '/api/confirm', {contestId: 'jan', idToken: tok, more: ['feb']})).ok, true);
assert.ok(atob(mails[0].attachments[0].content).replace(/\r\n /g, '').includes('mailto:amy@x')); assert.deepEqual(to(), ['amy@x'], 'confirmation');
put('contests/jan/perks/a', {title: '15% off', code: 'X'});
const perk = await post(onPerkEmail, '/api/perk-email', {cid: 'jan', uid: 'u1', idToken: 'DESK'}); assert.equal(perk.sent, 1); assert.ok(!JSON.stringify(perk).includes('@'), 'the moderator never sees the address'); assert.deepEqual(to(), ['amy@x'], 'discount codes');
put('contests/jan/prizes/p1', {title: 'Winch', award: {type: 'place', classId: 'k', place: 1}, winner: {uid: 'u1', display: 'Amy H.'}});
assert.equal((await post(onPrizeNotify, '/api/prize-notify', {cid: 'jan', idToken: 'ORG', classId: 'k'})).emailed, 1); assert.deepEqual(to(), ['amy@x'], 'prize email');
assert.equal((await post(onCalendar, '/api/calendar', {cid: 'jan', idToken: 'ORG', mode: 'update'})).sent, 1); assert.deepEqual(to(), ['amy@x'], 'calendar update');
assert.equal((await post(onCalendar, '/api/calendar', {cid: 'jan', idToken: 'DESK', mode: 'update'})).error, 'organizers only');
db['contests/jan/entries/u1'].withdrawn = true; assert.equal((await post(onCalendar, '/api/calendar', {cid: 'jan', idToken: tok, mode: 'cancel'})).sent, 1); assert.deepEqual(to(), ['amy@x'], 'calendar cancel');

// ---- sponsors: their own update is recognized by account, or by email from an older app ----
{ const now = Date.now(), upd = async make => { put('contests/jan/prizes/s', {title: 'Cup', sponsor: 'Acme', make: {needed: true, status: 'made', at: now, ...make}}); return (await post(onSponsorUpdate, '/api/sponsor-update', {idToken: tok, items: [{cid: 'jan', pid: 's'}]})).logged; };
  assert.equal(await upd({who: 'Amy H.', whoUid: 'u1'}), 1); assert.equal(await upd({who: 'amy@x'}), 1); assert.equal(await upd({who: 'Amy H.', whoUid: 'u2'}), 0); assert.equal(await upd({who: 'other@x'}), 0); mails.length = 0; delete db['contests/jan/prizes/s']; }

// ---- undo ----
db['contests/jan/scores/r1'].editedBy = 'Kim L.';   // edited again since
put('config/emails', {off: true}); r = await tidyTick(env, 3, {left: 60}, contests());
assert.equal(db['contests/jan/scores/r1'].editedBy, 'Kim L.'); assert.equal(db['contests/jan/scores/r1'].history[0].by, 'org@x'); assert.equal(db['contests/jan/prizes/t'].make.who, 'acme@x'); assert.equal(db['contests/jan'].payTo.name, 'org@x'); assert.equal(db['seasons/s1'].ties['k~1.x'].by, 'org@x');
assert.deepEqual(db['contests/mar/entries/u1'].form, before['contests/mar/entries/u1'].form); assert.equal(db['contests/mar/entries/u1'].heard, 'YouTube');
assert.equal(r.back.length, 3); assert.equal(db['contests/mar/entries/u1'].email, 'amy@x'); assert.equal(db['contests/jan/judges/g1'].email, 'Amy@x'); assert.ok(contests().every(c => !c.emailsAt && !c.tidyAt));
await syncContest(env, 'mar', 'https://s'); assert.equal(db['contests/mar/entries/u1'].email, 'amy@x', 'stays back');
put('config/emails', {off: false}); r = await tidyTick(env, 4, {left: 40}, contests()); assert.equal(r.done.length, 2, 'as many as one run may do'); r = await tidyTick(env, 5, {left: 40}, contests()); assert.equal(r.done.length, 1); assert.deepEqual(inEntries(), []);
assert.equal((await sweep(env, {id: 'jan', compId: 'mrr'})).n, 0); assert.deepEqual(publicEmails(), []);
console.log('contacts ok');
