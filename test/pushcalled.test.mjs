// /api/push/called: a judge's "Call" sends the driver's "You're up!" alert once, and only for a run that is really called.
import {onPushCalled} from '../src/push.js';
import assert from 'node:assert/strict';
const S = crypto.subtle, b64 = b => Buffer.from(b).toString('base64url');
const vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const env = {VAPID_PUBLIC_KEY: b64(await S.exportKey('raw', vk.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey('jwk', vk.privateKey)).d, FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: '{}'};
const ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
const sub = {endpoint: 'https://push.example/abc', keys: {p256dh: b64(await S.exportKey('raw', ua.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16)))}};
const tok = uid => 'x.' + b64(JSON.stringify({user_id: uid})) + '.y';

function setup({judge = true, seat = null, state = 'called', upSent = 0, kid = null, liveWins} = {}) {
  const docs = {
    'contests/c1': {courses: [{id: 'k1', name: 'Course 1'}], ...(liveWins !== undefined ? {liveWins} : {})},
    'contests/c1/runs/r1': {state, upSent, kid, uid: 'drv', display: kid === null ? 'Taylor M.' : 'Zed (Taylor M.)', courseId: 'k1', _updateTime: 't1'},
    'contests/c1/push/drv': {subs: {a: sub}},
    'contests/c1/seats/k1': seat || {}
  };
  const log = {patched: [], pushed: []};
  const fs = {hasSA: () => true, getDoc: async (e, p) => docs[p] ? {...docs[p]} : null, patchDoc: async (e, p, d, o) => { log.patched.push([p, d, o]); }};
  globalThis.fetch = async (url, opt = {}) => {
    if (String(url).includes('/judges/')) return new Response('{}', {status: judge ? 200 : 404});
    log.pushed.push({url, body: opt.body}); return new Response('', {status: 201});
  };
  return {fs, log};
}
const call = (fs, body) => onPushCalled({request: new Request('https://site.test/api/push/called', {method: 'POST', body: JSON.stringify(body)}), env}, fs);
const body = {cid: 'c1', idToken: tok('j1'), runId: 'r1'};

// A judge calls: one alert goes to the driver's phone, and the run is marked so nobody sends it again.
{ const {fs, log} = setup(); const r = await call(fs, body); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.sent, 1); assert.equal(log.pushed.length, 1); assert.equal(log.pushed[0].url, sub.endpoint);
  assert.equal(log.patched[0][0], 'contests/c1/runs/r1'); assert.ok(log.patched[0][1].upSent > 0); assert.equal(log.patched[0][2].updateTime, 't1'); }
// Already sent: nothing more.
{ const {fs, log} = setup({upSent: 123}); const j = await (await call(fs, body)).json(); assert.equal(j.already, true); assert.equal(log.pushed.length, 0); }
// Not called (e.g. already running): refused.
{ const {fs, log} = setup({state: 'running'}); const r = await call(fs, body); assert.equal(r.status, 409); assert.equal(log.pushed.length, 0); }
// Not a judge and not in a seat: refused.
{ const {fs, log} = setup({judge: false}); const r = await call(fs, body); assert.equal(r.status, 403); assert.equal(log.pushed.length, 0); }
// Not a judge record, but sitting as lead judge on this course (an organizer judging): allowed.
{ const {fs, log} = setup({judge: false, seat: {lead: {uid: 'j1'}}}); const j = await (await call(fs, body)).json(); assert.equal(j.sent, 1); }
// Bad requests.
{ const {fs} = setup(); assert.equal((await call(fs, {cid: 'c1', idToken: tok('j1')})).status, 400); assert.equal((await call(fs, {...body, idToken: 'junk'})).status, 401); }
// The alert text is checked through the shared wording helpers (the pushed body itself is encrypted).
import {upAlert, soonAlert, runKid} from '../public/lib/youth.js';
assert.deepEqual(upAlert({display: 'Taylor M.', kid: null}, 'Course 1'), {title: 'You\u2019re up!', body: 'Taylor M.: go to Course 1 now.'});
assert.deepEqual(upAlert({display: 'Zed (Taylor M.)', kid: 0}, 'Standard Tile'), {title: 'Zed is up!', body: 'Your youth driver Zed is up on Standard Tile. Bring them to the line now.'});
assert.equal(runKid({display: 'Youth Driver 2 (Taylor M.)', kid: 1}), 'Youth Driver 2');
assert.equal(runKid({display: 'Taylor M.'}), '');
assert.equal(soonAlert({display: 'Zed (Taylor M.)', kid: 0}, 0, 'C1').title, 'Zed is next');
assert.equal(soonAlert({display: 'Zed (Taylor M.)', kid: 0}, 2, 'C1').title, 'Zed: 2 runs ahead');
assert.equal(soonAlert({display: 'Taylor M.', kid: null}, 1, 'C1').title, '1 run ahead of you');
// A youth run's alert still goes out through the route.
{ const {fs, log} = setup({kid: 0}); const j = await (await call(fs, body)).json(); assert.equal(j.sent, 1); assert.equal(log.pushed.length, 1); }
// Competition hours: outside the saved windows a judge's call sends nothing and marks nothing.
{ const {fs, log} = setup({liveWins: [Date.now() - 5e6, Date.now() - 4e6]}); const r = await call(fs, body);
  assert.equal(r.status, 403); assert.equal(log.pushed.length, 0); assert.equal(log.patched.length, 0); }
{ const {fs, log} = setup({liveWins: [Date.now() - 5e6, Date.now() + 5e6]}); const j = await (await call(fs, body)).json(); assert.equal(j.sent, 1); }
console.log('pushcalled: all passed');
