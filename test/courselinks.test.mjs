// When a course's Crawlagon link opens, and moving links off older events (public/lib/courselinks.js, src/courselinks.js).
import assert from 'node:assert/strict';
import {toFS} from '../src/gfs.js';
import {fromFirestore} from '../src/confirm.js';
import {linksFrom, linksOpen, pullLinks} from '../public/lib/courselinks.js';
import {courseLinksTick} from '../src/courselinks.js';

const at = iso => Date.parse(iso), jan = {start: '2027-01-09', end: '2027-01-10', tz: 'America/Chicago'};
assert.equal(linksFrom(jan), at('2027-01-09T16:00:00Z'), '10 AM on the first contest day');
assert.equal(linksFrom({...jan, tz: 'America/New_York'}), at('2027-01-09T15:00:00Z'), 'in the event\u2019s time zone');
assert.equal(linksFrom({...jan, courseOpenAt: {date: '', time: '08:30'}}), at('2027-01-09T14:30:00Z'), 'the organizer\u2019s time');
assert.equal(linksFrom({...jan, courseOpenAt: {date: '2027-01-08', time: ''}}), at('2027-01-08T16:00:00Z'), 'the organizer\u2019s date');
assert.equal(linksFrom({dates: [{date: '2026-12-05', label: 'Contest day'}, {date: '2026-12-04', label: 'Setup night'}]}), at('2026-12-05T16:00:00Z'), 'older events');
assert.equal(linksFrom({}), 0); assert.equal(linksOpen({}, Date.now()), false, 'no date: not open');
assert.equal(linksOpen(jan, linksFrom(jan) - 1), false); assert.equal(linksOpen(jan, linksFrom(jan)), true);
assert.deepEqual(pullLinks([{id: 'a', crawlagon: 'L', map: 1}, {id: 'b'}, {id: 'c', crawlagon: ''}]), {links: {a: 'L'}, courses: [{id: 'a', map: 1}, {id: 'b'}, {id: 'c'}]}); assert.deepEqual(pullLinks(undefined), {links: {}, courses: []});

// ---- the server, against a tiny fake Firestore ----
const {privateKey} = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----';
const env = {FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: JSON.stringify({client_email: 'x@y', private_key: pem, token_uri: 'https://oauth2.googleapis.com/token'})};
const db = {}, ver = {}; let clock = 0; const put = (p, d) => { db[p] = structuredClone(d); ver[p] = 't' + ++clock; };
const J = o => new Response(JSON.stringify(o)), pathOf = n => n.split('/documents/')[1];
globalThis.fetch = async (url, o = {}) => {
  url = String(url); if (url.includes('oauth2')) return J({access_token: 'SA', expires_in: 3600});
  if (url.endsWith(':commit')) { const ws = JSON.parse(o.body).writes;
    if (ws.some(w => { const p = pathOf(w.update.name), pre = w.currentDocument; return pre.updateTime ? pre.updateTime !== ver[p] : !!db[p]; })) return new Response('FAILED_PRECONDITION', {status: 400});
    ws.forEach(w => { const p = pathOf(w.update.name), v = fromFirestore(w.update); put(p, {...db[p], ...Object.fromEntries(w.updateMask.fieldPaths.map(k => [k, v[k]]))}); }); return J({}); }
  const p = decodeURIComponent(/documents\/([^?]+)/.exec(url)[1]); return db[p] ? J({name: 'x/documents/' + p, updateTime: ver[p], fields: toFS(db[p]).mapValue.fields}) : new Response('{}', {status: 404});
};
const events = () => Object.keys(db).filter(k => k.split('/').length === 2).map(k => ({id: k.split('/')[1], _updateTime: ver[k], ...structuredClone(db[k])}));
const course = {id: 'c1', name: 'Course 1', map: {line: [0.5, 1], gates: [{x: 1, y: 2.5, kind: 'start'}]}, bonus: [{after: 5, a: 1, b: null}]};
put('contests/jan', {...jan, name: 'Jan', courses: [{...course, crawlagon: 'https://L'}, {id: 'c2', name: 'Course 2'}]}); put('contests/plain', {name: 'Plain', courses: [course]});
assert.deepEqual(await courseLinksTick(env, {left: 1}, events()), [], 'no room in this run');
const stale = events(); put('contests/jan', {...db['contests/jan'], name: 'January'});
assert.deepEqual(await courseLinksTick(env, {left: 9}, stale), [], 'saved meanwhile: left for the next run'); assert.ok(!db['contests/jan/courseLinks/all'] && db['contests/jan'].courses[0].crawlagon);
const budget = {left: 9}; assert.deepEqual(await courseLinksTick(env, budget, events()), ['jan']); assert.equal(budget.left, 7);
assert.deepEqual(db['contests/jan'], {...jan, name: 'January', courses: [course, {id: 'c2', name: 'Course 2'}]}, 'only the link leaves the event');
assert.deepEqual(db['contests/jan/courseLinks/all'], {links: {c1: 'https://L'}, from: linksFrom(jan)});
assert.deepEqual(await courseLinksTick(env, budget, events()), []); assert.equal(budget.left, 7, 'free when there is nothing to move');
put('contests/jan', {...db['contests/jan'], courses: [course, {id: 'c2', name: 'Course 2', crawlagon: 'https://M'}]}); await courseLinksTick(env, budget, events());
assert.deepEqual(db['contests/jan/courseLinks/all'].links, {c1: 'https://L', c2: 'https://M'}, 'an older app saved one again: added to the rest');
console.log('course links ok');
