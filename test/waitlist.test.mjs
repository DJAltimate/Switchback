import {classUsage, promotions, splitRequest, placeInLine, honestWaits, spots} from '../public/lib/waitlist.js';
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
// Counts someone made up are read as counts the app could have saved.
assert.deepEqual([100000, -9, '2', 'x', 1.7, null].map(spots), [42, 0, 2, 0, 1, 0]);
assert.equal(classUsage([E('a', {k1: -50}), E('b', {k1: 1})], classes).k1.used, 1, 'a negative count opens no spots');
// Places in line: the server's times, not the phone's.
const at = 1.8e12, saved = () => at, W = (id, ts, x) => ({id, counts: {}, wait: {k1: {n: 1, ts}}, ...x}), before = {k1: {line: [{id: 'first', n: 1, ts: at - 9e6}]}};
const line = l => classUsage(honestWaits(l, before, saved), classes).k1.line.map(w => [w.id, w.ts]);
assert.deepEqual(line([W('early', 1), W('first', at - 9e6), W('slow', at - 36e5)]), [['first', at - 9e6], ['early', at], ['slow', at]], 'a made-up time or a slow clock doesn\u2019t jump the line');
assert.deepEqual(line([W('first', 5)]), [['first', at - 9e6]], 'someone already in line keeps the time the server knew');
assert.deepEqual(line([W('new', at - 4000)]), [['new', at - 4000]], 'an honest clock is left alone');
assert.deepEqual(line([W('asked', at - 9e8, {fromRequest: at - 9e8})]), [['asked', at - 9e8]], 'someone who asked before registration opened keeps that time');
const l0 = [W('x', 1)]; assert.deepEqual(honestWaits(l0, undefined, saved), l0, 'no line published yet: nothing to compare with');
console.log('waitlist ok');
