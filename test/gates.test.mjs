import assert from 'node:assert/strict';
import {keepFixes, setGate, gateCount, gateRepeats, gateHoles, usesGates, withSkipButton, keepGates, skipButton, clearedButton, markGate, finishGates, currentGate, gateCounts, gateTaps, gateDiffs, gateLine, fitGates, ownTouches, courseStops, blankGates, currentStop, pickSide, setBonus, redoStop, stops, stopDiffs, gatesKey, tally} from '../public/lib/gates.js';
import {RULESETS} from '../public/lib/rulesets.js';
import {eventScoring, sameScoring, rulesetPatch, rulesetChanges, nextVersion} from '../public/lib/rulesetops.js';
import {pushRows, pushPatch} from '../public/lib/pushdown.js';
import {calcTotal, runMarks} from '../public/lib/scoring.js';
import {cardSig, compareCards, canFinalize} from '../public/lib/twojudge.js';
const mrr = RULESETS.find(r => r.id === 'mrr'), ev = {...rulesetPatch('b:mrr', mrr)}, course = {map: {counts: {start: 2, 1: 2, 2: 2, 3: 2, 5: 2, bonus: 1}}};

// how many gates
assert.equal(gateCount(course), 5); assert.deepEqual(gateHoles(course), [4]); assert.equal(gateCount({...course, gateCount: 8}), 8); assert.equal(gateCount({gateCount: 99}), 30); assert.equal(gateCount({}), 0);
// the older markers repeat numbers (a real course: gate 1 has six markers), so the map isn't trusted for a count
{ const old = {map: {counts: {1: 6, 2: 4, 3: 6, 4: 2, 5: 4, 6: 4, start: 2, bonus: 7}}}; assert.equal(gateCount(old), 0); assert.deepEqual(gateRepeats(old), [1, 2, 3, 5, 6]); assert.equal(gateCount({...old, gateCount: 13}), 13); }
// off by default, and nothing changes when it's off
assert.equal(withSkipButton(ev), ev); assert.equal(usesGates(ev, course), false);
// on: a skipped gate costs the same as a gate touch until changed; a ruleset with its own line keeps it
const on = withSkipButton({...ev, gateScoring: true});
assert.equal(skipButton(on.scoreButtons).pts, 10); assert.equal(on.scoreButtons.length, ev.scoreButtons.length + 1); assert.ok(usesGates(on, course)); assert.ok(!usesGates(on, {}));
assert.equal(withSkipButton(on), on); assert.deepEqual(withSkipButton({...on, gateScoring: false}).scoreButtons, ev.scoreButtons);
const rcm = RULESETS.find(r => r.scoreButtons.some(b => b.id === 'skip')); assert.equal(withSkipButton({gateScoring: true, scoreButtons: rcm.scoreButtons}).scoreButtons.length, rcm.scoreButtons.length);
for (const r of RULESETS) assert.ok(clearedButton(r.scoreButtons) && clearedButton(r.scoreButtons).pts < 0, r.id);
assert.equal(skipButton([{id: 'a', label: 'Gate touch', pts: 10}]), null); assert.equal(skipButton([{id: 'a', label: 'Missed gate', pts: 5}]).id, 'a');
// turned off in the middle of an event: the skipped-gate line stays, with its points, so gate scores and the run on the course stay right
{ const now = {...on, scoreButtons: on.scoreButtons.map(b => b.id === 'gskip' ? {...b, pts: 15} : b)}, off = withSkipButton({...now, gateScoring: false}), pts = c => skipButton(c.scoreButtons)?.pts, idle = {runs: [{state: 'waiting'}, {state: 'done'}], scores: [{counts: {}}], cards: []};
  assert.equal(keepGates(off, now, idle), off); assert.equal(pts(off), undefined);
  for (const st of [{runs: [{state: 'running'}]}, {runs: [{state: 'called'}]}, {scores: [{gates: 'cs'}]}, {cards: [{gates: 'cs'}]}]) { const k = keepGates(off, now, st); assert.ok(k.gatesUsed && !k.gateScoring); assert.equal(pts(k), 15); assert.equal(pts(withSkipButton(k)), 15); assert.equal(keepGates(k, now, st), k); }
  assert.equal(keepGates(ev, ev, {scores: [{gates: 'cs'}]}), ev); assert.equal(keepGates(now, now, {scores: [{gates: 'cs'}]}), now); }
