import assert from 'node:assert/strict';
import {okEmail, signinEmail, onSigninLink} from '../src/signinlink.js';
assert.ok(okEmail('a.b+c@mail.co')); assert.ok(!okEmail('nope')); assert.ok(!okEmail('a@b')); assert.ok(!okEmail('<x>@y.com'));
const h = signinEmail('https://x.firebaseapp.com/__/auth/action?mode=signIn&oobCode=A"B', 'https://events.example.com');
assert.ok(h.includes('oobCode=A&quot;B') && h.includes('events.example.com'));
// without the service account or email set up, the page is told to let Firebase send it
const r = await (await onSigninLink({request: new Request('https://s/api/signin-link', {method: 'POST', body: JSON.stringify({email: 'a@b.com'})}), env: {}})).json();
assert.deepEqual(r, {fallback: true});
const bad = await onSigninLink({request: new Request('https://s/api/signin-link', {method: 'POST', body: JSON.stringify({email: 'x'})}), env: {}});
assert.equal(bad.status, 400);
console.log('signinlink ok');
