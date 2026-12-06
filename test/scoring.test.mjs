import {calcTotal, rankClass, fmtTime} from '../public/lib/scoring.js';
import assert from 'node:assert/strict';
const buttons = [{id:'t', pts:1}, {id:'m', pts:5}];
assert.deepEqual(calcTotal({buttons, counts:{t:3, m:1}}), {base:8, penalty:0, total:8});
assert.equal(calcTotal({buttons, counts:{t:2}, timedOut:true, timePenalty:10}).total, 12);
assert.equal(calcTotal({buttons, counts:{t:-1}}).total, -1); // minus taps below zero are allowed in math; UI blocks them
const r = rankClass([
  {display:'A', total:5, timeMs:90000, status:'final'}, {display:'B', total:3, timeMs:120000, status:'final'},
  {display:'C', total:5, timeMs:80000, status:'final'}, {display:'D', total:1, status:'live'},
  {display:'E', total:5, timeMs:80000, status:'final'}]);
assert.deepEqual(r.map(x => x.display), ['B','C','E','A']);
assert.deepEqual(r.map(x => x.rank), [1,2,2,4]);
assert.equal(fmtTime(125400), '2:05.4');
console.log('scoring tests passed');
import {isPointOut} from '../public/lib/scoring.js';
assert.equal(isPointOut(5, 5), true); assert.equal(isPointOut(4, 5), false); assert.equal(isPointOut(99, 0), false);
console.log('point-out tests passed');
