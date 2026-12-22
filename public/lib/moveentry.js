// Moving one entry to another class at check-in, adding one, or taking one out. Pure logic, tested in Node.
//
// Entries in a class are numbered: the registrant's first, then each youth driver's (lib/youth.js), and a run's id is
// {entry}_{class}_{number}. So moving one entry can renumber the family's other entries in both classes; map says which
// run goes where.
import {slotWho, slotCar, carKey} from './youth.js';

const listOf = (e, k) => Array.from({length: Number(e.counts?.[k]) || 0}, (_, i) => { const w = slotWho(e, k, i); return {kid: w.kid, car: slotCar(e, k, i), old: {k, i}}; });

// Lays out the classes in next ({class: [{kid, car, old}]}). Returns {entry: whole fields to save, map: [{from: {k, i} |
// null for a new entry, to: {k, i}}]}.
function layout(e, next) {
  const place = s => (s.kid === null ? -1 : s.kid);
  Object.values(next).forEach(l => { l.sort((a, b) => place(a) - place(b)); const n = {}; l.forEach(s => { const p = place(s); s.truck = n[p] = (n[p] ?? -1) + 1; }); });

  // Older and walk-in entries may only have counts (slotWho says how those read). When the result doesn't read that
  // way, write down whose entry is whose for every class.
  const plain = l => l.every((s, j) => s.kid === (!e.adult || j === 0 ? null : j - 1));
  const split = !!e.self || !Object.values(next).every(plain);
  const lists = split && !e.self ? {...Object.fromEntries(Object.keys(e.counts || {}).map(k => [k, listOf(e, k)])), ...next} : next;

  const entry = {counts: {...(e.counts || {})}, carsFor: {...(e.carsFor || {})}};
  if (e.cars) entry.cars = {...e.cars};
  if (split) { entry.self = {...(e.self || {})}; entry.kidCounts = {...(e.kidCounts || {})}; }
  Object.entries(lists).forEach(([k, l]) => {
    if (l.length) entry.counts[k] = l.length; else delete entry.counts[k];
    if (!split) return;
    const mine = l.filter(s => s.kid === null).length, kids = [];
    l.forEach(s => { if (s.kid !== null) { while (kids.length <= s.kid) kids.push(0); kids[s.kid]++; } });
    while (kids.length && kids.length < (e.kidCounts?.[k] || []).length) kids.push(0);
    if (mine) entry.self[k] = mine; else delete entry.self[k];
    if (kids.length) entry.kidCounts[k] = kids; else delete entry.kidCounts[k];
  });
  Object.entries(next).forEach(([k, l]) => {
    const cars = {}; l.forEach(s => { if (s.car) cars[carKey(s)] = s.car; });
    if (Object.keys(cars).length) entry.carsFor[k] = cars; else delete entry.carsFor[k];
    if (entry.cars) { if (cars.s0?.id) entry.cars[k] = cars.s0; else delete entry.cars[k]; }
  });
  return {entry, map: Object.entries(next).flatMap(([k, l]) => l.map((s, j) => ({from: s.old, to: {k, i: j}})))};
}

// Moves entry number i of a class to another class; to = null takes it out (its map line has to: null). car = the truck
// as it should be saved in the new class. null when there is no such entry.
export function moveEntry(e, from, i, to, car) {
  const src = listOf(e, from), it = src[i]; if (!it || from === to) return null;
  src.splice(i, 1);
  const next = {[from]: src};
  if (to) next[to] = [...listOf(e, to), {...it, car: car === undefined ? it.car : car}];
  const r = layout(e, next); if (!to) r.map.push({from: {k: from, i}, to: null});
  return r;
}
// One more entry in a class, for the registrant (kid = null) or one of their youth drivers.
export const addEntry = (e, k, kid = null) => layout(e, {[k]: [...listOf(e, k), {kid, car: null, old: null}]});
// The number of a person's last entry in a class, or -1.
export const lastEntry = (e, k, kid = null) => listOf(e, k).reduce((n, s, i) => (s.kid === kid ? i : n), -1);

// The runs to save and delete. rid(k, i) = a run's id, runs = {id: run}, moved = extra fields for the entry that moved.
// Returns {set: {id: run}, del: [ids]}, or {busy: run} when a run that would be renumbered was already called or scored.
export function moveRuns(map, rid, runs, movedTo, moved) {
  const set = {}, gone = new Set(), changed = map.filter(m => m.from && (!m.to || m.from.k !== m.to.k || m.from.i !== m.to.i));
  for (const m of changed) {
    const r = runs[rid(m.from.k, m.from.i)]; if (!r) continue;
    if ((r.state || 'waiting') !== 'waiting') return {busy: r};
    gone.add(rid(m.from.k, m.from.i));
    if (m.to) { const {id, ...d} = r; set[rid(m.to.k, m.to.i)] = {...d, k: m.to.i, ...(movedTo && m.to.k === movedTo && m.from.k !== movedTo ? moved : {})}; }
  }
  return {set, del: [...gone].filter(id => !set[id])};
}
