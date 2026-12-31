import assert from 'node:assert/strict';
import {syncCommon, withNewClasses, boxId, same, moveTo, otherSponsors} from '../public/commonprizes.js';
import {creditText, sponsorFields} from '../public/lib/credit.js';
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
// some places go to another sponsor: they keep it, and still follow the common prize for the rest
const at = pl => store['contests/e/prizes/' + boxId('g1', 'a', pl)];
g = {...g, sponsorId: 's1', sponsor: 'Print Farm', sponsorUrl: '', cosponsors: [{id: 's3', name: 'Coex3D', url: ''}], make: {needed: true, by: '2027-01-08'}};
await syncCommon(db, 'e', g, cls, prizes(), costs());
assert.equal(at(1).cosponsors[0].name, 'Coex3D');
at(2).make = {...at(2).make, status: 'progress'};
Object.assign(at(2), moveTo(at(2), g, {sponsorId: 's2', sponsor: 'Altimate RC', sponsorUrl: '', cosponsors: null}));
assert.equal(at(2).ownSponsor, true);
assert.equal(await syncCommon(db, 'e', g, cls, prizes(), costs()), 0);   // not put back
g = {...g, value: 30, sponsorId: 's4', sponsor: 'New Farm', make: {needed: true, by: '2027-01-09'}};
await syncCommon(db, 'e', g, cls, prizes(), costs());
assert.deepEqual([at(1).sponsor, at(2).sponsor, at(2).value, at(2).make.by, at(2).make.status], ['New Farm', 'Altimate RC', 30, '2027-01-09', 'progress']);
assert.deepEqual(otherSponsors(g, cls, prizes()), [['Altimate RC', ['Pro 2nd']], ['No sponsor', ['Pro 3rd']]]);   // 3rd was customized earlier
// back to the common sponsor; an approved photo from the sponsor who gave it up goes with them, but stays for a co-sponsor change
Object.assign(at(2), {photo: 'x', photoBy: 'sponsor'});
assert.equal(moveTo(at(2), g, {...sponsorFields(at(2)), cosponsors: [{id: '', name: 'Bo', url: ''}]}).photo, undefined);
Object.assign(at(2), moveTo(at(2), g, sponsorFields(g)));
assert.deepEqual([at(2).ownSponsor, at(2).photo, at(2).photoBy], [false, '', '']);
assert.equal(await syncCommon(db, 'e', g, cls, prizes(), costs()), 0);
assert.ok(same({a: 1, b: [{c: 2, d: ''}]}, {b: [{d: '', c: 2}], a: 1}) && same('', undefined) && !same([1, 2], [2, 1]));   // Firestore reorders keys
assert.equal(creditText({sponsor: 'A', cosponsors: [{name: 'B'}, {name: 'C'}]}), 'A, B and C');
assert.equal(creditText({}), '');
console.log('commonprizes ok');
