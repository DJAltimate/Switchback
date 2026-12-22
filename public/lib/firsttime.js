// Who is at their first event of this competition, for the count on the results card. Pure functions, tested in Node.
// The driver's own answer is the form's "attended a previous event?" question. Youth drivers' answers are entry.kidFirst
// (a list beside kidNames), and what the check-in desk says about the registrant is entry.firstTime, which wins.
// Never entry.prev: older walk-ins were saved with prev: false without being asked.
import {slotWho} from './youth.js';
import {driverOf} from './season.js';

// true, false, or null when nobody has asked. kid = null for the registrant, else the youth driver's place in the list.
export function firstTimeOf(e, kid) {
  if (kid !== null && kid !== undefined) return e?.kidFirst?.[kid] ?? null;
  if (typeof e?.firstTime === 'boolean') return e.firstTime;
  const a = e?.answers?.prev ?? e?.form?.answers?.prev ?? e?.form?.prev;
  return a === 'No' ? true : a === 'Yes' ? false : null;
}
// The people on a registration who are entered in something: null for the registrant, then youth drivers by place.
export function racers(e) {
  const out = new Set();
  Object.entries(e?.counts || {}).forEach(([k, n]) => { for (let i = 0; i < (Number(n) || 0); i++) out.add(slotWho(e, k, i).kid); });
  return [...out].sort((a, b) => (a ?? -1) - (b ?? -1));
}
export const unasked = e => (e.withdrawn ? [] : racers(e).filter(kid => firstTimeOf(e, kid) === null));

// How many of the drivers who ran are first-timers, or null when somebody who ran was never asked (no count is better than
// a wrong one). earlier = driver keys from the competition's earlier results: they aren't new, whatever the form says.
export function firstTimers(runs, entries, earlier = new Set()) {
  const who = new Map();
  for (const r of runs) {
    const key = driverOf(r) || r.id; if (who.get(key)) continue;
    if (earlier.has(key)) { who.set(key, 'no'); continue; }
    // By run id: a walk-in's runs keep theirs when they are linked to an account later.
    const e = entries.find(x => r.id.startsWith(x.id + '_')) || entries.find(x => x.id === r.uid);
    const a = e ? firstTimeOf(e, r.kid === '' ? null : r.kid ?? null) : null;
    who.set(key, a === null ? '' : a ? 'yes' : 'no');
  }
  const all = [...who.values()]; return all.includes('') ? null : all.filter(x => x === 'yes').length;
}
