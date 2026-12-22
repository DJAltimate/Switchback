import {dateChoices, classIn, mapChoices, startPicked, subId, formKey} from '../public/lib/multidate.js';
import assert from 'node:assert/strict';
const F = {fields: [{id: 'heard'}]}, G2 = {fields: [{id: 'other'}]};
const ev = (id, o = {}) => ({id, compId: 'mrr', published: true, regNew: true, regForm: F, start: o.start || '2027-01-09', ...o});
const jan = ev('jan', {seriesId: 'w', classes: [{id: 'a', compClassId: 'cc-s', name: 'Stock'}, {id: 'b', name: 'Fun'}, {id: 'c', compClassId: 'cc-m', name: 'Modified'}]});
const feb = ev('feb', {seriesId: 'w', start: '2027-02-06', classes: [{id: 'z', compClassId: 'cc-s', name: 'Box Stock'}, {id: 'y', name: 'modified '}]});
const mar = ev('mar', {seriesId: 'w', start: '2027-03-13', state: 'before'});
const fun = ev('fun', {start: '2027-01-30'});
const other = ev('oth', {start: '2027-02-20', regForm: G2});
const old = ev('old', {seriesId: 'w', start: '2027-01-01', state: 'ended'});
const draft = ev('dr', {published: false}), elsewhere = ev('x', {compId: 'k2'}), oldForm = ev('of', {start: '2027-04-01', regNew: false}), nextSeason = ev('ns', {season: 's2'});
const opts = {seasonOf: c => c.season || 's1', seriesOf: c => c.seriesId || '', state: c => c.state === 'before' ? {open: false, why: 'before', from: 99} : c.state === 'ended' ? {open: false, why: 'ended'} : {open: true, why: 'open'},
  quick: c => !!c.regNew, form: c => c.regForm, startOf: c => c.start};
const l = dateChoices(jan, [jan, feb, mar, fun, other, old, draft, elsewhere, oldForm, nextSeason], opts);
assert.deepEqual(l.map(x => [x.c.id, x.group, x.kind]), [['fun', 'season', 'open'], ['feb', 'series', 'open'], ['oth', 'season', 'own'], ['mar', 'series', 'request'], ['of', 'season', 'own']]);
assert.equal(l.find(x => x.c.id === 'mar').from, 99);
assert.deepEqual(dateChoices({...jan, compId: ''}, [feb], opts), [], 'one-off events outside a competition offer nothing');
assert.deepEqual(dateChoices(jan, [feb], {...opts, seasonOf: () => ''}), [], 'no season, no other dates');
// Classes move by competition class, else by name.
assert.equal(classIn(jan.classes[0], feb).id, 'z'); assert.equal(classIn(jan.classes[2], feb).id, 'y', 'same name'); assert.equal(classIn(jan.classes[1], feb), null);
const r = {self: {a: 1, b: 1}, kidCounts: {a: [0, 1], c: [1]}, carsFor: {a: {s0: 't1', k1_0: 't2'}}, cars: {c: 't3'}, numFor: {a: {s0: '12'}}};
assert.deepEqual(mapChoices(jan, feb, r), {self: {z: 1}, kidCounts: {z: [0, 1], y: [1]}, carsFor: {z: {s0: 't1', k1_0: 't2'}, y: {s0: 't3'}}, numFor: {z: {s0: '12'}}, cars: {}, missing: ['Fun']});
assert.deepEqual(startPicked(l, true), new Set(['feb', 'mar'])); assert.deepEqual(startPicked(l, false), new Set());
assert.equal(subId('mrr', 'w', 'u1'), 'mrr~w~u1'); assert.notEqual(formKey(F), formKey(G2));
console.log('multidate ok');
