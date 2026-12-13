import assert from 'node:assert/strict';
import {placeWinners, matchPrizes} from '../public/lib/prizes.js';
import {rankClass} from '../public/lib/scoring.js';
const S = (id, total, timeMs, extra = {}) => ({id, total, timeMs, status: 'final', display: id.toUpperCase(), classId: 'pro', ...extra});
const rows = rankClass([S('a', 10, 90000), S('b', 12, 80000), S('c', 12, 95000), S('d', 15, 60000), S('e', 20, 1000), S('x', 5, 1, {status: 'live'})]);
let n = 0; const t = (m, f) => { f(); n++; };
t('places by score then time, live runs ignored', () => { const w = placeWinners(rows); assert.deepEqual([w[1].row.id, w[2].row.id, w[3].row.id], ['a', 'b', 'c']); });
t('give to next place: everyone below moves up', () => { const w = placeWinners(rows, ['a']); assert.deepEqual([w[1].row.id, w[2].row.id, w[3].row.id], ['b', 'c', 'd']); });
t('true tie across places', () => {
  const r = rankClass([S('a', 10, 90000), S('b', 12, 80000), S('c', 12, 80000), S('d', 15, 1)]); const w = placeWinners(r);
  assert.equal(w[1].row.id, 'a'); assert.deepEqual(w[2].tie.map(x => x.id), ['b', 'c']); assert.deepEqual(w[3].tie.map(x => x.id), ['b', 'c']);
});
t('tie for 1st spills over', () => { const w = placeWinners(rankClass([S('a', 1, 5), S('b', 1, 5), S('c', 1, 5), S('d', 1, 5)])); assert.ok(w[1].tie && w[2].tie && w[3].tie); assert.equal(w[1].tie.length, 4); });
t('fewer than three finishers', () => { const w = placeWinners(rankClass([S('a', 1, 5)])); assert.ok(w[1] && !w[2] && !w[3]); });
t('match prizes, keep manual ones, report only changes', () => {
  const prizes = [{id: 'p1', award: {type: 'place', classId: 'pro', place: 1}}, {id: 'p1b', award: {type: 'place', classId: 'pro', place: 1}},
    {id: 'p2', award: {type: 'place', classId: 'pro', place: 2}, winner: {scoreId: 'b', source: 'auto'}},
    {id: 'p3', award: {type: 'place', classId: 'pro', place: 3}, winner: {scoreId: 'e', source: 'manual'}},
    {id: 'q', award: {type: 'place', classId: 'other', place: 1}}, {id: 's', award: {type: 'special', title: 'Hard luck'}}];
  const ch = matchPrizes(prizes, 'pro', rows, [], [{id: 'a', uid: 'U1'}], 7);
  assert.deepEqual(ch.map(c => c.id), ['p1', 'p1b'], 'two 1st-place prizes both go to the winner; p2 unchanged; manual and other classes untouched');
  assert.deepEqual(ch[0].winner, {scoreId: 'a', uid: 'U1', display: 'A', carNumber: '', source: 'auto', at: 7});
  const ch2 = matchPrizes(prizes.map(p => ({...p, winner: p.winner || (p.award.place === 1 ? {scoreId: 'a', source: 'auto'} : undefined)})), 'pro', rows, ['a']);
  assert.deepEqual(ch2.map(c => [c.id, c.winner.scoreId]), [['p1', 'b'], ['p1b', 'b'], ['p2', 'c']]);
});
console.log(`prizes: ${n} passed`);
