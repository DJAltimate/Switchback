// Season standings across the events of one competition. Pure logic, tested in Node.
// Points by place in each class at each event (default 25, 20, 16, 13, 11, 10 ... 1). A driver is an account plus who
// drove (see driverOf): a parent and the youth driver they enter are different drivers, and a parent's second truck in
// a class is still the parent. Classes are matched by name across events. bestN > 0 counts only each driver's best N
// events (per class table, and per event total overall). minEvents > 0 marks drivers who ran fewer events in that table
// as not eligible for its title (they stay in the table).
import {rankClass} from './scoring.js';
export const DEFAULT_POINTS = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// Who drove a run, the same way at every event: the account holder ('self'), or one of their youth drivers by the
// permanent id saved on the entry (kidId), else by nickname (older runs: "Mia (Alex R.)"), else by their position in the
// parent's list. Very old runs have no kid field: their position in the class (k) told the drivers apart.
export function driverOf(run) {
  if (!run?.uid) return '';
  if (run.kid === undefined) return `${run.uid}#${run.k ? 'k' + run.k : 'self'}`;
  if (run.kid === null || run.kid === '') return `${run.uid}#self`;
  if (run.kidId) return `${run.uid}#kid:${run.kidId}`;
  const n = norm(String(run.display || '').replace(/\s*\([^()]*\)\s*$/, ''));
  return `${run.uid}#${n && !/^youth driver \d+$/.test(n) ? 'nick:' + n : 'y' + run.kid}`;
}

// events: [{id, name, date, classes:[{id,name}], runs:[...], scores:[...]}]
export function seasonStandings(events, {points = DEFAULT_POINTS, bestN = 0, minEvents = 0} = {}) {
  const pts = place => points[place - 1] || 0;
  const classes = {}, drivers = {};   // class key -> {name, rows: {driverKey: {perEvent: {eventId: {place, points}}}}}
  events.forEach(ev => {
    (ev.classes || []).forEach(k => {
      const fin = (ev.scores || []).filter(s => s.classId === k.id && s.status === 'final'); if (!fin.length) return;
      const key = norm(k.name), C = classes[key] = classes[key] || {name: k.name, rows: {}};
      rankClass(fin).forEach(s => {
        const run = (ev.runs || []).find(r => r.id === (s.runId || s.id)); if (!run?.uid) return;
        const dk = driverOf(run);
        drivers[dk] = {name: s.display || run.display, carNumber: run.carNumber || drivers[dk]?.carNumber || ''};
        const row = C.rows[dk] = C.rows[dk] || {perEvent: {}};
        // Two trucks in one class: the driver's better finish counts.
        if (!row.perEvent[ev.id] || s.rank < row.perEvent[ev.id].place) row.perEvent[ev.id] = {place: s.rank, points: pts(s.rank)};
      });
    });
  });
  const total = perEvent => { const list = Object.values(perEvent).map(x => x.points).sort((a, b) => b - a); return (bestN > 0 ? list.slice(0, bestN) : list).reduce((a, b) => a + b, 0); };
  const placesOf = perEvent => Object.values(perEvent).map(x => x.place);
  const order = events.map(e => e.id);   // events come oldest first
  // Tie-breaks for equal points, in order (and shown on screen as the reason): countback (more wins, then more 2nds...),
  // head-to-head (who finished ahead more often at the events both ran), latest shared result (the most recent event
  // all of them ran). Still tied after that: they share the place (tie: true) and the organizer decides a title.
  const countback = (a, b) => { for (let p = 1; p <= 50; p++) { const d = b.places.filter(x => x === p).length - a.places.filter(x => x === p).length; if (d) return d; } return 0; };
  const beat = (x, y) => x.place < 99 && y.place < 99 ? (x.place < y.place ? 1 : x.place > y.place ? -1 : 0) : Math.sign(x.points - y.points);
  const h2h = (r, group) => group.reduce((t, o) => o === r ? t : t + Object.keys(r.perEvent).filter(ev => o.perEvent[ev]).reduce((n, ev) => n + beat(r.perEvent[ev], o.perEvent[ev]), 0), 0);
  const latest = group => [...order].reverse().find(ev => group.every(r => r.perEvent[ev]));
  // Splits a group of tied rows by a score (lower first); each part is still tied inside.
  const split = (group, score, why) => {
    const sc = new Map(group.map(r => [r, score(r)])), parts = [];
    [...group].sort((a, b) => sc.get(a) - sc.get(b)).forEach(r => { const last = parts[parts.length - 1]; if (last && sc.get(last[0]) === sc.get(r)) last.push(r); else parts.push([r]); });
    if (parts.length > 1) parts.slice(0, -1).forEach(p => p.forEach(r => { r.tb = r.tb || why; }));
    return parts;
  };
  const resolve = group => {
    if (group.length < 2) return [group];
    const out = [];
    for (const a of split(group, r => group.filter(o => countback(o, r) < 0).length, 'countback')) {
      if (a.length < 2) { out.push(a); continue; }
      for (const b of split(a, r => -h2h(r, a), 'head-to-head')) {
        if (b.length < 2) { out.push(b); continue; }
        const ev = latest(b);
        out.push(...(ev ? split(b, r => r.perEvent[ev].place < 99 ? r.perEvent[ev].place : -r.perEvent[ev].points, 'latest shared result') : [b]));
      }
    }
    return out;
  };
  const rankRows = rows => {
    rows.sort((a, b) => b.points - a.points || String(a.name || '').localeCompare(String(b.name || '')));
    const parts = [];
    rows.forEach(r => { const last = parts[parts.length - 1]; if (last && last[0].points === r.points) last.push(r); else parts.push([r]); });
    const out = []; let rank = 1;
    parts.flatMap(resolve).forEach(p => { p.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))); p.forEach(r => { r.rank = rank; r.tie = p.length > 1; out.push(r); }); rank += p.length; });
    rows.splice(0, rows.length, ...out); return rows;
  };
  const byClass = Object.values(classes).map(C => ({name: C.name, rows: rankRows(Object.entries(C.rows).map(([dk, r]) => ({driver: dk, ...drivers[dk], perEvent: r.perEvent, points: total(r.perEvent), places: placesOf(r.perEvent), events: Object.keys(r.perEvent).length, eligible: Object.keys(r.perEvent).length >= minEvents})))}))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  // Overall: each event's class points added up, then best N events.
  const overall = {};
  Object.values(classes).forEach(C => Object.entries(C.rows).forEach(([dk, r]) => Object.entries(r.perEvent).forEach(([ev, x]) => {
    const o = overall[dk] = overall[dk] || {perEvent: {}, places: []}; const e = o.perEvent[ev] = o.perEvent[ev] || {points: 0, place: 99}; e.points += x.points; o.places.push(x.place);
  })));
  const overallRows = rankRows(Object.entries(overall).map(([dk, o]) => ({driver: dk, ...drivers[dk], perEvent: o.perEvent, points: total(o.perEvent), places: o.places, events: Object.keys(o.perEvent).length, eligible: Object.keys(o.perEvent).length >= minEvents})));
  return {events: events.map(e => ({id: e.id, name: e.name, date: e.date})), byClass, overall: overallRows};
}

// The title holders of one table: the best eligible driver, or every eligible driver still tied for that place.
export function titleOf(rows) {
  const first = (rows || []).find(r => r.eligible); if (!first) return [];
  return rows.filter(r => r.eligible && r.rank === first.rank);
}
