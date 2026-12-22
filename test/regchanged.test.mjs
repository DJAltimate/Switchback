// /api/reg-changed: runs follow a changed registration, and check-in staff get one phone alert (never an email).
import {onRegChanged} from '../src/regchange.js';
import * as gfs from '../src/gfs.js';
import assert from 'node:assert/strict';
const S = crypto.subtle, b64 = b => Buffer.from(b).toString('base64url');
const vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const env = {VAPID_PUBLIC_KEY: b64(await S.exportKey('raw', vk.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey('jwk', vk.privateKey)).d, FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: '{}', RESEND_API_KEY: 'x', MAIL_FROM: 'a@b.c'};
const ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
const keys = {p256dh: b64(await S.exportKey('raw', ua.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16)))};
const phone = (id, email) => ({email, subs: {a: {endpoint: 'https://push.example/' + id, keys}}});

function setup({entry = {}, liveWins, busy = 0, allowed = 200} = {}) {
  let v = 1; const t = d => ({...d, _updateTime: 't' + v++}), run = (kid, kidId, name, o = {}) => t({uid: 'drv', classId: 's', kid, kidId, display: `${name} (Pat L.)`, state: 'waiting', ...o});
  const docs = {
    'contests/c1': t({compId: 'k', classes: [{id: 's', name: 'Stock'}], ...(liveWins ? {liveWins} : {})}),
    'contests/c1/entries/drv': t({name: 'Pat Lee', adult: true, present: true, young: 2, kidConsent: true, kidNames: ['Zoe', 'Ivy'], kidIds: ['yz', 'yi'], self: {}, kidCounts: {s: [1, 1]}, counts: {s: 2}, ...entry}),
    'contests/c1/runs/drv_s_0': run(0, 'yi', 'Ivy', {state: 'done'}), 'contests/c1/runs/drv_s_1': run(1, 'ys', 'Sam', {paid: true}),
    'contests/c1/push/org': phone('org', 'Org@x.com'), 'contests/c1/push/desk': phone('desk', 'desk@x.com'), 'contests/c1/push/boss': phone('boss', 'boss@x.com'),
    'contests/c1/push/marshal': phone('marshal', 'marshal@x.com'), 'contests/c1/push/late': phone('late', 'late@x.com'), 'contests/c1/push/other': phone('other', 'driver@x.com'), 'contests/c1/push/drv': phone('drv', 'org2@x.com'),
    'admins/boss': t({})
  };
  const team = [{email: 'org@x.com', role: 'organizer'}, {email: 'org2@x.com', role: 'organizer'}, {email: 'desk@x.com', role: 'moderator', perms: ['tech']}, {email: 'marshal@x.com', role: 'moderator', perms: ['calls']}, {email: 'late@x.com', role: 'moderator', perms: ['tech'], events: ['c9']}];
  const log = {pushed: [], commits: 0}, get = p => (docs[p] ? {id: p.split('/').pop(), ...docs[p]} : null);
  const fs = {hasSA: () => true, getDoc: async (e, p) => get(p), teamMembers: async () => team,
    listDocs: async (e, p) => Object.keys(docs).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(get),
    commitDocs: async (e, ops) => { log.commits++; if (busy-- > 0) return false; if (ops.some(o => (docs[o.path]?._updateTime || '') !== o.updateTime)) return false;
      ops.forEach(o => { if (o.del) delete docs[o.path]; else docs[o.path] = t({...docs[o.path], ...o.set}); }); return true; }};
  globalThis.fetch = async url => { if (String(url).includes('/entries/')) return new Response('{}', {status: allowed}); log.pushed.push(String(url)); return new Response('', {status: 201}); };
  return {fs, log, docs};
}
const call = async (fs, body = {cid: 'c1', uid: 'drv', idToken: 'a.b.c'}) => { const r = await onRegChanged({request: new Request('https://site.test/api/reg-changed', {method: 'POST', body: JSON.stringify(body)}), env}, fs); return {status: r.status, ...await r.json()}; };
const to = log => log.pushed.map(u => u.split('/').pop()).sort().join();

