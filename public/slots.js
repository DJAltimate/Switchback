// A driver's entries (slots): which runs belong to them, and keeping runs in step with the registration.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {dingDong} from './audio.js';
import {slotCar, regChange} from './lib/youth.js';
import {runName} from './lib/runmatch.js';
import {slotList} from './lib/slotlist.js';
import {syncReg} from './regsync.js';
let G = {};
export function initSlots(g) { G = g; }
// ---------- shared helpers: slots ----------
const slotsFor = e => slotList(e, G.ST.c.classes, G.ST.allRuns);
// The truck an entry runs: its own number and name, or the registrant's default number when none is picked.
const runCar = (e, s) => { const c = slotCar(e, s.k.id, s.i); return {carNumber: String(c?.number || e.carNumber || ''), carId: c?.id || '', carName: c?.name || ''}; };
const baseRun = (e, s) => ({uid: e.id, classId: s.k.id, courseId: s.k.courseId, k: s.i, young: s.young, ...runCar(e, s), kid: s.kid ?? null, kidId: s.kid == null ? '' : String(e.kidIds?.[s.kid] || ''), display: runName(e, s.kid), present: !!e.present, seq: Date.now() + s.i, state: 'waiting', paid: false, tech: false});
// A run joins the end of its course's line the moment it becomes fully checked in (present, teched, paid or free),
// so someone finishing check-in late doesn't push back people who were ready earlier.
const ready = (r, free) => !!(r.present && r.tech && (r.paid || free));
// Entries a checked-in driver added to their registration afterwards: marking them present made a run for every entry
// they had then, so a newer one has no run yet and won't reach the schedule until someone ticks it on Check-in.
const lateSlots = e => e.present && !e.withdrawn ? slotsFor(e).filter(s => !s.run.uid) : [];
// The check-in desk hears about it at once: a chime and a note on every open screen that can check people in.
const ckDesk = () => G.TEAM() && ['present', 'tech', 'pay', 'walkin'].some(p => G.CAN(p));
function regChangeAlert(before, after) {
  if (!G.ST.c || !ckDesk()) return;
  const old = new Map(before.map(e => [e.id, e]));
  const notes = after.map(e => ({e, ch: regChange(old.get(e.id), e, G.ST.c.classes || [])})).filter(x => x.ch);
  if (!notes.length) return;
  notes.forEach(x => syncReg(G, G.ST.cid, x.e.id, 5000));   // in case the driver's phone lost its connection right after saving
  dingDong(); try { navigator.vibrate?.([300, 120, 300]); } catch (x) {}
  const el = G.$('#regchg') || Object.assign(document.createElement('div'), {id: 'regchg', className: 'note regchg'}); el.setAttribute('role', 'alert');
  if (!el.isConnected) document.body.appendChild(el);
  const line = ({e, ch}) => `<div><b>${G.esc(e.name)}</b> changed their registration after check-in.${ch.added.length ? ` Added: ${ch.added.map(x => G.esc(x.label)).join('; ')}.` : ''}${ch.removed.length ? ` Removed: ${ch.removed.map(x => G.esc(x.label)).join('; ')}.` : ''}
    <button class="btn sm" data-a="regchgopen" data-id="${e.id}">Open on Check-in</button></div>`;
  el.innerHTML = notes.map(line).join('') + (el.dataset.more ? el.dataset.more : '') + '<button class="btn sm" data-a="regchgx">Dismiss</button>';
  el.dataset.more = notes.map(line).join('') + (el.dataset.more || '');
  el.hidden = false;
}
function joinLine(s, before, after) { return !ready(before, s.free) && ready(after, s.free) && (after.state || 'waiting') === 'waiting' ? {seq: Date.now() + s.i} : {}; }
// What this screen just wrote to each run. On a slow phone a second tick can come before the live feed shows the first
// one; building on this keeps it from writing the first tick back to unticked.
const wrote = new Map();
// Runs this screen just took off the schedule by unticking something. Ticked again within 10 minutes (a wrong tap, or Undo),
// they get their old place back instead of going to the end of the line.
const dropped = new Map(), KEEP_PLACE = 10 * 60e3;
async function patchRun(e, s, patch) {
  const path = `contests/${G.ST.cid}/runs/${s.id}`, w = wrote.get(path), mine = w && Date.now() - w.at < 3000 ? w.doc : {}, base = {...(s.run.uid ? s.run : baseRun(e, s)), ...mine};
  const next = {...base, ...patch}, back = Date.now() - (dropped.get(path) || 0) < KEEP_PLACE;
  if (ready(base, s.free) && !ready(next, s.free)) dropped.set(path, Date.now());
  const p = {...patch, ...(back ? {} : joinLine(s, base, next))}; if (ready(next, s.free)) dropped.delete(path);
  wrote.set(path, {at: Date.now(), doc: {...mine, ...p}});
  await G.db.set(path, {...(s.run.uid ? {} : base), ...p});
}

export {slotsFor, runCar, baseRun, lateSlots, regChangeAlert, joinLine, patchRun};
