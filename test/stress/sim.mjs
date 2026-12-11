// Stress test: a full simulated contest run through the app's own scheduling, queue, scoring and two-judge logic.
// node test/stress/sim.mjs [seed] [--dump file.json]
// 30 contestants (8 of them also judge), 8 classes on 3 courses, two judges per run, Mini Rock Rumble rules.
import {planSchedule, cycleTimes, sameFamily} from '../../public/lib/schedule.js';
import {deriveQueue} from '../../public/lib/queue.js';
import {calcTotal, rankClass} from '../../public/lib/scoring.js';
import {compareCards, canFinalize, cardSig} from '../../public/lib/twojudge.js';
import {RULESETS} from '../../public/lib/rulesets.js';
import {writeFileSync} from 'node:fs';

const seed = Number(process.argv[2]) || 7, dumpAt = process.argv.indexOf('--dump');
let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), M = 60e3, S = 1e3;
const MRR = RULESETS.find(r => r.id === 'mrr'), buttons = MRR.scoreButtons;
const T0 = Date.UTC(2026, 11, 12, 15, 0);   // 9:00 AM Central

// ---- the field ----
const courses = [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}, {id: 'c3', name: 'Course 3'}];
const classes = ['SCX24 Stock', 'SCX24 Modified', 'TRX4M Stock', 'TRX4M Modified', 'FCX24 Open', '1/18 Open', 'Micro Unlimited', 'Kids Class']
  .map((name, i) => ({id: 'k' + i, name, courseId: ['c1', 'c1', 'c2', 'c2', 'c3', 'c3', 'c1', 'c2'][i], feeAdult: 15, feeYoung: 5}));
const first = ['Ava', 'Ben', 'Cal', 'Dana', 'Eli', 'Faye', 'Gus', 'Hana', 'Ira', 'Jade', 'Kai', 'Lena', 'Max', 'Nia', 'Owen', 'Pia', 'Quin', 'Rosa', 'Sam', 'Tess', 'Uma', 'Vic', 'Wes', 'Xena', 'Yuri', 'Zoe', 'Abe', 'Bea', 'Cy', 'Dot'];
// Some families: shared last names, so the no-family-judging rule really gets exercised.
const last = ['Smith', 'Smith', 'Smith', 'Garcia', 'Garcia', 'Nguyen', 'Nguyen', 'Patel', 'Patel', 'Brown', 'Lee', 'Lee', 'Kowalski', 'Okafor', 'Rossi', 'Haddad', 'Moreau', 'Silva', 'Novak', 'Dubois',
  'Tanaka', 'Fischer', 'Ortiz', 'Murphy', 'Cohen', 'Ivanova', 'Bauer', 'Kim', 'Reyes', 'Walsh'];
const people = first.map((f, i) => ({uid: 'u' + String(i).padStart(2, '0'), name: `${f} ${last[i]}`, judge: false}));
// 8 judges, chosen so several share a last name with other drivers.
['u00', 'u03', 'u05', 'u07', 'u10', 'u13', 'u20', 'u25', 'u15', 'u18', 'u22', 'u28'].slice(0, Number(process.env.NJ) || 8).forEach(u => { people.find(p => p.uid === u).judge = true; });
const nameOf = u => people.find(p => p.uid === u)?.name || '';
const runs = [];
const disp = n => { const [a, b] = n.split(' '); return `${a} ${b[0]}.`; };
people.forEach(p => {
  const n = 1 + Math.floor(rnd() * 4), mine = [...classes].sort(() => rnd() - 0.5).slice(0, n);   // 1 to 4 classes, one entry each
  const escort = rnd() < 0.3;   // escorting a child 12 or under: a second run in one of their classes, marked youth
  mine.forEach((k, j) => {
    const kids = escort && j === 0 ? 2 : 1;
    for (let i = 0; i < kids; i++) runs.push({id: `${p.uid}_${k.id}_${i}`, uid: p.uid, classId: k.id, courseId: k.courseId, k: i, young: i > 0, display: i ? `${disp(p.name)} (driver 2, youth)` : disp(p.name),
      state: 'waiting', present: false, tech: false, paid: false, seq: 0});
  });
  p.arrive = T0 + between(0, 25) * M;   // people trickle in over the first 25 minutes
});
const youthRuns = runs.filter(r => r.young).length;

