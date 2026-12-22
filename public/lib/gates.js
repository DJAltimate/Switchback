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
export const usesGates = (contest, course) => !!contest?.gateScoring && gateCount(course) > 0 && !!clearedButton(contest.scoreButtons) && !!skipButton(contest.scoreButtons);

// A gate-scored event needs a line for skipped gates. If its ruleset has none, one is added, worth the same as a gate
// touch until the organizer changes it. It goes away again when gate-by-gate is turned off. Returns c itself when
// there's nothing to change.
export function withSkipButton(c) {
  const b = list(c?.scoreButtons), own = b.some(x => x.id === SKIP_ID);
  if (!c?.gateScoring) return own ? {...c, scoreButtons: b.filter(x => x.id !== SKIP_ID)} : c;
  if (skipButton(b)) return c;
  const touch = touchButton(b);
  return {...c, scoreButtons: [...b, {id: SKIP_ID, label: 'Skipped gate', pts: Number(touch?.pts) || 10}]};
}

export const blankGates = n => '.'.repeat(n);
export const fitGates = (g, n) => (String(g || '') + blankGates(n)).slice(0, n);
export const setGate = (g, i, v) => g.slice(0, i) + v + g.slice(i + 1);
// The gate the driver is on (0 = gate 1): the one after the last gate marked. g.length = only the finish is left.
export const currentGate = g => g.search(/\.*$/);
// Marks gate i. Gates run in order, so any earlier gate still blank was passed over: it becomes skipped.
export const markGate = (g, i, v) => g.slice(0, i).replace(/\./g, 's') + v + g.slice(i + 1);
export const finishGates = g => g.replace(/\./g, 's');
export const tally = g => ({cleared: (g.match(/c/g) || []).length, touched: (g.match(/t/g) || []).length, skipped: (g.match(/s/g) || []).length});
// was = the gates before this change: touches at bonus gates are on the same count, and stay.
export function gateCounts(counts, g, buttons, was = '') {
  const c = clearedButton(buttons), s = skipButton(buttons), k = touchButton(buttons), t = tally(g);
  return {...counts, ...(c ? {[c.id]: t.cleared} : {}), ...(s ? {[s.id]: t.skipped} : {}), ...(k ? {[k.id]: Math.max(0, (Number(counts[k.id]) || 0) - tally(was).touched) + t.touched} : {})};
}
// The scoring taps that turn `from` into `to`: [{b: button id, d: 1 or -1, g: gate number}].
export function gateTaps(from, to, buttons) {
  const id = {c: clearedButton(buttons)?.id, t: touchButton(buttons)?.id, s: skipButton(buttons)?.id}, out = [];
  [...to].forEach((v, i) => { const was = from[i]; if (was === v) return; if (id[was]) out.push({b: id[was], d: -1, g: i + 1}); if (id[v]) out.push({b: id[v], d: 1, g: i + 1}); });
  return out;
}
// Gates two judges see differently. live = while the run is on: a gate only one of them has marked isn't a difference yet.
export const gateDiffs = (a, b, live = false) => [...a].map((v, i) => i).filter(i => a[i] !== (b?.[i] || '.') && !(live && (a[i] === '.' || (b?.[i] || '.') === '.')));
// On the compare lines, takes out the touches the gates already show, leaving the bonus gate touches.
export function ownTouches(lines, buttons, mine, theirs) {
  const l = lines.find(x => x.id === touchButton(buttons)?.id); if (!l) return;
  l.label = BONUS_TOUCH; l.mine -= tally(mine).touched; if (l.partner != null) { l.partner -= tally(theirs || '').touched; l.match = l.mine === l.partner; }
}
export const gateLine = g => { const t = tally(g), at = k => [...g].flatMap((v, i) => v === k ? [i + 1] : []), say = (w, l) => l.length ? `, ${w} ${l.join(', ')}` : ''; return `${t.cleared} of ${g.length} gates cleared${say('touched', at('t'))}${say('skipped', at('s'))}`; };
