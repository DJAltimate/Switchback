// Whether a registration form still says what's already saved, so an unchanged form isn't saved (and emailed) again.
// Pure logic, tested in Node.
import {stable} from './driverstats.js';
const text = s => String(s ?? '').trim();
const some = o => Object.fromEntries(Object.entries(o || {}).filter(([, n]) => Number(n)));
const blank = v => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length);
const tidy = v => (Array.isArray(v) ? [...v].map(String).sort() : typeof v === 'string' ? v.trim() : v);   // ticking boxes in another order is the same answer

// What the driver chose and typed. r = the form's answers; pick = {nk, self, kidCounts}, the entries they come to.
// Trucks are compared by sameTrucks, because editing one in the garage changes the registration too.
export function formKey(r, {nk = 0, self = {}, kidCounts = {}} = {}) {
  const named = !!(nk && r.kidConsent), each = f => Array.from({length: nk}, (_, j) => f(j));
  return stable([text(r.first), text(r.last), text(r.adult), nk, some(self),
    Object.fromEntries(Object.entries(kidCounts).map(([k, l]) => [k, each(j => Number(l?.[j]) || 0)]).filter(([, l]) => l.some(Boolean))),
    named, named ? each(j => text(r.kidNames?.[j])) : [], each(j => !!r.kidFirst?.[j]),
    text(r.setup), text(r.judge), !!r.freeAsk, !!r.ack,
    Object.fromEntries(Object.entries(r.answers || {}).filter(([, v]) => !blank(v)).map(([k, v]) => [k, tidy(v)]))]);
}
// The trucks a save would write against the saved ones, {classId: {slot: truck}}. Something the saved truck has no
// record of (it was saved by an older version of the app) isn't a change the driver made.
export function sameTrucks(now, saved) {
  const flat = m => new Map(Object.entries(m || {}).flatMap(([k, l]) => Object.entries(l || {}).filter(([, x]) => x).map(([key, x]) => [`${k}|${key}`, x])));
  const a = flat(now), b = flat(saved);
  return a.size === b.size && [...a].every(([k, x]) => { const y = b.get(k); return !!y && ['id', 'name', 'number', 'build', 'scale', 'brand', 'kit', 'model'].every(f => y[f] === undefined || text(x[f]) === text(y[f])); });
}
