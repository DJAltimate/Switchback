// Pure scoring helpers (golf-style: lowest total wins, fastest time breaks ties).
export function calcTotal({buttons = [], counts = {}, timedOut = false, timePenalty = 0}) {
  const base = buttons.reduce((a, b) => a + (Number(counts[b.id]) || 0) * Number(b.pts || 0), 0);
  const penalty = timedOut ? Number(timePenalty) || 0 : 0;
  return {base, penalty, total: base + penalty};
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
