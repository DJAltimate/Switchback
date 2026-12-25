// Limits hold when many requests arrive at the same moment: sign-in code tries, sign-in emails, confirmation emails.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {fromFirestore} from '../src/confirm.js';
import {toFS} from '../src/gfs.js';
import {onSigninCode, limited, mailLimited, hash} from '../src/signinlink.js';
const {privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048, privateKeyEncoding: {type: 'pkcs8', format: 'pem'}, publicKeyEncoding: {type: 'spki', format: 'pem'}});
const env = {FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: JSON.stringify({client_email: 's@x', private_key: privateKey})};
const docs = {}; let tick = 0, signedIn = 0;
const put = (p, d) => { docs[p] = {d, t: 't' + ++tick}; }, out = p => ({name: 'x/documents/' + p, updateTime: docs[p].t, ...toFS(docs[p].d).mapValue});
globalThis.fetch = async (u, o = {}) => {
  await new Promise(r => setTimeout(r, Math.random() * 3)); u = new URL(u);
  if (u.host === 'oauth2.googleapis.com') return Response.json({access_token: 'sa', expires_in: 3600});
  if (u.host === 'identitytoolkit.googleapis.com') { signedIn++; return Response.json({users: [{localId: 'U', emailVerified: true}]}); }
  const p = decodeURIComponent(u.pathname.split('/documents/')[1]), q = u.searchParams;
  if (o.method === 'PATCH') { if ((q.get('currentDocument.updateTime') && docs[p]?.t !== q.get('currentDocument.updateTime')) || (q.get('currentDocument.exists') === 'false' && docs[p])) return new Response('{"status": "FAILED_PRECONDITION"}', {status: 400});
    put(p, {...docs[p]?.d, ...fromFirestore(JSON.parse(o.body))}); return Response.json(out(p)); }
  return docs[p] ? Response.json(out(p)) : new Response('', {status: 404});
};
const email = 'amy@x.com', key = 'signinCodes/c' + await hash(email), code = c => onSigninCode({request: new Request('https://x/', {method: 'POST', body: JSON.stringify({email, code: c})}), env});
const fresh = async () => put(key, {h: await hash(email + ':424242'), exp: Date.now() + 6e4, tries: 0});

await fresh(); let r = await Promise.all(Array.from({length: 25}, (_, i) => code(String(100000 + i)).then(x => x.json())));
assert.ok(r.filter(x => /doesn.t match/.test(x.error)).length <= 5, 'no more than five tries are checked, however many arrive together');
assert.ok(docs[key].d.tries <= 5); assert.ok(r.every(x => x.error));
await fresh(); r = await Promise.all([1, 2, 3].map(() => code('424242').then(x => x.json()))); assert.equal(r.filter(x => x.token).length, 1, 'a code works once'); assert.equal(signedIn, 1);

r = await Promise.all(Array.from({length: 6}, () => limited(env, 'e1', 1, 6e4))); assert.equal(r.filter(x => !x).length, 1, 'one of six gets through');
r = []; for (let i = 0; i < 12; i++) r.push(await mailLimited(env, 'driver')); assert.equal(r.filter(x => !x).length, 10, 'ten emails an hour for one person');
assert.equal(await mailLimited({}, 'driver'), false, 'without the service account it still sends');
console.log('limits ok');
