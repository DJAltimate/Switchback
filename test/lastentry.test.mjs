import {whoFrom, sameClasses, lastWithClasses, splitFields} from '../public/lib/lastentry.js';
import {DEFAULT_FORM} from '../public/forms.js';
import assert from 'node:assert/strict';
const F = DEFAULT_FORM, jan = {id: 'jan', compId: 'mrr', name: 'January', classes: [{id: 'a', compClassId: 'cc-s', name: 'Stock'}, {id: 'b', name: 'Fun'}, {id: 'c', compClassId: 'cc-m', name: 'Modified'}]};
const feb = {id: 'feb', compId: 'mrr', name: 'February', classes: [{id: 'z', compClassId: 'cc-s', name: 'Box Stock'}, {id: 'y', compClassId: 'cc-m', name: 'Modified'}]};
const e = {name: 'Pat Lee', ts: 5, adult: true, young: 2, kidConsent: true, kidNames: ['Sam', 'Mia'], answers: {heard: 'YouTube', prev: 'No'}, self: {a: 1}, kidCounts: {a: [0, 1], c: [1, 0]}, counts: {a: 2, b: 1}, wait: {c: {n: 1, ts: 1}}, carsFor: {a: {s0: {id: 't1'}, k1_0: {id: 'gone'}}}, form: {first: 'Pat', last: 'Lee'}};
const hist = [{contest: jan, entry: e}, {contest: {id: 'o', compId: 'x', classes: []}, entry: {name: 'Old Name', ts: 1, adult: false, counts: {}, answers: {heard: 'Other'}}}];
assert.deepEqual(splitFields(F).once.map(f => f.id), ['heard', 'prev']);
assert.deepEqual(whoFrom(hist, feb, F), {first: 'Pat', last: 'Lee', adult: 'Yes, 18 or older', answers: {heard: 'YouTube', prev: 'No'}, parent: true, young: 2, kidConsent: true, kidNames: ['Sam', 'Mia']});
assert.equal(whoFrom([{contest: jan, entry: {...e, present: true}}], feb, F).answers.prev, 'Yes', 'checked in once: they have been to one');
assert.deepEqual(whoFrom(hist, {...feb, compId: 'new'}, F).answers, {}, 'another competition asks again');
assert.equal(whoFrom(hist, feb, {...F, askYoung: false}).parent, undefined); assert.equal(whoFrom([], feb, F), null);
// 17 or younger is asked every time. An older entry without a saved form still gives the name and answers.
const old = whoFrom([{contest: jan, entry: {name: 'Riley Van Young', ts: 1, adult: false, heard: 'Other', prev: true, counts: {}}}], feb, F); assert.deepEqual(old, {first: 'Riley', last: 'Van Young', adult: '', answers: {heard: 'Other', prev: 'Yes'}});
// Same classes: matched by the competition's class, waitlisted ones too, trucks still in the garage only.
let s = sameClasses(hist[0], feb, {cars: [{id: 't1'}], young: 2, kidNames: ['Sam', 'Mia']});
assert.deepEqual(s, {self: {z: 1}, kidCounts: {z: [0, 1], y: [1, 0]}, carsFor: {z: {s0: 't1'}}, missing: ['Fun']});
s = sameClasses(hist[0], feb, {young: 1, kidNames: ['Mia']}); assert.deepEqual(s.kidCounts, {z: [1]}, 'youth drivers follow their nickname; Sam isn\u2019t coming');
s = sameClasses({contest: jan, entry: {name: 'W', adult: true, counts: {a: 1}}}, feb); assert.deepEqual([s.self, s.kidCounts], [{z: 1}, {}], 'older entries with only counts');
assert.equal(lastWithClasses(hist, feb).contest.id, 'jan'); assert.equal(lastWithClasses([hist[1]], feb), null);
console.log('lastentry ok');
