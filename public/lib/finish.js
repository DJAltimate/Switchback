// The finish line, and bonus obstacles after it. Pure helpers, tested in Node.
// Some contests let the driver try one or more bonus obstacles once the timer has stopped. The organizer sets how many
// in Setup (contest.bonusAfter, 0 = none). The judge then finishes in two steps: stop the timer, then mark each bonus
// obstacle made or missed. Each one made is one tap of the contest's own bonus button, so totals, leaderboards and stats
// need nothing new.
//
// A card keeps the marks as one letter per obstacle: 'm' made, 'x' missed or not tried, '.' not marked yet (counts as missed).
export const MAX_AFTER = 10;
export const bonusButton = buttons => (buttons || []).find(b => Number(b.pts) < 0 && /bonus/i.test(b.label || '')) || null;
export const bonusAfter = c => bonusButton(c?.scoreButtons) ? Math.min(MAX_AFTER, Math.max(0, Math.floor(Number(c?.bonusAfter) || 0))) : 0;
export const fitAfter = (s, n) => (String(s || '') + '.'.repeat(n)).slice(0, n);
export const setAfter = (s, i, v) => s.slice(0, i) + v + s.slice(i + 1);
export const madeAfter = s => (String(s || '').match(/m/g) || []).length;
// A bonus changed with + or - on the compare screen: the marks follow, so going back to them shows the same number.
export function nudgeAfter(s, d) {
  const i = d > 0 ? s.search(/[^m]/) : s.lastIndexOf('m');
  return i < 0 ? s : setAfter(s, i, d > 0 ? 'm' : 'x');
}
// What the judge's stop button says. lead = this judge's button stops the timer; n = bonus obstacles after the finish.
export const finishLabel = ({two, lead, n, timedOut}) =>
  n ? (!lead ? 'Course run is over' : timedOut ? 'Time\u2019s up: stop timer' : 'Finish line: stop timer')
    : two ? (lead ? 'Finish: stop timer & compare' : 'Finish & compare') : 'Finish: stop timer';
