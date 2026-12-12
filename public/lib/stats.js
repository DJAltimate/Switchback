// After-event numbers: how the day went, for planning the next one. Pure functions, tested in Node.
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export function eventStats({runs = [], scores = [], courses = [], nameOf = () => '', audit = [], disputes = []}) {
  const done = runs.filter(r => r.state === 'done' && r.calledAt && r.finishedAt);
  const fin = new Map(scores.filter(s => s.status === 'final').map(s => [s.runId || s.id, s]));
  const byCourse = courses.map(c => {
    const list = done.filter(r => r.courseId === c.id).sort((a, b) => a.calledAt - b.calledAt);
    const drive = list.map(r => fin.get(r.id)?.timeMs).filter(x => x > 0);
    const turn = list.map(r => r.finishedAt - r.calledAt).filter(x => x > 0 && x < 60 * 60e3);
    const cycles = list.slice(1).map((r, i) => r.calledAt - list[i].calledAt).filter(x => x > 0 && x < 60 * 60e3);
    const gaps = list.slice(1).map((r, i) => r.calledAt - list[i].finishedAt).filter(x => x > 0);
    return {id: c.id, name: c.name, runs: list.length, avgDriveMs: avg(drive), avgTurnMs: avg(turn), medianCycleMs: median(cycles),
      idleMs: gaps.filter(g => g > 2 * 60e3).reduce((x, y) => x + y, 0), longGaps: gaps.filter(g => g > 5 * 60e3).length,
      first: list[0]?.calledAt || null, last: list[list.length - 1]?.finishedAt || null};
  });
  // How long people waited from joining the line (fully checked in) to being called.
  const waits = done.map(r => r.calledAt - r.seq).filter(x => x > 0 && x < 12 * 3600e3);
  // Judges: runs scored and runs per hour while they were judging.
  const J = {};
  done.forEach(r => { const s = fin.get(r.id); if (!s) return;
    const who = s.judges?.length ? s.judges.map(j => j.uid).filter(Boolean) : [s.judgeUid].filter(Boolean);
    who.forEach(u => { const j = J[u] = J[u] || {uid: u, runs: 0, first: Infinity, last: 0}; j.runs++; j.first = Math.min(j.first, r.calledAt); j.last = Math.max(j.last, r.finishedAt); }); });
  const judges = Object.values(J).map(j => ({...j, name: nameOf(j.uid) || 'Judge', perHour: j.last > j.first ? j.runs / ((j.last - j.first) / 3600e3) : null})).sort((a, b) => b.runs - a.runs);
  const hours = {};
  done.forEach(r => { const h = new Date(r.calledAt); h.setMinutes(0, 0, 0); hours[+h] = (hours[+h] || 0) + 1; });
  const busiest = Object.entries(hours).sort((a, b) => b[1] - a[1])[0];
  const first = Math.min(...done.map(r => r.calledAt)), last = Math.max(...done.map(r => r.finishedAt));
  return {
    runs: done.length, drivers: new Set(done.map(r => r.uid)).size, waiting: runs.filter(r => r.state === 'waiting').length,
    start: done.length ? first : null, end: done.length ? last : null, lengthMs: done.length ? last - first : 0,
    timeouts: [...fin.values()].filter(s => s.timedOut).length, pointOuts: [...fin.values()].filter(s => s.pointOut).length,
    disagreed: [...fin.values()].filter(s => s.disagreed).length, edits: audit.filter(a => a.action === 'edit').length,
    disputes: disputes.length, openDisputes: disputes.filter(d => d.status === 'open').length,
    avgWaitMs: avg(waits), maxWaitMs: waits.length ? Math.max(...waits) : null,
    courses: byCourse, judges, perHour: Object.entries(hours).map(([h, n]) => ({hour: +h, runs: n})).sort((a, b) => a.hour - b.hour),
    busiestHour: busiest ? {hour: +busiest[0], runs: busiest[1]} : null
  };
}
