// What the check-in desk changed must survive the driver opening and saving their registration form again.
import assert from 'node:assert/strict';
import {formFrom, deskCar, deskKey} from '../public/lib/deskedits.js';
import {moveEntry, addEntry} from '../public/lib/moveentry.js';
const form = {first: 'Pat', self: {s: 1}, kidCounts: {s: [1]}, kidNames: ['Sam'], carsFor: {s: {s0: 't1', k0_0: 't2'}}, cars: {}};
const e = {self: {s: 1}, kidCounts: {s: [1]}, counts: {s: 2}, adult: true, young: 1, kidConsent: true, kidNames: ['Sam'], carsFor: {s: {s0: {id: 't1', number: '5'}, k0_0: {id: 't2', number: '6'}}}, form};
assert.deepEqual(formFrom(e), form, 'nothing changed at the desk: the form as the driver left it');
assert.equal(deskCar(e, 's', 's0', 't1'), null, 'and trucks come from the garage');
// Moved to another class at the desk, not box stock.
const car = {id: 't1', number: '7', build: 'modified', moved: true}, m = {...e, ...moveEntry(e, 's', 0, 'm', car).entry};
let f = formFrom(m); assert.deepEqual(f.self, {m: 1}); assert.deepEqual(f.kidCounts.s, [1]); assert.equal(f.carsFor.m.s0, 't1'); assert.equal(f.carsFor.s.k0_0, 't2');
assert.equal(deskCar(m, 'm', 's0', 't1').number, '7'); assert.equal(deskCar(m, 'm', 's0', 't9'), null, 'the driver picked another truck since');
assert.equal(deskCar({...m, form: {...form, carsFor: {m: {s0: 't1'}}}}, 'm', 's0', 't1').moved, true, 'still not box stock after the driver saves again');
// A class added, a name fixed, a number typed without a truck.
f = formFrom({...e, ...addEntry(e, 'm', null).entry, kidNames: ['Sammy']}); assert.deepEqual(f.self, {s: 1, m: 1}); assert.deepEqual(f.kidNames, ['Sammy']);
assert.equal(deskCar({carsFor: {s: {s0: {id: '', number: '42'}}}, form}, 's', 's0', '').number, '42');
// A waitlisted class stays as the driver asked for it.
f = formFrom({...e, self: {m: 1}, kidCounts: {}, counts: {m: 1}, wait: {s: {n: 2}}}); assert.deepEqual(f.self, {s: 1, m: 1}); assert.deepEqual(f.kidCounts, {s: [1]});
// Noticing a change while the form is open: the order of fields and unset parts don't matter, real changes do.
assert.equal(deskKey(e), deskKey({...e, carsFor: {s: {k0_0: {number: '6', id: 't2'}, s0: {number: '5', id: 't1'}}}, kidCounts: {s: [1, 0], m: [0]}, present: true}));
assert.notEqual(deskKey(e), deskKey(m)); assert.notEqual(deskKey(e), deskKey({...e, kidNames: ['Sammy']}));
assert.deepEqual(formFrom({name: 'walk-in'}), {}); assert.equal(deskKey(null), '');
console.log('deskedits ok');
