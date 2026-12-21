// A truck's pedigree: the wins, podiums and Best in Show wins it earned, which travel with it when it changes owner.
// Pure logic, tested in Node. Stored on the car: profiles/{uid}/cars/{carId}.pedigree = [{kind: 'result' | 'bis',
// event, date, cls, place, of, scale, driver}], newest first. driver is '' when that owner chose to hide their name.
// The car keeps its id (carId) across owners, so Show and Shine's "one win per truck per season" still finds it.
const key = p => [p.kind, p.event, p.cls || p.scale || '', p.place || ''].join('|');

// This owner's part: podium finishes with this truck (rows from My garage history: {carId, place, of, class, c}) and
// Best in Show wins (contests whose vote saved this truck as a winner).
export function pedigreeFrom(rows, contests, carId, driver, startOf = c => c?.start || '') {
  const out = [];
  (rows || []).forEach(r => { if (r.carId === carId && r.place && r.place <= 3) out.push({kind: 'result', event: r.c?.name || '', date: String(startOf(r.c) || '').slice(0, 10), cls: r.class || '', place: r.place, of: r.of || 0, driver}); });
  (contests || []).forEach(c => Object.entries(c?.vote?.winnerTrucks || {}).forEach(([scale, t]) => { if (t?.carId === carId && c.vote?.state === 'done') out.push({kind: 'bis', event: c.name || '', date: String(startOf(c) || '').slice(0, 10), scale, driver}); }));
  return out;
}
// The pedigree a truck carries: what it already had plus new entries, without repeats, newest first, at most 200.
export function mergePedigree(had, add) {
  const seen = new Set(), out = [];
  [...(add || []), ...(had || [])].forEach(p => { const k = key(p); if (!p?.event || seen.has(k)) return; seen.add(k); out.push(p); });
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 200);
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
export const pedigreeLine = p => (p.kind === 'bis' ? `Best in Show (${p.scale})` : `${ord(p.place)} in ${p.cls}`) + `, ${p.event}${p.date ? ' (' + p.date.slice(0, 7) + ')' : ''} \u00b7 ${p.driver ? 'driven by ' + p.driver : 'previous owner'}`;
export const pedigreeSummary = list => { const w = (list || []).filter(p => p.kind === 'result' && p.place === 1).length, pod = (list || []).filter(p => p.kind === 'result').length, b = (list || []).filter(p => p.kind === 'bis').length;
  return [w && `${w} win${w > 1 ? 's' : ''}`, pod && `${pod} podium${pod > 1 ? 's' : ''}`, b && `${b} Best in Show`].filter(Boolean).join(' \u00b7 '); };
export const validEmail = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || '').trim());
