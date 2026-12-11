import {encryptPayload, vapidAuth, b64u} from '../src/push.js';
import assert from 'node:assert/strict';
const S = crypto.subtle, te = new TextEncoder();
const ecKeys = async (pub, d) => { const P = b64u.dec(pub), x = b64u.enc(P.slice(1, 33)), y = b64u.enc(P.slice(33));
  return {publicKey: await S.importKey('raw', P, {name: 'ECDH', namedCurve: 'P-256'}, true, []), privateKey: await S.importKey('jwk', {kty: 'EC', crv: 'P-256', x, y, d}, {name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits'])}; };

// 1. RFC 8291 Appendix A test vector
const v = {asPub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPub: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'};
const out = await encryptPayload('When I grow up, I want to be a watermelon', v.uaPub, v.auth, b64u.dec(v.salt), await ecKeys(v.asPub, v.asPriv));
const rfcMatch = b64u.enc(out) === v.body;

// 2. Round trip with an independent receiver (the phone's side of RFC 8291)
const ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']), uaPub = new Uint8Array(await S.exportKey('raw', ua.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
const msg = JSON.stringify({title: 'You’re up!', body: 'Taylor M.: go to Course 1 now.'});
const ct = await encryptPayload(msg, b64u.enc(uaPub), b64u.enc(auth));
const H = async (k, d) => new Uint8Array(await S.sign('HMAC', await S.importKey('raw', k, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']), d));
const salt = ct.slice(0, 16), rs = new DataView(ct.buffer).getUint32(16), idlen = ct[20], asPub = ct.slice(21, 21 + idlen), body = ct.slice(21 + idlen);
assert.equal(rs, 4096); assert.equal(idlen, 65);
const shared = new Uint8Array(await S.deriveBits({name: 'ECDH', public: await S.importKey('raw', asPub, {name: 'ECDH', namedCurve: 'P-256'}, false, [])}, ua.privateKey, 256));
const ikm = (await H(await H(auth, shared), new Uint8Array([...te.encode('WebPush: info\0'), ...uaPub, ...asPub, 1]))).slice(0, 32), prk = await H(salt, ikm);
const cek = (await H(prk, new Uint8Array([...te.encode('Content-Encoding: aes128gcm\0'), 1]))).slice(0, 16), nonce = (await H(prk, new Uint8Array([...te.encode('Content-Encoding: nonce\0'), 1]))).slice(0, 12);
const plain = new Uint8Array(await S.decrypt({name: 'AES-GCM', iv: nonce}, await S.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), body));
assert.equal(plain[plain.length - 1], 2);
assert.equal(new TextDecoder().decode(plain.slice(0, -1)), msg);

// 3. VAPID header verifies with the public key
const vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const pub = b64u.enc(await S.exportKey('raw', vk.publicKey)), priv = (await S.exportKey('jwk', vk.privateKey)).d;
const hdr = await vapidAuth('https://web.push.apple.com/abc', pub, priv, 'mailto:a@b.c');
const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(hdr); assert.equal(k, pub);
const [h, p, s] = jwt.split('.'); const claims = JSON.parse(new TextDecoder().decode(b64u.dec(p)));
assert.equal(claims.aud, 'https://web.push.apple.com'); assert.equal(claims.sub, 'mailto:a@b.c');
assert.ok(await S.verify({name: 'ECDSA', hash: 'SHA-256'}, vk.publicKey, b64u.dec(s), te.encode(h + '.' + p)));
console.log('push ok', rfcMatch ? '(RFC 8291 test vector matches)' : '(RFC vector did NOT match)');
if (!rfcMatch) process.exitCode = 1;
