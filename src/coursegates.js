// Works out a Crawlagon course's bonus gates: which markers make a gate, which way round a fork each gate is on, and
// after which numbered gate the fork comes. The builder doesn't say, so it's read from the driving line: a gate is two
// markers of one kind with a path running between them. Pure, tested in Node. Lengths are in mm.
const MIN = 60, MAX = 330, LEVEL = 120;   // how far apart a gate's two markers can be, and how far above or below them the line can run
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Where a path runs between markers a and b: its positions along the path (point number plus the part way to the next), with how
// far from the middle of the gate. Courses cross over themselves on ramps, so the height has to fit too.
export function passes(path, a, b) {
  const out = [], dx = b.x - a.x, dy = b.y - a.y, lo = Math.min(a.z, b.z) - LEVEL, hi = Math.max(a.z, b.z) + LEVEL;
  for (let i = 0; i + 1 < path.length; i++) {
    const [px, py, pz = 0] = path[i], [qx, qy, qz = 0] = path[i + 1], ex = qx - px, ey = qy - py, d = dx * ey - dy * ex; if (!d) continue;
    const u = ((px - a.x) * ey - (py - a.y) * ex) / d, t = ((px - a.x) * dy - (py - a.y) * dx) / d;
    if (u < 0 || u > 1 || t < 0 || t >= 1) continue;
    const z = pz + (qz - pz) * t; if (z >= lo && z <= hi) out.push({at: i + t, off: Math.abs(u - .5)});
  }
  return out;
}
const nearest = (path, p) => path.reduce((best, q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] || 0) - (p[2] || 0)); return d < best.d ? {d, i} : best; }, {d: Infinity, i: 0}).i;

// markers: [{kind, label, set, gid, x, y, z}]; info = the builder's list. Returns {steps, end, loose}: steps = [{after, a, b, an, bn}], the bonus gates after gate
// `after` (0 = before gate 1), a on the driving line's own way round and b on the other (null = no fork), an and bn the names given to the two ways, if any; end = bonus gates past
// the finish; loose = bonus markers that aren't part of a gate.
// "Side A" and "Side B" are what the builder calls a way nobody named.
const wayName = n => { const t = String(n || '').replace(/[:|]/g, ' ').trim().slice(0, 14); return /^side [ab]$/i.test(t) ? '' : t; };
export function bonusSteps(markers, line, forks, info) {
  const said = Object.fromEntries((info?.gates || []).filter(g => g.kind === 'bonus' && (forks || [])[g.fork - 1] && /^[AB]$/.test(g.side || '')).map(g => [g.id, g]));
  const main = line || [], paths = [main, ...(forks || [])], find = k => markers.filter(k), bonus = find(m => m.kind === 'bonus');
  // Numbered gates along the driving line, each one after the last.
  const pairAt = (ms, from) => ms.length === 2 ? passes(main, ms[0], ms[1]).find(p => p.at >= from)?.at : undefined;
  const nums = [...new Set(find(m => m.kind === 'number').map(m => Number(m.label)))].sort((a, b) => a - b), at = []; let from = 0;
  nums.forEach(n => { const p = pairAt(find(m => m.kind === 'number' && Number(m.label) === n), from); if (p !== undefined) { at.push([n, p]); from = p; } });
  const fin = pairAt(find(m => m.kind === 'finish'), from), afterGate = p => at.filter(x => x[1] <= p).at(-1)?.[0] || 0;
  // Bonus gates: markers the builder tied together, then the closest two a path runs between.
  const opts = [];
  bonus.forEach((a, i) => bonus.slice(i + 1).forEach(b => {
    const tied = !!a.gid && a.gid === b.gid, d = dist(a, b); if (!tied && (a.gid || b.gid || a.set !== b.set || d < MIN || d > MAX)) return;
    const hit = paths.flatMap((p, k) => passes(p, a, b).map(h => ({...h, k}))).sort((x, y) => x.off - y.off)[0], own = tied && said[a.gid];
    if (own) opts.push({a, b, d: 0, hit: {fork: own.fork, side: own.side.toLowerCase()}}); else if (hit) opts.push({a, b, d: tied ? 0 : d, hit});
  }));
  const used = new Set(), gates = [];
  opts.sort((x, y) => x.d - y.d).forEach(o => { if (used.has(o.a) || used.has(o.b)) return; used.add(o.a).add(o.b); gates.push(o.hit); });
  const sides = (forks || []).map((f, i) => { const [s, e] = [nearest(main, f[0]), nearest(main, f.at(-1))].sort((x, y) => x - y); const f2 = info?.forks?.find(x => x.fork === i + 1), an = wayName(f2?.A?.name), bn = wayName(f2?.B?.name); return {k: i + 1, s, e, a: 0, b: 0, ...(an && bn ? {an, bn} : {})}; });
  const single = {}; let end = 0;
  gates.forEach(h => { if (h.fork) { sides[h.fork - 1][h.side]++; return; } const f = h.k ? sides[h.k - 1] : sides.find(x => h.at >= x.s && h.at <= x.e); if (f) f[h.k ? 'b' : 'a']++; else if (fin !== undefined && h.at > fin) end++; else { const n = afterGate(h.at); single[n] = (single[n] || 0) + 1; } });
  const steps = [...sides.filter(f => f.a || f.b).map(f => ({after: afterGate(f.s), a: f.a, b: f.b, ...(f.an ? {an: f.an, bn: f.bn} : {})})), ...Object.entries(single).map(([n, a]) => ({after: Number(n), a, b: null}))].sort((x, y) => x.after - y.after);
  return {steps, end, loose: bonus.length - used.size};
}
