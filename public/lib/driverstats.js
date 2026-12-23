// Driver stats. Pure functions, tested in Node.
// contests/{cid}/results/{classId} holds one line per scored run of a class, saved once its results are final. My garage
// reads these small documents instead of every run and score of every event a driver entered.
import {rankClass} from './scoring.js';
import {driverOf} from './season.js';

const sum = a => a.reduce((x, y) => x + y, 0);
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
// JSON with sorted keys, to tell whether a saved document already says the same thing (Firestore doesn't keep key order).
export const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v ?? null);

// The results document of one class. Each line: who drove what, the score, the place, and the field: others = the other
// drivers in the class, beat = how many of them this run finished ahead of (going by each one's best run).
export function classResults({contest = {}, classId, runs = [], scores = []}) {
  const k = (contest.classes || []).find(x => x.id === classId) || {}, byRun = new Map(runs.map(r => [r.id, r]));
  const ranked = rankClass(scores.filter(s => s.classId === classId && byRun.has(s.runId || s.id))).map(s => ({s, r: byRun.get(s.runId || s.id)}));
  const who = r => driverOf(r) || r.id, best = {};
  ranked.forEach(({s, r}) => { best[who(r)] = Math.min(best[who(r)] ?? Infinity, s.rank); });
  const judges = {}; ranked.forEach(({s}) => new Set(s.judges?.length ? s.judges.map(j => j?.uid) : [s.judgeUid]).forEach(u => { if (u) judges[u] = (judges[u] || 0) + 1; }));   // runs judged, for their badges
  return {
    classId, name: k.name || '', scale: k.scale || '', at: Number(contest.prizeFinal?.[classId]) || 0, limitMs: (Number(contest.timeLimitSec) || 180) * 1000,
    buttons: (contest.scoreButtons || []).map(b => ({id: b.id, label: b.label || '', pts: Number(b.pts) || 0})), judges,
    rows: ranked.map(({s, r}) => ({
      runId: r.id, uid: r.uid || '', driver: who(r), name: r.display || s.display || '', carId: r.carId || '', carName: r.carName || '', carNumber: String(r.carNumber || ''),
      total: Number(s.total) || 0, timeMs: s.timeMs ?? null, place: s.rank, counts: Object.fromEntries(Object.entries(s.counts || {}).filter(([, n]) => Number(n) > 0).map(([b, n]) => [b, Number(n)])),
      marks: (s.marks || []).map(m => ({b: m.b, t: m.t, ...(m.g ? {g: m.g} : {})})), timedOut: !!s.timedOut, pointOut: !!s.pointOut, pauses: Number(s.pauses) || 0,
      others: Object.keys(best).filter(d => d !== who(r)).length, beat: Object.entries(best).filter(([d, p]) => d !== who(r) && p > s.rank).length
    }))
  };
}
// What has to change so the saved results match: classes marked final get their document, reopened ones lose it.
export function resultChanges({contest, runs, scores, saved}) {
  const out = [], had = new Map((saved || []).map(({id, ...d}) => [id, d]));
  (contest.classes || []).forEach(k => { if (!contest.prizeFinal?.[k.id]) return;
    const doc = classResults({contest, classId: k.id, runs, scores}); if (!had.has(k.id) || stable(had.get(k.id)) !== stable(doc)) out.push({classId: k.id, doc}); });
  had.forEach((d, id) => { if (!contest.prizeFinal?.[id]) out.push({classId: id, doc: null}); });
  return out;
}

