// A checked-in driver changing their own registration is flagged for the check-in desk.
import {regChange} from '../public/lib/youth.js';
import assert from 'node:assert/strict';
const classes = [{id: 'k0', name: 'Box Stock'}, {id: 'k2', name: '1/24'}];
const before = {id: 'p', name: 'Pat Parker', present: true, ts: 1, adult: true, young: 0, self: {k0: 1}, kidCounts: {}, counts: {k0: 1}};
// Adds two youth drivers after check-in
const after = {...before, ts: 2, young: 2, kidConsent: true, kidNames: ['Zed', 'Ivy'], kidCounts: {k0: [1, 0], k2: [0, 1]}, counts: {k0: 2, k2: 1}};
let ch = regChange(before, after, classes);
assert.deepEqual(ch.added.map(x => x.label), ['Zed, Box Stock', 'Ivy, 1/24']);
assert.deepEqual(ch.removed, []);
// Dropping a class
ch = regChange(after, {...after, ts: 3, kidCounts: {k0: [1, 0]}, counts: {k0: 2}}, classes);
assert.deepEqual(ch.removed.map(x => x.label), ['Ivy, 1/24']); assert.deepEqual(ch.added, []);
// Not flagged: not checked in yet, a desk edit (no new ts), a save that changes no entries, a withdrawal
assert.equal(regChange({...before, present: false}, {...after, present: false}, classes), null);
assert.equal(regChange(before, {...after, ts: 1}, classes), null);
assert.equal(regChange(before, {...before, ts: 5, carNumber: '12'}, classes), null);
assert.equal(regChange(before, {...after, withdrawn: true}, classes), null);
assert.equal(regChange(undefined, after, classes), null);
console.log('regchange ok');
