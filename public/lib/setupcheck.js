// What's wrong with an event as typed in Setup, before it's saved. Pure logic, tested in Node.
const n = v => v === null || v === undefined || v === '' ? null : Number(v), bad = (v, min) => n(v) !== null && !(n(v) >= min);
const day = s => { const y = Number(String(s).slice(0, 4)); return !s || (y >= 2000 && y < 2100); };
// The first problem, in words for the person saving, or ''.
export function setupProblem(c) {
  if (!String(c.name || '').trim()) return 'The event needs a name.';
  if (!day(c.start) || !day(c.end) || (c.dates || []).some(d => !day(d.date))) return 'Check the contest days: one of the years looks wrong.';
  if (c.dayStart && c.contestStart && c.contestStart < c.dayStart && !(c.dayEnd && c.dayEnd < c.dayStart)) return 'The contest can\u2019t start before the doors open. Check the two times.';
  for (const k of c.classes || []) {
    if (!String(k.name || '').trim()) return 'One of the classes has no name.';
    if (bad(k.feeAdult, 0) || bad(k.feeYoung, 0)) return `The entry fees for ${k.name} can\u2019t be below zero.`;
    if (bad(k.limit, 0)) return `The driver limit for ${k.name} can\u2019t be below zero. Leave it blank for no limit.`;
  }
  for (const b of c.scoreButtons || []) { if (!String(b.label || '').trim()) return 'One of the scoring buttons has no name.'; if (n(b.pts) === null || !Number.isFinite(n(b.pts))) return `The points for ${b.label} need to be a number.`; }
  if (n(c.timeLimitSec) && bad(c.timeLimitSec, 10)) return 'The run time limit needs to be at least 10 seconds.';
  if (bad(c.pointOut, 0)) return 'The point out limit can\u2019t be below zero. Use 0 for none.';
  return '';
}
// A class whose course was removed goes to the first course, which is what Setup shows for it.
export const fixCourses = c => { const ids = new Set((c.courses || []).map(x => x.id)), first = c.courses?.[0]?.id; return first ? (c.classes || []).map(k => ids.has(k.courseId) ? k : {...k, courseId: first}) : c.classes; };
// Numbers in an event are numbers, whatever is saved: screens put them straight into the page.
const num = v => v === null || v === undefined || v === '' ? v : Number(v) || 0;
export function plainNumbers(c) {
  if (!c) return c;
  const map = m => ({...m, bounds: (m.bounds || []).map(Number), line: (m.line || []).map(num2), forks: (m.forks || []).map(f => ({...f, pts: (f.pts || []).map(num2)})), gates: (m.gates || []).map(g => ({...g, x: Number(g.x) || 0, y: Number(g.y) || 0}))});
  return {...c, ...(c.classes ? {classes: c.classes.map(k => ({...k, ...pick(k, ['feeAdult', 'feeYoung', 'limit'])}))} : {}), ...(c.scoreButtons ? {scoreButtons: c.scoreButtons.map(b => ({...b, ...pick(b, ['pts'])}))} : {}),
    ...(c.courses ? {courses: c.courses.map(co => co.map?.bounds ? {...co, map: map(co.map)} : co)} : {})};
}
// A point on the driving line: "x,y" as text, or [x, y].
const num2 = p => typeof p === 'string' ? p.split(',').map(x => Number(x) || 0).join(',') : Array.isArray(p) ? p.map(x => Number(x) || 0) : Number(p) || 0;
const pick = (o, ks) => Object.fromEntries(ks.filter(k => k in o).map(k => [k, num(o[k])]));
export const plainScore = s => ({...s, ...pick(s, ['total', 'base', 'penalty', 'timeMs'])});
