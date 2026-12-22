// Which unfinished runs each judge can't score because of who is driving. Pure functions, tested in Node.
// Same rules as the schedule (lib/schedule.js): never your own run, never a driver on your registration, never somebody
// with your last name. Rivals are worked out separately (lib/rivals.js), because only the two of them can see that.
import {sameFamily} from './schedule.js';
const OPEN = ['waiting', 'called', 'running'];

// {judge uid: {run id: 'own' | 'kid' | 'family'}}, judges with nothing left out. Keys are sorted, so equal answers print the same.
export function judgeBars({judges, runs, same, nameOf}) {
  const out = {}, open = (runs || []).filter(r => r.uid && OPEN.includes(r.state)).sort((a, b) => a.id.localeCompare(b.id));
  [...new Set(judges)].sort().forEach(j => { const m = {};
    open.forEach(r => { const why = same(j, r.uid) ? (r.kid == null ? 'own' : 'kid') : sameFamily(nameOf(j), nameOf(r.uid)) ? 'family' : ''; if (why) m[r.id] = why; });
    if (Object.keys(m).length) out[j] = m; });
  return out;
}
// Why this judge can't score this run, '' if they can. bars: the saved answer above; without one (no organizer's screen
// has been open yet) a judge's own registration is still caught.
export const barWhy = (bars, judge, run) => !judge || !run ? '' : bars?.[judge]?.[run.id] || (judge === run.uid ? (run.kid == null ? 'own' : 'kid') : '');
