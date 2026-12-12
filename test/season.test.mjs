import {seasonStandings} from '../public/lib/season.js';
import assert from 'node:assert/strict';
const ev = (id, cls, results) => ({id, name: id, classes: cls, runs: results.map(([uid, k, cid], i) => ({id: id + i, uid, k, classId: cid, display: uid})),
  scores: results.map(([uid, k, cid, total, t], i) => ({id: id + i, runId: id + i, classId: cid, status: 'final', total, timeMs: t, display: uid + (k ? ' (driver 2)' : '')}))});
const e1 = ev('e1', [{id: 'a', name: 'SCX24 Stock'}, {id: 'b', name: 'Kids'}], [['amy', 0, 'a', 5, 100], ['bo', 0, 'a', 9, 90], ['cy', 0, 'a', 12, 80], ['amy', 1, 'b', 7, 60]]);
// next event: class ids differ, names match (with different spacing/case)
const e2 = ev('e2', [{id: 'x', name: 'scx24  stock'}], [['bo', 0, 'x', 3, 50], ['amy', 0, 'x', 4, 60]]);
const e3 = ev('e3', [{id: 'x', name: 'SCX24 Stock'}], [['cy', 0, 'x', 1, 50], ['amy', 0, 'x', 6, 60], ['bo', 0, 'x', 8, 60]]);
let s = seasonStandings([e1, e2, e3]);
const scx = s.byClass.find(c => c.name === 'SCX24 Stock');
assert.deepEqual(scx.rows.map(r => [r.driver, r.points, r.rank]), [['amy#0', 25 + 20 + 20, 1], ['bo#0', 20 + 25 + 16, 2], ['cy#0', 16 + 25, 3]]);
assert.equal(s.byClass.find(c => c.name === 'Kids').rows[0].driver, 'amy#1', 'a child entered by a parent is their own driver');
assert.deepEqual(s.overall.map(r => [r.driver, r.points]), [['amy#0', 65], ['bo#0', 61], ['cy#0', 41], ['amy#1', 25]]);
// best 2 events: amy 25+20, bo 25+20, tie broken by wins (each 1 win)... then 2nds: amy has 2, bo has 1 -> amy first
s = seasonStandings([e1, e2, e3], {bestN: 2});
assert.deepEqual(s.byClass.find(c => c.name === 'SCX24 Stock').rows.map(r => [r.driver, r.points]), [['amy#0', 45], ['bo#0', 45], ['cy#0', 41]]);
// custom points; equal records share a place
s = seasonStandings([ev('e9', [{id: 'a', name: 'A'}], [['p', 0, 'a', 1, 10], ['q', 0, 'a', 2, 10]]), ev('e8', [{id: 'a', name: 'A'}], [['q', 0, 'a', 1, 10], ['p', 0, 'a', 2, 10]])], {points: [3, 1]});
assert.deepEqual(s.byClass[0].rows.map(r => [r.driver, r.points, r.rank]), [['p#0', 4, 1], ['q#0', 4, 1]]);
console.log('season ok');