// ---- contest state ----
const judges = people.filter(p => p.judge).map(p => p.uid);
const seats = Object.fromEntries(courses.map(c => [c.id, [null, null]]));
const breaks = judges.map(u => ({uid: u, at: T0 + between(60, 200) * M, len: between(8, 15) * M, on: false, done: false}));
const C = Object.fromEntries(courses.map(c => [c.id, {phase: 'idle', run: null, until: 0}]));
const scores = [], cards = [], ev = {calls: 0, planCalls: 0, planMs: [], planMax: 0, planMiss: 0, planMissWhy: {}, stallTicks: 0, driverJudging: 0, mismatch: 0, timeouts: 0, pointOuts: 0, violations: [], walkIn: null, scratch: null};
const busyDrivers = () => new Set(runs.filter(r => r.state === 'called' || r.state === 'running').map(r => r.uid));
const activeJudges = () => new Set(courses.flatMap(c => C[c.id].phase !== 'idle' ? seats[c.id] : []).filter(Boolean));
const onBreak = u => breaks.some(b => b.uid === u && b.on);
const isPresent = u => people.find(p => p.uid === u)?.present;
const onDuty = () => judges.filter(u => isPresent(u) && !onBreak(u));

// One stress extra each: a contestant scratches a class mid-morning, and a walk-in enters late.
const scratchAt = T0 + 70 * M, walkAt = T0 + 95 * M;

let now = T0, lastPlan = null, planKey = '';
function plan() {
  const key = JSON.stringify([runs.map(r => r.state + r.seq + r.present), seats, onDuty(), Math.floor(now / M)]);
  if (key === planKey) return lastPlan;
  const loads = {}; scores.forEach(x => x.judges.forEach(u => loads[u] = (loads[u] || 0) + 1));
  const ready = runs.filter(r => r.state !== 'waiting' || (r.present && r.tech && r.paid));
  const t = performance.now();
  lastPlan = planSchedule({now, courses, runs: ready, slots: 2, minGap: 2, cycle: cycleTimes(runs, courses, MRR.timeLimitSec), nameOf, onDuty: onDuty(), seats: Object.fromEntries(courses.map(c => [c.id, [...seats[c.id]]])), loads, balance: Number(process.env.BAL ?? 4)});
  const ms = performance.now() - t; ev.planCalls++; ev.planMs.push(ms); ev.planMax = Math.max(ev.planMax, ms); planKey = key;
  return lastPlan;
}
const fam = (j, r) => j === r.uid || sameFamily(nameOf(j), nameOf(r.uid));
const drivingNow = u => runs.some(r => r.uid === u && (r.state === 'called' || r.state === 'running'));
function freeJudge(u, r, taken) { return u && onDuty().includes(u) && !fam(u, r) && !activeJudges().has(u) && !drivingNow(u) && !taken.has(u); }

function tryCall(c) {
  const p = plan(), rank = Object.fromEntries(p.rows.map((x, i) => [x.id, i]));
  const rows = new Map(p.rows.map(x => [x.id, x]));
  const q = deriveQueue({runs, courses, rank, ok: r => { const x = rows.get(r.id); return !!x && (x.pinOrder || !x.restUntil || now >= x.restUntil); }, deckSize: 2});
  const line = q.courses[c.id].line, busy = busyDrivers(), judging = activeJudges();
  let run = null;
  for (const r of line) {
    if (busy.has(r.uid)) continue;
    if (judging.has(r.uid)) { ev.driverJudging++; continue; }   // they're scoring a run on another course right now
    run = r; break;
  }
  if (!run) return false;
  // Judges: whoever the schedule planned, when they can actually be there; otherwise the best free judge (seated first).
  const row = p.rows.find(x => x.id === run.id), taken = new Set(), chosen = [];
  for (let k = 0; k < 2; k++) {
    let j = row?.judges?.[k];
    if (!freeJudge(j, run, taken)) {
      if (j) { ev.planMiss++; const why = !onDuty().includes(j) ? 'off duty/break' : activeJudges().has(j) ? 'still judging elsewhere' : drivingNow(j) ? 'driving' : 'other'; ev.planMissWhy[why] = (ev.planMissWhy[why] || 0) + 1; }
      const cur = seats[c.id][k];
      j = freeJudge(cur, run, taken) ? cur : onDuty().filter(u => freeJudge(u, run, taken)).sort((a, b) => load(a) - load(b))[0];
    }
    if (!j) return 'nojudge';
    taken.add(j); chosen.push(j);
  }
  // Leave any other seat, sit here.
  chosen.forEach(u => courses.forEach(co => { seats[co.id] = seats[co.id].map(x => x === u ? null : x); }));
  seats[c.id] = chosen;
  // Invariants
  chosen.forEach(u => { if (fam(u, run)) ev.violations.push(`family/own judging ${u} on ${run.id}`); if (drivingNow(u)) ev.violations.push(`judge ${u} driving elsewhere`); });
  if (busyDrivers().has(run.uid)) ev.violations.push(`driver ${run.uid} on two courses`);
  if (row && row.restUntil && now < row.restUntil && !row.pinOrder) ev.early = (ev.early || 0) + 1;
  run.state = 'called'; run.calledAt = now; ev.calls++;
  C[c.id] = {phase: 'walk', run, until: now + between(30, 90) * S};
  return true;
}
const load = u => scores.filter(x => x.judges.includes(u)).length;

