// Season awards an organizer can hand out besides the titles. Pure functions, tested in Node.
// Worked out from the season's final runs; the organizer confirms a winner before anyone else sees it. Announced
// winners are kept on the season: season.honors = {award id: {winners: [{driver, name}], at} | null}. No numbers are
// kept there: a driver's stats stay their own.
import {classResults, summary, finished} from './driverstats.js';
import {titleMinimum} from './seasons.js';

export const AWARDS = [
  {id: 'improved', name: 'Most Improved', what: 'The biggest gain in field beaten between the first and second half of the season.'},
  {id: 'clean', name: 'Cleanest Driver', what: 'The fewest penalty points per run.'},
  {id: 'iron', name: 'Iron Crawler', what: 'Ran every event of the season.', all: true}
];
export const MIN_IMPROVED = 4, MIN_IRON = 3;
const one = n => Math.round(n * 10) / 10, pct = n => Math.round(n * 100);

// events: the season's events with results, oldest first: [{id, classes (the ones that count), scoreButtons, runs, scores}].
// Returns {need, improved, clean, iron}; each is a list of {driver, name, value, note}, best first.
export function seasonAwards(events, {minPct = 60} = {}) {
  const by = {}, need = titleMinimum(events.length, minPct || 60);
  events.forEach(e => (e.classes || []).forEach(k => classResults({contest: e, classId: k.id, runs: e.runs, scores: (e.scores || []).filter(s => s.status === 'final')})
    .rows.forEach(r => { if (!r.uid) return; const d = by[r.driver] = by[r.driver] || {driver: r.driver, lines: []}; d.name = r.name || d.name || ''; d.lines.push({...r, cid: e.id, buttons: buttonsOf(e)}); })));
  const all = Object.values(by).map(d => ({...d, ran: [...new Set(d.lines.map(l => l.cid))]})), able = all.filter(d => d.ran.length >= need);
  const field = (d, ids) => summary(d.lines.filter(l => ids.includes(l.cid))).field;
  const order = (list, dir) => list.sort((a, b) => dir * (a.value - b.value) || a.name.localeCompare(b.name));
  // Each driver's own events split in half, oldest first; with an odd number the middle one is left out.
  const improved = able.flatMap(d => {
    const ids = d.ran.filter(id => field(d, [id]) != null), h = Math.floor(ids.length / 2); if (ids.length < MIN_IMPROVED) return [];
    const a = field(d, ids.slice(0, h)), b = field(d, ids.slice(-h));
    return b > a ? [{driver: d.driver, name: d.name, value: b - a, note: `beat ${pct(a)}% of the field, then ${pct(b)}%`}] : [];
  });
  // Somebody who rarely finishes also collects few penalties, so at least half the runs have to be finished.
  const clean = able.filter(d => d.lines.filter(finished).length * 2 >= d.lines.length).map(d => { const s = summary(d.lines);
    return {driver: d.driver, name: d.name, value: s.penaltyPerRun, note: `${one(s.penaltyPerRun)} penalty points per run over ${s.runs} run${s.runs === 1 ? '' : 's'}`}; });
  const iron = events.length < MIN_IRON ? [] : all.filter(d => d.ran.length === events.length).map(d => ({driver: d.driver, name: d.name, value: d.ran.length, note: `all ${events.length} events`}));
  return {need, improved: order(improved, -1), clean: order(clean, 1), iron: order(iron, 1)};
}
const buttonsOf = e => (e.scoreButtons || []).map(b => ({id: b.id, label: b.label || '', pts: Number(b.pts) || 0}));

// The awards announced for a season, in a fixed order.
export const announced = season => AWARDS.flatMap(a => { const w = season?.honors?.[a.id]?.winners; return w?.length ? [{...a, winners: w}] : []; });
// Do the results still say the same as what was announced? (A score can be corrected later.)
export function stillRight(award, winners, list) {
  const ids = winners.map(w => w.driver);
  if (award.all) return ids.length === list.length && list.every(x => ids.includes(x.driver));
  return ids.every(id => list.some(x => x.driver === id));
}
