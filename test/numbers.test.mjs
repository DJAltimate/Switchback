import {normNumber, numberError, validNumber, numberDocId, keepMinimum, lapsed, seedClaims, wanted, clashes} from '../public/lib/numbers.js';
import assert from 'node:assert/strict';
assert.deepEqual(['04', ' 7 ', '999', '', '0', '1000', 'A1', '12b', '007'].map(normNumber), ['4', '7', '999', '', null, null, null, null, '7']);
assert.equal(numberError('A1'), '"A1" isn\u2019t a car number. Numbers are 1 to 999, digits only.');
assert.equal(numberError('12'), '');
assert.equal(validNumber('0'), false);
assert.equal(numberDocId('mrr', 'cc-stock', '7'), 'mrr~cc-stock~7');
// Keep: nothing to judge before two events, then half of two, then 60% rounded up.
assert.deepEqual([0, 1, 2, 3, 5, 8].map(keepMinimum), [0, 0, 1, 2, 3, 5]);
// Lapsed: amy ran 1 of 4 events, bo ran 3 of 4, cy claimed after two events and ran 1 of the 2 since.
const ran = {amy: 1, bo: 3, cy: 1}, claims = [{id: 'a', classId: 'k', holder: 'amy', at: 0}, {id: 'b', classId: 'k', holder: 'bo', at: 0}, {id: 'c', classId: 'k', holder: 'cy', at: Date.UTC(2027, 1, 1)}];
const out = lapsed(claims, '2026-12-01', (k, h) => ran[h], (k, since) => since >= '2027-02-01' ? 2 : 4);
assert.deepEqual(out.map(c => c.id), ['a']);
// Seed: first driver with each number in each class wins; event-only classes and bad numbers are skipped.
const seeds = seedClaims([
  {date: '2026-12-19', classes: [{id: 'x', compClassId: 'cc-a'}], runs: [{uid: 'bo', classId: 'x', carNumber: '7', driver: 'bo#self', display: 'Bo'}]},
  {date: '2026-12-05', classes: [{id: 'y', compClassId: 'cc-a'}, {id: 'z'}], runs: [{uid: 'amy', classId: 'y', carNumber: '07', driver: 'amy#self', display: 'Amy'}, {uid: 'cy', classId: 'z', carNumber: '9', driver: 'cy#self'}, {uid: 'dee', classId: 'y', carNumber: 'X', driver: 'dee#self'}]}]);
assert.deepEqual(seeds.map(s => [s.classId, s.num, s.holder]), [['cc-a', '7', 'amy#self']]);
// What a registration asks for, and clashes inside one family.
const w = wanted([{compClassId: 'cc-a', num: '07', holder: 'p#self'}, {compClassId: 'cc-a', num: '7', holder: 'p#kid:1'}, {compClassId: '', num: '5', holder: 'p#self'}, {compClassId: 'cc-b', num: '', holder: 'p#self'}]);
assert.deepEqual(w.map(s => s.classId + s.num + s.holder), ['cc-a7p#self', 'cc-a7p#kid:1']);
assert.deepEqual(clashes(w), ['cc-a~7']);
assert.equal(normNumber('666'), null, '666 is not allowed'); assert.equal(normNumber('0666'), null); assert.match(numberError('666'), /isn.t allowed/); assert.equal(normNumber('665'), '665');
console.log('numbers ok');