function finish(c) {
  const st = C[c.id], run = st.run, dur = run.dur;
  const timedOut = dur >= MRR.timeLimitSec * S;
  // What happened on course (the "truth"), then each judge's card: 15% of the time one judge is off by one tap.
  const truth = {prog: Math.floor(between(2, 12)), gate: Math.floor(rnd() * 4), roll: Math.floor(rnd() * 3), hoj: rnd() < 0.3 ? 1 : 0, lava: rnd() < 0.15 ? 1 : 0, bonus: rnd() < 0.25 ? 1 : 0};
  const [lead, second] = seats[c.id];
  const cardA = {uid: lead, counts: {...truth}, timedOut, timeMs: Math.min(dur, MRR.timeLimitSec * S)}, cardB = {uid: second, counts: {...truth}, timedOut};
  let extra = between(20, 40) * S;   // compare + signature
  if (rnd() < 0.15) { const b = pick(['gate', 'roll', 'prog']); cardB.counts[b] = Math.max(0, cardB.counts[b] + (rnd() < 0.5 ? 1 : -1)); }
  if (!compareCards(buttons, cardA, cardB).allMatch) { ev.mismatch++; cardB.counts = {...cardA.counts}; extra += between(20, 60) * S; }   // they talk it over and agree
  [cardA, cardB].forEach(x => { x.confirmed = true; x.sig = cardSig(buttons, x.counts, x.timedOut); });
  if (!canFinalize(buttons, cardA, cardB)) ev.violations.push('could not finalize ' + run.id);
  const t = calcTotal({buttons, counts: cardA.counts, timedOut, timePenalty: MRR.timePenalty, pointOut: false, dnfScore: MRR.dnfScore, timeoutRule: MRR.timeoutRule});
  if (timedOut) ev.timeouts++;
  if (t.penaltyPts >= MRR.pointOut) ev.pointOuts++;
  scores.push({id: run.id, runId: run.id, classId: run.classId, courseId: run.courseId, display: run.display, counts: cardA.counts, total: t.total, timeMs: cardA.timeMs, timedOut, status: 'final', judges: [lead, second], judgeUid: lead, signed: true, ts: now});
  cards.push(cardA, cardB);
  return extra;
}

// ---- the clock ----
const dt = 5 * S;
for (; now < T0 + 14 * 3600e3; now += dt) {
  // check-in: present, teched and paid, then the run joins the line
  people.forEach(p => { if (!p.present && now >= p.arrive) { p.present = true; runs.filter(r => r.uid === p.uid && !r.scratched).forEach((r, i) => Object.assign(r, {present: true, tech: true, paid: true, seq: now + i})); } });
  breaks.forEach(b => { if (!b.on && !b.done && now >= b.at && !activeJudges().has(b.uid)) b.on = true; if (b.on && now >= b.at + b.len) { b.on = false; b.done = true; } });
  if (!ev.scratch && now >= scratchAt) { const r = runs.find(x => x.state === 'waiting' && !x.young); r.state = 'scratched'; r.scratched = true; ev.scratch = r.id; }
  if (!ev.walkIn && now >= walkAt) {
    people.push({uid: 'w01', name: 'Walk In Jones', present: true}); ev.walkIn = 'w01';
    ['k2', 'k5'].forEach((k, i) => runs.push({id: `w01_${k}_0`, uid: 'w01', classId: k, courseId: classes.find(x => x.id === k).courseId, k: 0, display: 'Walk J.', state: 'waiting', present: true, tech: true, paid: true, seq: now + i}));
  }
  for (const c of courses) {
    const st = C[c.id];
    if (st.phase === 'idle') { const r = tryCall(c); if (r === 'nojudge') { ev.stallTicks++; if (now > Math.max(...people.filter(p => p.judge).map(p => p.arrive))) ev.stallAfter = (ev.stallAfter || 0) + 1; ev.stallBy = ev.stallBy || {}; ev.stallBy[c.id] = (ev.stallBy[c.id] || 0) + 1; } }
    else if (st.phase === 'walk' && now >= st.until) { st.run.state = 'running'; st.run.startedAt = now; st.run.dur = rnd() < 0.08 ? MRR.timeLimitSec * S : between(2.5, 7.5) * M; st.phase = 'run'; st.until = now + st.run.dur; }
    else if (st.phase === 'run' && now >= st.until) { st.phase = 'score'; st.until = now + finish(c); }
    else if (st.phase === 'score' && now >= st.until) { st.run.state = 'done'; st.run.finishedAt = now; C[c.id] = {phase: 'idle', run: null, until: 0}; }
  }
  if (runs.every(r => r.state === 'done' || r.state === 'scratched') && people.every(p => p.present)) break;
}

