// Run alerts: who gets which phone alert, and when the contest may start. Pure logic, tested in Node; the Worker sends the
// alerts (src/runalerts.js), and the app uses the same rules for its start button and pop-ups (public/runflow.js).
//
// A driver gets up to three alerts per run: 2 or fewer runs ahead ("soon"), next in line ("next"), called ("up"). Nothing goes
// out before an organizer or moderator starts the contest (contests/{cid}/live/start = {at, by, name}).
import {eventDays, localMs, nextDay, tzOf} from './regwindow.js';
import {runKid} from './youth.js';
const MIN = 60e3, HOUR = 60 * MIN;
export const START_BEFORE = 10 * MIN;
const okTime = t => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t);

// Started for today: within 14 hours of the button, or for as long as drivers keep being called after that (a contest that runs
// past midnight). The next contest day is started again.
export const contestStarted = (start, runs = [], now = Date.now()) => !!start?.at && (now - start.at < 14 * HOUR || (runs || []).some(r => r.calledAt > start.at && now - r.calledAt < 6 * HOUR));
// The contest day it is now, or will be within the next 10 minutes: {at: planned start, until: when to stop offering the button}, or null.
export function startWindow(c, now = Date.now()) {
  const {start, end} = eventDays(c); if (!start || !okTime(c.contestStart)) return null;
  const tz = tzOf(c);
  for (let d = start, n = 0; d <= end && n < 60; d = nextDay(d), n++) {
    const at = localMs(d, c.contestStart, tz); let until = okTime(c.dayEnd) ? localMs(d, c.dayEnd, tz) : localMs(nextDay(d), '00:00', tz);
    if (until <= at) until += 24 * HOUR;
    if (now >= at - START_BEFORE && now < until) return {at, until};
  }
  return null;
}
const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// "Doors open 10:00 AM, contest starts 12:00 PM" for the event page and calendar entries; '' when neither time is set.
export function timesLine(c) {
  const a = okTime(c?.dayStart) ? `Doors open ${clock(c.dayStart)}` : '', b = okTime(c?.contestStart) ? `contest starts ${clock(c.contestStart)}` : '';
  return a && b ? `${a}, ${b}` : a || b.replace(/^c/, 'C');
}

// Off the schedule until an organizer puts the run back ("Driver Left/Remove From Schedule").
export const isLeft = r => !!r?.left && (r.state || 'waiting') === 'waiting';
// A driver nobody could find, still waiting for an organizer to decide.
export const isMissing = r => !!r?.missOpen && !r.left && r.state === 'waiting';
// The driver's own answer to this call: 'way' (on my way), 'time' (needs a little more time), or ''. An answer to an earlier call doesn't count.
export const answerOf = (reply, run) => (reply && run?.state === 'called' && reply.calledAt === run.calledAt ? reply.a : '') || '';

// What a judge's no-show does to the two runs. next = the driver who goes instead (null when nobody can), line = the course's waiting runs.
export function swapRuns(run, next, line, now) {
  const first = Math.min(next.seq || 0, ...line.filter(r => r.id !== run.id && r.state === 'waiting').map(r => Number(r.seq) || 0));
  return {run: {state: 'waiting', seq: first - 1, swaps: (run.swaps || 0) + 1, swapAt: now, swapWith: String(next.display || '').slice(0, 80)}, next: {state: 'called', calledAt: now}};
}
export const missRun = (run, now) => ({state: 'waiting', seq: now, pinOrder: false, skips: (run.skips || 0) + 1, missed: (run.missed || 0) + 1, missedAt: now, missOpen: true});

