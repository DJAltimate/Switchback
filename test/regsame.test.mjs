// An unchanged registration form must not count as a change (each save sends a confirmation email).
import assert from 'node:assert/strict';
import {formKey, sameTrucks} from '../public/lib/regsame.js';
const r = {first: 'Pat', last: 'Lee', adult: 'Yes, 18 or older', kidConsent: true, kidNames: ['Sam'], kidFirst: [true], setup: 'No', judge: 'no', ack: true, answers: {heard: 'YouTube', days: ['Fri', 'Sat']}};
const p = {nk: 1, self: {s: 1}, kidCounts: {s: [1]}}, key = (x = {}, y = {}) => formKey({...r, ...x}, {...p, ...y});
assert.equal(key(), key({first: ' Pat ', typed: true, freeAsk: undefined, kidNames: ['Sam', 'left over'], answers: {days: ['Sat', 'Fri'], heard: 'YouTube', note: '', ok: false}}, {self: {m: 0, s: 1}, kidCounts: {s: [1, 0], m: [0]}}), 'the same thing written another way');
for (const [x, y] of [[{first: 'Pam'}], [{adult: 'No, 17 or younger'}], [{setup: 'Yes, happy to help'}], [{judge: 'learn'}], [{freeAsk: true}], [{ack: false}], [{kidNames: ['Max']}], [{kidConsent: false}], [{kidFirst: [false]}],
  [{answers: {...r.answers, heard: 'Other'}}], [{answers: {...r.answers, days: ['Fri']}}], [{}, {self: {}}], [{}, {self: {s: 1, m: 1}}], [{}, {kidCounts: {s: [2]}}], [{}, {nk: 2}]]) assert.notEqual(key(), key(x, y), JSON.stringify([x, y]));
const t = {id: 't1', name: 'Bronco', number: '12', scale: '1/24', build: 'stock', brand: 'Axial', kit: 'SCX24', model: ''}, now = {s: {s0: t}};
assert.ok(sameTrucks(now, {s: {s0: {...t, allowed: true}}, m: {}})); assert.ok(sameTrucks({}, undefined)); assert.ok(sameTrucks(now, {s: {s0: {id: 't1', name: 'Bronco', number: 12}}}), 'saved before trucks kept their details');
for (const d of [{id: 't2'}, {name: 'Jeep'}, {number: '13'}, {scale: '1/18'}, {build: 'modified'}]) assert.ok(!sameTrucks(now, {s: {s0: {...t, ...d}}}), JSON.stringify(d));
assert.ok(!sameTrucks(now, {})); assert.ok(!sameTrucks({}, now)); assert.ok(!sameTrucks(now, {m: {s0: t}}));
console.log('regsame ok');