// Sam was dropped for Zoe, and Ivy (who already ran) is still in: Sam's waiting run becomes... nobody's, Ivy's is untouched.
{ const {fs, log, docs} = setup(), ivy = JSON.stringify(docs['contests/c1/runs/drv_s_0']), r = await call(fs);
  assert.deepEqual([r.status, r.removed, r.told, r.sent], [200, 1, true, 3]);
  assert.equal(to(log), 'boss,desk,org', 'organizers, the admin and check-in moderators of this event; not other drivers, other moderators or the driver');
  assert.equal(JSON.stringify(docs['contests/c1/runs/drv_s_0']), ivy); assert.equal(docs['contests/c1/runs/drv_s_1'], undefined);
  // Asked again (an organizer's screen saw it too): nothing more is sent or changed.
  const again = await call(fs); assert.deepEqual([again.removed, again.told, log.pushed.length], [0, false, 3]);
  // Another change is told; the first one isn't lost from the message.
  Object.assign(docs['contests/c1/entries/drv'], {self: {s: 1}, counts: {s: 3}}); assert.equal((await call(fs)).told, true); }
// Someone else saved first: it looks again before changing anything.
{ const {fs, log} = setup({busy: 1}), r = await call(fs); assert.deepEqual([r.removed, log.commits, log.pushed.length], [1, 2, 3]); }
{ const {fs, log, docs} = setup({busy: 9}), r = await call(fs); assert.ok(r.error); assert.equal(log.pushed.length, 0); assert.ok(docs['contests/c1/runs/drv_s_1']); }
// Outside competition hours, or before check-in: the runs are put right, but no phone buzzes.
{ const {fs, log} = setup({liveWins: [1, 2]}), r = await call(fs); assert.deepEqual([r.removed, r.told, log.pushed.length], [1, false, 0]); }
{ const {fs, log} = setup({entry: {present: false}}), r = await call(fs); assert.deepEqual([r.removed, r.told, log.pushed.length], [1, false, 0]); }
// Withdrew during the contest: told once.
{ const {fs, log, docs} = setup({entry: {present: false, withdrawn: true, counts: {}}}), r = await call(fs); assert.deepEqual([r.removed, r.told], [1, true]); assert.ok(docs['contests/c1/runs/drv_s_0']); await call(fs); assert.equal(log.pushed.length, 3); }
// Only the driver and the event's team can ask.
{ const {fs, log, docs} = setup({allowed: 403}); assert.equal((await call(fs)).status, 403); assert.ok(docs['contests/c1/runs/drv_s_1']); assert.equal(log.pushed.length, 0); }
{ const {fs} = setup(); assert.equal((await call(fs, {cid: 'c1', uid: 'a/b', idToken: 'x'})).status, 400); }

// What commitDocs sends to Firestore: all in one, each only if unchanged.
{ const pair = await S.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
  const E = {...env, GOOGLE_SA_KEY: JSON.stringify({client_email: 'x', private_key: '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await S.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----'})};
  let sent, reply = new Response('{}'); globalThis.fetch = async (url, o) => { if (String(url).includes('oauth2')) return new Response('{"access_token":"t","expires_in":3600}'); sent = {url: String(url), body: JSON.parse(o.body)}; return reply; };
  assert.equal(await gfs.commitDocs(E, [{path: 'a/1', del: true, updateTime: 'T'}, {path: 'a/2', set: {kid: 1}, updateTime: ''}]), true);
  assert.ok(sent.url.endsWith('/documents:commit'));
  const root = 'projects/p/databases/(default)/documents';
  assert.deepEqual(sent.body.writes, [{delete: root + '/a/1', currentDocument: {updateTime: 'T'}}, {update: {name: root + '/a/2', fields: {kid: {integerValue: '1'}}}, updateMask: {fieldPaths: ['kid']}, currentDocument: {exists: false}}]);
  reply = new Response('{"error":{"status":"FAILED_PRECONDITION"}}', {status: 400}); assert.equal(await gfs.commitDocs(E, [{path: 'a/1', del: true, updateTime: 'T'}]), false);
  reply = new Response('{"error":{"status":"PERMISSION_DENIED"}}', {status: 403}); await assert.rejects(gfs.commitDocs(E, [{path: 'a/1', del: true, updateTime: 'T'}])); }
console.log('regchanged ok');
