// Pure queue logic. No browser or Firebase code, so it can be tested in Node.
import {driverKey} from './schedule.js';
// run: {id, uid, classId, courseId, state:'waiting'|'called'|'running'|'done'|'noshow', present, tech, seq, display}
// rank: optional {runId: place in the published schedule}; runs follow it, then their seq.
export function deriveQueue({runs, courses, judges = {}, volunteers = [], deckSize = 2, requireTech = false, rank = null, ok = null}) {
  const busy = new Set();
  runs.forEach(r => { if (r.state === 'running' || r.state === 'called') busy.add(driverKey(r)); });
  // ok: optional test for "may be called" (the app passes "is on the schedule", i.e. fully checked in).
  const ready = r => r.state === 'waiting' && (ok ? ok(r) : r.present && (!requireTech || r.tech));
  const cand = {};
  courses.forEach(c => {
    cand[c.id] = runs.filter(r => r.courseId === c.id && ready(r))
      .sort((a, b) => (rank ? (rank[a.id] ?? 1e9) - (rank[b.id] ?? 1e9) : 0) || (a.seq - b.seq) || a.id.localeCompare(b.id));
  });
  const out = {};
  courses.forEach(c => out[c.id] = {
    running: runs.find(r => r.courseId === c.id && r.state === 'running') || null,
    called: runs.find(r => r.courseId === c.id && r.state === 'called') || null,
    onDeck: [], waitingCount: cand[c.id].length, line: cand[c.id]
  });
  // One account's drivers (a parent and their youth drivers) are never called on two courses at once: they wait while
  // another of them is at the line or running elsewhere, and two courses never both offer the same account next.
  const away = r => runs.some(x => x.uid === r.uid && x.courseId !== r.courseId && (x.state === 'called' || x.state === 'running')), first = {};
  const claimed = new Set(busy);
  for (let pos = 0; pos < deckSize; pos++) {
    for (let i = 0; i < courses.length; i++) {
      const c = courses[(i + pos) % courses.length];
      const pick = cand[c.id].find(r => !claimed.has(driverKey(r)) && !out[c.id].onDeck.includes(r) && !away(r) && !(first[r.uid] && first[r.uid] !== c.id && !out[c.id].onDeck.length));
      if (pick) { out[c.id].onDeck.push(pick); claimed.add(driverKey(pick)); if (out[c.id].onDeck.length === 1) first[pick.uid] = first[pick.uid] || c.id; }
    }
  }
  // Judges who are about to run (called, running, or first on deck) must be relieved.
  const soon = new Set();
  courses.forEach(c => {
    const o = out[c.id];
    if (o.running) soon.add(o.running.uid);
    if (o.called) soon.add(o.called.uid);
    if (o.onDeck[0]) soon.add(o.onDeck[0].uid);
  });
  const alerts = [];
  const judging = new Set(Object.values(judges).flat());
  courses.forEach(c => (judges[c.id] || []).forEach(uid => {
    if (soon.has(uid)) alerts.push({courseId: c.id, uid, reason: 'about to run'});
  }));
  const free = volunteers.filter(v => !soon.has(v.uid) && !judging.has(v.uid) && !busy.has(v.uid))
    .sort((a, b) => (a.pending || 0) - (b.pending || 0));
  return {courses: out, alerts, replacements: free};
}
export function feeFor(run, cls) { return run.young ? cls.feeYoung : cls.feeAdult; }
export function applyFree(slots, freeCount) { // slots: [{fee,...}] -> marks .free on most expensive first
  const order = slots.map((s, i) => [s, i]).sort((a, b) => b[0].fee - a[0].fee || a[1] - b[1]);
  order.forEach((o, r) => { o[0].free = r < freeCount; });
  return slots;
}
