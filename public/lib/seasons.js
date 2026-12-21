// Seasons: date ranges that group a competition's events. Pure logic, tested in Node.
// A season is seasons/{id} = {compId, name, start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', published, points, bestN, minPct,
// awards, allAround, final, ts}. Every event belongs to one season: the one it names (contest.seasonId), or else the
// season its start date falls in (the earliest-starting one when two overlap). Events with no date and no season
// belong to none.
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const pad = n => String(n).padStart(2, '0');

// 'current' (today inside it), 'future' (not started) or 'past' (ended).
export function seasonStatus(s, today) {
  if (!okDate(s?.start) || !okDate(s?.end)) return 'future';
  return today < s.start ? 'future' : today > s.end ? 'past' : 'current';
}

// Seasons that include a date, earliest start first.
export const seasonsOn = (seasons, date) => okDate(date) ? (seasons || []).filter(s => okDate(s.start) && okDate(s.end) && s.start <= date && date <= s.end).sort(byStart) : [];
const byStart = (a, b) => String(a.start).localeCompare(String(b.start)) || String(a.name).localeCompare(String(b.name));

// The season an event is in: its series' season when it's in a series, else its own pick when that season still
// exists, else the one its start date falls in.
export function seasonIdOf(contest, seasons, start) {
  const mine = (seasons || []).filter(s => s.compId === contest?.compId);
  if (contest?.seriesId) { const home = mine.find(s => (s.series || []).some(x => x.id === contest.seriesId)); if (home) return home.id; }
  if (contest?.seasonId && mine.some(s => s.id === contest.seasonId)) return contest.seasonId;
  return seasonsOn(mine, start)[0]?.id || '';
}

// Splits a competition's seasons for the Season dropdown. Current: running today, earliest start on top; when none is
// running, the next one to start moves up to Current. Future: by start. Past: most recently ended first.
// Unpublished seasons are left out unless staff is true.
export function bucketSeasons(seasons, today, {staff = false} = {}) {
  const vis = (seasons || []).filter(s => staff || s.published);
  const out = {current: [], future: [], past: []};
  vis.forEach(s => out[seasonStatus(s, today)].push(s));
  out.current.sort(byStart); out.future.sort(byStart); out.past.sort((a, b) => String(b.end).localeCompare(String(a.end)));
  if (!out.current.length && out.future.length) out.current.push(out.future.shift());
  return out;
}

// A name from the dates: "Winter 2026–27" when it crosses a year, "Summer 2027" when it doesn't.
const SEASON_OF_MONTH = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Fall', 'Fall', 'Fall', 'Winter'];
export function suggestName(start, end) {
  if (!okDate(start)) return '';
  const y1 = Number(start.slice(0, 4)), y2 = okDate(end) ? Number(end.slice(0, 4)) : y1, m = Number(start.slice(5, 7)) - 1;
  const word = SEASON_OF_MONTH[m];
  return y2 > y1 ? `${word} ${y1}\u2013${String(y2).slice(2)}` : `${word} ${y1}`;
}

// A starting range for a new season around a date: the first of its month to the end of the third month after.
export function defaultRange(date) {
  if (!okDate(date)) return {start: '', end: ''};
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
  const em = m + 3, ey = y + Math.floor((em - 1) / 12), emm = ((em - 1) % 12) + 1;
  const last = new Date(Date.UTC(ey, emm, 0)).getUTCDate();
  return {start: `${y}-${pad(m)}-01`, end: `${ey}-${pad(emm)}-${pad(last)}`};
}

