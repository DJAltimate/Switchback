import {planSchedule, lastNames, sameFamily, cycleTimes, orderChanged} from '../public/lib/schedule.js';
import assert from 'node:assert/strict';

const M = 60e3, now = 1_000_000_000;
const courses = [{id: 'c1'}, {id: 'c2'}];
const R = (id, uid, courseId, seq, o = {}) => ({id, uid, courseId, classId: 'k' + courseId, state: 'waiting', present: true, seq, display: uid, ...o});
const names = {A: 'Amy Smith', B: 'Bo Jones', C: 'Cy Smith', D: 'Di Brown', E: 'Ed Green', J1: 'Jan Smith', J2: 'Kim Lee', J3: 'Lou Park', J4: 'Max Ortiz'};
const nameOf = u => names[u] || '';
const cycle = {c1: 6 * M, c2: 6 * M};

// Last names
assert.deepEqual([...lastNames('Mary Ann Smith-Jones')], ['smith', 'jones']);
assert.deepEqual([...lastNames('Bob Smith Jr.')], ['smith']);
assert.equal(lastNames('Alton').size, 0);
assert.ok(sameFamily('Amy Smith', 'Jo Smith-Lee'));
assert.ok(!sameFamily('Amy Smith', 'Alton'));

// 1. A driver in two classes is not run back to back; others go between.
let p = planSchedule({now, courses: [{id: 'c1'}], cycle, runs: [R('a1', 'A', 'c1', 1), R('a2', 'A', 'c1', 2), R('b1', 'B', 'c1', 3), R('d1', 'D', 'c1', 4)], minGap: 2});
assert.deepEqual(p.rows.map(r => r.id), ['a1', 'b1', 'd1', 'a2']);
// ...and across courses: A on c1 then c2 at the same time is impossible.
p = planSchedule({now, courses, cycle, runs: [R('a1', 'A', 'c1', 1), R('a2', 'A', 'c2', 2), R('b2', 'B', 'c2', 3), R('d2', 'D', 'c2', 4), R('e2', 'E', 'c2', 5)], minGap: 2});
const a1 = p.rows.find(r => r.id === 'a1'), a2 = p.rows.find(r => r.id === 'a2');
assert.ok(a2.start - a1.end >= 2 * 6 * M - 1000, 'two runs of time between A\'s runs');
assert.deepEqual(p.rows.filter(r => r.courseId === 'c2').map(r => r.id), ['b2', 'd2', 'e2', 'a2']);

// 2. A run moved by hand is not jumped over; if it breaks the gap it is flagged, not moved.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, runs: [R('a1', 'A', 'c1', 1), R('a2', 'A', 'c1', 2, {pinOrder: true}), R('b1', 'B', 'c1', 3)], minGap: 2});
assert.deepEqual(p.rows.map(r => r.id), ['a1', 'a2', 'b1']);
assert.ok(p.rows[1].flags.includes('tight'));

// 3. Judges stay on their course, and a judge never scores a family member: J1 Smith is seated on c1, A Smith runs.
p = planSchedule({now, courses, cycle, nameOf, runs: [R('b1', 'B', 'c1', 1), R('a1', 'A', 'c1', 2), R('d1', 'D', 'c1', 3)],
  onDuty: ['J1', 'J2', 'J3'], seats: {c1: ['J1'], c2: ['J2']}, balance: 0});
const row = id => p.rows.find(r => r.id === id);
assert.deepEqual(row('b1').judges, ['J1']);
assert.deepEqual(row('a1').judges, ['J3']); assert.deepEqual(row('a1').swap, [true]); assert.ok(row('a1').flags.includes('swap-in'));
assert.deepEqual(row('d1').judges, ['J1'], 'J1 goes back to their seat after the swap');

// 4. Two-judge mode: two different judges, neither family.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, slots: 2, runs: [R('c1r', 'C', 'c1', 1)], onDuty: ['J1', 'J2', 'J3'], seats: {c1: ['J1', 'J2']}});
assert.deepEqual(p.rows[0].judges, ['J3', 'J2']);

