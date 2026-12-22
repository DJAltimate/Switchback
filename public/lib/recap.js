// The recap of a finished event, for its winners card on Home. Pure functions, tested in Node.
// contest.recap is written by an organizer's open event page once every class that ran is final, so Home never has to
// load an event's runs and scores. It is replaced when a score or name is corrected and cleared when a class is reopened.
import {rankClass} from './scoring.js';
import {driverOf} from './season.js';
import {firstTimers} from './firsttime.js';
import {eventDays, nextDay, localMs, tzOf} from './regwindow.js';

const GATES = b => Number(b.pts) < 0 && /progress|gates?\s+(cleared|passed)/i.test(b.label || ''), LAVA = b => /\blava\b/i.test(b.label || '');
// When the event's last day is over (0 when it has no dates).
export const eventOver = c => { const {end} = eventDays(c); return end ? localMs(nextDay(end), '00:00', tzOf(c)) : 0; };

// The smallest gap between a class's 1st and 2nd driver. A tie on points, decided on time, is closer than any points gap.
function closest(ranked) {
  let best = null;
  ranked.forEach(({name, list}) => {
    const a = list[0], b = list.find(x => x.who !== a?.who); if (!a || !b) return;
    const pts = b.total - a.total, ms = pts === 0 && a.timeMs != null && b.timeMs != null ? Math.abs(b.timeMs - a.timeMs) : null;
    if (pts === 0 && ms === null) return;
    if (!best || pts < best.pts || (pts === best.pts && (ms ?? 0) < (best.ms ?? 0))) best = {pts, ms, cls: name};
  });
  return best;
}

// The recap, or null while a class that ran isn't final. from: when the card may show. That is at once, except when a
// class somebody entered has no scores yet: it may still run today, so the card waits until the event's last day is over.
// entries = the registrations, to count first-time drivers (null when the event doesn't ask); only the number is saved.
export function recapOf({contest = {}, runs = [], scores = [], use = null, entries = null, earlier}) {
  const byRun = new Map(runs.map(r => [r.id, r])), fin = scores.filter(s => s.status === 'final' && byRun.has(s.runId || s.id));
  const classes = contest.classes || [], ran = classes.filter(k => fin.some(s => s.classId === k.id));
  if (!ran.length || ran.some(k => !contest.prizeFinal?.[k.id])) return null;
  const waiting = classes.some(k => !ran.includes(k) && (Number(use?.[k.id]?.used) > 0 || runs.some(r => r.classId === k.id && r.state !== 'noshow')));
  const from = waiting ? eventOver(contest) : 0; if (waiting && !from) return null;
  const ranked = ran.map(k => ({id: k.id, name: k.name || '', list: rankClass(fin.filter(s => s.classId === k.id)).map(s => { const r = byRun.get(s.runId || s.id); return {...s, r, who: driverOf(r) || r.id}; })}));
  const all = ranked.flatMap(x => x.list), count = pick => { const ids = (contest.scoreButtons || []).filter(pick).map(b => b.id);
    return ids.length ? all.reduce((t, s) => t + ids.reduce((n, id) => n + (Number(s.counts?.[id]) || 0), 0), 0) : null; };
  return {
    from, runs: all.length, drivers: new Set(all.map(s => s.who)).size,
    courses: (contest.courses || []).map(c => ({name: c.name || '', runs: all.filter(s => (s.r.courseId || s.courseId) === c.id).length})).filter(c => c.runs),
    classes: ranked.map(x => ({id: x.id, name: x.name, winners: x.list.filter(s => s.rank === 1).map(s => ({name: s.r.display || s.display || '', num: String(s.r.carNumber || '')}))})),
    gates: count(GATES), lava: count(LAVA), close: closest(ranked), first: entries ? firstTimers(all.map(s => s.r), entries, earlier) : null
  };
}
// Whether the winners card shows. Checks the classes again, so a reopened class hides the winners at once.
export const recapReady = (c, now = Date.now()) => !!c?.recap?.classes?.length && c.recap.classes.every(k => c.prizeFinal?.[k.id]) && now >= (Number(c.recap.from) || 0);
// An event that is done: its winners are out, or its last day is over.
export const isDone = (c, now = Date.now()) => { const over = eventOver(c); return recapReady(c, now) || (!!over && now >= over); };
// The newest finished events with winners, newest first.
export const latestResults = (contests, n = 6, now = Date.now()) => (contests || []).filter(c => recapReady(c, now)).sort(newestFirst).slice(0, n);
const newestFirst = (a, b) => String(eventDays(b).end).localeCompare(String(eventDays(a).end)) || String(a.name || '').localeCompare(String(b.name || ''));
// The order events are listed in: upcoming ones by date, then finished ones, newest first.
export function listOrder(events, now = Date.now()) {
  const done = events.filter(c => isDone(c, now));
  return [...events.filter(c => !done.includes(c)).sort((a, b) => String(eventDays(a).start).localeCompare(String(eventDays(b).start))), ...done.sort(newestFirst)];
}
// "0.4 s", "2 points" or "a dead heat".
export const closeText = x => !x ? '' : x.pts ? `${Math.round(x.pts * 100) / 100} point${x.pts === 1 ? '' : 's'}` : !x.ms ? 'a dead heat' : `${x.ms < 100 ? (x.ms / 1000).toFixed(2) : (x.ms / 1000).toFixed(1)} s`;