// The first season for a competition that has events but no seasons yet: covers every dated event.
export function firstSeason(starts) {
  const ds = (starts || []).filter(okDate).sort(); if (!ds.length) return null;
  const r = defaultRange(ds[0]);
  const lastDay = ds[ds.length - 1];
  if (lastDay > r.end) { const y = Number(lastDay.slice(0, 4)), m = Number(lastDay.slice(5, 7)); r.end = `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; }
  return {...r, name: suggestName(r.start, r.end)};
}

// How many events a driver must have run in a class to win its title: a share of the counted events, rounded up.
// While the season runs it's measured against the events held so far; once it's over or final, against all of them.
export const titleMinimum = (events, pct) => Number(pct) > 0 ? Math.ceil((Number(events) || 0) * Number(pct) / 100) : 0;

// A clean season record from the form, or a string saying what's wrong.
export function seasonRecord(f) {
  const name = String(f?.name || '').trim().slice(0, 60);
  if (!okDate(f?.start) || !okDate(f?.end)) return 'Pick a start and an end date.';
  if (f.end < f.start) return 'The season has to end after it starts.';
  const points = (Array.isArray(f.points) ? f.points : String(f.points || '').split(/[,\s]+/)).map(Number).filter(n => Number.isFinite(n) && n >= 0).slice(0, 50);
  return {name: name || suggestName(f.start, f.end), start: f.start, end: f.end, published: !!f.published,
    points, bestN: Math.max(0, Math.min(50, Number(f.bestN) || 0)), minPct: Math.max(0, Math.min(100, Number(f.minPct ?? 60) || 0)),
    awards: !!f.awards, allAround: !!f.allAround, prizes: !!f.prizes};
}

// ---- series ----
// A series lives inside one season: season.series = [{id, name, points (empty = the season's), bestN, minRule, awards,
// final}]. Events join a series with contest.seriesId.
export const seriesList = season => Array.isArray(season?.series) ? season.series : [];
// {season, series} for a series id, or null.
export function findSeries(seasons, id) {
  if (!id) return null;
  for (const s of seasons || []) { const x = seriesList(s).find(r => r.id === id); if (x) return {season: s, series: x}; }
  return null;
}
// The series an event is in (only while that series still exists), or ''.
export const seriesIdOf = (contest, seasons) => findSeries((seasons || []).filter(s => s.compId === contest?.compId), contest?.seriesId)?.series.id || '';
// Title minimum for a series: every round ('all'), every round but one ('allButOne', only for 5 or more rounds), or none.
export const SERIES_RULES = [['all', 'Every round'], ['allButOne', 'All but one round (5 or more rounds)'], ['none', 'No minimum']];
export function seriesMinimum(rounds, rule = 'all') {
  const n = Math.max(0, Number(rounds) || 0);
  return rule === 'none' ? 0 : rule === 'allButOne' && n >= 5 ? n - 1 : n;
}
// A clean series record from the form, or a string saying what's wrong.
export function seriesRecord(f, id) {
  const name = String(f?.name || '').trim().slice(0, 60); if (!name) return 'Give the series a name.';
  // Blank points = use the season's.
  const points = (Array.isArray(f.points) ? f.points : String(f.points || '').split(/[,\s]+/).filter(Boolean)).map(Number).filter(n => Number.isFinite(n) && n >= 0).slice(0, 50);
  return {id: String(id || '').slice(0, 40), name, points,
    bestN: Math.max(0, Math.min(50, Number(f.bestN) || 0)), minRule: SERIES_RULES.some(r => r[0] === f.minRule) ? f.minRule : 'all', awards: !!f.awards, prizes: !!f.prizes, final: !!f.final};
}
// Splits one season's events for the "By series" view: each series (first round first), then one-off events.
export function bySeries(season, events, seriesOf, startOf = () => '') {
  const groups = seriesList(season).map(x => ({series: x, events: events.filter(e => seriesOf(e) === x.id)})).filter(g => g.events.length);
  const first = g => g.events.map(e => startOf(e) || '').sort()[0] || '';
  groups.sort((a, b) => first(a).localeCompare(first(b)) || a.series.name.localeCompare(b.series.name));
  const loose = events.filter(e => !groups.some(g => g.series.id === seriesOf(e)));
  if (loose.length) groups.push({series: null, events: loose});
  return groups;
}

// ---- standings ties the organizer decides ----
// season.ties = {[tieKey]: {how: 'co' | 'runoff', winner: driverKey, drivers: [driverKeys], by, at}}. A decision only
// stands while the same drivers are still tied; if the standings change, the organizer is asked again.
export const tieKey = (scope, className) => (String(scope || 'season') + '~' + String(className || '').trim().toLowerCase()).replace(/[^a-z0-9~_-]+/gi, '_').slice(0, 120);
export function tieDecision(ties, key, drivers) {
  const d = ties?.[key]; if (!d) return null;
  const a = [...(d.drivers || [])].sort().join('|'), b = [...drivers].sort().join('|');
  return a === b && (d.how === 'co' || (d.how === 'runoff' && drivers.includes(d.winner))) ? d : null;
}

// Pretty range: "Dec 1, 2026 – Mar 31, 2027".
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = d => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
export const rangeText = s => okDate(s?.start) && okDate(s?.end) ? `${fmt(s.start)} \u2013 ${fmt(s.end)}` : 'Dates not set';