// 5. Even load: a standby judge rotates in once the seated judge has done `balance` more runs, then stays on that course.
const many = Array.from({length: 10}, (_, i) => R('r' + i, 'D' + i, 'c1', i));
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: many, onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 3});
const per = {}; p.rows.forEach(r => per[r.judges[0]] = (per[r.judges[0]] || 0) + 1);
assert.ok(Math.abs(per.J2 - per.J3) <= 3, JSON.stringify(per));
const switches = p.rows.filter((r, i) => i && r.judges[0] !== p.rows[i - 1].judges[0]).length;
assert.ok(switches <= 4, 'judges work blocks, not every other run');

// 6. Hand-picked judges stay with the run when it moves, unless they can't (signed out).
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('b1', 'B', 'c1', 1, {judges: ['J3'], judgesPinned: true}), R('d1', 'D', 'c1', 2)], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 0});
assert.deepEqual(p.rows[0].judges, ['J3']);
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('b1', 'B', 'c1', 1, {judges: ['J4'], judgesPinned: true})], onDuty: ['J2'], seats: {c1: ['J2']}});
assert.deepEqual(p.rows[0].judges, ['J2']); assert.ok(p.rows[0].flags.includes('judge-changed'));

// 7. A judge who is also driving is not scheduled to judge while they're at the line.
names.J2 = 'Kim Lee';
p = planSchedule({now, courses, cycle, nameOf, runs: [R('x1', 'J2', 'c2', 1), R('b1', 'B', 'c1', 2)], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 0});
assert.deepEqual(p.rows.find(r => r.id === 'b1').judges, ['J3']);

