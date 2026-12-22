import {moveEntry, moveRuns} from '../public/lib/moveentry.js';
import {slotLabel, slotCar} from '../public/lib/youth.js';
import assert from 'node:assert/strict';
const rid = (k, i) => `u_${k}_${i}`, who = (e, k) => Array.from({length: e.counts[k] || 0}, (_, i) => [slotLabel(e, k, i), slotCar(e, k, i)?.id || '']);
const after = (e, r) => ({...e, ...r.entry});
// One driver, one truck: Stock to Modified.
let e = {id: 'u', name: 'Pat', adult: true, self: {s: 1}, kidCounts: {}, counts: {s: 1}, carsFor: {s: {s0: {id: 'a', build: 'stock'}}}, cars: {s: {id: 'a'}}};
let r = moveEntry(e, 's', 0, 'm', {id: 'a', build: 'modified'});
assert.deepEqual(r.entry, {counts: {m: 1}, self: {m: 1}, kidCounts: {}, carsFor: {m: {s0: {id: 'a', build: 'modified'}}}, cars: {m: {id: 'a', build: 'modified'}}});
assert.deepEqual(r.map, [{from: {k: 's', i: 0}, to: {k: 'm', i: 0}}]);
let R = moveRuns(r.map, rid, {u_s_0: {id: 'u_s_0', classId: 's', k: 0, state: 'waiting', paid: true, tech: true}}, 'm', {classId: 'm', tech: false});
assert.deepEqual(R, {set: {u_m_0: {classId: 'm', k: 0, state: 'waiting', paid: true, tech: false}}, del: ['u_s_0']});
// A parent and two kids in Stock, one kid already in Modified: the parent moves, everyone keeps their own truck.
e = {id: 'u', name: 'Pat', adult: true, kidConsent: true, kidNames: ['Sam', 'Mia'], self: {s: 1}, kidCounts: {s: [1, 1], m: [0, 1]}, counts: {s: 3, m: 1}, carsFor: {s: {s0: {id: 'a'}, k0_0: {id: 'b'}, k1_0: {id: 'c'}}, m: {k1_0: {id: 'd'}}}};
r = moveEntry(e, 's', 0, 'm');
assert.deepEqual(who(after(e, r), 's'), [['Sam', 'b'], ['Mia', 'c']]); assert.deepEqual(who(after(e, r), 'm'), [['Pat', 'a'], ['Mia', 'd']]);
R = moveRuns(r.map, rid, {u_s_0: {uid: 'u', n: 'Pat'}, u_s_1: {uid: 'u', n: 'Sam'}, u_m_0: {uid: 'u', n: 'Mia'}}, 'm', {classId: 'm'});
assert.deepEqual([R.set.u_m_0.n, R.set.u_m_1.n, R.set.u_s_0.n, R.set.u_m_0.classId, R.set.u_m_1.classId], ['Pat', 'Mia', 'Sam', 'm', undefined]);
assert.deepEqual(R.del, ['u_s_1']);
// A renumbered run that already ran stops the move; one that keeps its number doesn't.
assert.equal(moveRuns(r.map, rid, {u_m_0: {n: 'Mia', state: 'done'}}, 'm', {}).busy.n, 'Mia');
r = moveEntry(e, 's', 2, 'm'); assert.deepEqual(who(after(e, r), 'm'), [['Mia \u00b7 truck 1', 'd'], ['Mia \u00b7 truck 2', 'c']]);
assert.equal(moveRuns(r.map, rid, {u_s_0: {state: 'done'}, u_m_0: {state: 'done'}}, 'm', {}).busy, undefined);
// Driver says no: out of the class.
r = moveEntry(e, 's', 1, null); assert.deepEqual(who(after(e, r), 's'), [['Pat', 'a'], ['Mia', 'c']]); assert.deepEqual(r.entry.kidCounts.s, [0, 1]);
assert.deepEqual(moveRuns(r.map, rid, {u_s_1: {n: 'Sam'}}, null, {}), {set: {}, del: ['u_s_1']});
// Walk-ins only have counts. The adult's own entry moves without extra bookkeeping; a youth driver's needs it.
const w = {id: 'u', name: 'Wes', adult: true, counts: {s: 2}};
r = moveEntry({...w, counts: {s: 1}}, 's', 0, 'm', {id: '', number: '5'}); assert.deepEqual(r.entry, {counts: {m: 1}, carsFor: {m: {s0: {id: '', number: '5'}}}});
r = moveEntry(w, 's', 1, 'm'); assert.deepEqual([who(after(w, r), 's'), who(after(w, r), 'm')], [[['Wes', '']], [['Youth Driver 1', '']]]);
assert.equal(moveEntry(w, 's', 5, 'm'), null);
console.log('moveentry ok');
