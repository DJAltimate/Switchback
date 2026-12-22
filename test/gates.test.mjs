import assert from 'node:assert/strict';
import {gateCount, gateRepeats, gateHoles, usesGates, withSkipButton, skipButton, clearedButton, markGate, finishGates, currentGate, gateCounts, gateTaps, gateDiffs, gateLine, fitGates, ownTouches} from '../public/lib/gates.js';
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
console.log('gate tests passed');