// 8. Cycle times from history, and order-change detection.
const hist = [0, 7, 13, 20].map((m, i) => ({courseId: 'c1', state: 'done', calledAt: now + m * M, id: 'h' + i}));
assert.equal(cycleTimes(hist, [{id: 'c1'}]).c1, 7 * M);
const o1 = [{id: 'a', courseId: 'c1'}, {id: 'b', courseId: 'c1'}, {id: 'c', courseId: 'c1'}];
assert.ok(!orderChanged(o1, o1.slice(1), 'c'), 'someone ahead finishing is not a change');
assert.ok(orderChanged(o1, [o1[0], {id: 'w', courseId: 'c1'}, o1[1], o1[2]], 'c'), 'a walk-in put ahead is a change');
assert.ok(orderChanged(o1, [o1[2], o1[0], o1[1]], 'c'), 'moved up is a change');
// 9. A run that just finished counts: the driver's next run waits for their rest, even on another course.
p = planSchedule({now, courses, cycle, runs: [R('a1', 'A', 'c1', 1, {state: 'done', finishedAt: now - M}), R('a2', 'A', 'c2', 2), R('b2', 'B', 'c2', 3)], minGap: 2});
assert.deepEqual(p.rows.map(r => r.id), ['b2', 'a2']);
assert.equal(p.rows.find(r => r.id === 'a2').restUntil, now - M + 12 * M);
// ...and with nobody else in line, the course waits rather than running them back to back.
p = planSchedule({now, courses: [{id: 'c2'}], cycle, runs: [R('a1', 'A', 'c1', 1, {state: 'done', finishedAt: now}), R('a2', 'A', 'c2', 2)], minGap: 2});
assert.equal(p.rows[0].start, now + 12 * M); assert.ok(!p.rows[0].flags.includes('tight'));
// 10. No standby judge: a judge on a quiet course trades seats with the busy course's judge to even out the load.
const busy = Array.from({length: 12}, (_, i) => R('q' + i, 'D' + i, 'c1', i)).concat([R('z1', 'E', 'c2', 99)]);
p = planSchedule({now, courses, cycle, nameOf, runs: busy, onDuty: ['J2', 'J3'], seats: {c1: ['J2'], c2: ['J3']}, balance: 3});
const cnt = {}; p.rows.forEach(r => r.judges.forEach(j => cnt[j] = (cnt[j] || 0) + 1));
assert.ok(Math.abs(cnt.J2 - cnt.J3) <= 4, 'loads evened across courses: ' + JSON.stringify(cnt));
// 11. Seat handoffs still show once a run is called (at the line, clock not started).
// Dress rehearsal 2026-12-19: a seated judge was never asked to give up the seat because the run was called first.
// a) The seated judge is driving in the called run: a standby judge is planned for it, and the seat shows a swap.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('x1', 'J2', 'c1', 1, {state: 'called', calledAt: now})], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 0});
assert.deepEqual(p.rows[0].judges, ['J3']); assert.deepEqual(p.rows[0].swap, [true]);
// b) Rotation: the standby judge due to take over keeps the called run, instead of it snapping back to the seated judge.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('y1', 'B', 'c1', 1, {state: 'called', calledAt: now})], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, loads: {J2: 6, J3: 0}, balance: 3});
assert.deepEqual(p.rows[0].judges, ['J3']); assert.deepEqual(p.rows[0].swap, [true]);
// c) A hand-picked judge is kept on a called run, and two-judge mode asks only the seat that changes.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, slots: 2, runs: [R('y1', 'B', 'c1', 1, {state: 'called', calledAt: now, judges: [null, 'J4'], judgesPinned: true})], onDuty: ['J2', 'J3', 'J4'], seats: {c1: ['J2', 'J3']}, balance: 0});
assert.deepEqual(p.rows[0].judges, ['J2', 'J4']); assert.deepEqual(p.rows[0].swap, [false, true]);
// d) Once the clock is running, it's whoever is in the seats: never swap mid-run.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('x1', 'J2', 'c1', 1, {state: 'running', calledAt: now})], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 0});
assert.deepEqual(p.rows[0].judges, ['J2']); assert.deepEqual(p.rows[0].swap, [false]);
// Youth drivers a parent brings share the parent's account (uid) but are their own drivers: siblings and the parent
// aren't held apart by the rest rule, and a course doesn't sit idle waiting on someone else's rest.
p = planSchedule({now, courses, cycle, minGap: 2, runs: [R('p1', 'P', 'c1', 1), R('z1', 'P', 'c1', 2, {kid: 0}), R('i1', 'P', 'c1', 3, {kid: 1}), R('i2', 'P', 'c2', 4, {kid: 1})]});
assert.deepEqual(p.rows.filter(r => r.courseId === 'c1').map(r => r.id), ['p1', 'z1', 'i1']);
assert.ok(p.rows.find(r => r.id === 'i2').start >= p.rows.find(r => r.id === 'i1').end, 'the family is never on two courses at once');
assert.equal(p.rows.find(r => r.id === 'z1').start, now + 6 * M, 'Zed follows his parent straight away');
// Two kids in line first on both courses: the second course takes the next driver, then the other kid.
p = planSchedule({now, courses, cycle, minGap: 2, runs: [R('k1', 'P', 'c1', 1, {kid: 0}), R('k2', 'P', 'c2', 1, {kid: 1}), R('b1', 'B', 'c2', 2), R('d1', 'D', 'c2', 3)]});
assert.deepEqual(p.rows.filter(r => r.courseId === 'c2').map(r => r.id)[0], 'b1'); { const [a, b] = ['k1', 'k2'].map(i => p.rows.find(r => r.id === i)); assert.ok(b.start >= a.end); }
// ...but the same youth driver still gets their rest between their own runs.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, minGap: 2, runs: [R('y1', 'P', 'c1', 1, {kid: 0}), R('y2', 'P', 'c1', 2, {kid: 0}), R('b1', 'B', 'c1', 3), R('d1', 'D', 'c1', 4)]});
assert.deepEqual(p.rows.map(r => r.id), ['y1', 'b1', 'd1', 'y2']);
// ...and a parent still never judges their own child's run.
p = planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, runs: [R('y1', 'J2', 'c1', 1, {kid: 0})], onDuty: ['J2', 'J3'], seats: {c1: ['J2']}, balance: 0});
assert.deepEqual(p.rows[0].judges, ['J3']);

