// Gate-by-gate scoring. Pure helpers, tested in Node.
// An event turns it on with contest.gateScoring. Each course has gates 1..n: the organizer's own number
// (course.gateCount), or the highest numbered marker in the course's Crawlagon import. Courses built with the older 1 to 6
// markers use the same number for several gates, so their map can't say how many gates there are.
//
// A run's gates are kept as one short string, a letter per gate: 'c' cleared, 't' touched, 's' skipped, '.' not reached.
// (A string, not a map: cards are saved with a merge, which could never take a key back out.)
// A touched gate is dead (Alton, 2026-12-22): one gate touch, no progress, and the driver moves on to the next gate.
// The gates only decide three ordinary scoring counts, gates cleared, touched and skipped, so totals, leaderboards, stats and
// exports work the same as for an event scored without gates.
//
// Bonus gates (Alton, 2026-12-22) sit between two numbered gates, often on a fork: the driver picks one way round and can't go back
// for the other. Each is made, missed or touched. Made = the bonus points, missed costs nothing, touched = a gate touch and no
// bonus. They follow the gates in the same string, one part per stop: "ccccc.......|5:1:3:bmx." = after gate 5, 1 bonus gate one way
// and 3 the other (nothing = no fork); way b was picked; first made, second missed, third not marked. Missed and not marked count the same.
// Two more parts name the ways, if they have names: "5:1:3:bmx.:Easier:Harder".
import {bonusButton} from './finish.js';
export const MAX_BONUS = 9;
export const MAX_GATES = 30, SKIP_ID = 'gskip';
const SKIP = /\bgates?\s+skip|\b(skip|miss)(ped|ed)?\s+gates?\b/i, CLEARED = /progress|gates?\s+(cleared|passed)/i, TOUCH = /\bgate\s+(touch|marker)|\bmarker\b/i;
const list = b => b || [];

export const mapGates = course => [...new Set(Object.keys(course?.map?.counts || {}).filter(k => /^\d+$/.test(k)).map(Number))].filter(n => n >= 1 && n <= MAX_GATES).sort((a, b) => a - b);
// Numbers with more markers than one gate has (two).
export const gateRepeats = course => mapGates(course).filter(n => Number(course.map.counts[n]) > 2);
export const gateCount = course => { const own = Math.floor(Number(course?.gateCount) || 0); return Math.min(MAX_GATES, own > 0 ? own : gateRepeats(course).length ? 0 : mapGates(course).at(-1) || 0); };
// Numbers the import has no marker for, such as [4] when the map has gates 1, 2, 3 and 5.
export const gateHoles = course => { const have = new Set(mapGates(course)), n = Math.max(0, ...have); return Array.from({length: n}, (_, i) => i + 1).filter(i => !have.has(i)); };

export const clearedButton = buttons => list(buttons).find(b => Number(b.pts) < 0 && CLEARED.test(b.label || '')) || null;
export const skipButton = buttons => list(buttons).find(b => b.id === SKIP_ID) || list(buttons).find(b => Number(b.pts) >= 0 && SKIP.test(b.label || '')) || null;
export const touchButton = buttons => list(buttons).find(b => Number(b.pts) > 0 && TOUCH.test(b.label || '')) || null;
// Bonus gates have no number, so a touch there gets its own row on the card, counted on the same gate touch button.
export const BONUS_TOUCH = 'Bonus gate touch';
// A run keeps the kind of card it was started with (run.byGate), even if the organizer turns gate-by-gate on or off meanwhile:
// otherwise a judge who reloaded could get the other kind of card than their partner, and the two could never match.
export const usesGates = (contest, course, run) => !!(run?.byGate ?? contest?.gateScoring) && gateCount(course) > 0 && !!clearedButton(contest.scoreButtons) && !!skipButton(contest.scoreButtons);

