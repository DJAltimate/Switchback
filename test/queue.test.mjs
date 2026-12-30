import {deriveQueue, applyFree} from '../public/lib/queue.js';
import assert from 'node:assert/strict';
const courses = [{id:'c1'}, {id:'c2'}];
const R = (id, uid, courseId, seq, o = {}) => ({id, uid, classId: courseId, courseId, state: 'waiting', present: true, tech: true, seq, display: uid, ...o});
// 1. Nobody is on deck for both courses at once
let q = deriveQueue({runs: [R('a1','A','c1',1), R('a2','A','c2',2), R('b1','B','c1',3), R('b2','B','c2',4)], courses, deckSize: 2});
const decked = courses.flatMap(c => q.courses[c.id].onDeck.map(r => r.uid));
assert.equal(new Set(decked).size, decked.length);
assert.deepEqual(q.courses.c1.onDeck.map(r=>r.id), ['a1','b1'].slice(0, q.courses.c1.onDeck.length));
// 2. Someone running on c1 is skipped on c2
q = deriveQueue({runs: [R('a1','A','c1',1,{state:'running'}), R('a2','A','c2',2), R('b2','B','c2',3)], courses});
assert.deepEqual(q.courses.c2.onDeck.map(r => r.uid), ['B']);
// 3. Not present or no tech => not queued when tech required
q = deriveQueue({runs: [R('a1','A','c1',1,{present:false}), R('b1','B','c1',2,{tech:false}), R('c1x','C','c1',3)], courses, requireTech: true});
assert.deepEqual(q.courses.c1.onDeck.map(r => r.uid), ['C']);
// 4. Judge about to run is flagged, replacement excludes busy people
q = deriveQueue({runs: [R('a1','A','c1',1), R('b1','B','c2',2)], courses, judges: {c1: ['A'], c2: ['Z']},
  volunteers: [{uid:'A',pending:1},{uid:'V',pending:0},{uid:'B',pending:0}]});
assert.deepEqual(q.alerts.map(a => a.uid), ['A']);
assert.deepEqual(q.replacements.map(v => v.uid), ['V']);
// 5. Free entries waive most expensive first
const s = applyFree([{fee:5},{fee:10},{fee:10}], 2);
assert.deepEqual(s.map(x => !!x.free), [false, true, true]);
// 6. Order follows seq (no-show moved to back)
q = deriveQueue({runs: [R('a','A','c1',9), R('b','B','c1',2), R('c','C','c1',5)], courses: [{id:'c1'}], deckSize: 3});
assert.deepEqual(q.courses.c1.onDeck.map(r => r.uid), ['B','C','A']);
// 7. A parent and their youth drivers (one uid) are never called on two courses at once; on one course they can follow each other
q = deriveQueue({runs: [R('p1','P','c1',1,{state:'running'}), R('k2','P','c2',2,{kid:0}), R('b2','B','c2',3)], courses});
assert.deepEqual(q.courses.c2.onDeck.map(r => r.id), ['b2'], 'the kid waits while the parent runs on the other course');
q = deriveQueue({runs: [R('k1','P','c1',1,{kid:0}), R('k2','P','c2',1,{kid:1}), R('b2','B','c2',3)], courses});
assert.deepEqual([q.courses.c1.onDeck[0].id, q.courses.c2.onDeck[0].id], ['k1','b2'], 'two courses never offer one family next');
q = deriveQueue({runs: [R('k1','P','c1',1,{state:'running',kid:0}), R('k2','P','c1',2,{kid:1})], courses});
assert.deepEqual(q.courses.c1.onDeck.map(r => r.id), ['k2'], 'siblings can follow each other on one course');
q = deriveQueue({runs: [R('k1','P','c1',1,{state:'running',kid:0}), R('k2','P','c2',2,{kid:0}), R('b2','B','c2',3)], courses});
assert.deepEqual(q.courses.c2.onDeck.map(r => r.id), ['b2'], 'the same youth driver is still skipped while running');
console.log('queue tests passed');
