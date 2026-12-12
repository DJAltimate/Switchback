// Season standings across the events of one competition. Pure logic, tested in Node.
// Points by place in each class at each event (default 25, 20, 16, 13, 11, 10 ... 1). A driver is a person plus their
// driver number on that entry (a parent and the child they enter are different drivers); classes are matched by name
// across events. bestN > 0 counts only each driver's best N events (per class table, and per event total overall).
import {rankClass} from './scoring.js';
export const DEFAULT_POINTS = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// events: [{id, name, date, classes:[{id,name}], runs:[...], scores:[...]}]
export function seasonStandings(events, {points = DEFAULT_POINTS, bestN = 0} = {}) {
  const pts = place => points[place - 1] || 0;
  const classes = {}, drivers = {};   // class key -> {name, rows: {driverKey: {perEvent: {eventId: {place, points}}}}}
  events.forEach(ev => {
    (ev.classes || []).forEach(k => {
      const fin = (ev.scores || []).filter(s => s.classId === k.id && s.status === 'final'); if (!fin.length) return;
      const key = norm(k.name), C = classes[key] = classes[key] || {name: k.name, rows: {}};
      rankClass(fin).forEach(s => {
        const run = (ev.runs || []).find(r => r.id === (s.runId || s.id)); if (!run?.uid) return;
        const dk = `${run.uid}#${run.k || 0}`;
        drivers[dk] = {name: s.display || run.display, carNumber: run.carNumber || drivers[dk]?.carNumber || ''};
        const row = C.rows[dk] = C.rows[dk] || {perEvent: {}};
        row.perEvent[ev.id] = {place: s.rank, points: pts(s.rank)};
      });
    });
  });
  const total = perEvent => { const list = Object.values(perEvent).map(x => x.points).sort((a, b) => b - a); return (bestN > 0 ? list.slice(0, bestN) : list).reduce((a, b) => a + b, 0); };
  const placesOf = perEvent => Object.values(perEvent).map(x => x.place);
  // Ties: more points, then more wins, more 2nds, ..., then name.
  const cmp = (a, b) => b.points - a.points || tieBreak(a.places, b.places) || a.name.localeCompare(b.name);
  const tieBreak = (a, b) => { for (let p = 1; p <= 20; p++) { const d = b.filter(x => x === p).length - a.filter(x => x === p).length; if (d) return d; } return 0; };
  const same = (a, b) => a.points === b.points && !tieBreak(a.places, b.places);
  const rankRows = rows => { rows.sort(cmp); rows.forEach((r, i) => { r.rank = i && same(rows[i - 1], r) ? rows[i - 1].rank : i + 1; }); return rows; };
  const byClass = Object.values(classes).map(C => ({name: C.name, rows: rankRows(Object.entries(C.rows).map(([dk, r]) => ({driver: dk, ...drivers[dk], perEvent: r.perEvent, points: total(r.perEvent), places: placesOf(r.perEvent), events: Object.keys(r.perEvent).length})))}))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Overall: each event's class points added up, then best N events.
  const overall = {};
  Object.values(classes).forEach(C => Object.entries(C.rows).forEach(([dk, r]) => Object.entries(r.perEvent).forEach(([ev, x]) => {
    const o = overall[dk] = overall[dk] || {perEvent: {}, places: []}; const e = o.perEvent[ev] = o.perEvent[ev] || {points: 0, place: 99}; e.points += x.points; o.places.push(x.place);
  })));
  const overallRows = rankRows(Object.entries(overall).map(([dk, o]) => ({driver: dk, ...drivers[dk], perEvent: o.perEvent, points: total(o.perEvent), places: o.places, events: Object.keys(o.perEvent).length})));
  return {events: events.map(e => ({id: e.id, name: e.name, date: e.date})), byClass, overall: overallRows};
}
