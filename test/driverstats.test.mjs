import assert from 'node:assert/strict';
import {truckTitles, classResults, resultChanges, myLines, driversOf, summary, compareTrucks, runReport, penaltyName, stable} from '../public/lib/driverstats.js';
const buttons = [{id: 'prog', label: 'Progress (gate cleared)', pts: -3}, {id: 'gate', label: 'Gate touch', pts: 10}, {id: 'roll', label: 'Rollover', pts: 5}];
const contest = {id: 'e1', name: 'Event 1', classes: [{id: 'a', name: 'SCX24', scale: '1/24'}, {id: 'b', name: 'Other'}], scoreButtons: buttons, timeLimitSec: 480, prizeFinal: {a: 111}};
const run = (id, uid, extra = {}) => ({id, uid, classId: 'a', display: uid, kid: null, carId: 'car-' + id, carName: 'Truck ' + id, ...extra});
const score = (id, total, timeMs, counts = {}, extra = {}) => ({id, runId: id, classId: 'a', status: 'final', total, timeMs, counts, display: id, ...extra});
const runs = [run('r1', 'amy'), run('r2', 'bo'), run('r3', 'cy'), run('r4', 'amy'), run('r5', 'amy', {kid: 0, kidId: 'k1', display: 'Mia (Amy)'}), run('r6', 'dee')];
const scores = [score('r1', -20, 250000, {prog: 10, gate: 1}, {marks: [{b: 'gate', t: 9000}]}), score('r2', -30, 260000, {prog: 10}), score('r3', -10, 200000, {prog: 10, gate: 1, roll: 2}),
  score('r4', 40, 100000, {gate: 4}), score('r5', 180, 90000, {gate: 18}, {pointOut: true}), {...score('r6', 0, 1), status: 'live'}];
const doc = classResults({contest, classId: 'a', runs, scores});
assert.deepEqual(doc.rows.map(r => [r.runId, r.place, r.beat, r.others]), [['r2', 1, 3, 3], ['r1', 2, 2, 3], ['r3', 3, 1, 3], ['r4', 4, 1, 3], ['r5', 5, 0, 3]], 'a second truck of the same driver is not a rival; the live score is left out');
assert.equal(JSON.stringify(doc).includes('undefined'), false); assert.equal(doc.limitMs, 480000); assert.equal(doc.at, 111);
assert.deepEqual(classResults({contest, classId: 'a', runs, scores: [{...scores[0], judges: [{uid: 'j1'}, {uid: 'j2'}]}, {...scores[1], judgeUid: 'j1'}]}).judges, {j1: 2, j2: 1}, 'each judge gets credit for the run');

// saving: only final classes, only when something changed, and gone after a reopen
assert.deepEqual(resultChanges({contest, runs, scores, saved: []}).map(x => x.classId), ['a']);
const saved = {id: 'a', ...JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(doc).reverse())))};
assert.deepEqual(resultChanges({contest, runs, scores, saved: [saved]}), [], 'key order does not matter');
assert.equal(resultChanges({contest, runs, scores: scores.map(s => s.id === 'r1' ? {...s, total: -40} : s), saved: [saved]})[0].doc.rows[0].runId, 'r1', 'a corrected score rewrites it');
assert.deepEqual(resultChanges({contest: {...contest, prizeFinal: {a: null}}, runs, scores, saved: [saved]}), [{classId: 'a', doc: null}]);
assert.equal(stable({b: 1, a: [2, null]}), stable({a: [2, undefined], b: 1}));

