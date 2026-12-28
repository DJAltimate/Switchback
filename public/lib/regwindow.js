// Contest dates and the registration window.
// A contest has a start and end date (its contest days) in its own time zone. Registration:
//   regMode 'auto'   opens at regOpenAt (or right away once published) and closes at regCloseAt (if set);
//   regMode 'open'   open now; regMode 'closed'  closed now.
// Whatever the mode, registration always closes when the last contest day ends (midnight after the end date).
// The window is also saved as plain times (regFrom, regUntil, in ms) so the security rules and server can check it.
// Older events have no regMode: they keep their regOpen switch, and their contest days come from the dates list.

export const DEFAULT_TZ = 'America/Chicago';
export const TZS = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii']];
const okDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const okTime = t => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t);
const tzOk = tz => { try { new Intl.DateTimeFormat('en-US', {timeZone: tz}); return true; } catch (e) { return false; } };
export const tzOf = c => (c?.tz && tzOk(c.tz) ? c.tz : DEFAULT_TZ);

// How far the time zone is ahead of UTC at a given moment (ms).
export function tzOffsetMs(ms, tz) {
  const p = {}; new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'})
    .formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
// A wall-clock date and time in a time zone, as ms. Handles daylight saving changes.
export function localMs(date, time, tz) {
  if (!okDate(date)) return 0;
  const [y, m, d] = date.split('-').map(Number), [h, mi] = okTime(time) ? time.split(':').map(Number) : [0, 0];
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ms = guess - tzOffsetMs(guess, tz); ms = guess - tzOffsetMs(ms, tz);
  return ms;
}
export const nextDay = date => { const [y, m, d] = date.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d + 1)); return t.toISOString().slice(0, 10); };

// The contest days. Older events: the dates labelled as contest days, or all listed dates.
export function eventDays(c) {
  if (okDate(c?.start)) return {start: c.start, end: okDate(c.end) && c.end >= c.start ? c.end : c.start};
  const all = (c?.dates || []).filter(d => okDate(d?.date)), contest = all.filter(d => /contest|race|event|comp/i.test(d.label || ''));
  const use = (contest.length ? contest : all).map(d => d.date).sort();
  return use.length ? {start: use[0], end: use[use.length - 1]} : {start: '', end: ''};
}
export const eventStart = c => eventDays(c).start;

export function regWindow(c) {
  const tz = tzOf(c), {end} = eventDays(c);
  const endMs = end ? localMs(nextDay(end), '00:00', tz) : 0;
  const o = c?.regOpenAt || {}, cl = c?.regCloseAt || {};
  const from = okDate(o.date) ? localMs(o.date, okTime(o.time) ? o.time : '00:00', tz) : 0;
  const early = okDate(cl.date) ? (okTime(cl.time) ? localMs(cl.date, cl.time, tz) : localMs(nextDay(cl.date), '00:00', tz)) : 0;
  const stop = Number(c?.practice?.end) || 0;   // a practice event stops before the real contest (lib/practice.js)
  const ends = [early, endMs, stop].filter(Boolean), until = ends.length ? Math.min(...ends) : 0;
  // Returning drivers' early window (auto mode only): opens before everyone else's.
  const ea = c?.regEarlyAt || {}, earlyFrom = okDate(ea.date) ? localMs(ea.date, okTime(ea.time) ? ea.time : '00:00', tz) : 0;
  return {from, until, tz, earlyFrom: earlyFrom && (!from || earlyFrom < from) ? earlyFrom : 0};
}

