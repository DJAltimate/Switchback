import {calcTotal, rankClass, fmtTime} from '../public/lib/scoring.js';
import assert from 'node:assert/strict';
const buttons = [{id:'t', pts:1}, {id:'m', pts:5}];
{ const x = calcTotal({buttons, counts:{t:3, m:1}}); assert.deepEqual([x.base, x.penalty, x.total], [8, 0, 8]); }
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
// awards vs penalties, DNF scoring
import {calcTotal as ct} from '../public/lib/scoring.js';
import {RULESETS} from '../public/lib/rulesets.js';
{
  const B = [{id: 'p', pts: -2}, {id: 'g', pts: 10}, {id: 'r', pts: 1}];
  let t = ct({buttons: B, counts: {p: 3, g: 1, r: 2}});
  assert.equal(t.total, 6); assert.equal(t.awards, -6); assert.equal(t.penaltyPts, 12);
  t = ct({buttons: B, counts: {p: 3, g: 5}, pointOut: true, dnfScore: 40});           // pointed out: 40 + progress
  assert.equal(t.total, 34); assert.equal(t.dnf, true);
  t = ct({buttons: B, counts: {p: 2}, timedOut: true, timeoutRule: 'dnf', dnfScore: 50});
  assert.equal(t.total, 46);
  t = ct({buttons: B, counts: {p: 2}, timedOut: true, timePenalty: 50});              // RCMCCA style: +50 on time-out
  assert.equal(t.total, 46);
  t = ct({buttons: B, counts: {g: 1}, timedOut: true, timePenalty: 10, dnfScore: null, timeoutRule: 'penalty'});
  assert.equal(t.total, 20);
  // every built-in ruleset is well formed
  for (const r of RULESETS) {
    assert.ok(r.name && r.summary && (r.source || r.own) && r.scoreButtons.length >= 5, r.id);
    assert.equal(new Set(r.scoreButtons.map(b => b.id)).size, r.scoreButtons.length, r.id + ' button ids unique');
    assert.ok(r.scoreButtons.some(b => b.pts < 0) && r.scoreButtons.some(b => b.pts > 0), r.id);
    assert.ok(['dnf', 'penalty'].includes(r.timeoutRule), r.id);
  }
  console.log('ruleset scoring tests passed');
}
{
  const {tvClock} = await import('../public/lib/scoring.js');
  const lim = 180000, st = 1_000_000;
  assert.equal(tvClock(0, null, lim, st).text, '--:--');
  assert.equal(tvClock(st, null, lim, st + 60000).text, '2:00');          // running, counting down
  assert.equal(tvClock(st, null, lim, st + 200000).text, 'TIME');
  // lead judge stopped at 42.3 s: the TV freezes there, however much later it ticks
  const a = tvClock(st, 42300, lim, st + 60000), b = tvClock(st, '42300', lim, st + 500000);
  assert.equal(a.text, '0:42.3'); assert.ok(a.stopped && !a.warn);
  assert.deepEqual(b, a);
  assert.equal(tvClock(st, 0, lim, st + 9000).text, '0:00.0');            // a stop at 0 still counts as stopped
  console.log('tv clock tests passed');
}
