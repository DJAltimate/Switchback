import assert from 'node:assert/strict';
import {upcoming, pickNext, entered, whenText, status} from '../public/lib/nextevent.js';
const c = (id, start, x = {}) => ({id, start, end: start, published: true, tz: 'America/Chicago', classes: [{id: 'a', name: 'A', feeAdult: 10, feeYoung: 5}, {id: 'b', name: 'B', feeAdult: 10, feeYoung: 5}], ...x});
// 11 PM on January 9 in Chicago is already January 10 in UTC: the event is still today there.
const night = Date.parse('2027-01-10T05:00:00Z'), jan = c('jan', '2027-01-09'), feb = c('feb', '2027-02-06');
assert.deepEqual(upcoming([feb, jan, c('old', '2027-01-08'), c('draft', '2027-01-20', {published: false}), c('none', '')], night).map(x => x.id), ['jan', 'feb']);
assert.equal(whenText(jan, night), 'Today'); assert.equal(whenText(feb, night), 'In 28 days'); assert.equal(whenText(jan, night - 86400000), 'Tomorrow');
const e = {id: 'u', adult: true, self: {a: 1, b: 1}, counts: {a: 1, b: 1}};
assert(entered(e)); assert(!entered({...e, withdrawn: true})); assert(!entered({counts: {a: 0}})); assert(entered({counts: {}, wait: {a: {n: 1}}})); assert(!entered(null));
assert.equal(pickNext([{c: jan, e: null}, {c: feb, e}]).c, feb); assert(pickNext([{c: jan, failed: true}, {c: feb, e}]).retry); assert.deepEqual(pickNext([]), {});
const owed = (x, runs = []) => status(jan, {...e, ...x}, runs).owed, run = (k, x) => ({id: `u_${k}_0`, uid: 'u', classId: k, k: 0, kid: null, ...x});
assert.equal(owed({}), 20); assert.equal(owed({adult: false}), 10); assert.equal(owed({free: 1}), 10); assert.equal(owed({free: 2}), 0);
assert.equal(owed({}, [run('a', {paid: true})]), 10); assert.equal(owed({payments: [{amount: 15}]}), 5); assert.equal(owed({payments: [{amount: 25}]}), 0);
assert.equal(owed({self: {a: 1}, kidCounts: {a: [1]}, counts: {a: 2}, young: 1}), 15, 'a parent and a youth driver');
assert.deepEqual(status(jan, {...e, counts: {a: 2}, self: {a: 2}, wait: {b: {n: 1}}}, []).classes, ['A \u00d72']);
const st = (x, r) => status(jan, {...e, ...x}, r);
assert(st({present: true}, [run('a', {tech: true}), run('b', {})]).needsTech); assert(!st({}, []).needsTech); assert(!st({}, []).done);
assert(st({present: true}, [run('a', {state: 'done', tech: true}), run('b', {state: 'noshow', tech: true})]).done);
console.log('nextevent ok');