// Where registration stands right now. why: open, before (not open yet), ended (contest over or closed early),
// closed (organizer closed it), draft (auto mode, event not published).
// returning: this person counts as a returning driver of the competition, so the early window applies to them
// (why 'early': open for them, not for everyone yet).
export function regState(c, now = Date.now(), {returning = false} = {}) {
  if (!c) return {open: false, why: 'closed', from: 0, until: 0, tz: DEFAULT_TZ};
  const w = regWindow(c);
  if (!c.regMode) {   // older event: the switch, closed automatically once its contest days are over
    const open = !!c.regOpen && (!w.until || now < w.until);
    return {...w, open, why: open ? 'open' : c.regOpen ? 'ended' : 'closed', legacy: true};
  }
  const from = Number(c.regFrom ?? w.from) || 0, until = Number(c.regUntil ?? w.until) || 0, r = {...w, from, until};
  if (until && now >= until) return {...r, open: false, why: 'ended'};
  if (c.regMode === 'closed') return {...r, open: false, why: 'closed'};
  if (c.regMode === 'open') return {...r, open: true, why: 'open'};
  if (!c.published) return {...r, open: false, why: 'draft'};
  const ef = Number(c.regEarlyFrom ?? w.earlyFrom) || 0;
  if (from && now < from) return returning && ef && now >= ef ? {...r, earlyFrom: ef, open: true, why: 'early'} : {...r, earlyFrom: ef, open: false, why: 'before'};
  return {...r, open: true, why: 'open'};
}
// The fields saved with the event so the rules and the server can check the window without time zone maths.
export function regFields(c) { const w = regWindow(c); return {regFrom: w.from, regUntil: w.until, regEarlyFrom: c?.regMode === 'auto' ? w.earlyFrom : 0}; }

export function fmtWhen(ms, tz, opt = {}) {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-US', {timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', ...(opt.year ? {year: 'numeric'} : {}), hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}).format(new Date(ms));
}
// "Sat, Dec 5" or "Sat, Dec 5 – Sun, Dec 6, 2026"
export function fmtDays(c) {
  const {start, end} = eventDays(c); if (!start) return '';
  const f = (d, y) => new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...(y ? {year: 'numeric'} : {})}).format(new Date(d + 'T12:00:00Z'));
  return start === end ? f(start, true) : `${f(start)} – ${f(end, true)}`;
}
// A close at midnight is shown as 11:59 pm the day before, which is how people read "through Sunday".
export const closeShown = (ms, tz) => (((ms + tzOffsetMs(ms, tz)) % 86400000) + 86400000) % 86400000 === 0 ? ms - 60000 : ms;
// A one-line status for pages and lists.
export function regLine(s) {
  if (s.why === 'open') return s.until ? `Registration open until ${fmtWhen(closeShown(s.until, s.tz), s.tz)}` : 'Registration open';
  if (s.why === 'early') return `Early registration for returning drivers is open. Everyone else from ${fmtWhen(s.from, s.tz)}`;
  if (s.why === 'before') return `Registration opens ${fmtWhen(s.from, s.tz)}${s.earlyFrom ? ` (returning drivers: ${fmtWhen(s.earlyFrom, s.tz)})` : ''}`;
  if (s.why === 'ended') return 'Registration closed';
  if (s.why === 'draft') return 'Registration opens when the event is published';
  return 'Registration closed';
}

// Competition hours: when judges and moderators may send phone alerts. Each contest day from "Starts each day at"
// to "Ends each day at" (Setup), or the whole day when those are blank, in the event's time zone, with an hour's
// grace before the start and two after the end (contests run late). Saved on the contest as liveWins, a flat list
// [from0, until0, from1, until1, ...] in ms, so the security rules and the Worker can check it. The rules check at
// most 4 windows, so the 4th runs to the end of the last day. No contest dates: no list (no limit).
export const LIVE_BEFORE = 60 * 60e3, LIVE_AFTER = 2 * 60 * 60e3, LIVE_MAX = 4;
export function liveWins(c) {
  const {start, end} = eventDays(c); if (!start || c.practice) return null;   // practice events: alerts any time
  const tz = tzOf(c), timed = okTime(c.dayStart) && okTime(c.dayEnd), wins = [];
  for (let d = start, n = 0; d <= end && n < 60; d = nextDay(d), n++) {
    let f = localMs(d, timed ? c.dayStart : '00:00', tz), u = timed ? localMs(d, c.dayEnd, tz) : localMs(nextDay(d), '00:00', tz);
    if (u <= f) u += 864e5;   // ends after midnight
    wins.push([f - LIVE_BEFORE, u + LIVE_AFTER]);
  }
  if (wins.length > LIVE_MAX) { const last = wins[wins.length - 1][1]; wins.length = LIVE_MAX; wins[LIVE_MAX - 1][1] = last; }
  return wins.flat();
}
// Is this moment inside competition hours? No saved list (older event, or no dates): yes.
export function inLiveHours(c, now = Date.now()) {
  const w = c?.liveWins; if (!Array.isArray(w)) return true;
  for (let i = 0; i + 1 < w.length && i < LIVE_MAX * 2; i += 2) if (now >= w[i] && now < w[i + 1]) return true;
  return false;
}
