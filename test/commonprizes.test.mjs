import assert from 'node:assert/strict';
import {syncCommon, withNewClasses, boxId} from '../public/commonprizes.js';
const store = {}, db = {set: async (p, d, merge = true) => { store[p] = merge ? {...(store[p] || {}), ...d} : d; }, del: async p => { delete store[p]; }};
const prizes = () => Object.entries(store).filter(([k]) => k.includes('/prizes/')).map(([k, v]) => ({id: k.split('/').pop(), ...v}));
const costs = () => Object.fromEntries(Object.entries(store).filter(([k]) => k.includes('/prizeCosts/')).map(([k, v]) => [k.split('/').pop(), v.cost]));
const cls = [{id: 'a', name: 'Pro'}, {id: 'b', name: 'Stock'}];
let g = {id: 'g1', title: 'Trophy', kind: 'trophy', autoName: true, value: 20, cost: 8, ticks: {a: [1, 2, 3], b: [1]}, newClasses: true, seen: ['a', 'b']};
await syncCommon(db, 'e', g, cls, prizes(), costs(), (k, pl) => k === 'b' && pl === 1 ? {display: 'Bo'} : null);
assert.equal(prizes().length, 4);
assert.equal(store['contests/e/prizes/' + boxId('g1', 'a', 2)].title, 'Pro 2nd Place Trophy');
assert.equal(store['contests/e/prizes/' + boxId('g1', 'b', 1)].winner.display, 'Bo');   // class already final
assert.equal(costs()[boxId('g1', 'a', 1)], 8);
// edit the common prize: linked boxes follow, a customized one doesn't
store['contests/e/prizes/' + boxId('g1', 'a', 3)].linked = false;
g = {...g, value: 25, title: 'Plaque'};
let n = await syncCommon(db, 'e', g, cls, prizes(), costs());
assert.equal(store['contests/e/prizes/' + boxId('g1', 'a', 1)].value, 25);
assert.equal(store['contests/e/prizes/' + boxId('g1', 'a', 1)].title, 'Pro 1st Place Plaque');
assert.equal(store['contests/e/prizes/' + boxId('g1', 'a', 3)].value, 20);
assert.equal(store['contests/e/prizes/' + boxId('g1', 'b', 1)].winner.display, 'Bo');   // winner kept
assert.equal(n, 3);
assert.equal(await syncCommon(db, 'e', g, cls, prizes(), costs()), 0);   // nothing to do the second time
// untick: the box goes
g = {...g, ticks: {a: [1, 2, 3], b: []}};
await syncCommon(db, 'e', g, cls, prizes(), costs());
assert.ok(!store['contests/e/prizes/' + boxId('g1', 'b', 1)]);
// a class added later
const cls2 = [...cls, {id: 'c', name: 'Youth'}];
assert.deepEqual(withNewClasses(g, cls2), {ticks: {a: [1, 2, 3], b: [], c: [1, 2, 3]}, seen: ['a', 'b', 'c']});
assert.deepEqual(withNewClasses({...g, newClasses: false}, cls2).ticks.c, undefined);
assert.equal(withNewClasses({...g, seen: ['a', 'b', 'c']}, cls2), null);
console.log('commonprizes ok');
