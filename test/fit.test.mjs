import {cleanCars, truckSnap, guessFit, cleanFit, fitOf, fitText, fits, modelHit, groupTrucks, moveTargets, stockHint, cleanBuild, rightScale, enteredCars, scaleOn, setAllScale, setClassScale} from '../public/lib/fit.js';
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
assert.deepEqual(fitOf({name: 'SCX30 Stock', fit: {scales: ['1/24', 'bogus'], build: 'x', not: ' Capra ,, Apex'}}), {scales: ['1/24'], build: 'any', only: [], not: [{brand: '', kit: 'Capra'}, {brand: '', kit: 'Apex'}]}, 'saved settings win over the name');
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
assert.deepEqual(modelHit({brand: 'Axial', kit: 'UTB18 Capra'}, 'Capra UTB18'), {brand: '', kit: 'Capra UTB18'});
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Axial', kit: 'UTB18 Capra'}, c18).ok, false);
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Redcat', kit: 'Ascent-18'}, c18).ok, true, 'the plain Ascent is fine');
assert.equal(fits({scale: '1/18', build: 'stock', brand: 'Redcat', kit: 'Ascent-18', body: 'Apex'}, c18).ok, false);
assert.deepEqual(modelHit({model: 'Axial SCX30'}, 'scx 30'), {brand: 'Axial', kit: 'SCX30'});
// Text from before the menus becomes menu choices where it names one model; the rest stays as words.
assert.deepEqual(cleanCars('Capra, Ascent 18 Apex, UTB18 Capra; Traxxas'), [{brand: '', kit: 'Capra'}, {brand: 'Redcat Racing', kit: 'Ascent-18 Apex'}, {brand: 'Axial', kit: 'UTB18 Capra'}, {brand: 'Traxxas', kit: ''}]);
assert.deepEqual(cleanCars([{brand: 'Axial', kit: 'SCX24'}, {brand: 'Axial', kit: 'SCX24'}, {brand: '', kit: ' '}, {brand: 'bogus', kit: ''}, null]), [{brand: 'Axial', kit: 'SCX24'}], 'no doubles, no empty ones');
// Exactly that model, a whole brand, a typed model, a typed truck.
const RR = 'Redcat Racing', plain = {brand: RR, kit: 'Ascent-18'}, apex = {brand: RR, kit: 'Ascent-18 Apex'}, hit = (car, x) => !!modelHit(car, [x]);
assert.deepEqual([hit(plain, plain), hit(apex, apex), hit(plain, apex), hit(apex, plain), hit({...plain, body: 'Apex'}, apex), hit({model: 'redcat ascent 18 apex'}, apex)], [true, true, false, false, true, true]);
assert.deepEqual([hit(apex, {brand: RR, kit: ''}), hit({brand: RR, kit: 'New one'}, {brand: RR, kit: ''}), hit({brand: 'Axial', kit: 'SCX24'}, {brand: RR, kit: ''})], [true, true, false]);
assert.deepEqual([hit({brand: 'Axial', kit: 'Mini 2'}, {brand: 'Axial', kit: 'mini2'}), hit({brand: 'Losi', kit: 'Mini2'}, {brand: '', kit: 'Mini 2'}), hit({brand: 'Losi', kit: 'Mini 24'}, {brand: '', kit: 'Mini 2'}), hit({brand: 'Traxxas', kit: 'TRX-4M'}, {brand: 'Traxxas', kit: 'TRX-4'})], [true, true, false, false]);
const ban = cleanFit({not: [apex, {brand: 'Axial', kit: ''}]}), b1 = fits(truckSnap({...plain, body: 'Apex', model: 'Redcat Racing Ascent-18 Apex', scale: '1/18'}), ban);
assert.deepEqual([b1.ok, b1.banned, b1.why], [false, true, 'Redcat Racing Ascent-18 Apex isn\u2019t allowed in this class'], 'an entry keeps enough to tell at check-in');
assert.equal(fits({brand: 'Axial', kit: 'SCX24'}, ban).why, 'Axial trucks aren\u2019t allowed in this class'); assert.equal(fits({...apex, allowed: true}, ban).ok, true, 'an organizer allowed it');
assert.ok(!fits(apex, cleanFit({only: 'SCX24'})).banned, 'not on the only list = a warning'); assert.equal(groupTrucks([apex], ban).ban.length, 1); assert.match(fitText(ban), /not Redcat Racing Ascent-18 Apex or any Axial$/);
assert.equal(fits(t({build: 'stock'}), cleanFit({only: 'SCX24'})).ok, false);
const gr = groupTrucks([t({id: 'a', build: 'stock'}), t({id: 'b'}), t({id: 'c', scale: '1/18'})], stock);
assert.deepEqual([gr.yes.map(x => x.car.id), gr.ask.map(x => x.car.id), gr.no.map(x => x.car.id)], [['a'], ['b'], ['c']]);
// Where a modified truck goes: the Modified twin first.
const K = ['Small Tile MAX', '1/24th Scale Modified', 'SCX30 Stock', 'SCX30 Modified'].map((name, i) => ({id: 'k' + i, name, fit: guessFit(name)}));
assert.deepEqual(moveTargets(K[2], K, t({build: 'modified'})).map(k => k.name), ['SCX30 Modified', 'Small Tile MAX', '1/24th Scale Modified']);
assert.match(stockHint('1/32'), /tires from another box stock truck/); assert.match(stockHint('1/18'), /scale tires/);
assert.equal(cleanBuild('x'), '');
// Only trucks of the right scale: no scale stays, another scale goes, and what's already entered stays.
const mixed = [t({id: 'a'}), t({id: 'b', scale: '1/18'}), t({id: 'c', scale: ''}), t({id: 'd', scale: 'Other'})], ids = (f, keep) => rightScale(mixed, cleanFit(f), keep).map(x => x.id).join('');
assert.deepEqual([ids({scales: ['1/30', '1/32']}), ids({scales: ['1/30', '1/32']}, ['b']), ids({}), ids({scales: ['1/24']})], ['ac', 'abc', 'abcd', 'c']);
const was = {carsFor: {k: {s0: {id: 'b'}, k0_0: {id: ''}}}, cars: {z: {id: 'd'}}};
assert.deepEqual([enteredCars(was, 'k'), enteredCars(was, 'z'), enteredCars({...was, withdrawn: true}, 'k'), enteredCars(null, 'k')], [['b'], ['d'], [], []]);
// The switch for every class, and one per class.
const ev = {classes: [{id: 'a', s: 1}, {id: 'b', s: 1}, {id: 'open'}]}, lim = k => !!k.s, on = () => ev.classes.map(k => Number(scaleOn(ev, k))).join('');
assert.equal(on(), '000'); setAllScale(ev, true); assert.equal(on(), '111');
setClassScale(ev, ev.classes[0], false, lim); assert.deepEqual([on(), ev.scaleOnly], ['011', true]);
setClassScale(ev, ev.classes[1], false, lim); assert.deepEqual([on(), ev.scaleOnly, 'scaleOnly' in ev.classes[0]], ['000', false, false], 'all off again = the event is off');
setClassScale(ev, ev.classes[1], true, lim); assert.equal(on(), '010'); setAllScale(ev, false); assert.equal(on(), '000');
console.log('fit ok');
