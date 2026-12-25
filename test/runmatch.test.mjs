// A run stays with the driver it was made for when the registration changes around it.
import {matchClass, leftoverIds, syncRuns, freshId, changeAlert} from '../public/lib/runmatch.js';
import assert from 'node:assert/strict';
const K = [{id: 's', name: 'Stock'}, {id: 'm_x', name: 'Modified'}];
const E = (o = {}) => ({id: 'u', name: 'Pat Lee', adult: true, young: 2, kidConsent: true, kidNames: ['Zoe', 'Sam'], kidIds: ['yz', 'ys'], self: {}, kidCounts: {}, counts: {}, carsFor: {}, ...o});
const run = (n, kid, o = {}, k = 's') => ({id: `u_${k}_${n}`, uid: 'u', classId: k, kid, kidId: ['yz', 'ys'][kid] || '', display: kid === null ? 'Pat L.' : `${['Zoe', 'Sam'][kid]} (Pat L.)`, state: 'waiting', ...o});
const ids = (e, runs, k = 's') => matchClass(e, k, runs).slots.map(s => [s.kid, s.id, !!s.run]);

// Sam had the class alone; Zoe joins ahead. Sam keeps the run, whatever its state, and Zoe gets a new number.
const both = E({kidCounts: {s: [1, 1]}, counts: {s: 2}});
for (const state of ['waiting', 'called', 'running', 'done']) assert.deepEqual(ids(both, [run(0, 1, {state})]), [[0, 'u_s_1', false], [1, 'u_s_0', true]]);
// The parent joins ahead of both.
assert.deepEqual(ids(E({self: {s: 1}, kidCounts: {s: [1, 1]}, counts: {s: 3}}), [run(0, 0), run(1, 1)]), [[null, 'u_s_2', false], [0, 'u_s_0', true], [1, 'u_s_1', true]]);
// Zoe is a brand-new youth driver put first on the form, so Sam's place moved from 0 to 1: known by id, and by name without one.
assert.deepEqual(ids(both, [run(0, 1, {kid: 0})]), [[0, 'u_s_1', false], [1, 'u_s_0', true]]);
assert.deepEqual(ids({...both, kidIds: ['', '']}, [run(0, 1, {kid: 0, kidId: ''})]), [[0, 'u_s_1', false], [1, 'u_s_0', true]]);
// Unnamed youth drivers go by their place, also when they get a name later.
assert.deepEqual(ids(E({kidCounts: {s: [1, 1]}, counts: {s: 2}}), [run(0, 1, {kidId: '', display: 'Youth Driver 2 (Pat L.)'})]), [[0, 'u_s_1', false], [1, 'u_s_0', true]]);
// A free number is used first; numbers taken by leftover runs aren't reused.
assert.deepEqual(ids(E({self: {s: 1}, counts: {s: 1}}), [run(0, 1, {state: 'done'})]), [[null, 'u_s_1', false]]);
assert.equal(freshId({id: 'u'}, 's', [run(0, null), run(1, null)], 0), 'u_s_2');
// Class ids with an underscore, and other people's runs, don't mix.
assert.deepEqual(matchClass(E({self: {m_x: 1}, counts: {m_x: 1}}), 'm_x', [run(0, null, {}, 'm_x'), {...run(0, null), id: 'u2_m_x_0'}]).left, []);