// A gate-scored event needs a line for skipped gates. If its ruleset has none, one is added, worth the same as a gate
// touch until the organizer changes it. It goes away again when gate-by-gate is turned off, unless runs were already
// scored that way (contest.gatesUsed): their skipped gates still need its points. Returns c itself when there's nothing to change.
export function withSkipButton(c) {
  const b = list(c?.scoreButtons), own = b.some(x => x.id === SKIP_ID);
  if (!c?.gateScoring && !c?.gatesUsed) return own ? {...c, scoreButtons: b.filter(x => x.id !== SKIP_ID)} : c;
  if (skipButton(b)) return c;
  const touch = touchButton(b);
  return {...c, scoreButtons: [...b, {id: SKIP_ID, label: 'Skipped gate', pts: Number(touch?.pts) || 10}]};
}
// The event as edited in Setup, with gatesUsed set when gate-by-gate is being turned off in the middle of the event. now = the event
// as it's saved, whose skipped-gate line (and its points) is kept. A run at the line counts: it may start before the change is saved.
export function keepGates(c, now, {runs, scores, cards}) {
  if (c.gateScoring || c.gatesUsed || !now?.gateScoring) return c;
  if (!list(runs).some(r => r.state === 'called' || r.state === 'running') && ![...list(scores), ...list(cards)].some(x => x.gates)) return c;
  const line = list(now.scoreButtons).find(b => b.id === SKIP_ID), b = list(c.scoreButtons);
  return withSkipButton({...c, gatesUsed: true, scoreButtons: line && !skipButton(b) ? [...b, line] : b});
}

// The numbered gates alone, and the bonus stops: [{after, a, b (null = no fork), side ('a', 'b' or '' = not picked), marks}].
export const numbered = g => String(g || '').split('|')[0];
export const stops = g => String(g || '').split('|').slice(1).map(x => { const [after, a, b, m = '', an, bn] = x.split(':'); return {...(an && bn ? {an, bn} : {}), after: Number(after), a: Number(a), b: b === '' ? null : Number(b), side: m[0] || '', marks: m.slice(1)}; });
const join = (num, list) => [num, ...list.map(f => `${f.after}:${f.a}:${f.b ?? ''}:${f.side}${f.marks}${f.an ? `:${f.an}:${f.bn}` : ''}`)].join('|');
const pick = (f, side) => ({...f, side, marks: '.'.repeat(side ? f[side] : 0)});
// Two ways round with the same number of bonus gates score the same, so there's nothing to pick unless they're named.
const fresh = f => { const one = f.b == null || (f.b === f.a && !f.an); return pick({after: f.after, a: f.a, b: one ? null : f.b, ...(f.an && !one ? {an: f.an, bn: f.bn} : {})}, one ? 'a' : ''); };
// The course's bonus stops as set up (course.bonus: [{after, a, b}]), tidied. Needs a bonus button to score them with.
export function courseStops(course, buttons) {
  const n = gateCount(course), num = v => Math.min(MAX_BONUS, Math.max(0, Math.floor(Number(v) || 0))), empty = v => v == null || v === '', name = v => String(v || '').replace(/[:|]/g, ' ').trim().slice(0, 14), seen = new Set();
  return !bonusButton(buttons) ? [] : list(course?.bonus).map(f => ({after: Math.floor(Number(f.after) || 0), a: num(f.a), b: empty(f.b) ? null : num(f.b), ...(name(f.an) && name(f.bn) && !empty(f.b) ? {an: name(f.an), bn: name(f.bn)} : {})}))
    .filter(f => f.after >= 0 && f.after <= n && (f.a || f.b) && !seen.has(f.after) && seen.add(f.after)).sort((x, y) => x.after - y.after);
}
export const blankGates = (n, bonus = []) => join('.'.repeat(n), bonus.map(fresh));
// A saved card on a course that has since gained gates or bonus stops.
export const fitGates = (g, n, bonus = []) => { const have = stops(g); return join((numbered(g) + '.'.repeat(n)).slice(0, n), [...have, ...bonus.filter(f => !have.some(h => h.after === f.after)).map(fresh)].sort((x, y) => x.after - y.after)); };
const onStops = (g, f) => join(numbered(g), stops(g).map(f));
export const pickSide = (g, k, side) => onStops(g, (f, i) => i === k ? pick(f, side) : f);
export const redoStop = (g, k) => onStops(g, (f, i) => i === k ? fresh(f) : f);
export const setBonus = (g, k, i, v) => onStops(g, (f, j) => j === k ? {...f, marks: f.marks.slice(0, i) + v + f.marks.slice(i + 1)} : f);
export const stopDone = f => !!f.side && !f.marks.includes('.');
// The bonus stop the driver is at: right after the last gate marked, and not all marked yet. -1 = none.
export const currentStop = g => { const at = currentGate(g); return stops(g).findIndex(f => f.after === at && !stopDone(f)); };
// Driving on past a stop leaves what wasn't marked there as missed.
const passStops = (g, n) => onStops(g, f => f.after <= n ? {...f, marks: f.marks.replace(/\./g, 'x')} : f);
// What a stop scored, for comparing two cards: '' when nothing did, whichever way round was picked.
const stopKey = f => f && /[mt]/.test(f.marks) ? f.side + f.marks.replace(/\./g, 'x') : '';
// Two cards agree when every gate is the same and the bonus gates scored the same.
export const gatesKey = g => [numbered(g), ...stops(g).map(f => stopKey(f) && f.after + stopKey(f)).filter(Boolean)].join('|');
// Stops two judges see differently, by position in mine. live = while the run is on: only marks both have made.
export const stopDiffs = (a, b, live = false) => { const B = stops(b); return stops(a).map((f, i) => {
  const o = B.find(x => x.after === f.after); if (!live) return stopKey(f) !== stopKey(o) ? i : -1;
  return o && f.side && o.side && (f.side !== o.side ? /[mt]/.test(f.marks + o.marks) : [...f.marks].some((v, k) => v !== '.' && o.marks[k] !== '.' && v !== o.marks[k])) ? i : -1; }).filter(i => i >= 0); };
