// Phone alerts (Web Push), sent straight from the Worker: no paid service.
//   GET  /api/push/key  -> {key}: the public key phones subscribe with.
//   POST /api/push {cid, idToken, msgs: [{uid, title, body, tag}]} -> sends each message to that person's phones.
// Only an organizer of the contest can send: the phones' addresses (contests/{cid}/push/{uid}) are read with the
// caller's own sign-in, and Firestore's rules only let organizers read them.
// Needs VAPID_PUBLIC_KEY (variable) and VAPID_PRIVATE_KEY (secret); Admin > Bugs > Phone alerts makes a pair.
import {fromFirestore} from './confirm.js';
import {upAlert} from '../public/lib/youth.js';
import {inLiveHours} from '../public/lib/regwindow.js';
import {practiceTitle} from '../public/lib/practice.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const enc = new TextEncoder();
export const b64u = {
  enc: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0))
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }

// RFC 8291 message encryption (aes128gcm), one record.
export async function encryptPayload(payload, p256dh, auth, salt = crypto.getRandomValues(new Uint8Array(16)), asKeys = null) {
  const uaPub = b64u.dec(p256dh), secret = b64u.dec(auth);
  const as = asKeys || await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, as.privateKey, 256));
  const prkKey = await hmac(secret, shared);
  const ikm = (await hmac(prkKey, cat(enc.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])))).slice(0, 32);
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = typeof payload === 'string' ? enc.encode(payload) : payload;
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, key, cat(data, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);   // record size 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// VAPID: a short signed note that says the alert comes from this site.
export async function vapidAuth(endpoint, pub, priv, subject) {
  const P = b64u.dec(pub), aud = new URL(endpoint).origin;
  const jwk = {kty: 'EC', crv: 'P-256', x: b64u.enc(P.slice(1, 33)), y: b64u.enc(P.slice(33, 65)), d: priv, ext: true};
  const key = await crypto.subtle.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const head = b64u.enc(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const body = b64u.enc(enc.encode(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject})));
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u.enc(sig)}, k=${pub}`;
}
export async function sendOne(env, sub, msg) {
  const body = await encryptPayload(JSON.stringify(msg), sub.keys.p256dh, sub.keys.auth);
  const subject = 'mailto:' + (env.ADMIN_EMAIL || env.BUG_EMAIL || 'admin@example.com');
  const r = await fetch(sub.endpoint, {method: 'POST', body, headers: {
    authorization: await vapidAuth(sub.endpoint, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, subject),
    'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '900', urgency: 'high', ...(msg.tag ? {topic: msg.tag.replace(/[^\w-]/g, '').slice(0, 32)} : {})}});
  return r.status;
}

const fsUrl = (env, path) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
// A test alert to the caller's own devices only: the address list is read with their own sign-in, which can only open their own.
export async function onPushTest({request, env}) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json({sent: 0, error: 'Phone alerts are not set up on the server (VAPID keys missing).'}, 503);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken) return json({error: 'bad request'}, 400);
  let uid = ''; try { uid = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch (e) {}
  if (!/^[\w-]{1,128}$/.test(uid)) return json({error: 'bad sign-in'}, 401);
  const r = await fetch(fsUrl(env, `contests/${cid}/push/${uid}`), {headers: {authorization: 'Bearer ' + idToken}});
  if (r.status === 404) return json({sent: 0, error: 'No devices with alerts turned on for you in this event.'}, 404);
  if (!r.ok) return json({sent: 0, error: 'Could not read your alert settings (' + r.status + ').'}, 502);
  const subs = Object.values(fromFirestore(await r.json()).subs || {}).filter(s => s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint));
  if (!subs.length) return json({sent: 0, error: 'No devices with alerts turned on for you in this event.'}, 404);
  const url = `${new URL(request.url).origin}/#/c/${cid}/schedule`, results = [];
  for (const s of subs.slice(0, 10)) {
    let status = 0; try { status = await sendOne(env, s, {title: 'Switchback test alert', body: 'Phone alerts work on this device. You\u2019ll get one when your run order changes, when you\u2019re 2 runs away, and when you\u2019re up.', tag: 'test', url}); } catch (e) { status = -1; }
    results.push({service: new URL(s.endpoint).hostname, status});
  }
  return json({sent: results.filter(x => x.status >= 200 && x.status < 300).length, results});
}
export async function onPushKey({env}) { return json({key: env.VAPID_PUBLIC_KEY || ''}); }
export async function onPushPost({request, env}) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json({sent: 0, reason: 'Phone alerts are not set up (VAPID keys missing).'}, 503);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken} = b || {}, msgs = Array.isArray(b?.msgs) ? b.msgs.slice(0, 60) : [];
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken || !msgs.length) return json({error: 'bad request'}, 400);
  const site = new URL(request.url).origin, url = `${site}/#/c/${cid}/schedule`;
  let sent = 0, failed = 0, denied = 0;
  const byUid = {}; msgs.forEach(m => { if (/^[\w-]{1,128}$/.test(m?.uid || '')) (byUid[m.uid] = byUid[m.uid] || []).push(m); });
  await Promise.all(Object.entries(byUid).map(async ([uid, list]) => {
    const r = await fetch(fsUrl(env, `contests/${cid}/push/${uid}`), {headers: {authorization: 'Bearer ' + idToken}});
    if (r.status === 403 || r.status === 401) { denied++; return; }
    if (!r.ok) return;
    const subs = Object.values(fromFirestore(await r.json()).subs || {}).filter(s => s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint));
    for (const m of list) for (const s of subs.slice(0, 5)) {
      try { const st = await sendOne(env, s, {title: String(m.title || '').slice(0, 80), body: String(m.body || '').slice(0, 200), tag: String(m.tag || '').slice(0, 64), url: m.tab === 'vote' ? `${site}/#/c/${cid}/vote` : url}); if (st >= 200 && st < 300) sent++; else failed++; }
      catch (e) { failed++; }
    }
  }));
  if (denied && !sent) return json({sent, failed, error: 'not an organizer of this event'}, 403);
  return json({sent, failed});
}

