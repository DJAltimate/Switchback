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
// time outs: the lead judge pauses the clock; paused time never counts against the driver
{
  const {runElapsed, endPause, tvClock} = await import('../public/lib/scoring.js');
  const st = 1_000_000, lim = 180000;
  assert.equal(runElapsed({}, st + 5000), 0);
  assert.equal(runElapsed({startedAt: st}, st + 30000), 30000);
  const paused = {startedAt: st, pausedAt: st + 30000, pausedMs: 0, pauseLog: [{at: 30000}]};
  assert.equal(runElapsed(paused, st + 90000), 30000);                       // frozen while paused
  const ended = {...paused, ...endPause(paused, st + 90000)};               // resumed after a 60 s time out
  assert.equal(ended.pausedAt, null); assert.equal(ended.pausedMs, 60000); assert.deepEqual(ended.pauseLog, [{at: 30000, ms: 60000}]);
  assert.equal(runElapsed(ended, st + 100000), 40000);
  assert.deepEqual(endPause({startedAt: st}, st + 1), {});                   // not paused: nothing to end
  // second pause adds to the total
  const p2 = {...ended, pausedAt: st + 100000, pauseLog: [...ended.pauseLog, {at: 40000}]}, e2 = endPause(p2, st + 105000);
  assert.equal(e2.pausedMs, 65000); assert.equal(e2.pauseLog.length, 2); assert.equal(e2.pauseLog[1].ms, 5000);
  // the TV holds the time left and says it's paused; no 15 s warning colour while held
  const tv = tvClock(st, null, lim, st + 500000, {pausedAt: st + 170000, pausedMs: 0});
  assert.equal(tv.text, '0:10'); assert.ok(tv.paused && !tv.warn && !tv.stopped);
  assert.equal(tvClock(st, null, lim, st + 100000, {pausedAt: null, pausedMs: 60000}).text, '2:20');   // after resume, minus the pause
  assert.equal(tvClock(st, 42300, lim, st + 500000, {pausedAt: st + 1000}).text, '0:42.3');            // a stop still wins
  console.log('time out tests passed');
}
{ // when each scored item happened (driver stats)
  const {runMarks} = await import('../public/lib/scoring.js');
  const tap = (b, t, d = 1) => ({b, d, t});
  assert.deepEqual(runMarks({gate: 1, roll: 1}, [tap('roll', 9000), tap('gate', 4000)]), [{b: 'gate', t: 4000}, {b: 'roll', t: 9000}]);
  assert.deepEqual(runMarks({gate: 1}, [tap('gate', 1000), tap('gate', 2000), tap('gate', 2500, -1)]), [{b: 'gate', t: 1000}]);   // a minus undoes the latest plus
  assert.deepEqual(runMarks({gate: 2}, [tap('gate', 1000), tap('gate', null)]), [{b: 'gate', t: 1000}]);   // fixed later: time unknown
  assert.deepEqual(runMarks({gate: 2}, [tap('gate', 1000)], [tap('gate', 1100), tap('gate', 5000)]), [{b: 'gate', t: 1100}, {b: 'gate', t: 5000}]);   // the partner caught both
  assert.deepEqual(runMarks({gate: 1}, [tap('gate', 1000)], [tap('gate', 1100)]), [{b: 'gate', t: 1000}]);   // tie: the lead's
  assert.deepEqual(runMarks({gate: 0, roll: 1}, [{b: 'gate', t: 1000}, {b: 'roll', t: 3000}]), [{b: 'roll', t: 3000}]);   // an organizer's edit keeps what still counts
  assert.deepEqual(runMarks({gate: 3}, undefined), []);   // typed in by hand
  console.log('run marks tests passed');
}
