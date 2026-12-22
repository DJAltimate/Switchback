// What a driver's earlier registrations already say, so the profile-first form doesn't ask again. Pure logic, tested in
// Node. Nothing extra is saved for this: the answers are read from the driver's own earlier entries.
import {slotWho, slotCar, nick} from './youth.js';

// Questions that are asked once per competition; every other question is asked for each event.
export const ONCE = ['heard', 'prev'];
export const splitFields = F => ({once: (F.fields || []).filter(f => ONCE.includes(f.id)), each: (F.fields || []).filter(f => !ONCE.includes(f.id))});

// hist: [{contest, entry}] of this driver. Newest first, by when they last saved it.
export const newest = hist => [...(hist || [])].sort((a, b) => (Number(b.entry.ts) || 0) - (Number(a.entry.ts) || 0));
const answerOf = (e, id) => { const v = e.answers?.[id] ?? e.form?.answers?.[id]; if (v !== undefined && v !== '') return v;
  return id === 'heard' ? e.heard || e.form?.heard || '' : id === 'prev' ? e.form?.prev || (e.prev === undefined ? '' : e.prev ? 'Yes' : 'No') : ''; };

// The answers about the person: name, age group, youth drivers, and the once-only questions. contest = the event they are
// registering for, F = its form. Someone who was under 18 is asked again (we never store an age).
export function whoFrom(hist, contest, F) {
  const l = newest(hist), e = l[0]?.entry; if (!e) return null;
  const words = String(e.name || '').trim().split(/\s+/), out = {first: e.form?.first || words[0] || '', last: e.form?.last || words.slice(1).join(' '), adult: e.adult ? 'Yes, 18 or older' : '', answers: {}};
  if (e.adult && F.askYoung) {
    const n = Math.min(Math.max(1, Math.min(6, Number(F.maxYoung) || 5)), Number(e.young) || 0);
    if (n) Object.assign(out, {parent: true, young: n, kidConsent: !!e.kidConsent, kidNames: e.kidConsent ? (e.kidNames || []).slice(0, n).map(nick) : []});
  }
  const comp = l.filter(h => h.contest.compId && h.contest.compId === contest.compId);
  splitFields(F).once.forEach(f => {
    let v = comp.map(h => answerOf(h.entry, f.id)).find(x => x !== '') ?? '';
    if (f.id === 'prev' && comp.some(h => h.entry.present || answerOf(h.entry, 'prev') === 'Yes')) v = 'Yes';   // they have been to one by now
    if (v !== '' && (!f.options?.length || f.options.includes(v))) out.answers[f.id] = v;
  });
  return out;
}

// The classes and trucks of an earlier entry, for this event's classes. kids = youth drivers on the form now, matched by
// nickname (by place when they have none). missing = classes this event doesn't have.
export function sameClasses(from, contest, {cars = [], young = 0, kidNames = [], perClass = 1} = {}) {
  const {contest: old, entry: e} = from, self = {}, kidCounts = {}, carsFor = {}, missing = [], key = s => nick(s).toLowerCase();
  const seat = j => { const n = e.kidConsent && key(e.kidNames?.[j]); const hit = n ? kidNames.findIndex(x => key(x) === n) : -1; return hit >= 0 ? hit : n && kidNames.some(x => key(x)) ? -1 : j; };
  (old.classes || []).forEach(k => {
    const n = (Number(e.counts?.[k.id]) || 0) + (Number(e.wait?.[k.id]?.n) || 0); if (!n) return;
    const to = (contest.classes || []).find(x => k.compClassId && x.compClassId === k.compClassId) || (contest.classes || []).find(x => x.id === k.id || String(x.name).trim().toLowerCase() === String(k.name).trim().toLowerCase());
    if (!to) { missing.push(k.name); return; }
    for (let i = 0; i < n; i++) {
      const w = slotWho(e, k.id, i), j = w.kid === null ? null : seat(w.kid); let t;
      if (j === null) { t = self[to.id] || 0; if (t >= perClass) continue; self[to.id] = t + 1; }
      else { if (j < 0 || j >= young) continue; const a = kidCounts[to.id] ||= Array.from({length: young}, () => 0); t = a[j]; if (t >= perClass) continue; a[j]++; }
      const id = slotCar(e, k.id, i)?.id; if (id && cars.some(c => c.id === id)) (carsFor[to.id] ||= {})[j === null ? `s${t}` : `k${j}_${t}`] = id;
    }
  });
  return {self, kidCounts, carsFor, missing};
}
// The latest entry that had any classes, in this competition if there is one.
export function lastWithClasses(hist, contest) {
  const l = newest(hist).filter(h => Object.values(h.entry.counts || {}).some(n => Number(n) > 0) || Object.keys(h.entry.wait || {}).length);
  return l.find(h => h.contest.compId && h.contest.compId === contest.compId) || l[0] || null;
}