// ---- the alerts ----
const RANK = {'': 0, soon: 1, next: 2, up: 3};
const FRESH = 2 * MIN, CALM = 5 * MIN;
// rows = the line in order (planSchedule rows), runs = the run records, state = what was sent before ({runId: {...}}).
// Returns {msgs: [{run, kind, ahead}], state}. kind: soon | next | up | swapped | missed | order.
export function planAlerts({rows, runs, state = {}, now}) {
  const byId = new Map(runs.map(r => [r.id, r])), courses = {}, out = {}, msgs = [];
  rows.forEach(x => (courses[x.courseId] = courses[x.courseId] || []).push(x));
  for (const [course, L] of Object.entries(courses)) {
    const first = L.findIndex(x => x.state === 'waiting');
    // Someone moved a run on this course by hand. Otherwise the plan did it: rest times are worked out again every minute, so
    // drivers can trade places by a spot and back, and nobody should hear about that.
    const hand = L.some(x => state[x.id] && (byId.get(x.id)?.movedAt || 0) > (state[x.id].moved || 0));
    L.forEach((x, i) => {
      const r = byId.get(x.id); if (!r) return;
      const was = state[r.id], recent = (n, at) => Math.max(0, (n || 0) - (now - (at || 0) < FRESH ? 1 : 0));
      const st = was || {missed: recent(r.missed, r.missedAt), swaps: recent(r.swaps, r.swapAt), moved: r.movedAt || 0};
      const next = {sent: st.sent || '', call: st.call || 0, upAt: st.upAt || 0, orderAt: st.orderAt || 0, base: i, i, course, missed: r.missed || 0, swaps: r.swaps || 0, moved: r.movedAt || 0};
      const say = kind => msgs.push({run: r, kind, ahead: i});
      out[r.id] = next;
      if (x.state === 'running') { next.sent = 'up'; return; }
      if (x.state === 'called') {
        if (st.call !== (r.calledAt || 0)) { say('up'); next.upAt = now; }
        next.sent = 'up'; next.call = r.calledAt || 0; return;
      }
      const lvl = i === first ? 'next' : i <= 2 ? 'soon' : '', had = st.sent || '';
      next.sent = lvl;
      if ((r.missed || 0) > (st.missed || 0)) return say('missed');
      if ((r.swaps || 0) > (st.swaps || 0)) return say('swapped');
      if (RANK[lvl] > RANK[had]) return say(lvl);
      if (!was || was.off) return;
      const moved = (r.movedAt || 0) > (st.moved || 0) && i !== st.i, later = i >= st.base + 2;
      const less = RANK[lvl] < RANK[had], sure = moved || had === 'up' || course !== st.course || (hand && less);
      if (sure || (later && now - (st.orderAt || 0) > CALM)) { next.orderAt = now; return say('order'); }
      next.base = Math.min(st.base, i); if (less) next.sent = had;   // still counts as told, so coming back isn't told twice
    });
  }
  // Off the line for now (left, or a check-in tick taken off): remember what they were told, so coming back starts over cleanly.
  for (const [id, st] of Object.entries(state)) if (!out[id] && byId.get(id)?.state === 'waiting') out[id] = {...st, sent: '', off: true};
  return {msgs, state: out};
}

// The words. A youth driver's alerts go to the parent's phone, so they name the youth driver instead of "you".
const aheadText = n => (n ? `${n} run${n > 1 ? 's' : ''} ahead` : 'next in line');
export function alertText(kind, r, {ahead = 0, course = 'the course'} = {}) {
  const k = runKid(r), who = k ? `Your youth driver ${k}` : String(r.display || 'Your run').slice(0, 80);
  const it = k ? 'them' : 'your rig';
  if (kind === 'up') return k ? {title: `${k} is up!`, body: `Your youth driver ${k} is up on ${course}. Bring them to the line now, and open this to tell the judges.`}
    : {title: 'You\u2019re up!', body: `${who}: go to ${course} now. Open this to tell the judges you\u2019re on your way.`};
  if (kind === 'next') return {title: k ? `${k} is next` : 'You\u2019re next', body: `${who} is next on ${course}. Head to the start area.`};
  if (kind === 'soon') return {title: k ? `${k}: ${aheadText(ahead)}` : `${aheadText(ahead)} of you`, body: `${who} on ${course}. Get ${it} ready.`};
  if (kind === 'swapped') return {title: k ? `${k} runs next` : 'You run next', body: `${who} swapped with ${String(r.swapWith || 'the next driver').replace(/\.$/, '')}. Be at ${course} when that run ends.`};
  if (kind === 'missed') return {title: k ? `${k} missed the call` : 'You missed your call', body: `${who} is now at the end of the line on ${course}. Please see the organizer.`};
  return {title: 'Your run order changed', body: `${who} is now ${aheadText(ahead)} on ${course}.`};
}
export const missedAlert = (r, course) => ({title: `${String(r.display || 'A driver').slice(0, 60)} missed the call`, body: `${(r.missed || 0) > 1 ? `Missed ${r.missed} calls on ${course}.` : `Not at ${course}.`} Now at the end of the line. Tap to choose what to do.`});
