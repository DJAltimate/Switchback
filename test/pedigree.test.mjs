import {pedigreeFrom, mergePedigree, pedigreeLine, pedigreeSummary} from '../public/lib/pedigree.js';
import assert from 'node:assert/strict';
const c1 = {name: 'MRR 1', start: '2026-12-05', vote: {state: 'done', winnerTrucks: {'1/24': {carId: 'car1'}}}}, c2 = {name: 'MRR 2', start: '2027-01-16', vote: {state: 'open', winnerTrucks: {'1/24': {carId: 'car1'}}}};
const rows = [{carId: 'car1', place: 1, of: 8, class: 'SCX24 Stock', c: c1}, {carId: 'car1', place: 5, class: 'SCX24 Stock', c: c2}, {carId: 'car2', place: 2, class: 'X', c: c2}, {carId: 'car1', place: 3, of: 6, class: 'Mod', c: c2}];
const p = pedigreeFrom(rows, [c1, c2], 'car1', 'Pat D.');
assert.deepEqual(p.map(x => [x.kind, x.event, x.place || x.scale]), [['result', 'MRR 1', 1], ['result', 'MRR 2', 3], ['bis', 'MRR 1', '1/24']], 'podiums only, and only confirmed votes');
const m = mergePedigree([{kind: 'result', event: 'Old', date: '2026-01-01', cls: 'A', place: 2, driver: ''}, p[0]], p);
assert.deepEqual(m.map(x => x.event), ['MRR 2', 'MRR 1', 'MRR 1', 'Old'], 'no repeats, newest first');
assert.equal(pedigreeLine(p[0]), '1st in SCX24 Stock, MRR 1 (2026-12) \u00b7 driven by Pat D.');
assert.equal(pedigreeLine({kind: 'bis', event: 'X', date: '', scale: '1/18', driver: ''}), 'Best in Show (1/18), X \u00b7 previous owner');
assert.equal(pedigreeSummary(m), '1 win \u00b7 3 podiums \u00b7 1 Best in Show');
console.log('pedigree ok');

// totals and titles that travel with a truck
import {recordOf as RO, recordTotals as RT, ownerMark as OM, mergePedigree as MP, pedigreeLine as PL, pedigreeSummary as PS} from '../public/lib/pedigree.js';
{
  const ok = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
  const S = (runs, wins = 0) => ({runs, events: runs, wins, podiums: wins, finished: runs, beat: runs, others: runs * 2});
  const a1 = RO(S(4, 1), {uid: 'a', carId: 'x', date: '2027-01-01', driver: 'Al B.'}), b = RO(S(2), {uid: 'b', carId: 'x', date: '2027-03-01'}), a2 = RO(S(7, 2), {uid: 'a', carId: 'x', date: '2027-05-01', driver: 'Al B.'});
  ok(RO(S(0), {uid: 'a', carId: 'x'}), null, 'never ran'); ok(JSON.stringify(a1).includes('"a"'), false, 'no account id in it');
  const l = MP(MP(MP([], [a1]), [b]), [a2]); ok(l.length, 2, 'an owner who had it twice has one record'); ok(RT(l).runs, 9); ok(RT(l, OM('a', 'x')).runs, 2); ok(RT([], ''), null);
  const bis = d => ({kind: 'bis', event: 'E', date: '2027-01-01', scale: '1/24', driver: d}); ok(MP([bis('Al B.')], [bis('Bo C.')])[0].driver, 'Al B.', 'a win stays with who won it');
  const many = Array.from({length: 230}, (_, i) => ({kind: 'result', event: 'E' + i, date: '2028-01-01', cls: 'C', place: 1, driver: ''})), big = MP([a1], many); ok(big.length, 200); ok(RT(big).runs, 4, 'totals are never cut off');
  ok(PL(b), '2 runs, 2 finished, beat 2 of 4 drivers \u00b7 previous owner'); ok(PL({kind: 'title', event: 'Winter', cls: '1/24', date: '2027-03-01', driver: 'Al B.'}), 'Champion in 1/24, Winter (2027-03) \u00b7 driven by Al B.');
  ok(PS([a1, {kind: 'title', event: 'W'}]), '1 title \u00b7 4 runs'); console.log('truck history ok');
}