// a run keeps the kind of card it started with
assert.ok(usesGates({...on, gateScoring: false}, course, {byGate: true})); assert.ok(!usesGates(on, course, {byGate: false})); assert.ok(usesGates(on, course, {}));
// the added line isn't seen as a change to the ruleset, and a ruleset update keeps it
assert.ok(sameScoring(eventScoring(on), mrr));
{ const next = nextVersion({...mrr}, {...mrr, scoreButtons: mrr.scoreButtons.map(b => b.id === 'roll' ? {...b, pts: 6} : b)}, 1), mine = {...on, id: 'e', scoreButtons: on.scoreButtons.map(b => b.id === 'gskip' ? {...b, pts: 15} : b)};
  const row = pushRows([mine], rulesetChanges('b:mrr', next))[0]; assert.equal(row.edited.length, 0);
  const p = pushPatch(mine, row.todo); assert.equal(p.scoreButtons.find(b => b.id === 'gskip').pts, 15); assert.equal(p.scoreButtons.find(b => b.id === 'roll').pts, 6); }
// marking gates
let g = '.....'; g = markGate(g, 0, 'c'); assert.equal(currentGate(g), 1); g = markGate(g, 3, 'c'); assert.equal(g, 'cssc.', 'gates passed over are skipped'); assert.equal(currentGate(g), 4);
assert.equal(finishGates(g), 'csscs'); assert.equal(currentGate('ccccc'), 5); assert.equal(fitGates('cc', 4), 'cc..'); assert.equal(gateLine('ccsc.'), '3 of 5 gates cleared, skipped 3');
// a touched gate: one touch, no progress; touches at bonus gates share the count and survive changes to the gates
{ let c = gateCounts({gate: 1}, 'cct..', on.scoreButtons, '.....'); assert.deepEqual([c.prog, c.gate, c.gskip], [2, 2, 0]); c = gateCounts(c, 'ccc..', on.scoreButtons, 'cct..'); assert.equal(c.gate, 1); assert.equal(currentGate('cct..'), 3); assert.equal(markGate('.....', 2, 't'), 'sst..');
  assert.equal(gateLine('ctcs'), '2 of 4 gates cleared, touched 2, skipped 4'); assert.deepEqual(gateTaps('c.', 't.', on.scoreButtons), [{b: 'prog', d: -1, g: 1}, {b: 'gate', d: 1, g: 1}]);
  const l = compareCards(on.scoreButtons, {counts: {gate: 2}, gates: 't'}, {counts: {gate: 1}, gates: 'c'}).lines; ownTouches(l, on.scoreButtons, 't', 'c'); const x = l.find(y => y.id === 'gate'); assert.deepEqual([x.mine, x.partner, x.match, x.label], [1, 1, true, 'Bonus gate touch']); }
