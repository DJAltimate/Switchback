import {eventStats} from '../public/lib/stats.js';
import assert from 'node:assert/strict';
const M = 60e3, t0 = Date.UTC(2026, 11, 12, 15, 0);
const runs = [0, 8, 16, 30].map((m, i) => ({id: 'r' + i, uid: 'u' + i, courseId: 'c1', state: 'done', seq: t0 - 5 * M, calledAt: t0 + m * M, finishedAt: t0 + (m + 6) * M}))
  .concat([{id: 'w', uid: 'u9', courseId: 'c1', state: 'waiting', seq: t0}]);
const scores = runs.slice(0, 4).map((r, i) => ({id: r.id, runId: r.id, status: 'final', timeMs: (3 + i) * M, judgeUid: i < 2 ? 'J1' : 'J2', timedOut: i === 3, disagreed: i === 0}));
const s = eventStats({runs, scores, courses: [{id: 'c1', name: 'Course 1'}], nameOf: u => ({J1: 'Kim Lee', J2: 'Max Ortiz'})[u]});
assert.equal(s.runs, 4); assert.equal(s.waiting, 1); assert.equal(s.timeouts, 1); assert.equal(s.disagreed, 1);
assert.equal(s.courses[0].avgDriveMs, 4.5 * M); assert.equal(s.courses[0].avgTurnMs, 6 * M);
assert.equal(s.courses[0].medianCycleMs, 8 * M); assert.equal(s.courses[0].idleMs, 8 * M); assert.equal(s.courses[0].longGaps, 1);
assert.equal(s.lengthMs, 36 * M); assert.equal(s.avgWaitMs, (5 + 13 + 21 + 35) / 4 * M);
assert.deepEqual(s.judges.map(j => [j.name, j.runs]), [['Kim Lee', 2], ['Max Ortiz', 2]]);
assert.equal(s.busiestHour.runs, 4);
console.log('stats ok');