// one person's lines: their own and their youth driver's, oldest first; a nickname-only run joins the permanent id
const e0 = {contest: {id: 'e0', name: 'Event 0', countsSeason: false}, date: '2026-12-05', season: 's1', results: [{...doc, rows: [{...doc.rows[4], runId: 'old', driver: 'amy#nick:mia'}]}]};
const lines = myLines([{contest, date: '2026-12-12', season: 's1', results: [doc]}, e0], 'amy');
assert.deepEqual(lines.map(l => [l.cid, l.runId, l.driver, l.fun]), [['e0', 'old', 'amy#kid:k1', true], ['e1', 'r1', 'amy#self', false], ['e1', 'r4', 'amy#self', false], ['e1', 'r5', 'amy#kid:k1', false]]);
assert.deepEqual(driversOf(lines, 'Me').map(d => d.name), ['Me', 'Mia']);

const s = summary(lines.filter(l => l.driver === 'amy#self'));
assert.deepEqual([s.runs, s.events, s.wins, s.podiums, s.beat, s.others, s.finished, s.clean, s.penaltyPts, s.bestPlace, s.avgPlace, s.avgTimeMs], [2, 1, 0, 1, 3, 6, 2, 0, 50, 2, 3, 175000]);
assert.deepEqual(s.penalties, [{name: 'Gate touch', n: 5, pts: 50}]);
assert.equal(summary([]).field, null); assert.equal(summary(lines.filter(l => l.runId === 'r5')).avgTimeMs, null, 'a point-out has no fair drive time');
assert.equal(penaltyName('Gate marker'), 'Gate touch'); assert.equal(penaltyName('Roll-over'), 'Rollover'); assert.equal(penaltyName('LAVA!!!'), 'LAVA!!!');

// what one penalty fewer would have changed
const line = id => lines.find(l => l.runId === id);
let r = runReport(line('r1'), doc.rows);
assert.deepEqual(r.behind, {pts: 10, ms: -10000}); assert.deepEqual(r.whatIf, {label: 'Gate touch', place: 1, onTime: true}, 'level on points with the winner, but faster');
assert.equal(runReport(line('r4'), doc.rows).whatIf, null, 'one fewer still leaves 4th'); assert.equal(runReport(line('r5'), doc.rows).whatIf, null, 'no what-if for a point-out');
r = runReport({...doc.rows[0], buttons}, doc.rows); assert.equal(r.behind, null); assert.deepEqual(r.ahead, {pts: 10, ms: -10000});

// trucks: nothing is better until both have 3 runs; fewer penalties and less time are better
const S = o => ({runs: 4, wins: 1, podiums: 2, finished: 4, field: 0.5, penaltyPerRun: 10, avgTimeMs: 1000, ...o});
assert.ok(compareTrucks(S({runs: 2}), S({field: 0.9})).rows.every(x => !x.better));
const c = Object.fromEntries(compareTrucks(S({field: 0.8, penaltyPerRun: 5}), S({avgTimeMs: 900, runs: 8})).rows.map(x => [x.id, x.better]));
assert.deepEqual(c, {runs: '', wins: 'a', podiums: 'a', field: 'a', pen: 'a', fin: 'a', time: 'b'}, 'wins and podiums go by rate, not count');
// a title goes to the truck its driver ran most in that class over the season's events
const L = (cid, carId, date, driver = 'amy#self', cls = 'SCX24') => ({cid, carId, date, driver, cls, place: 2});
const T = [{scope: 'Winter', cls: 'scx24', driver: 'amy#self', events: ['a', 'b', 'c']}], ran = [L('a', 'x', '1'), L('b', 'y', '2'), L('c', 'y', '3'), L('z', 'x', '4'), L('a', 'x', '1', 'amy#kid:k1'), L('b', 'x', '2', 'amy#self', 'Other')];
assert.equal(truckTitles(T, ran, 'y').length, 1); assert.equal(truckTitles(T, ran, 'x').length, 0); assert.equal(truckTitles(T, ran.slice(0, 2), 'y').length, 1, 'even: the latest used'); assert.equal(truckTitles(T, [], 'x').length, 0);
assert.equal(truckTitles(T, [{...ran[0], place: 1}, ran[1]], 'x').length, 1, 'even: the better finish first');
console.log('driver stats tests passed');