// One person's lines across events. events: [{contest, date, season, results: [documents]}], any order; returns oldest first.
export function myLines(events, uid) {
  const out = events.flatMap(e => (e.results || []).flatMap(d => (d.rows || []).filter(r => r.uid === uid).map(r => ({...r, cid: e.contest.id, event: e.contest.name || '', date: e.date || '',
    season: e.season || '', fun: e.contest.countsSeason === false, classId: d.classId, cls: d.name, scale: d.scale, limitMs: d.limitMs, buttons: d.buttons || []}))));
  // An older run knows a youth driver only by nickname; join it to the same nickname's permanent id.
  const nick = l => norm(l.name.replace(/\s*\([^()]*\)\s*$/, '')), ids = {};
  out.forEach(l => { if (/#kid:/.test(l.driver)) ids[nick(l)] = l.driver; });
  out.forEach(l => { if (/#nick:/.test(l.driver) && ids[nick(l)]) l.driver = ids[nick(l)]; });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.cls.localeCompare(b.cls) || a.place - b.place);
}
// The account holder first, then each youth driver by nickname.
export function driversOf(lines, me) {
  const m = new Map();
  lines.forEach(l => { const self = l.driver.endsWith('#self'); m.set(l.driver, {id: l.driver, self, name: self ? me : l.name.replace(/\s*\([^()]*\)\s*$/, '')}); });
  return [...m.values()].sort((a, b) => b.self - a.self || a.name.localeCompare(b.name));
}

// Rulesets word the two most common penalties differently; everything else keeps its own name.
export const penaltyName = label => /roll\s*-?\s*over/i.test(label) ? 'Rollover' : /gate\s+(touch|marker)/i.test(label) ? 'Gate touch' : String(label || 'Penalty');
export const penaltiesOf = l => (l.buttons || []).filter(b => b.pts > 0 && l.counts?.[b.id] > 0).map(b => ({id: b.id, label: b.label, name: penaltyName(b.label), n: l.counts[b.id], each: b.pts, pts: b.pts * l.counts[b.id]}));
export const finished = l => !l.timedOut && !l.pointOut;
export const isClean = l => finished(l) && !penaltiesOf(l).length;

export function summary(lines) {
  const pen = {}, timed = lines.filter(l => finished(l) && l.timeMs != null), places = lines.map(l => l.place);
  lines.forEach(l => penaltiesOf(l).forEach(p => { const x = pen[p.name] = pen[p.name] || {name: p.name, n: 0, pts: 0}; x.n += p.n; x.pts += p.pts; }));
  const penalties = Object.values(pen).sort((a, b) => b.pts - a.pts || b.n - a.n), penaltyPts = sum(penalties.map(p => p.pts)), others = sum(lines.map(l => l.others));
  return {
    runs: lines.length, events: new Set(lines.map(l => l.cid)).size, wins: places.filter(p => p === 1).length, podiums: places.filter(p => p <= 3).length,
    bestPlace: places.length ? Math.min(...places) : null, avgPlace: places.length ? sum(places) / places.length : null,
    beat: sum(lines.map(l => l.beat)), others, field: others ? sum(lines.map(l => l.beat)) / others : null,
    finished: lines.filter(finished).length, clean: lines.filter(isClean).length, penalties, penaltyPts, penaltyPerRun: lines.length ? penaltyPts / lines.length : null,
    avgTimeMs: timed.length ? sum(timed.map(l => l.timeMs)) / timed.length : null
  };
}

// The season and series titles won with one truck. titles: [{scope, cls, driver, co, date, events: [event ids]}] (orgs.js
// titlesOf). A title goes to the truck its driver ran most in that class over those events (a tie: the better finish, then the latest used).
export function truckTitles(titles, lines, carId) {
  return (titles || []).filter(t => {
    const n = {}, best = {}, last = {};
    lines.filter(l => l.driver === t.driver && l.carId && norm(l.cls) === norm(t.cls) && t.events.includes(l.cid)).forEach(l => { n[l.carId] = (n[l.carId] || 0) + 1; best[l.carId] = Math.min(best[l.carId] ?? Infinity, l.place); last[l.carId] = l.date; });
    return Object.keys(n).sort((a, b) => n[b] - n[a] || best[a] - best[b] || last[b].localeCompare(last[a]))[0] === carId;
  });
}

// Trucks side by side. better: 'a', 'b' or '' for each row; nothing is called better until both have MIN_RUNS runs.
export const MIN_RUNS = 3;
export function compareTrucks(a, b) {
  const enough = a.runs >= MIN_RUNS && b.runs >= MIN_RUNS;
  const row = (id, label, x, y, low = false) => ({id, label, a: x, b: y, better: !enough || x == null || y == null || x === y ? '' : (low ? x < y : x > y) ? 'a' : 'b'});
  const share = (n, s) => s.runs ? n / s.runs : null;
  return {enough, rows: [
    {id: 'runs', label: 'Runs', a: a.runs, b: b.runs, better: ''},
    row('wins', 'Wins', share(a.wins, a), share(b.wins, b)), row('podiums', 'Podiums', share(a.podiums, a), share(b.podiums, b)),
    row('field', 'Field beaten', a.field, b.field), row('pen', 'Penalty points per run', a.penaltyPerRun, b.penaltyPerRun, true),
    row('fin', 'Finished runs', share(a.finished, a), share(b.finished, b)), row('time', 'Average drive time', a.avgTimeMs, b.avgTimeMs, true)]};
}

// One run explained: how far from the winner (or ahead of second), and what one penalty fewer would have changed.
export function runReport(line, rows) {
  const rest = (rows || []).filter(r => r.runId !== line.runId), win = (rows || []).find(r => r.place === 1), next = rest.filter(r => r.place > line.place).sort((a, b) => a.place - b.place)[0];
  const gap = (a, b) => ({pts: b.total - a.total, ms: a.timeMs == null || b.timeMs == null ? null : b.timeMs - a.timeMs});
  const T = r => r.timeMs ?? Infinity, pens = penaltiesOf(line).sort((a, b) => b.pts - a.pts);
  let whatIf = null;
  if (finished(line)) pens.forEach(p => {
    const total = line.total - p.each, place = 1 + rest.filter(r => r.total < total || (r.total === total && T(r) < T(line))).length;
    if (place < line.place && (!whatIf || place < whatIf.place)) whatIf = {label: p.label, place, onTime: rest.some(r => r.total === total && T(r) > T(line))};
  });
  return {of: (rows || []).length, behind: line.place > 1 && win ? gap(win, line) : null, ahead: line.place === 1 && next ? gap(line, next) : null, whatIf, worst: pens[0] || null};
}
