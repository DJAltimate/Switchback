// A driver's entries (slots): which runs belong to them, and keeping runs in step with the registration.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {applyFree} from './lib/queue.js';
import {slotWho, kidName, slotLabel, slotCar} from './lib/youth.js';
let G = {};
export function initSlots(g) { G = g; }
// ---------- shared helpers: slots ----------
function slotsFor(e) {
  const c = G.ST.c, out = [], byRun = Object.fromEntries(G.ST.runs.map(r => [r.id, r]));
  (c.classes || []).forEach(k => { for (let i = 0; i < (e.counts?.[k.id] || 0); i++) {
    const id = `${e.id}_${k.id}_${i}`, run = byRun[id] || {}, who = slotWho(e, k.id, i);
    const young = run.young ?? (who.kid !== null || !e.adult);
    out.push({id, run, k, i, young, kid: who.kid, label: slotLabel(e, k.id, i), fee: young ? k.feeYoung : k.feeAdult, uid: e.id});
  } });
  applyFree(out, e.free || 0); return out;
}
// The truck an entry runs: its own number and name, or the registrant's default number when none is picked.
const runCar = (e, s) => { const c = slotCar(e, s.k.id, s.i); return {carNumber: String(c?.number || e.carNumber || ''), carId: c?.id || '', carName: c?.name || ''}; };
const baseRun = (e, s) => ({uid: e.id, classId: s.k.id, courseId: s.k.courseId, k: s.i, young: s.young, ...runCar(e, s), kid: s.kid ?? null, display: s.kid == null ? G.disp(e.name) : `${kidName(e, s.kid)} (${G.disp(e.name)})`, present: !!e.present, seq: Date.now() + s.i, state: 'waiting', paid: false, tech: false});
// A run joins the end of its course's line the moment it becomes fully checked in (present, teched, paid or free),
// so someone finishing check-in late doesn't push back people who were ready earlier.
const ready = (r, free) => !!(r.present && r.tech && (r.paid || free));
function joinLine(s, before, after) { return !ready(before, s.free) && ready(after, s.free) && (after.state || 'waiting') === 'waiting' ? {seq: Date.now() + s.i} : {}; }
async function patchRun(e, s, patch) { const base = s.run.uid ? s.run : baseRun(e, s); await G.db.set(`contests/${G.ST.cid}/runs/${s.id}`, {...(s.run.uid ? {} : base), ...patch, ...joinLine(s, base, {...base, ...patch})}); }

export {slotsFor, runCar, baseRun, joinLine, patchRun};