// totals: 3 cleared (-9), 1 skipped (+10), a touch and a rollover (+15)
{ const counts = gateCounts({gate: 1, roll: 1}, 'ccsc....', on.scoreButtons); assert.equal(calcTotal({buttons: on.scoreButtons, counts}).total, 16); }
// taps and marks carry the gate; undoing gate 1 takes gate 1's mark, not the latest
const taps = [...gateTaps('...', 'cc.', on.scoreButtons).map((x, i) => ({...x, t: i * 1000})), {b: 'gate', d: 1, t: 1500, g: 3}, ...gateTaps('cc.', 'sc.', on.scoreButtons).map(x => ({...x, t: 3000}))];
assert.deepEqual(runMarks({prog: 1, gskip: 1, gate: 1}, taps), [{b: 'prog', t: 1000, g: 2}, {b: 'gate', t: 1500, g: 3}, {b: 'gskip', t: 3000, g: 1}]);
assert.deepEqual(runMarks({a: 1}, [{b: 'a', d: 1, t: 5}, {b: 'a', d: 1, t: 9}, {b: 'a', d: -1, t: 10}]), [{b: 'a', t: 5}], 'runs without gates as before');
// two judges: same counts but different gates don't match
const B = on.scoreButtons, card = (gates, o = {}) => { const counts = gateCounts({gate: 1}, gates, B); return {counts, gates, confirmed: true, timeMs: 1, sig: cardSig(B, counts, false, gates), ...o}; };
assert.ok(canFinalize(B, card('ccs'), card('ccs'))); assert.ok(!canFinalize(B, card('ccs'), card('csc'))); assert.ok(!compareCards(B, card('ccs'), card('csc')).allMatch); assert.ok(compareCards(B, card('ccs'), card('ccs')).allMatch);
assert.equal(cardSig([{id: 'a'}], {a: 2}), 'a:2|to:0', 'signature unchanged without gates');
assert.deepEqual(gateDiffs('ccs', 'csc'), [1, 2]); assert.deepEqual(gateDiffs('cc.', 'c..', true), []); assert.deepEqual(gateDiffs('cc.', 'cs.', true), [1]); assert.deepEqual(gateDiffs('c.', undefined), [0]);
// bonus gates on a fork after gate 2: 1 one way, 3 the other
{ const co = {gateCount: 4, bonus: [{after: 4, a: 2, b: null}, {after: 2, a: 1, b: 3}, {after: 2, a: 1}, {after: 9, a: 1}, {after: 1, a: 0, b: ''}]}, st = courseStops(co, B);
  assert.deepEqual(st, [{after: 2, a: 1, b: 3}, {after: 4, a: 2, b: null}], 'sorted, once each, only on the course, never empty'); assert.deepEqual(courseStops(co, B.filter(b => !/bonus/i.test(b.label))), [], 'nothing to score them with');
  let g = blankGates(4, st); assert.equal(g, '....|2:1:3:|4:2::a..'); assert.equal(currentStop(g), -1); g = markGate(markGate(g, 0, 'c'), 1, 'c'); assert.equal(currentStop(g), 0, 'the fork comes up after gate 2'); assert.equal(currentGate(g), 2);
  g = setBonus(setBonus(pickSide(g, 0, 'b'), 0, 0, 'm'), 0, 1, 't'); assert.equal(currentStop(g), 0); const on2 = markGate(g, 2, 'c'); assert.equal(on2, 'ccc.|2:1:3:bmtx|4:2::a..', 'driving on leaves the last one missed'); assert.equal(currentStop(on2), -1);
  assert.equal(finishGates(on2), 'cccs|2:1:3:bmtx|4:2::axx'); assert.equal(finishGates('cc..|2:1:3:|4:2::a..'), 'ccss|2:1:3:|4:2::axx');
  const bid = B.find(b => /bonus/i.test(b.label)).id, k = {[bid]: 1, gate: 1}, c = gateCounts(k, on2, B, 'cc..|2:1:3:|4:2::a..'); assert.deepEqual([c.prog, c.gate, c[bid]], [3, 2, 2], 'made adds a bonus; a touch adds a gate touch and no bonus; taps on the rows stay');
  assert.deepEqual(gateTaps(pickSide(g, 0, 'a'), g, B), [{b: bid, d: 1, g: 0}, {b: 'gate', d: 1, g: 0}]); assert.deepEqual(tally(on2), {made: 1, cleared: 3, touched: 1, skipped: 0});
  assert.equal(stops(redoStop(g, 0))[0].side, ''); assert.equal(gateLine(on2), '3 of 4 gates cleared. Bonus after gate 2: the way with 3, 1 made, 1 touched, 1 missed. Bonus after gate 4: 2 missed');
  assert.equal(gatesKey(pickSide(g, 0, 'a')), gatesKey('cc..|2:1:3:|4:2::a..'), 'a way with nothing scored is the same as none'); const other = setBonus(setBonus(pickSide(g, 0, 'b'), 0, 0, 't'), 0, 1, 'm');
  assert.deepEqual(stopDiffs(g, other), [0]); assert.deepEqual(stopDiffs(g, setBonus(g, 0, 2, 'x')), []); assert.deepEqual(stopDiffs(g, pickSide(g, 0, 'b'), true), []); assert.ok(!canFinalize(B, card(g), card(other))); assert.ok(canFinalize(B, card(g), card(setBonus(g, 0, 2, 'x'))));
  const l = compareCards(B, {counts: {[bid]: 3}, gates: g}, {counts: {[bid]: 2}, gates: g}).lines; ownTouches(l, B, g, g); const x = l.find(y => y.id === bid); assert.deepEqual([x.mine, x.partner, x.match], [2, 1, false]);
  assert.equal(fitGates('cc', 4, st), 'cc..|2:1:3:|4:2::a..'); assert.equal(fitGates(on2, 4, st), on2); assert.equal(stops(blankGates(2, [{after: 1, a: 2, b: 2}]))[0].side, 'a', 'two ways with the same number: nothing to pick'); }
// a fork whose ways have names
{ const st = courseStops({gateCount: 3, bonus: [{after: 1, a: 1, b: 1, an: 'Easier', bn: 'Hard:er'}]}, B), g = blankGates(3, st); assert.equal(g, '...|1:1:1::Easier:Hard er');
  const p = setBonus(pickSide(g, 0, 'b'), 0, 0, 'm'); assert.equal(p, '...|1:1:1:bm:Easier:Hard er'); assert.equal(gateLine(p), '0 of 3 gates cleared. Bonus after gate 1: Hard er, made'); assert.equal(redoStop(p, 0), g); assert.equal(gatesKey(p), '...|1bm'); }
// taking the finish back: gates it marked skipped go back to blank, gates and bonus stops fixed after it stay fixed
{ const st = courseStops({gateCount: 5, bonus: [{after: 2, a: 1, b: null}]}, B), from = setBonus(markGate(markGate(blankGates(5, st), 0, 'c'), 1, 'c'), 0, 0, 'm'), at = finishGates(from); assert.equal(at, 'ccsss|2:1::am');
  assert.equal(keepFixes(from, at, at), from); assert.equal(keepFixes(from, at, setGate(at, 0, 't')), 'tc...|2:1::am'); assert.equal(keepFixes(from, at, setBonus(at, 0, 0, 't')), 'cc...|2:1::at'); assert.equal(keepFixes(from, at, setGate(at, 3, 'c')), 'ccsc.|2:1::am'); }
console.log('gate tests passed');