// ---- checks and report ----
const done = runs.filter(r => r.state === 'done');
const gapViol = [];
const cyc = cycleTimes(runs, courses, MRR.timeLimitSec);
people.forEach(p => {
  const mine = done.filter(r => r.uid === p.uid).sort((a, b) => a.calledAt - b.calledAt);
  for (let i = 1; i < mine.length; i++) { const gap = mine[i].calledAt - mine[i - 1].finishedAt; if (gap < 2 * cyc[mine[i].courseId] * 0.9) gapViol.push({uid: p.uid, gapMin: +(gap / M).toFixed(1), between: [mine[i - 1].id, mine[i].id]}); }
});
const loads = Object.fromEntries(judges.map(u => [nameOf(u), load(u)]));
const lv = Object.values(loads), mean = lv.reduce((a, b) => a + b, 0) / lv.length;
const byClass = classes.map(k => { const ranked = rankClass(scores.filter(x => x.classId === k.id)); return {class: k.name, runs: runs.filter(r => r.classId === k.id && r.state !== 'scratched').length, ranked: ranked.length, podium: ranked.slice(0, 3).map(x => `${x.rank}. ${x.display} ${x.total}`)}; });
const end = Math.max(...done.map(r => r.finishedAt));
const report = {
  seed, contestants: people.length, judges: judges.length, classes: classes.length, courses: courses.length,
  runs: runs.length, youthRuns, scratched: ev.scratch, walkIn: ev.walkIn, done: done.length,
  allDone: runs.every(r => r.state === 'done' || r.state === 'scratched'),
  dayLength: `${Math.floor((end - T0) / 3600e3)}h ${Math.round((end - T0) % 3600e3 / M)}m (9:00 AM to ${new Date(end).toLocaleTimeString('en-US', {timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit'})})`,
  runsPerCourse: Object.fromEntries(courses.map(c => [c.name, done.filter(r => r.courseId === c.id).length])),
  judgeLoads: loads, judgeLoadSpread: `${Math.min(...lv)}-${Math.max(...lv)} (mean ${mean.toFixed(1)})`,
  ruleViolations: ev.violations, familyChecks: 'every seat checked', shortestGapMin: Math.min(...people.flatMap(p => { const m = done.filter(r => r.uid === p.uid).sort((a, b) => a.calledAt - b.calledAt); return m.slice(1).map((r, i) => (r.calledAt - m[i].finishedAt) / M); })).toFixed(1),
  twoJudgeMismatchesReconciled: ev.mismatch, timeouts: ev.timeouts, pointOuts: ev.pointOuts,
  planMisses: ev.planMiss, planMissWhy: ev.planMissWhy, stallTicksNoJudge: ev.stallTicks, waitMinAfterAllJudgesArrived: Math.round((ev.stallAfter || 0) * 5 / 60), calledBeforeRested: ev.early || 0, courseMinutesWaitingForJudges: Object.fromEntries(Object.entries(ev.stallBy || {}).map(([k, v]) => [k, Math.round(v * 5 / 60)])), callsSkippedDriverStillJudging: ev.driverJudging,
  planner: {calls: ev.planCalls, avgMs: +(ev.planMs.reduce((a, b) => a + b, 0) / ev.planMs.length).toFixed(2), maxMs: +ev.planMax.toFixed(1)},
  results: byClass
};
console.log(JSON.stringify(report, null, 1));
if (dumpAt > 0) writeFileSync(process.argv[dumpAt + 1], JSON.stringify({classes, courses, people, runs, scores, cards, judges, buttons, T0}));