// The line keeps the order it was last shown in. A has two classes; as the pace changes, only A may move back, and nobody trades back.
{
  const line = [R('a1', 'A', 'c2', 1), R('b1', 'B', 'c1', 1), R('d1', 'D', 'c1', 2), R('a2', 'A', 'c1', 3), R('e1', 'E', 'c1', 4), R('f1', 'F', 'c1', 5), R('g1', 'G', 'c1', 6)];
  const go = (runs, prev, c1 = 6, c2 = 6) => planSchedule({now, courses, cycle: {c1: c1 * M, c2: c2 * M}, runs, minGap: 2, prev}).rows, c1 = l => l.filter(r => r.courseId === 'c1').map(r => r.id).join(' ');
  const slow = go(line, null, 6, 9), fast = go(line, slow, 6, 3);
  assert.equal(c1(slow), 'b1 d1 e1 f1 a2 g1'); assert.equal(c1(go(line, null, 6, 3)), 'b1 d1 e1 a2 f1 g1', 'without the last order it would trade places');
  assert.equal(c1(fast), c1(slow), 'a change of pace alone moves nobody');
  assert.equal(c1(go(line, fast, 6, 14)), 'b1 d1 e1 f1 g1 a2', 'a driver who would not get their rest still moves back');
  // A move by hand counts even when it leaves the moved run's own seq as it was: a2 (3) dragged below g1.
  const seqs = [1, 2, 3, 4, 5, 6], want = ['b1', 'd1', 'e1', 'f1', 'g1', 'a2'], by = Object.fromEntries(line.map(r => [r.id, r])), T = [by.a1, ...want.map((id, i) => ({...by[id], seq: seqs[i], ...(id === 'a2' ? {pinOrder: true, movedAt: 5} : {})}))];
  assert.equal(c1(go(T, slow)), want.join(' '));
  const two = [R('x', 'X', 'c1', 5), R('y', 'Y', 'c1', 1)], shown = [{id: 'x', courseId: 'c1', seq: 5}, {id: 'y', courseId: 'c1', seq: 1}];
  assert.equal(c1(go(two, shown)), 'x y'); assert.equal(c1(go([{...two[0], pinOrder: true, movedAt: 9}, two[1]], shown)), 'y x', 'dragged down');
  // Sent back, just joined, and swapped to the front.
  assert.equal(c1(go([...line.map(r => r.id === 'b1' ? {...r, seq: 50} : r), R('n1', 'N', 'c1', 60)], slow)), 'd1 e1 f1 a2 g1 b1 n1');
  assert.equal(c1(go(line.map(r => r.id === 'g1' ? {...r, seq: 0} : r), slow)).split(' ')[0], 'g1');
  assert.equal(c1(go(line, slow.map(({seq, ...r}) => r))), c1(go(line)), 'rows saved before this existed are ignored');
}
console.log('schedule ok');
// 12. Empty judge seats, only on courses that still have runs to judge.
{
  const {openSeats} = await import('../public/lib/schedule.js');
  const runs = [R('a', 'A', 'c1', 1), R('b', 'B', 'c2', 2, {state: 'done'})];
  assert.deepEqual(openSeats({courses, seats: {c1: ['J1', null], c2: [null, null]}, slots: 2, runs}), [{courseId: 'c1', seat: 'second'}]);
  assert.deepEqual(openSeats({courses, seats: {c1: ['J1', 'J2']}, slots: 2, runs}), []);
  assert.deepEqual(openSeats({courses, seats: {}, slots: 1, runs: [R('x', 'A', 'c1', 1, {state: 'running'})]}), [{courseId: 'c1', seat: 'lead'}]);
  console.log('open seats ok');
}

// Rivals: a barred judge is swapped out for that run only, a hand-picked one is changed, and nobody is better than a rival.
{
  const barred = (j, r) => j === 'J2' && r.uid === 'B', plan = (onDuty, o = {}) => planSchedule({now, courses: [{id: 'c1'}], cycle, nameOf, barred, runs: [R('b1', 'B', 'c1', 1, o), R('d1', 'D', 'c1', 2)], onDuty, seats: {c1: ['J2']}, balance: 0}).rows;
  let q = plan(['J2', 'J3']); assert.deepEqual(q.map(r => r.judges[0]), ['J3', 'J2']); assert.ok(q[0].flags.includes('swap-in'));
  q = plan(['J2', 'J3'], {judges: ['J2'], judgesPinned: true}); assert.equal(q[0].judges[0], 'J3'); assert.ok(q[0].flags.includes('judge-changed'));
  q = plan(['J2']); assert.deepEqual(q.map(r => r.judges[0]), [null, 'J2']); assert.ok(q[0].flags.includes('no-judge'));
  q = plan(['J2', 'J3'], {state: 'called', calledAt: now}); assert.equal(q[0].judges[0], 'J3', 'also when the rival is already at the line');
  console.log('rivals ok');
}
