import {recapOf, recapReady, isDone, latestResults, listOrder, closeText, eventOver} from '../public/lib/recap.js';
import assert from 'node:assert/strict';

const c = {start: '2027-01-09', end: '2027-01-09', tz: 'America/Chicago', prizeFinal: {a: 5, b: 6},
  courses: [{id: 'c1', name: 'Standard'}, {id: 'c2', name: 'XL'}, {id: 'c3', name: 'Unused'}],
  classes: [{id: 'a', name: 'Stock'}, {id: 'b', name: 'Mod'}, {id: 'z', name: 'Nobody'}],
  scoreButtons: [{id: 'p', label: 'Progress (Gate Cleared)', pts: -3}, {id: 'g', label: 'Gate touch', pts: 10}, {id: 'l', label: 'LAVA!!!', pts: 20}]};
const run = (id, uid, classId, courseId, extra = {}) => ({id, uid, classId, courseId, kid: null, display: uid, carNumber: '7', state: 'done', ...extra});
const sc = (id, classId, total, timeMs, counts = {}) => ({id, runId: id, classId, status: 'final', total, timeMs, counts});
const runs = [run('1', 'amy', 'a', 'c1'), run('2', 'bo', 'a', 'c1'), run('3', 'amy', 'b', 'c2'), run('4', 'amy', 'b', 'c2', {kid: 0, kidId: 'k1', display: 'Mia (Amy)', carNumber: ''})];
const scores = [sc('1', 'a', -12, 60000, {p: 4}), sc('2', 'a', -12, 60400, {p: 5, l: 1}), sc('3', 'b', 5, 9000, {g: 1}), sc('4', 'b', 3, 9000, {l: 2}), {id: '5', runId: 'gone', classId: 'a', status: 'final', total: -99, timeMs: 1}];

const r = recapOf({contest: c, runs, scores});
assert.equal(r.runs, 4); assert.equal(r.drivers, 3, 'a youth driver is their own driver');
assert.deepEqual(r.courses, [{name: 'Standard', runs: 2}, {name: 'XL', runs: 2}]);
assert.deepEqual(r.classes, [{id: 'a', name: 'Stock', winners: [{name: 'amy', num: '7'}]}, {id: 'b', name: 'Mod', winners: [{name: 'Mia (Amy)', num: ''}]}], 'lowest score wins; a class nobody ran is left out');
assert.equal(r.gates, 9, 'gate touches are not cleared gates'); assert.equal(r.lava, 3);
assert.deepEqual(r.close, {pts: 0, ms: 400, cls: 'Stock'}); assert.equal(closeText(r.close), '0.4 s');
assert.equal(r.from, 0); assert.ok(!JSON.stringify(r).includes('undefined'));

// not every class final
assert.equal(recapOf({contest: {...c, prizeFinal: {a: 5}}, runs, scores}), null);
assert.equal(recapOf({contest: c, runs: [], scores: []}), null, 'nothing ran');
// a class somebody entered but hasn't run holds the card until the day is over; no-shows don't
const over = Date.UTC(2027, 0, 10, 6);
assert.equal(eventOver(c), over);
assert.equal(recapOf({contest: c, runs, scores, use: {z: {used: 1}}}).from, over);
assert.equal(recapOf({contest: c, runs: [...runs, run('9', 'cy', 'z', 'c1', {state: 'waiting'})], scores}).from, over);
assert.equal(recapOf({contest: c, runs: [...runs, run('9', 'cy', 'z', 'c1', {state: 'noshow'})], scores, use: {z: {used: 0}}}).from, 0);

// a ruleset without those buttons leaves the numbers out
const plain = recapOf({contest: {...c, scoreButtons: [{id: 'g', label: 'Gate touch', pts: 1}]}, runs, scores});
assert.equal(plain.gates, null); assert.equal(plain.lava, null);
// one driver's two trucks aren't a close finish; an exact tie has two winners
assert.equal(recapOf({contest: c, runs: [run('1', 'amy', 'a', 'c1'), run('2', 'amy', 'a', 'c1')], scores}).close, null);
const tie = recapOf({contest: c, runs, scores: [sc('1', 'a', 1, 500), sc('2', 'a', 1, 500)]});
assert.equal(tie.classes[0].winners.length, 2); assert.equal(closeText(tie.close), 'a dead heat');
assert.equal(closeText({pts: 1, ms: null}), '1 point'); assert.equal(closeText({pts: 0, ms: 40}), '0.04 s'); assert.equal(closeText(null), '');

// showing it
const day = Date.UTC(2027, 0, 9, 20), ev = {...c, recap: r};
assert.ok(recapReady(ev, day)); assert.ok(isDone(ev, day), 'done the same afternoon');
assert.ok(!recapReady({...ev, prizeFinal: {a: 5, b: null}}, day), 'reopening a class hides the winners at once');
assert.ok(!recapReady({...ev, recap: {...r, from: over}}, day)); assert.ok(recapReady({...ev, recap: {...r, from: over}}, over));
assert.ok(!isDone(c, day)); assert.ok(isDone(c, over)); assert.ok(!isDone({}, over), 'no dates yet');
const at = (id, start, x = {}) => ({...ev, id, start, end: start, ...x});
const list = [at('jan', '2027-01-09'), at('dec', '2026-12-05'), at('mar', '2027-03-13', {recap: null}), at('feb', '2027-02-06', {recap: null}), {id: 'tba'}];
assert.deepEqual(listOrder(list, over).map(x => x.id), ['tba', 'feb', 'mar', 'jan', 'dec']);
assert.deepEqual(latestResults(list, 6, over).map(x => x.id), ['jan', 'dec']); assert.equal(latestResults(list, 1, over).length, 1);
console.log('recap ok');
