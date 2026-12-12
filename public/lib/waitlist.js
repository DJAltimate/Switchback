// Class limits and waitlists. A class can have a limit on drivers; entries over the limit wait in line by the time they
// asked, and move in, first come first served, as spots open. Pure logic shared by the app and the Worker.
// entry.counts[k] = drivers entered in class k; entry.wait[k] = {n, ts} drivers waiting for class k.
export function classUsage(entries, classes) {
  const u = {};
  classes.forEach(k => { u[k.id] = {used: 0, limit: Number(k.limit) || 0, waiting: 0, line: []}; });
  entries.forEach(e => {
    Object.entries(e.counts || {}).forEach(([k, n]) => { if (u[k]) u[k].used += Number(n) || 0; });
    Object.entries(e.wait || {}).forEach(([k, w]) => { if (u[k] && w?.n > 0) { u[k].waiting += w.n; u[k].line.push({id: e.id, n: w.n, ts: w.ts || 0}); } });
  });
  Object.values(u).forEach(x => x.line.sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id)));
  return u;
}
// Who moves in now: strictly in order; stops at the first request that doesn't fit (no skipping ahead).
export function promotions(entries, classes) {
  const u = classUsage(entries, classes), out = [];
  for (const [k, x] of Object.entries(u)) {
    if (!x.limit) { x.line.forEach(w => out.push({entryId: w.id, classId: k, n: w.n})); continue; }   // limit removed: everyone in
    let free = x.limit - x.used;
    for (const w of x.line) { if (w.n > free) break; out.push({entryId: w.id, classId: k, n: w.n}); free -= w.n; }
  }
  return out;
}
// Where someone is in a class's line (1-based), or 0.
export function placeInLine(usage, classId, entryId) { const i = (usage[classId]?.line || []).findIndex(w => w.id === entryId); return i + 1; }
// Split a registration into what fits now and what has to wait, given everyone else's usage (without this person).
// Spots this person already holds (prevCounts) are kept; only extra drivers can end up waiting.
export function splitRequest(counts, classes, othersUsage, prevWait = {}, now = Date.now(), prevCounts = {}) {
  const fit = {}, wait = {};
  classes.forEach(k => {
    const n = Number(counts[k.id] || 0); if (!n) return;
    const lim = Number(k.limit) || 0; if (!lim) { fit[k.id] = n; return; }
    const used = othersUsage[k.id]?.used || 0, ahead = (othersUsage[k.id]?.line || []).length;
    const held = Math.min(n, Number(prevCounts[k.id] || 0)), room = ahead ? 0 : Math.max(0, lim - used - held), take = Math.min(n - held, room);
    if (held + take) fit[k.id] = held + take;
    if (n - held - take > 0) wait[k.id] = {n: n - held - take, ts: prevWait[k.id]?.ts || now};
  });
  return {fit, wait};
}
