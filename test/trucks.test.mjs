import assert from 'node:assert/strict';
import {listModel, truckModel, SCALES, BRANDS, OTHER, CUSTOM, modelsOf, findModel, truckText, truckFields, matchTruck, pendingMatch, sortTrucks} from '../public/lib/trucks.js';
// The list
assert.equal(BRANDS.length, 15); assert.equal(BRANDS[0], 'Axial'); assert.equal(BRANDS.at(-1), 'Vanquish');
assert.equal(BRANDS.flatMap(modelsOf).length, 137);
for (const b of BRANDS) { const n = modelsOf(b).map(m => m.name); assert.equal(new Set(n).size, n.length, b); for (const m of modelsOf(b)) assert.match(m.scale, /^1\/\d+$/); }
assert.equal(findModel('Axial', 'SCX30').scale, '1/30'); assert.equal(findModel('Axial', 'SCX10 II').older, true);
// Every listed model matches itself, written with its brand
for (const b of BRANDS) for (const m of modelsOf(b)) { const r = matchTruck(`${b} ${m.name}`, m.scale); assert.deepEqual([r.brand, r.kit, r.body], [b, m.name, ''], `${b} ${m.name}`); }
// Old text
const m = (t, s) => { const r = matchTruck(t, s); return [r.brand, r.kit, r.body, r.scale]; };
assert.deepEqual(m('Axial SCX24 Bronco'), ['Axial', 'SCX24', 'Bronco', '1/24']);
assert.deepEqual(m('scx-10 iii base camp'), ['Axial', 'SCX10 III', 'base camp', '1/10']);
assert.deepEqual(m('SCX10.2 Deadbolt'), ['Axial', 'SCX10 II', 'Deadbolt', '1/10']);
assert.deepEqual(m('Traxxas TRX4M Defender'), ['Traxxas', 'TRX-4M', 'Defender', '1/18']);
assert.deepEqual(m('trx 4 sport'), ['Traxxas', 'TRX-4 Sport', '', '1/10']);
assert.deepEqual(m('FMS FCX24 K5 Blazer 1/24th scale'), ['FMS', 'FCX24', 'K5 Blazer', '1/24']);
assert.deepEqual(m('Element Enduro Sendero'), ['Element RC', 'Enduro', 'Sendero', '1/10']);
assert.deepEqual(m('Capra', '1/18'), ['Axial', 'UTB18 Capra', '', '1/18']);
assert.deepEqual(m('RC4WD Trail Finder 2', '1/24'), ['RC4WD', 'Trail Finder 2 (1/24)', '', '1/24']);
assert.deepEqual(m('RC4WD Trail Finder 2'), ['RC4WD', 'Trail Finder 2', '', '1/10']);
assert.deepEqual(m('Axial SCX24 with Furitek motor'), ['Axial', 'SCX24', 'with Furitek motor', '1/24']);
assert.deepEqual(m('Axial'), ['Axial', '', '', '']);
assert.deepEqual(m('Axial prototype', '1/24'), ['Axial', 'prototype', '', '1/24']);
// Nothing clear: word for word under Other, and everyday words don't guess a brand
assert.deepEqual(m('My  venture build'), [OTHER, 'My venture build', '', '']);
assert.deepEqual(m('Capra'), [OTHER, 'Capra', '', ''], 'two sizes, no scale: ask');
assert.deepEqual(m('Losi Mini 1:18'), [OTHER, 'Losi Mini 1:18', '', '1/18']);
assert.equal(matchTruck(''), null);
assert.equal(pendingMatch({brand: 'Axial', kit: 'SCX24', model: 'Axial SCX24'}), null); assert.equal(pendingMatch({model: ''}), null);
assert.equal(pendingMatch({model: 'SCX24', scale: '1/18'}).listScale, '1/24');
// The Ascent-18 Apex is its own model, also on trucks saved before it was
assert.deepEqual(m('Redcat Ascent 18 Apex'), ['Redcat Racing', 'Ascent-18 Apex', '', '1/18']); assert.deepEqual(m('ascent18 apex red'), ['Redcat Racing', 'Ascent-18 Apex', 'red', '1/18']);
assert.deepEqual(m('Redcat Ascent-18 red Apex'), ['Redcat Racing', 'Ascent-18 Apex', 'red', '1/18']); assert.deepEqual(m('Redcat Ascent-18'), ['Redcat Racing', 'Ascent-18', '', '1/18']); assert.deepEqual(m('Redcat Ascent'), ['Redcat Racing', 'Ascent', '', '1/10']);
assert.equal(m('Apex build')[0], OTHER, 'the word alone could be anything');
assert.deepEqual(listModel({brand: 'Redcat Racing', kit: 'Ascent-18', body: 'APEX blue', name: 'x'}), {brand: 'Redcat Racing', kit: 'Ascent-18 Apex', body: 'blue', name: 'x'});
assert.equal(truckFields({brand: 'Redcat Racing', kit: 'Ascent-18', body: 'Apex'}).model, 'Redcat Racing Ascent-18 Apex');
const tm = c => { const r = truckModel(c); return `${r.brand}|${r.kit}`; };
assert.equal(tm({brand: 'Redcat Racing', kit: 'Ascent-18', body: 'Apex'}), 'Redcat Racing|Ascent-18 Apex'); assert.equal(tm({brand: 'Redcat', kit: 'Ascent 18 apex', model: 'Redcat Ascent 18 apex'}), 'Redcat Racing|Ascent-18 Apex');
assert.equal(tm({model: 'Capra', scale: '1/18'}), 'Axial|UTB18 Capra'); assert.equal(tm({brand: CUSTOM, kit: 'UTB18 Capra', model: 'Custom Build (UTB18 Capra chassis)'}), 'Axial|UTB18 Capra', 'a custom build goes by its chassis');
assert.equal(tm({brand: 'Axial', kit: 'SCX24', body: 'Capra cage', scale: '1/24'}), 'Axial|SCX24'); assert.equal(tm({brand: 'Axial', kit: 'prototype', model: 'Axial prototype'}), 'Axial|'); assert.equal(tm({}), '|'); assert.equal(tm(null), '|');
// Saving
assert.deepEqual(truckFields({brand: 'Axial', kit: 'SCX24', body: ' Bronco '}), {brand: 'Axial', kit: 'SCX24', body: 'Bronco', typed: false, scale: '1/24', model: 'Axial SCX24 Bronco'});
assert.deepEqual(truckFields({brand: 'axial', kit: 'scx-30', scale: ''}), {brand: 'Axial', kit: 'SCX30', body: '', typed: false, scale: '1/30', model: 'Axial SCX30'}, 'typed, but on the list');
assert.equal(truckFields({brand: 'Axial', kit: 'SCX24', keepScale: '1/18'}).scale, '1/18');
assert.deepEqual(truckFields({brand: 'Losi', kit: 'Mini', scale: '1/18'}), {brand: 'Losi', kit: 'Mini', body: '', typed: true, scale: '1/18', model: 'Losi Mini'});
assert.equal(truckText({brand: CUSTOM, kit: 'SCX24'}), 'Custom Build (SCX24 chassis)'); assert.equal(truckText({brand: OTHER, kit: 'Old text'}), 'Old text');
// Sorting
const cars = [{name: 'B', number: '10', scale: '1/24', brand: 'Traxxas', kit: 'x'}, {name: 'a', number: '2', scale: '1/24', brand: 'Axial', kit: 'SCX24'}, {name: 'C', number: '', scale: '1/30', brand: 'Axial', kit: 'SCX30'}, {name: 'D', number: '5', scale: '1/16', brand: CUSTOM, kit: ''}, {name: 'E', number: '7', scale: '', brand: ''}, {name: 'F', number: '1', scale: '1/6', brand: 'Axial', kit: 'SCX6'}];
const s = o => sortTrucks(cars, o).map(g => [g.scale, g.cars.map(c => c.name).join('')]);
assert.deepEqual(s({}), [['1/30', 'C'], ['1/24', 'aB'], ['1/6', 'F'], ['Other', 'D'], ['', 'E']]);
assert.deepEqual(s({desc: true}), [['1/6', 'F'], ['1/24', 'aB'], ['1/30', 'C'], ['Other', 'D'], ['', 'E']]);
assert.deepEqual(s({by: 'num', group: false}), [[null, 'FaDEBC']]);
assert.deepEqual(s({by: 'num', group: false, desc: true}), [[null, 'BEDaFC']]);
assert.deepEqual(s({by: 'num', desc: true})[1], ['1/24', 'Ba']);
assert.deepEqual(s({by: 'name', group: false}), [[null, 'aBCDEF']]); assert.deepEqual(s({by: 'name', group: false, desc: true}), [[null, 'FEDCBa']]);
assert.equal(SCALES.length, 10); assert.deepEqual(sortTrucks([], {}), []);
console.log('trucks ok');
