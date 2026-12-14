import assert from 'node:assert/strict';
import {calEvents, icsText, googleLinks} from '../public/lib/ics.js';
import {toFS} from '../src/gfs.js';
import {onCalendar} from '../src/calendar.js';
import {calAttach} from '../src/confirm.js';
const c = {name: 'Mini Rock Rumble, March', start: '2027-03-06', end: '2027-03-07', tz: 'America/Chicago', dayStart: '09:00', dayEnd: '17:00', location: 'Fast & Fun; Main St', dates: [{label: 'Setup day', date: '2027-03-05'}, {label: 'Practice', date: '2027-03-04'}], calSeq: 2};
let ev = calEvents(c, {uid: 'u1'}, 'e1');
assert.equal(ev.length, 2); assert.equal(ev[0].allDay, false);
assert.equal(new Date(ev[0].startMs).toISOString(), '2027-03-06T15:00:00.000Z');   // 9 AM CST
ev = calEvents(c, {uid: 'u1', setup: true}, 'e1'); assert.equal(ev.length, 3); assert.equal(ev[2].date, '2027-03-05'); assert.ok(ev[2].allDay);
assert.ok(calEvents({...c, dayEnd: ''}, {uid: 'u1'}, 'e1')[0].allDay);
const t = icsText(c, {uid: 'u1', email: 'amy@x', name: 'Amy'}, {cid: 'e1', site: 'https://s', seq: 2, organizer: 'MRR <events@mrr.com>', now: 0});
assert.ok(t.includes('METHOD:REQUEST')); assert.ok(t.includes('DTSTART:20270306T150000Z')); assert.ok(t.includes('SEQUENCE:2'));
assert.ok(t.includes('LOCATION:Fast & Fun\\; Main St')); assert.ok(t.includes('mailto:events@mrr.com')); assert.ok(t.includes('UID:e1-2027-03-06-u1@switchback'));
assert.ok(t.split('\r\n').every(l => l.length <= 75));
assert.ok(icsText(c, {uid: 'u1'}, {cid: 'e1', method: 'CANCEL'}).includes('STATUS:CANCELLED'));
assert.equal(googleLinks(c, {uid: 'u1'}, 'e1').length, 2); assert.ok(googleLinks(c, {uid: 'u1'}, 'e1')[0].url.includes('20270306T150000Z%2F20270306T230000Z'));
assert.deepEqual(calAttach({name: 'x'}, {uid: 'u'}, 'e', '', {}), {});   // no dates yet: no invite
// endpoint
const db = {}, mails = [];
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, fields: toFS(d).mapValue.fields});
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('resend.com')) { mails.push(JSON.parse(o.body)); return new Response('{}'); }
  const path = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  const tok = o.headers?.authorization || '';
  if (/entries/.test(path) && !(tok === 'Bearer STAFF' || (tok.startsWith('Bearer ey') && path.endsWith('/u1')))) return new Response('{}', {status: 403});
  if (db[path]) return new Response(JSON.stringify(doc(path, db[path])));
  const ks = Object.keys(db).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'));
  return new Response(JSON.stringify({documents: ks.map(k => doc(k, db[k]))}));
};
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'MRR <events@mrr.com>'};
db['contests/e1'] = c;
for (let i = 0; i < 40; i++) db['contests/e1/entries/v' + String(i).padStart(2, '0')] = {name: 'D' + i, email: `d${i}@x`};
db['contests/e1/entries/u1'] = {name: 'Amy', email: 'amy@x', withdrawn: true};
const call = async body => (await onCalendar({request: new Request('https://s/api/calendar', {method: 'POST', body: JSON.stringify(body)}), env})).json();
assert.equal((await call({cid: 'e1', idToken: 'NOPE', mode: 'update'})).error, 'organizers only');
let r = await call({cid: 'e1', idToken: 'STAFF', mode: 'update'}); assert.equal(r.sent, 35); assert.equal(r.total, 40); assert.equal(r.next, 35);
r = await call({cid: 'e1', idToken: 'STAFF', mode: 'update', from: 35}); assert.equal(r.sent, 5); assert.equal(r.next, null);
assert.ok(!mails.some(m => m.to[0] === 'amy@x'));   // withdrawn drivers don't get updates
const att = mails[0].attachments[0]; assert.match(att.content_type, /method=REQUEST/); assert.ok(atob(att.content).includes('SEQUENCE:2'));
const tok = 'ey.' + btoa(JSON.stringify({user_id: 'u1'})).replace(/=+$/, '') + '.sig';
mails.length = 0; r = await call({cid: 'e1', idToken: tok, mode: 'cancel'}); assert.equal(r.sent, 1);
assert.equal(mails[0].to[0], 'amy@x'); assert.ok(atob(mails[0].attachments[0].content).includes('METHOD:CANCEL'));
console.log('ics ok');
