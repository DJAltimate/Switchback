// Common prizes: one prize entered once, given to many class places. Each row has a grid of class × place
// checkboxes. Every ticked box is a real prize doc in contests/{cid}/prizes (so matching, hand-off, notify,
// inventory, costs and sponsor tasks work as for any prize), id cp_{gid}_{classId}_{place}, with common: gid and
// linked: true. Editing the common prize updates every linked box; editing one box from its class card unlinks
// that box ("customized") until it's re-linked. A box whose sponsor alone was changed stays linked, with ownSponsor: true:
// it keeps its own sponsor and co-sponsors and follows the common prize for the rest. Class-only prizes add to the common ones.
// contests/{cid}/commonPrizes/{gid} = {title, kind, about, value, cost, sponsorId, sponsor, sponsorUrl, cosponsors, photo, inventoryId,
//   make: {needed, by}, autoName, engrave: {fields, custom}, ticks: {classId: [1,2,3]}, newClasses, seen: [classIds], order}
import {PLACES} from './lib/prizes.js';
import {keepSponsorPhoto} from './lib/prizephoto.js';
import {creditText, sponsorFields, sameSponsors} from './lib/credit.js';
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
export const boxId = (gid, classId, place) => `cp_${gid}_${classId}_${place}`;
// What a linked box takes from its common prize.
const COPY = ['kind', 'about', 'value', 'sponsorId', 'sponsor', 'sponsorUrl', 'cosponsors', 'photo', 'inventoryId', 'engrave'];
export const boxTitle = (g, k, place) => g.autoName ? `${k.name} ${ord(place)} Place ${g.title}`.slice(0, 120) : g.title;
export const ticked = (g, classId, place) => (g.ticks?.[classId] || []).map(Number).includes(Number(place));

export function boxDoc(g, k, place) {
  const d = {award: {type: 'place', classId: k.id, place}, title: boxTitle(g, k, place), common: g.id, linked: true};
  COPY.forEach(f => { d[f] = g[f] ?? (f === 'engrave' || f === 'cosponsors' ? null : ''); });
  return d;
}
// Firestore gives a map's keys back in its own order, so the order doesn't count; nor does a blank against a missing field.
const plain = v => Array.isArray(v) ? (v.length ? v.map(plain) : null) : v && typeof v === 'object' ? Object.keys(v).sort().map(k => [k, plain(v[k])]) : v === '' ? null : v ?? null;
export const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));

// Brings the prize docs in line with one common prize. Returns the number of writes.
// prizes: the event's prize docs; costs: {prizeId: cost}; place winners come from forPlace (already-final classes).
export async function syncCommon(db, cid, g, classes, prizes, costs, winnerFor) {
  let n = 0;
  for (const k of classes) for (const pl of PLACES) {
    const id = boxId(g.id, k.id, pl), ex = prizes.find(p => p.id === id), on = ticked(g, k.id, pl);
    if (on && !ex) {
      const d = {...boxDoc(g, k, pl), order: (g.order || 0) + pl, ts: Date.now(), make: g.make?.needed ? {needed: true, by: g.make.by || '', status: 'todo'} : {needed: false}};
      const w = winnerFor?.(k.id, pl); if (w) Object.assign(d, {winner: w, handoff: 'pending'});
      await db.set(`contests/${cid}/prizes/${id}`, d, false); n++;
      if (Number(g.cost)) { await db.set(`contests/${cid}/prizeCosts/${id}`, {cost: Number(g.cost)}, false); n++; }
    } else if (on && ex && ex.linked !== false) {
      const want = boxDoc(g, k, pl), diff = {}; if (ex.ownSponsor) Object.assign(want, sponsorFields(ex));
      if (keepSponsorPhoto(want, ex)) want.photo = ex.photo;
      else if (ex.photoBy) Object.assign(diff, {photoBy: '', photoVary: false});
      [...COPY, 'title'].forEach(f => { if (!same(ex[f], want[f])) diff[f] = want[f]; });
      const mk = g.make?.needed ? {...(ex.make?.needed ? ex.make : {status: 'todo'}), needed: true, by: g.make.by || ''} : {needed: false};
      if (!same(ex.make?.needed ? {needed: true, by: ex.make.by} : {needed: false}, g.make?.needed ? {needed: true, by: g.make.by || ''} : {needed: false})) diff.make = mk;
      if (Object.keys(diff).length) { await db.set(`contests/${cid}/prizes/${id}`, {...diff, ts: Date.now()}); n++; }
      if ((Number(costs?.[id]) || 0) !== (Number(g.cost) || 0)) { await db.set(`contests/${cid}/prizeCosts/${id}`, {cost: Number(g.cost) || 0}, false); n++; }
    } else if (!on && ex) { await db.del(`contests/${cid}/prizes/${id}`); n++; if (costs?.[id] != null) await db.del(`contests/${cid}/prizeCosts/${id}`).catch(() => {}); }
  }
  return n;
}
// Classes added since the prize was last looked at: tick them when the prize says so.
export function withNewClasses(g, classes) {
  const seen = new Set(g.seen || []), fresh = classes.filter(k => !seen.has(k.id));
  if (!fresh.length) return null;
  const ticks = {...(g.ticks || {})};
  if (g.newClasses) fresh.forEach(k => { ticks[k.id] = [...PLACES]; });
  return {ticks, seen: classes.map(k => k.id)};
}
// The class places of a common prize that aren't from its usual sponsor, as [who, [places]].
export function otherSponsors(g, classes, prizes) {
  const m = new Map();
  for (const k of classes) for (const pl of PLACES) { const p = ticked(g, k.id, pl) && prizes.find(x => x.id === boxId(g.id, k.id, pl)); if (!p || sameSponsors(p, g)) continue;
    const who = creditText(p) || 'No sponsor'; m.set(who, [...(m.get(who) || []), `${k.name} ${ord(pl)}`]); }
  return [...m];
}
// What changes on one class place's prize when it goes to these sponsors (f = sponsorFields).
export function moveTo(p, g, f) {
  const d = {...f};
  if (p.linked !== false) d.ownSponsor = !sameSponsors(f, g);
  if (p.photoBy === 'sponsor' && !keepSponsorPhoto(f, p)) Object.assign(d, {photo: p.linked !== false ? g.photo || '' : '', photoBy: '', photoVary: false});   // the old sponsor's own picture
  return d;
}
export {ENGRAVE, engraveText} from './lib/engrave.js';
