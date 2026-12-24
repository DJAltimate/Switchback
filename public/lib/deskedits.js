// Changes the check-in desk made to a registration (a class added or moved, another truck, a youth driver's name) live on
// the registration itself, while the driver's form remembers what they last typed (entry.form). Without this, a driver who
// opens the form later and saves would undo what the desk did. Pure logic, tested in Node.
import {stable} from './driverstats.js';
const typed = (form, k, key) => String(form?.carsFor?.[k]?.[key] || (key === 's0' ? form?.cars?.[k] : '') || '');
const trim = l => { const a = (l || []).map(n => Number(n) || 0); while (a.length && !a.at(-1)) a.pop(); return a; };

// What the form starts from: the driver's own answers, with the desk's changes on top.
export function formFrom(mine) {
  const f = mine?.form; if (!f) return {};
  const out = {...f}; if (!mine.self || !f.self) return out;
  const waits = k => Number(mine.wait?.[k]?.n) > 0;   // the desk's counts leave out waitlisted spots, so those classes stay as asked
  const self = {}, kidCounts = {};
  new Set([...Object.keys(mine.self), ...Object.keys(mine.kidCounts || {}), ...Object.keys(f.self), ...Object.keys(f.kidCounts || {})]).forEach(k => {
    const from = waits(k) ? f : mine, n = Number(from.self?.[k]) || 0, kids = trim(from.kidCounts?.[k]);
    if (n) self[k] = n; if (kids.length) kidCounts[k] = kids;
  });
  Object.assign(out, {self, kidCounts});
  if (mine.kidConsent && mine.kidNames?.length) out.kidNames = mine.kidNames;
  const carsFor = JSON.parse(JSON.stringify(f.carsFor || {}));
  Object.entries(mine.carsFor || {}).forEach(([k, m]) => Object.entries(m || {}).forEach(([key, x]) => { (carsFor[k] ||= {})[key] = x?.id || ''; }));
  return {...out, carsFor};
}
// The truck the desk set for an entry, when the driver hasn't picked another one since: it keeps the number, "not box
// stock" note and so on that the desk gave it. null = use the truck as it is in the garage.
export function deskCar(mine, k, key, id) {
  const x = mine?.carsFor?.[k]?.[key]; if (!x || (x.id || '') !== (id || '')) return null;
  if (!x.id) return x.number ? x : null;   // just a number, typed at the desk
  return x.moved || (mine.form && typed(mine.form, k, key) !== x.id) ? x : null;
}
// The parts the desk can change, to notice when they changed while the form was open.
export const deskKey = e => (e ? stable([Object.fromEntries(Object.entries(e.self || {}).filter(([, n]) => Number(n))), Object.fromEntries(Object.entries(e.kidCounts || {}).map(([k, l]) => [k, trim(l)]).filter(([, l]) => l.length)), e.kidNames || [],
  Object.fromEntries(Object.entries(e.carsFor || {}).map(([k, m]) => [k, Object.fromEntries(Object.entries(m || {}).map(([key, x]) => [key, [x?.id || '', x?.number || '', !!x?.moved, ...(x?.allowed ? [true] : [])]]))]).filter(([, m]) => Object.keys(m).length))]) : '');
