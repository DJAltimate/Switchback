// The "Your next event" card on Home: which event it is, and what it says. Pure logic, tested in Node.
import {eventDays, tzOf} from './regwindow.js';
import {matchClass} from './runmatch.js';
import {applyFree} from './queue.js';
const DAY = 86400000;
const dayIn = (tz, now) => new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(now));

// Published events that aren't over yet where they're held, soonest first.
export const upcoming = (contests, now = Date.now()) => (contests || []).filter(c => c.published && eventDays(c).end && eventDays(c).end >= dayIn(tzOf(c), now))
  .sort((a, b) => eventDays(a).start.localeCompare(eventDays(b).start));
export const entered = e => !!e && !e.withdrawn && (Object.values(e.counts || {}).some(n => Number(n) > 0) || Object.values(e.wait || {}).some(w => w?.n > 0));
// reads: one per upcoming event, in the same order: {c, e}, or {c, failed} when it didn't load. An event that didn't load
// might be the next one, so nothing after it is shown until it has loaded.
export function pickNext(reads) { for (const r of reads) { if (r.failed) return {retry: true}; if (entered(r.e)) return r; } return {}; }

export function whenText(c, now = Date.now()) {
  const {start, end} = eventDays(c), t = dayIn(tzOf(c), now); if (t >= start && t <= end) return 'Today';
  const n = Math.round((Date.parse(start) - Date.parse(t)) / DAY); return n === 1 ? 'Tomorrow' : `In ${n} days`;
}
// The same sums the check-in desk uses: free entries come off the dearest first, and once payments are recorded it's the
// fees minus what was paid.
export function status(c, e, runs) {
  const own = (runs || []).filter(r => r.id.startsWith(e.id + '_')), slots = [];
  for (const k of c.classes || []) for (const m of matchClass(e, k.id, own).slots) {
    const run = m.run || {}, young = run.young ?? (m.kid !== null || !e.adult);
    slots.push({run, fee: Number(young ? k.feeYoung : k.feeAdult) || 0});
  }
  applyFree(slots, e.free || 0);
  const due = slots.filter(s => !s.free), fees = due.reduce((a, s) => a + s.fee, 0), paid = (e.payments || []).reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const owed = (e.payments || []).length ? Math.max(0, Math.round((fees - paid) * 100) / 100) : due.filter(s => !s.run.paid).reduce((a, s) => a + s.fee, 0);
  return {classes: (c.classes || []).filter(k => Number(e.counts?.[k.id]) > 0).map(k => k.name + (Number(e.counts[k.id]) > 1 ? ` \u00d7${e.counts[k.id]}` : '')),
    waiting: (c.classes || []).filter(k => e.wait?.[k.id]?.n > 0).map(k => k.name), fees, owed, present: !!e.present,
    needsTech: !!e.present && slots.some(s => !s.run.tech), done: slots.length > 0 && slots.every(s => ['done', 'noshow'].includes(s.run.state))};
}
