import {compClassOf, classCounts, eventOnly, compClassesFrom, scaleGuess, oneName, eventClassFrom, classRows, compClassList} from '../public/lib/classes.js';
import assert from 'node:assert/strict';
const CC = [{id: 'cc-stock', name: 'SCX24 Stock', scale: '1/24', feeAdult: 10, feeYoung: 5}, {id: 'cc-mod', name: 'SCX24 Modified', scale: '1/24', feeAdult: 10, feeYoung: 5}, {id: 'cc-18', name: '1/18th Box Stock', scale: '1/18'}];
const W = {id: 'w', classesOff: ['cc-18']};
// Linked by id, else by name.
assert.equal(compClassOf({compClassId: 'cc-mod', name: 'renamed'}, CC).id, 'cc-mod');
assert.equal(compClassOf({name: ' scx24  stock '}, CC).id, 'cc-stock');
assert.equal(compClassOf({name: 'Night Crawl'}, CC), null);
// Counting toward standings.
assert.equal(classCounts({name: 'SCX24 Stock'}, CC, W), true);
assert.equal(classCounts({name: '1/18th Box Stock'}, CC, W), false, 'off for the season: event-only');
assert.equal(classCounts({name: 'Night Crawl'}, CC, W), false, 'not on the list: event-only');
assert.equal(classCounts({name: 'Night Crawl', counts: true}, CC, W), true, 'organizer counted it');
assert.equal(classCounts({name: 'SCX24 Stock', counts: false}, CC, W), false);
assert.equal(classCounts({name: 'Anything'}, [], W), true, 'no class list yet: as before');
assert.equal(eventOnly({name: '1/18th Box Stock'}, CC, W), true);
assert.equal(eventOnly({name: 'SCX24 Stock'}, CC, W), false);
// Renamed mid-season: earlier events follow the newest name; a later rename on the competition's list changes nothing.
assert.deepEqual(oneName([{classes: [{id: 'a', compClassId: 'cc-stock', name: 'SCX24 Stock'}, {id: 'n', name: 'Night Crawl'}]}, {classes: [{id: 'b', compClassId: 'cc-stock', name: '1/24 Stock'}]}], [{id: 'cc-stock', name: 'Later name'}]).map(e => e.classes.map(k => k.name)), [['1/24 Stock', 'Night Crawl'], ['1/24 Stock']]);
// First list from events: one per name, newest event's fees win.
const list = compClassesFrom([{_start: '2026-11-01', classes: [{name: 'SCX24 Stock', feeAdult: 8}, {name: '1/18th Box Stock', feeAdult: 10}]}, {_start: '2026-12-05', classes: [{name: 'scx24 stock', feeAdult: 10, feeYoung: 5}]}]);
assert.deepEqual(list.map(c => [c.id, c.name, c.feeAdult, c.scale]), [['cc-1-18th-box-stock', '1/18th Box Stock', 10, '1/18'], ['cc-scx24-stock', 'scx24 stock', 10, '1/24']]);
assert.deepEqual(['SCX30 Modified', 'TRX-4M Trail', 'Standard Tile Unlimited'].map(scaleGuess), ['1/30', '1/18', '']);
assert.deepEqual(eventClassFrom(CC[0], 'c1', 'k1'), {id: 'k1', compClassId: 'cc-stock', name: 'SCX24 Stock', scale: '1/24', courseId: 'c1', feeAdult: 10, feeYoung: 5, rules: ''});
// Setup rows: every competition class, then event-only ones.
const rows = classRows([{id: 'a', name: 'SCX24 Stock'}, {id: 'b', name: 'Night Crawl'}], CC, W);
assert.deepEqual(rows.map(r => [r.cc?.id || r.name, r.on, r.index, r.inSeason]), [['cc-stock', true, 0, true], ['cc-mod', false, -1, true], ['cc-18', false, -1, false], ['Night Crawl', true, 1, false]]);
// Form cleanup.
assert.equal(compClassList([{name: 'A'}, {name: ' a '}]), 'Two classes are called "a".');
assert.deepEqual(compClassList([{name: ' B ', scale: '1/99', feeAdult: '-3'}, {name: ''}]), [{id: 'cc-b', name: 'B', scale: '', feeAdult: 0, feeYoung: 0, rules: ''}]);
console.log('classes ok');
