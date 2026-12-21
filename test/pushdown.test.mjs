import {pushRows, pushPatch, classChanges, generalRulesChange} from '../public/lib/pushdown.js';
import assert from 'node:assert/strict';
const before = [{id: 'cc-s', name: 'SCX30 Stock', rules: 'Stock only'}, {id: 'cc-m', name: 'SCX30 Modified', rules: 'No dig'}];
const after = [{id: 'cc-s', name: '1/30 & 1/32 Stock', rules: 'Stock only\nAny brand'}, {id: 'cc-m', name: 'SCX30 Modified', rules: 'No dig'}, {id: 'cc-n', name: 'New', rules: 'x'}];
const ev = (id, k, extra = {}) => ({id, generalRules: 'Old', classes: [{id: 'k0', compClassId: 'cc-m', name: 'SCX30 Modified', rules: 'No dig'}, {id: 'k1', compClassId: 'cc-s', name: 'SCX30 Stock', rules: 'Stock only', feeAdult: 12, limit: 8, courseId: 'c2', ...k}], ...extra});

// Only what changed is offered; a new class isn't.
const ch = classChanges(before, after);
assert.deepEqual(ch.map(c => c.id), ['rules:cc-s', 'name:cc-s']);
assert.equal(ch[1].label, 'SCX30 Stock \u2192 1/30 & 1/32 Stock');

const events = [ev('same'), ev('own', {rules: 'Our own rules'}), ev('scored'), ev('done', {name: '1/30 & 1/32 Stock', rules: 'Stock only\r\nAny brand \n'}), {id: 'none', classes: [{id: 'z', name: 'Night Crawl'}]}, {id: 'bare'}];
const rows = pushRows(events, ch, e => e.id === 'scored'), R = Object.fromEntries(rows.map(r => [r.id, r]));
assert.deepEqual(rows.map(r => r.on), [true, false, false, false, false, false]);
assert.deepEqual(R.own.edited.map(c => c.id), ['rules:cc-s'], 'its own wording is flagged');
assert.equal(R.scored.locked, true);
assert.equal(R.done.todo.length + R.none.todo.length + R.bare.todo.length, 0, 'up to date, or not running the class');

// The event's fees, limit, course and class id stay; other classes are untouched.
const p = pushPatch(events[0], R.same.todo);
assert.deepEqual(Object.keys(p), ['classes']);
assert.deepEqual(p.classes[1], {id: 'k1', compClassId: 'cc-s', name: '1/30 & 1/32 Stock', rules: 'Stock only\nAny brand', feeAdult: 12, limit: 8, courseId: 'c2'});
assert.deepEqual(p.classes[0], events[0].classes[0]);
assert.equal(events[0].classes[1].name, 'SCX30 Stock', 'the event passed in is not changed');

// An event class with no link is found by its old name, gets both changes, and is linked.
const un = ev('un', {compClassId: undefined}), q = pushPatch(un, pushRows([un], ch)[0].todo);
assert.deepEqual([q.classes[1].name, q.classes[1].rules, q.classes[1].compClassId], ['1/30 & 1/32 Stock', 'Stock only\nAny brand', 'cc-s']);

// General rules, together with class changes.
const g = generalRulesChange('Old', 'New'), both = pushPatch(events[0], pushRows([events[0]], [g, ...ch])[0].todo);
assert.equal(both.generalRules, 'New'); assert.equal(both.classes[1].name, '1/30 & 1/32 Stock');
assert.equal(pushRows([{id: 'x', generalRules: 'Mine'}], [g])[0].on, false);

// Comparing with no "before": every difference counts as the event's own wording, so nothing starts ticked.
const cmp = pushRows([ev('a')], classChanges(null, after))[0];
assert.deepEqual([cmp.todo.length, cmp.edited.length, cmp.on], [2, 2, false]);
console.log('pushdown ok');
