import {moveEntry, moveRuns, addEntry, lastEntry} from '../public/lib/moveentry.js';
import {freshId} from '../public/lib/runmatch.js';
import {slotLabel, slotCar} from '../public/lib/youth.js';
import assert from 'node:assert/strict';
const rid = (k, i) => `u_${k}_${i}`, runsFor = (map, runs, moved) => moveRuns(map, rid, (k, i) => freshId({id: 'u'}, k, Object.keys(runs).map(id => ({id})), i), runs, moved), who = (e, k) => Array.from({length: e.counts[k] || 0}, (_, i) => [slotLabel(e, k, i), slotCar(e, k, i)?.id || '']);
const after = (e, r) => ({...e, ...r.entry});
// One driver, one truck: Stock to Modified.
let e = {id: 'u', name: 'Pat', adult: true, self: {s: 1}, kidCounts: {}, counts: {s: 1}, carsFor: {s: {s0: {id: 'a', build: 'stock'}}}, cars: {s: {id: 'a'}}};
let r = moveEntry(e, 's', 0, 'm', {id: 'a', build: 'modified'});
assert.deepEqual(r.entry, {counts: {m: 1}, self: {m: 1}, kidCounts: {}, carsFor: {m: {s0: {id: 'a', build: 'modified'}}}, cars: {m: {id: 'a', build: 'modified'}}});
assert.deepEqual(r.map, [{from: {k: 's', i: 0}, to: {k: 'm', i: 0}}]);
let R = runsFor(r.map, {u_s_0: {id: 'u_s_0', classId: 's', k: 0, state: 'waiting', paid: true, tech: true}}, {classId: 'm', tech: false});
assert.deepEqual(R, {set: {u_m_0: {classId: 'm', k: 0, state: 'waiting', paid: true, tech: false}}, del: ['u_s_0']});
// A parent and two kids in Stock, one kid already in Modified: the parent moves, everyone keeps their own truck.
e = {id: 'u', name: 'Pat', adult: true, kidConsent: true, kidNames: ['Sam', 'Mia'], self: {s: 1}, kidCounts: {s: [1, 1], m: [0, 1]}, counts: {s: 3, m: 1}, carsFor: {s: {s0: {id: 'a'}, k0_0: {id: 'b'}, k1_0: {id: 'c'}}, m: {k1_0: {id: 'd'}}}};
r = moveEntry(e, 's', 0, 'm');
assert.deepEqual(who(after(e, r), 's'), [['Sam', 'b'], ['Mia', 'c']]); assert.deepEqual(who(after(e, r), 'm'), [['Pat', 'a'], ['Mia', 'd']]);
R = runsFor(r.map, {u_s_0: {uid: 'u', n: 'Pat'}, u_s_1: {uid: 'u', n: 'Sam'}, u_m_0: {uid: 'u', n: 'Mia'}}, {classId: 'm'});
assert.deepEqual(R, {set: {u_m_1: {uid: 'u', n: 'Pat', k: 0, classId: 'm'}}, del: ['u_s_0']}, 'only the parent\u2019s run changes; the others keep theirs');
// Someone else in the family having run doesn't stop the move; the entry itself having run does.
assert.equal(runsFor(r.map, {u_m_0: {n: 'Mia', state: 'done'}, u_s_1: {n: 'Sam', state: 'done'}}, {}).busy, undefined);
assert.equal(runsFor(r.map, {u_s_0: {n: 'Pat', state: 'called'}}, {}).busy.n, 'Pat');
r = moveEntry(e, 's', 2, 'm'); assert.deepEqual(who(after(e, r), 'm'), [['Mia \u00b7 truck 1', 'd'], ['Mia \u00b7 truck 2', 'c']]);
// Driver says no: out of the class.
r = moveEntry(e, 's', 1, null); assert.deepEqual(who(after(e, r), 's'), [['Pat', 'a'], ['Mia', 'c']]); assert.deepEqual(r.entry.kidCounts.s, [0, 1]);
assert.deepEqual(runsFor(r.map, {u_s_1: {n: 'Sam'}}), {set: {}, del: ['u_s_1']});
// Walk-ins only have counts. The adult's own entry moves without extra bookkeeping; a youth driver's needs it.
const w = {id: 'u', name: 'Wes', adult: true, counts: {s: 2}};
r = moveEntry({...w, counts: {s: 1}}, 's', 0, 'm', {id: '', number: '5'}); assert.deepEqual(r.entry, {counts: {m: 1}, carsFor: {m: {s0: {id: '', number: '5'}}}});
r = moveEntry(w, 's', 1, 'm'); assert.deepEqual([who(after(w, r), 's'), who(after(w, r), 'm')], [[['Wes', '']], [['Youth Driver 1', '']]]);
assert.equal(moveEntry(w, 's', 5, 'm'), null);
// Adding: the driver's own entry goes before the youth drivers', whose runs stay put.
const fam = {id: 'u', name: 'Pat', adult: true, young: 1, kidConsent: true, kidNames: ['Sam'], self: {}, kidCounts: {}, counts: {}};
r = addEntry(fam, 's', 0); assert.deepEqual(r.entry, {counts: {s: 1}, carsFor: {}, self: {}, kidCounts: {s: [1]}}); assert.deepEqual(r.map, [{from: null, to: {k: 's', i: 0}}]);
let f2 = after(fam, r); r = addEntry(f2, 's'); f2 = after(f2, r); assert.deepEqual(who(f2, 's'), [['Pat', ''], ['Sam', '']]);
assert.deepEqual(r.map, [{from: null, to: {k: 's', i: 0}}, {from: {k: 's', i: 0}, to: {k: 's', i: 1}}]);
assert.deepEqual(runsFor(r.map, {u_s_0: {n: 'Sam', state: 'done'}}), {set: {}, del: []});
assert.deepEqual([lastEntry(f2, 's'), lastEntry(f2, 's', 0), lastEntry(f2, 'm')], [0, 1, -1]);
// A walk-in of 17 or younger from before this: all their entries are their own, under their own name.
const teen = {id: 'u', name: 'Riley Young', adult: false, counts: {s: 1}}; assert.deepEqual(who(teen, 's'), [['Riley Young', '']]);
f2 = after(teen, addEntry(teen, 's')); assert.deepEqual(f2.counts, {s: 2}); assert.equal(f2.self, undefined); assert.deepEqual(who(f2, 's').map(x => x[0]), ['Riley Young \u00b7 truck 1', 'Riley Young \u00b7 truck 2']);
console.log('moveentry ok');
