// Pure scoring helpers (golf-style: lowest total wins, fastest time breaks ties).
// Awards (negative points, such as gate progress) and penalties (positive points) are kept apart, because several
// rulesets cap the run on penalties alone, and score a DNF as a fixed number plus the progress already earned.
//   timeoutRule 'penalty' (default): running out of time adds timePenalty.
//   timeoutRule 'dnf': running out of time scores dnfScore + awards.
//   A point-out run scores dnfScore + awards when dnfScore is set; otherwise its actual points.
export function calcTotal({buttons = [], counts = {}, timedOut = false, timePenalty = 0, pointOut = false, dnfScore = null, timeoutRule = 'penalty'}) {
  let awards = 0, penaltyPts = 0;
  buttons.forEach(b => { const v = (Number(counts[b.id]) || 0) * Number(b.pts || 0); if (v < 0) awards += v; else penaltyPts += v; });
  const base = awards + penaltyPts, fixed = dnfScore === null || dnfScore === undefined || dnfScore === '' ? null : Number(dnfScore);
  const dnf = fixed !== null && ((pointOut) || (timedOut && timeoutRule === 'dnf'));
  if (dnf) return {base, penalty: fixed - penaltyPts, total: fixed + awards, awards, penaltyPts, dnf: true};
  const penalty = timedOut && timeoutRule !== 'dnf' ? Number(timePenalty) || 0 : 0;
  return {base, penalty, total: base + penalty, awards, penaltyPts, dnf: false};
}
export function rankClass(scores) {
  const sorted = scores.filter(s => s.status === 'final')
    .sort((a, b) => (a.total - b.total) || ((a.timeMs ?? Infinity) - (b.timeMs ?? Infinity)) || String(a.display).localeCompare(b.display));
  const out = [];
  sorted.forEach((s, i) => {
    const p = out[i - 1], tied = p && p.total === s.total && p.timeMs === s.timeMs;
    out.push({...s, rank: tied ? p.rank : i + 1});
  });
  return out;
}
export const fmtTime = ms => ms == null ? '—' : `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;
export const isPointOut = (total, limit) => Number(limit) > 0 && total >= Number(limit);
// What a run's course clock shows on the TV. Once the lead judge stops the clock (run.stoppedMs),
// it freezes at the stopped time instead of counting down to TIME.
export function tvClock(startedAt, stoppedMs, limitMs, nowMs) {
  if (!startedAt) return {text: '--:--', stopped: false, warn: false};
  if (stoppedMs != null && stoppedMs !== '' && !Number.isNaN(Number(stoppedMs))) return {text: fmtTime(Number(stoppedMs)), stopped: true, warn: false};
  const rem = limitMs - (nowMs - startedAt), sec = Math.max(0, Math.ceil(rem / 1000));
  return {text: rem <= 0 ? 'TIME' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, stopped: false, warn: rem < 15000};
}
