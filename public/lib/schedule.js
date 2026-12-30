// The contest schedule: who runs when, on which course, and which judges score each run.
// Pure logic, no browser or Firebase code, so it can be tested in Node and gives the same answer on every device.
//
// Rules, in order of strength:
//  - A judge never scores someone who shares their last name (family), and never their own run.
//    personOf(uid) ties accounts of one person together (Google and email-code sign-ins with the same email).
//  - A judge never scores a run they're barred from (barred(judge, run): the two are rivals, see lib/rivals.js).
//  - A driver gets at least `minGap` other runs' worth of time between their own runs, across all courses.
//    Each youth driver a parent brings is their own driver here, though they share the parent's account (uid).
//  - One account's drivers (a parent and their youth drivers) are never on two courses at the same time.
//  - The line keeps the order it was last shown in (prev). Only a driver who wouldn't get their rest moves back.
//  - Judges stay on their course; standby judges rotate in to keep the number of runs per judge even.
//  - Runs an organizer moved by hand (pinOrder) and judges they picked by hand (judgesPinned) are kept
//    when the rules allow it.

const SUFFIX = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);
// The last name as a set of parts ("Smith-Jones" -> smith, jones). One-word names give nothing to compare.
export function lastNames(name) {
  const w = String(name || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-zÀ-ɏ\s'-]/g, ' ').split(/\s+/).filter(x => x && !SUFFIX.has(x.replace(/\./g, '')));
  if (w.length < 2) return new Set();
  return new Set(w[w.length - 1].replace(/'/g, '').split('-').filter(Boolean));
}
export function sameFamily(a, b) { const A = lastNames(a), B = lastNames(b); for (const x of A) if (B.has(x)) return true; return false; }

// Typical time from one run being called to the next, per course: the median of recent gaps, else a guess from the time limit.
export function cycleTimes(runs, courses, timeLimitSec = 480) {
  const out = {}, guess = Math.round((timeLimitSec * 0.6 + 90) * 1000);
  courses.forEach(c => {
    const t = runs.filter(r => r.courseId === c.id && r.calledAt && (r.state === 'done' || r.state === 'running' || r.state === 'called')).map(r => r.calledAt).sort((a, b) => a - b);
    const gaps = []; for (let i = 1; i < t.length; i++) { const g = t[i] - t[i - 1]; if (g > 30e3 && g < 30 * 60e3) gaps.push(g); }
    const last = gaps.slice(-8).sort((a, b) => a - b);
    out[c.id] = last.length >= 2 ? last[Math.floor(last.length / 2)] : guess;
  });
  return out;
}

const overlaps = (list, s, e) => (list || []).some(([a, b]) => a < e && s < b);

// Who is driving a run: the registrant, or one of the youth drivers on their registration (run.kid). A named youth driver is
// known by their saved id, because their place on the registration can change during the day.
export const driverKey = r => r.kid == null ? r.uid : `${r.uid}#k${r.kidId || r.kid}`;

// The line as it was last shown, so it doesn't shuffle by itself each time the pace of the day changes. line: waiting runs in seq
// order; prev: the last published rows. A run that was moved since (by hand, a swap, sent back, just joined, another course) goes
// where its seq says; everyone else keeps their place. Moving by hand can leave the moved run's own seq as it was: hence movedAt.
function keepOrder(line, prev) {
  const at = new Map((prev || []).map((x, i) => [x.id, {i, x}])), same = r => { const p = at.get(r.id); return !!p && p.x.seq != null && p.x.seq === r.seq && (p.x.movedAt || 0) === (r.movedAt || 0) && p.x.courseId === r.courseId; };
  const out = line.filter(same).sort((a, b) => at.get(a.id).i - at.get(b.id).i);
  line.filter(r => !same(r)).forEach(r => { let i = out.length; while (i > 0 && out[i - 1].seq > r.seq) i--; out.splice(i, 0, r); });
  return out;
}

export function planSchedule({now, courses, runs, slots = 1, minGap = 2, cycle = {}, nameOf = () => '', personOf = u => u, onDuty = [], seats = {}, loads = {}, balance = 4, barred = () => false, prev = null}) {
  const cyc = id => cycle[id] || 360e3, rows = [], lastEnd = {}, T = {}, lists = {}, fam = {};
  // Drivers who just finished a run need their rest too, counted from when that run really ended.
  const lastDone = {};
  runs.forEach(r => { if (r.state === 'done' && r.finishedAt) lastDone[driverKey(r)] = Math.max(lastDone[driverKey(r)] || 0, r.finishedAt); });
  Object.assign(lastEnd, lastDone);
  // When the account's drivers are done on the other courses.
  const famSet = (r, e) => { const f = fam[r.uid] = fam[r.uid] || {}; f[r.courseId] = Math.max(f[r.courseId] || 0, e); }, famEnd = r => Math.max(0, ...Object.entries(fam[r.uid] || {}).filter(([c]) => c !== r.courseId).map(([, e]) => e));
  const live = runs.filter(r => r.courseId && courses.some(c => c.id === r.courseId) && (r.state === 'waiting' || r.state === 'called' || r.state === 'running'));
  // 1. Who runs when. Runs already at the line or running keep their place.
  courses.forEach(c => {
    let t = now;
    live.filter(r => r.courseId === c.id && r.state !== 'waiting').sort((a, b) => (a.calledAt || 0) - (b.calledAt || 0)).forEach(r => {
      const s = r.calledAt || now, e = Math.max(s + cyc(c.id), t + 30e3);
      rows.push({r, start: s, end: e, flags: []}); lastEnd[driverKey(r)] = Math.max(lastEnd[driverKey(r)] || 0, e); famSet(r, e); t = e;
    });
    T[c.id] = t;
    lists[c.id] = keepOrder(live.filter(r => r.courseId === c.id && r.state === 'waiting').sort((a, b) => (a.seq - b.seq) || a.id.localeCompare(b.id)), prev);
  });
  // Fill the courses side by side in time order, skipping a driver who ran too recently (another driver goes first).
  for (;;) {
    const open = courses.filter(c => lists[c.id].length).sort((a, b) => T[a.id] - T[b.id] || a.id.localeCompare(b.id));
    if (!open.length) break;
    const c = open[0], L = lists[c.id], t = T[c.id], need = minGap * cyc(c.id);
    const ok = r => (lastEnd[driverKey(r)] == null || t - lastEnd[driverKey(r)] >= need - 1000) && famEnd(r) <= t;
    let i = -1, lim = L.length;
    for (let k = 0; k < L.length; k++) { if (ok(L[k])) { i = k; break; } if (L[k].pinOrder) { lim = k + 1; break; } }   // never jump ahead of a run moved by hand
    const flags = [];
    if (i < 0) {
      const head = L.slice(0, lim);
      if (head[head.length - 1].pinOrder) { i = lim - 1; flags.push('tight'); }   // placed by hand: keep it, but tag it
      else {   // nobody in line can go yet: this course waits for the first one who will have
        T[c.id] = Math.min(...head.filter(r => !ok(r)).map(r => Math.max(lastEnd[driverKey(r)] == null || t - lastEnd[driverKey(r)] >= need - 1000 ? 0 : lastEnd[driverKey(r)] + need, famEnd(r)))); continue;
      }
    }
    const r = L.splice(i, 1)[0], e = t + cyc(c.id);
    rows.push({r, start: t, end: e, flags, restUntil: lastDone[driverKey(r)] ? lastDone[driverKey(r)] + need : 0}); lastEnd[driverKey(r)] = Math.max(lastEnd[driverKey(r)] || 0, e); famSet(r, e); T[c.id] = e;
  }
  rows.sort((a, b) => a.start - b.start || a.r.courseId.localeCompare(b.r.courseId));

  // 2. Which judges score each run.
  const duty = new Set(onDuty), cur = {}, busy = {}, drive = {}, load = {...loads}, home = {};
  courses.forEach(c => { cur[c.id] = Array.from({length: slots}, (_, s) => { const u = (seats[c.id] || [])[s] || null; if (u) home[u] = c.id; return u; }); });
  rows.forEach(x => { const pad = cyc(x.r.courseId) / 2, d = personOf(x.r.uid); (drive[d] = drive[d] || []).push([x.start - pad, x.end + pad]); });
  const seatedNow = () => new Set(Object.values(cur).flat().filter(Boolean));
  const free = (j, x) => !overlaps(busy[j], x.start, x.end) && !overlaps(drive[personOf(j)], x.start, x.end);
  const fits = (j, x, used) => j && duty.has(j) && personOf(j) !== personOf(x.r.uid) && !used.has(j) && !sameFamily(nameOf(j), nameOf(x.r.uid)) && !barred(j, x.r) && free(j, x);
  const best = (list, co) => list.sort((a, b) => ((home[b] === co) - (home[a] === co)) || ((load[a] || 0) - (load[b] || 0)) || String(nameOf(a)).localeCompare(String(nameOf(b))))[0] || null;
  const standby = (x, used) => onDuty.filter(j => !seatedNow().has(j) && fits(j, x, used));
  rows.forEach(x => {
    const co = x.r.courseId, used = new Set(), out = [];
    // Running: whoever is in the seats is scoring it. A run that is only called (at the line, clock not started) is still
    // planned like a waiting one, so a judge who should hand over their seat (rotation, driving, family, a rival) is still asked to.
    if (x.r.state === 'running') {
      for (let s = 0; s < slots; s++) { const j = (seats[co] || [])[s] || null; out.push(j); if (j) { used.add(j); load[j] = (load[j] || 0) + 1; (busy[j] = busy[j] || []).push([x.start, x.end]); } }
      x.judges = out; x.swap = out.map(() => false); return;
    }
    for (let s = 0; s < slots; s++) {
      const pin = x.r.judgesPinned ? (x.r.judges || [])[s] : null;
      let j = null;
      if (pin && fits(pin, x, used)) j = pin;
      else {
        if (pin) x.flags.push('judge-changed');
        let base = cur[co][s];
        if (base && !duty.has(base)) { base = null; cur[co][s] = null; }
        if (!base) { base = best(standby(x, used), co); if (base) { cur[co][s] = base; home[base] = co; } }
        else if (balance && fits(base, x, used)) {   // rotate a standby judge in when this one has done a lot more
          const k = standby(x, used).sort((a, b) => (load[a] || 0) - (load[b] || 0) || ((home[b] === co) - (home[a] === co)))[0];   // the least-used standby judge
          if (k && (load[k] || 0) + balance <= (load[base] || 0)) { cur[co][s] = k; home[k] = co; base = k; }
          else {   // no standby judge to rotate in: trade seats with a judge on a quieter course who has scored far fewer runs
            let swap = null;
            courses.forEach(oc => { if (oc.id !== co) cur[oc.id].forEach((K, os) => {
              if (K && K !== base && fits(K, x, used) && (load[K] || 0) + balance <= (load[base] || 0) && (!swap || (load[K] || 0) < (load[swap.K] || 0))) swap = {K, oc: oc.id, os};
            }); });
            if (swap) { cur[swap.oc][swap.os] = base; home[base] = swap.oc; cur[co][s] = swap.K; home[swap.K] = co; base = swap.K; }
          }
        }
        if (base && fits(base, x, used)) j = base;
        else if (base) {   // same family, a rival, or driving around then: someone else sits in for just this run
          j = best(standby(x, used), co);
          if (!j) j = best(onDuty.filter(k => k !== base && fits(k, x, used) && !Object.values(cur).some(v => v.includes(k))), co);
          x.flags.push(j ? 'swap-in' : 'no-judge');
        } else x.flags.push('no-judge');
      }
      if (j) { used.add(j); load[j] = (load[j] || 0) + 1; (busy[j] = busy[j] || []).push([x.start, x.end]); }
      out.push(j);
    }
    x.judges = out; x.swap = out.map((j, s) => { const sat = (seats[co] || [])[s] || null; return !!j && !!sat && j !== sat; });   // someone else is in that seat now
  });
  return {
    rows: rows.map((x, i) => ({id: x.r.id, uid: x.r.uid, courseId: x.r.courseId, classId: x.r.classId, state: x.r.state, present: !!x.r.present, display: x.r.display, carNumber: x.r.carNumber || '', seq: x.r.seq ?? null, movedAt: x.r.movedAt || 0,
      rank: i, start: Math.round(x.start), end: Math.round(x.end), restUntil: Math.round(x.restUntil || 0), pinOrder: !!x.r.pinOrder, judges: x.judges, swap: x.swap, flags: [...new Set(x.flags)]})),
    loads: load
  };
}

// Judge seats that are empty on a course that still has runs to judge (waiting, at the line or running).
// seats: {courseId: [leadUid, secondUid]}; slots: 1 or 2. Gives [{courseId, seat: 'lead'|'second'}].
export function openSeats({courses, seats = {}, slots = 1, runs = []}) {
  const out = [];
  courses.forEach(c => {
    if (!runs.some(r => r.courseId === c.id && (r.state === 'waiting' || r.state === 'called' || r.state === 'running'))) return;
    for (let s = 0; s < slots; s++) if (!(seats[c.id] || [])[s]) out.push({courseId: c.id, seat: s ? 'second' : 'lead'});
  });
  return out;
}

// Did someone's place in line change for a reason other than runs ahead of them finishing?
// (Someone was moved in front of them, they were moved, or they changed course.)
export function orderChanged(prev, next, runId) {
  const p = prev.findIndex(r => r.id === runId), n = next.findIndex(r => r.id === runId);
  if (p < 0 || n < 0) return false;
  if (prev[p].courseId !== next[n].courseId) return true;
  const ids = new Set(next.map(r => r.id)), before = new Set(prev.slice(0, p).filter(r => ids.has(r.id) && r.courseId === prev[p].courseId).map(r => r.id));
  const now = next.slice(0, n).filter(r => r.courseId === next[n].courseId).map(r => r.id);
  return now.length !== before.size || now.some(id => !before.has(id));
}
