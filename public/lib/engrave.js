// What's written on a trophy: chosen per prize (Event name, Contest date, Class, Place, Winner's name, plus a custom line).
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
// The trophy text, filled in for a box once there's a winner.
export const ENGRAVE = [['event', 'Event name'], ['date', 'Contest date'], ['class', 'Class'], ['place', 'Place'], ['name', 'Winner’s name']];
export function engraveText(p, c, className, dateText) {
  const e = p?.engrave; if (!e || (!e.fields?.length && !e.custom)) return '';
  const f = new Set(e.fields || []), out = [];
  if (e.custom) out.push(e.custom);
  if (f.has('event')) out.push(c.name || '');
  if (f.has('date') && dateText) out.push(dateText);
  if (f.has('class')) out.push(className || '');
  if (f.has('place') && p.award?.type === 'place') out.push(`${ord(p.award.place)} Place`);
  if (f.has('name') && p.winner?.display) out.push(p.winner.display);
  return out.filter(Boolean).join(' · ');
}
