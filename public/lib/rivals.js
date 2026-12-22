// Rivals: two drivers who agreed to follow their head-to-head record. Pure functions, tested in Node.
// rivals/{fromUid~toUid} = {from, to, status: asked | on | declined, at}, readable by those two only. It holds no names and
// no stats: each side works the record out from the published results of classes both of them ran. Account holders 18
// and older only; a youth driver is never offered, never named and never compared.
export const MAX_RIVALS = 5;
export const rivalId = (from, to) => `${from}~${to}`;
export const otherOf = (r, uid) => r.from === uid ? r.to : r.from;
const SELF = '#self';

// Every other account holder this person has faced: [{uid, name, meets: [{cid, event, date, classId, cls, me, them}]}], most
// meetings first. One meeting = one class at one event, by each one's best run. events: mystats.js enteredEvents.
export function faced(events, uid) {
  const by = new Map();
  [...(events || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(e => (e.results || []).forEach(d => {
    const best = {}; (d.rows || []).forEach(r => { if (r.uid && r.driver === r.uid + SELF && (!best[r.uid] || r.place < best[r.uid].place)) best[r.uid] = r; });
    const me = best[uid]; if (!me) return;
    Object.values(best).forEach(r => { if (r.uid === uid) return;
      const x = by.get(r.uid) || {uid: r.uid, name: '', meets: []}; x.name = r.name || x.name || 'Driver'; by.set(r.uid, x);
      x.meets.push({cid: e.contest.id, event: e.contest.name || '', date: e.date || '', classId: d.classId, cls: d.name || '', me: {place: me.place, total: me.total}, them: {place: r.place, total: r.total}}); });
  }));
  return [...by.values()].sort((a, b) => b.meets.length - a.meets.length || a.name.localeCompare(b.name));
}

// Won, lost and tied, plus who has the current run of wins: streak > 0 is this driver's, < 0 the rival's.
export function record(meets) {
  const r = {won: 0, lost: 0, tied: 0, streak: 0};
  (meets || []).forEach(m => { const d = Math.sign(m.them.place - m.me.place); r[d > 0 ? 'won' : d < 0 ? 'lost' : 'tied']++; r.streak = !d ? 0 : Math.sign(r.streak) === d ? r.streak + d : d; });
  return r;
}

// What the page shows. People they never faced are left out, so a stranger's request never appears.
export function rivalLists(docs, uid, people) {
  const who = new Map(people.map(p => [p.uid, p])), L = {on: [], asks: [], sent: [], open: []}, taken = new Set();
  docs.forEach(r => { const p = who.get(otherOf(r, uid)), mine = r.from === uid;
    if (r.status === 'declined') { if (mine) taken.add(r.to); return; }   // declined: the one who asked can't ask again
    taken.add(otherOf(r, uid)); if (!p) return;
    (r.status === 'on' ? L.on : mine ? L.sent : L.asks).push({...p, doc: r}); });
  L.open = people.filter(p => !taken.has(p.uid)); L.count = docs.filter(r => r.status === 'on' || (r.status === 'asked' && r.from === uid)).length;
  return L;
}

// Judging: a judge never scores their own rival (public/judgerivals.js). Only accepted rivals count, and only runs the
// rival drives: youth drivers have no rivals, so a youth driver on a rival's registration can still be judged.
export const activeRivals = (docs, uid) => [...new Set((docs || []).filter(r => r.status === 'on').map(r => otherOf(r, uid)))].sort();
// lists: [{id: judge uid, uids: [their rivals]}], as each judge's own app shares them with the event's organizers.
export function rivalPair(lists, same, a, b) {
  const has = (x, y) => (lists || []).some(l => same(l.id, x) && (l.uids || []).some(u => same(u, y)));
  return has(a, b) || has(b, a);
}
// The unfinished runs on a course that somebody with these rivals can't judge.
export const barredRuns = (runs, courseId, uids) => (runs || []).filter(r => r.courseId === courseId && r.kid == null && (uids || []).includes(r.uid) && ['waiting', 'called', 'running'].includes(r.state)).map(r => r.id).sort();
