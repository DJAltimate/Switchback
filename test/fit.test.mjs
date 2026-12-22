import {guessFit, cleanFit, fitOf, fitText, fits, modelHit, groupTrucks, moveTargets, stockHint, cleanBuild} from '../public/lib/fit.js';
import assert from 'node:assert/strict';
const g = n => { const f = guessFit(n); return [f.scales.join(' '), f.build]; };
// The Mini Rock Rumble class names, before and after the rename.
assert.deepEqual(g('SCX30 Stock'), ['1/32 1/30', 'stock']);
assert.deepEqual(g('1/30 & 1/32 Stock'), ['1/32 1/30', 'stock']);
assert.deepEqual(g('1/30 & 1/32 Modified'), ['1/32 1/30', 'any']);
assert.deepEqual(g('1/24th Scale Stock'), ['1/24', 'stock']);
assert.deepEqual(g('1/18th Scale Modified'), ['1/18', 'any']);
assert.deepEqual(g('Small Tile MAX'), ['1/32 1/30', 'any']);
assert.deepEqual(g('XL Tile MAX'), ['1/24 1/18', 'any']);
assert.deepEqual(g('Night Crawl'), ['', 'any']);
assert.deepEqual(fitOf({name: 'SCX30 Stock', fit: {scales: ['1/24', 'bogus'], build: 'x', not: ' Capra ,, Apex'}}), {scales: ['1/24'], build: 'any', only: '', not: 'Capra, Apex'}, 'saved settings win over the name');
assert.equal(fitText(guessFit('SCX30 Stock')), '1/30 and 1/32 \u00b7 box stock only');
assert.equal(fitText(cleanFit({not: 'Capra'})), 'Any scale \u00b7 stock or modified \u00b7 not Capra');
// Does it fit?
const stock = guessFit('SCX30 Stock'), mod = guessFit('SCX30 Modified'), t = x => ({scale: '1/30', model: 'Axial SCX30 Bronco', ...x});
assert.equal(fits(t({build: 'stock'}), stock).ok, true);
assert.equal(fits(t({scale: '1/32', build: 'stock'}), stock).ok, true);
assert.equal(fits(t({build: 'stock'}), mod).ok, true, 'box stock may enter Modified');
assert.equal(fits(t({}), mod).ok, true, 'no answer needed for Modified');
assert.equal(fits(t({build: 'modified'}), stock).ok, false);
assert.deepEqual([fits(t({}), stock).ok, fits(t({}), stock).ask], [null, 'build']);
assert.equal(fits(t({build: 'unsure'}), stock).ask, 'build');
assert.equal(fits(t({scale: '', build: 'stock'}), stock).ask, 'scale');
assert.match(fits(t({scale: '1/24', build: 'stock'}), stock).why, /1\/24.*1\/30 and 1\/32/);
// Models.
const c18 = cleanFit({scales: ['1/18'], build: 'stock', not: 'Capra, Ascent 18 Apex'});
assert.equal(modelHit({brand: 'Axial', kit: 'UTB18 Capra'}, 'Capra UTB18'), 'Capra UTB18');
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Axial', kit: 'UTB18 Capra'}, c18).ok, false);
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Redcat', kit: 'Ascent-18'}, c18).ok, true, 'the plain Ascent is fine');
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Redcat', kit: 'Ascent-18', body: 'Apex'}, c18).ok, false);
assert.equal(modelHit({model: 'Axial SCX30'}, 'scx 30'), 'scx 30');
assert.equal(fits(t({build: 'stock'}), cleanFit({only: 'SCX24'})).ok, false);
const gr = groupTrucks([t({id: 'a', build: 'stock'}), t({id: 'b'}), t({id: 'c', scale: '1/18'})], stock);
assert.deepEqual([gr.yes.map(x => x.car.id), gr.ask.map(x => x.car.id), gr.no.map(x => x.car.id)], [['a'], ['b'], ['c']]);
// Where a modified truck goes: the Modified twin first.
const K = ['Small Tile MAX', '1/24th Scale Modified', 'SCX30 Stock', 'SCX30 Modified'].map((name, i) => ({id: 'k' + i, name, fit: guessFit(name)}));
assert.deepEqual(moveTargets(K[2], K, t({build: 'modified'})).map(k => k.name), ['SCX30 Modified', 'Small Tile MAX', '1/24th Scale Modified']);
assert.match(stockHint('1/32'), /tires from another box stock truck/); assert.match(stockHint('1/18'), /scale tires/);
assert.equal(cleanBuild('x'), '');
console.log('fit ok');
