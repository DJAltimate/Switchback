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
// How long a run has been going, in ms. A time out (the lead judge pauses the clock) doesn't count against the driver:
// run.pausedAt is when the current pause began (null while the clock runs) and run.pausedMs is the total of the pauses before it.
export function runElapsed(run, nowMs) {
  if (!run?.startedAt) return 0;
  const end = run.pausedAt ? Number(run.pausedAt) : nowMs;
  return Math.max(0, end - Number(run.startedAt) - (Number(run.pausedMs) || 0));
}
// The run doc fields that end a pause at nowMs (nothing if the clock isn't paused). The pause's length goes into
// pausedMs and onto the last entry of pauseLog, so the score can show how many time outs there were and how long.
export function endPause(run, nowMs) {
  if (!run?.pausedAt) return {};
  const ms = Math.max(0, nowMs - Number(run.pausedAt)), log = [...(run.pauseLog || [])];
  if (log.length) log[log.length - 1] = {...log[log.length - 1], ms};
  return {pausedAt: null, pausedMs: (Number(run.pausedMs) || 0) + ms, pauseLog: log};
}
// What a run's course clock shows on the TV. Once the lead judge stops the clock (run.stoppedMs),
// it freezes at the stopped time instead of counting down to TIME. While paused it holds the time left.
export function tvClock(startedAt, stoppedMs, limitMs, nowMs, pause = {}) {
  if (!startedAt) return {text: '--:--', stopped: false, warn: false, paused: false};
  if (stoppedMs != null && stoppedMs !== '' && !Number.isNaN(Number(stoppedMs))) return {text: fmtTime(Number(stoppedMs)), stopped: true, warn: false, paused: false};
  const paused = !!pause.pausedAt, rem = limitMs - runElapsed({startedAt, ...pause}, nowMs), sec = Math.max(0, Math.ceil(rem / 1000));
  return {text: rem <= 0 ? 'TIME' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, stopped: false, warn: !paused && rem < 15000, paused};
}
// When each scored item of a run happened, for driver stats: [{b: button id, t: ms on the run clock}], in time order,
// plus g: the gate number, on a run scored gate by gate.
// Built from judges' taps ({b, d: 1 or -1, t}); a minus undoes that button's latest plus
// (at the same gate, if it says which). Never lists more of a button
// than the final counts. With two judges, each button uses the list with the most known times (the lead's on a tie).
// Items whose time isn't known (typed in, or fixed on the compare screen) are left out, so there can be fewer than counted.
export function runMarks(counts = {}, ...sources) {
  const timed = (taps, b, n) => {
    const out = [];
    (taps || []).forEach(x => { if (x.b !== b) return; if (!(x.d < 0)) return out.push(x);
      const at = x.g ? out.findLastIndex(y => y.g === x.g) : -1; out.splice(at < 0 ? out.length - 1 : at, 1); });
    return out.slice(0, n).filter(x => x.t != null);
  };
  return Object.keys(counts || {}).flatMap(b => {
    const n = Number(counts[b]) || 0; if (n <= 0) return [];
    const best = sources.map(s => timed(s, b, n)).reduce((a, x) => x.length > a.length ? x : a, []);
    return best.map(x => ({b, t: x.t, ...(x.g ? {g: x.g} : {})}));
  }).sort((a, b) => a.t - b.t);
}