// POST /api/push/called {cid, idToken, runId}: the "You're up!" alert for a run a judge just called.
// Judges can't read drivers' phone addresses, so the Worker reads them with the service account, but only when
// the caller is a judge of this contest (or holds a judge seat on the run's course), the run is really 'called'
// right now, it is competition hours (contest liveWins), and nobody has sent its alert yet (run.upSent). The alert text is fixed here, not taken from the caller.
export async function onPushCalled({request, env}, fs) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json({sent: 0, error: 'Phone alerts are not set up (VAPID keys missing).'}, 503);
  if (!fs.hasSA(env)) return json({sent: 0, error: 'Server is missing GOOGLE_SA_KEY.'}, 503);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, runId} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !/^[\w-]{1,128}$/.test(runId || '') || !idToken) return json({error: 'bad request'}, 400);
  let uid = ''; try { uid = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch (e) {}
  if (!/^[\w-]{1,128}$/.test(uid)) return json({error: 'bad sign-in'}, 401);
  // Reading your own judge record with your own sign-in proves who you are: 200 = a judge, 404 = signed in but not one.
  const me = await fetch(fsUrl(env, `contests/${cid}/judges/${uid}`), {headers: {authorization: 'Bearer ' + idToken}});
  if (me.status !== 200 && me.status !== 404) return json({error: 'bad sign-in'}, 401);
  const run = await fs.getDoc(env, `contests/${cid}/runs/${runId}`);
  if (!run) return json({error: 'no such run'}, 404);
  if (me.status === 404) {
    const seat = await fs.getDoc(env, `contests/${cid}/seats/${run.courseId}`);
    if (seat?.lead?.uid !== uid && seat?.second?.uid !== uid) return json({error: 'judges only'}, 403);
  }
  const c = await fs.getDoc(env, `contests/${cid}`);
  if (!inLiveHours(c, Date.now())) return json({sent: 0, error: 'outside competition hours'}, 403);   // Setup: contest days and daily times
  if (run.state !== 'called') return json({sent: 0, error: 'run is not called'}, 409);
  if (run.upSent) return json({sent: 0, already: true});
  if (!run.uid) return json({sent: 0});
  try { await fs.patchDoc(env, `contests/${cid}/runs/${runId}`, {upSent: Date.now()}, {updateTime: run._updateTime}); }   // fails if the run changed meanwhile
  catch (e) { return json({sent: 0, error: 'run changed, try again'}, 409); }
  const push = await fs.getDoc(env, `contests/${cid}/push/${run.uid}`);
  const course = (c?.courses || []).find(x => x.id === run.courseId)?.name || 'the course';
  const subs = Object.values(push?.subs || {}).filter(s => s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint));
  const url = `${new URL(request.url).origin}/#/c/${cid}/schedule`, msg = {...upAlert({...run, display: String(run.display || '').slice(0, 80)}, course), tag: 'run-' + runId, url}; msg.title = practiceTitle(c, msg.title);
  let sent = 0, failed = 0;
  for (const s of subs.slice(0, 5)) { try { const st = await sendOne(env, s, msg); if (st >= 200 && st < 300) sent++; else failed++; } catch (e) { failed++; } }
  return json({sent, failed});
}
