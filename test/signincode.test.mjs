import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {toFS} from '../src/gfs.js';
import {onSigninLink, onSigninCode} from '../src/signinlink.js';
const {privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
const env = {FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'r', MAIL_FROM: 'MRR <events@mrr.com>', GOOGLE_SA_KEY: JSON.stringify({client_email: 'sa@p.iam.gserviceaccount.com', private_key: privateKey.export({type: 'pkcs8', format: 'pem'})})};
const db = {}, mails = [], users = [{localId: 'U1', email: 'amy@x.com', emailVerified: false}], verified = [];
const doc = (path, d) => ({name: 'projects/p/databases/(default)/documents/' + path, updateTime: 't', fields: toFS(d).mapValue.fields});
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('oauth2.googleapis.com')) return new Response(JSON.stringify({access_token: 'tok', expires_in: 3600}));
  if (url.includes('resend.com')) { mails.push(JSON.parse(o.body)); return new Response('{}'); }
  if (url.includes('accounts:sendOobCode')) return new Response(JSON.stringify({oobLink: 'https://p.firebaseapp.com/__/auth/action?oobCode=X'}));
  if (url.includes('accounts:lookup')) { const e = JSON.parse(o.body).email[0]; return new Response(JSON.stringify({users: users.filter(u => u.email === e)})); }
  if (url.includes('accounts:update')) { verified.push(JSON.parse(o.body).localId); return new Response('{}'); }
  if (url.endsWith('/projects/p/accounts')) { const b = JSON.parse(o.body); users.push({localId: 'NEW', email: b.email, emailVerified: true}); return new Response(JSON.stringify({localId: 'NEW'})); }
  const path = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]);
  if (o.method === 'PATCH') { const {fromFirestore} = await import('../src/confirm.js'); db[path] = {...(db[path] || {}), ...fromFirestore({fields: JSON.parse(o.body).fields})}; return new Response(JSON.stringify(doc(path, db[path]))); }
  return db[path] ? new Response(JSON.stringify(doc(path, db[path]))) : new Response('{}', {status: 404});
};
const post = (fn, body) => fn({request: new Request('https://events.example.com/api/x', {method: 'POST', body: JSON.stringify(body), headers: {'cf-connecting-ip': '1.2.3.4'}}), env}).then(r => r.json());
let r = await post(onSigninLink, {email: 'amy@x.com', continueUrl: 'https://events.example.com/'});
assert.deepEqual(r, {sent: true, code: true});
const code = /code in the app: (\d{6})/.exec(mails[0].text)[1];
assert.ok(mails[0].subject.includes(code) && mails[0].html.includes(code.slice(0, 3)));
assert.ok(!JSON.stringify(db).includes(code));   // only a hash is kept
assert.match((await post(onSigninCode, {email: 'amy@x.com', code: code === '000000' ? '111111' : '000000'})).error, /doesn.t match/);
r = await post(onSigninCode, {email: 'Amy@x.com', code: code.slice(0, 3) + ' ' + code.slice(3)});
const payload = JSON.parse(Buffer.from(r.token.split('.')[1], 'base64url').toString());
assert.equal(payload.uid, 'U1'); assert.equal(payload.iss, 'sa@p.iam.gserviceaccount.com'); assert.deepEqual(verified, ['U1']);
assert.match((await post(onSigninCode, {email: 'amy@x.com', code})).error, /expired/);   // one use
// a new address gets a new, verified account
db['signinLimits/x'] = {}; mails.length = 0;
await new Promise(res => setTimeout(res, 5));
await post(onSigninLink, {email: 'new@x.com'}); const c2 = /code in the app: (\d{6})/.exec(mails[0].text)[1];
r = await post(onSigninCode, {email: 'new@x.com', code: c2}); assert.equal(JSON.parse(Buffer.from(r.token.split('.')[1], 'base64url').toString()).uid, 'NEW');
// five wrong tries lock the code
await post(onSigninLink, {email: 'bob@x.com'}); for (let i = 0; i < 5; i++) await post(onSigninCode, {email: 'bob@x.com', code: '999999'});
assert.match((await post(onSigninCode, {email: 'bob@x.com', code: '999999'})).error, /Too many/);
console.log('signincode ok');
