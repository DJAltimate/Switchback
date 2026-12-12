import {classUsage, promotions, splitRequest, placeInLine} from '../public/lib/waitlist.js';
import assert from 'node:assert/strict';
const classes = [{id: 'k1', limit: 3}, {id: 'k2'}];
const E = (id, counts, wait = {}) => ({id, counts, wait});
let es = [E('a', {k1: 2}), E('b', {k1: 1, k2: 1}), E('c', {}, {k1: {n: 1, ts: 5}}), E('d', {}, {k1: {n: 2, ts: 3}})];
const u = classUsage(es, classes);
assert.equal(u.k1.used, 3); assert.equal(u.k1.waiting, 3); assert.deepEqual(u.k1.line.map(w => w.id), ['d', 'c']);
assert.equal(placeInLine(u, 'k1', 'c'), 2);
assert.deepEqual(promotions(es, classes), [], 'full: nobody moves');
es[0].counts.k1 = 0;   // a backs out of both spots
assert.deepEqual(promotions(es, classes), [{entryId: 'd', classId: 'k1', n: 2}], 'first in line (2 drivers) fits');
es[0].counts.k1 = 1;   // only one spot: d needs 2, so c waits behind d (no skipping)
assert.deepEqual(promotions(es, classes), []);
// New registration: a full class goes to the waitlist; a class with no limit is always in.
const others = classUsage([E('a', {k1: 3})], classes);
assert.deepEqual(splitRequest({k1: 1, k2: 2}, classes, others, {}, 9), {fit: {k2: 2}, wait: {k1: {n: 1, ts: 9}}});
// Someone already waiting keeps their place (their time) when they edit the form.
assert.deepEqual(splitRequest({k1: 1}, classes, others, {k1: {n: 1, ts: 4}}, 9).wait.k1.ts, 4);
// Room, nobody waiting: in.
assert.deepEqual(splitRequest({k1: 1}, classes, classUsage([E('a', {k1: 1})], classes), {}, 9), {fit: {k1: 1}, wait: {}});
// Someone already in with 1 driver adds a second when the class is full: the first keeps the spot, the second waits.
assert.deepEqual(splitRequest({k1: 2}, classes, classUsage([E('a', {k1: 2})], classes), {}, 9, {k1: 1}), {fit: {k1: 1}, wait: {k1: {n: 1, ts: 9}}});
console.log('waitlist ok');
