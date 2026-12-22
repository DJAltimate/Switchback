// Goals a driver sets for themselves. Pure functions, tested in Node. Progress comes from final results only.
// A goal = {id, driver ('self', 'kid:ID'...), type, target, season (a season id, or '' = no end date), from (date set)}.
// A season goal counts that whole season (fun runs don't); a goal without a season counts everything from the day it was set.
import {summary, penaltiesOf, isClean} from './driverstats.js';

export const MAX_GOALS = 3;
const one = n => String(Math.round(n * 10) / 10), pl = (n, w) => `${one(n)} ${w}${Number(n) === 1 ? '' : 's'}`;
const gates = l => penaltiesOf(l).filter(p => p.name === 'Gate touch').reduce((t, p) => t + p.n, 0);
const per = f => lines => lines.length ? lines.reduce((t, l) => t + f(l), 0) / lines.length : null;
// kind 'avg' = an average to stay under (low) or over; 'count' = how many times; 'every' = every event of the season.
export const GOAL_TYPES = [
  {id: 'gate', label: 'Fewer gate touches per run', kind: 'avg', low: true, unit: 'gate touches per run', start: 1, max: 50, step: 0.5, value: per(gates)},
  {id: 'pen', label: 'Fewer penalty points per run', kind: 'avg', low: true, unit: 'penalty points per run', start: 10, max: 500, step: 1, value: per(l => penaltiesOf(l).reduce((t, p) => t + p.pts, 0))},
  {id: 'field', label: 'Beat more of the field', kind: 'avg', unit: '% of the field beaten', start: 50, max: 100, step: 5, value: l => { const f = summary(l).field; return f == null ? null : f * 100; }},
  {id: 'clean', label: 'Clean runs', kind: 'count', word: 'clean run', start: 3, max: 100, value: l => l.filter(isClean).length},
  {id: 'podium', label: 'Podiums', kind: 'count', word: 'podium', start: 1, max: 100, value: l => l.filter(x => x.place <= 3).length},
  {id: 'win', label: 'Class wins', kind: 'count', word: 'win', start: 1, max: 100, value: l => l.filter(x => x.place === 1).length},
  {id: 'events', label: 'Events to run', kind: 'count', word: 'event', start: 3, max: 100, value: l => new Set(l.map(x => x.cid)).size},
  {id: 'every', label: 'Run every event of the season', kind: 'every'}
];
export const goalType = id => GOAL_TYPES.find(t => t.id === id);
export function goalTitle(g) {
  const t = goalType(g.type); if (!t) return 'Goal';
  return t.kind === 'every' ? t.label : t.kind === 'count' ? pl(g.target, t.word) : t.id === 'field' ? `Beat ${one(g.target)}% of the field` : `${one(g.target)} or fewer ${t.unit}`;
}
// A first target from how they drive now: a quarter fewer penalties, or ten points more of the field.
export function suggest(typeId, lines) {
  const t = goalType(typeId); if (!t || t.kind === 'every') return null;
  const now = t.kind === 'avg' && lines.length >= 3 ? t.value(lines) : null; if (now == null) return t.start;
  const v = t.low ? Math.floor(now * 0.75 / t.step) * t.step : Math.ceil((now + 10) / t.step) * t.step; return Math.max(0, Math.min(t.max, v));
}
// A clean goal from the form, or a string saying what's wrong.
export function goalRecord(f) {
  const t = goalType(f.type); if (!t) return 'Pick a goal.';
  if (t.kind === 'every') return f.season ? {id: f.id, driver: f.driver, type: t.id, target: 1, season: f.season, from: f.from} : 'Pick a season for this goal.';
  const n = String(f.target ?? '').trim() === '' ? NaN : Number(f.target);
  if (!Number.isFinite(n) || n < (t.kind === 'count' ? 1 : 0) || n > t.max || (t.id === 'field' && n < 1)) return `Enter a number from ${t.kind === 'count' || t.id === 'field' ? 1 : 0} to ${t.max}.`;
  return {id: f.id, driver: f.driver, type: t.id, target: t.kind === 'count' ? Math.round(n) : Math.round(n * 10) / 10, season: f.season || '', from: f.from};
}

// How a goal is going. lines: this driver's, oldest first. season: {over, held: [event ids already run]} of the goal's season.
// state: 'none' (no runs yet), 'on' (an average that's there now), 'going', 'reached' or 'missed'. steps = each event's own number.
export function goalProgress(g, lines, season) {
  const t = goalType(g.type), over = !!season?.over, mine = lines.filter(l => g.season ? l.season === g.season && !l.fun : l.date >= g.from);
  if (!t) return {state: 'none', steps: [], text: ''};
  if (t.kind === 'every') {
    const held = season?.held || [], ran = held.filter(id => mine.some(l => l.cid === id)).length;
    return {state: ran < held.length ? 'missed' : over && held.length ? 'reached' : held.length ? 'on' : 'none', share: held.length ? ran / held.length : 0, steps: [],
      text: held.length ? `${ran} of ${held.length} event${held.length === 1 ? '' : 's'}${over ? '' : ' so far'}` : 'No events run yet'};
  }
  const now = t.value(mine), ev = [...new Map(mine.map(l => [l.cid, l.event]))].map(([cid, event]) => ({event, v: t.value(mine.filter(l => l.cid === cid))}));
  if (t.kind === 'count') return {state: now >= g.target ? 'reached' : over ? 'missed' : mine.length ? 'going' : 'none', now, share: Math.min(1, now / g.target), steps: [], text: `${now} of ${g.target}`};
  if (now == null) return {state: over ? 'missed' : 'none', now, share: 0, steps: [], text: 'No runs yet'};
  const ok = t.low ? now <= g.target : now >= g.target;
  return {state: over ? (ok ? 'reached' : 'missed') : ok ? 'on' : 'going', now, share: ok ? 1 : t.low ? g.target / now : now / g.target, steps: ev.filter(e => e.v != null).slice(-5).map(e => ({event: e.event, v: one(e.v)})),
    text: `${one(now)}${t.id === 'field' ? '%' : ''}${over ? ' at the end' : ' so far'}`};
}
// Reached and missed goals don't take up one of the three places.
export const isOpen = state => state !== 'reached' && state !== 'missed';
