import {seasonStandings, driverOf, titleOf} from '../public/lib/season.js';
import assert from 'node:assert/strict';
const ev = (id, cls, results) => ({id, name: id, classes: cls, runs: results.map(([uid, k, cid], i) => ({id: id + i, uid, k, classId: cid, display: uid})),
  scores: results.map(([uid, k, cid, total, t], i) => ({id: id + i, runId: id + i, classId: cid, status: 'final', total, timeMs: t, display: uid + (k ? ' (driver 2)' : '')}))});
const e1 = ev('e1', [{id: 'a', name: 'SCX24 Stock'}, {id: 'b', name: 'Kids'}], [['amy', 0, 'a', 5, 100], ['bo', 0, 'a', 9, 90], ['cy', 0, 'a', 12, 80], ['amy', 1, 'b', 7, 60]]);
// next event: class ids differ, names match (with different spacing/case)
const e2 = ev('e2', [{id: 'x', name: 'scx24  stock'}], [['bo', 0, 'x', 3, 50], ['amy', 0, 'x', 4, 60]]);
const e3 = ev('e3', [{id: 'x', name: 'SCX24 Stock'}], [['cy', 0, 'x', 1, 50], ['amy', 0, 'x', 6, 60], ['bo', 0, 'x', 8, 60]]);
let s = seasonStandings([e1, e2, e3]);
const scx = s.byClass.find(c => c.name === 'SCX24 Stock');
assert.deepEqual(scx.rows.map(r => [r.driver, r.points, r.rank]), [['amy#self', 25 + 20 + 20, 1], ['bo#self', 20 + 25 + 16, 2], ['cy#self', 16 + 25, 3]]);
assert.equal(s.byClass.find(c => c.name === 'Kids').rows[0].driver, 'amy#k1', 'a child entered by a parent is their own driver');
assert.deepEqual(s.overall.map(r => [r.driver, r.points]), [['amy#self', 65], ['bo#self', 61], ['cy#self', 41], ['amy#k1', 25]]);
// best 2 events: amy 25+20, bo 25+20, tie broken by wins (each 1 win)... then 2nds: amy has 2, bo has 1 -> amy first
s = seasonStandings([e1, e2, e3], {bestN: 2});
assert.deepEqual(s.byClass.find(c => c.name === 'SCX24 Stock').rows.map(r => [r.driver, r.points]), [['amy#self', 45], ['bo#self', 45], ['cy#self', 41]]);
// custom points; same points and wins, 1-1 head-to-head: the latest shared result (e8, q won) decides
s = seasonStandings([ev('e9', [{id: 'a', name: 'A'}], [['p', 0, 'a', 1, 10], ['q', 0, 'a', 2, 10]]), ev('e8', [{id: 'a', name: 'A'}], [['q', 0, 'a', 1, 10], ['p', 0, 'a', 2, 10]])], {points: [3, 1]});
assert.deepEqual(s.byClass[0].rows.map(r => [r.driver, r.points, r.rank, r.tb || '', r.tie]), [['q#self', 4, 1, 'latest shared result', false], ['p#self', 4, 2, '', false]]);
// head-to-head: same points and same places, but p beat q at both events they shared
const A = [{id: 'a', name: 'A'}];
s = seasonStandings([ev('h1', A, [['p', 0, 'a', 1, 10], ['q', 0, 'a', 2, 10], ['r', 0, 'a', 3, 10]]), ev('h2', A, [['r', 0, 'a', 1, 10], ['p', 0, 'a', 2, 10], ['q', 0, 'a', 3, 10]]),
  ev('h3', A, [['q', 0, 'a', 1, 10], ['r', 0, 'a', 2, 10]])], {points: [5, 3, 1]});
// p 5+3 = 8 (1st, 2nd); q 3+1+5 = 9; r 1+5+3 = 9: q and r tie on points and countback (1 win, 1 2nd, 1 3rd); head-to-head q beat r at h1 and h3, r beat q at h2: q ahead
assert.deepEqual(s.byClass[0].rows.map(r => [r.driver, r.points, r.rank, r.tb || '']), [['q#self', 9, 1, 'head-to-head'], ['r#self', 9, 2, ''], ['p#self', 8, 3, '']]);
// still tied (never met, same record): shared place, flagged, and both hold the title
s = seasonStandings([ev('t1', A, [['p', 0, 'a', 1, 10]]), ev('t2', A, [['q', 0, 'a', 1, 10]])]);
assert.deepEqual(s.byClass[0].rows.map(r => [r.driver, r.rank, r.tie]), [['p#self', 1, true], ['q#self', 1, true]]);
assert.deepEqual(titleOf(s.byClass[0].rows).map(r => r.driver), ['p#self', 'q#self']);
// the title skips drivers below the minimum
s = seasonStandings([e1, e2, e3], {minEvents: 3});
assert.deepEqual(titleOf(s.byClass.find(c => c.name === 'SCX24 Stock').rows).map(r => r.driver), ['amy#self']);
assert.deepEqual(titleOf(s.byClass.find(c => c.name === 'Kids').rows), [], 'nobody ran enough Kids events');
// Who drove: the account holder, a youth driver by permanent id, by nickname, or by place in the parent's list.
assert.equal(driverOf({uid: 'p', k: 1, kid: null}), 'p#self', 'a parent\'s 2nd truck is still the parent');
assert.equal(driverOf({uid: 'p', k: 0, kid: 0, kidId: 'abc'}), 'p#kid:abc');
assert.equal(driverOf({uid: 'p', k: 0, kid: 1, display: 'Mia  (Alex R.)'}), 'p#nick:mia');
assert.equal(driverOf({uid: 'p', k: 2, kid: 0, display: 'Youth Driver 1 (Alex R.)'}), 'p#y0');
assert.equal(driverOf({uid: 'p', k: 1}), 'p#k1', 'very old runs: position in the class');
// A parent alone in class A and their kid alone in class B are different drivers even though both are 1st in line.
const fam = {id: 'f1', name: 'f1', classes: [{id: 'a', name: 'A'}, {id: 'b', name: 'B'}],
  runs: [{id: 'r1', uid: 'p', k: 0, kid: null, classId: 'a', display: 'Alex R.'}, {id: 'r2', uid: 'p', k: 0, kid: 0, kidId: 'm1', classId: 'b', display: 'Mia (Alex R.)'},
    {id: 'r3', uid: 'p', k: 1, kid: null, classId: 'a', display: 'Alex R.'}, {id: 'r4', uid: 'q', k: 0, kid: null, classId: 'a', display: 'Quinn'}],
  scores: [{id: 'r1', classId: 'a', status: 'final', total: 9, timeMs: 1}, {id: 'r3', classId: 'a', status: 'final', total: 2, timeMs: 1}, {id: 'r4', classId: 'a', status: 'final', total: 5, timeMs: 1},
    {id: 'r2', classId: 'b', status: 'final', total: 3, timeMs: 1}]};
s = seasonStandings([fam]);
assert.deepEqual(s.byClass.find(c => c.name === 'A').rows.map(r => [r.driver, r.points]), [['p#self', 25], ['q#self', 20]], 'two trucks: the better finish counts once');
assert.deepEqual(s.byClass.find(c => c.name === 'B').rows.map(r => r.driver), ['p#kid:m1']);
// Title minimum: drivers below it stay in the table but aren't eligible.
s = seasonStandings([e1, e2, e3], {minEvents: 3});
assert.deepEqual(s.byClass.find(c => c.name === 'SCX24 Stock').rows.map(r => [r.driver, r.eligible]), [['amy#self', true], ['bo#self', true], ['cy#self', false]]);
console.log('season ok');