export const setGate = (g, i, v) => g.slice(0, i) + v + g.slice(i + 1);
// The gate the driver is on (0 = gate 1): the one after the last gate marked. g.length = only the finish is left.
export const currentGate = g => numbered(g).search(/\.*$/);
// Marks gate i. Gates run in order, so any earlier gate still blank was passed over: it becomes skipped.
export const markGate = (g, i, v) => passStops(g.slice(0, i).replace(/\./g, 's') + v + g.slice(i + 1), i);
export const finishGates = g => passStops(numbered(g).replace(/\./g, 's') + g.slice(numbered(g).length), MAX_GATES);
// The gates to go back to when a finish is taken back (from), after a gate or bonus stop was fixed since: the fixes stay,
// and any blank gate before a fixed one was passed over.
export const keepFixes = (from, was, now) => { const a = numbered(was), b = numbered(now), W = stops(was), N = stops(now), same = (x, y) => x?.side === y?.side && x?.marks === y?.marks;
  return join([...numbered(from)].map((v, i) => (a[i] === b[i] ? v : b[i])).join('').replace(/\.(?=.*[cts])/g, 's'), stops(from).map((f, k) => (same(W[k], N[k]) ? f : N[k]))); };
const bonusTally = (g, v) => stops(g).reduce((n, f) => n + [...f.marks].filter(x => x === v).length, 0);
export const tally = all => { const g = numbered(all); return {made: bonusTally(all, 'm'), cleared: (g.match(/c/g) || []).length, touched: (g.match(/t/g) || []).length + bonusTally(all, 't'), skipped: (g.match(/s/g) || []).length}; };
// was = the gates before this change: touches and bonuses tapped on the card's own rows are on the same counts, and stay.
export function gateCounts(counts, g, buttons, was = '') {
  const c = clearedButton(buttons), s = skipButton(buttons), k = touchButton(buttons), b = bonusButton(buttons), t = tally(g), w = tally(was);
  const moved = (x, from, to) => x ? {[x.id]: Math.max(0, (Number(counts[x.id]) || 0) - from) + to} : {};
  return {...counts, ...(c ? {[c.id]: t.cleared} : {}), ...(s ? {[s.id]: t.skipped} : {}), ...moved(k, w.touched, t.touched), ...(t.made || w.made ? moved(b, w.made, t.made) : {})};
}
// The scoring taps that turn `from` into `to`: [{b: button id, d: 1 or -1, g: gate number}].
export function gateTaps(from, to, buttons) {
  const id = {c: clearedButton(buttons)?.id, t: touchButton(buttons)?.id, s: skipButton(buttons)?.id, m: bonusButton(buttons)?.id}, out = [], a = numbered(from), A = stops(from);
  const swap = (was, v, g) => { if (was === v) return; if (id[was]) out.push({b: id[was], d: -1, ...g}); if (id[v]) out.push({b: id[v], d: 1, ...g}); };
  [...numbered(to)].forEach((v, i) => swap(a[i], v, {g: i + 1}));
  // Bonus gates have no number. g: 0 keeps the tap from being filed under the numbered gate that comes next.
  stops(to).forEach((f, k) => { const o = A[k] || {marks: '', side: ''}; for (let i = 0; i < Math.max(f.marks.length, o.marks.length); i++) swap(o.marks[i], f.marks[i], {g: 0}); });
  return out;
}
// Gates two judges see differently. live = while the run is on: a gate only one of them has marked isn't a difference yet.
export const gateDiffs = (x, y, live = false) => (([a, b]) => [...a].map((v, i) => i).filter(i => a[i] !== (b?.[i] || '.') && !(live && (a[i] === '.' || (b?.[i] || '.') === '.'))))([numbered(x), numbered(y)]);
// On the compare lines, takes out the touches and bonuses the gates already show, leaving the ones tapped on the card's own rows.
export const OTHER_BONUS = 'Other bonuses';
export function ownTouches(lines, buttons, mine, theirs) {
  const own = (b, k, label) => { const l = lines.find(x => x.id === b?.id); if (!l) return; l.label = label; l.mine -= tally(mine)[k]; if (l.partner != null) { l.partner -= tally(theirs)[k]; l.match = l.mine === l.partner; } };
  own(touchButton(buttons), 'touched', BONUS_TOUCH); if (stops(mine).length) own(bonusButton(buttons), 'made', OTHER_BONUS);
}
const MARK = {m: 'made', t: 'touched', x: 'missed', '.': 'missed'};
export const stopLine = f => !f.side ? 'not marked' : `${f.b == null ? '' : `${f.an ? f[f.side + 'n'] : `the way with ${f[f.side]}`}, `}${f.marks.length === 1 ? MARK[f.marks] : ['m', 't', 'x'].map(v => [v, [...f.marks.replace(/\./g, 'x')].filter(x => x === v).length]).filter(x => x[1]).map(([v, n]) => `${n} ${MARK[v]}`).join(', ')}`;
export const stopName = f => f.after ? `after gate ${f.after}` : 'before gate 1';
export const gateLine = all => { const g = numbered(all), n = v => (g.match(new RegExp(v, 'g')) || []).length, at = k => [...g].flatMap((v, i) => v === k ? [i + 1] : []), say = (w, l) => l.length ? `, ${w} ${l.join(', ')}` : '';
  return `${n('c')} of ${g.length} gates cleared${say('touched', at('t'))}${say('skipped', at('s'))}` + stops(all).filter(f => f.side).map(f => `. Bonus ${stopName(f)}: ${stopLine(f)}`).join(''); };
