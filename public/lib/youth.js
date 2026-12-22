// Who each entry in a class belongs to: the registrant, or one of the youth drivers (12 and under) a parent brings.
// New registrations store the breakdown: self {classId: n} (the registrant's own entries) and kidCounts
// {classId: [n for Youth Driver 1, n for Youth Driver 2, ...]}; counts {classId: total} is kept for everything else.
// Entries in a class are numbered: the registrant's first, then Youth Driver 1's, then Youth Driver 2's...
// Older registrations had only counts: the first entry was the registrant's if 18+, the rest youth drivers. Someone
// under 18 can't bring youth drivers, so all of theirs are their own.
export const nick = s => String(s || '').replace(/[<>"&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
// "Pat Lee" is shown as "Pat L."
export function disp(name) { const p = String(name).trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0]; }
export function totals(self, kidCounts, kids) {
  const out = {}, ks = new Set([...Object.keys(self || {}), ...Object.keys(kidCounts || {})]);
  ks.forEach(k => { const n = (Number(self?.[k]) || 0) + (kidCounts?.[k] || []).slice(0, kids).reduce((a, x) => a + (Number(x) || 0), 0); if (n) out[k] = n; });
  return out;
}
export function slotWho(e, classId, i) {
  if (e.self) {
    const s = Number(e.self[classId]) || 0; if (i < s) return {kid: null, truck: i, of: s};
    let r = i - s; const kc = e.kidCounts?.[classId] || [];
    for (let j = 0; j < kc.length; j++) { const n = Number(kc[j]) || 0; if (r < n) return {kid: j, truck: r, of: n}; r -= n; }
    return {kid: Math.max(0, kc.length - 1), truck: r, of: 1};
  }
  if (!e.adult) return {kid: null, truck: i, of: Number(e.counts?.[classId]) || 1};
  return i === 0 ? {kid: null, truck: 0, of: 1} : {kid: i - 1, truck: 0, of: 1};
}
export const kidName = (e, j) => (e.kidConsent && nick(e.kidNames?.[j])) || `Youth Driver ${j + 1}`;
export function slotLabel(e, classId, i) {
  const w = slotWho(e, classId, i), who = w.kid === null ? e.name : kidName(e, w.kid);
  return w.of > 1 ? `${who} \u00b7 truck ${w.truck + 1}` : who;
}
// Which garage truck runs an entry: entry.carsFor {classId: {key: {id, name, number}}}, key "s{truck}" for the
// registrant's entries and "k{kid}_{truck}" for a youth driver's. Older entries had one car per class (entry.cars).
export const carKey = w => w.kid === null ? `s${w.truck}` : `k${w.kid}_${w.truck}`;
export function slotCar(e, classId, i) {
  const w = slotWho(e, classId, i), c = e.carsFor?.[classId]?.[carKey(w)];
  if (c?.id || c?.number) return c;
  return w.kid === null && w.truck === 0 && e.cars?.[classId]?.id ? e.cars[classId] : null;
}

// A driver who is already checked in changed their own registration (added or dropped classes or youth drivers).
// Driver saves stamp entry.ts; check-in desk edits don't, so those don't count. Returns null when nothing to flag,
// else {added, removed}: lists of {classId, i, label} for entries that appeared or went away.
export function regChange(prev, next, classes = []) {
  if (!prev || !next || !prev.present || !next.present || next.withdrawn || (prev.ts || 0) === (next.ts || 0)) return null;
  // Compared driver by driver, not place by place: someone added ahead of the others doesn't change the others. A youth
  // driver is known by their saved id; one who only just got a name (or gave it up) is still the same driver.
  const was = prev.kidIds || [], now = next.kidIds || [];
  const id = {prev: j => was[j] || '#' + j, next: j => (now[j] ? (was.includes(now[j]) || was[j] || j >= (Number(prev.young) || 0) ? now[j] : '#' + j) : was[j] || '#' + j)};
  const list = (e, idOf) => { const n = {}; return classes.flatMap(k => Array.from({length: Number(e.counts?.[k.id]) || 0}, (_, i) => { const kid = slotWho(e, k.id, i).kid, p = `${k.id}_${kid === null ? 'self' : idOf(kid)}`;
    return {classId: k.id, i, key: `${p}_${n[p] = (n[p] || 0) + 1}`, label: `${slotLabel(e, k.id, i)}, ${k.name}`}; })); };
  const a = list(prev, id.prev), b = list(next, id.next), A = new Set(a.map(x => x.key)), B = new Set(b.map(x => x.key));
  const added = b.filter(x => !A.has(x.key)), removed = a.filter(x => !B.has(x.key));
  return added.length || removed.length ? {added, removed} : null;
}

// Phone alert wording. A youth driver's runs alert the parent's phone, so name the youth driver instead of "you".
// A youth run has kid set (0, 1, ...) and display "Kid name (Parent N.)".
export const runKid = r => r && r.kid !== null && r.kid !== undefined && r.kid !== '' ? (String(r.display || '').replace(/\s*\([^()]*\)\s*$/, '').trim() || 'Your youth driver') : '';
export function upAlert(r, course) {
  const k = runKid(r);
  return k ? {title: `${k} is up!`, body: `Your youth driver ${k} is up on ${course}. Bring them to the line now.`}
    : {title: 'You\u2019re up!', body: `${r.display || 'Your run'}: go to ${course} now.`};
}
export function soonAlert(r, ahead, course) {
  const k = runKid(r), n = `${ahead} run${ahead > 1 ? 's' : ''} ahead`;
  return k ? {title: ahead ? `${k}: ${n}` : `${k} is next`, body: `Your youth driver ${k} on ${course}. Head to the start area.`}
    : {title: ahead ? `${n} of you` : 'You\u2019re next', body: `${r.display} on ${course}. Head to the start area.`};
}
