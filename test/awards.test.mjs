import assert from 'node:assert/strict';
import {seasonAwards, announced, stillRight, AWARDS} from '../public/lib/awards.js';
const B = [{id: 'g', label: 'Gate touch', pts: 10}];
// rows: [uid, gate touches, extra]; fewer touches is a better place
const ev = (n, rows, status = 'final') => ({id: 'e' + n, classes: [{id: 'k', name: 'Mod'}], scoreButtons: B,
  runs: rows.map(([u], i) => ({id: 'r' + i, uid: u, kid: null, display: u})), scores: rows.map(([, g, x], i) => ({id: 'r' + i, runId: 'r' + i, classId: 'k', status, counts: {g}, total: g * 10, timeMs: 1000 + i, ...x}))});
const E = [ev(1, [['a', 1], ['b', 2], ['c', 9]]), ev(2, [['a', 1], ['b', 2], ['c', 9]]), ev(3, [['a', 3], ['b', 2], ['c', 9]]), ev(4, [['a', 9], ['b', 5], ['c', 1]]), ev(5, [['a', 9], ['c', 0], ['d', 0]])];
let r = seasonAwards(E);
assert.equal(r.need, 3);
assert.deepEqual(r.improved.map(x => x.name), ['c', 'b'], 'a got worse, d ran once'); assert.equal(r.improved[0].note, 'beat 0% of the field, then 100%', 'the middle event of five is left out');
assert.deepEqual(r.clean.map(x => [x.name, x.value]), [['b', 2.75 * 10], ['a', 46], ['c', 56]], 'd ran too few events');
assert.deepEqual(r.iron.map(x => x.name), ['a', 'c']);
assert.equal(seasonAwards(E.slice(0, 3)).improved.length, 0, 'four events at least'); assert.equal(seasonAwards(E.slice(0, 2)).iron.length, 0, 'three events at least');
assert.equal(seasonAwards([ev(1, [['a', 0]], 'draft'), ev(2, [['a', 0]], 'draft'), ev(3, [['a', 0]], 'draft')]).clean.length, 0, 'only final scores');
r = seasonAwards([1, 2, 3].map(n => ev(n, [['a', 0, {timedOut: true}], ['b', 1]]))); assert.deepEqual(r.clean.map(x => x.name), ['b'], 'never finishing isn\'t clean driving');
assert.deepEqual(seasonAwards([]), {need: r && seasonAwards([]).need, improved: [], clean: [], iron: []});
const w = [{driver: 'a#self', name: 'a'}];
assert.deepEqual(announced({honors: {iron: {winners: w}, clean: null}}).map(a => a.id), ['iron']); assert.deepEqual(announced({}), []); assert.deepEqual(announced(null), []);
const iron = AWARDS.find(a => a.id === 'iron'), clean = AWARDS.find(a => a.id === 'clean');
assert.ok(!stillRight(iron, w, seasonAwards(E).iron)); assert.ok(stillRight(clean, w, seasonAwards(E).clean)); assert.ok(!stillRight(clean, w, []));
console.log('season awards tests passed');
