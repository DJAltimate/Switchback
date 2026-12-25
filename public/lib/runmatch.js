// Which run belongs to which entry of a registration. Pure logic, used by the app and the Worker, tested in Node.
//
// Entries in a class are counted off in order (the registrant's, then each youth driver's), so adding or dropping one
// shifts everyone behind it. A run's id is {entry}_{class}_{number}, but the number is only a name: a run stays with the
// driver it was made for, found by who they are (and their truck), never by their place in the list. A run that was
// called or scored is never moved, renamed or deleted here.
import {spots} from './waitlist.js';
import {slotWho, slotCar, kidName, nick, slotLabel, disp} from './youth.js';

const low = s => nick(s).toLowerCase(), waiting = r => (r.state || 'waiting') === 'waiting', isKid = r => r.kid !== null && r.kid !== '' && r.kid !== undefined;
const GONE = -1;
// The number at the end of a run's id when it's one of this registration's runs in this class, else -1. By id rather than
// run.uid: a walk-in's runs can be linked to an account later and still belong to the walk-in's registration.
function numberIn(e, classId, id) { const p = `${e.id}_${classId}_`, n = String(id).startsWith(p) ? String(id).slice(p.length) : ''; return /^\d+$/.test(n) ? Number(n) : -1; }

// Who a run was made for: null = the registrant, a number = that youth driver's place in the registration now, GONE = a
// youth driver who isn't on it any more, undefined = an old run that doesn't say.
function whoseRun(e, r) {
  if (r.kid === undefined) return undefined;
  if (!isKid(r)) return null;
  const j = Number(r.kid), ids = e.kidIds || [];
  if (r.kidId) { const at = ids.indexOf(r.kidId); return at >= 0 ? at : ids[j] ? GONE : j; }
  const m = String(r.display || '').match(/^(.*?)\s*\([^()]*\)\s*$/), n = m ? low(m[1]) : '', at = n && e.kidConsent ? (e.kidNames || []).findIndex(x => low(x) === n) : -1;
  return at >= 0 ? at : j;
}

// One class: {slots: [{i, kid, id, run}], left: [runs no entry claims]}. A slot without a run has run null and an unused id.
export function matchClass(e, classId, runs) {
  const slots = Array.from({length: spots(e.counts?.[classId])}, (_, i) => ({i, kid: slotWho(e, classId, i).kid, car: slotCar(e, classId, i)?.id || '', id: '', run: null}));
  const all = (runs || []).map(r => ({r, n: numberIn(e, classId, r.id)})).filter(x => x.n >= 0).sort((a, b) => a.n - b.n).map(x => ({...x, who: whoseRun(e, x.r)}));
  const free = new Set(all), open = () => slots.filter(s => !s.run);
  const take = (s, x) => { if (x) { s.run = x.r; s.id = x.r.id; free.delete(x); } };
  const pass = fits => open().forEach(s => take(s, [...free].find(x => fits(s, x))));
  // Same driver and same truck first (their own number when the truck is entered twice).
  pass((s, x) => s.car && x.r.carId === s.car && x.who === s.kid && x.n === s.i);
  pass((s, x) => s.car && x.r.carId === s.car && x.who === s.kid);
  // Then the same driver. When they have fewer entries than runs, the runs that already happened are the ones kept.
  for (const kid of new Set(open().map(s => s.kid))) {
    const want = open().filter(s => s.kid === kid), have = [...free].filter(x => x.who === kid);
    const keep = have.length > want.length ? new Set([...have.filter(x => !waiting(x.r)), ...have.filter(x => waiting(x.r))].slice(0, want.length)) : new Set(have);
    want.forEach(s => take(s, [...free].find(x => keep.has(x) && x.n === s.i)));
    want.filter(s => !s.run).forEach(s => take(s, [...free].find(x => keep.has(x))));
  }
  pass((s, x) => x.who === undefined && x.n === s.i);
  // A youth driver whose name was replaced: a run that hasn't happened yet passes to the new name.
  pass((s, x) => x.who === GONE && Number(x.r.kid) === s.kid && waiting(x.r));
  const used = new Set(all.map(x => x.n));
  open().forEach(s => { let n = s.i; while (used.has(n)) n++; used.add(n); s.id = `${e.id}_${classId}_${n}`; });
  return {slots, left: [...free].map(x => x.r)};
}
// An unused run id in a class, number i if it's free.
export function freshId(e, classId, runs, i = 0) { const used = new Set((runs || []).map(r => numberIn(e, classId, r.id))); while (used.has(i)) i++; return `${e.id}_${classId}_${i}`; }