// Two trucks: a run follows its truck; without trucks, a run that already happened is kept over one in line.
const two = {self: {s: 1}, counts: {s: 1}}, cars = [run(0, null, {carId: 'a', state: 'done'}), run(1, null, {carId: 'b'})];
assert.equal(matchClass(E({...two, carsFor: {s: {s0: {id: 'b'}}}}), 's', cars).slots[0].id, 'u_s_1');
assert.equal(matchClass(E({...two, carsFor: {s: {s0: {id: 'a'}}}}), 's', cars).slots[0].id, 'u_s_0');
assert.equal(matchClass(E(two), 's', [run(0, null), run(1, null, {state: 'done'})]).slots[0].id, 'u_s_1');
// Only truck 2 has a run so far: it stays truck 2's. Old runs that don't say whose they are go by number.
assert.deepEqual(ids(E({self: {s: 2}, counts: {s: 2}}), [run(1, null)]), [[null, 'u_s_0', false], [null, 'u_s_1', true]]);
assert.deepEqual(ids(E({self: {s: 2}, counts: {s: 2}}), [{...run(1, null), kid: undefined}]), [[null, 'u_s_0', false], [null, 'u_s_1', true]]);
// A walk-in's run linked to an account still belongs to the walk-in's registration.
assert.equal(ids(E({self: {s: 1}, counts: {s: 1}}), [run(0, null, {uid: 'acct'})])[0][2], true);

// Dropped: waiting runs go, called and scored ones never do.
const drop = [run(0, 0), run(1, 1, {paid: true}), run(0, 1, {state: 'done'}, 'm_x')], left = E({kidCounts: {s: [1, 0]}, counts: {s: 1}});
let p = syncRuns(left, K, drop);
assert.deepEqual([p.del, p.set, p.added, p.removed.map(x => x.label)], [['u_s_1'], {}, [], ['Sam, Stock (was paid)', 'Sam, Modified (already ran, score kept)']]);
assert.deepEqual([...leftoverIds([left], K, [...drop, {id: 'r1', uid: 'u', state: 'waiting'}, {...run(0, null), id: 'gone_s_0'}])], ['u_s_1']);
assert.deepEqual([...leftoverIds([E({withdrawn: true})], K, drop)].sort(), ['u_s_0', 'u_s_1']);
assert.deepEqual([...leftoverIds([left], K, [run(1, 1, {state: 'called'})])], []);

// A waiting run follows a new place or name; a scored one is left exactly as it is.
p = syncRuns(both, K, [run(0, 1, {kid: 0}), run(1, 0, {state: 'done', kid: 1})]); assert.deepEqual([p.set, p.renamed, p.added], [{u_s_0: {kid: 1}}, [], []]);
p = syncRuns(E({kidNames: ['Zoe', 'Max'], kidIds: ['yz', 'ym'], kidCounts: {s: [0, 1]}, counts: {s: 1}}), K, [run(0, 1, {paid: true})]);
assert.deepEqual([p.set, p.del, p.renamed], [{u_s_0: {display: 'Max (Pat L.)', kidId: 'ym'}}, [], [{from: 'Sam', to: 'Max'}]]);
p = syncRuns(E({kidNames: ['Zoe', 'Max'], kidIds: ['yz', 'ym'], kidCounts: {s: [0, 1]}, counts: {s: 1}}), K, [run(0, 1, {state: 'done'})]);
assert.deepEqual([p.set, p.del, p.added[0].label], [{}, [], 'Max, Stock'], 'Sam already ran, so Max still has a run to do');
// Nothing to do when nothing changed, and doing it twice changes nothing more.
p = syncRuns(both, K, [run(0, 0), run(1, 1)]); assert.deepEqual([p.set, p.del, p.added, p.removed, p.renamed], [{}, [], [], [], []]);

assert.deepEqual(changeAlert(E(), {added: [{label: 'Zoe, Stock'}], removed: [{label: 'Sam, Stock (was paid)'}]}), {title: 'Registration changed: Pat Lee', body: 'Added: Zoe, Stock. Removed: Sam, Stock (was paid). Tick the new ones on Check-in.'});
assert.equal(changeAlert(E(), {withdrawn: true}).title, 'Pat Lee withdrew');
assert.ok(matchClass({id: 'e', self: {s: 1e9}, counts: {s: 1e9}}, 's', []).slots.length <= 42, 'a made-up count can\u2019t freeze the check-in desk');
console.log('runmatch ok');
