import assert from 'node:assert/strict';
import {RULESETS} from '../public/lib/rulesets.js';
import {pushRows, pushPatch} from '../public/lib/pushdown.js';
import {mergeStandards, scoringDiff, cleanRuleset, nextVersion, rulesetPatch, rulesetChanges, eventScoring, sameScoring, checkDue, declined, revOf} from '../public/lib/rulesetops.js';

const sor = RULESETS.find(r => r.id === 'sorrca-2024'), ref = 'b:sorrca-2024';
for (const r of RULESETS) assert.equal(typeof cleanRuleset(r), 'object', r.id + ' passes the form checks');
const pt = (r, id, n) => ({...r, scoreButtons: r.scoreButtons.map(b => (b.id === id ? {...b, pts: n} : b))});

// Publishing: rev goes up only when scoring changes; the old version is kept.
const v2 = {...sor, ...nextVersion(sor, cleanRuleset({...pt(sor, 'recov', 4), version: '2027'}), 5)};
assert.equal(v2.rev, 2); assert.equal(v2.history.length, 1); assert.equal(v2.history[0].version, sor.version);
assert.deepEqual(scoringDiff(sor, v2), ['Self-recovery (winch, ladders, jack) +3 \u2192 +4']);
assert.equal(nextVersion(sor, cleanRuleset({...sor, name: 'SORRCA!'}), 5).rev, 1, 'a rename is not a new version');
const v3 = {...v2, ...nextVersion(v2, cleanRuleset({...v2, timeLimitSec: 420}), 6)};
assert.equal(v3.rev, 3); assert.equal(v3.history.length, 2);

// Events: applied before versions were kept (no rev), edited by hand, already on another ruleset.
const ev = (id, r, extra = {}) => ({id, ...rulesetPatch(ref, r), ...extra});
const old = ev('old', sor); delete old.ruleset.rev; delete old.ruleset.kept;
assert.ok(sameScoring(eventScoring(old), sor));
const events = [old, ev('mid', v2), ev('hand', sor, {scoreButtons: pt(sor, 'recov', 7).scoreButtons}), ev('aside', sor, {pointOut: 80}), ev('now', v3), {id: 'other', ruleset: {id: 's:x'}}, {id: 'none'}, ev('scored', sor)];
const rows = Object.fromEntries(pushRows(events, rulesetChanges(ref, v3), e => e.id === 'scored').map(r => [r.id, r]));
assert.deepEqual(rows.old.todo.map(c => c.id), ['rs:scoreButtons', 'rs:timeLimitSec']); assert.equal(rows.old.on, true);
assert.equal(rows.old.todo[1].label, 'Time limit 6:00 \u2192 7:00');
assert.deepEqual(rows.mid.todo.map(c => c.id), ['rs:timeLimitSec'], 'one version behind: only the last change');
assert.equal(rows.hand.on, false); assert.deepEqual(rows.hand.edited.map(c => c.id), ['rs:scoreButtons']);
assert.equal(rows.aside.on, true, 'a hand change the ruleset didn\'t touch is no conflict');
assert.equal(rows.now.todo.length + rows.other.todo.length + rows.none.todo.length, 0);
assert.equal(rows.scored.locked, true);
const p = pushPatch(events[3], rows.aside.todo);
assert.equal(p.pointOut, undefined, 'and it is kept'); assert.equal(p.timeLimitSec, 420); assert.equal(p.ruleset.rev, 3);
assert.equal(pushRows([{...events[3], ...p}], rulesetChanges(ref, v3))[0].todo.length, 0, 'updated once, nothing left');
// A version too old to know: everything different counts as the event's own.
assert.equal(pushRows([ev('lost', sor)], rulesetChanges(ref, {...v3, history: []}))[0].on, false);
assert.equal(declined({ruleset: {kept: 3}}, v3), true); assert.equal(declined(events[0], v3), false);

// The standard list.
const list = mergeStandards(RULESETS, [{id: 'mrr', checked: '2027-01-01'}, {id: 'zz', name: 'Zed', scoreButtons: []}, {id: 'draftless'}]);
assert.equal(list.length, RULESETS.length + 1); assert.equal(list[0].checked, '2027-01-01'); assert.equal(list[0].name, 'Mini Rock Rumble'); assert.equal(revOf(list[0]), 1);
assert.equal(checkDue(sor, Date.parse('2027-01-01')), false); assert.equal(checkDue(sor, Date.parse('2027-08-01')), true); assert.equal(checkDue(list[0], Date.parse('2030-01-01')), false, 'house rules have no rulebook');

// The form.
const bad = x => assert.equal(typeof cleanRuleset({...sor, ...x}), 'string', JSON.stringify(x));
bad({name: ' '}); bad({scoreButtons: []}); bad({scoreButtons: [{id: 'a', label: ' ', pts: 1}]}); bad({timeLimitSec: 0}); bad({dnfScore: ''}); bad({pointOut: -1});
assert.equal(cleanRuleset({...sor, timeoutRule: 'penalty', dnfScore: ''}).dnfScore, null, 'blank DNF = actual points'); assert.equal(cleanRuleset({...sor, dnfScore: 0}).dnfScore, 0);
console.log('ruleset version tests passed');