// Runs waiting in line that no entry claims any more: the class or the driver was dropped. Returns their ids.
export function leftoverIds(entries, classes, runs) {
  const by = new Map(), out = new Set();   // runs by the registration and class in their id
  (runs || []).forEach(r => { const p = String(r.id).replace(/_\d+$/, ''); if (p !== r.id) by.set(p, [...(by.get(p) || []), r]); });
  if (by.size) (entries || []).forEach(e => (classes || []).forEach(k => { const l = by.get(`${e.id}_${k.id}`); if (l) matchClass(e, k.id, l).left.filter(waiting).forEach(r => out.add(r.id)); }));
  return out;
}

// What a registration's runs need after the driver changed it. Returns
//  set: {run id: fields} for waiting runs whose driver has a new place or name,  del: ids of waiting runs that were dropped,
//  added: entries with no run yet, removed: runs no entry claims, renamed: [{from, to}]. key names an entry for "already told".
export function syncRuns(e, classes, runs) {
  const out = {set: {}, del: [], added: [], removed: [], renamed: []};
  (classes || []).forEach(k => {
    const {slots, left} = matchClass(e, k.id, runs), nth = {};
    slots.forEach(s => {
      const who = s.kid === null ? 'self' : e.kidIds?.[s.kid] || 'k' + s.kid, n = nth[who] = (nth[who] ?? -1) + 1;
      if (!s.run) { out.added.push({key: `${k.id}:${who}:${n}`, label: `${slotLabel(e, k.id, s.i)}, ${k.name}`}); return; }
      if (!waiting(s.run) || s.run.kid === undefined) return;
      const kidId = s.kid === null ? '' : String(e.kidIds?.[s.kid] || ''), want = {kid: s.kid, display: runName(e, s.kid), ...(kidId ? {kidId} : {})};
      const diff = Object.fromEntries(Object.entries(want).filter(([f, v]) => (s.run[f] ?? null) !== v));
      if (!Object.keys(diff).length) return;
      out.set[s.run.id] = diff;
      if (diff.display) { const from = plain(s.run), to = plain({display: want.display, kid: s.kid}); if (from !== to && !out.renamed.some(x => x.from === from && x.to === to)) out.renamed.push({from, to}); }
    });
    left.forEach(r => { if (waiting(r)) out.del.push(r.id);
      out.removed.push({key: 'x:' + r.id, label: `${plain(r)}, ${k.name}${waiting(r) ? (r.paid ? ' (was paid)' : '') : r.state === 'done' ? ' (already ran, score kept)' : ' (already called)'}`}); });
  });
  return out;
}
// The name a run shows: "Pat L.", or "Sam (Pat L.)" for a youth driver.
export const runName = (e, kid) => (kid === null || kid === undefined ? disp(e.name) : `${kidName(e, kid)} (${disp(e.name)})`);
const plain = r => (isKid(r) ? String(r.display || '').replace(/\s*\([^()]*\)\s*$/, '') : String(r.display || '')) || 'A driver';

// The staff phone alert: {title, body}. x = syncRuns' lists.
export function changeAlert(e, {added = [], removed = [], renamed = [], withdrawn = false}) {
  const list = l => l.map(x => x.label).join('; ');
  if (withdrawn) return {title: `${e.name} withdrew`.slice(0, 80), body: 'They won\u2019t be racing. Their spots went back to their classes.'};
  return {title: `Registration changed: ${e.name}`.slice(0, 80), body: [added.length ? `Added: ${list(added)}.` : '', removed.length ? `Removed: ${list(removed)}.` : '', ...renamed.map(x => `${x.from} is now ${x.to}.`), added.length ? 'Tick the new ones on Check-in.' : ''].filter(Boolean).join(' ').slice(0, 200)};
}
