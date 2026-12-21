// A truck's pedigree: the wins, podiums and Best in Show wins it earned, which travel with it when it changes owner.
// Pure logic, tested in Node. Stored on the car: profiles/{uid}/cars/{carId}.pedigree = [{kind: 'result' | 'bis',
// event, date, cls, place, of, scale, driver}], newest first. driver is '' when that owner chose to hide their name.
// Two more kinds: 'title' = a season or series title won with it ({event: season or series name, cls, date, co}), and
// 'record' = one earlier owner's totals with it ({own, runs, events, wins, podiums, finished, beat, others}).
// The car keeps its id (carId) across owners, so Show and Shine's "one win per truck per season" still finds it.
const key = p => p.kind === 'record' ? 'record|' + p.own : [p.kind, p.event, p.cls || p.scale || '', p.place || ''].join('|');

// This owner's part: podium finishes with this truck (rows from My garage history: {carId, place, of, class, c}) and
// Best in Show wins (contests whose vote saved this truck as a winner).
export function pedigreeFrom(rows, contests, carId, driver, startOf = c => c?.start || '') {
  const out = [];
  (rows || []).forEach(r => { if (r.carId === carId && r.place && r.place <= 3) out.push({kind: 'result', event: r.c?.name || '', date: String(startOf(r.c) || '').slice(0, 10), cls: r.class || '', place: r.place, of: r.of || 0, driver}); });
  (contests || []).forEach(c => Object.entries(c?.vote?.winnerTrucks || {}).forEach(([scale, t]) => { if (t?.carId === carId && c.vote?.state === 'done') out.push({kind: 'bis', event: c.name || '', date: String(startOf(c) || '').slice(0, 10), scale, driver}); }));
  return out;
}
// Which owner a 'record' belongs to, so a truck that comes back to an earlier owner isn't counted twice.
export const ownerMark = (uid, carId) => { let h = 5381; for (const ch of `${carId}|${uid}`) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const COUNTS = ['runs', 'events', 'wins', 'podiums', 'finished', 'beat', 'others'];
// This owner's totals with the truck, from their stats summary (lib/driverstats.js); null when it never ran.
export const recordOf = (s, {uid, carId, date = '', driver = ''}) => s?.runs ? {kind: 'record', event: 'Record', own: ownerMark(uid, carId), date: String(date).slice(0, 10), driver, ...Object.fromEntries(COUNTS.map(k => [k, Number(s[k]) || 0]))} : null;
// Everyone else's totals with this truck added up (own = the mark to leave out); null when there are none.
export function recordTotals(list, own = '') {
  const l = (list || []).filter(p => p.kind === 'record' && p.own !== own); if (!l.length) return null;
  return Object.fromEntries(COUNTS.map(k => [k, l.reduce((t, p) => t + (Number(p[k]) || 0), 0)]));
}
// The pedigree a truck carries: what it already had plus new entries, without repeats, newest first, at most 200.
// An entry it already had keeps its driver (a Best in Show win stays with who won it); an owner's totals are replaced.
export function mergePedigree(had, add) {
  const seen = new Set(), out = [];
  const rec = p => p?.kind === 'record';
  [...(add || []).filter(rec), ...(had || []), ...(add || []).filter(p => !rec(p))].forEach(p => { const k = key(p); if (!p?.event || seen.has(k)) return; seen.add(k); out.push(p); });
  out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const totals = out.filter(rec).slice(0, 50); return [...out.filter(p => !rec(p)).slice(0, 200 - totals.length), ...totals];
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
export const pedigreeLine = p => p.kind === 'record' ? `${p.runs} run${p.runs === 1 ? '' : 's'}, ${p.finished} finished${p.others ? `, beat ${p.beat} of ${p.others} drivers` : ''} \u00b7 ${p.driver ? 'driven by ' + p.driver : 'previous owner'}`
  : (p.kind === 'title' ? `${p.co ? 'Co-champion' : 'Champion'} in ${p.cls}` : p.kind === 'bis' ? `Best in Show (${p.scale})` : `${ord(p.place)} in ${p.cls}`) + `, ${p.event}${p.date ? ' (' + p.date.slice(0, 7) + ')' : ''} \u00b7 ${p.driver ? 'driven by ' + p.driver : 'previous owner'}`;
export const pedigreeSummary = list => { const w = (list || []).filter(p => p.kind === 'result' && p.place === 1).length, pod = (list || []).filter(p => p.kind === 'result').length, b = (list || []).filter(p => p.kind === 'bis').length, t = (list || []).filter(p => p.kind === 'title').length, r = recordTotals(list);
  return [t && `${t} title${t > 1 ? 's' : ''}`, w && `${w} win${w > 1 ? 's' : ''}`, pod && `${pod} podium${pod > 1 ? 's' : ''}`, b && `${b} Best in Show`, r && `${r.runs} run${r.runs > 1 ? 's' : ''}`].filter(Boolean).join(' \u00b7 '); };
export const validEmail = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || '').trim());
