// Car numbers. Pure logic, tested in Node.
//
// A number is 1 to 999 (no 0, no letters; leading zeros are dropped, so 04 is 4). Numbers are reserved per class in
// each competition: numbers/{compId}~{classId}~{num} = {compId, classId (competition class id), num, uid, holder
// (driver key, see season.js driverOf), name, at, lastAt}. The same number can be used in different classes, and by
// different drivers in different competitions. The first driver to race with a number in a class claims it. They keep
// it while they keep racing that class: at least half of the season's events once two have been held, 60% after
// that. A holder who falls below is quietly released (the organizer's screen does it); a number held over from last
// season stays until two events of the new season are in.

// Numbers nobody may race with.
export const BANNED = ['666'];
// The cleaned-up number, or '' for blank. Throws nothing: use numberError to explain a bad one.
export function normNumber(s) {
  const t = String(s ?? '').trim(); if (!t) return '';
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t); return n >= 1 && n <= 999 && !BANNED.includes(String(n)) ? String(n) : null;
}
export const numberError = s => normNumber(s) !== null ? '' : BANNED.includes(String(Number(String(s).trim()))) ? `#${Number(String(s).trim())} isn\u2019t allowed. Pick another number.` : normNumber(s) === null ? `"${String(s).trim()}" isn\u2019t a car number. Numbers are 1 to 999, digits only.` : '';
export const validNumber = s => normNumber(s) !== null;

export const numberDocId = (compId, classId, num) => `${compId}~${classId}~${num}`;

// How many events a holder must have raced in a class to keep their number, out of the events held so far.
export function keepMinimum(held) {
  const n = Math.max(0, Number(held) || 0);
  if (n < 2) return 0;               // too early in the season to judge: everyone keeps their number
  return n === 2 ? 1 : Math.ceil(n * 0.6);
}

// Which claims to release. claims: [{id, classId, holder, at}]; ran(classId, holder, sinceDate) = events that driver
// raced in that class since that date; held(classId, sinceDate) = events held (with results) in that class since then.
// A claim is measured from the later of its claim date and the season start.
export function lapsed(claims, seasonStart, ran, held) {
  return (claims || []).filter(c => {
    const since = [seasonStart || '', Number(c.at) > 0 ? new Date(Number(c.at)).toISOString().slice(0, 10) : ''].sort().pop();
    const h = held(c.classId, since); return ran(c.classId, c.holder, since) < keepMinimum(h);
  });
}

// The first claims from past results: for each class and number, the first driver who raced with it.
// events: [{date, classes: [{id, compClassId}], runs: [{uid, classId, carNumber, display, driver}]}], oldest first.
export function seedClaims(events) {
  const out = new Map();
  [...(events || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).forEach(e => (e.runs || []).forEach(r => {
    const k = (e.classes || []).find(x => x.id === r.classId), num = normNumber(r.carNumber);
    if (!k?.compClassId || !num || !r.uid || !r.driver) return;
    const key = k.compClassId + '~' + num; if (out.has(key)) return;
    out.set(key, {classId: k.compClassId, num, uid: r.uid, holder: r.driver, name: String(r.display || '').slice(0, 60), date: e.date || ''});
  }));
  return [...out.values()];
}

// The numbers a registration would race with: [{classId (competition class), num, holder, name}], skipping blanks and
// event-only classes. slots: [{compClassId, num, holder, name}].
export function wanted(slots) {
  const seen = new Set();
  return (slots || []).filter(s => s.compClassId && normNumber(s.num)).map(s => ({classId: s.compClassId, num: normNumber(s.num), holder: s.holder, name: s.name || ''}))
    .filter(s => { const k = s.classId + '~' + s.num + '~' + s.holder; if (seen.has(k)) return false; seen.add(k); return true; });
}
// Two drivers of one registration (say a parent and their kid) asking for the same number in the same class.
export function clashes(list) {
  const by = {}; (list || []).forEach(s => { const k = s.classId + '~' + s.num; (by[k] = by[k] || new Set()).add(s.holder); });
  return Object.entries(by).filter(([, h]) => h.size > 1).map(([k]) => k);
}
