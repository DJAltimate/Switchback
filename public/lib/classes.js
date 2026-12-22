// Classes: one list per competition that trickles down. Pure logic, tested in Node.
//
// competition.classes = [{id, name, scale, fit, feeAdult, feeYoung, rules}] (fit = which trucks: lib/fit.js): every class the competition runs, with its
// default fees and rules. A season can switch some off (season.classesOff = [ids]); each event picks which classes it
// runs (contest.classes, each linked back with compClassId) and keeps its own course, driver limit and fee changes.
// An event can also run a class the season has off, or one that isn't on the competition's list at all: an
// event-only class. Event-only classes don't count toward season or series standings unless the organizer ticks
// "counts" on that event's class.
import {SCALES} from './trucks.js';
import {cleanFit} from './fit.js';
export const normName = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const slug = s => normName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'class';

// The competition class an event class belongs to: its link, else the competition class with the same name, else null.
export function compClassOf(k, compClasses) {
  const list = compClasses || [];
  return (k?.compClassId && list.find(c => c.id === k.compClassId)) || list.find(c => normName(c.name) === normName(k?.name)) || null;
}

// Does an event's class count toward its season's (and series') standings?
export function classCounts(k, compClasses, season) {
  if (k?.counts === true) return true;
  if (k?.counts === false) return false;
  if (!(compClasses || []).length) return true;   // competitions without a class list yet: every class counts, as before
  const cc = compClassOf(k, compClasses); if (!cc) return false;
  return !(season?.classesOff || []).includes(cc.id);
}
// Is it an event-only class (not on the competition's list, or off for this season)?
export const eventOnly = (k, compClasses, season) => !!(compClasses || []).length && (!compClassOf(k, compClasses) || (season?.classesOff || []).includes(compClassOf(k, compClasses).id));

// A competition's first class list, from its events: one class per name (newest event's fees and rules win).
export function compClassesFrom(events) {
  const out = new Map();
  [...(events || [])].sort((a, b) => String(b._start || '').localeCompare(String(a._start || ''))).forEach(e => (e.classes || []).forEach(k => {
    const key = normName(k.name); if (!key || out.has(key)) return;
    out.set(key, {id: 'cc-' + slug(k.name), name: String(k.name).trim(), scale: scaleGuess(k.name), feeAdult: Number(k.feeAdult) || 0, feeYoung: Number(k.feeYoung) || 0, rules: k.rules || ''});
  }));
  const ids = new Set(), list = [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  list.forEach(c => { let id = c.id, n = 2; while (ids.has(id)) id = c.id + '-' + n++; c.id = id; ids.add(id); });
  return list;
}
// A scale from a class name such as "SCX24 Stock" or "1/18th Box Stock" ('' when there's no clue).
export function scaleGuess(name) {
  const n = normName(name);
  if (/1\/18|\b18th\b|trx-?4m/.test(n)) return '1/18';
  if (/1\/24|\b24th\b|scx24|\b24\b/.test(n)) return '1/24';
  if (/1\/30|\b30th\b|scx30|\b30\b/.test(n)) return '1/30';
  if (/1\/10|\b10th\b/.test(n)) return '1/10';
  return '';
}

// A new event class from a competition class: its name, fees and rules, on the first course.
export const eventClassFrom = (cc, courseId = '', id = '') => ({id: id || 'k' + Math.random().toString(36).slice(2, 10), compClassId: cc.id, name: cc.name, scale: cc.scale || '', courseId,
  feeAdult: Number(cc.feeAdult) || 0, feeYoung: Number(cc.feeYoung) || 0, rules: cc.rules || ''});

// The class list on an event's Setup: every competition class (on or off at this event, and whether the season runs
// it), then the event's own classes that aren't on the list.
export function classRows(eventClasses, compClasses, season) {
  const off = new Set(season?.classesOff || []), evs = eventClasses || [];
  const rows = (compClasses || []).map(cc => { const i = evs.findIndex(k => compClassOf(k, compClasses)?.id === cc.id); return {cc, on: i >= 0, index: i, inSeason: !off.has(cc.id)}; });
  evs.forEach((k, i) => { if (!compClassOf(k, compClasses)) rows.push({cc: null, on: true, index: i, inSeason: false, name: k.name}); });
  return rows;
}

// A clean competition class list from the form, or a string saying what's wrong.
export function compClassList(list) {
  const seen = new Set(), out = [];
  for (const c of list || []) {
    const name = String(c?.name || '').trim().slice(0, 60); if (!name) continue;
    if (seen.has(normName(name))) return `Two classes are called "${name}".`; seen.add(normName(name));
    out.push({id: String(c.id || 'cc-' + slug(name)).slice(0, 40), name, scale: c.fit ? c.fit.scales?.[0] || '' : SCALES.includes(c.scale) ? c.scale : '', feeAdult: Math.max(0, Number(c.feeAdult) || 0), feeYoung: Math.max(0, Number(c.feeYoung) || 0), rules: String(c.rules || '').slice(0, 4000), ...(c.fit ? {fit: cleanFit(c.fit)} : {})});
  }
  if (out.length > 60) return 'Up to 60 classes.';
  return out;
}

// Standings group classes by name. When a class is renamed mid-season, its earlier events still have the old name, so
// every event of a linked class gets the name its newest event uses. events come oldest first; nothing is saved.
export function oneName(events, compClasses) {
  const names = {}, idOf = k => k.compClassId || compClassOf(k, compClasses)?.id || '';
  events.forEach(e => (e.classes || []).forEach(k => { if (idOf(k)) names[idOf(k)] = k.name; }));
  return events.map(e => ({...e, classes: (e.classes || []).map(k => ({...k, name: names[idOf(k)] || k.name}))}));
}
